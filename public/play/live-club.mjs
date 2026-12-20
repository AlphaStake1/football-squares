import { clubPath, normalizeHouse, readPass, readSeat } from './clubhouse-state.mjs'
import { isKey, isRoomId } from './room-options.mjs'

export function readInvite(fragment) {
  if(typeof fragment!=='string' || fragment.length!==111)return null
  const [id,key]=fragment.split('.')
  return isRoomId(id) && isKey(key)?{id,key}:null
}
export function invitation(seat) {
  return location.origin+location.pathname+'#join-club='+seat.id+'.'+seat.key
}

export async function requestClub(action,seat,fields={},signal){
  const aborter=new AbortController()
  const stop=()=>aborter.abort()
  signal?.addEventListener('abort',stop,{once:true})
  const timeout=setTimeout(stop,8500)
  try{
    // Keep the same-origin POST check working across engines. Send only
    // the origin as referrer, even when entering through an invitation.
    const response=await fetch(clubPath,{
      method:'POST',mode:'same-origin',redirect:'error',cache:'no-store',credentials:'omit',
      referrerPolicy:'strict-origin',signal:aborter.signal,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,...fields,id:seat?.id,key:seat?.key,manager:seat?.manager}),
    })
    const data=await response.json()
    if(!response.ok){
      const err=new Error(data?.error||'Unable to update this club.')
      err.status=response.status
      throw err
    }
    if(action==='end' && data.ended)return data
    if(seat && (data.id!==seat.id || data.owner!==!!seat.manager))throw new Error()
    if(action==='sync' && data.current && data.rev===fields.rev)return data
    const value=readSeat({...data,key:seat?.key??data.key,manager:seat?seat.manager:data.manager})
    if(!value || (action==='start' && !value.manager))throw new Error()
    if(action==='patch'){
      const {op,emblem,number,round}=data.receipt||{}
      if(op!==fields.op || round!==fields.round || emblem!==fields.emblem ||
        !Number.isInteger(number) || number<1 || number>100)throw new Error()
      return {seat:value,receipt:{op,emblem,number,round}}
    }
    return {seat:value}
  }catch(error){
    if(error.status)throw error
    throw new Error('Unable to reach this live club. Check your connection.')
  }finally{
    signal?.removeEventListener('abort',stop)
    clearTimeout(timeout)
  }
}

// Merge onto the latest browser save. An older response must never roll a
// flag back, revive an unfollowed room, demote its leader or change tabs.
export function acceptSeat(save,{seat,receipt},enter=false){
  const next=normalizeHouse(save)
  const prior=next.live.find(x=>x.id===seat.id)
  if(!prior && !enter)return null
  if(prior && prior.key!==seat.key)return null
  if(seat.manager && next.live.some(x=>x.manager && x.id!==seat.id))return null
  const current=prior?.rev>=seat.rev?prior:{...seat,...(prior?.manager?{manager:prior.manager}:{})}
  if(prior)next.live[next.live.indexOf(prior)]=current
  else next.live.push(current)
  const updated=readPass(current.code)
  if(current.manager)next.club={...updated,tag:next.club.tag}
  if(enter)next.active=current.manager?'home':current.id
  if(receipt)next.pins.push(receipt.emblem)
  for(const code of [current.previous,current.code]){
    if(readPass(code)?.patches.length===100 && !next.archive.includes(code))next.archive.unshift(code)
  }
  return normalizeHouse(next)
}

export function forgetSeat(save,id){
  const next=normalizeHouse(save)
  next.live=next.live.filter(s=>s.id!==id)
  if(next.active===id)next.active='home'
  return next
}

// Watch only the selected room. Never send a request on a background tab.
// A delayed result cannot change the room selected in the meantime.
export function watchClub({getSeat,onUpdate,onStatus,signal}){
  let timer,query,watching='',misses=0,quiet=0,stopped=false
  function clear(){
    clearTimeout(timer)
    query?.abort()
    query=null
  }
  function queue(delay){
    clearTimeout(timer)
    if(!stopped && !document.hidden && watching && !signal.aborted)
      timer=setTimeout(check,delay)
  }
  async function check(){
    const seat=getSeat()
    if(!seat || seat.id!==watching || stopped || document.hidden || signal.aborted || query)return
    const here=new AbortController()
    query=here
    try{
      const result=await requestClub('sync',seat,{rev:seat.rev},here.signal)
      if(here.signal.aborted)return
      misses=0
      quiet=result.current?quiet+1:0
      onStatus('live')
      if(!result.current)onUpdate(result,seat)
    }catch(error){
      if(here.signal.aborted)return
      if(error.status===404 || error.status===403){
        watching=''
        return onStatus('closed',seat)
      }
      misses++
      onStatus('retry')
    }finally{
      if(query===here){
        query=null
        queue(misses?Math.min(30000,1500*2**misses):quiet>45?5000:1500)
      }
    }
  }
  function resume(){
    if(!document.hidden && watching && !stopped){quiet=0;queue(0)}
  }
  const opts={signal}
  document.addEventListener('visibilitychange',()=>document.hidden?clear():resume(),opts)
  window.addEventListener('online',resume,opts)
  window.addEventListener('focus',resume,opts)
  signal.addEventListener('abort',clear,{once:true})
  return {
    select(id,confirmed=false){
      clear()
      watching=id||''
      misses=quiet=0
      stopped=false
      if(watching){
        onStatus(confirmed?'live':'connecting')
        queue(confirmed?1500:0)
      }
    },
    pause(){stopped=true;clear()},
  }
}
