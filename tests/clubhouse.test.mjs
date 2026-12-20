import test from 'node:test'
import assert from 'node:assert/strict'
import { clubFlag, emblems } from '../public/play/clubhouse-art.mjs'
import { contribute, freshClub, normalizeHouse, passCode, readPass, routeSequence, scoreQuestion, eventSheet } from '../public/play/clubhouse-state.mjs'

test('a design pass carries preset art and event settings only',()=>{
  const club={ ...freshClub(), venue:'film-room', name:5, game:2, extras:['cup','pennants'], patches:emblems,
    playerName:'Sample', invite:'private', pick:12, room:'sensitive', pins:['star'] }
  const code=passCode(club)
  assert.equal(code,'v1-5262-012')
  assert.deepEqual(readPass(code),{venue:'film-room',name:5,game:2,extras:['cup','pennants'],patches:emblems})
  assert.ok(!eventSheet(club).includes('Sample'))
  for(const x of [null,{},'v1-9999-','v1-0000-3','v1-0000-'+'1'.repeat(101),code+'?extra',code+'\n',code+'<svg>',code+'#room=x']) assert.equal(readPass(x),null)
  for(const change of [{venue:'../private'},{extras:['unknown']},{name:'<x>'},{patches:['<img>']},{patches:'star'}]){
    assert.equal(passCode({...club,...change}),null)
    assert.deepEqual(normalizeHouse({club:{...club,...change}}).club,freshClub())
  }
  assert.doesNotMatch(clubFlag(['<img onload="">']),/<img|onload/)
})

test('visiting a club never overwrites home art, and pins are unique, local collectibles',()=>{
  const home=normalizeHouse({})
  const visit={...freshClub(),venue:'tailgate',patches:Array(99).fill('star')}
  const next=contribute(home,visit,'bolt',true)
  assert.deepEqual(next.profile.club,home.club)
  assert.equal(visit.patches.length,99)
  assert.equal(next.club.patches.length,100)
  assert.deepEqual(next.profile.pins,['bolt'])
  assert.equal(next.profile.archive.length,1)
  assert.equal(contribute(next.profile,next.club,'ball',true),null)
  const repeated=contribute(next.profile,visit,'bolt',true)
  assert.equal(repeated.profile.archive.length,1)
  assert.deepEqual(repeated.profile.pins,['bolt'])
  const local=contribute(repeated.profile,home.club,'star')
  assert.deepEqual(local.profile.club.patches,['star'])
  assert.deepEqual(local.profile.pins,['star','bolt'])
  assert.deepEqual(home,normalizeHouse({}))
  assert.equal(contribute(home,visit,'__proto__'),null)
})

test('100 local turns, a bounded gallery and all three free designs',()=>{
  let state=normalizeHouse({})
  for(let i=0;i<100;i++)state=contribute(state,state.club,emblems[i%3]).profile
  assert.equal(state.archive[0].length,108)
  assert.equal(state.pins.length,3)
  for(let n=0;n<15;n++){
    const patches=Array.from({length:99},(_,i)=>i<n?'bolt':'star')
    state=contribute(state,{...freshClub(),patches},'ball').profile
  }
  assert.equal(state.archive.length,8)
  assert.equal(new Set(state.archive).size,8)
  assert.equal(readPass(state.archive[0]).patches.at(-1),'ball')
})

test('each challenge has a playable sequence and a consistent score',()=>{
  const results=new Set()
  for(let n=0;n<100;n++){
    const seq=routeSequence(n)
    assert.equal(seq.length,3)
    assert.ok(seq.every(k=>emblems.includes(k)))
    const q=scoreQuestion(n)
    assert.equal(q.answer,q.home>q.final?0:q.home===q.final?1:2)
    results.add(q.answer)
  }
  assert.equal(results.size,3)
})
