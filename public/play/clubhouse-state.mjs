import { isKey, isRoomId } from './room-options.mjs'
import { profileStore } from './profile-store.mjs'
import { randomHex } from './proof.mjs'
import { crestNames, decoration, emblems, venues } from './clubhouse-art.mjs'

export const clubNames = ['Harbor Lights','Ridge Runners','Sunday Social','North End','Night Owls','Sunset Crew']
// Public club aliases are presets. A tag identifies a particular design
// across copies, independently of its display name and leader alias.
export const leaders=['Pocket Ace','Northstar','Bluebird','Moonlight','Sunday Pilot','Wild Card','Red Zone','Stargazer']
export const programs = ['Patch party','Route Recall','One Score Away']
export const patchNames = ['Star','Bolt','Football']
export const clubPath='/.netlify/functions/clubhouses'
export const liveLifetime=7*24*60*60*1000
export const clubhouseKey = 'football-squares.clubhouse.v1'
const rooms = Object.keys(venues)
const items = Object.keys(decoration)
const validIndex = (n,list) => Number.isInteger(n) && n >= 0 && n < list.length
export function freshClub() {
  return {name:0, venue:'skybox', extras:['lights'], game:0, patches:[]}
}

// A pass is a copy of the artwork and event settings. Never serialize the
// profile, pins, invitations, board data or an arbitrary string from a link.
export function passCode(club) {
  if (!club || !validIndex(club.name,clubNames) || !validIndex(club.game,programs) ||
      !rooms.includes(club.venue) || !Array.isArray(club.extras) ||
      club.extras.length > items.length || !club.extras.every(x=>items.includes(x)) ||
      !Array.isArray(club.patches) || club.patches.length>100) return null
  const cells = Array.from(club.patches, p=>emblems.indexOf(p))
  if (cells.includes(-1)) return null
  const mask = items.reduce((value,k,i)=>club.extras.includes(k) ? value | (1<<i) : value,0)
  const design=String(club.name)+rooms.indexOf(club.venue)+mask+club.game+'-'+cells.join('')
  if (club.tag===undefined && club.leader===undefined && club.crest===undefined) return 'v1-'+design
  if (typeof club.tag!=='string' || !/^[0-9a-f]{16}$/.test(club.tag) || !validIndex(club.leader,leaders) || !validIndex(club.crest,crestNames)) return null
  return 'v2-'+club.tag+'-'+club.leader+club.crest+design
}

export function readPass(code) {
  if (typeof code!=='string' || code.length>127) return null
  const match=/^(?:v1-|v2-([0-9a-f]{16})-([0-7])([0-5]))([0-5])([0-2])([0-7])([0-2])-([0-2]{0,100})$/.exec(code)
  if(!match)return null
  const [,tag,leader,crest,name,venue,mask,game,cells]=match
  return { ...(tag?{tag,leader:+leader,crest:+crest}:{}),name:+name, venue:rooms[+venue],
    extras:items.filter((_,i)=>+mask & (1<<i)),game:+game,patches:Array.from(cells,n=>emblems[+n]) }
}

// A live seat stays separate from the club artwork. A copy or downloaded
// flag can never contain either the invitation or the leader's key.
export function readSeat(row) {
  if(!isRoomId(row?.id) || !isKey(row.key))return null
  const {id,key,manager,rev,round,styleRev,activityRev,previous,expires,code}=row
  const tag=id.slice(-16)
  if((manager!==undefined && !isKey(manager)) || expires!==Number(id.slice(0,13))+liveLifetime ||
    ![rev,round,styleRev,activityRev].every(v=>Number.isSafeInteger(v)&&v>0&&v<=rev) ||
    readPass(code)?.tag!==tag)return null
  if(previous!==null){
    const prior=readPass(previous)
    if(prior?.tag!==tag || prior.patches.length!==100)return null
  }
  return {id,key,...(manager?{manager}:{}),rev,round,styleRev,activityRev,previous,expires,code}
}
export const liveSeat=(save,selected)=>save.live.find(s=>selected==='home'?!!s.manager:!s.manager && s.id===selected)

export function normalizeHouse(s) {
  const club = readPass(passCode(s?.club)) || freshClub()
  const pins = emblems.filter(k=>Array.isArray(s?.pins) && s.pins.includes(k))
  const archive = Array.isArray(s?.archive) ? [...new Set(s.archive.filter(code=>readPass(code)?.patches.length===100))].slice(0,8) : []
  const following=[]
  const seen=new Set([club.tag])
  for(const saved of Array.isArray(s?.following)?s.following:[]){
    const copy=readPass(passCode(saved))
    if(!copy?.tag || seen.has(copy.tag))continue
    seen.add(copy.tag)
    following.push(copy)
  }
  const live=[]
  for(const row of Array.isArray(s?.live)?s.live:[]){
    const seat=readSeat(row)
    if(!seat || live.some(x=>x.id===seat.id || (x.manager && seat.manager)))continue
    live.push(seat)
  }
  const active=following.some(c=>c.tag===s.active)||live.some(x=>!x.manager&&x.id===s.active)?s.active:'home'
  return { club, pins, archive, following, live, active }
}
export const houseStore = profileStore(clubhouseKey, normalizeHouse)

