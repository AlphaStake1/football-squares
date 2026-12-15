import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../services/local-store.mjs';
import { operate, projectCalls } from '../services/rooms.mjs';
import { settle } from '../public/play/pool.mjs';
import { verifyDraw } from '../public/play/proof.mjs';
import { correctCalls } from '../public/play/club.mjs';
import { roomLifetime } from '../public/play/room-options.mjs';
import { fixturesForWeek } from '../public/play/season-fixtures.mjs';

const keyFor = i=>i.toString(16).padStart(64,'0');
async function setup(extra={}) {
  const store = new MemoryStore();
  const now = Date.now();
  const created = await operate(store, {
    action:'create', title:'Private Daily', tier:50, color:'Clay', boost:'Standard',
    secret:keyFor(0), name:'Host', match:2, calls:true, ...extra,
  },now);
  const {id,key,invite} = created;
  const act = (i,action,data={})=>operate(store,{id,key,secret:keyFor(i),action,...data},now);
  const host = (action,data)=>act(0,action,data);
  const join = (i,data)=>act(i,'join',{name:'Player '+i,invite,acceptCalls:true,...data});
  const call = (i,turn,value)=>act(i,'call',{turn,value});
  const read = i=>act(i,'read');
  const start = async (count=2)=>{
    for (let i=0;i<count;i++) {
      if (i) await join(i);
      await act(i,'pick',{picks:[i],ready:true});
    }
    return host('lock');
  };
  return {created,store,now,act,host,join,call,read,start};
}

test('calls are opt-in, require agreement and cannot be added to a classic room',async()=>{
  await assert.rejects(setup({calls:'on'}),/quarter calls/);
  const classic = await setup({calls:undefined});
  const start = await classic.start();
  assert.ok(!start.calls && !start.callState);
  await assert.rejects(classic.call(1,0,'home'),/without/);
  assert.equal((await classic.host('advance',{turn:0,calls:true})).turn,1);
  const {created:{invite},host,join,call} = await setup();
  const preview = await host('peek',{invite});
  assert.equal(preview.calls,true);
  assert.equal(preview.openSeats,19);
  for (const name of ['players','ballots','callState','seed','quarters']) assert.ok(!(name in preview));
  await assert.rejects(join(1,{acceptCalls:undefined}),/Agree/);
  await assert.rejects(join(1,{acceptCalls:'yes'}),/Agree/);
  const guest = await join(1);
  assert.ok(!guest.callState);
  await assert.rejects(call(1,0,'tie'),/not open/);
});

test('a private friend game has exactly two seats, a fresh draw and a playable crowd',async()=>{
  const f = fixturesForWeek(4)[0];
  const config = {seats:2,fixture:f.id,seed:f.seed};
  await assert.rejects(setup({...config,boost:'Players only'}),/crowd/);
  await assert.rejects(setup({seats:1}),/group room/);
  const {created,host,join,act} = await setup(config);
  assert.equal(created.match,f.match);
  assert.equal(created.fixture,f.id);
  assert.equal(created.openSeats,1);
  assert.equal(created.seats,2);
  assert.ok(!('seed' in created));
  assert.notEqual(created.digest,(await setup(config)).created.digest);
  await assert.rejects(host('boost',{value:'Players only'}),/crowd/);
  const joined = await Promise.allSettled([join(1),join(2)]);
  const winner = joined.findIndex(x=>x.status==='fulfilled');
  assert.equal(joined[winner].value.openSeats,0);
  assert.equal(joined[1-winner].reason.status,409);
  assert.equal((await host('peek',{invite:created.invite})).openSeats,0);
  await act(winner+1,'leave');
  assert.equal((await join(3)).me,1);
});

