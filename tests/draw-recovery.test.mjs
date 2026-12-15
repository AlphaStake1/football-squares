import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSession, recover, recoverEntries, keyOf, isFriendly, loadBoards, saveBoards,
  selectBoard, switchTier, storageKey,
} from '../public/play/sessions.mjs';
import { toggle, lock, advance, lockWithDraw, advanceWithDraw } from '../public/play/engine.mjs';
import { drawCommitment, drawReceipt, verifyDraw } from '../public/play/proof.mjs';
import { fixturesForWeek, practiceId } from '../public/play/season-fixtures.mjs';
import { settle, terms } from '../public/play/pool.mjs';

const f = fixturesForWeek(2)[2];
const copy = obj => JSON.parse(JSON.stringify(obj));
const token = n => n.toString(16).padStart(32, '0');
let journal, counter = 0;
beforeEach(async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem:key => store.get(key) ?? null,
    setItem:(key,value) => store.set(key,String(value)),
  };
  journal = await import('../public/play/bank.mjs?draw-test=' + (++counter));
});

function draft({version = 3, tier = 10, vip = false, rival = null, picks = [7,21,86]} = {}) {
  const s = createSession(f.seed,f.match,f,tier,rival,null,vip,version);
  s.game = picks.reduce(toggle,s.game);
  s.config.vip = vip;
  return s;
}
async function open(s, axis = token(1)) {
  if (!s.game.version) {
    s.game = lock(s.game);
    return s;
  }
  s.game = lockWithDraw(s.game,axis);
  s.config.salt = token(29);
  s.config.digest = await drawCommitment(s.game,s.config.salt);
  return s;
}
async function finish(s) {
  while (s.game.phase === 'playing') {
    const turn = s.game.quarters.length + 1;
    s.game = s.game.version === 3
      ? advanceWithDraw(s.game, s.config.replayDraw?.[turn] || token(turn + 10)) : advance(s.game);
  }
  if (s.game.version === 3) s.config.receipt = await drawReceipt(s.game,s.config.salt);
  return s;
}
const statement = s => settle(s.game,terms(s.config.tier),[{picks:s.game.picks,vip:s.config.vip}],s.config.fill);
const blankBook = () => ({current:createSession(21,0),other:[],sound:false});

test('v3 saves disclose only completed draws and require proof material at the right phase',async () => {
  const s = draft();
  assert.equal(s.game.seed, practiceId(f));
  assert.deepEqual(s.game.draw,[]);
  assert.deepEqual([s.config.salt,s.config.digest,s.config.receipt],['','','']);
  assert.deepEqual(recover(copy(s)),s);
  for (const [key,value] of [['salt',token(4)],['digest','a'.repeat(64)],['receipt','b'.repeat(64)]]) {
    const bad = copy(s);
    bad.config[key] = value;
    assert.equal(recover(bad),null);
  }
  await open(s);
  assert.deepEqual(recover(copy(s)),s);
  const interrupted = copy(s);
  interrupted.config.digest = '';
  assert.deepEqual(recover(interrupted),interrupted);
  interrupted.game = advanceWithDraw(interrupted.game,token(2));
  assert.equal(recover(interrupted),null);
  for (const [key,value] of [
    ['salt',''],['salt','F'.repeat(32)],['digest','f'.repeat(63)],['receipt','f'.repeat(64)],
    ['fixture','missing'],['tier',99],['fill',50],['friendly',true],
  ]) {
    const bad = copy(s);
    bad.config[key] = value;
    assert.equal(recover(bad),null,String(key));
  }
  await finish(s);
  assert.deepEqual(recover(copy(s)),s);
  for (const receipt of [undefined,'',token(3),'x'.repeat(64),'a'.repeat(65)]) {
    const bad = copy(s);
    bad.config.receipt = receipt;
    assert.equal(recover(bad),null);
  }
  assert.throws(()=>createSession(1,0,null,0,null,null,false,2),TypeError);
});

