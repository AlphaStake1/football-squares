import { currentWeek, getFixture, teamFor, hash } from './season-fixtures.mjs'
import { conferences, formats } from './season-standings.mjs'
import { periodResults } from './scoring.mjs'

export const storageKey = 'football-squares.season.2026.v1'
export const tiers = new Map([[0,100],[5,150],[10,200],[20,400],[50,600],[100,1000],[250,1500],[500,2000],[1000,2000]])
export const activities = {
  marker: { name: 'Create a marker', value: 50, view: 'studio' },
  group: { name: 'Join a group', value: 20, view: 'lounge' },
  host: { name: 'Host a board', value: 50, view: 'host' },
  share: { name: 'Share an invite', value: 2, view: 'lounge' },
  arcade: { name: 'Finish an arcade run', value: 5, view: 'arcade' },
}
const day = () => Math.floor(Date.now() / 86400000)
const delta = () => ({ blue: 0, orange: 0, green: 0 })
const int = (n, max, min = 0) => Number.isInteger(n) && n >= min && n <= max
const weekOK = n => int(n, 22, 1)
const pointsOK = (n, max) => Number.isFinite(n) && n >= 0 && n <= max && Math.round(n * 100) / 100 === n
const practice = /^p-(\d{1,10})-[0-3]$/
const list = x => Array.isArray(x) ? x : []
const has = (o, key) => Object.prototype.hasOwnProperty.call(o, key)
const member = s => Boolean(s.passes.full || s.passes.half)

function normalize(x) {
  const state = {
    week: weekOK(x?.week) ? x.week : 0, favorite: teamFor(x?.favorite)?.abbr || '',
    tier: tiers.has(x?.tier) ? x.tier : 0, slots: {}, passes: {}, games: [], activities: [],
  }
  for (const [type, { first, last, limit }] of Object.entries(formats)) {
    const p = x?.passes?.[type]
    if (int(p?.joined, last, first) && int(p.conference, conferences.length - 1) &&
        int(p.count, limit, 1) && int(p.through, 22, p.joined - 1)) {
      const { joined, count, conference, through } = p
      state.passes[type] = { type, joined, count, conference, through }
    }
  }
  if (!member(state) && state.tier >= 100) state.tier = 0
  for (let i = 1; i <= 22; i++) {
    const ids = list(x?.slots?.[i]).slice(0, 3).filter(id => getFixture(id)?.week === i)
    if (Array.isArray(x?.slots?.[i])) state.slots[i] = [...new Set(ids)]
  }
  const seen = new Set()
  for (const g of list(x?.games)) {
    if (typeof g?.id !== 'string' || seen.has(g.id)) continue
    const { id, week, blue, green, orange, tier, picks, home, away, group } = g
    if ((!practice.test(id) && getFixture(id)?.week !== week) || !weekOK(week) ||
        !int(blue, 20000) || !pointsOK(green, 6000) || !int(orange, 200) ||
        !tiers.has(tier) || !int(picks, 10, 1) || !int(home, 999) || !int(away, 999)) continue
    const weekBonus = [500,750].includes(g.weekBonus) ? g.weekBonus : 0
    const seasonBonus = [5000,7500].includes(g.seasonBonus) ? g.seasonBonus : 0
    if (weekBonus + seasonBonus > blue) continue
    state.games.push({ id, week, blue, green, orange, tier, picks, home, away,
      weekBonus, seasonBonus, vip:g.vip === true, group:group === true })
    seen.add(id)
  }
  for (const a of list(x?.activities)) {
    if (!int(a?.day, 1e6) || typeof a.kind !== 'string' || !has(activities, a.kind) || !int(a.key, 0xffffffff)) continue
    const { kind, key, day } = a
    const token = kind + '-' + key
    const date = kind + '@' + day
    if (seen.has(token) || seen.has(date)) continue
    seen.add(token)
    seen.add(date)
    state.activities.push({ kind, key, day })
  }
  return state
}

let memory
let sessionOnly = false
export function readSeason() {
  if (!sessionOnly) {
    try { memory = JSON.parse(localStorage.getItem(storageKey)) }
    catch { /* Storage denied or corrupt. Recover from this tab's last valid state. */ }
  }
  return normalize(memory)
}
export function saveSeason(state) {
  memory = normalize(state)
  try {
    localStorage.setItem(storageKey, JSON.stringify(memory))
    sessionOnly = false
  } catch {
    sessionOnly = true
  }
  return !sessionOnly
}
export const temporarySeason = () => sessionOnly
export const getFavorite = () => teamFor(readSeason().favorite)

