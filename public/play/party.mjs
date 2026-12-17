import { scoringPeriods } from './scoring.mjs'

const square = n => Number.isInteger(n) && n >= 0 && n < 100

function normalizeName(value) {
  if (typeof value !== 'string') return null
  const name = value.normalize('NFC').trim().replace(/ +/g, ' ')
  if ([...name].length > 16 || !/^[\p{L}\p{N}\p{Extended_Pictographic}][\p{L}\p{M}\p{N}\p{Extended_Pictographic} _-]*$/u.test(name)) return null
  return name
}

export function createParty(names) {
  if (!Array.isArray(names) || names.length < 2 || names.length > 4) return null
  const players = []
  const seen = new Set()
  for (const value of names) {
    const name = normalizeName(value)
    if (!name) return null
    const key = name.normalize('NFKC').toUpperCase()
    if (seen.has(key)) return null
    seen.add(key)
    players.push({ name, picks: [] })
  }
  return { players, turn: 0 }
}

export function restoreParty(obj) {
  if (!Array.isArray(obj?.players) || obj.players.length > 4) return null
  const { players, turn } = obj
  if (!Number.isInteger(turn) || turn < 0 || turn > players.length) return null
  const party = createParty(players.map(p => p?.name))
  if (!party) return null
  const occupied = new Set()
  for (let seat = 0; seat < players.length; seat++) {
    const picks = players[seat].picks
    if (!Array.isArray(picks) || picks.length > 3) return null
    if (seat < turn && !picks.length || seat > turn && picks.length) return null
    for (const n of picks) {
      if (!square(n) || occupied.has(n)) return null
      occupied.add(n)
      party.players[seat].picks.push(n)
    }
  }
  party.turn = turn
  return party
}

function replacePicks({ players, turn }, picks) {
  const next = players.slice()
  next[turn] = { ...next[turn], picks }
  return { players: next, turn }
}

export function partyToggle(party, i) {
  const active = party.players[party.turn]
  if (!active || !square(i)) return party
  if (active.picks.includes(i)) return replacePicks(party, active.picks.filter(n => n !== i))
  if (active.picks.length >= 3 || party.players.some(p => p.picks.includes(i))) return party
  return replacePicks(party, [...active.picks, i])
}

export function partyClear(party) {
  return party.players[party.turn]?.picks.length ? replacePicks(party, []) : party
}

export function partyQuick(party, seed) {
  const active = party.players[party.turn]
  if (!active || active.picks.length >= 3 || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return party
  const used = new Set(party.players.flatMap(p => p.picks))
  const available = Array.from({ length: 100 }, (_, i) => i).filter(i => !used.has(i))
  const picks = [...active.picks]
  let x = seed ^ Math.imul(1 + party.turn, 0x9e3779b9)
  while (picks.length < 3) {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0
    const index = Math.floor(x / 0x100000000 * available.length)
    picks.push(available.splice(index, 1)[0])
  }
  return replacePicks(party, picks)
}

export function partyNext(party) {
  if (!party.players[party.turn]?.picks.length) return party
  return { ...party, turn: party.turn + 1 }
}

export function standings(party, quarters) {
  const periods = scoringPeriods(quarters)
  return party.players.map(({ name, picks }, seat) => ({
    name, seat, picks: [...picks],
    hits: periods.filter(q => picks.includes(q.index)).length
  })).sort((a, b) => b.hits - a.hits || a.seat - b.seat)
}
