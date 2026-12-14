import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aggregate, keys, counters, moveCase, snapshot } from '../tools/operator/model.mjs'
import { createGame, advance, restoreGame, toggle, lock } from '../public/play/engine.mjs'
import { periodResults } from '../public/play/scoring.mjs'
import { commitment, verifyDraw } from '../public/play/proof.mjs'
import { fixturesForWeek, getFixture } from '../public/play/season-fixtures.mjs'
import { tiers, terms } from '../public/play/pool.mjs'
import { makeServer } from '../tools/local.mjs'

const api = { restoreGame, periodResults, verifyDraw, getFixture, tiers, terms }
const now = Date.UTC(2026, 11, 14)
const health = { rooms: 3, failed: 1, requests: 7, upSince: now - 48000, name: 'ignored-test-value' }
const check = (data, read = key => data[key] === undefined ? null : JSON.stringify(data[key])) =>
  snapshot({ api, now, read, health })
const line = (kind, cents, balance) => ({ kind, cents, balance, info: 'ignored-test-value' })
const accounting = () => ({
  cents: 49000, seen: ['entry:100:1', 'entry:101:1', 'prize:101:1'], tickets: { 'entry:100:1': '20:100:0:1' },
  entries: [line('Entry', -2000, 49000), line('Prize', 1000, 51000), line('Starter pack', 50000, 50000)]
})

test('room counters use integer readings and preserve unknowns', () => {
  assert.equal(counters({}, now), null)
  assert.equal(counters({ ...health, failed: 8 }, now), null)
  assert.equal(counters({ ...health, upSince: now + 100 }, now), null)
  assert.equal(counters({ ...health, rooms: '0' }, now), null)
  assert.deepEqual(counters(health, now), { rooms: 3, failed: 1, requests: 7, upSince: now - 48000 })
})

test('the snapshot reads only its fixed keys and distinguishes empty, blocked and corrupt storage', async () => {
  const requested = []
  const blank = await check({}, key => { requested.push(key); return null })
  assert.deepEqual(requested, Object.values(keys))
  assert.equal(requested.length, 6)
  assert(requested.every(key => !/prompt|invite|access|room/.test(key)))
  assert.equal(blank.club.boards, null)
  assert.equal(blank.boards, null)
  assert.equal(blank.stores.season.status, 'No save')
  const bad = await check({}, key => {
    if (key === keys.season) throw new Error('offline')
    return key === keys.boards ? 'broken' : null
  })
  assert.equal(bad.stores.season.status, 'Unavailable')
  assert.equal(bad.stores.boards.status, 'Check')
  assert.equal(bad.issues.length, 2)
})

test('operator replay checks actual saved draws including hashes without exposing seed or commitment', async () => {
  let game = lock(toggle(createGame(1234567890, 2), 34))
  for (let i = 0; i < 4; i++) game = advance(game)
  const salt = '1234567890abcdef'.repeat(2)
  const digest = await commitment(game.seed, game.match, salt)
  const book = { game, config: { salt, digest, tier: 0 }, other: [{ game: toggle(createGame(42), 19) }] }
  let result = await check({ [keys.boards]: book })
  assert.equal(result.boards.finals, 1)
  assert.equal(result.boards.verified, 1)
  assert.equal(result.boards.active, 1)
  assert.equal(result.boards.broken, 0)
  assert(!JSON.stringify(result).includes('1234567890'))
  assert(!JSON.stringify(result).includes(digest))
  book.config.digest = 'a'.repeat(64)
  result = await check({ [keys.boards]: book })
  assert.equal(result.boards.verified, 0)
  assert.equal(result.boards.broken, 1)
  game.quarters[0].home++
  result = await check({ [keys.boards]: book })
  assert.equal(result.boards.rows[0].phase, 'Invalid')
  assert.equal(result.boards.finals, 0)
})

test('scheduled boards use the same five and ten pick limits and VIP tier rules as game recovery', async () => {
  const [f] = fixturesForWeek(1)
  for (const limit of [5, 10]) {
    const game = lock(toggle(createGame(f.seed, f.match, limit), 10))
    const config = { fixture: f.id, tier: 100, vip: true }
    const read = () => check({ [keys.boards]: { game, config } })
    assert.equal((await read()).boards.broken, 0)
    config.vip = false
    assert.equal((await read()).boards.rows[0].issue, 'VIP tier mismatch')
    config.tier = 10
    assert.equal((await read()).boards.broken, 0)
    config.fixture = ''
    assert.equal((await read()).boards.rows[0].issue, 'Fixture mismatch')
  }
})

