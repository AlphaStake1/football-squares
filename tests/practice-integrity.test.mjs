import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { advance, createGame, lock, quickPick, toggle, restoreGame } from '../public/play/engine.mjs'
import { createSession, recover, selectBoard, keyOf, saveBoards, storageKey } from '../public/play/sessions.mjs'
import { dailyMatch, readChallenge, shareGame, correctCalls, loadClub, recordGame } from '../public/play/club.mjs'
import { challengeSession, prepareOpening, prepareQuarter, weeklyRematch } from '../public/play/practice.mjs'
import { fixturesForWeek, simulate, practiceId } from '../public/play/season-fixtures.mjs'
import { scoringPeriods, periodResults } from '../public/play/scoring.mjs'
import { readSeason, enroll, advancePass, saveSeason } from '../public/play/season-rewards.mjs'
import { standings, seatsFor } from '../public/play/season-standings.mjs'
import { receiptDialog } from '../public/play/season-views.mjs'

const regular = Array.from({length:18}, (_,i)=>fixturesForWeek(i+1)).flat()
const f = regular[0]
const data = new Map()
Object.defineProperties(globalThis, {
  localStorage:{configurable:true,value:{getItem:key=>data.get(key)??null, setItem:(k,v)=>data.set(k,v)}},
  location:{configurable:true,value:new URL('https://example.test/play/?private=example#profile')},
})
test.beforeEach(()=>data.clear())

function fixedEntropy(t, domain) {
  let serial=0
  t.mock.method(crypto,'getRandomValues', bytes=>{
    const b = new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    for(let offset=0; offset<b.length; offset+=32)
      b.set(createHash('sha256').update(domain+'/'+serial++).digest().subarray(0,b.length-offset),offset)
    return bytes
  })
  return ()=>serial
}
const open = async s=>Object.assign(s,await prepareOpening(s,false))
const step = async s=>Object.assign(s,await prepareQuarter(s))
async function finish(s) {
  if(!s.game.picks.length)s.game=quickPick(s.game)
  await open(s)
  for(let i=0;i<4;i++)await step(s)
  return s
}
function oldSimulation({seed,match}) {
  let g=lock(toggle(createGame(seed,match),0))
  while(g.phase==='playing')g=advance(g)
  return g
}
function publicPicks(game) {
  return [...new Set([...scoringPeriods(game.quarters).map(p=>p.index),0,1,2])].slice(0,3)
}
function call(q,idx,list) {
  const delta=q.home-q.away-(list[idx-1]?.home||0)+(list[idx-1]?.away||0)
  return delta===0?'tie':delta>0?'home':'away'
}
const hitCount=g=>scoringPeriods(g.quarters).filter(q=>g.picks.includes(q.index)).length
const payload=link=>JSON.parse(decodeURIComponent(new URL(link).hash.slice(11)))