// Initialize only when showing a club selector. Reading the Locker or
// inspecting saved seats should never create a new identity.
export function readHouse() {
  const profile=houseStore.read()
  if(profile.club.tag)return profile
  houseStore.write({...profile,club:{...profile.club,tag:randomHex(8),leader:0,crest:0}})
  return houseStore.read()
}

// Expand the public suffix against the same set on every surface, including
// the incoming club before it has been followed. Never shorten stored IDs.
export function clubCode(club,profile,visitor=null) {
  if(!club.tag)return ''
  const tags=profile ? [profile.club.tag, visitor?.tag, ...profile.following.map(c=>c.tag),
    ...profile.live.map(s=>s.id.slice(-16)), ...sampleClubs.map(c=>c.tag)] : []
  let n=4
  while(n<16 && tags.some(tag=>tag && tag!==club.tag && tag.endsWith(club.tag.slice(-n))))n+=2
  return '#'+club.tag.slice(-n).toUpperCase()
}

// A follow saves the current copy to this device. A different incoming
// version must be accepted explicitly. A link never grants editing rights.
export function followClub(save,club,replace=false){
  const profile=normalizeHouse(save)
  const copy=readPass(passCode(club))
  if(!copy?.tag || copy.tag===profile.club.tag)return null
  const previous=profile.following.find(c=>c.tag===copy.tag)
  if(previous){
    if(!replace && passCode(previous)!==passCode(copy))return null
    profile.following=profile.following.map(c=>c===previous?copy:c)
  } else profile.following.push(copy)
  profile.active=copy.tag
  return profile
}
export function unfollowClub(save,tag){
  const profile=normalizeHouse(save)
  profile.following=profile.following.filter(c=>c.tag!==tag)
  profile.live=profile.live.filter(s=>s.id!==tag || s.manager)
  if(profile.active===tag)profile.active='home'
  return profile
}
export const sampleClubs=[
  {...freshClub(),name:1,leader:1,crest:1,tag:'0000000000000001',venue:'film-room',game:1,extras:['pennants'],
    patches:Array.from({length:32},(_,i)=>emblems[(i+Math.floor(i/7))%3])},
  {...freshClub(),name:2,leader:2,crest:2,tag:'0000000000000002',venue:'tailgate',game:0,extras:['lights','cup'],
    patches:Array.from({length:99},(_,i)=>emblems[(i+Math.floor(i/9))%3])},
]

export function contribute(save, club, patch, visitor=false) {
  const profile = normalizeHouse(save)
  const copy = readPass(passCode(club))
  if (!copy || copy.patches.length===100 || !emblems.includes(patch)) return null
  copy.patches.push(patch)
  if (!profile.pins.includes(patch)) profile.pins.push(patch)
  if (copy.patches.length===100) profile.archive.unshift(passCode(copy))
  if (!visitor) profile.club=copy
  return { profile:normalizeHouse(profile), club:copy }
}

// Score questions use ordinary arithmetic and open practice examples.
// No saved board, scoring axis or unrevealed result is read here.
const drives = [
  [14,10,'a field goal (+3)',3], [21,17,'a touchdown and kick (+7)',7],
  [17,12,'a safety (+2)',2], [20,14,'a touchdown (+6)',6],
  [10,7,'a field goal (+3)',3], [24,21,'a touchdown and two-point conversion (+8)',8],
]
export function scoreQuestion(n) {
  const [home,away,points,delta] = drives[n%drives.length]
  return { home,away,points,answer:home===away+delta?1:home>away+delta?0:2, final:away+delta }
}

export function routeSequence(index) {
  const first=index%3
  const second=(first+1+(Math.floor(index/3)%2))%3
  return [emblems[first],emblems[second],emblems[(Math.floor(index/6)+2)%3]]
}
export function eventSheet(club,live=false,profile) {
  const {game,name,patches,venue} = club
  const play = ['Pick a design and add it to our flag.',
    'Study the three symbols, hide the play and repeat the route.',
    'Decide who leads after the next score.'][game]
  const count = patches.length
  return [
    clubNames[name]+' · '+venues[venue]+' · '+programs[game],
    ...(club.tag?['Club leader · '+leaders[club.leader]+' · '+crestNames[club.crest]+' crest · '+clubCode(club,profile)]:[]),
    'Invitation', 'Join our free '+programs[game]+' night. No squares or wallet needed.',
    'At kickoff',play+(live?' Open the same invitation on each device. Each accepted patch joins our shared flag.':' Take turns on one device or pass along the newest flag link after each turn.'),
    'Postgame',count+' of 100 patches on the flag. '+(count===100?'Celebrate with a copy of the completed flag!':'We have room for '+(100-count)+' more.'),
  ].join('\n')
}
