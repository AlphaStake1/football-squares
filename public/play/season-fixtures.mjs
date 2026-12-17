import { teams, weeks } from './season-slate.mjs'
import { createGame, toggle, lock, advance } from './engine.mjs'

export const nflTeams = Object.freeze(teams)
const cities = new Map(teams.map(team => [team.abbr, team]))
export const teamFor = abbr => cities.get(abbr) || null
const windows = {
  16: 'Dec 26–27', 17: 'Jan 2–3', 18: 'Jan 9–10',
  19: 'Jan 16–18', 20: 'Jan 23–24', 21: 'Jan 31', 22: 'Feb 14',
}
export const rounds = [
  { week: 19, round: 'WC', name: 'Wild card', factor: 1.5 },
  { week: 20, round: 'DIV', name: 'Divisional', factor: 2 },
  { week: 21, round: 'CONF', name: 'Conference', factor: 3.5 },
  { week: 22, round: 'SB', name: 'Final', factor: 5 },
]
const byId = new Map()
const byBoard = new Map()

// The fixed season-pass field and playoff bracket still use the legacy seeds.
// New weekly boards use a public identifier unrelated to their random draw.
export function hash(value) {
  let n = 2166136261
  for (const c of value) n = Math.imul(n ^ c.charCodeAt(0), 16777619)
  n ^= n >>> 16
  n = Math.imul(n, 0x7feb352d)
  n ^= n >>> 15
  return n >>> 0
}

export const practiceId = f => hash('practice-board/v3/' + f.id)
export const publicFill = (f, min) => min ? min + hash('crowd/v3/' + f.id) % (101 - min) : 0
export function matchesFixture(game, f) {
  const fixture = getFixture(f?.id)
  if (!fixture || game?.match !== fixture.match) return false
  if (game.version === 3) return game.seed === practiceId(fixture)
  return game.version === undefined && game.seed === fixture.seed
}

// Find both historical and current keys when a bare game is supplied without
// its fixture metadata. This is for duplicate protection, never draw creation.
export function fixtureForBoard(game) {
  const key = game.seed + ':' + game.match
  if (!byBoard.has(key) && !knockout) playoffs()
  return byBoard.get(key) || null
}

function makeGame(week, away, home, kickoff = '', venue = '', seeding = {}) {
  const id = ['f26', week, away.abbr, home.abbr].join('-')
  const game = Object.freeze({
    id, week, away, home, venue, kickoff, window: kickoff ? '' : windows[week],
    seed: hash(id), match: hash('pace-' + id) % 4,
    round: rounds[week - 19]?.round || '', ...seeding,
  })
  byId.set(id, game)
  byBoard.set(game.seed + ':' + game.match, game)
  byBoard.set(practiceId(game) + ':' + game.match, game)
  return game
}

const regular = weeks.map((games, i) => Object.freeze(games.map(
  ([away, home, time, venue]) => makeGame(i + 1, teamFor(away), teamFor(home), time, venue),
).sort((a, b) => (a.kickoff || '~').localeCompare(b.kickoff || '~'))))

const simulated = new Map()
export function simulate(fixture) {
  if (!simulated.has(fixture.id)) {
    let game = lock(toggle(createGame(fixture.seed, fixture.match), 0))
    for (let i = 0; i < 4; i++) game = advance(game)
    simulated.set(fixture.id, game)
  }
  return simulated.get(fixture.id)
}

function result(fixture) {
  const { home, away } = simulate(fixture).quarters.at(-1)
  return { winner: home > away ? fixture.home : fixture.away, margin: home - away }
}

function regularRecords() {
  const table = new Map(teams.map(team => [team, { team, wins: 0, diff: 0 }]))
  for (const fixture of regular.flat()) {
    const { winner, margin } = result(fixture)
    table.get(winner).wins++
    table.get(fixture.home).diff += margin
    table.get(fixture.away).diff -= margin
  }
  return [...table.values()].sort((a, b) => b.wins - a.wins || b.diff - a.diff ||
    a.team.abbr.localeCompare(b.team.abbr, 'en'))
}

