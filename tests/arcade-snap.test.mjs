import test from 'node:test'
import assert from 'node:assert/strict'
import { dailySnap, readSnap, SNAP_MS } from '../public/play/arcade-snap.mjs'

test('the daily grid is deterministic across devices and changes with the UTC day',()=>{
  const start = 20801
  assert.deepEqual(dailySnap(start),dailySnap(start))
  assert.notDeepEqual(dailySnap(start),dailySnap(start+1))
  assert.throws(()=>dailySnap(NaN),RangeError)
  assert.throws(()=>dailySnap(-1),RangeError)
  assert.throws(()=>dailySnap(0.25),RangeError)
})

test('a year of daily calls has one exact winner per call, with every row and column visited',()=>{
  const digits=[0,1,2,3,4,5,6,7,8,9]
  for(let n=20450;n<20816;n++) {
    const deck=dailySnap(n)
    const {homeDigits,awayDigits,calls} = deck
    assert.deepEqual([...homeDigits].sort(),digits)
    assert.deepEqual([...awayDigits].sort(),digits)
    assert.deepEqual(calls.map(q=>q.home%10).sort(),digits)
    assert.deepEqual(calls.map(q=>q.away%10).sort(),digits)
    assert.equal(new Set(calls.map(q=>q.index)).size,10)
    for(const call of calls){
      assert.equal(call.options.length,4)
      assert.equal(new Set(call.options).size,4)
      const exact=awayDigits.indexOf(call.away%10)*10+homeDigits.indexOf(call.home%10)
      assert.equal(call.index,exact)
      assert.equal(call.options[call.correct],exact)
      assert.ok(call.options.every(i=>i>=0 && i<100 && Number.isInteger(i)))
    }
  }
})

test('daily timeouts, wrong answers and repeats preserve a single result per call',()=>{
  const call = dailySnap(20000).calls[0]
  const live = Object.freeze({score:0,timed:true,outcomes:Object.freeze([]),phase:'live'})
  const late = readSnap(live,call,call.correct,SNAP_MS)
  assert.equal(late.late,true)
  assert.equal(late.score,0)
  const tooLate = readSnap(live,call,null,SNAP_MS+10)
  assert.deepEqual(tooLate,late)
  const correct = readSnap(live,call,call.correct,SNAP_MS-1)
  assert.equal(correct.score,10)
  assert.equal(correct.phase,'review')
  assert.equal(readSnap(correct,call,call.correct,1000),correct)
  assert.equal(readSnap(live,call,(call.correct+1)%4,100).score,0)
  assert.equal(readSnap(live,call,-1,1000),live)
  assert.equal(readSnap(live,call,4,1000),live)
  assert.equal(readSnap(live,call,call.correct,NaN),live)
  assert.equal(readSnap(live,call,call.correct,-100),live)
  assert.equal(readSnap({...live,timed:false},call,call.correct,SNAP_MS*40).score,10)
})

test('ten correct answers score exactly 100 and stop further accumulation',()=>{
  const deck = dailySnap(21000)
  let state = {score:0,timed:true,outcomes:[]}
  for(const call of deck.calls) state=readSnap({...state,phase:'live'},call,call.correct,100)
  assert.deepEqual(state.outcomes,Array(10).fill(true))
  assert.equal(state.score,100)
  assert.equal(state.phase,'done')
  assert.equal(readSnap(state,deck.calls[0],0,100),state)
})
