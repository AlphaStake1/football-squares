import test from 'node:test'
import assert from 'node:assert/strict'
import { notice } from '../public/play/notices.mjs'
import { mountGuide } from '../public/play/guide.mjs'
import { liveLifetime } from '../public/play/clubhouse-state.mjs'
import { roomLifetime } from '../public/play/room-options.mjs'

const privacy = notice('privacy')
const terms = notice('terms')
const text = page => page.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

test('dated playtest pages retain numbered sections and existing navigation', () => {
  for (const [page, count, other, title] of [
    [privacy, 11, 'terms', 'Terms of play'], [terms, 8, 'privacy', 'Privacy notice'],
  ]) {
    const sections = Array.from(page.matchAll(/<section><h2>(\d+)\. /g), m => Number(m[1]))
    assert.deepEqual(sections, Array.from({ length: count }, (_, i) => i + 1))
    assert.ok(page.includes(`Adult playtest · Updated December ${page===privacy?20:14}, 2026`))
    assert.ok(page.includes(`data-go="${other}">${title}</button>`))
    assert.match(page, /data-go="board">Back to game/)
    assert.match(page, /data-go="support">Support draft/)
  }
})

test('unconfirmed launch decisions stay explicit without adding a submission form or age gate', () => {
  for (const page of [privacy, terms]) {
    assert.match(page, /To be confirmed before release/)
    assert.match(page, /operator.*monitored support and privacy contacts/i)
    assert.doesNotMatch(page, /@|https?:|mailto:|tel:|<form|<input|<textarea|arbitrat/i)
  }
  assert.match(terms, /production launch checklist.*governing law and a dispute process/)
  assert.match(terms, /18 or older.*You decide.*does not verify age.*date of birth or ID/)
  assert.match(terms, /no cash value/)
  assert.match(privacy, /Copying or downloading a draft sends nothing/)
})

test('room disclosure distinguishes access expiry, cleanup, and what other players can see', () => {
  assert.equal(roomLifetime, 24 * 60 * 60 * 1000)
  assert.match(privacy, /Access ends 24 hours after creation/)
  assert.match(privacy, /expired records on access or during cleanup.*may remain longer/)
  assert.match(privacy, /sealed prediction or pass.*only whether you responded.*choice when the quarter advances/)
  assert.match(privacy, /same encrypted room record and access limit/)
  assert.match(privacy, /After kickoff, leaving removes the nickname and marker.*anonymous picks/)
})

test('live clubs disclose the guest link, leader access, seven-day window and separate copies', () => {
  assert.equal(liveLifetime, 7 * 24 * 60 * 60 * 1000)
  assert.match(privacy, /Anyone with your live invitation.*add patches.*separate leader key/)
  assert.match(privacy, /current and previous flags.*encrypted record/)
  assert.match(privacy, /seven days.*original browser.*Encrypted records can remain longer/)
  assert.match(privacy, /Copies change independently/)
  assert.match(privacy, /Close live club.*access keys/)
})

test('new challenge sharing is distinct from legacy replays and competition certification', () => {
  assert.match(privacy, /only your nickname, matchup, picks and any applicable pick limit/)
  assert.match(privacy, /independent draw.*no outcome seed.*Older links may include a replay seed/)
  assert.match(terms, /Fresh solo games.*when picks lock and for each scoring period/)
  assert.match(terms, /cannot certify a competition/)
})

test('the erase warning precedes the control and explains the limits of local deletion', () => {
  assert.match(privacy, /no fixed deletion date/)
  assert.match(privacy, /one backup.*next credit settlement or local erasure/)
  assert.match(privacy, /up to 64 anonymous codes.*starting the game clears these codes/)
  assert.match(privacy, /completed legacy game also includes its replay seed/)
  assert.match(terms, /every active player must predict or pass.*Correct calls break ties/)
  assert.match(privacy, /this site in this browser profile.*cannot delete shared room records/)
  assert.match(privacy, /data-guide="export">Save a summary/)
  assert.match(privacy, /data-guide="erase">Erase game data/)
  assert.match(privacy, /data-privacy-status role="status"/)
  const beforeErase = text(privacy.slice(0, privacy.indexOf('data-guide="erase"')))
  assert.match(beforeErase, /Close room.*Leave room.*access keys.*close other game tabs/)
  assert.doesNotMatch(terms, /data-guide="(?:erase|export)"/)
})

test('an active room keeps the existing management and cancel options in the erase confirmation', async () => {
  let click, dialog
  const root = { addEventListener: (type, handler) => { if (type === 'click') click = handler } }
  const cleanup = mountGuide(root, {
    view: 'privacy', rooms: [{}],
    show: (_title, body, confirm) => { dialog = { body, confirm } },
  })
  try {
    assert.ok(root.innerHTML.includes(privacy))
    await click({ target: { closest: () => ({ dataset: { guide: 'erase' } }) } })
    assert.match(dialog.body, /Close or leave your rooms first/)
    assert.match(dialog.body, /data-go="room">Manage rooms/)
    assert.match(dialog.body, /data-action="close">Cancel/)
    assert.equal(typeof dialog.confirm, 'function')
  } finally { cleanup() }
})