for (const kind of ['Quick','weekly']) test(kind+' · 2,000 full saved drafts and public simulations give no advance result',async t=>{
  // Public information includes both known IDs, all prior results, the
  // scheduled bracket and the link. Fixed input vectors keep this test stable.
  const count=fixedEntropy(t,'practice-visibility/'+kind)
  let legacy=0, hits=0, predicted=0, periods=0
  for(let n=0;n<2000;n++){
    const fixture=kind==='weekly'?regular[n%regular.length]:null
    const id=n*170003, match=n%4
    const s=createSession(id,match,fixture,fixture?10:0)
    const before=count()
    const reference=fixture && n%2===0 ? simulate(fixture) : oldSimulation(s.game)
    s.game=publicPicks(reference).reduce(toggle,s.game)
    legacy+=hitCount({...reference,picks:s.game.picks})
    assert.equal(saveBoards({current:s,other:[],sound:false}),true)
    const draft=JSON.parse(data.get(storageKey))
    assert.deepEqual(draft.game.draw,[])
    assert.equal(draft.config.salt+draft.config.digest+draft.config.receipt,'')
    assert.equal(draft.config.replayDraw,undefined)
    assert.deepEqual(Object.keys(payload(await shareGame({...s.game,fixture:fixture?.id},{name:'Guest'}))).sort(),
      (fixture?['fixture','limit','match','name','picks','version']:['match','name','picks','version']))
    assert.equal(count(),before)
    await open(s)
    assert.equal(count(),before+2)
    const calls=reference.quarters.map(call)
    for(let i=0;i<4;i++){
      s.calls[i]=calls[i]
      assert.equal(s.game.draw.length,i+1)
      assert.equal(s.config.receipt,'')
      assert.equal(s.game.quarters.length,i)
      await step(s)
      assert.equal(count(),before+3+i)
    }
    predicted+=correctCalls(s.game.quarters,calls)
    hits+=hitCount(s.game)
    periods+=scoringPeriods(s.game.quarters).length
    if(n<regular.length)assert.deepEqual(recover(s),s)
  }
  t.diagnostic(`${kind}: ${hits} hits / 2,000 games (${periods} periods), ${legacy} on the legacy reference, ${predicted}/8000 calls matched`)
  assert.ok(legacy/2000>3.25)
  assert.ok(hits/2000>0.085 && hits/2000<0.16)
  assert.ok(predicted<4000)
})

test('daily and link challenges compare current picks without importing results',async t=>{
  fixedEntropy(t,'daily')
  const today=dailyMatch(20300)
  const s=createSession(today.seed,today.match)
  s.game=quickPick(s.game)
  const link=await shareGame(s.game,{name:'Coach 1'})
  assert.deepEqual(payload(link),{version:3,match:today.match,name:'Coach 1',picks:s.game.picks})
  location.href=link
  const slip=readChallenge()
  assert.deepEqual(slip,payload(link))
  const other=challengeSession(slip)
  const next=createSession(today.seed,today.match)
  await finish(s)
  await finish(other)
  await finish(next)
  assert.equal(s.game.seed,next.game.seed)
  for(const g of [other.game,next.game]) assert.ok(g.draw.every(v=>!s.game.draw.includes(v)))
  assert.deepEqual(other.rival.picks,s.game.picks)
  assert.equal(await shareGame(s.game,{name:'Coach 1'}),link)
  const club=loadClub()
  assert.ok(recordGame(club,s.game)>0)
  assert.equal(recordGame(club,next.game),0)
  assert.deepEqual(loadClub().history[0].draw,s.game.draw)
})

test('pick slips reject result fields, bad fixture caps and extra data including old seeds',async()=>{
  const initial={version:3,name:'Guest',match:f.match,picks:[8,28,38]}
  const valid={...initial,fixture:f.id,limit:5}
  for(const item of [initial,valid,{...valid,limit:10}]){
    location.hash='challenge='+encodeURIComponent(JSON.stringify(item))
    assert.deepEqual(readChallenge(),item)
  }
  for(const x of [null,42,{...initial,version:4},{...initial,seed:1},{...initial,draw:[]},
    {...initial,score:1},{...initial,picks:[]},{...initial,picks:[4,4]},
    {...initial,picks:[8,18,39,29]},{...initial,name:'<player>'},{...initial,limit:10},
    {...valid,fixture:7},{...valid,match:(f.match+1)%4},{...valid,limit:3}]){
    location.hash='challenge='+encodeURIComponent(JSON.stringify(x))
    assert.equal(readChallenge(),null)
  }
  const legacy=lock(toggle(createGame(22),9))
  assert.equal(payload(await shareGame(legacy,{name:'Guest'})).version,3)
  const final=oldSimulation(legacy)
  location.href=await shareGame(final,{name:'Guest'})
  assert.deepEqual(readChallenge(),{seed:22,match:0,name:'Guest',picks:[0]})
  const copy=challengeSession(readChallenge())
  copy.game=toggle(copy.game,0)
  await finish(copy)
  assert.deepEqual(copy.game,final)
})

