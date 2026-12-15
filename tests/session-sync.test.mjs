import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClub, recordGame } from '../public/play/club.mjs';
import { recoverEntries, recover, switchTier, selectBoard, saveBoards, createSession, loadBoards, syncBoards, keyOf, storageKey } from '../public/play/sessions.mjs';
import { lock, quickPick, toggle, advance } from '../public/play/engine.mjs';
import { drawCommitment, drawReceipt } from '../public/play/proof.mjs';
import { fixturesForWeek } from '../public/play/season-fixtures.mjs';
import { enter, pay, readBank } from '../public/play/bank.mjs';
import { terms, settle } from '../public/play/pool.mjs';

const mock = ()=>{
  const values = new Map();
  globalThis.localStorage={
    setItem:(key,value)=>values.set(key,String(value)),
    getItem:key=>values.get(key)??null,
    removeItem:key=>values.delete(key)
  };
};
const quick = (s,i=0)=>{s.game=toggle(s.game,i);};
const fixture = fixturesForWeek(1)[0];
async function kickoff(s) {
  s.game=lock(s.game);
  s.config.salt='f1'.repeat(16);
  s.config.digest=await drawCommitment(s.game,s.config.salt);
}
async function finish(s) {
  while(s.game.phase==='playing')s.game=advance(s.game);
  s.config.receipt=await drawReceipt(s.game,s.config.salt);
}

test('an unrelated pick in a second tab preserves an active credit board, receipt and replay',async()=>{
  mock();
  const first=loadBoards();
  saveBoards(first);
  const second=loadBoards();
  const s=createSession(fixture.seed,fixture.match,fixture,10);
  selectBoard(first,s);
  s.game=quickPick(s.game);
  await kickoff(s);
  await enter(s.game,s.config,'Weekly game');
  saveBoards(first);
  quick(second.current,42);
  saveBoards(second);
  assert.equal(readBank().cents,495000);
  const back=loadBoards();
  assert.deepEqual(back.current.game.picks,[42]);
  assert.equal(back.other[0].game.phase,'playing');
  assert.equal(back.other[0].config.tier,10);
  assert.equal(keyOf(back.other[0]),fixture.id);
  syncBoards(first);
  assert.equal(keyOf(first.current),fixture.id);
  assert.deepEqual(first.other[0].game.picks,[42]);
  await finish(s);
  const receipt=settle(s.game,terms(s.config.tier),[{picks:s.game.picks,vip:false}],s.config.fill);
  await pay(s.game,s.config,receipt,'Weekly game');
  saveBoards(first);
  quick(second.current,1);
  saveBoards(second);
  assert.equal(loadBoards().other[0].game.phase,'final');
  assert.equal(readBank().cents,495000+receipt.totals[0]);
  assert.ok((await pay(s.game,s.config,receipt,'Weekly game')).repeated);
});

test('a stale draft, including a late digest, cannot roll back a locked game or a finished quarter',async()=>{
  mock();
  const a=loadBoards(); quick(a.current);saveBoards(a);
  const b=loadBoards();
  await kickoff(a.current);
  a.current.game=advance(a.current.game);saveBoards(a);
  b.current.config.digest='a'.repeat(64);
  saveBoards(b);
  assert.equal(b.current.game.phase,'playing');
  assert.equal(b.current.game.quarters.length,1);
  a.current.game=advance(a.current.game);
  saveBoards(a);
  assert.equal(syncBoards(b),true);
  assert.equal(b.current.game.quarters.length,2);
  assert.equal(syncBoards(b),false);
});

test('separate tabs can replay a completed game for free and never restore an erased save',async()=>{
  mock();
  const a=loadBoards();
  const s=createSession(fixture.seed,fixture.match,fixture);
  selectBoard(a,s);s.game=quickPick(s.game);
  await kickoff(s);
  await finish(s);
  saveBoards(a);
  const b=loadBoards();
  selectBoard(a,createSession(fixture.seed,fixture.match,fixture));
  saveBoards(a);
  // The review tab keeps the original result. The free replay is available
  // as a second slot, including after we reload the original review tab.
  assert.equal(syncBoards(b),false);
  assert.equal(b.current.game.phase,'final');
  assert.equal(b.other[0].game.phase,'picking');
  assert.equal(b.other[0].config.tier,0);
  assert.equal(b.other[0].config.replay,true);
  const restored=loadBoards();
  assert.equal(restored.current.config.replay,true);
  assert.deepEqual(restored.current.config.replayDraw,s.game.draw);
  assert.equal(restored.other[0].config.salt,s.config.salt);
  localStorage.removeItem(storageKey);
  assert.equal(syncBoards(b),'erased');
  assert.equal(saveBoards(b),false);
  assert.equal(localStorage.getItem(storageKey),null);
});

test('more than twelve finished boards trim only completed games',async()=>{
  mock();
  const book=loadBoards();quick(book.current,99);
  for(let seed=1;seed<=18;seed++){
    const board=createSession(seed,0);
    board.game=quickPick(board.game);
    await kickoff(board);
    await finish(board);
    selectBoard(book,board);
  }
  selectBoard(book,createSession(19,0));
  saveBoards(book);
  const saved=loadBoards();
  assert.equal(saved.other.filter(s=>s.game.phase==='final').length,12);
  assert.equal(saved.other.at(-1).game.picks[0],99);
});

