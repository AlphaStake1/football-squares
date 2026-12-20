import test from 'node:test'
import assert from 'node:assert/strict'
import { MemoryStore } from '../services/local-store.mjs'
import { handleClub, operateClub, pruneClubs } from '../services/clubhouses.mjs'
import { acceptSeat, forgetSeat, readInvite } from '../public/play/live-club.mjs'
import {
  clubPath, eventSheet, liveLifetime, normalizeHouse, passCode, readPass, readSeat, sampleClubs,
  routeSequence, scoreQuestion, unfollowClub,
} from '../public/play/clubhouse-state.mjs'
import { clubhousePicker } from '../public/play/clubhouse-nav.mjs'

const now=1800000000000
const design=(n=0,game=0)=>({...sampleClubs[0],patches:Array(n).fill('star'),game})
const open=(store,n,game)=>operateClub(store,{action:'start',code:passCode(design(n,game))},now)
const publicSeat=({id,key})=>({id,key})
function client(store,host){
  return (action,fields={},time=now)=>operateClub(store,{...publicSeat(host),action,...fields},time)
}
const turn=(num,overrides={})=>({
  round:1,op:num.toString(16).padStart(32,'0'),activityRev:1,emblem:['star','ball','bolt'][num%3],...overrides,
})
const length=room=>readPass(room.code).patches.length
const status=n=>e=>e.status===n

test('one invitation binds a live flag, independent of copied settings, names and crests',async()=>{
  const store=new MemoryStore()
  const a=await open(store),b=await open(store)
  const call=client(store,a)
  assert.notEqual(a.id,b.id)
  assert.notEqual(a.key,a.manager)
  assert.notEqual(a.code,b.code)
  assert.equal(readPass(a.code).tag,a.id.slice(-16))
  assert.deepEqual(readInvite(a.id+'.'+a.key),publicSeat(a))
  for(const bad of [null,'',a.code,a.id+'.'+a.key+'.'+a.manager,a.id+'?'+a.key,a.id+'.bad'])
    assert.equal(readInvite(bad),null)
  await assert.rejects(call('sync',{key:b.key}),status(404))
  await assert.rejects(call('sync',{key:a.manager}),status(404))
  await assert.rejects(call('sync',{id:readPass(a.code).tag}),status(404))
  const guest=await call('sync')
  assert.equal(guest.owner,false)
  for(const key of ['manager','key','receipts','priorReceipts'])assert.equal(Object.hasOwn(guest,key),false)
  assert.deepEqual(await call('sync',{rev:1}),{id:a.id,rev:1,current:true,owner:false})
  assert.equal((await call('sync',{manager:a.manager})).owner,true)
  for(const action of ['style','next','end']){
    await assert.rejects(call(action),status(403))
    await assert.rejects(call(action,{manager:b.manager}),status(403))
  }
  const encrypted=await store.getWithMetadata((await store.list()).blobs[0].key)
  assert.equal(typeof encrypted.data,'string')
  for(const privateValue of [a.code,a.manager,a.key])assert.ok(!encrypted.data.includes(privateValue))
  assert.equal(length(await client(store,b)('sync')),0)
})

test('concurrent turns merge, a repeated request adds exactly one patch, no client replaces the flag',async()=>{
  const store=new MemoryStore(),owner=await open(store),call=client(store,owner)
  const turns=Array.from({length:10},(_,i)=>turn(i))
  const edit={code:passCode({...readPass(owner.code),crest:5,patches:['star','star']}),manager:owner.manager,styleRev:1}
  const results=await Promise.all([...turns,turns[2],turns[2]].map(t=>call('patch',t)).concat(call('style',edit)))
  const room=await call('sync')
  const club=readPass(room.code)
  assert.equal(room.rev,12)
  assert.equal(club.crest,5)
  assert.equal(room.styleRev,2)
  assert.equal(room.activityRev,1)
  assert.equal(club.patches.length,10)
  assert.deepEqual(results[2].receipt,results[10].receipt)
  assert.deepEqual(results[2].receipt,results[11].receipt)
  for(const {receipt} of results.slice(0,-1))assert.equal(club.patches[receipt.number-1],receipt.emblem)
  await assert.rejects(call('patch',{...turns[0],emblem:'ball'}),status(409))
  await assert.rejects(call('style',edit),status(409))
  await assert.rejects(call('next',{round:1,manager:owner.manager}),status(409))
})

test('last spot is exclusive, completion archives one flag, stale turns never spill into the next',async()=>{
  const store=new MemoryStore(),owner=await open(store,99),call=client(store,owner)
  const results=await Promise.allSettled([0,1,2,3].map(i=>call('patch',turn(i))))
  const index=results.findIndex(x=>x.status==='fulfilled')
  assert.equal(results.filter(x=>x.reason?.status===409).length,3)
  const done=results[index].value
  assert.equal(length(done),100)
  assert.equal(done.receipt.number,100)
  const fresh=await call('next',{round:1,manager:owner.manager})
  assert.equal(fresh.round,2)
  assert.equal(length(fresh),0)
  assert.equal(fresh.previous,done.code)
  const replay=await call('patch',turn(index))
  assert.equal(length(replay),0)
  assert.deepEqual(replay.receipt,done.receipt)
  await assert.rejects(call('patch',turn(70)),status(409))
  assert.equal(length(await call('patch',turn(71,{round:2}))),1)
})

