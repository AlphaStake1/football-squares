import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  nflTeams, getFixture, getRewards, recordActivity, recordSeason, getFavorite,
} from '../public/play/season.mjs'
import {
  closestTeams, currentWeek, fixturesForWeek, playoffs, simulate, suggestedEntry,
  fixtureForBoard, hash, matchesFixture, practiceId, publicFill,
} from '../public/play/season-fixtures.mjs'
import {
  storageKey, readSeason, saveSeason, enroll, advancePass, progress,
} from '../public/play/season-rewards.mjs'
import {
  standings, seatsFor, conferences, prizeTable, catchUp,
} from '../public/play/season-standings.mjs'
import { kickoffStatus, recommendedTiers, tierPreview } from '../public/play/season-discovery.mjs'
import { createSession, switchTier } from '../public/play/sessions.mjs'
import { tiers } from '../public/play/pool.mjs'
import { weeklyPicks } from '../public/play/season-views.mjs'
import { periodResults } from '../public/play/scoring.mjs'
import { advance, advanceWithDraw, createGame, lock, lockWithDraw, toggle } from '../public/play/engine.mjs'

const regular = Array.from({length:18}, (_, i) => fixturesForWeek(i + 1))
const zero = { blue: 0, orange: 0, green: 0 }
const finish = (fixture, picks = [0]) => {
  let game = createGame(fixture.seed, fixture.match, picks.length > 5 ? 10 : 3)
  for (const pick of picks) game = toggle(game, pick)
  game = lock(game)
  for (let n = 0; n < 4; n++) game = advance(game)
  return game
}
const db = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: key => db.get(key) || null, setItem: (key, value) => db.set(key, value) },
})
beforeEach(() => db.clear())

test('public fixture IDs, crowd estimates and legacy draws are separate across the entire slate', () => {
  const fixtures = [...regular, ...playoffs().games].flat()
  const keys = new Set()
  for (const f of fixtures) {
    const modern = createSession(f.seed, f.match, f, 10)
    const legacy = createSession(f.seed, f.match, f, 10, null, null, false, 1)
    assert.equal(modern.game.seed, hash('practice-board/v3/'+f.id))
    assert.equal(legacy.game.seed, f.seed)
    assert.equal(legacy.config.fill, 95 + f.seed % 6)
    assert.equal(modern.config.fill, 95 + hash('crowd/v3/'+f.id) % 6)
    assert.equal(publicFill(f, 0), 0)
    for (const s of [modern, legacy]) {
      keys.add(s.game.seed + ':' + s.game.match)
      assert.equal(fixtureForBoard(s.game), f)
      assert.equal(matchesFixture(s.game, f), true)
      assert.equal(matchesFixture({...s.game, match:(f.match+1)%4}, f), false)
    }
    assert.equal(matchesFixture({...legacy.game, version:3}, f), false)
    assert.equal(matchesFixture({...modern.game, version:4}, f), false)
    assert.equal(matchesFixture({...modern.game, version:undefined}, f), false)
    const premium = switchTier(modern, 250, true)
    assert.equal(premium.config.fill, publicFill(f,97))
    assert.equal(premium.config.fill, tierPreview(f,250,true).fill)
    assert.equal(switchTier(legacy,250,true).config.fill, 97 + f.seed % 4)
  }
  assert.equal(keys.size, 2 * fixtures.length)
})

test('manual rewards cannot be earned twice by changing board version or omitting the fixture', () => {
  for (const [i,f] of regular[0].slice(0,4).entries()) {
    const weekly = createSession(practiceId(f), f.match, f)
    let fresh = lockWithDraw(toggle(weekly.game,3),'a'.repeat(32))
    for (let n=1;n<=4;n++) fresh = advanceWithDraw(fresh, String(n).repeat(32))
    const legacy = finish(f)
    assert.deepEqual(recordSeason({...fresh,seed:f.seed},f),zero)
    assert.deepEqual(recordSeason({...legacy,seed:practiceId(f)},f),zero)
    const [first, other] = i%2 ? [legacy,fresh] : [fresh,legacy]
    recordSeason(first, i<2 ? f : null)
    assert.equal(readSeason().games.length, i+1)
    for (const game of [first, other]) for (const fixture of [null,f])
      assert.deepEqual(recordSeason(game,fixture),zero)
    assert.equal(readSeason().games.length, i+1)
  }
})

