// All scores and invitations are local, friendly challenges. They convey no authority.
import { validQuickMode } from './engine.mjs'
import { profileStore } from './profile-store.mjs'
import { clubhouseKey } from './clubhouse-state.mjs'
import { getFixture, matchesFixture, practiceId } from './season-fixtures.mjs'
import { coachRoster } from './coach-playbook.mjs'
import { scoringPeriods } from './scoring.mjs'
const matchup = (g,teams) => getFixture(g.fixture) || teams[g.match]
const validFixture = g => {
  const f = getFixture(g?.fixture)
  return !!f && matchesFixture(g, f)
}
const KEY = 'football-squares.club.v1'
const DAY = 86400000
const HISTORY = 12
const utc = () => Math.floor(Date.now() / DAY)
const valid = (x, max = 1e9) => Number.isInteger(x) && x >= 0 && x <= max
const number = (n, max) => valid(n, max) ? n : 0
const seedOK = s => valid(s, 0xffffffff)
const nameOK = s => typeof s === 'string' && s.length <= 18 && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u.test(s) && s.trim() === s
const picksOK = (p,limit) => Array.isArray(p) && p.length <= limit && new Set(p).size === p.length && p.every(i => valid(i, 99))
const boardOK = g => g && typeof g === 'object' && validQuickMode(g) &&
  (g.version === undefined || g.version === 3) && seedOK(g.seed) && valid(g.match, 3) &&
  picksOK(g.picks, g.quickFive ? 5 : [5,10].includes(g.limit) && validFixture(g) ? g.limit : 3)
// An invite has its own board and can never spend the weekly XP slot.
const boardKey = g => (g.friendly === true && g.version === 3 && validFixture(g) ? 'friend:' : '') + g.seed + ':' + g.match
const missions = [
  ['boards', 'Finish a board', 1],
  ['runs', 'Play two arcade rounds', 2],
  ['full', 'Finish with at least three picks', 1]
]
const badges = [
  ['flag','Kickoff','Complete your first board', c => c.boards],
  ['target','On the money','Win a quarter or overtime', c => c.hits],
  ['bolt','Double threat','Play Field Goal and Route Rush', c => c.kick && c.rush],
  ['fire','Hot streak','Play three days in a row', c => c.longest >= 3],
  ['star','All-star','Reach level five', c => c.level >= 5],
  ['cup','Veteran','Finish ten unique boards', c => c.boards >= 10],
  ['bolt','Arcade tour','Play all three arcade games', c => c.kick && c.rush && c.snap],
  ['target','First upset','Beat a guide at their own game', c => defeated(c) > 0],
  ['cup','Crew champion','Beat all 12 guides', c => defeated(c) === coachRoster.length]
]