test('a five- or ten-pick weekly invitation stays independent of an open weekly ticket',async t=>{
  fixedEntropy(t,'friendly')
  const original=createSession(0,0,f,10)
  original.game=quickPick(original.game)
  const book={current:original,other:[],sound:false}
  for(const limit of [5,10]){
    const sender=createSession(0,0,f,0,null,null,limit===10)
    await finish(sender)
    location.href=await shareGame({...sender.game,fixture:f.id},{name:'Guest '+limit})
    const slip=readChallenge()
    assert.equal(slip.limit,limit)
    const challenge=challengeSession(slip)
    selectBoard(book,challenge,{fresh:true})
    assert.equal(challenge.config.tier,0)
    assert.equal(challenge.game.limit,limit)
    assert.equal(challenge.game.seed,practiceId(f))
    assert.equal(challenge.config.replayDraw,undefined)
    assert.ok(book.other.includes(original))
    assert.notEqual(keyOf(challenge),keyOf(original))
    await finish(challenge)
    assert.notDeepEqual(challenge.game.draw,sender.game.draw)
    assert.deepEqual(recover(challenge),challenge)
  }
  await finish(original)
  const repeat=weeklyRematch(f,original.game)
  await finish(repeat)
  assert.deepEqual(repeat.game.draw,original.game.draw)
  assert.equal(repeat.config.tier,0)
  assert.equal(repeat.config.replay,true)
  const legacy=weeklyRematch(f,simulate(f))
  await finish(legacy)
  assert.equal(legacy.game.version,undefined)
  assert.deepEqual(legacy.game.homeDigits,simulate(f).homeDigits)
  const archived=weeklyRematch(f)
  assert.equal(archived.config.replay,true)
  assert.equal(archived.config.replayDraw,undefined)
  assert.equal(archived.game.version,3)
})

test('season pass never precomputes unplayed games and replays all 285 separate assignments',t=>{
  const serial=fixedEntropy(t,'pass')
  assert.equal(enroll('full',1,1),true)
  assert.deepEqual(readSeason().passes.full.results,{})
  assert.equal(serial(),0)
  assert.equal(advancePass('full',1),true)
  const first=readSeason().passes.full
  assert.deepEqual(Object.keys(first.results),regular.filter(f=>f.week===1).map(f=>f.id))
  const before=standings(first,1).receipts
  assert.equal(advancePass('full',22),true)
  const pass=readSeason().passes.full
  assert.equal(Object.keys(pass.results).length,285)
  assert.deepEqual(standings(pass,1).receipts,before)
  const total=serial()
  const all=standings(pass,1)
  const transcripts=new Set()
  const seen=new Set()
  const independentTotals=Array(100).fill(0)
  for(let w=1;w<=22;w++){
    const {receipts}=standings(pass,w)
    for(const {fixture,game,entries,home,away} of receipts){
      assert.deepEqual(restoreGame(game),game)
      assert.notEqual(game.seed,fixture.seed)
      assert.notEqual(game.seed,practiceId(fixture))
      assert.notDeepEqual(game.homeDigits,simulate(fixture).homeDigits)
      assert.equal(game.quarters[3].home,home)
      assert.equal(game.quarters[3].away,away)
      const seats=seatsFor(fixture,pass)
      assert.equal(new Set(seats).size,100)
      const hits=periodResults(game,fixture.round).flatMap(period=>period.hits)
      for(const hit of hits)independentTotals[seats.indexOf(hit.index)]+=hit.green
      assert.equal(entries[0].square,seats[0])
      seen.add(fixture.id)
      for(const d of game.draw)transcripts.add(d)
    }
  }
  assert.equal(seen.size,285)
  assert.equal(transcripts.size,5*285)
  for(const row of all.field)assert.equal(row.green,independentTotals[row.seat])
  const [,html]=receiptDialog(pass,{receipt:1,seat:0},f.id)
  const q=before[0].game.quarters.at(-1)
  assert.ok(html.includes(q.away+'–'+q.home))
  assert.equal(serial(),total)
  assert.equal(advancePass('full',22),false)
})