test('activities are checked on the server and still work while another member advances',async()=>{
  const store=new MemoryStore(),owner=await open(store,0,1),call=client(store,owner)
  const route={position:0,answer:routeSequence(0).join('-')}
  await assert.rejects(call('patch',turn(2)),status(400))
  await assert.rejects(call('patch',turn(2,{position:1,answer:routeSequence(1).join('-')})),status(400))
  await call('patch',turn(1,route))
  const second=await call('patch',turn(2,route))
  const style={manager:owner.manager,styleRev:1,code:passCode({...readPass(second.code),game:2})}
  const next=await call('style',style)
  assert.equal(next.activityRev,2)
  await assert.rejects(call('patch',turn(3,route)),status(409))
  await assert.rejects(call('patch',turn(3,{activityRev:2,position:2,answer:-1})),status(400))
  assert.equal(length(await call('patch',turn(4,{activityRev:2,position:2,answer:scoreQuestion(2).answer}))),3)
})

test('browser save keeps local pins, independent seats and confirmed versions only',async()=>{
  const store=new MemoryStore(),a=await open(store),b=await open(store,99)
  let save=normalizeHouse({club:design(10),following:[sampleClubs[1]]})
  assert.equal(acceptSeat(save,{seat:a}),null)
  save=acceptSeat(save,{seat:readSeat(a)},true)
  const guest=readSeat({...b,manager:undefined})
  assert.ok(!readSeat({...guest,code:a.code}))
  save=acceptSeat(save,{seat:guest},true)
  const response=await client(store,b)('patch',turn(1))
  const result={seat:readSeat({...response,key:b.key}),receipt:response.receipt}
  save=acceptSeat(save,result)
  save=acceptSeat(save,result)
  save=acceptSeat(save,{seat:guest})
  assert.equal(save.active,b.id)
  assert.equal(save.live[1].rev,2)
  assert.equal(save.live[1].manager,undefined)
  assert.deepEqual(save.pins,['ball'])
  assert.deepEqual(save.archive,[response.code])
  assert.equal(save.club.tag,design().tag)
  assert.equal(save.club.patches.length,0)
  assert.equal(save.following.length,1)
  const menu=clubhousePicker(save)
  assert.match(menu,/Live clubs/)
  const exported=menu+eventSheet(readPass(a.code),true)+passCode(save.club)
  for(const credential of [a.manager,a.key,b.manager,b.key])assert.ok(!exported.includes(credential))
  const left=unfollowClub(save,b.id)
  assert.equal(left.active,'home')
  assert.equal(acceptSeat(left,result),null)
  const home=acceptSeat(left,{seat:readSeat({...a,manager:undefined})},true)
  assert.equal(home.live[0].manager,a.manager)
  assert.equal(forgetSeat(home,a.id).live.length,0)
})

test('expiry denies access, cleanup removes expired clubs only, closure survives delayed writes',async()=>{
  const store=new MemoryStore(),a=await open(store),b=await open(store),c=await open(store)
  const call=client(store,a)
  await assert.rejects(client(store,b)('sync',{},now+liveLifetime),status(404))
  assert.equal((await store.list()).blobs.length,2)
  await call('end',{manager:a.manager})
  await assert.rejects(call('sync'),status(404))
  await assert.rejects(call('patch',turn(42)),status(404))
  const d=await operateClub(store,{action:'start',code:c.code},now+100)
  await pruneClubs(store,now+liveLifetime)
  assert.equal((await store.list()).blobs.length,1)
  assert.equal((await client(store,d)('sync',{},now+liveLifetime)).id,d.id)
  const put=store.setJSON.bind(store)
  store.setJSON=async (...args)=>{
    await client(store,d)('end',{manager:d.manager})
    return put(...args)
  }
  await assert.rejects(client(store,d)('patch',turn(8)),status(404))
  assert.equal((await store.list()).blobs.length,0)
})

test('club service accepts small same-site JSON only and returns a private, bounded description',async()=>{
  const origin='http://localhost:3120',store=new MemoryStore()
  const request=(body,from=origin,type='application/json',method='POST')=>handleClub(new Request(origin+clubPath,{
    method,body,headers:{origin:from,'content-type':type},
  }),store,origin)
  const data=JSON.stringify({action:'start',code:passCode(design()),nickname:'discard',balance:200})
  assert.equal((await request(data,'null')).status,403)
  assert.equal((await request(data,origin,'text/plain')).status,403)
  assert.equal((await request(undefined,origin,'application/json','GET')).status,405)
  assert.equal((await request(data+' '.repeat(2048))).status,413)
  for(const invalid of ['{','{}','null','[]','{"action":"start"}'])
    assert.equal((await request(invalid)).status,400)
  const result=await request(data)
  assert.equal(result.status,200)
  assert.equal(result.headers.get('cache-control'),'private, no-store')
  assert.equal(result.headers.get('cross-origin-resource-policy'),'same-origin')
  const room=await result.json()
  assert.ok(room.manager && room.key)
  assert.equal(room.nickname,undefined)
  assert.equal(room.balance,undefined)
  assert.equal(length(room),0)
})