// Earlier scorecards have four recorded outcomes, even if the simulation
// went to overtime. Keep their original numbers and XP when loading.
const periodCount = entry => entry?.periods === 5 ? 5 : 4
function replayDetails(g) {
  if (g.version !== 3) return {}
  if (!Array.isArray(g.draw) || g.draw.length !== 5 ||
      !Array.from(g.draw).every(v => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v))) return null
  return { version:3, draw:[...g.draw], ...(g.quickFive ? {limit:5,quickFive:true} : {}), ...(g.friendly === true && validFixture(g) ? {friendly:true} : {}) }
}
function cleanEntry(g) {
  const periods = periodCount(g)
  if (!boardOK(g) || !g.picks.length || !valid(g.home, 999) || !valid(g.away, 999)
      || !valid(g.hits, periods) || !valid(g.day, 1000000)) return null
  const saved = replayDetails(g)
  if (!saved) return null
  const {seed,match,picks,home,away,hits,day} = g
  const crew = nameOK(g.crew?.name) && ['you','opponent','tie'].includes(g.crew?.winner) &&
    ['hits','calls','tie'].includes(g.crew?.decidedBy)
    ? {name:g.crew.name,winner:g.crew.winner,decidedBy:g.crew.decidedBy} : null
  return {...saved,seed,match,picks:[...picks],home,away,hits,periods,day,...(crew?{crew}:{}),...(validFixture(g)?{fixture:g.fixture,limit:g.limit===10?10:5}:{})}
}
const defeated = club => coachRoster.filter(g=>club.crewRecord?.[g.id]?.you>0).length
function crewRecord(raw) {
  const totals={}
  for(const {id} of coachRoster){
    const item=raw?.[id]
    if(item && ['you','opponent','tie'].every(k=>valid(item[k])))
      totals[id]={you:item.you,opponent:item.opponent,tie:item.tie}
  }
  return totals
}
function normalize(input) {
  const x = input || {}
  const xp = number(x.xp)
  const last = number(x.last)
  const streak = last === utc() || last === utc()-1 ? number(x.streak) : 0
  const daily = x.daily?.day === utc() ? x.daily : {}
  const history = Array.isArray(x.history) ? x.history.slice(0,HISTORY).map(cleanEntry).filter(Boolean) : []
  const seen = Array.isArray(x.seen) ? x.seen.filter(s => typeof s === 'string' && /^(?:friend:)?\d{1,10}:[0-3]$/.test(s)) : []
  const boards = number(x.boards)
  const periods = valid(x.periods,boards*5) && x.periods>=boards*4 ? x.periods : boards*4
  const duelSize = periodCount(x.duel)
  const duel = x.duel && nameOK(x.duel.name) && valid(x.duel.guest,duelSize) && valid(x.duel.host,duelSize)
    ? {name:x.duel.name,guest:x.duel.guest,host:x.duel.host,periods:duelSize} : null
  return {
    name:nameOK(x.name) ? x.name : 'Rookie', xp, level:1+Math.floor(xp/100),
    best:{kick:number(x.best?.kick), rush:number(x.best?.rush),...(x.best?.snap!==undefined?{snap:number(x.best.snap,100)}:{})},
    snap:number(x.snap), boards, periods, hits:number(x.hits), kick:number(x.kick), rush:number(x.rush),
    last, streak, longest:Math.max(streak,number(x.longest)), history, seen, duel, crewRecord:crewRecord(x.crewRecord),
    daily:{day:utc(), boards:number(daily.boards), runs:number(daily.runs), full:number(daily.full)}
  }
}
const clubStore = profileStore(KEY,normalize)
export const loadClub = clubStore.read
export const saveClub = clubStore.write
// Opening an invitation often creates another tab. Refresh before recording a
// round so the older tab preserves progress already saved by the new one.
function refresh(club) {
  const latest = loadClub()
  if (clubStore.hasValue()) Object.assign(club,latest)
}
function reward(c, base, events) {
  const today = utc()
  if (c.last !== today) {
    c.streak = c.last === today-1 ? c.streak + 1 : 1
    c.longest = Math.max(c.streak,c.longest)
    c.last = today
  }
  if (c.daily.day !== today) c.daily = {day:today,boards:0,runs:0,full:0}
  for (const [event,,goal] of missions) {
    if (events.includes(event) && ++c.daily[event] === goal) base += 15
  }
  c.xp += base
  c.level = 1 + Math.floor(c.xp/100)
  saveClub(c)
  return base
}
// Each call predicts the differential for one quarter, including any OT in Q4.
export function correctCalls(quarters, calls = []) {
  return quarters.reduce((count, q, i) => {
    const prev = quarters[i-1]
    const delta = q.home - (prev?.home || 0) - q.away + (prev?.away || 0)
    const winner = delta > 0 ? 'home' : delta < 0 ? 'away' : 'tie'
    return count + Number(calls[i] === winner)
  }, 0)
}
const validOutcome = q => valid(q?.index,99) && valid(q.home,999) && valid(q.away,999)
const validFinal = quarters => Array.isArray(quarters) && quarters.length === 4 &&
  Array.from(quarters).every((q,i) => validOutcome(q) &&
    (!q.regulation || i===3 && validOutcome(q.regulation) && q.regulation.home===q.regulation.away))

function creditBoard(club, key, periods, hits, picks, correct = 0) {
  club.seen.push(key)
  club.hits += hits
  club.periods += periods
  club.boards++
  return reward(club, 25 + 40*hits + 10*correct, picks >= 3 ? ['boards','full'] : ['boards'])
}