// Simulated standings, not real results or a prediction. Four division winners,
// three wild cards. Simple point differential and city code break ties here.
let knockout
export function playoffs() {
  if (knockout) return knockout
  const games = [[], [], [], []]
  const field = regularRecords()
  const seeds = {}
  const champions = ['A', 'N'].map(side => {
    const divisions = new Set()
    const leaders = [], followers = []
    for (const row of field) {
      const key = row.team.division
      if (key[0] !== side) continue
      if (divisions.has(key)) followers.push(row)
      else leaders.push(row)
      divisions.add(key)
    }
    const ranked = seeds[side] = leaders.concat(followers.slice(0, 3))
    const play = (week, homeSeed, awaySeed) => {
      const home = ranked[homeSeed - 1].team
      const away = ranked[awaySeed - 1].team
      const fixture = makeGame(week, away, home, '', '', { side, homeSeed, awaySeed })
      games[week - 19].push(fixture)
      return result(fixture).winner === home ? homeSeed : awaySeed
    }
    const wild = [play(19, 2, 7), play(19, 3, 6), play(19, 4, 5)].sort((a, b) => a - b)
    const divisional = [play(20, 1, wild[2]), play(20, wild[0], wild[1])].sort((a, b) => a - b)
    const seed = play(21, ...divisional)
    return { seed, team: ranked[seed - 1].team }
  })
  const [a, n] = champions
  games[3].push(makeGame(22, a.team, n.team, '', 'Los Angeles', { awaySeed: a.seed, homeSeed: n.seed }))
  knockout = { games: games.map(list => Object.freeze(list)), seeds }
  return knockout
}

export function fixturesForWeek(week) {
  if (!Number.isInteger(week) || week < 1 || week > 22) return []
  return week <= 18 ? regular[week - 1] : playoffs().games[week - 19]
}

export function getFixture(id) {
  if (typeof id !== 'string') return null
  if (/^f26-(19|2[012])-/.test(id)) playoffs()
  return byId.get(id) || null
}

export const includesTeam = (fixture, team) => Boolean(team &&
  (fixture.home.abbr === team.abbr || fixture.away.abbr === team.abbr))

// Published kickoff times are Eastern. Unassigned late slots don't fabricate
// a timestamp; keep the last regular week available through the final Sunday.
export function currentWeek(now = Date.now()) {
  const date = +new Date(now)
  const index = regular.findIndex(games => games.some(f => Date.parse(f.kickoff) >= date))
  if (index >= 0) return index + 1
  if (date < Date.parse('2027-01-11T00:00-05:00')) return 18
  if (date < Date.parse('2027-01-19T00:00-05:00')) return 19
  if (date < Date.parse('2027-01-25T00:00-05:00')) return 20
  return date < Date.parse('2027-02-01T00:00-05:00') ? 21 : 22
}

export function suggestedEntry(now = Date.now()) {
  const week = currentWeek(now)
  if (week > 15) return week
  const list = fixturesForWeek(week)
  const thursday = list.find(f => new Date(f.kickoff.slice(0, 10)).getUTCDay() === 4)
  return week + Number(+new Date(now) >= Date.parse((thursday || list[0]).kickoff) - 3600000)
}

// Only the nearest code(s) leave this function. No coordinates reach storage.
export function closestTeams(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return []
  const radians = Math.PI / 180
  const distances = teams.map(({ lat, lon }) =>
    Math.sin((lat - latitude) * radians / 2) ** 2 +
    Math.cos(lat * radians) * Math.cos(latitude * radians) *
    Math.sin((lon - longitude) * radians / 2) ** 2)
  const min = Math.min(...distances)
  return teams.filter((_, i) => distances[i] === min)
}
