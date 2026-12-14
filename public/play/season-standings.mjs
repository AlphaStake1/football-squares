import { fixturesForWeek, hash, simulate } from './season-fixtures.mjs'
import { periodResults } from './scoring.mjs'

export const conferences = [
  { name: 'Eastern', tier: 'Bronze', size: 50 },
  { name: 'Southern', tier: 'Silver', size: 100 },
  { name: 'Northern', tier: 'Gold', size: 250 },
  { name: 'Western', tier: 'Platinum', size: 500 },
  { name: 'Northwest', tier: 'Diamond', size: 1000 },
]
export const formats = {
  full: { first: 1, last: 10, limit: 1, name: 'Full season' },
  half: { first: 10, last: 15, limit: 5, name: 'Half season' },
}

// Keep the historical top-21 split in collectible trophy points. Neither
// enrollment nor finishing in the standings changes practice board credits.
export function prizeTable(size) {
  const pool = size * 100
  const prizes = [28, 18, 14].map(share => Math.floor(pool * share / 100))
  const upper = Math.floor(size * 1.5)
  const lower = Math.floor(size * 1.05)
  const rest = pool * 0.9 - prizes.reduce((a, b) => a + b, 0) - (upper + lower) * 7
  return [...prizes, ...Array(4).fill(Math.floor(rest / 4)), ...Array(7).fill(upper), ...Array(7).fill(lower)]
}

function percentile(sorted, fraction) {
  const x = (sorted.length - 1) * fraction
  const low = Math.floor(x)
  return sorted[low] + (sorted[Math.ceil(x)] - sorted[low]) * (x - low)
}

export function catchUp(missed, rates) {
  if (!rates.length || !missed) return 0
  const sorted = [...rates].sort((a, b) => a - b)
  return Math.max(0, Math.floor(missed * Math.min(percentile(sorted, 0.4), percentile(sorted, 0.85))))
}

// A separate permutation per automatic, single-square competition. With no
// player input, every square has exactly one owner including the simulated field.
export function seatsFor(fixture, pass) {
  const seats = Array.from({ length: 100 }, (_, i) => i)
  const key = [fixture.id, pass.type, pass.conference].join('/')
  for (let i = 99; i > 0; i--) {
    const j = hash(key + '/' + i) % (i + 1)
    const temp = seats[j]
    seats[j] = seats[i]
    seats[i] = temp
  }
  return seats
}

const adjectives = ['Copper', 'Harbor', 'Sunset', 'Mesa', 'Cloud', 'Steel', 'Gulf', 'Oak', 'Ridge', 'Silver']
const mascots = ['Runners', 'Whistles', 'Otters', 'Hawks', 'Rockets', 'Cats', 'Bisons', 'Pilots', 'Sparks', 'Foxes']
const simName = i => adjectives[Math.floor(i / 10)] + ' ' + mascots[i % 10]

function gameStats(fixture, pass) {
  const game = simulate(fixture)
  const hits = periodResults(game, fixture.round).flatMap(period => period.hits)
  const earned = Array(100).fill(0)
  const matches = Array(100).fill(0)
  const seats = seatsFor(fixture, pass)
  for (const hit of hits) {
    earned[hit.index] += hit.green
    matches[hit.index]++
  }
  return { game, earned, matches, seats }
}

// Rerun only the public seed data, never accept a score or a rank from storage.
const byRank = (a, b) => b.green - a.green || b.hits - a.hits || a.tie - b.tie

export function standings(pass, selectedWeek = pass.through) {
  const { first } = formats[pass.type]
  const prizes = prizeTable(conferences[pass.conference].size)
  const field = Array.from({ length: 100 }, (_, i) => ({
    seat: i, mine: i < pass.count, label: simName(i), green: 0, hits: 0, last: 0, history: [],
    tie: hash('finish-' + pass.type + '-' + pass.conference + '-' + i),
  }))
  const receipts = []
  let missed = 0, games = 0, baseline = 0
  for (let week = first; week <= pass.through; week++) {
    for (const fixture of fixturesForWeek(week)) {
      const { seats, earned, matches, game } = gameStats(fixture, pass)
      if (week < pass.joined) missed++
      else games++
      for (const row of field) {
        const square = seats[row.seat]
        row.green += earned[square]
        row.hits += matches[square]
        if (week === selectedWeek && week >= pass.joined) row.last += earned[square]
      }
      if (week === selectedWeek && week >= pass.joined) {
        const { home, away } = game.quarters.at(-1)
        receipts.push({
          fixture, home, away,
          entries: seats.slice(0, pass.count).map(square => ({ square, green: earned[square] })),
        })
      }
    }
    if (week === pass.joined - 1) {
      baseline = catchUp(missed, field.filter(row => !row.mine).map(row => row.green / missed))
      for (const row of field) if (row.mine) {
        row.green = baseline
        row.hits = 0
      }
    }
    field.sort(byRank)
    field.forEach((row, index) => {
      if (row.mine && week < pass.joined - 1) return
      const previous = row.history.at(-1)
      row.history.push({
        week, rank:index + 1, total:row.green, earned:row.green - (previous?.total || 0),
        matches:row.hits - (previous?.hits || 0), hits:row.hits,
        baseline:row.mine && week < pass.joined,
      })
    })
  }
  field.forEach((row, i) => {
    row.rank = i + 1
    row.change = (row.history.at(-2)?.rank ?? row.rank) - row.rank
    row.prize = prizes[i] || 0
  })
  const mine = field.filter(row => row.mine)
  return { field, mine, games, baseline, missed, receipts, prizes }
}