test('all 272 regular fixtures are unique, 17 games per city and one bye', () => {
  const all = regular.flat()
  assert.equal(all.length, 272)
  assert.equal(nflTeams.length, 32)
  assert.equal(new Set(all.map(f => f.id)).size, 272)
  assert.equal(all.filter(f => !f.kickoff).length, 24)
  assert.equal(all.filter(f => f.venue).length, 9)
  for (const t of nflTeams) {
    const weeks = all.filter(f => f.home === t || f.away === t).map(f => f.week)
    assert.equal(weeks.length, 17)
    assert.equal(new Set(weeks).size, 17)
  }
  for (const f of all) {
    assert.equal(getFixture(f.id), f)
    assert.equal(f.round, '')
    assert.match(f.id, /^[a-zA-Z0-9_-]{1,48}$/)
    if (f.kickoff) assert.ok(Number.isFinite(Date.parse(f.kickoff)))
    else assert.ok(f.week >= 16 && f.window)
  }
  assert.equal(regular[0][0].kickoff, '2026-09-09T20:20:00-04:00')
  assert.equal(getFixture('f26-12-LV-CLE').kickoff, '2026-11-29T20:20:00-05:00')
  assert.equal(getFixture('f26-14-KC-CIN').kickoff, '2026-12-13T13:00:00-05:00')
  assert.equal(getFixture('f26-4-SEA-SEA'), null)
})

test('week, lock recommendation, timezone offsets, unassigned games and playoffs', () => {
  assert.equal(currentWeek('2026-08-01'), 1)
  assert.equal(currentWeek('2026-12-14T22:00:00Z'), 14)
  assert.equal(suggestedEntry('2026-09-10T19:34:59-04:00'), 1)
  assert.equal(suggestedEntry('2026-09-10T19:35:00-04:00'), 2)
  assert.equal(currentWeek('2027-01-08'), 18)
  assert.equal(currentWeek('2027-01-14'), 19)
  assert.equal(currentWeek('2027-02-12'), 22)
  assert.deepEqual(fixturesForWeek(23), [])
})

test('all postseason winners advance from the board engine, with reseeding', () => {
  const { games, seeds } = playoffs()
  assert.deepEqual(games.map(g => g.length), [6,4,2,1])
  for (const seed of Object.values(seeds)) {
    assert.equal(seed.length, 7)
    assert.equal(new Set(seed.slice(0,4).map(r => r.team.division)).size, 4)
    assert.ok(games[1].some(f => f.home === seed[0].team))
  }
  for (let round = 0; round < games.length - 1; round++) {
    for (const f of games[round]) {
      const { home, away } = finish(f, [3,5]).quarters.at(-1)
      const winner = home > away ? f.home : f.away
      assert.ok(games[round+1].some(next => next.home === winner || next.away === winner))
    }
  }
  assert.equal(games[3][0].round, 'SB')
})

test('favorite and active games drive a three-board lineup without saving coordinates', () => {
  const nearby = closestTeams(40.81, -74.07)
  assert.deepEqual(nearby.map(t => t.abbr), ['NYG', 'NYJ'])
  assert.deepEqual(closestTeams(NaN, 1), [])
  const state = readSeason()
  state.favorite = 'NYG'
  state.coords = [40.81, -74.07]
  saveSeason(state)
  assert.equal(getFavorite().abbr, 'NYG')
  assert.ok(!db.get(storageKey).includes('40.81'))
  const active = new Map([[regular[0][0].id, {phase:'playing'}]])
  const picks = weeklyPicks(state, {week:1, active, reroll:0})
  assert.equal(new Set(picks).size, 3)
  assert.ok(picks.some(id => id.includes('NYG')))
  assert.ok(picks.includes(regular[0][0].id))
})

