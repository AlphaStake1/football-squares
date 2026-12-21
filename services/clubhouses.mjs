import { randomBytes, createCipheriv, createDecipheriv, createHash, timingSafeEqual } from 'node:crypto'
import { passCode, readPass, routeSequence, scoreQuestion, liveLifetime } from '../public/play/clubhouse-state.mjs'
import { emblems } from '../public/play/clubhouse-art.mjs'
import { isRoomId, isKey } from '../public/play/room-options.mjs'

// Nothing in a club label, a snapshot or a public short code grants access.
// The encrypted record holds a verifier for the separate leader capability.
const prefix='flags-v1/'
const random=(length=32)=>randomBytes(length).toString('hex')
const verifier=secret=>createHash('sha256').update(secret).digest()
const gone='This live invitation is invalid, closed or expired.'
const expires=id=>Number(id.slice(0,13))+liveLifetime
class ClubError extends Error {
  constructor(message,status){super(message);this.status=status}
}
function requireValue(value,reason,status=400){
  if(!value)throw new ClubError(reason,status)
}
function seal(id,key,data){
  const nonce=randomBytes(12)
  const writer=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),nonce)
  writer.setAAD(Buffer.from(prefix+id))
  const payload=Buffer.concat([writer.update(JSON.stringify(data)),writer.final()])
  return Buffer.concat([nonce,writer.getAuthTag(),payload]).toString('base64')
}
function unseal(id,key,blob){
  try{
    const bytes=Buffer.from(blob,'base64')
    const reader=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),bytes.subarray(0,12))
    reader.setAAD(Buffer.from(prefix+id))
    reader.setAuthTag(bytes.subarray(12,28))
    return JSON.parse(Buffer.concat([reader.update(bytes.subarray(28)),reader.final()]).toString('utf8'))
  }catch{throw new ClubError(gone,404)}
}
function project(id,room,owner,receipt){
  const {rev,round,code,styleRev,activityRev,previous}=room
  return {id,rev,round,code,styleRev,activityRev,previous,owner,expires:expires(id),...(receipt?{receipt}:{})}
}
async function start(store,data,now){
  const club=readPass(data.code)
  requireValue(club?.tag,'Choose a club name and crest first.')
  const id=now+'-'+random(16),key=random(),manager=random()
  // A V2 pass can be copied by anyone. Always assign a fresh live identity.
  const code=passCode({...club,tag:id.slice(-16)})
  const room={rev:1,round:1,code,styleRev:1,activityRev:1,previous:null,receipts:[],priorReceipts:[],
    manager:verifier(manager).toString('hex')}
  const result=await store.setJSON(prefix+id,seal(id,key,room),{onlyIfNew:true})
  requireValue(result.modified,'Please try opening your club again.',409)
  return {...project(id,room,true),key,manager}
}
function sameRound(room,data){
  requireValue(room.round===data.round,'A new flag has started. Review it and try again.',409)
}
function changeSettings(room,club,data){
  const changed=readPass(data.code)
  requireValue(changed?.tag===club.tag,'Choose a valid design for this club.')
  requireValue(data.styleRev===room.styleRev,'The design changed on another screen. Review it and try again.',409)
  if(changed.game!==club.game)room.activityRev++
  // A simultaneous patch cannot be lost to an editor's earlier copy.
  room.code=passCode({...changed,patches:club.patches})
  room.styleRev++
}
function nextFlag(room,club,data){
  sameRound(room,data)
  requireValue(club.patches.length===100,'Finish this flag before opening the next.',409)
  room.previous=room.code
  room.priorReceipts=room.receipts
  room.receipts=[]
  room.round++
  room.code=passCode({...club,patches:[]})
}
function patch(room,club,data){
  const {op,round,emblem,position,answer}=data
  requireValue(typeof op==='string' && /^[0-9a-f]{32}$/.test(op) && emblems.includes(emblem),'Choose one patch.')
  const found=room.receipts.find(r=>r.op===op)||room.priorReceipts.find(r=>r.op===op)
  if(found){
    requireValue(found.round===round && found.emblem===emblem,'That turn has already been submitted.',409)
    return {receipt:found,replay:true}
  }
  sameRound(room,data)
  requireValue(data.activityRev===room.activityRev,'The leader changed the activity. Try the current one.',409)
  const n=club.patches.length
  requireValue(n<100,'The last patch has been placed. The flag is complete.',409)
  if(club.game!==0){
    // Keep the same play while other members take turns.
    requireValue(Number.isInteger(position) && position>=0 && position<=n,'Check the current challenge.')
    const solution=club.game===1?routeSequence(position).join('-'):scoreQuestion(position).answer
    requireValue(answer===solution,'Complete the challenge before adding a patch.')
  }
  club.patches.push(emblem)
  const receipt={op,round,emblem,number:n+1}
  room.receipts.push(receipt)
  room.code=passCode(club)
  return {receipt}
}

