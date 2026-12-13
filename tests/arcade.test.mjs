import test from 'node:test'
import assert from 'node:assert/strict'
import { flight, readRoute } from '../public/play/arcade.mjs'

test('uprights, minimum height and centered shot bonuses', () => {
  const calm = { yards: 25, wind: 0 }
  assert.equal(flight(calm,0,53).points,5)
  assert.equal(flight(calm,0,20).points,0)
  assert.equal(flight(calm,0,20).status,'Too short')
  assert.equal(flight(calm,-10,53).status,'Wide left')
  assert.equal(flight(calm,10,53).status,'Wide right')
  assert.equal(flight(calm,5,72).points,3)
})

test('crosswind has a direction and final kick is achievable', () => {
  const storm = { yards: 54, wind: -14 }
  assert.equal(flight(storm,0,82).status,'Wide left')
  assert.equal(flight(storm,7,82).points,5)
  assert.equal(flight({...storm,wind:14},-7,82).points,5)
})

test('a missed route clears partial progress and costs one life', () => {
  const start = {route:[2,1], index:0, score:0, lives:2, phase:'input'}
  const partial = readRoute(start,2)
  assert.equal(partial.index,1)
  assert.equal(partial.score,0)
  const miss = readRoute(partial,3)
  assert.equal(miss.lives,1)
  assert.equal(miss.index,0)
  assert.equal(miss.score,0)
  const lost = readRoute({...miss,phase:'input'},0)
  assert.equal(lost.done,true)
  assert.equal(readRoute(lost,1),lost)
})

test('perfect run awards 27 points once', () => {
  let state={score:0,lives:2}
  for (let length=2;length<=7;length++) {
    const route=Array.from({length},(_,i)=>i%4)
    state=route.reduce(readRoute,{...state,phase:'input',index:0,route})
    assert.equal(state.phase,'match')
    assert.equal(state.done,length===7)
  }
  assert.equal(state.score,27)
  assert.equal(readRoute(state,2).score,27)
})