test('all projections hide other pending choices, including pass, and reveal only played quarters',async()=>{
  const {start,call,read,host,act,created} = await setup();
  const startRoom = await start();
  assert.equal(startRoom.digest,created.digest);
  assert.deepEqual(startRoom.callState.submitted,[false,false]);
  assert.equal(startRoom.callState.mine,null);
  assert.deepEqual(startRoom.callState.results,[]);
  for (const choice of ['Home', '', 0, null, ['tie'], 'OT'])
    await assert.rejects(call(0,0,choice),/Choose Home/);
  await assert.rejects(call(0,1,'home'),/not open/);
  await assert.rejects(host('advance',{turn:0}),/everyone/);
  await assert.rejects(act(1,'advance',{turn:0}),/Only the host/);
  for (let turn=0;turn<4;turn++) {
    const value = ['pass','away','home','tie'][turn];
    const sent = await call(1,turn,value);
    assert.equal(sent.callState.mine,value);
    assert.equal((await read(1)).callState.mine,value);
    assert.deepEqual((await act(1,'read',{rev:sent.rev})),{unchanged:true});
    await assert.rejects(call(1,turn,'home'),/already sealed/);
    await assert.rejects(host('advance',{turn}),/everyone/);
    for (const r of [await read(0),await host('cheer',{value:'Great pick!'}),
      await host('announce',{value:'Halftime huddle'}),await host('join')]) {
      assert.equal(r.turn,turn);
      assert.deepEqual(r.callState.submitted,[false,true]);
      assert.equal(r.callState.mine,null);
      assert.equal(r.callState.results.length,turn);
      assert.deepEqual(Object.keys(r.callState).sort(),['mine','results','standings','submitted']);
      assert.equal(r.quarters.length,turn);
      for (const field of ['ballots','seed','salt','statement']) assert.ok(!(field in r));
      for (const p of r.players) {
        assert.deepEqual(Object.keys(p).sort(),['cheer','id','left','marker','name','picks','ready','vip']);
      }
      assert.deepEqual(r.callState.standings,sent.callState.standings);
      assert.ok(r.events.every(e=>!e.event.includes(value)));
    }
    const mine = await call(0,turn,'tie');
    assert.deepEqual(mine.callState.submitted,[true,true]);
    assert.equal(mine.callState.mine,'tie');
    assert.equal(mine.callState.results.length,turn);
    assert.equal((await read(1)).callState.mine,value);
    const played = await host('advance',{turn});
    assert.equal(played.callState.results.length,turn+1);
    assert.deepEqual(played.callState.results[turn].choices,['tie',value]);
    assert.equal(played.callState.mine,null);
    assert.deepEqual(played.callState.submitted,[false,false]);
    await assert.rejects(call(0,turn,'pass'),/not open/);
    await assert.rejects(host('advance',{turn}),/scoreboard/);
  }
  const end = await read(1);
  await assert.rejects(call(1,4,'tie'),/not open/);
  assert.equal(await verifyDraw(end),true);
  assert.deepEqual(end.statement,settle({...end,phase:'final'},end.rules,end.players,end.fill));
  assert.equal(end.bonus,500);
  assert.deepEqual((await read(0)).callState,end.callState);
  for (const {seat,correct} of end.callState.standings)
    assert.equal(correct,correctCalls(end.quarters,end.callState.results.map(x=>x.choices[seat])));
});

test('concurrent tabs share one immutable call per seat and independent seats can seal together',async()=>{
  const {start,call,read,host} = await setup();
  await start();
  const pair = await Promise.allSettled([call(0,0,'home'),call(0,0,'away'),call(1,0,'pass')]);
  const tab = pair.slice(0,2).findIndex(x=>x.status==='fulfilled');
  assert.equal(pair[1-tab].reason.status,409);
  assert.equal(pair[2].status,'fulfilled');
  const self = (await read(0)).callState;
  assert.equal(self.mine,tab ? 'away' : 'home');
  assert.deepEqual(self.submitted,[true,true]);
  const fast = await Promise.allSettled([host('advance',{turn:0}),host('advance',{turn:0})]);
  assert.equal(fast.filter(x=>x.status==='fulfilled').length,1);
  const next = await read(1);
  assert.equal(next.turn,1);
  assert.deepEqual(next.callState.results[0].choices,[self.mine,'pass']);
});

test('a departing seat stops blocking the host without exposing sealed calls or keeping its nickname',async()=>{
  const {start,call,read,host,act,store,now,created} = await setup();
  await start(3);
  await call(0,0,'pass');
  await call(1,0,'tie');
  await act(1,'leave');
  const before = await read(0);
  assert.ok(!JSON.stringify(before).includes('Player 1'));
  assert.deepEqual(before.callState.submitted,[true,false,false]);
  assert.deepEqual(before.callState.results,[]);
  await assert.rejects(host('advance',{turn:0}),/everyone/);
  await act(2,'leave');
  await assert.rejects(read(2),/unavailable/);
  const first = await host('advance',{turn:0});
  assert.deepEqual(first.callState.results[0].choices,['pass','tie',null]);
  await call(0,1,'home');
  const second = await host('advance',{turn:1});
  assert.deepEqual(second.callState.results[1].choices,['home',null,null]);
  assert.equal(second.bonus,1000);
  const {id,key} = created;
  assert.equal((await store.list()).blobs.length,1);
  await assert.rejects(operate(store,{action:'read',id,key,secret:keyFor(0)},now+roomLifetime),/expired/);
  assert.equal((await store.list()).blobs.length,0);
});