for (const vip of [false,true]) test('a '+(vip ? '10' : '5')+'-pick ticket recovers its exact opening without fresh entropy',async t => {
  const picks = Array.from({length:vip?10:5},(_,i)=>99-i);
  const s = draft({vip,tier:vip?500:20,picks});
  s.config.markers[99]='art-22';
  const saved = copy(s);
  const initial = journal.readBank().cents;
  await assert.rejects(journal.enter(s.game,s.config,'Too early'),/locked opening/);
  await open(s);
  const first = await journal.enter(s.game,s.config,'Weekly');
  assert.equal(first.cents,-picks.length*s.config.tier*100);
  assert.equal(journal.readBank().cents,initial+first.cents);
  const bank = journal.readBank();
  const key = 'entry:'+s.game.seed+':'+s.game.match;
  const record = journal.decodeTicket(key,bank.tickets[key]);
  assert.deepEqual(record,{
    version:3,seed:s.game.seed,match:s.game.match,fixture:f.id,tier:s.config.tier,fill:s.config.fill,
    vip,picks,limit:s.game.limit,opening:s.game.draw[0],salt:s.config.salt,digest:s.config.digest,
  });
  const book = blankBook();
  selectBoard(book,saved);
  saved.game.picks.pop();
  t.mock.method(crypto,'getRandomValues',()=>{ throw new Error('Recovery must not redraw'); });
  assert.equal(recoverEntries(book,copy(bank)),1);
  assert.deepEqual(book.current,s);
  assert.equal(recoverEntries(book,bank),0);
  const recovered = book.current;
  recovered.config.digest = '';
  assert.equal(recoverEntries(book,bank),1);
  assert.deepEqual(recovered,s);
  const empty = blankBook();
  assert.equal(recoverEntries(empty,bank),1);
  assert.deepEqual(empty.current.game,s.game);
  assert.equal(empty.current.config.salt,s.config.salt);
  assert.equal(empty.current.config.digest,s.config.digest);
  assert.equal((await journal.enter(recovered.game,recovered.config,'Retry')).repeated,true);
  assert.equal(journal.readBank().cents,initial+first.cents);
  await finish(recovered);
  const payout = statement(recovered);
  await journal.pay(recovered.game,recovered.config,payout,'Final');
  assert.equal(journal.readBank().cents,initial+first.cents+payout.totals[0]);
  assert.equal(recoverEntries(blankBook(),journal.readBank()),0);
  assert.deepEqual(journal.readBank().tickets,{});
});

for (const version of [1,3]) test('version '+version+' entry and final exclude a second charge and prize from the other version',async () => {
  const first = await open(draft({version}));
  const second = await open(draft({version:version===3?1:3}));
  const aliases = journal.boardAliases(first.game);
  assert.deepEqual(aliases,[first.game.seed+':'+f.match,second.game.seed+':'+f.match]);
  await journal.enter(first.game,first.config,'First');
  await assert.rejects(journal.enter(second.game,second.config,'Other'),/already had/);
  const entry = journal.readBank();
  assert.equal(entry.cents,497000);
  const id = 'entry:'+aliases[0];
  assert.equal(journal.decodeTicket(id,entry.tickets[id]).version,version);
  if (version===1) assert.equal(entry.tickets[id],'10:'+first.config.fill+':0:7,21,86');
  const book = blankBook();
  assert.equal(recoverEntries(book,entry),1);
  assert.deepEqual(book.current.game,first.game);
  assert.equal(book.current.config.fill,first.config.fill);
  await finish(first);
  await finish(second);
  await assert.rejects(journal.pay(second.game,second.config,statement(second),'Other'),/matching/);
  await journal.pay(first.game,first.config,statement(first),'First');
  assert.equal(journal.alreadyPlayed(f),true);
  assert.equal(journal.alreadyPlayed(second.game),true);
  assert.equal((await journal.pay(second.game,second.config,statement(second),'Retry')).repeated,true);
  assert.equal(journal.readBank().entries.filter(e=>e.kind==='Prize').length,1);
  const stale = copy(entry);
  stale.seen.push('prize:'+aliases[1]);
  assert.equal(recoverEntries(blankBook(),stale),0);
});