test('pass records reject missing or premature draws while unversioned seasons retain the original scores',t=>{
  fixedEntropy(t,'late-join')
  assert.equal(enroll('half',12,1,2),true)
  const late=readSeason().passes.half
  assert.equal(Object.keys(late.results).length,regular.filter(f=>f.week===10||f.week===11).length)
  assert.equal(standings(late).games,0)
  const damaged=structuredClone(late)
  delete damaged.results[Object.keys(damaged.results)[0]]
  for(const pass of [damaged,{...late,version:4},{...late,results:{...late.results,unknown:'1'.repeat(192)}}]){
    saveSeason({passes:{half:pass}})
    assert.equal(readSeason().passes.half,undefined)
  }
  const legacy={type:'full',joined:1,count:1,conference:0,through:1}
  saveSeason({passes:{full:legacy}})
  assert.deepEqual(readSeason().passes.full,legacy)
  assert.equal(advancePass('full',2),true)
  const old=readSeason().passes.full
  assert.deepEqual(standings(old,1).receipts[0].game,simulate(f))
  assert.equal(old.results,undefined)
})

test('a recovered tab keeps a newer season and its results after a failed write',async t=>{
  fixedEntropy(t,'pass-rollback')
  const a = await import('../public/play/season-rewards.mjs?rollback-first')
  const b = await import('../public/play/season-rewards.mjs?rollback-second')
  const setter = localStorage.setItem
  assert.equal(a.enroll('full',1,0),true)
  const blocked=t.mock.method(localStorage,'setItem',()=>{throw Error('full')})
  assert.equal(a.advancePass('full',1),true)
  assert.equal(a.temporarySeason(),true)
  const old=a.readSeason().passes.full
  blocked.mock.restore()
  assert.equal(localStorage.setItem,setter)
  assert.equal(b.advancePass('full',8),true)
  const newer=b.readSeason().passes.full
  assert.notDeepEqual(old.results[f.id],newer.results[f.id])
  a.recordActivity('share','different')
  assert.deepEqual(b.readSeason().passes.full,newer)
  assert.equal(a.temporarySeason(),false)
  assert.equal(b.readSeason().activities.length,1)
})

test('a club switching back from memory respects another tab’s results',async t=>{
  const a = await import('../public/play/club.mjs?rollback-first')
  const b = await import('../public/play/club.mjs?rollback-second')
  const saved=a.loadClub()
  assert.equal(a.saveClub(saved),true)
  const blocked=t.mock.method(localStorage,'setItem',()=>{throw Error('full')})
  a.recordArcade(saved,'kick',8)
  blocked.mock.restore()
  const newer=b.loadClub()
  b.recordArcade(newer,'rush',9)
  a.recordArcade(saved,'snap',10)
  const c=b.loadClub()
  assert.equal(c.rush,1)
  assert.equal(c.snap,1)
  assert.equal(c.kick,0)
})

test('an old paid draft without an emergency copy becomes free and follows its completed transcript',async t=>{
  fixedEntropy(t,'old-recovery')
  const {recoverEntries}=await import('../public/play/sessions.mjs')
  const original=createSession(0,0,f,10)
  original.game=quickPick(original.game)
  const draft=structuredClone(original)
  await open(original)
  for(let i=0;i<3;i++)await step(original)
  const playing=structuredClone(original)
  await step(original)
  for(const s of [draft,playing]){
    const book={current:s,other:[]}
    const id=s.game.seed+':'+s.game.match
    const bank={seen:['entry:'+id,'prize:'+id],tickets:{}}
    assert.equal(recoverEntries(book,bank,[{...original.game,fixture:f.id}]),1)
    assert.equal(s.config.tier,0)
    assert.equal(s.config.replay,true)
    assert.deepEqual(recover(s),s)
    if(s.game.phase==='playing')await step(s)
    else await finish(s)
    assert.deepEqual(s.game,original.game)
  }
})