test('changing a practice tier never drops markers, hidden draw, or excess picks',()=>{
  mock();
  const s=createSession(fixture.seed,fixture.match,fixture);
  s.game=quickPick(s.game);
  s.config.markers[s.game.picks[0]]='marker-a';
  assert.equal(s.config.digest,'');
  const switched=switchTier(s,50);
  assert.ok(switched.config.fill>=95 && switched.config.fill<=100);
  assert.deepEqual(switchTier(switched,0),s);
  assert.equal(switchTier(switched,100),null);
  assert.equal(switchTier(s,25,true),null);
  const vip=switchTier(switched,1000,true);
  assert.equal(vip.game.limit,10);
  assert.deepEqual(vip.game.picks,s.game.picks);
  assert.equal(vip.config.digest,s.config.digest);
  vip.game=quickPick(vip.game);
  assert.equal(switchTier(vip,0,true),null);
  assert.equal(vip.game.picks.length,10);
  vip.game=lock(vip.game);
  assert.equal(switchTier(vip,20,true),null);
  assert.equal(switchTier(createSession(),5),null);
});

for(const limit of [5,10])test('a legacy '+limit+'-pick weekly friend challenge survives a reload and retains both scores',()=>{
  mock();
  const {seed,match,id}=fixture;
  const rival={seed,match,fixture:id,limit,name:'Visitor',picks:Array.from({length:limit},(_,i)=>i)};
  const s=createSession(seed,match,fixture,0,rival,null,false,1);
  s.game=lock(quickPick(s.game));
  s.game=advance(s.game);
  // Reconstruct the opponent using only the validated draw and cap.
  s.rival={...rival,fixture:'unknown',limit:3};
  const back=recover(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.rival,rival);
  assert.equal(switchTier(back,50),null);
  for(let n=1;n<4;n++)back.game=advance(back.game);
  const c=loadClub();
  const game={...back.game,fixture:id};
  assert.ok(recordGame(c,game,back.rival)>0);
  assert.equal(c.duel.name,'Visitor');
  assert.equal(recordGame(c,game,back.rival),0);
  assert.equal(c.boards,1);
  assert.equal(c.duel.name,'Visitor');
});

test('restore a debited draft or missing game without changing other boards or charging twice',async()=>{
  mock();
  const journal=await import('../public/play/bank.mjs?recovery');
  const s=createSession(fixture.seed,fixture.match,fixture,500,null,null,true);
  s.config.vip=true;
  s.game=quickPick(s.game);
  s.config.markers[s.game.picks[0]]='kept';
  const book=loadBoards();
  selectBoard(book,s);saveBoards(book);
  await kickoff(s);
  await journal.enter(s.game,s.config,'Device test');
  assert.equal(journal.readBank().cents,0);
  const tab=loadBoards();
  tab.current.game.picks.pop();
  assert.equal(recoverEntries(tab,journal.readBank()),1);
  assert.equal(tab.current.game.phase,'playing');
  assert.deepEqual(tab.current.game,s.game);
  assert.deepEqual(tab.current.config,s.config);
  assert.equal(recoverEntries(tab,journal.readBank()),0);
  const other=loadBoards();
  other.current=createSession(1234,0);
  quick(other.current,7);
  assert.equal(recoverEntries(other,journal.readBank()),1);
  assert.equal(other.current.game.seed,1234);
  assert.equal(other.other[0].game.phase,'playing');
  assert.equal(await journal.enter(s.game,s.config,'Retry').then(r=>r.repeated),true);
  assert.equal(journal.readBank().cents,0);
  const bad=structuredClone(journal.readBank());
  bad.tickets[Object.keys(bad.tickets)[0]]='500:98:1:4,4';
  assert.equal(recoverEntries(loadBoards(),bad),0);
});

test('a failed save cannot spend a practice entry or drop an unpaid final',async()=>{
  mock();
  const journal=await import('../public/play/bank.mjs?quota');
  const s=createSession(fixture.seed,fixture.match,fixture,10);
  s.game=quickPick(s.game);
  await kickoff(s);
  const store=localStorage.setItem;
  const blocked=()=>{throw new Error('Storage full');};
  localStorage.setItem=blocked;
  await assert.rejects(async()=>journal.enter(s.game,s.config,'Test'),{code:'WALLET_UNAVAILABLE'});
  assert.equal(journal.readBank().cents,500000);
  assert.deepEqual(journal.readBank().tickets,{});
  localStorage.setItem=store;
  await journal.enter(s.game,s.config,'Test');
  await finish(s);
  const tickets=structuredClone(journal.readBank().tickets);
  localStorage.setItem=blocked;
  await assert.rejects(async()=>journal.pay(s.game,s.config,{totals:[123]},'Final'),{code:'WALLET_UNAVAILABLE'});
  assert.deepEqual(journal.readBank().tickets,tickets);
  assert.equal(journal.readBank().cents,495000);
  localStorage.setItem=store;
  await journal.pay(s.game,s.config,{totals:[123]},'Final');
  assert.equal(journal.readBank().cents,495123);
  assert.deepEqual(journal.readBank().tickets,{});
});
