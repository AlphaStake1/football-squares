import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, operate, prune } from '../services/rooms.mjs';
import { MemoryStore } from '../services/local-store.mjs';
import { verifyDraw } from '../public/play/proof.mjs';
import { boosts, roomLifetime } from '../public/play/room-options.mjs';

const setup = {
  title: 'Field club', name: 'Mika', match: 2, tier: 50, color: 'Clay', boost: 'Standard',
  action: 'create', secret: '1'.repeat(64), marker: 'art-22',
};

async function openRoom(extra) {
  const store = new MemoryStore();
  const now = Date.now();
  const room = await operate(store, {...setup, ...extra}, now);
  const {id,key,invite} = room;
  const act = (secret, action, values = {}) => operate(store, {id, key, secret, action, ...values}, now);
  const host = (action, values) => act(setup.secret, action, values);
  const guest = (action, values) => act('2'.repeat(64), action, values);
  const join = (values = {}) => guest('join', {name:'Robin', invite, ...values});
  return {store, now, room, host, guest, join, act};
}

test('roster privacy, invitation renewal, separate seat permissions and encrypted storage', async () => {
  const {store, room, host, guest, join} = await openRoom();
  const {id, invite, key} = room;
  const peek = await operate(store, {action:'peek', id, invite, key});
  assert.equal(peek.count, 1);
  for (const field of ['players','events','key','invite','seed','salt']) assert(!(field in peek));
  const {blobs} = await store.list();
  const doc = await store.getWithMetadata(blobs[0].key);
  for (const value of [key,setup.secret,invite,setup.title,setup.name]) assert(!doc.data.includes(value));
  await assert.rejects(operate(store,{action:'peek',id,invite,key:'f'.repeat(64)}), /invalid/);
  await assert.rejects(guest('read'),/unavailable/);
  await assert.rejects(join({name:'MIKA'}),/taken/);
  await assert.rejects(join({name:'<script>'}),/nickname/);
  const rotated = await host('rotate');
  await assert.rejects(join(),/invalid/);
  const g = await join({invite:rotated.invite,marker:'made-fake'});
  assert.equal(g.me,1);
  assert.equal(g.players[1].marker,'');
  assert.equal(g.players[0].marker,'art-22');
  assert(g.players.every(p=>!p.auth));
  for (const field of ['invite','key','secret','seed','salt']) assert(!(field in g));
  for (const action of ['advance','announce','close','rotate','remove','lock','boost'])
    await assert.rejects(guest(action),/Only the host/);
  await assert.rejects(guest('cheer',{value:'Free text'}),/reaction/);
  const removed = await host('remove',{member:g.players[1].id});
  assert.equal(removed.players.length,1);
  await assert.rejects(guest('read'),/unavailable/);
  await assert.rejects(join({invite:rotated.invite}),/invalid/);
  await host('close');
  assert.equal((await store.list()).blobs.length,0);
  await assert.rejects(host('read'),/expired/);
});