// Called after the room's draw and local grant have been verified. Only the
// draw key and aggregate progress survive. Room play has no solo rematch.
export function recordRoomFinish(club, room) {
  if (room?.turn !== 4 || room.locked === false || !seedOK(room.seed) || !valid(room.match,3) ||
      !validFinal(room.quarters) || !Array.isArray(room.players) || room.players.length < 2 ||
      room.players.length > 20 || !valid(room.me,room.players.length-1)) return 0
  const cap = room.cap ?? 10
  if (!valid(cap,10) || !cap || room.players[room.me]?.left) return 0
  const occupied = new Set()
  for (const seat of room.players) {
    const limit = seat?.vip === false ? Math.min(5,cap) : cap
    if (!picksOK(seat?.picks,limit) || !seat.picks.length) return 0
    for (const pick of seat.picks) {
      if (!valid(pick,99) || occupied.has(pick)) return 0
      occupied.add(pick)
    }
  }
  refresh(club)
  const key = boardKey(room)
  if (club.seen.includes(key)) return 0
  const picks = room.players[room.me].picks
  const periods = scoringPeriods(room.quarters)
  const hits = periods.filter(q => picks.includes(q.index)).length
  return creditBoard(club,key,periods.length,hits,picks.length)
}

export function recordGame(club, game, challenger, calls = [], crew, {replay=false} = {}) {
  if (!boardOK(game) || game.phase !== 'final' || !game.picks.length || !validFinal(game.quarters)) return 0
  refresh(club)
  const key = boardKey(game)
  const outcomes = scoringPeriods(game.quarters)
  const periods = outcomes.length
  const count = p => outcomes.filter(q => p.includes(q.index)).length
  const hits = count(game.picks)
  const original = club.history.find(g => boardKey(g) === key)
  const rival = boardOK(challenger) && nameOK(challenger.name) && challenger.seed === game.seed && challenger.match === game.match && challenger.picks.length
    ? challenger : null
  if (rival || original) {
    const opponent = rival || original
    club.duel = {name:rival?.name || club.name,host:count(opponent.picks),guest:hits,periods}
  }
  const fixture = !game.friendly && validFixture(game) && getFixture(game.fixture)
  const otherID = fixture && (game.version === 3 ? fixture.seed : practiceId(fixture))
  if (replay || original || club.seen.includes(key) || (fixture && club.seen.includes(otherID+':'+game.match))) {
    saveClub(club)
    return 0
  }
  const {home,away} = game.quarters[3]
  const entry = cleanEntry({...game,home,away,hits,periods,day:utc(),crew})
  if (!entry) return 0
  club.history = [entry, ...club.history].slice(0,HISTORY)
  if(crew?.complete && coachRoster.some(g=>g.id===crew.id && g.name===crew.name) &&
    ['you','opponent','tie'].includes(crew.winner)){
    const totals=club.crewRecord[crew.id]??={you:0,opponent:0,tie:0}
    totals[crew.winner]++
  }
  return creditBoard(club,key,periods,hits,game.picks.length,correctCalls(game.quarters,calls))
}
export function recordArcade(club, id, score) {
  if (!['kick','rush','snap'].includes(id) || !valid(score,id==='snap'?100:1e9)) return 0
  refresh(club)
  club.best[id] = Math.max(score,club.best[id]||0)
  club[id]++
  return reward(club, 10 + Math.min(15,Math.floor(score/10)), ['runs'])
}

