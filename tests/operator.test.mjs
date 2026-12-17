import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aggregate, keys, counters, moveCase, snapshot } from '../tools/operator/model.mjs'
import { createGame, advance, restoreGame, toggle, lock } from '../public/play/engine.mjs'
import { periodResults } from '../public/play/scoring.mjs'
import { commitment, drawCommitment, drawReceipt, verifyDraw } from '../public/play/proof.mjs'
import { fixturesForWeek, getFixture, matchesFixture, practiceId } from '../public/play/season-fixtures.mjs'
import { createSession, keyOf, recover } from '../public/play/sessions.mjs'
import { boardAliases, decodeTicket } from '../public/play/bank.mjs'
import { tiers, terms } from '../public/play/pool.mjs'
import { makeServer } from '../tools/local.mjs'

const api = {
  restoreGame, getFixture, matchesFixture, recover, keyOf, boardAliases, decodeTicket,
  periodResults, verifyDraw, drawCommitment, tiers, terms
}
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

async function weekly({ version = 3, tier = 20, turn = 0, vip = false } = {}) {
  const [fixture] = fixturesForWeek(2)
  const s = createSession(0, 0, fixture, tier, null, null, vip, version)
  s.game = toggle(s.game, 35)
  if (turn < 0) return s
  s.game = lock(s.game)
  s.config.vip = vip
  s.config.salt = 'b5'.repeat(16)
  s.config.digest = version === 3 ? await drawCommitment(s.game, s.config.salt) :
    await commitment(s.game.seed, s.game.match, s.config.salt)
  for (let i = 0; i < turn; i++) s.game = advance(s.game)
  if (version === 3 && turn === 4) s.config.receipt = await drawReceipt(s.game, s.config.salt)
  return s
}

function openJournal({ game:g, config:c }) {
  const key = 'entry:' + g.seed + ':' + g.match
  const base = [c.tier, c.fill, Number(c.vip), g.picks.join(',')]
  const ticket = (g.version === 3 ? ['v3', ...base, g.limit, g.draw[0], c.salt, c.digest] : base).join(':')
  return { cents:48000, seen:[key], tickets:{ [key]:ticket }, entries:[line('Entry', -2000, 48000)] }
}

test('V3 slots require a valid opening and a distinct final receipt at the right stage', async () => {
  for (const [turn, state] of [[-1,'Before lock'],[0,'Opening matched'],[2,'Opening matched'],[4,'Verified']]) {
    const s = await weekly({ turn, vip:true, tier:0 })
    const inspect = async () => (await check({ [keys.boards]:s })).boards
    const normal = await inspect()
    assert.equal(normal.rows[0].sealed, state)
    assert.equal(normal.verified, Number(turn === 4))
    assert.equal(normal.broken, 0)
    const raw = JSON.stringify(normal)
    for (const value of [s.config.salt, s.config.digest, s.config.receipt, ...s.game.draw])
      if (value) assert.ok(!raw.includes(value))
    if (turn === 0) {
      s.config.digest = ''
      assert.equal((await inspect()).rows[0].sealed, 'Pending opening')
    }
    s.config[turn === 4 ? 'receipt' : 'digest'] = 'c'.repeat(64)
    const failed = await inspect()
    assert.equal(failed.broken, 1)
    assert.equal(failed.verified, 0)
  }
})

test('weekly practice IDs, incorrect draw prefixes and mixed receipts cannot pass as original results', async () => {
  const s = await weekly({ turn:4, tier:0 })
  const f = getFixture(s.config.fixture)
  assert.equal(s.game.seed, practiceId(f))
  const freed = structuredClone(s)
  Object.assign(freed.config, { replay:true, replayDraw:[...s.game.draw] })
  const friendly = structuredClone(s)
  friendly.config.friendly = true
  friendly.rival = { seed:s.game.seed, match:s.game.match, name:'Fixture', picks:[9] }
  const list = { [keys.boards]:{ ...s, other:[freed,friendly] } }
  assert.equal((await check(list)).boards.verified, 3)
  freed.config.replayDraw[1] = 'ee'.repeat(16)
  assert.equal((await check(list)).boards.broken, 1)
  s.game.seed = f.seed
  assert.equal((await check(list)).boards.rows[0].issue, 'Fixture mismatch')
  const old = await weekly({ version:1, turn:4 })
  old.config.receipt = 'fd'.repeat(32)
  assert.equal((await check({ [keys.boards]:old })).boards.verified, 0)
})

test('a malformed fixture is isolated and cannot hide another valid board', async () => {
  const valid = await weekly({ turn:4, tier:0 })
  const damaged = structuredClone(valid)
  damaged.config.fixture = { toString:0 }
  const report = await check({ [keys.boards]:{ ...damaged, other:[valid] } })
  assert.deepEqual(report.boards.rows.map(row => row.issue), ['Fixture mismatch',''])
  assert.equal(report.boards.verified, 1)
})

test('open weekly tickets match their local board and remain recoverable without a saved board', async () => {
  for (const version of [1,3]) {
    const s = await weekly({ version, turn:1 })
    const bank = openJournal(s)
    const result = await check({ [keys.boards]:s, [keys.journal]:bank })
    assert.deepEqual(result.issues, [])
    assert.deepEqual((await check({ [keys.journal]:bank })).issues, [])
    const [key] = bank.seen
    assert.ok(!JSON.stringify(result).includes(bank.tickets[key]))
    // A valid ticket for a different pick is still the wrong ticket.
    bank.tickets[key] = bank.tickets[key].replace(':35', ':34')
    const changed = await check({ [keys.boards]:s, [keys.journal]:bank })
    assert.equal(changed.boards.rows[0].issue, 'Practice entry mismatch')
  }
})

test('Quick Five stays distinct from a weekly receipt with the same number of picks',async()=>{
  const {chooseQuick}=await import('../public/play/sessions.mjs')
  const {prepareOpening,prepareQuarter}=await import('../public/play/practice.mjs')
  const s=chooseQuick(createSession(22),5)
  s.game=[9,12,80,81,88].reduce(toggle,s.game)
  Object.assign(s,await prepareOpening(s,false))
  for(let turn=0;turn<4;turn++)Object.assign(s,await prepareQuarter(s))
  const report=await check({[keys.boards]:s})
  assert.equal(report.boards.rows[0].mode,'Quick Five')
  assert.equal(report.boards.rows[0].issue,'')
  assert.equal(report.boards.verified,1)
  s.config.fixture=fixturesForWeek(1)[0].id
  assert.equal((await check({[keys.boards]:s})).boards.rows[0].issue,'Fixture mismatch')
})

test('a well-formed wrong opening checksum and cross-version charges are visible even without board storage', async () => {
  const s = await weekly()
  const bank = openJournal(s)
  const [key] = bank.seen
  bank.tickets[key] = bank.tickets[key].slice(0,-64) + '0'.repeat(64)
  assert.ok(decodeTicket(key, bank.tickets[key]))
  const failed = await check({ [keys.journal]:bank })
  assert.match(failed.issues[0][1], /opening fingerprint/)
  const other = openJournal(await weekly({ version:1 }))
  const both = openJournal(s)
  both.seen.push(...other.seen)
  Object.assign(both.tickets, other.tickets)
  const duplicate = await check({ [keys.journal]:both })
  assert.match(duplicate.issues[0][1], /both the legacy and V3/)
})
