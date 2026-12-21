import test from 'node:test'
import assert from 'node:assert/strict'
import { clubFlag, emblems } from '../public/play/clubhouse-art.mjs'
import { clubhousePicker } from '../public/play/clubhouse.mjs'
import { clubCode, followClub, unfollowClub, sampleClubs, contribute, freshClub, normalizeHouse, passCode, readPass, routeSequence, scoreQuestion, eventSheet } from '../public/play/clubhouse-state.mjs'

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

test('miniature flags show progress while downloads retain every patch and contrasting laces',()=>{
  const patches=Array(100).fill('ball')
  const preview=clubFlag(patches,{preview:true})
  assert.equal(preview.match(/<rect /g).length,100)
  assert.ok(Buffer.byteLength(preview)<8192)
  assert.doesNotMatch(preview,/scale\(\.56\)/)
  const full=clubFlag(patches)
  assert.equal(full.match(/scale\(\.56\)/g).length,100)
  assert.match(full,/color="#253757".*stroke="#fff1ce"/)
  assert.doesNotMatch(clubFlag(['<script>'],{preview:true}),/<script>/)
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

test('versioned flag links identify a club without exposing any other club or follower data',()=>{
  const sample={...sampleClubs[1],patches:Array(100).fill('ball')}
  const code=passCode({...sample, nickname:'sensitive', following:sampleClubs, profile:'private'})
  assert.equal(code,'v2-0000000000000002-222130-'+'2'.repeat(100))
  assert.deepEqual(readPass(code),sample)
  assert.match(eventSheet(sample),/Club leader · Bluebird/)
  for(const x of [code+'0',code+'\n',code.slice(0,19)+'-9'+code.slice(21),code.replace('0000','AABB'),
    code.replace('0000','<img'),code.replace('0000',''),code+'#room=private']){
    assert.equal(readPass(x),null)
  }
  for(const x of [{tag:null},{tag:'abc'},{leader:8},{leader:-1},{leader:'0'},{crest:6},{crest:null},{crest:'star'}])assert.equal(passCode({...sample,...x}),null)
  const old=readPass('v1-1152-1')
  assert.ok(old)
  assert.equal(followClub({},old),null)
  assert.deepEqual(normalizeHouse({club:old}).club,old)
})

test('the menu and event kit expand matching suffixes and include a visiting club',()=>{
  const club={...sampleClubs[0],tag:'0000000011abcdef'}
  const other={...club,tag:'0000000022abcdef'}
  const home=normalizeHouse({club})
  assert.equal(clubCode(club,home),'#CDEF')
  assert.equal(clubCode(other,home,other),'#22ABCDEF')
  assert.match(clubhousePicker(home,'home',other),/#11ABCDEF/)
  const saved=followClub(home,other)
  assert.match(eventSheet(club,false,saved),/crest · #11ABCDEF/)
  assert.match(clubhousePicker(saved),/#22ABCDEF/)
  assert.equal(clubCode(freshClub(),saved),'')
})

test('following two leaders keeps progress separate even for the same display names',()=>{
  const a=sampleClubs[0],b={...a,tag:'1111111111111111',patches:['star']}
  const home={...freshClub(),leader:0,crest:0,tag:'7777777777777777'}
  const first=followClub({club:home},a)
  const second=followClub(first,b)
  assert.equal(first.following.length,1)
  assert.equal(second.active,b.tag)
  assert.equal(followClub(second,b).following.length,2)
  assert.equal(followClub(second,home),null)
  const picker=clubhousePicker(second)
  assert.match(picker,/Northstar · #0001/)
  assert.match(picker,/Northstar · #1111/)
  assert.match(picker,/aria-label="Summit crest"/)
  const sameEnd=clubhousePicker(followClub(second,{...b,tag:'3333333333331111'}))
  assert.match(sameEnd,/Northstar · #111111/)
  assert.match(sameEnd,/Northstar · #331111/)
  const played=contribute(second,b,'bolt',true)
  assert.equal(followClub(played.profile,played.club),null)
  const saved=followClub(played.profile,played.club,true)
  assert.deepEqual(saved.following[0],a)
  assert.deepEqual(saved.following[1].patches,['star','bolt'])
  assert.deepEqual(saved.club,home)
  assert.deepEqual(saved.pins,['bolt'])
  const keep=unfollowClub(saved,a.tag)
  assert.equal(keep.active,b.tag)
  assert.deepEqual(keep.following,[played.club])
  const end=unfollowClub(keep,b.tag)
  assert.equal(end.active,'home')
  assert.deepEqual(end.pins,['bolt'])
  assert.deepEqual(end.club,home)
})

test('followed list drops invalid or duplicate copies and never silently selects a missing club',()=>{
  const [a,b]=sampleClubs
  const dirty={club:a,following:[{},b,null,a,freshClub(),b,{...a,tag:'<bad>'}],active:'bad'}
  const clean=normalizeHouse(dirty)
  assert.equal(clean.active,'home')
  assert.deepEqual(clean.following,[b])
  assert.deepEqual(normalizeHouse({...dirty,following:'bad'}).following,[])
  assert.equal(normalizeHouse({...dirty,active:b.tag}).active,b.tag)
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
