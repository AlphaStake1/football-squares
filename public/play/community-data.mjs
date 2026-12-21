import {
  boosts, colors, isRoomId, isKey, roomLifetime, roomPath, validLabel,
} from './room-options.mjs'
import { bonusPoolContribution, estimate, groupBonus, terms, tiers } from './pool.mjs'
import { hostTone } from './community-coach.mjs'
import { getFixture } from './season-fixtures.mjs'

const base = 'football-squares.community.v1.'
const roomKey = base + 'seat.'
const settingsKey = base + 'preferences'
const session = new Map()
const integer = (n, max) => Number.isInteger(n) && n >= 0 && n <= max
const inList = (list, value) => list.includes(value) ? value : list[0]

// Presets are drafts only. Accept a matchup, never a score, seed, set of
// picks, invite, nickname or other data from an earlier challenge.
export function roomPreset(preset) {
  if (!['friend','daily'].includes(preset?.kind) || !integer(preset.match,3)) return null
  const fixture = typeof preset.fixture==='string' && getFixture(preset.fixture)
  if (preset.fixture && !fixture) return null
  const friend = preset.kind==='friend'
  return {
    kind:preset.kind, title:friend ? 'Friend Challenge' : 'Private Daily', seats:friend ? 2 : 20,
    week:fixture?.week || 0, match:fixture ? fixture.match : preset.match, fixture:fixture?.id || '',
  }
}

export function parseInvite(hash) {
  if (typeof hash !== 'string' || hash.length !== 182 || !hash.startsWith('#room=')) return null
  const [id, key, invite] = hash.slice(6).split('.')
  return isRoomId(id) && isKey(key) && isKey(invite) ? { id, key, invite } : null
}
export function fromLink(value, origin) {
  if (typeof value !== 'string') return null
  if (value.startsWith('#room=')) return parseInvite(value)
  try {
    const url = new URL(value)
    if (url.origin !== origin || url.username || url.password || url.search) return null
    return parseInvite(url.hash)
  } catch { return null }
}
export function guestLink(origin, { id, key }, invite) {
  if (!isRoomId(id) || !isKey(key) || !isKey(invite)) return ''
  return origin + '/play/#room=' + id + '.' + key + '.' + invite
}

function get(key) {
  if (session.has(key)) return session.get(key)
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}
function put(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    session.delete(key)
    return true
  } catch {
    session.set(key, value)
    return false
  }
}
export function forget(id) {
  if (!isRoomId(id)) return
  session.delete(roomKey + id)
  try { localStorage.removeItem(roomKey + id) } catch { session.set(roomKey + id, null) }
}
export function access(id) {
  if (!isRoomId(id)) return null
  const record = get(roomKey + id)
  if (!record) return null
  const expires = Number(id.slice(0,13)) + roomLifetime
  if (expires <= Date.now() || !isKey(record.key) || !isKey(record.secret) ||
      !validLabel(record.title, 28) || typeof record.isHost !== 'boolean') {
    forget(id)
    return null
  }
  const { key, secret, title, isHost } = record
  const digest = isKey(record.digest) ? record.digest : ''
  const axisDigest = isKey(record.axisDigest) ? record.axisDigest : ''
  return { id, key, secret, expires, title, isHost, digest, axisDigest }
}
export function remember({ id, key, secret }, room) {
  if (!isRoomId(id) || !isKey(key) || !isKey(secret) || !validLabel(room.title, 28)) return false
  // Explicit fields only. Never persist an invitation, roster, nickname, chat
  // history or a full API response. Room access is tied to this browser.
  return put(roomKey + id, { key, secret, title: room.title, isHost: room.me === 0, digest: room.digest,
    ...(isKey(room.axisDigest) ? {axisDigest:room.axisDigest} : {}) })
}
export function roomSummary() {
  const keys = new Set(session.keys())
  try {
    for (let i = 0; i < localStorage.length; i++) keys.add(localStorage.key(i))
  } catch { /* Session-only seats remain available. */ }
  return [...keys].filter(k => k?.startsWith(roomKey))
    .map(k => access(k.slice(roomKey.length))).filter(Boolean)
    .map(({ id, title, expires, isHost }) => ({ id, title, expires, isHost }))
    .sort((a, b) => b.expires - a.expires)
}

export const groups = ['Friends', 'Watch party', 'Club', 'League']
export const goals = ['Play together', 'Introduce beginners', 'Grow my group']
export const stages = ['First time', 'Occasional host', 'Experienced organizer']
export const alerts = { people: 'Players joining or leaving', ready: 'Everyone ready', score: 'Quarter results', message: 'Host notices' }
export function preferences() {
  const data = get(settingsKey) || {}
  const result = {
    color: inList(colors, data.color), boost: inList(boosts, data.boost), tone:hostTone(data.tone),
    cap: integer(data.cap,10) && data.cap ? data.cap : 5,
    tier: tiers.includes(data.tier) ? data.tier : 10, group: inList(groups, data.group),
    goal: inList(goals, data.goal), stage: inList(stages, data.stage), trained: data.trained === true,
  }
  for (const key of Object.keys(alerts)) result[key] = data[key] !== false
  return result
}
export function savePreferences(prefs) {
  const clean = {}
  for (const key of Object.keys(preferences())) clean[key] = prefs[key]
  clean.tone = hostTone(prefs.tone)
  return put(settingsKey, clean)
}