test('twenty seats must all submit and a simultaneous batch can finish without manual retries',async()=>{
  const {start,call,host,join} = await setup();
  const room = await start(20);
  assert.equal(room.count,20);
  assert.equal(room.openSeats,0);
  await assert.rejects(join(20),/invalid/);
  for (let i=0;i<19;i++) await call(i,0,'pass');
  await assert.rejects(host('advance',{turn:0}),/everyone/);
  await call(19,0,'pass');
  const one = await host('advance',{turn:0});
  assert.equal(one.callState.standings.length,20);
  assert.ok(one.callState.standings.every(x=>x.correct===0));
  assert.equal(one.bonus,2000);
  const choices = Array.from({length:20},(_,i)=>['tie','pass','away','home'][i%4]);
  const responses = await Promise.all(choices.map((choice,i)=>call(i,1,choice)));
  assert.ok(responses.every((r,i)=>r.callState.mine===choices[i]));
  const two = await host('advance',{turn:1});
  assert.deepEqual(two.callState.results[1].choices,choices);
});

test('a stalled room keeps the five-attempt limit and never confirms a failed submission',async()=>{
  const {start,call,read,store} = await setup();
  await start();
  let retries = 0;
  store.setJSON = async ()=>{ retries++; return {modified:false}; };
  await assert.rejects(call(0,0,'home'),e=>e.status===409 && e.message.includes('refresh'));
  assert.equal(retries,5);
  assert.equal((await read(0)).callState.mine,null);
});

test('other seats making progress extend the call retry allowance past five competing writes',async()=>{
  const {start,call,host,store} = await setup();
  await start(8);
  const save = store.setJSON.bind(store);
  let others = 0, writing = false;
  store.setJSON = async (...args)=>{
    if (!writing && others < 7) {
      writing = true;
      await call(++others,0,'pass');
      writing = false;
    }
    return save(...args);
  };
  const last = await call(0,0,'tie');
  assert.equal(others,7);
  assert.ok(last.callState.submitted.every(Boolean));
  assert.equal(last.callState.mine,'tie');
  const first = await host('advance',{turn:0});
  assert.deepEqual(first.callState.results[0].choices,['tie',...Array(7).fill('pass')]);
});

test('server ranks hits first, then correct calls with shared ranks and one fourth call including OT',()=>{
  const room = {
    players:[1,2,3,4,5].map(i=>({picks:[i]})), me:0, turn:4,
    quarters:[
      {home:7,away:0,index:1}, {home:10,away:3,index:1}, {home:10,away:6,index:99},
      {home:13,away:16,index:3,regulation:{home:13,away:13,index:2}},
    ],
  };
  const ballots = [
    ['pass','home','home','home','home'],['pass','tie','tie','tie','tie'],
    ['pass','tie','away','away','away'],['pass','home','away','away','away'],
  ];
  const score = projectCalls(room,ballots);
  assert.deepEqual(score.results.map(q=>[q.home,q.away,q.winner]),[
    [7,0,'home'],[3,3,'tie'],[0,3,'away'],[3,10,'away'],
  ]);
  assert.deepEqual(score.standings.map(x=>[x.seat,x.hits,x.correct,x.rank,x.tied]),[
    [0,2,0,1,false],[2,1,4,2,false],[1,1,2,3,false],[3,0,4,4,true],[4,0,4,4,true],
  ]);
  assert.deepEqual(score.standings[1].wins,['OT']);
  assert.deepEqual(score.standings[2].wins,['Q4']);
  const partial = projectCalls({...room,turn:2},ballots);
  assert.equal(partial.results.length,2);
  assert.ok(partial.standings.every(x=>x.correct<=2 && x.hits===(x.seat===0 ? 2 : 0)));
});
