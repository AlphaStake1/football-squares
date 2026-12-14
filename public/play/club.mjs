// All scores and invitations are local, friendly challenges. They convey no authority.
import { getFixture } from './season-fixtures.mjs'
import { scoringPeriods } from './scoring.mjs'
const matchup = (g,teams) => getFixture(g.fixture) || teams[g.match]
const validFixture = g => {
  const f = getFixture(g?.fixture)
  return !!(f && f.seed === g.seed && f.match === g.match)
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
const boardOK = g => g && seedOK(g.seed) && valid(g.match, 3) && picksOK(g.picks, [5,10].includes(g.limit) && validFixture(g) ? g.limit : 3)
const boardKey = g => `${g.seed}:${g.match}`
const missions = [
  ['boards', 'Finish a board', 1],
  ['runs', 'Play two arcade rounds', 2],
  ['full', 'Finish with three picks', 1]
]
const badges = [
  ['flag','Kickoff','Complete your first board', c => c.boards],
  ['target','On the money','Win a quarter or overtime', c => c.hits],
  ['bolt','Double threat','Play Field Goal and Route Rush', c => c.kick && c.rush],
  ['fire','Hot streak','Play three days in a row', c => c.longest >= 3],
  ['star','All-star','Reach level five', c => c.level >= 5],
  ['cup','Veteran','Finish ten unique boards', c => c.boards >= 10]
]

// Earlier scorecards have four recorded outcomes, even if the simulation
// went to overtime. Keep their original numbers and XP when loading.
const periodCount = entry => entry?.periods === 5 ? 5 : 4
function cleanEntry(g) {
  const periods = periodCount(g)
  if (!boardOK(g) || !g.picks.length || !valid(g.home, 999) || !valid(g.away, 999)
      || !valid(g.hits, periods) || !valid(g.day, 1000000)) return null
  const {seed,match,picks,home,away,hits,day} = g
  return {seed,match,picks:[...picks],home,away,hits,periods,day,...(validFixture(g)?{fixture:g.fixture,limit:g.limit===10?10:5}:{})}
}
function normalize(input) {
  const x = input || {}
  const xp = number(x.xp)
  const last = number(x.last)
  const streak = last === utc() || last === utc()-1 ? number(x.streak) : 0
  const daily = x.daily?.day === utc() ? x.daily : {}
  const history = Array.isArray(x.history) ? x.history.slice(0,HISTORY).map(cleanEntry).filter(Boolean) : []
  const seen = Array.isArray(x.seen) ? x.seen.filter(s => typeof s === 'string' && /^\d{1,10}:[0-3]$/.test(s)) : []
  const boards = number(x.boards)
  const periods = valid(x.periods,boards*5) && x.periods>=boards*4 ? x.periods : boards*4
  const duelSize = periodCount(x.duel)
  const duel = x.duel && nameOK(x.duel.name) && valid(x.duel.guest,duelSize) && valid(x.duel.host,duelSize)
    ? {name:x.duel.name,guest:x.duel.guest,host:x.duel.host,periods:duelSize} : null
  return {
    name:nameOK(x.name) ? x.name : 'Rookie', xp, level:1+Math.floor(xp/100),
    best:{kick:number(x.best?.kick), rush:number(x.best?.rush),...(x.best?.snap!==undefined?{snap:number(x.best.snap,100)}:{})},
    snap:number(x.snap), boards, periods, hits:number(x.hits), kick:number(x.kick), rush:number(x.rush),
    last, streak, longest:Math.max(streak,number(x.longest)), history, seen, duel,
    daily:{day:utc(), boards:number(daily.boards), runs:number(daily.runs), full:number(daily.full)}
  }
}
let memory = null
let sessionOnly = false
export function loadClub() {
  if (!sessionOnly) {
    try { memory = JSON.parse(localStorage.getItem(KEY)) }
    catch { /* Keep the last good snapshot when storage is inaccessible. */ }
  }
  return normalize(memory)
}
export function saveClub(club) {
  memory = normalize(club)
  try {
    localStorage.setItem(KEY, JSON.stringify(memory))
    sessionOnly = false
    return true
  } catch {
    sessionOnly = true
    return false
  }
}
// Opening an invitation often creates another tab. Refresh before recording a
// round so the older tab preserves progress already saved by the new one.
function refresh(club) {
  const latest = loadClub()
  if (memory) Object.assign(club,latest)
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

export function recordGame(club, game, challenger, calls = []) {
  if (!boardOK(game) || game.phase !== 'final' || !game.picks.length || !Array.isArray(game.quarters)
      || game.quarters.length !== 4 || !game.quarters.every((q,i) => validOutcome(q) &&
        (!q.regulation || i===3 && validOutcome(q.regulation) && q.regulation.home===q.regulation.away))) return 0
  refresh(club)
  const key = boardKey(game)
  const outcomes = scoringPeriods(game.quarters)
  const periods = outcomes.length
  const count = p => outcomes.filter(q => p.includes(q.index)).length
  const hits = count(game.picks)
  const original = club.history.find(g => boardKey(g) === key)
  const rival = boardOK(challenger) && nameOK(challenger.name) && boardKey(challenger) === key && challenger.picks.length
    ? challenger : null
  if (rival || original) {
    const opponent = rival || original
    club.duel = {name:rival?.name || club.name,host:count(opponent.picks),guest:hits,periods}
  }
  if (original || club.seen.includes(key)) { saveClub(club); return 0 }
  const {home,away} = game.quarters[3]
  club.history = [cleanEntry({...game,home,away,hits,periods,day:utc()}), ...club.history].slice(0,HISTORY)
  club.seen.push(key)
  club.hits += hits
  club.periods += periods
  club.boards++
  return reward(club, 25 + 40*hits + 10*correctCalls(game.quarters, calls), game.picks.length >= 3 ? ['boards','full'] : ['boards'])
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
  u.hash = 'challenge=' + encodeURIComponent(JSON.stringify([g.seed,g.match,name,g.picks,...(validFixture(g)?[g.fixture,g.limit||5]:[])]))
  return u.href
}
export async function shareGame(game, club) {
  const link = invitation(game,club.name)
  try { await navigator.clipboard.writeText(link) } catch { /* A selectable link remains available. */ }
  return link
}
export function readChallenge() {
  try {
    const h = location.hash
    if (!h.startsWith('#challenge=') || h.length > 512) return null
    const data = JSON.parse(decodeURIComponent(h.slice(11)))
    if (!Array.isArray(data) || ![4,5,6].includes(data.length)) return null
    const [seed,match,name,picks,fixture,limit=5] = data
    const g = {seed,match,name,picks, ...(data.length>=5?{fixture,limit}:{})}
    if (data.length>=5 && (!validFixture(g) || ![5,10].includes(limit))) return null
    return nameOK(name) && boardOK(g) && picks.length ? g : null
  } catch { return null }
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
    ${c.history.map((entry,i) => {
      const {away,home} = matchup(entry,teams)
      const day = new Date(entry.day*DAY).toLocaleDateString('en-US',{month:'short',day:'numeric', timeZone:'UTC'})
      return `<div class="club-match"><div><strong>${esc(home.abbr)} ${entry.home} &nbsp;–&nbsp; ${entry.away} ${esc(away.abbr)}</strong>
        <p>${day} · ${entry.hits} of ${entry.periods} ${entry.periods===5 ? 'periods won · OT' : 'quarters won'}</p></div>
        <div class="club-picks">${entry.picks.map(i=>`<b>${String(i+1).padStart(2,'0')}</b>`).join('')}</div>
        <div class="club-actions">${action('share-'+i,'Share','share')}${action('replay-'+i,'Rematch','go')}</div></div>`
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

function awards(c) {
  return `<section class="club-card club-span"><div class="club-row"><h2>Trophy case</h2>${lbl(badges.filter(b=>b[3](c)).length+' / 6 earned')}</div>
    <div class="club-awards">${badges.map(([iconName,name,desc,earned]) =>
      `<div class="club-award ${earned(c) ? 'club-active' : ''}"><div class="club-token">${icon(iconName)}</div>
        <div><strong>${name}</strong><p>${earned(c)?'Earned · ':''}${desc}</p></div></div>`).join('')}</div>
    <div class="club-stats">${lines('Kick best',c.best.kick)}${lines('Rush best',c.best.rush)}${lines('Snap best',c.best.snap||0)}${lines('Arcade runs',c.kick+c.rush+c.snap)}</div>
  </section>`
}

function lounge(c, recent, teams, today) {
  const {away,home} = matchup(recent,teams)
  const finished = finalGame(recent)
  const canShare = recent.picks.length > 0
  const rematch = c.seen.includes(boardKey(today))
  return `<section class="club-card club-ticket">
    <div class="club-row">${lbl(finished?'Last matchup':'Current matchup')}${icon('flag')}</div>
    <h2>${esc(away.abbr)} <em>AT</em> ${esc(home.abbr)}</h2>
    <p>${finished ? 'Hand over the screen for a second try at the same game. Only the first result earns XP.' : canShare ? 'Invite a friend to the same simulation. Finish your board to unlock pass-and-play.' : 'Choose at least one square to challenge a friend. Finish your board to unlock pass-and-play.'}</p>
    <div class="club-actions">${finished ? action('pass','Pass & play','go','club-primary') : ''}${canShare ? action('share','Share link','share',finished?'':'club-primary') : action('play','Choose squares','go','club-primary')}</div>
    <div data-fallback role="status"></div>
    <p>Links include your nickname and picks. Friends play independently and compare results on their device.</p>
    ${c.duel ? `<div class="club-row club-duel">${lbl('Latest challenge · '+c.duel.periods+' periods')}<strong>${esc(c.duel.name)} ${c.duel.host} – ${c.duel.guest} You</strong></div>` : ''}
    </section>
    <section class="club-card club-span"><div class="club-row">
      <div>${lbl('Daily matchup')}<h2>${esc(teams[today.match].away.city)} vs ${esc(teams[today.match].home.city)}</h2>
      <p>Everyone gets the same board today. ${rematch?'Already played. Rematches are for practice.':'Win a quarter for a 40 XP bonus.'}</p></div>
      ${action('daily',rematch?'Play again':'Play daily','go','club-primary')}</div></section>`
}

export function mountClub(root,{club:c,game,teams,onPlay,onChange,view,extras,onShare}) {
  const isProfile = view === 'profile'
  refresh(c)
  const controller = new AbortController()
  const {signal} = controller
  let recent, today
  function render() {
    today = {seed:Math.imul(utc(),2654435761)>>>0,match:utc()%4,picks:[]}
    recent = (finalGame(game) && game) || c.history[0] || game || today
    root.innerHTML = `<div class="club-root"><div class="club-row club-heading"><h1>${isProfile?'Player profile':'Sports lounge'}</h1>
      <div class="club-streak">${icon('fire')} ${c.last < utc()-1 ? 0 : c.streak} day streak</div></div>
      <div class="club-layout">
      ${extras?.()||''}${isProfile?profile(c):lounge(c,recent,teams,today)}
      ${dailyCard(c)}
      ${isProfile?awards(c):''}
      ${historyCard(c,teams)}</div><p class="club-note">${sessionOnly ? 'Storage unavailable. Progress lasts for this session only.' : 'Scores and progress stay in this browser.'} Day boundaries use UTC.</p></div>`
  }
  render()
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
    const [task,index] = btn.dataset.club.split('-')
    const g = index === undefined ? recent : c.history[Number(index)]
    if (!g) return
    if (task === 'play') return onPlay(g.seed,g.match)
    if (task === 'daily') return onPlay(today.seed,today.match)
    if (task === 'pass' || task === 'replay') {
      return onPlay(g.seed,g.match,{seed:g.seed,match:g.match,name:c.name,picks:[...g.picks],...(validFixture(g)?{fixture:g.fixture,limit:g.limit===10?10:5}:{})})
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
