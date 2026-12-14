import test from 'node:test'
import assert from 'node:assert/strict'
import { coachRoster } from '../public/play/coach-playbook.mjs'
import { correctCalls } from '../public/play/club.mjs'
import { scoringPeriods } from '../public/play/scoring.mjs'
import { createGame, toggle, lock, advance } from '../public/play/engine.mjs'
import { buildDuel, restoreDuel, duelCard, duelChoices, duelPanel, duelResult, suggestedDuel } from '../public/play/crew-duel.mjs'

const day = 86400000
const gameFor = (seed,pick=0) => {
  let g = lock(toggle(createGame(seed),pick))
  for (let n=0; n<4; n++) g = advance(g)
  return g
}
const relative = ([a,...others])=>others.map(i=>[
  (10 + Math.floor(i/10) - Math.floor(a/10))%10,
  (10 + i%10 - a%10)%10,
].join(',')).sort().join('|')

test('all 12 strategies cover the full grid with three distinct picks and a stable footprint',()=>{
  assert.equal(coachRoster.length,12)
  const shapes = new Set()
  for(const [index,g] of coachRoster.entries()) {
    const first = buildDuel(index,0)
    assert.equal(first.id,g.id)
    assert.equal(first.name,g.name)
    assert.equal(first.avatar,g.avatar)
    const pattern = relative(first.picks)
    shapes.add(pattern)
    const positions = [new Set(),new Set(),new Set()]
    for(let n=0;n<1800;n++) {
      const {picks} = buildDuel(index,n)
      assert.equal(picks.length,3)
      assert.equal(new Set(picks).size,3)
      assert.equal(relative(picks),pattern)
      picks.forEach((i,j)=>{
        assert.ok(Number.isInteger(i) && i>=0 && i<100)
        positions[j].add(i)
      })
    }
    assert.deepEqual(positions.map(s=>s.size),[100,100,100])
  }
  assert.equal(shapes.size,12)
})

test('beat the crew uses public guides and cycles the suggestion at midnight UTC',()=>{
  const seen = new Set()
  for(let d=0;d<12;d++) {
    const index = suggestedDuel(d*day)
    assert.equal(suggestedDuel((d+1)*day-1),index)
    seen.add(index)
    const choices = duelChoices(d*day)
    const card = duelCard(d*day)
    assert.ok(card.includes(coachRoster[index].name))
    assert.ok(card.includes(coachRoster[index].avatar))
    assert.match(card,/data-action="duels"/)
    assert.equal((choices.match(/cd-today/g)||[]).length,1)
    assert.match(choices,/at least one quarter call/)
    assert.deepEqual([...choices.matchAll(/data-action="duel" data-id="(\d+)"/g)].map(m=>+m[1]),coachRoster.map((_,i)=>i))
  }
  assert.equal(seen.size,12)
  assert.equal(suggestedDuel(-1),11)
  assert.equal(suggestedDuel(12*day),0)
})

test('save recovery accepts only the independent nonce and known opponent id',()=>{
  for(const n of [0,1,0xffffffff,'00000000000000000000000000000000','fe11982503ca377f00f2bc9167a9a39f']) {
    const first = buildDuel(3,n)
    const stored = {id:'flags',nonce:n,name:'<img onerror>',avatar:'https://invalid.test/',picks:[13,13,13]}
    assert.deepEqual(restoreDuel(stored),first)
    assert.deepEqual(restoreDuel({id:first.id,nonce:n}),first)
    assert.doesNotMatch(duelPanel(stored,{phase:'playing',quarters:[]}),/onerror|invalid\.test/)
  }
  for(const bad of [null,{},[],{id:'__proto__',nonce:0},{id:'constructor',nonce:0},{id:'b',nonce:-1}]){
    assert.equal(restoreDuel(bad),null)
    assert.equal(duelPanel(bad), '')
    assert.equal(duelResult(bad), null)
  }
  for (const index of [-1,12,'1',null,undefined,NaN,1.5]) assert.equal(buildDuel(index,0),null)
  for (const n of [NaN,null,undefined,-1,2**32,3.2,true,'1','Z'.repeat(32),[],{}]) assert.equal(buildDuel(0,n),null)
})

