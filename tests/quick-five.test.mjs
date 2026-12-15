import test from 'node:test'
import assert from 'node:assert/strict'
import { quickPick, toggle } from '../public/play/engine.mjs'
import { chooseQuick, canChooseQuick, createSession, recover, selectBoard } from '../public/play/sessions.mjs'
import { prepareOpening, prepareQuarter, challengeSession } from '../public/play/practice.mjs'
import { fixturesForWeek } from '../public/play/season-fixtures.mjs'
import { loadClub, recordGame, shareGame, readChallenge } from '../public/play/club.mjs'
import { exportDraw } from '../public/play/guide.mjs'
import { verifyDraw } from '../public/play/proof.mjs'
import { coachReply } from '../public/play/coach-playbook.mjs'

const data=new Map()
Object.defineProperties(globalThis,{
  localStorage:{value:{getItem:key=>data.get(key)??null,setItem:(k,v)=>data.set(k,v)},configurable:true},
  location:{value:new URL('https://example.test/play/#board'),configurable:true},
})
test.beforeEach(()=>data.clear())
const fresh=()=>chooseQuick(createSession(31,2),5)
const saved=s=>recover(JSON.parse(JSON.stringify(s)))

async function finish(s) {
  if(!s.game.picks.length) s.game=quickPick(s.game)
  Object.assign(s,await prepareOpening(s,false))
  assert.deepEqual(saved(s),s)
  for(let i=0;i<4;i++){
    s.calls.push('tie')
    Object.assign(s,await prepareQuarter(s))
    assert.deepEqual(saved(s),s)
  }
  return s
}

test('Quick Three is the default and a format change keeps the choices and never draws',()=>{
  const initial=createSession(31,2)
  assert.deepEqual(initial.game.picks,[])
  assert.equal(initial.game.limit,undefined)
  initial.game=[9,11,99].reduce(toggle,initial.game)
  initial.config.markers[9]='marker'
  const more=chooseQuick(initial,5)
  assert.equal(more.game.quickFive,true)
  assert.deepEqual(more.game.picks,[9,11,99])
  assert.deepEqual(more.game.draw,[])
  assert.deepEqual(more.config,initial.config)
  assert.deepEqual(chooseQuick(more,3),initial)
  more.game=quickPick(more.game)
  const snapshot=structuredClone(more)
  assert.equal(more.game.picks.length,5)
  assert.equal(chooseQuick(more,3),null)
  assert.deepEqual(more,snapshot)
  assert.deepEqual(saved(more),more)
})

test('weekly, VIP, legacy, crew, Game night, links, replays and locked boards are fixed',async()=>{
  const fixture=fixturesForWeek(1)[0]
  const s=fresh()
  for(const next of [
    createSession(31,2,null,0,null,null,false,1),createSession(31,2,fixture),
    createSession(31,2,fixture,100,null,null,true),{...s,party:{}},{...s,duel:{}},
    {...s,rival:{}},{...s,config:{...s.config,replay:true}},await finish(fresh())
  ]){
    assert.equal(canChooseQuick(next),false)
    assert.equal(chooseQuick(next,3),null)
    assert.equal(chooseQuick(next,5),null)
  }
  for(const invalid of [{...s,party:{}},{...s,duel:{}},{...s,config:{...s.config,fixture:fixture.id}},
    {...s,game:{...s.game,limit:10}},{...s,game:{...s.game,quickFive:undefined}}])
    assert.equal(saved(invalid),null)
})

test('Quick Five links use only a cap, matchup, nickname and picks and play an independent game',async()=>{
  const s=await finish(fresh())
  location.href=await shareGame(s.game,{name:'Guest'})
  const slip=JSON.parse(decodeURIComponent(location.hash.slice(11)))
  assert.deepEqual(slip,{version:3,match:2,picks:s.game.picks,limit:5,name:'Guest'})
  const friend=challengeSession(readChallenge())
  assert.equal(friend.game.quickFive,true)
  assert.equal(friend.game.limit,5)
  assert.deepEqual(friend.game.draw,[])
  assert.deepEqual(saved(friend),friend)
  await finish(friend)
  assert.notDeepEqual(friend.game.draw,s.game.draw)
  const club=loadClub()
  assert.ok(recordGame(club,friend.game,friend.rival,friend.calls)>0)
  assert.equal(club.duel.name,'Guest')
  assert.equal(club.history[0].quickFive,true)
  for(const bad of [{...slip,limit:10},{...slip,quickFive:true},{...slip,draw:s.game.draw}]) {
    location.hash='challenge='+encodeURIComponent(JSON.stringify(bad))
    assert.equal(readChallenge(),null)
  }
})

test('rematching the Daily or history keeps the format, recorded score and original award',async()=>{
  const first=await finish(fresh())
  const club=loadClub()
  recordGame(club,first.game,null,first.calls)
  const xp=club.xp
  const original=loadClub().history[0]
  const book={current:first,other:[]}
  const daily=createSession(first.game.seed,first.game.match)
  selectBoard(book,daily)
  const {seed,match,version,limit,picks,quickFive}=original
  const rival={seed,match,version,limit,picks,quickFive,name:club.name}
  for(const rematch of [daily,challengeSession(rival,original)]){
    assert.equal(rematch.game.quickFive,true)
    assert.equal(rematch.config.replay,true)
    await finish(rematch)
    assert.deepEqual(rematch.game.draw,first.game.draw)
    assert.deepEqual(rematch.game.quarters.map(q=>[q.home,q.away]),first.game.quarters.map(q=>[q.home,q.away]))
    assert.equal(recordGame(club,rematch.game,rematch.rival,rematch.calls),0)
    assert.equal(club.xp,xp)
  }
})

test('the public receipt and the crew explain the new mode without including personal data',async()=>{
  const s=await finish(fresh())
  const receipt=exportDraw(s)
  assert.equal(receipt.quickFive,true)
  assert.equal(await verifyDraw(receipt),true)
  for(const key of ['name','picks','calls','markers'])assert.ok(!Object.hasOwn(receipt,key))
  delete receipt.quickFive
  assert.equal(await verifyDraw(receipt),false)
  const ask=question=>coachReply({state:{game:s.game,view:'board'},question,id:'b'}).body
  assert.match(ask('How does Quick Five work?'),/last drive.*Q2 and Q4/)
  assert.match(ask('What are the board rules?'),/Quick Five.*digit shuffle/)
})