export function enroll(type, joined, conference, count = 1) {
  const s = readSeason()
  if (!has(formats, type) || s.passes[type]) return false
  const { first, last, limit } = formats[type]
  if (!int(joined, last, first) || !int(conference, conferences.length - 1) || !int(count, limit, 1)) return false
  s.passes[type] = { type, joined, through: joined - 1, conference, count }
  saveSeason(s)
  return true
}
export function advancePass(type, through) {
  const s = readSeason()
  const pass = has(formats, type) && s.passes[type]
  if (!pass || !int(through, 22, pass.through + 1)) return false
  pass.through = through
  saveSeason(s)
  return true
}

export function rewardsFor(s) {
  const vip = member(s)
  const total = { ...delta(), vip }
  if (vip) total.orange = 100
  for (const a of s.activities) total.orange += activities[a.kind].value
  for (const g of s.games) {
    total.green += g.green
    total.blue += g.blue
    total.orange += g.orange
  }
  return total
}
export const getRewards = () => rewardsFor(readSeason())

export const earnedToday = (s, kind) => s.activities.some(a => a.day === day() && a.kind === kind)
export function recordActivity(kind, key) {
  const s = readSeason()
  if (!has(activities, kind) || earnedToday(s, kind) ||
      !(typeof key === 'string' && key.trim().length || Number.isSafeInteger(key))) return delta()
  // No invitation, user name or marker content is persisted.
  const token = hash(String(key))
  if (s.activities.some(a => a.kind === kind && a.key === token)) return delta()
  s.activities.push({ day: day(), kind, key: token })
  saveSeason(s)
  return { ...delta(), orange: activities[kind].value }
}

export function progress(games) {
  const weeks = new Set(games.map(g => g.week).filter(week => week <= 18))
  let run = 0, streaks = 0, longest = 0
  for (let i = 1; i <= 18; i++) {
    run = weeks.has(i) ? run + 1 : 0
    if (run && run % 4 === 0) streaks++
    longest = Math.max(longest, run)
  }
  return { streaks, longest, weeks: weeks.size }
}

export function blueBreakdown({ tier, picks, vip, weekly = 0, starters = 0, perfect = false }) {
  const base = !tier && starters >= 3 ? 0 : tiers.get(tier)
  const multiplier = vip ? 1.5 : 1
  const play = Math.floor(base * (1 + (picks - 1) / 4) * multiplier)
  const week = weekly === 2 ? 500 * multiplier : 0
  const season = perfect ? 5000 * multiplier : 0
  return { play, week, season, total: play + week + season }
}

export function recordSeason(game, fixture, { groupSize, tier = 0 } = {}) {
  if (game?.phase !== 'final' || game?.quarters?.length !== 4 || !int(game.seed, 0xffffffff) ||
      !int(game.match, 3) || !Array.isArray(game.picks) || !int(game.picks.length, 10, 1) ||
      !game.picks.every(n => int(n, 99)) || new Set(game.picks).size !== game.picks.length) return delta()
  const f = getFixture(fixture?.id)
  if (fixture && (!f || f.seed !== game.seed || f.match !== game.match)) return delta()
  const id = f?.id || 'p-' + game.seed + '-' + game.match
  const s = readSeason()
  if (s.games.some(g => {
    if (g.id === id) return true
    if (f) return g.id === 'p-' + f.seed + '-' + f.match
    const scheduled = getFixture(g.id)
    return scheduled?.seed === game.seed && scheduled.match === game.match
  })) return delta()
  const vip = member(s)
  const week = f?.week || currentWeek()
  const weekly = s.games.filter(g => g.week === week)
  const requested = fixture?.tier ?? tier
  const cost = tiers.has(requested) && (requested < 100 || vip) ? requested : 0
  const picks = game.picks.length
  const group = int(groupSize, 100, 2)
  const before = progress(s.games)
  const after = progress([...s.games, { week }])
  const blue = blueBreakdown({
    tier:cost, picks, vip, weekly:weekly.length, starters:weekly.filter(g => !g.tier).length,
    perfect:after.weeks === 18 && before.weeks < 18,
  })
  const change = {
    blue: blue.total,
    orange: group ? Math.min(3, groupSize - 1) * 5 : 0,
    green: 0,
  }
  for (const period of periodResults(game, f?.round || '')) {
    for (const hit of period.hits) if (game.picks.includes(hit.index)) change.green += hit.green
  }
  if (weekly.length === 2) change.orange += 25
  if (weekly.length === 3) change.orange += 40
  change.orange += (after.streaks - before.streaks) * 40
  const { home, away } = game.quarters.at(-1)
  s.games.push({ id, week, picks, tier: cost, home, away, group, vip,
    weekBonus:blue.week, seasonBonus:blue.season, ...change })
  saveSeason(s)
  return change
}