export function personalCap(room) {
  return Math.min(room.cap || 5, room.players[room.me].vip ? 10 : 5)
}
// Joining holds one place on the board even before the first pick. Crowds
// fill at kickoff and never occupy the places available to real players.
export function openSeats(room) {
  if (room.locked) return 0
  if (integer(room.openSeats,20)) return room.openSeats
  const held = room.players?.reduce((n,p) => n + Math.max(1,p.picks.length),0) ??
    Math.max(room.count,room.real || 0)
  return Math.max(0,Math.min((room.seats || 20)-room.count,100-held))
}
export function seatCap(room) {
  const cap = personalCap(room)
  if (room.locked) return cap
  if (integer(room.pickLimit,10)) return Math.min(cap,room.pickLimit)
  const available = room.players.reduce((n,p,i) => i===room.me ? n : n-Math.max(1,p.picks.length),100)
  return Math.min(cap,Math.max(0,available))
}
export const allowance = room => room.allowance || Math.max(5000, room.rules.tier * (room.cap || 5))
export const maxFill = ({ cap, count, vipCount, vipOnly, tier }) => {
  const vip = tier >= 50 && vipOnly ? count : Math.min(count, vipCount)
  return Math.min(100, Math.min(5, cap) * (count - vip) + cap * vip)
}
export function preview({ tier, vipOnly, boost, real, count, allCheered }) {
  const rules = terms(tier, true, vipOnly)
  const fill = boost === boosts[2] ? real : boost === boosts[1] ? 100 : Math.max(rules.min, real)
  return { rules, fill, real, crowd: fill - real, bonus: groupBonus(count, allCheered ? count : 0), ...estimate(rules, fill) }
}
export function balance(room) {
  const start = allowance(room) * 100
  const entry = room.players[room.me].picks.length * room.rules.tier * 100
  const winnings = room.statement.totals[room.me]
  const host = room.me === 0 ? room.statement.host : 0
  return { start, entry, winnings, host, remaining: start - entry + winnings + host, wallet: room.bonus }
}

// Only anonymous aggregate metrics are retained for the host dashboard.
// Keep a one-day set of finalized rooms to avoid counting a refreshed result.
const statsKey = base + 'totals'
const counters = ['finished','players','squares','crowd','host','group','bonusPool']
function readStats() {
  const data = get(statsKey)
  const stats = {}
  for (const k of counters) stats[k] = integer(data?.[k], Number.MAX_SAFE_INTEGER) ? data[k] : 0
  const seen = Array.isArray(data?.seen) ? data.seen.filter(id =>
    isRoomId(id) && Number(id.slice(0,13)) + roomLifetime > Date.now()) : []
  return { stats, seen }
}
export function hostStats() {
  return readStats().stats
}
export function countFinish(room) {
  if (!isRoomId(room.id) || room.turn !== 4 || room.me !== 0) return false
  const { stats, seen } = readStats()
  if (seen.includes(room.id)) return false
  stats.finished++
  stats.players += room.count
  stats.squares += room.real
  stats.crowd += room.crowd
  stats.host += room.statement.host
  stats.group += room.bonus
  stats.bonusPool += bonusPoolContribution(room.rules,room.statement)
  seen.push(room.id)
  put(statsKey, { ...stats, seen })
  return true
}

export async function requestRoom(payload, signal) {
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), 15000)
  const stop = () => timeout.abort()
  signal.addEventListener('abort', stop, { once:true })
  try {
    // With no-referrer, Firefox and WebKit send a null Origin on this POST.
    // Send this site's origin only, with no path, invitation, query or cookies.
    const response = await fetch(roomPath, {
      method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(payload),
      credentials:'omit', mode:'same-origin', redirect:'error', referrerPolicy:'strict-origin',
      cache:'no-store', signal:timeout.signal,
    })
    if (response.status === 429) {
      const error = new Error('Lots of activity on this connection. Wait one minute, then refresh the room.')
      error.status = 429
      throw error
    }
    const result = await response.json()
    if (!response.ok) {
      const error = new Error(typeof result?.error === 'string' ? result.error : 'Room unavailable.')
      error.status = response.status
      throw error
    }
    return result
  } catch (error) {
    if (error.status) throw error
    throw new Error('The room could not be reached. Check your connection and try again.')
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
  }
}