function invitation(g, name) {
  if (!boardOK(g) || !g.picks.length || !nameOK(name)) throw new TypeError('Invalid challenge')
  const u = new URL(location.href)
  u.search = ''
  // Keep a completed legacy replay portable. All new invites are pick slips.
  // Never put an ID, an opening, a pending call or any scores in a v3 link.
  const payload = g.version === undefined && finalGame(g)
    ? [g.seed,g.match,name,g.picks,...(validFixture(g)?[g.fixture,g.limit||5]:[])]
    : {version:3, match:g.match, name, picks:g.picks,
        ...(validFixture(g) ? {fixture:g.fixture,limit:g.limit===10?10:5} : g.quickFive ? {limit:5} : {})}
  u.hash = 'challenge=' + encodeURIComponent(JSON.stringify(payload))
  return u.href
}
export async function shareGame(game, club) {
  return invitation(game,club.name)
}
function readPickSlip(data) {
  if (data?.version !== 3 || !valid(data.match, 3) || !nameOK(data.name)) return null
  const weekly = Object.hasOwn(data, 'fixture')
  const f = weekly && getFixture(data.fixture)
  const five = !weekly && data.limit === 5
  const fields = ['version','match','name','picks',...(weekly ? ['fixture','limit'] : five ? ['limit'] : [])]
  if (Object.keys(data).some(k => !fields.includes(k)) ||
      (weekly && (!f || f.match !== data.match || ![5,10].includes(data.limit))) ||
      !picksOK(data.picks,weekly || five ? data.limit : 3) || !data.picks.length) return null
  return {version:3, match:data.match, name:data.name, picks:data.picks,
    ...(weekly ? {fixture:f.id,limit:data.limit} : five ? {quickFive:true,limit:5} : {})}
}
export function readChallenge() {
  try {
    const h = location.hash
    if (!h.startsWith('#challenge=') || h.length > 512) return null
    const data = JSON.parse(decodeURIComponent(h.slice(11)))
    if (!Array.isArray(data)) return readPickSlip(data)
    if (![4,5,6].includes(data.length)) return null
    const [seed,match,name,picks,fixture,limit=5] = data
    const g = {seed,match,name,picks, ...(data.length>=5?{fixture,limit}:{})}
    if (data.length>=5 && (!validFixture(g) || ![5,10].includes(limit))) return null
    return nameOK(name) && boardOK(g) && picks.length ? g : null
  } catch { return null }
}

// The daily ID only tracks local completions, including older saves.
export function dailyMatch(day = utc()) {
  return {version:3,seed:Math.imul(day,2654435761)>>>0,match:day%4,picks:[]}
}

