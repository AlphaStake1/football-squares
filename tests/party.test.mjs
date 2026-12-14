import test from 'node:test'
import assert from 'node:assert/strict'
import {createParty, restoreParty, partyToggle, partyClear, partyQuick, partyNext, standings} from '../public/play/party.mjs'

test('party name normalization rejects ambiguous, unsafe or invalid rosters', () => {
  assert.equal(createParty(['  José   R ', '李'])?.players[0].name, 'José R')
  for (const names of [null, [], ['a'], ['a','b','c','d','e'], ['<b>','Q'], ['é','E\u0301'], ['x',' X '], ['x',''], ['x','a'.repeat(17)], ['Q',null]]) {
    assert.equal(createParty(names),null)
  }
})

test('invalid actions preserve identity and clearing never unlocks previous picks', () => {
  const start = createParty(['A','B'])
  assert.equal(partyNext(start),start)
  for(const n of [-1,100,2.5,NaN,'4']) assert.equal(partyToggle(start,n),start)
  const full = [0,1,99].reduce(partyToggle,start)
  assert.equal(partyToggle(full,4),full)
  assert.equal(partyQuick(full,3),full)
  const less = partyToggle(full,1)
  assert.deepEqual(less.players[0].picks,[0,99])
  assert.deepEqual(full.players[0].picks,[0,1,99])
  const second = partyNext(less)
  assert.equal(partyToggle(second,99),second)
  assert.deepEqual(partyClear(partyToggle(second,1)),second)
  const end = partyNext(partyToggle(second,2))
  for (const fn of [partyNext,partyQuick,partyToggle,partyClear]) assert.equal(fn(end,2),end)
})

test('quick pick fills all seats deterministically without collisions', () => {
  for (const seed of [0,1,99,543213,0xffffffff]) {
    let p = partyToggle(createParty(['A','B','C','D']),52)
    while(p.turn < 4) {
      const next = partyQuick(p,seed)
      assert.deepEqual(partyQuick(p,seed),next)
      p = partyNext(next)
      assert.deepEqual(restoreParty(p),p)
    }
    assert.equal(p.players[0].picks[0],52)
    assert.equal(new Set(p.players.flatMap(player=>player.picks)).size,12)
  }
})

test('restore validates every seat and clones nested picks', () => {
  const snapshot = (turn,x,y) => ({turn,players:[{name:'A',picks:x},{name:'B',picks:y}]})
  for (const bad of [null,{},snapshot(0,[],[1]), snapshot(2,[1],[]),snapshot(3,[1],[2]),snapshot(1,[0],[0]),snapshot(1,[1,1],[]),snapshot(1,[1],[5,8,12,30]),snapshot(0,[100],[]),snapshot(0,Array(1),[])]) assert.equal(restoreParty(bad),null)
  const orig = snapshot(1,[2],[4])
  const copy = restoreParty(orig)
  copy.players[0].picks.pop()
  assert.deepEqual(orig.players[0].picks,[2])
})

test('repeated quarter winners count each time and ties retain seat order', () => {
  let party = createParty(['A','B','C'])
  for (const i of [4,9,15]) party = partyNext(partyToggle(party,i))
  const table = standings(party,[9,4,15,15].map(index=>({index})))
  assert.deepEqual(table.map(p=>[p.seat,p.hits]),[[2,2],[0,1],[1,1]])
})

test('game-night standings include the end of regulation and overtime separately', () => {
  let party = createParty(['Home','Away','Guest'])
  for (const i of [74,14,68]) party = partyNext(partyToggle(party,i))
  const periods = [{index:65},{index:68},{index:45},{index:14,regulation:{index:74}}]
  assert.deepEqual(standings(party,periods).map(p=>[p.seat,p.hits]),[[0,1],[1,1],[2,1]])
})