test('automatic passes and catch-up use one unique square per seat and a common baseline', () => {
  assert.equal(catchUp(3,[2,4,6,8]), 13)
  assert.equal(catchUp(0,[]), 0)
  const pass = { type:'half', count:5, conference:4, joined:15, through:14 }
  const pre = standings(pass)
  assert.equal(pre.missed, regular.slice(9,14).flat().length)
  assert.equal(pre.games, 0)
  assert.ok(pre.mine.every(row => row.green === pre.baseline && !row.hits))
  assert.equal(new Set(seatsFor(regular[14][0], pass)).size, 100)
  const end = standings({...pass, through:22})
  assert.equal(end.field.length, 100)
  assert.equal(end.mine.length, 5)
  assert.equal(end.games, regular.slice(14).flat().length + 13)
  assert.equal(end.receipts.length, 1)
  assert.equal(end.receipts[0].entries.length, 5)
  assert.ok(end.field.every((row, i, list) => !i || row.green <= list[i - 1].green))
  for (const { size } of conferences) {
    const awards = prizeTable(size)
    assert.equal(awards.length, 21)
    assert.equal(awards[0], size * 28)
    assert.ok(awards.reduce((a,b) => a + b) <= size * 90)
  }
})

test('each automatic simulation allocates the entire per-period pool, independent of manual rewards', () => {
  const pass = {type:'full', count:1, conference:0, joined:1, through:22}
  const { field, games } = standings(pass)
  assert.equal(games, 285)
  const expected = [...regular, ...playoffs().games].flat().reduce((total, f) =>
    total + periodResults(simulate(f), f.round).reduce((sum,p) =>
      sum + p.hits.reduce((s,h) => s + h.green,0), 0), 0)
  assert.equal(field.reduce((n,r) => n+r.green,0), expected)
  assert.deepEqual(getRewards(), {...zero,vip:false})
})

test('late enrollment bounds, one upgrade, independent half pass and no rewind', () => {
  assert.equal(enroll('full',11,0), false)
  assert.equal(enroll('half',9,0), false)
  assert.equal(enroll('half',15,2,6), false)
  assert.equal(enroll('full',10,0), true)
  assert.equal(enroll('full',10,1), false)
  assert.equal(enroll('half',15,2,5), true)
  assert.deepEqual(getRewards(), {...zero, vip:true, orange:100})
  assert.equal(advancePass('full',22), true)
  assert.equal(advancePass('full',18), false)
  assert.equal(readSeason().passes.half.through, 14)
})

test('regular and overtime patterns stack, no duplicate awards on replay or mismatched seed', () => {
  const f = regular.flat().find(f => simulate(f).quarters.at(-1).regulation)
  const periods = periodResults(simulate(f))
  const square = periods.at(-1).hits[0].index
  const game = finish(f, [square])
  const green = periods.flatMap(p=>p.hits).reduce((n,h)=>n+(h.index===square ? h.green : 0),0)
  assert.ok(green >= 90)
  assert.deepEqual(recordSeason(game, regular[1][0]), zero)
  assert.deepEqual(recordSeason(game,f,{groupSize:4}), {blue:100,orange:15,green})
  assert.deepEqual(recordSeason(finish(f,[2]),f), zero)
  assert.deepEqual(recordSeason({...game,phase:'playing'},null), zero)
})

test('weekly caps, fourth board bonus, streaks and all 18 weeks are computed once', () => {
  const awards = regular[0].slice(0,5).map(f => recordSeason(finish(f), f))
  assert.deepEqual(awards.map(a=>a.blue), [100,100,600,0,0])
  assert.deepEqual(awards.map(a=>a.orange), [0,0,25,40,0])
  for (let i = 17; i >= 1; i--) {
    const f = regular[i][0]
    const {blue} = recordSeason(finish(f), f)
    assert.equal(blue, i === 1 ? 5100 : 100)
  }
  assert.deepEqual(progress(readSeason().games), {longest:18, streaks:4, weeks:18})
  assert.equal(getRewards().orange, 225)
})

test('VIP multipliers, spontaneous boards and unique daily actions', () => {
  enroll('full',1,2)
  const f = regular[0][1]
  const game = finish(f, [0,2,4])
  assert.equal(recordSeason(game,{...f,tier:100}).blue, 2250)
  const practice = finish({seed:456,match:0})
  assert.equal(recordSeason(practice, null).blue, 150)
  assert.deepEqual(recordSeason(practice, null), zero)
  assert.equal(recordActivity('marker','sample-event').orange, 50)
  assert.deepEqual(recordActivity('marker','another'), zero)
  assert.deepEqual(recordActivity('__proto__','bad'), zero)
  assert.ok(!db.get(storageKey).includes('sample-event'))
})