const paths = {
  star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
  fire:'M12 2c0 6-8 8-8 13a8 8 0 0016 0c0-3-2-6-3-7l-2 4c1-5-3-10-3-10Z M12 15l-2 4a2 2 0 004 0Z',
  target:'M21 12a9 9 0 11-9-9 M17 12a5 5 0 11-5-5 M12 12l9-9m-4 0v4h4',
  flag:'M5 22V3c6-3 8 3 15 0v11c-7 3-9-3-15 0',
  cup:'M6 3h12v7a6 6 0 01-12 0ZM6 5H2c0 4 1 7 5 7M18 5h4c0 4-1 7-5 7M12 16v5m-5 0h10',
  bolt:'M14 2L3 14h7l-1 8 12-13h-8Z',
  share:'M10 14l4-4m-5-1 4-4a4 4 0 016 6l-4 4m0 0-4 4a4 4 0 01-6-6l4-4',
  go:'M4 12h16m-7-7 7 7-7 7', done:'M4 12l5 5L20 6'
}
const icon = key => `<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`
const esc = text => String(text).replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`)
const lbl = s => `<span class="club-kicker">${s}</span>`
const action = (key, text, symbol, primary='') => `<button type="button" class="club-btn ${primary}" data-club="${key}">${text} ${icon(symbol)}</button>`
const strip = (value,max) => `<progress value="${value}" max="${max}" aria-label="${value} of ${max}"></progress>`
const lines = (label, amount) => `<div>${lbl(label)}<strong>${amount}</strong></div>`
const finalGame = g => g && (g.phase === 'final' || valid(g.hits,periodCount(g)))

function dailyCard(c) {
  const current = c.daily.day === utc() ? c.daily : {}
  const done = missions.filter(([k,,n]) => current[k] >= n).length
  return `<section class="club-card">
    <div class="club-row"><h2>Daily goals</h2>${lbl(`${done} / 3`)}</div>
    ${missions.map(([key,text,max]) => {
      const val = Math.min(max,current[key] || 0)
      return `<div class="club-task ${val === max ? 'club-active' : ''}">
      <div class="club-token">${val === max ? icon('done') : `${val}/${max}`}</div>
      <div><strong>${text}</strong>${strip(val,max)}</div><b>+15 XP</b></div>`
    }).join('')}
    <p>XP is awarded automatically. Goals reset at midnight UTC.</p>
  </section>`
}

function historyCard(c,teams) {
  return `<section class="club-card club-span"><div class="club-row"><h2>Game history</h2>${lbl('Last 12 boards')}</div>
    ${c.history.map(entry => {
      const {away,home} = matchup(entry,teams)
      const day = new Date(entry.day*DAY).toLocaleDateString('en-US',{month:'short',day:'numeric', timeZone:'UTC'})
      return `<div class="club-match"><div><strong>${esc(home.abbr)} ${entry.home} &nbsp;–&nbsp; ${entry.away} ${esc(away.abbr)}</strong>
        <p>${day} · ${entry.quickFive?'Quick Five · ':''}${entry.hits} of ${entry.periods} ${entry.periods===5 ? 'periods won · OT' : 'quarters won'}</p>
          ${entry.crew?`<p>vs ${esc(entry.crew.name)} · ${{you:'You won',tie:'Tied',opponent:'Rival won'}[entry.crew.winner]}${entry.crew.decidedBy==='calls'?' on calls':''}</p>`:''}</div>
        <div class="club-picks">${entry.picks.map(i=>`<b>${String(i+1).padStart(2,'0')}</b>`).join('')}</div>
        <div class="club-actions">${action('share-'+boardKey(entry),'Share','share')}${action('replay-'+boardKey(entry),'Rematch','go')}</div></div>`
    }).join('') || `<p>Finish a game to save its final score and challenge a friend to beat your picks.</p>`}
    <div data-fallback role="status"></div>
  </section>`
}

function profile(c) {
  return `<section class="club-card club-player">
    <div class="club-heroName"><span class="club-avatar">${esc(Array.from(c.name)[0].toUpperCase())}</span>
      <div>${lbl('Level '+c.level)}<h2>${esc(c.name)}</h2></div></div>
    <div class="club-row"><b>${c.xp} XP</b><span>${100-c.xp%100} XP to level ${c.level+1}</span></div>
    ${strip(c.xp%100,100)}
    <form class="club-form"><label for="club-name">Player nickname</label>
      <div><input id="club-name" value="${esc(c.name)}" maxlength="18" required autocomplete="off">
      <button class="club-btn club-primary" type="submit">Save</button></div>
      <p role="status">Use a nickname. This appears in your shared links.</p></form>
    <div class="club-stats">${lines('Boards',c.boards)}${lines('Periods won',c.hits)}${lines('Best streak',c.longest+'d')}</div>
  </section>`
}

function rivals(c) {
  return `<section class="club-card club-span crew-record"><div class="club-row"><h2>Beat the crew</h2>${lbl(defeated(c)+' / '+coachRoster.length+' beaten')}</div>
    <p>Choose a guide for a fresh game. Results show your wins, losses and ties. Each new game uses a different draw.</p>
    <div class="crew-stamps">${coachRoster.map(({name,avatar,id},i)=>{
      const record=c.crewRecord[id]
      const score=record?record.you+' W · '+record.opponent+' L · '+record.tie+' T':'Play a first match'
      return `<button data-action="duel" data-id="${i}" class="${record?.you?'beaten':''}" aria-label="Play ${name}, ${score}" title="Play a new match against ${name}">
        <img loading="lazy" src="${avatar}" alt=""><span><b>${name}</b><small>${score}</small></span>${icon(record?.you?'cup':'go')}</button>`
    }).join('')}</div></section>`
}

function awards(c) {
  return `<section class="club-card club-span"><div class="club-row"><h2>Trophy case</h2>${lbl(badges.filter(b=>b[3](c)).length+' / '+badges.length+' earned')}</div>
    <div class="club-awards">${badges.map(([iconName,name,desc,earned]) =>
      `<div class="club-award ${earned(c) ? 'club-active' : ''}"><div class="club-token">${icon(iconName)}</div>
        <div><strong>${name}</strong><p>${earned(c)?'Earned · ':''}${desc}</p></div></div>`).join('')}</div>
    <div class="club-stats">${lines('Kick best',c.best.kick)}${lines('Rush best',c.best.rush)}${lines('Snap best',c.best.snap||0)}${lines('Arcade runs',c.kick+c.rush+c.snap)}</div>
  </section>`
}

function lounge(c, recent, teams, today, live) {
  const {away,home} = matchup(recent,teams)
  const finished = finalGame(recent)
  const canShare = recent.picks.length > 0
  const rematch = c.seen.includes(boardKey(today))
  return `<section class="club-card club-ticket">
    <div class="club-row">${lbl(finished?'Last matchup':'Current matchup')}${icon('flag')}</div>
    <h2>${esc(away.abbr)} <em>AT</em> ${esc(home.abbr)}</h2>
    <p>${finished ? 'Hand over the screen for a second try at the same game. Only the first result earns XP.' : canShare ? 'Invite a friend to compare picks on a fresh draw. Finish your board to unlock pass-and-play.' : 'Choose at least one square to challenge a friend. Finish your board to unlock pass-and-play.'}</p>
    <div class="club-actions">${finished ? action('pass','Pass & play','go','club-primary') : ''}${canShare ? action('share','Share link','share',finished?'':'club-primary') : action('play','Choose squares','go','club-primary')}</div>
    <div data-fallback role="status"></div>
    <p>Links include your nickname and picks. New links compare both sets on a fresh draw on your friend’s device. Completed legacy links replay their original scores.</p>
    ${live?`<div class="club-actions">${action('friend','Host one friend','go')}</div>
      <p>Play together on one private board. Each player picks fresh squares. The invitation leaves your saved games on this device.</p>`:''}
    ${c.duel ? `<div class="club-row club-duel">${lbl('Latest challenge · '+c.duel.periods+' periods')}<strong>${esc(c.duel.name)} ${c.duel.host} – ${c.duel.guest} You</strong></div>` : ''}
    </section>
    <section class="club-card club-span"><div class="club-row">
      <div>${lbl('Daily matchup')}<h2>${esc(teams[today.match].away.city)} vs ${esc(teams[today.match].home.city)}</h2>
      <p>Same matchup today. Your device draws its own digits and scores. ${rematch?'Already played. Rematches are for practice.':'Win a quarter for a 40 XP bonus.'}</p></div>
      <div class="club-actions">${action('daily',rematch?'Play again':'Play daily','go','club-primary')}
        ${live?action('private','Host Private Daily','go'):''}</div></div>
      ${live?'<p>Give your group of 2–20 a private draw for today’s matchup. Only players with an invitation can join.</p>':''}</section>`
}

// A score can arrive while a player is editing a nickname or about to use
// the keyboard on a history row. Keep the form and follow the same game.
function refreshCards(root, html) {
  const doc = root.ownerDocument
  const focus = root.contains(doc.activeElement) ? doc.activeElement : null
  const next = doc.createElement('template')
  next.innerHTML = html
  const before = root.querySelector('.club-layout')
  const after = next.content.querySelector('.club-layout')
  const replace = (old, fresh) => { if (!old.isEqualNode(fresh)) old.replaceWith(fresh) }
  for (const selector of ['.club-heading','.club-note']) {
    replace(root.querySelector(selector),next.content.querySelector(selector))
  }
  for (const [i, fresh] of [...after.children].entries()) {
    const old = before.children[i]
    if (fresh.matches('.club-player')) {
      for (const selector of ['.club-heroName','.club-row','progress','.club-stats']) {
        replace(old.querySelector(selector),fresh.querySelector(selector))
      }
      const input = old.querySelector('#club-name')
      const name = fresh.querySelector('#club-name').value
      if (name !== input.defaultValue) {
        const editing = input.value !== input.defaultValue
        if (!editing) input.value = name
        input.defaultValue = name
        old.querySelector('.club-form p').textContent = editing
          ? 'Another tab changed the nickname. Save to use your draft.'
          : 'Nickname updated in another tab.'
      }
    } else {
      // Keep a manually selected invitation available when copying is blocked.
      const fallback = old.querySelector('[data-fallback]')
      if (fallback?.contains(focus)) fresh.querySelector('[data-fallback]')?.replaceWith(fallback)
      replace(old,fresh)
    }
  }
  if (focus && doc.activeElement !== focus) {
    const same = focus.isConnected ? focus : [...root.querySelectorAll('button')].find(button =>
      JSON.stringify(button.dataset) === JSON.stringify(focus.dataset))
    const target = same || root
    target.focus({preventScroll:true})
  }
}

export function mountClub(root,{club:c,game,teams,onPlay,onChange,view,extras,onShare,roomsEnabled=false,onHost}) {
  const isProfile = view === 'profile'
  refresh(c)
  const controller = new AbortController()
  const {signal} = controller
  let recent, today, displayed
  function render(live = false) {
    today = dailyMatch()
    const current = typeof game === 'function' ? game() : game
    displayed = new Map(c.history.map(entry => [boardKey(entry),entry]))
    recent = (finalGame(current) && current) || c.history[0] || current || today
    const html = `<div class="club-root"><div class="club-row club-heading"><h1>${isProfile?'Player profile':'Sports lounge'}</h1>
      <div class="club-streak">${icon('fire')} ${c.last < utc()-1 ? 0 : c.streak} day streak</div></div>
      <div class="club-layout">
      ${extras?.()||''}${isProfile?profile(c):lounge(c,recent,teams,today,roomsEnabled && !!onHost)}
      ${dailyCard(c)}
      ${isProfile?awards(c)+rivals(c):''}
      ${historyCard(c,teams)}</div><p class="club-note">${clubStore.temporary() ? 'Storage unavailable. Progress lasts for this session only.' : 'Scores and progress stay in this browser.'} Day boundaries use UTC.</p></div>`
    if (live) refreshCards(root, html)
    else root.innerHTML = html
  }
  render()
  const sources = new Set([KEY,clubhouseKey,'football-squares.bank.v2','football-squares.board.v1',
    'football-squares.season.2026.v1','football-squares.studio.v1'])
  root.ownerDocument?.defaultView?.addEventListener('storage', event => {
    if (!sources.has(event.key) && !event.key?.startsWith('football-squares.community.v1.seat.')) return
    if (event.newValue === null && event.key === 'football-squares.board.v1') return
    if (event.key === KEY) refresh(c)
    render(true)
  },{signal})
  root.addEventListener('submit', e => {
    if (!e.target.matches('.club-form')) return
    e.preventDefault()
    const input = e.target.querySelector('input')
    const name = input.value.trim()
    if (!nameOK(name)) {
      e.target.querySelector('p').textContent = 'Start with a letter or number. Use letters, numbers, spaces, dashes or underscores.'
      input.focus()
      return
    }
    refresh(c)
    c.name = name
    const saved = saveClub(c)
    render()
    root.querySelector('.club-form p').textContent = saved ? 'Nickname saved to this browser.' : 'Storage unavailable. Nickname saved for this session only.'
    root.querySelector('#club-name').focus()
    onChange?.()
  },{signal})
  root.addEventListener('click', async e => {
    const btn = e.target.closest('[data-club]')
    if (!btn) return
    const [task,key] = btn.dataset.club.split('-')
    const g = key === undefined ? recent : displayed.get(key)
    if (!g) return
    if (roomsEnabled && task === 'private') return onHost?.({kind:'daily',match:dailyMatch().match,fixture:''})
    if (roomsEnabled && task === 'friend')
      return onHost?.({kind:'friend',match:g.match,fixture:validFixture(g)?g.fixture:''})
    if (task === 'play') return onPlay(g.seed,g.match,null,g)
    if (task === 'daily') { const daily = dailyMatch(); return onPlay(daily.seed,daily.match,null,daily) }
    if (task === 'pass' || task === 'replay') {
      return onPlay(g.seed,g.match,{seed:g.seed,match:g.match,name:c.name,picks:[...g.picks],
        ...(g.version === 3 ? {version:3} : {}), ...(g.quickFive ? {limit:5,quickFive:true} : {}),
        ...(validFixture(g)?{fixture:g.fixture,limit:g.limit===10?10:5}:{})},g)
    }
    if (task !== 'share') return
    const status = btn.closest('section').querySelector('[data-fallback]')
    const link = invitation(g,c.name)
    try {
      await navigator.clipboard.writeText(link)
      onShare?.(g)
      status.textContent = 'Challenge link copied. Send it to a friend to play.'
    } catch {
      status.textContent = 'Copy this challenge link to send to a friend.'
      const input = document.createElement('input')
      input.setAttribute('aria-label','Challenge link')
      input.readOnly = true
      input.value = link
      status.append(input)
      input.select()
    }
  },{signal})
  return () => controller.abort()
}
