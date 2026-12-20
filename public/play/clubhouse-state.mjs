import { profileStore } from './profile-store.mjs'
import { decoration, emblems, venues } from './clubhouse-art.mjs'

export const clubNames = ['Harbor Lights','Ridge Runners','Sunday Social','North End','Night Owls','Sunset Crew']
export const programs = ['Patch party','Route Recall','One Score Away']
export const patchNames = ['Star','Bolt','Football']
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
  return 'v1-'+club.name+rooms.indexOf(club.venue)+mask+club.game+'-'+cells.join('')
}

export function readPass(code) {
  if (typeof code!=='string' || code.length>108 || !/^v1-[0-5][0-2][0-7][0-2]-[0-2]{0,100}$/.test(code)) return null
  return {name:+code[3], venue:rooms[+code[4]], extras:items.filter((_,i)=>+code[5] & (1<<i)),
    game:+code[6], patches:Array.from(code.slice(8),n=>emblems[+n])}
}

export function normalizeHouse(s) {
  const club = readPass(passCode(s?.club)) || freshClub()
  const pins = emblems.filter(k=>Array.isArray(s?.pins) && s.pins.includes(k))
  const archive = Array.isArray(s?.archive) ? [...new Set(s.archive.filter(code=>readPass(code)?.patches.length===100))].slice(0,8) : []
  return { club, pins, archive }
}
export const houseStore = profileStore(clubhouseKey, normalizeHouse)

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
export function eventSheet(club) {
  const {game,name,patches,venue} = club
  const play = ['Pick a design and add it to our flag.',
    'Study the three symbols, hide the play and repeat the route.',
    'Decide who leads after the next score.'][game]
  const count = patches.length
  return [
    clubNames[name]+' · '+venues[venue]+' · '+programs[game],
    'Invitation', 'Join our free '+programs[game]+' night. No squares or wallet needed.',
    'At kickoff',play+' Take turns on one device or pass along the newest flag link after each turn.',
    'Postgame',count+' of 100 patches on the flag. '+(count===100?'Celebrate with a copy of the completed flag!':'We have room for '+(100-count)+' more.'),
  ].join('\n')
}
