// A local, ten-credit community rehearsal. A series shares the football
// play-by-play across boards, never the square owners or opening draw.
import { createFreshGame, restoreGame, toggle, quickPick, lock, advance, advanceWithDraw } from './engine.mjs'
import { terms, seating, settle, estimate } from './pool.mjs'
import { profileStore } from './profile-store.mjs'

export const seriesKey='football-squares.series.v1'
export const rules=terms(10,true)
const integer=(v,min,max)=>Number.isInteger(v) && v>=min && v<=max
const freshId=()=>crypto.getRandomValues(new Uint32Array(1))[0]
export const capFor=b=>Math.min(b.game.limit,b.cap)
export const confirmed=b=>b.state==='draft'||b.state==='cancelled'?0:b.game.picks.length
export const drawn=b=>b.game.phase!=='picking'
export const countFor=s=>s.boards.reduce((sum,b)=>sum+confirmed(b),0)
export const baseBoard=(match,limit=5,cap=10)=>({
  game:createFreshGame(freshId(),match,limit),cap,fill:0,state:'draft',covered:[]
})
export function startSeries(match=0) {
  if(!integer(match,0,3))throw new RangeError('Matchup')
  return {match,closed:false,boards:[baseBoard(match)]}
}
export function assigned(game,fill){
  return seating(game.seed,[{picks:game.picks}],fill).flatMap((seat,i)=>seat===null?[i]:[])
}
export function accountFor(b) {
  if(!drawn(b))return null
  if(b.game.phase==='final')return settle(b.game,rules,[{picks:b.game.picks}],b.fill)
  return estimate(rules,b.fill)
}
export const finished=s=>s.closed&&s.boards.every(b=>b.state==='cancelled'||b.game.phase==='final')

function resolve(b) {
  if (b.fill<rules.min) return {...b,state:'cancelled'}
  // Mark all positions before requesting the first random value for either axis.
  const owned={...b,covered:assigned(b.game,b.fill),state:b.fill===100?'sold':'covered'}
  return {...owned,game:lock(owned.game)}
}
function stepAll(boards){
  let value
  return boards.map(b=>{
    if(!drawn(b))return b
    const game=value ? advanceWithDraw(b.game,value) : advance(b.game)
    value=game.draw.at(-1)
    return {...b,game}
  })
}

export function stepSeries(s,action,value) {
  const b=s.boards.at(-1)
  if(s.closed) return action==='advance' && !finished(s) ? {...s,boards:stepAll(s.boards)} : s
  const change=board=>({...s,boards:[...s.boards.slice(0,-1),board]})
  if(action==='next' && b.state==='sold')
    return {...s,boards:[...s.boards,baseBoard(s.match,b.game.limit,b.cap)]}
  if(action==='cutoff'){
    const closed=drawn(b) ? s : change(resolve(b))
    return {...closed,closed:true}
  }
  if(b.state==='draft'){
    if((action==='cap' || action==='limit') && !b.game.picks.length){
      if(action==='limit' && [5,10].includes(value))return change({...b,game:{...b.game,limit:value}})
      if(action==='cap' && integer(value,1,10))return change({...b,cap:value})
    }
    if(action==='pick' && integer(value,0,99) &&
      (b.game.picks.includes(value)||b.game.picks.length<capFor(b))) return change({...b,game:toggle(b.game,value)})
    if(action==='quick' && b.game.picks.length<capFor(b)){
      const picks=quickPick(b.game).picks.slice(0,capFor(b))
      return change({...b,game:{...b.game,picks}})
    }
    if(action==='confirm' && b.game.picks.length)
      return change({...b,state:'waiting',fill:b.game.picks.length})
  }
  if(action==='fill' && b.state==='waiting' && integer(value,b.fill+1,100)){
    const joined={...b,fill:value}
    return change(value===100?resolve(joined):joined)
  }
  return s
}

function restoreBoard(b,match){
  const game=restoreGame(b?.game)
  if(!game || game.version!==3 || game.match!==match || ![5,10].includes(game.limit) || game.quickFive ||
    !integer(b.cap,1,10) || game.picks.length>Math.min(b.cap,game.limit) || !integer(b.fill,0,100))return null
  const {state,cap,fill}=b
  if(!['sold','covered','draft','waiting','cancelled'].includes(state))return null
  const revealed=state==='sold'||state==='covered'
  if(revealed!==(game.phase!=='picking') || (state==='sold')!==(fill===100))return null
  if(state==='draft' && fill!==0 || state==='waiting' && (!game.picks.length || fill<game.picks.length) ||
     state==='cancelled' && (fill>=rules.min || (fill>0&&fill<game.picks.length)) ||
     revealed && (fill<rules.min || !game.picks.length))return null
  const covered=revealed?assigned(game,fill):[]
  if(JSON.stringify(covered)!==JSON.stringify(b.covered))return null
  return {game,cap,fill,state,covered}
}
export function restoreSeries(s) {
  if(!integer(s?.match,0,3) || typeof s.closed!=='boolean'|| !Array.isArray(s.boards)|| !s.boards.length)return null
  const boards=Array.from(s.boards,b=>restoreBoard(b,s.match))
  if(boards.some((b,i)=>!b || (i<boards.length-1&&b.state!=='sold')))return null
  const last=boards.at(-1)
  if(s.closed ? ['draft','waiting'].includes(last.state) : ['covered','cancelled'].includes(last.state))return null
  const tape=boards[0].game.draw.slice(1).join()
  if(!s.closed && tape || boards.some(b=>drawn(b) && b.game.draw.slice(1).join()!==tape))return null
  return {match:s.match,closed:s.closed,boards}
}

export const seriesStore=profileStore(seriesKey,raw=>{
  const slots=Array.from({length:4},(_,i)=>raw?.slots?.[i]?.match===i?restoreSeries(raw.slots[i]):null)
  return {slots,active:integer(raw?.active,0,3)?raw.active:0}
})