export async function operateClub(store,data,now=Date.now()){
  requireValue(data && typeof data==='object' && !Array.isArray(data),'Choose a club action.')
  const {action,id,key,manager}=data
  if(action==='start')return start(store,data,now)
  requireValue(['sync','patch','style','next','end'].includes(action),'Unknown club action.')
  requireValue(isRoomId(id)&&isKey(key),gone,404)
  if(now>=expires(id)){
    await store.delete(prefix+id).catch(()=>{})
    throw new ClubError(gone,404)
  }
  const path=prefix+id
  for(let attempt=0;attempt<12;attempt++){
    const current=await store.getWithMetadata(path,{type:'json',consistency:'strong'})
    requireValue(current,gone,404)
    const room=unseal(id,key,current.data)
    const owner=isKey(manager) && timingSafeEqual(verifier(manager),Buffer.from(room.manager,'hex'))
    if(manager!==undefined || action==='style' || action==='next' || action==='end')
      requireValue(owner,'Only the club leader can do that.',403)
    if(action==='sync'){
      if(data.rev===room.rev)return {id,rev:room.rev,current:true,owner}
      return project(id,room,owner)
    }
    if(action==='end'){
      // Every other write requires an existing matching ETag. A late patch
      // cannot recreate a closed room.
      await store.delete(path)
      return {ended:true}
    }
    const club=readPass(room.code)
    let result
    if(action==='style')changeSettings(room,club,data)
    if(action==='next')nextFlag(room,club,data)
    if(action==='patch')result=patch(room,club,data)
    if(result?.replay)return project(id,room,owner,result.receipt)
    requireValue(current.etag,'The store could not confirm this version.',503)
    room.rev++
    const saved=await store.setJSON(path,seal(id,key,room),{onlyIfMatch:current.etag})
    if(saved.modified)return project(id,room,owner,result?.receipt)
    // Concurrent writers re-read and append to the latest version. Never
    // issue a blind write. A client retry uses the original operation ID.
    if(attempt<11)await new Promise(resolve=>setTimeout(resolve,4+Math.floor(Math.random()*Math.min(200,8*2**attempt))))
  }
  throw new ClubError('The flag is busy. Retry this same turn.',503)
}

export async function pruneClubs(store,now=Date.now()){
  const pages=await store.list({prefix,paginate:true})
  const stale=[]
  let scanned=0
  for await(const {blobs} of pages){
    for(const {key} of blobs){
      const id=key.slice(prefix.length)
      if(key.startsWith(prefix)&&isRoomId(id)&&now>=expires(id))stale.push(key)
      if(stale.length===32)break
    }
    if(stale.length===32 || ++scanned===2)break
  }
  await Promise.all(stale.map(k=>store.delete(k)))
}

export async function handleClub(request,store,origin=new URL(request.url).origin,context){
  const reply=(body,status=200)=>Response.json(body,{status,headers:{
    'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
    'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'
  }})
  try{
    requireValue(request.method==='POST','Use a clubhouse action.',405)
    requireValue(request.headers.get('origin')===origin && /^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''),
      'Open the invitation on this site.',403)
    const reader=request.body?.getReader()
    requireValue(reader,'Missing request.')
    const blocks=[]
    let size=0
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>2048){await reader.cancel();throw new ClubError('Request too large.',413)}
      blocks.push(value)
    }
    let data
    try {data=JSON.parse(Buffer.concat(blocks).toString('utf8'))}
    catch{throw new ClubError('Invalid request.',400)}
    const result=await operateClub(store,data)
    if(data.action==='start'){
      const task=pruneClubs(store).catch(()=>{})
      try{context?.waitUntil?.(task)}catch{ /* An expiry check still runs on every access. */ }
    }
    return reply(result)
  }catch(error){
    if(error instanceof ClubError)return reply({error:error.message},error.status)
    return reply({error:'Live clubhouse unavailable. Please reconnect.'},503)
  }
}
