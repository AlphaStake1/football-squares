import test from 'node:test';
import assert from 'node:assert/strict';
import { selectBoard, saveBoards, createSession, loadBoards, syncBoards, keyOf, storageKey } from '../public/play/sessions.mjs';
import { lock, quickPick, toggle, advance } from '../public/play/engine.mjs';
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

test('an unrelated pick in a second tab preserves an active credit board, receipt and replay',async()=>{
  mock();
  const first=loadBoards();
  saveBoards(first);
  const second=loadBoards();
  const s=createSession(fixture.seed,fixture.match,fixture,10);
  selectBoard(first,s);
  s.game=quickPick(s.game);
  await enter(s.game,s.config,'Weekly game');
  s.game=lock(s.game);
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
  for(let n=0;n<4;n++)s.game=advance(s.game);
  const receipt=settle(s.game,terms(s.config.tier),[{picks:s.game.picks,vip:false}],s.config.fill);
  await pay(s.game,s.config,receipt,'Weekly game');
  saveBoards(first);
  quick(second.current,1);
  saveBoards(second);
  assert.equal(loadBoards().other[0].game.phase,'final');
  assert.equal(readBank().cents,495000+receipt.totals[0]);
  assert.ok((await pay(s.game,s.config,receipt,'Weekly game')).repeated);
});

test('a stale draft, including a late digest, cannot roll back a locked game or a finished quarter',()=>{
  mock();
  const a=loadBoards(); quick(a.current);saveBoards(a);
  const b=loadBoards();
  a.current.game=advance(lock(a.current.game));saveBoards(a);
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

test('separate tabs can replay a completed game for free and never restore an erased save',()=>{
  mock();
  const a=loadBoards();
  const s=createSession(fixture.seed,fixture.match,fixture);
  selectBoard(a,s);s.game=lock(quickPick(s.game));
  for(let n=0;n<4;n++)s.game=advance(s.game);
  saveBoards(a);
  const b=loadBoards();
  selectBoard(a,createSession(fixture.seed,fixture.match,fixture));
  saveBoards(a);
  assert.equal(syncBoards(b),true);
  assert.equal(b.current.game.phase,'picking');
  assert.equal(b.current.config.tier,0);
  localStorage.removeItem(storageKey);
  assert.equal(syncBoards(b),'erased');
  assert.equal(saveBoards(b),false);
  assert.equal(localStorage.getItem(storageKey),null);
});

test('more than twelve finished boards trim only completed games',()=>{
  mock();
  const book=loadBoards();quick(book.current,99);
  for(let seed=1;seed<=18;seed++){
    const board=createSession(seed,0);
    board.game=lock(quickPick(board.game));
    for(let n=0;n<4;n++)board.game=advance(board.game);
    selectBoard(book,board);
  }
  selectBoard(book,createSession(19,0));
  saveBoards(book);
  const saved=loadBoards();
  assert.equal(saved.other.filter(s=>s.game.phase==='final').length,12);
  assert.equal(saved.other.at(-1).game.picks[0],99);
});