test('wallet activity totals use hundredths and retained balance continuity', async () => {
  const journal = accounting()
  const result = await check({ [keys.journal]: journal })
  assert.deepEqual(result.issues, [])
  assert.equal(result.journal.incoming, 51000)
  assert.equal(result.journal.outgoing, 2000)
  assert.equal(result.journal.tickets, 1)
  assert.equal(result.journal.broken, 0)
  journal.entries[1].balance += 250
  journal.seen.push('prize:101:1')
  journal.entries.push(line('Custody', 1000, 50000))
  journal.tickets['entry:101:1'] = '10:100:0:4'
  const invalid = await check({ [keys.journal]: journal })
  assert.equal(invalid.journal.malformed, 1)
  assert(invalid.journal.broken > 0)
  assert.equal(invalid.issues.length, 4)
})

test('names, membership, notes and local media are absent from diagnostics and aggregate export', async () => {
  const unsafe = 'ignored-test-value'
  const result = await check({
    [keys.club]: { name: unsafe, xp: 100, boards: 3, hits: 1, extra: unsafe },
    [keys.studio]: { custom: [{ src: unsafe, name: unsafe }], collected: [unsafe], featured: [unsafe] },
    [keys.journal]: accounting(),
    [keys.season]: { favorite: unsafe, activities: [{ note: unsafe }], games: [{ id: unsafe, group: true }] },
    [keys.host]: { finished: 3, players: 7, squares: 22, crowd: 2, group: 45, host: 0, seen: [unsafe] }
  })
  assert(!JSON.stringify(result).includes(unsafe))
  assert.equal(result.markers.personal, 1)
  assert.equal(result.season.groups, 1)
  assert.equal(result.host.players, 7)
  const download = aggregate(result)
  assert(!JSON.stringify(download).includes(unsafe))
  assert(!('entries' in download.practice))
  assert(!('stores' in download))
  assert.equal(download.practice.balance, 49000)
})

test('approval rehearsal enforces stage order, role quarantine and terminal state', () => {
  const drill = { status: 'Open', owner: 'morgan', credits: 35 }
  const held = new Set()
  assert.equal(moveCase(drill, 'approve', held), false)
  assert.equal(moveCase(drill, 'review', held), true)
  assert.equal(drill.owner, 'count')
  held.add('count')
  assert.equal(moveCase(drill, 'refer', held), false)
  held.clear()
  assert.equal(moveCase(drill, 'refer', held), true)
  assert.equal(drill.owner, 'jerry')
  assert.equal(moveCase(drill, 'approve', held), true)
  assert.equal(drill.status, 'Accepted')
  assert.equal(moveCase(drill, 'reject', held), false)
  assert.equal(drill.credits, 35)
})

test('loopback desk, private briefing and health endpoints render outside the game folder', async t => {
  const server = makeServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}`
  const home = await fetch(base + '/god-mode')
  assert.equal(home.status, 200)
  assert.equal(home.url, base + '/god-mode/')
  assert.match(home.headers.get('content-security-policy'), /connect-src 'self'/)
  const html = await home.text()
  assert.match(html, /God Mode/)
  assert.doesNotMatch(html, /https?:\/\//)
  for (const path of ['/god-mode/operator.mjs', '/god-mode/model.mjs', '/god-mode/operator.css', '/tools/coach-operator.mjs']) {
    const res = await fetch(base + path)
    assert.equal(res.status, 200, path)
    await res.text()
  }
  const data = await (await fetch(base + '/internal/health')).json()
  assert.deepEqual(Object.keys(data).sort(), ['failed', 'requests', 'rooms', 'upSince'])
})

test('the operator distinguishes an original, its free replay and a true duplicate',async()=>{
  const game=toggle(createGame(91),5)
  const row={game,config:{replay:true,tier:0}}
  const original={game,duel:{id:'b'}}
  const report=await check({[keys.boards]:{...row,other:[original,row]}})
  assert.deepEqual(report.boards.rows.map(r=>r.mode),['Replay','Crew duel','Replay'])
  assert.deepEqual(report.boards.rows.map(r=>r.issue),['','','Repeated board'])
})