test('hidden picks are identical on screen before lock, with no reads of the seed, score or player choices',()=>{
  const hidden = new Proxy({phase:'picking'},{get(target,key) {
    assert.equal(key,'phase')
    return target[key]
  }})
  const forbidden = new Proxy([],{get(){throw Error('future call read')}})
  for (const [i] of coachRoster.entries()) {
    const first = buildDuel(i,8810368), other = buildDuel(i,4451566)
    const panel = duelPanel(first,hidden,forbidden)
    assert.equal(panel,duelPanel(other,hidden,forbidden))
    assert.doesNotMatch(panel,/#\d+|8810368|4451566|<table|cd-points/)
    assert.match(panel,/Hidden picks/)
    const safe = duelResult(first,hidden,forbidden)
    assert.equal(safe.complete,false)
    assert.equal(safe.winner,null)
    assert.deepEqual(Object.keys(safe).sort(),
      ['id','name','avatar','playerHits','opponentHits','periods','playerCorrect','opponentCorrect','callsMade','complete','winner','decidedBy'].sort())
  }
})

test('completed quarters reveal only their own calls, with no data leakage about future calls',()=>{
  const opponent = buildDuel(8,108)
  const game = gameFor(22)
  const partial = {...game,quarters:game.quarters.slice(0,2),phase:'playing'}
  const calls = ['home','away','tie','away']
  assert.equal(duelPanel(opponent,partial,calls),duelPanel(opponent,partial,['home','away','home','home']))
  const view = duelPanel(opponent,partial,calls)
  assert.match(view,/scope="row">Q1/)
  assert.match(view,/scope="row">Q2/)
  assert.doesNotMatch(view,/scope="row">Q[34]/)
  for(const i of opponent.picks) assert.ok(view.includes('#'+String(i+1).padStart(2,'0')))
  const stats = duelResult(opponent,partial,calls)
  assert.equal(stats.complete,false)
  assert.equal(stats.decidedBy,null)
  assert.equal(stats.callsMade,2)
  assert.equal(stats.playerCorrect,correctCalls(partial.quarters,calls))
  const clone = structuredClone(partial)
  delete clone.seed
  delete clone.homeDigits
  delete clone.awayDigits
  assert.deepEqual(duelResult(opponent,clone,calls),stats)
})

test('shared squares score for both, direct hits beat any prediction and Q4 plus OT yield five scoring periods',()=>{
  const opponent = buildDuel(6,122)
  const board = gameFor(22,74)
  assert.equal(duelResult(opponent,board).playerHits,1)
  assert.equal(duelResult(opponent,board).periods,5)
  const game = {...board,picks:[...opponent.picks]}
  const overlap = opponent.picks[1]
  const shared = game.quarters.map((q,i)=>i===3 ? {...q,index:overlap,regulation:{...q.regulation,index:overlap}} : {...q,index:overlap})
  const same = {...game,quarters:shared}
  const tied = duelResult(opponent,same)
  assert.equal(tied.playerHits,5)
  assert.equal(tied.opponentHits,5)
  assert.equal(tied.decidedBy,'tie')
  assert.equal(tied.winner,'tie')
  assert.equal(tied.callsMade,0)
  const html = duelPanel(opponent,same,['home','home','away','away','tie'])
  assert.equal((html.match(/scope="row"/g)||[]).length,4)
  assert.match(html,/Q4\+OT/)
  assert.match(html,/×5/)
  const noOverlap = [0,1,2,3].find(i=>!game.picks.includes(i))
  const lost = duelResult(opponent,{...same,picks:[noOverlap]},['home','home','away','away'])
  assert.equal(lost.winner,'opponent')
  assert.equal(lost.decidedBy,'hits')
  const victory = duelResult(opponent,{...same,picks:[noOverlap],quarters:shared.map(q=>({...q,index:noOverlap}))},['away','away','home','home'])
  assert.equal(victory.playerHits,4)
  assert.equal(victory.opponentHits,1)
  assert.equal(victory.winner,'you')
  assert.equal(victory.decidedBy,'hits')
})

test('calls settle a tied score only when the player participates, with four calls even in OT',()=>{
  const game = gameFor(22,0)
  const all = game.quarters.map((q,i)=>{
    const previous = game.quarters[i-1]
    const gap = q.home-q.away-(previous?.home||0)+(previous?.away||0)
    return gap>0?'home':gap<0?'away':'tie'
  })
  assert.equal(correctCalls(game.quarters,all),4)
  const wrong = all.map(c=>c==='home'?'away':'home')
  const opponents = Array.from({length:128},(_,i)=>buildDuel(2,i))
  const contender = opponents.find(d=>{
    const outcome = duelResult(d,game)
    return outcome.opponentHits===0 && outcome.opponentCorrect>0 && outcome.opponentCorrect<4
  })
  assert.ok(contender)
  const skipped = duelResult(contender,game,[undefined,'__proto__',null,'<img>'])
  assert.equal(skipped.winner,'tie')
  assert.equal(skipped.decidedBy,'tie')
  assert.equal(skipped.callsMade,0)
  const win = duelResult(contender,game,[...all,'home'])
  assert.equal(win.playerCorrect,4)
  assert.equal(win.callsMade,4)
  assert.equal(win.winner,'you')
  assert.equal(win.decidedBy,'calls')
  const lost = duelResult(contender,game,wrong.slice(0,1))
  assert.equal(lost.winner,'opponent')
  assert.equal(lost.decidedBy,'calls')
  const mixed = all.map((c,i)=>i<win.opponentCorrect?c:wrong[i])
  assert.equal(duelResult(contender,game,mixed).winner,'tie')
})

test('all 12 opponents have unique voices and do not mutate any board or calls',()=>{
  const greetings = new Set(), finishes = new Set()
  const game = gameFor(22,74), calls = ['home','away','tie','away']
  for(const [i] of coachRoster.entries()){
    const duel = buildDuel(i,0x12345678)
    const snapshot = structuredClone({duel,game,calls})
    const intro = duelPanel(duel,{phase:'picking'})
    const finish = duelPanel(duel,game,calls)
    greetings.add(intro.match(/cd-quote">([^<]+)/)[1])
    finishes.add(finish.match(/cd-quote">([^<]+)/)[1])
    assert.deepEqual({duel,game,calls},snapshot)
    assert.equal(duelResult(duel,game,calls).opponentHits,scoringPeriods(game.quarters).filter(q=>duel.picks.includes(q.index)).length)
  }
  assert.equal(greetings.size,12)
  assert.equal(finishes.size,12)
})