test('two simultaneous players cannot take the same square or skip a quarter', async () => {
  const {room, host, guest, join} = await openRoom();
  await join();
  for (const picks of [[0,0],['1'],[-1],[100],[1,2,3,4,5,6]]) await assert.rejects(guest('pick',{picks}),/five/);
  const twice = await Promise.allSettled([host('pick',{picks:[42]}), guest('pick',{picks:[42]})]);
  assert.equal(twice.filter(x=>x.status==='fulfilled').length,1);
  await Promise.all([host('pick',{picks:[]}),guest('pick',{picks:[]})]);
  await Promise.all([host('pick',{picks:[7], ready:true}), guest('pick',{picks:[8,9]})]);
  await assert.rejects(host('pick',{picks:[2]}),/locked/);
  await assert.rejects(host('lock'),/ready/);
  await guest('pick',{picks:[8,9],ready:true});
  await host('cheer',{value:'Great pick!'});
  await guest('cheer',{value:'High five!'});
  const start = await host('lock');
  assert(!start.seed && !start.invite && start.locked);
  assert.deepEqual([start.fill,start.crowd,start.real,start.bonus],[97,94,3,1500]);
  await assert.rejects(guest('unready'),/host/);
  await assert.rejects(host('pick',{picks:[0]}),/locked/);
  assert.equal((await host('read',{rev:start.rev})).unchanged,true);
  const concurrent = await Promise.allSettled([host('advance',{turn:0}),host('advance',{turn:0})]);
  assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);
  for (let turn=1;turn<4;turn++) {
    const snapshot = await guest('read');
    assert.equal(snapshot.quarters.length,turn);
    assert(!('seed' in snapshot));
    await host('advance',{turn});
  }
  const final = await guest('read');
  assert.equal(final.digest,room.digest);
  assert.equal(final.statement.lines.length,final.quarters[3].regulation?5:4);
  assert.equal(await verifyDraw(final),true);
  assert.equal(await verifyDraw({...final,salt:'0'.repeat(32)}),false);
  await assert.rejects(host('advance',{turn:4}),/scoreboard/);
  await guest('leave');
  const left = await host('read');
  assert(!JSON.stringify(left).includes('Robin'));
  assert.deepEqual(left.statement,final.statement);
  assert.equal(left.bonus,final.bonus);
  await assert.rejects(guest('read'),/unavailable/);
});

test('hard expiry rejects stale links on access and sweep removes unused rooms', async () => {
  for (const sweep of [true,false]) {
    const {store, now, room:{id,key,invite}} = await openRoom();
    const peek = {id,key,invite,action:'peek'};
    await operate(store,peek,now+roomLifetime-1);
    if (sweep) await prune(store,now+roomLifetime);
    await assert.rejects(operate(store,peek,now+roomLifetime),/expired/);
    assert.equal((await store.list()).blobs.length,0);
  }
});

test('seat snapshots protect two tabs without blocking edits by other players', async () => {
  const {host, guest, join} = await openRoom();
  await join();
  const [a,b] = await Promise.allSettled([
    host('pick',{expectedPicks:[],picks:[18]}),
    host('pick',{expectedPicks:[],picks:[27]}),
  ]);
  assert.equal([a,b].filter(x=>x.status==='fulfilled').length,1);
  assert.equal([a,b].find(x=>x.status==='rejected').reason.status,409);
  const mine = (await host('read')).players[0].picks;
  for (const picks of [[],[51],mine]) {
    await assert.rejects(host('pick',{expectedPicks:[],picks,ready:picks===mine}),/another tab/);
  }
  // Another guest's independent action changes the room revision only.
  await guest('pick',{expectedPicks:[],picks:[9],ready:true});
  const ready = await host('pick',{expectedPicks:mine,picks:mine,ready:true});
  assert.deepEqual(ready.players[0].picks,mine);
  await host('unready',{expectedPicks:mine});
  await host('pick',{expectedPicks:mine,picks:[55],ready:true});
  await assert.rejects(host('unready',{expectedPicks:mine}),/another tab/);
  const locked = await host('lock');
  assert.deepEqual(locked.players.map(p=>p.picks),[[55],[9]]);
});

test('cleanup follows the paginated store interface with a two-page and 32-delete limit', async () => {
  const now = Date.now(), prefix = 'huddle-v2/';
  const blob = (i,age=roomLifetime)=>({key:prefix+(now-age)+'-'+i.toString(16).padStart(32,'0')});
  for (const size of [3,50]) {
    const removed = [];
    let pages = 0;
    const store = {
      async *list(options) {
        assert.deepEqual(options,{prefix,paginate:true});
        for (let n=0;n<3;n++) {
          pages++;
          yield {blobs:[blob(300,10),{key:prefix+'missing'},
            ...Array.from({length:size},(_,i)=>blob(n*size+i))]};
        }
      },
      delete:async k=>removed.push(k),
    };
    await prune(store,now);
    assert.equal(pages,size===3 ? 2 : 1);
    assert.deepEqual(removed,Array.from({length:Math.min(32,size*2)},(_,i)=>blob(i).key));
  }
});