test('malformed stored values are dropped and cannot unlock VIP', () => {
  db.set(storageKey, JSON.stringify({
    favorite:'<script>', week:99, tier:1000, passes:{full:{count:1,joined:50}},
    games:[null,{}, {id:'bad', week:3}], activities:[{day:1,key:4,kind:'constructor'}],
  }))
  assert.equal(getFavorite(), null)
  assert.equal(readSeason().tier, 0)
  assert.deepEqual(getRewards(), {...zero,vip:false})
})

test('ten-square VIP boards retain their full Blue tier and Green totals after reload', () => {
  enroll('half',10,4,2)
  const f = fixturesForWeek(22)[0]
  const game = finish(f, Array.from({length:10},(_,i)=>i))
  const result = recordSeason(game,{...f,tier:1000})
  assert.equal(result.blue,9750)
  assert.equal(readSeason().games[0].picks,10)
  assert.equal(getRewards().green,result.green)
})

test('upcoming flex windows are explicitly pending and never fabricate a timestamp', () => {
  assert.deepEqual(regular.slice(14).map(games => games.filter(f => !f.kickoff).length),[0,4,4,16])
  const f = regular[0][0]
  assert.match(kickoffStatus(f,Date.parse(f.kickoff)-7200000),/Kickoff in 2h .*Cutoff in 1h/)
  assert.match(kickoffStatus(f,Date.parse(f.kickoff)-3600000),/Cutoff passed/)
  assert.match(kickoffStatus(f,Date.parse(f.kickoff)),/kickoff passed/)
  assert.equal(kickoffStatus(regular[17][0]),'Kickoff pending')
  assert.equal(kickoffStatus(fixturesForWeek(19)[0]),'Simulated bracket')
})

test('tier guide recommendations preserve overlap, VIP access and actual simulated lock fill', () => {
  const f = regular[0][1]
  const bands = [[5,10,20],[20,50,100],[100,250,500,1000]]
  for (let i=0;i<bands.length;i++) {
    const choices = recommendedTiers(f,tiers,i+1,1,true).map(t=>t.tier)
    assert.deepEqual(choices.sort((a,b)=>a-b),bands[i])
  }
  assert.ok(recommendedTiers(f,tiers,3,2,false).every(t=>!t.available))
  for (const tier of tiers) {
    const sample = tierPreview(f,tier,true,0)
    assert.ok(sample.interest<=95 && sample.before<sample.fill)
    assert.equal(sample.fill,createSession(f.seed,f.match,f,tier).config.fill)
    assert.equal(sample.normal.reduce((a,b)=>a+b,0),sample.forecast.playerPool)
    assert.equal(sample.overtime.reduce((a,b)=>a+b,0),sample.forecast.playerPool)
    assert.equal(sample.fit,tier<=20 ? 20 : 0)
  }
})

test('full VIP multiplier covers extra picks, weekly and perfect awards in stored receipts',()=>{
  enroll('full',1,0)
  const record = f=>recordSeason(finish(f,[0,1,2]),f)
  const week = regular[0].slice(0,3).map(record)
  assert.deepEqual(week.map(d=>d.blue),[225,225,975])
  assert.equal(readSeason().games[2].weekBonus,750)
  const rest = regular.slice(1).map(w=>record(w[0]))
  assert.equal(rest.at(-1).blue,7725)
  assert.equal(readSeason().games.at(-1).seasonBonus,7500)
  assert.equal(getRewards().blue,225*20+750+7500)
})

test('a shared draw cannot earn twice by switching between scheduled and spontaneous modes',()=>{
  const [f1,f2] = regular[0]
  recordSeason(finish(f1),f1)
  assert.deepEqual(recordSeason(finish(f1),null),zero)
  recordSeason(finish(f2),null)
  assert.deepEqual(recordSeason(finish(f2),f2),zero)
})

test('ranking history reconciles top-21 projections and all late-entry points',()=>{
  const table = standings({type:'half',joined:14,count:4,conference:3,through:22})
  assert.equal(table.field.filter(row=>row.prize).length,21)
  for (const row of table.field) {
    assert.equal(row.history.at(-1).rank,row.rank)
    assert.equal(row.history.reduce((a,item)=>a+item.earned,0),row.green)
    assert.equal(row.history.reduce((a,item)=>a+item.matches,0),row.hits)
    assert.equal(row.change,row.history.at(-2).rank-row.rank)
    if (row.mine) {
      assert.equal(row.history[0].baseline,true)
      assert.equal(row.history[0].earned,table.baseline)
    }
  }
})