test('a different opening, forged digest or final receipt cannot spend or settle the saved ticket',async () => {
  const s = await open(draft());
  const bad = copy(s.config);
  bad.digest='0'.repeat(64);
  await assert.rejects(journal.enter(s.game,bad,'Bad digest'),/locked opening/);
  assert.equal(journal.readBank().cents,500000);
  await journal.enter(s.game,s.config,'Valid');
  const other = await open(draft(),token(5));
  await assert.rejects(journal.enter(other.game,other.config,'Reroll'),/already had/);
  await finish(other);
  await assert.rejects(journal.pay(other.game,other.config,statement(other),'Reroll'),/matching/);
  await finish(s);
  await assert.rejects(journal.pay(s.game,{...s.config,receipt:'0'.repeat(64)},statement(s),'Bad receipt'),/matching/);
  const ticket = journal.readBank();
  assert.equal(ticket.cents,497000);
  const [[id,mark]] = Object.entries(ticket.tickets);
  const fields = mark.split(':');
  for (const [i,part] of [
    [0,'v9'],[1,'60'],[2,'0'],[3,'2'],[4,'0,0'],[4,'101'],[4,'01,3'],
    [5,'10'],[6,'A'.repeat(32)],[7,''],[8,'x'.repeat(64)],
  ]) {
    const edited = fields.slice();
    edited[i] = part;
    const fake = edited.join(':');
    assert.equal(journal.decodeTicket(id,fake),null);
    assert.equal(recoverEntries(blankBook(),{...ticket,tickets:{[id]:fake}}),0);
  }
  assert.equal(journal.decodeTicket('entry:'+f.seed+':'+f.match,mark),null);
  await journal.pay(s.game,s.config,statement(s),'Valid');
  assert.deepEqual(journal.readBank().tickets,{});
});

test('a saved final, same-fixture friendly challenge and their rematches have four independent slots',async () => {
  const original = await finish(await open(draft()));
  const visitor = {name:'Visitor',version:3,fixture:f.id,seed:practiceId(f),match:f.match,limit:5,picks:[7,4]};
  const friendly = () => {
    const s = draft({tier:0,rival:visitor});
    s.config.friendly=true;
    return s;
  };
  const book = blankBook();
  selectBoard(book,original);
  const guest = friendly();
  selectBoard(book,guest);
  assert.equal(isFriendly(guest),true);
  assert.equal(keyOf(guest),'friendly:'+f.id);
  assert.equal(guest.config.replayDraw,undefined);
  await finish(await open(guest,token(4)));
  const replay = draft({tier:0});
  selectBoard(book,replay);
  assert.equal(keyOf(replay),'replay:'+f.id);
  assert.deepEqual(replay.config.replayDraw,original.game.draw);
  assert.notEqual(replay.config.replayDraw,original.game.draw);
  assert.equal(switchTier(replay,10),null);
  const guestReplay = friendly();
  selectBoard(book,guestReplay);
  assert.deepEqual(guestReplay.config.replayDraw,guest.game.draw);
  assert.equal(keyOf(guestReplay),'replay:friendly:'+f.id);
  assert.equal(saveBoards(book),true);
  const restored = loadBoards();
  assert.equal(restored.other.length,3);
  assert.deepEqual(restored.current,guestReplay);
  const all = [restored.current,...restored.other];
  assert.equal(new Set(all.map(keyOf)).size,4);
  for (const s of all.filter(s=>s.config.replay)) {
    const source = isFriendly(s) ? guest : original;
    await finish(await open(s,s.config.replayDraw[0]));
    assert.deepEqual(s.game.quarters,source.game.quarters);
    assert.equal(await verifyDraw({...s.game,...s.config}),true);
  }
});

test('a replay tape is accepted only on a free v3 slot and must match every revealed draw',async () => {
  const original = await finish(await open(draft()));
  const book = blankBook();
  selectBoard(book,original);
  const s = draft({tier:0});
  selectBoard(book,s);
  const tape = [...s.config.replayDraw];
  for (const draw of [[],tape.slice(0,4),[...tape,token(6)],[...tape.slice(0,4),'F'.repeat(32)]]) {
    assert.equal(recover({...s,config:{...s.config,replayDraw:draw}}),null);
  }
  assert.equal(recover({...s,config:{...s.config,replay:false}}),null);
  assert.equal(recover({...original,config:{...original.config,replay:true,replayDraw:tape}}),null);
  const old = draft({version:1,tier:0});
  assert.equal(recover({...old,config:{...old.config,replay:true,replayDraw:tape}}),null);
  await open(s,tape[0]);
  s.game=advanceWithDraw(s.game,tape[1]);
  assert.deepEqual(recover(copy(s)),s);
  for (const i of [0,1]) {
    const bad=copy(s);
    bad.config.replayDraw[i]=token(122);
    assert.equal(recover(bad),null);
  }
  const legacy = draft({version:1,tier:0});
  selectBoard(book,legacy);
  assert.equal(legacy.config.replayDraw,undefined);
});

test('an invalid current proof does not erase an unrelated saved game',async () => {
  const other=await finish(await open(draft()));
  const broken=await finish(await open(draft({tier:0})));
  broken.config.receipt='';
  localStorage.setItem(storageKey,JSON.stringify({...broken,other:[other]}));
  const saved=loadBoards();
  assert.deepEqual(saved.current,other);
});
