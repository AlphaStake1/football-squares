import test from 'node:test'
import assert from 'node:assert/strict'
import { createFreshGame, createGame, toggle, lock, advance, lockWithDraw, advanceWithDraw } from '../public/play/engine.mjs'
import { commitment, drawCommitment, drawReceipt, verifyDraw } from '../public/play/proof.mjs'
import { exportDraw, mountGuide } from '../public/play/guide.mjs'

const salt = 'fa'.repeat(16)
const values = ['01','02','03','04','10'].map(pair => pair.repeat(16))
const privateText = 'synthetic-private-field'
async function fresh(count = 4, limit = 3) {
  let game = toggle(createFreshGame(123, 1, limit), 96)
  const config = { salt:'', digest:'', receipt:'', markers:{ 96:privateText } }
  if (count >= 0) {
    game = lockWithDraw(game, values[0])
    config.salt = salt
    config.digest = await drawCommitment(game, salt)
    for (let i = 1; i <= count; i++) game = advanceWithDraw(game, values[i])
    if (count === 4) config.receipt = await drawReceipt(game, salt)
  }
  return { game, config, calls:['home'], rival:{ name:privateText, picks:[3] } }
}
function guide(session, view = 'verify') {
  let handler
  const status = { textContent:'' }
  const root = {
    querySelector: () => status,
    addEventListener: (type, fn) => { if (type === 'click') handler = fn },
  }
  const cleanup = mountGuide(root, { view, book:{ current:session } })
  const verify = async () => {
    await handler({ target:{ closest:() => ({ dataset:{ guide:'verify' } }) } })
    return status.textContent
  }
  return { html:root.innerHTML, verify, cleanup }
}

test('a fresh board has no fingerprint before lock and no export until the final', async () => {
  for (let turn = -1; turn < 4; turn++) {
    const s = await fresh(turn)
    const page = guide(s)
    assert.match(page.html, /public practice ID.*does not determine the result/i)
    if (turn < 0) {
      assert.match(page.html, /No draw exists yet/)
      assert.doesNotMatch(page.html, /data-digest/)
    } else assert.ok(page.html.includes(s.config.digest))
    assert.doesNotMatch(page.html, /data-guide="proof"|data-guide="verify"|data-receipt/)
    assert.ok(values.every(value => !page.html.includes(value)))
    assert.equal(exportDraw(s), null)
    page.cleanup()
  }
})

test('compact v3 finals retain the opening, all four draws, captions and overtime but no player data', async () => {
  for (const limit of [3,5,10]) {
    const session = await fresh(4, limit)
    assert.equal(session.game.quarters[3].hit, true)
    const record = JSON.parse(JSON.stringify(exportDraw(session)))
    assert.equal(record.version, 3)
    assert.equal(record.limit, limit)
    assert.deepEqual(record.draw, values)
    assert.deepEqual(record.quarters[3].regulation, { home:37, away:37, index:95 })
    assert.doesNotMatch(JSON.stringify(record), /"picks"|"hit"|"calls"|"markers"|"rival"|synthetic-private-field/)
    assert.equal(await verifyDraw(record), true)
    record.quarters[3].regulation.index++
    assert.equal(await verifyDraw(record), false)
    const page = guide(session)
    assert.ok(page.html.includes(session.config.receipt))
    assert.match(page.html, /cannot certify fairness/)
    assert.match(await page.verify(), /Verified/)
    page.cleanup()
  }
})

test('a missing or replaced v3 checksum cannot be repaired by checking the board', async () => {
  for (const field of ['receipt','digest']) {
    const session = await fresh()
    session.config[field] = 'a'.repeat(64)
    const page = guide(session)
    assert.match(await page.verify(), /unverified/)
    assert.equal(session.config[field], 'a'.repeat(64))
    page.cleanup()
    session.config[field] = ''
    assert.equal(exportDraw(session), null)
  }
  const session = await fresh()
  session.game.quarters[0].detail = privateText
  assert.equal(exportDraw(session), null)
})

test('known rematches disclose reuse but do not expose the saved tape before the final', async () => {
  const session = await fresh(1)
  Object.assign(session.config,{ replay:true, replayDraw:values })
  const page = guide(session)
  assert.match(page.html, /rematch reuses the digits and scores/)
  assert.ok(values.every(value => !page.html.includes(value)))
  assert.equal(exportDraw(session), null)
  page.cleanup()
})

test('legacy boards remain labeled and verifiable with the original proof fields', async () => {
  let game = lock(toggle(createGame(40, 2), 18))
  for (let i = 0; i < 4; i++) game = advance(game)
  const s = { game, config:{ salt, digest:await commitment(game.seed, game.match, salt) } }
  const record = exportDraw(s)
  assert.deepEqual(Object.keys(record).sort(), ['awayDigits','digest','homeDigits','match','quarters','salt','seed'])
  assert.equal(await verifyDraw(record), true)
  const page = guide(s)
  assert.match(page.html, /Legacy draw/)
  assert.match(await page.verify(), /legacy fingerprint/)
  page.cleanup()
})

test('the playtest guide distinguishes shared picks, the daily matchup and room play', () => {
  const page = guide(null, 'rules')
  assert.match(page.html, /fresh local draw for both sets of picks/)
  assert.match(page.html, /daily matchup.*Each device draws its own game.*hosted room/)
  page.cleanup()
})