test('the host receives the room before slow cleanup finishes, even without a runtime hook',async()=>{
  const origin = 'https://example.test';
  for (const mode of ['wait','missing','throws']) {
    const store = new MemoryStore();
    let release, task, begin;
    const started = new Promise(resolve=>{begin=resolve});
    const blocked = new Promise(resolve=>{release=resolve});
    store.list = async function* () { begin(); await blocked; throw new Error('Cleanup failed'); };
    const context = mode==='missing' ? undefined : {
      waitUntil(work) { task=work; if (mode==='throws') throw new Error('No background support'); },
    };
    const request = new Request(origin,{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify(setup)});
    const response = handle(request,store,origin,context);
    try {
      await started;
      const result = await Promise.race([response,new Promise(resolve=>setImmediate(()=>resolve(null)))]);
      assert.equal(result?.status,200);
      const {id,key} = await result.json();
      const owner = await operate(store,{id,key,secret:setup.secret,action:'read'});
      assert.equal(owner.me,0);
      if (mode!=='missing') assert.ok(task instanceof Promise);
    } finally {
      release();
      await task;
    }
  }
});

test('hosts can choose real seats only, premium access respects pass, no silently added crowd', async () => {
  const {host, join, guest} = await openRoom({boost:boosts[2], vip:true, vipOnly:true});
  await assert.rejects(join(),/VIP/);
  await join({vip:true});
  await host('pick',{picks:[10],ready:true});
  await guest('pick',{picks:[11],ready:true});
  await assert.rejects(host('lock'),/97/);
  await assert.rejects(host('boost',{value:boosts[1]}),/editing/);
  await guest('unready');
  await host('unready');
  const full = await host('boost',{value:boosts[1]});
  assert.equal(full.fill,100);
  assert.equal(full.crowd,98);
});

test('room endpoint rejects cross-site forms, oversized requests and malformed JSON', async () => {
  const origin = 'https://example.test';
  const post = (data, from=origin, type='application/json') => handle(new Request(origin,{
    method:'POST',headers:{'content-type':type,origin:from},body:data,
  }),new MemoryStore());
  assert.equal((await post('{}','https://other.test')).status,403);
  assert.equal((await post('{}',origin,'text/plain')).status,403);
  assert.equal((await post('x'.repeat(5000))).status,413);
  assert.equal((await post('!')).status,400);
  const r = await post(JSON.stringify(setup));
  assert.equal(r.status,200);
  assert.match(r.headers.get('cache-control'),/no-store/);
});
test('a full board has no open seats, with one square reserved per remaining player', async()=>{
  const {room, host, act} = await openRoom({vip:true, cap:10, boost:'Players only'});
  const {invite} = room;
  const secret = i=>i.toString(16).repeat(64);
  const picks = (a,n) => Array.from({length:n},(_,i)=>a+i);
  await host('pick',{picks:picks(0,10),ready:true});
  for(let i=2;i<=11;i++){
    await act(secret(i),'join',{invite,name:'Away '+i,vip:true});
    if(i<=9)await act(secret(i),'pick',{picks:picks((i-1)*10,10),ready:true});
  }
  const p10 = (await act(secret(10),'read'));
  assert.equal(p10.pickLimit,9);
  assert.equal(p10.openSeats,8);
  await assert.rejects(act(secret(10),'pick',{picks:picks(90,10)}),/every other player/);
  const last=await act(secret(10),'pick',{picks:picks(90,9),ready:true});
  assert.equal(last.openSeats,0);
  assert.equal((await act(undefined,'peek',{invite})).openSeats,0);
  await assert.rejects(act(secret(12),'join',{name:'Late',invite}),/taken/);
  const edge=await act(secret(11),'read');
  assert.equal(edge.pickLimit,1);
  await act(secret(11),'pick',{picks:[99],ready:true});
  assert.equal((await host('lock')).real,100);
  await host('close');
});
