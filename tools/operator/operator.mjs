import { operatorRoster, operatorBrief } from '/tools/coach-operator.mjs'
import { coachRoster, coachReply } from '/play/coach-playbook.mjs'
import { restoreGame } from '/play/engine.mjs'
import { getFixture, matchesFixture } from '/play/season-fixtures.mjs'
import { recover, keyOf } from '/play/sessions.mjs'
import { boardAliases, decodeTicket } from '/play/bank.mjs'
import { periodResults } from '/play/scoring.mjs'
import { drawCommitment, verifyDraw } from '/play/proof.mjs'
import { estimate, groupBonus, terms, tiers } from '/play/pool.mjs'
import { snapshot, aggregate, keys, moveCase } from './model.mjs'

const api = {
  restoreGame, getFixture, matchesFixture, recover, keyOf, boardAliases, decodeTicket,
  periodResults, verifyDraw, drawCommitment, tiers, terms
}
const sections = {
  overview: 'Overview', wallets: 'Wallets', transfers: 'Transfers', pages: 'Pages',
  finances: 'Finances', security: 'Security', users: 'Users', health: 'System', management: 'Management'
}
const stores = { boards: 'Boards', journal: 'Practice journal', club: 'Player profile', studio: 'Marker studio', season: 'Season', host: 'Host totals' }
const groups = {
  'Game day': { board: 'Play board', active: 'My boards', schedule: 'Schedule', season: 'Season', arcade: 'Arcade', fantasy: 'Fantasy football' },
  'Community': { lounge: 'Lounge', host: 'Host a board', room: 'Invite rooms' },
  'Collection': { studio: 'Marker studio', locker: 'Locker', wallet: 'Practice wallet', profile: 'Profile', rewards: 'Rewards' },
  'Maker tools': {
    'studio/onboarding': 'Set up a signature', 'studio/signature': 'Signature', 'studio/color': 'Color ink',
    'studio/drawing': 'Drawing & upload', 'studio/gallery': 'All markers', 'studio/house': 'House illustrations',
    'studio/prompt': 'Prompt design', 'studio/animated': 'Animated frames'
  },
  'Guides & policies': { guides: 'Game day guide', rules: 'Rules', verify: 'Verify a draw', collectibles: 'NFT guide', support: 'Support', privacy: 'Privacy', terms: 'Terms' }
}
const routes = Object.assign({}, ...Object.values(groups))
const reviews = {
  host: ['Community leader', 'Open the host guide', 'Review player and host shares', 'Play a room with two participants', 'Check the team bonus after a cheer'],
  studio: ['Artwork & signatures', 'Save a signature', 'Draw and undo a stroke', 'Use a marker on a square', 'Confirm custom art stays off locker links'],
  support: ['Assistant replies', 'Ask for help choosing a square', 'Check a coach handoff', 'Open a suggested page', 'Review a private-data warning'],
  rewards: ['Points & rewards', 'Complete a board', 'Review all scoring patterns', 'Reopen the same result', 'Confirm the award was counted once']
}
const $ = selector => document.querySelector(selector)
const main = $('main'), dialog = $('dialog')
const h = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const n = value => Number.isFinite(value) ? value.toLocaleString('en-US') : '—'
const credits = value => Number.isFinite(value) ? (value / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'
const cashless = amount => (amount > 0 ? '+' : '') + credits(amount)
const btn = (act, text, id = '', cls = '') => `<button type="button" data-do="${act}" data-id="${h(id)}" class="${cls}">${h(text)}</button>`
const route = (page, text = routes[page]) => Object.hasOwn(routes, page) ?
  `<a class="btn" href="/play/#${page}" target="_blank" rel="noopener noreferrer">${h(text)} <span aria-hidden="true">↗</span></a>` : ''
const section = (key, label = sections[key]) => `<a href="#${key}" class="link">${h(label)} <span aria-hidden="true">→</span></a>`
const flag = (text, tone = '') => `<span class="flag ${tone}">${h(text)}</span>`
const label = (text, value) => `<div class="line"><span>${h(text)}</span><b>${h(value)}</b></div>`
const metric = (name, value, sub) => `<div class="metric"><span>${h(name)}</span><strong>${h(value)}</strong><small>${h(sub)}</small></div>`
const header = (heading, desc) => `<div class="heading"><h2>${h(heading)}</h2><p>${h(desc)}</p></div>`
const panel = (title, content, cls = '') => `<section class="panel ${cls}"><h3>${h(title)}</h3>${content}</section>`
const lineChart = (label, number, max, value = n(number)) => `<div class="bar">
  <div class="row"><b>${h(label)}</b><span>${h(value)}</span></div>
  <progress aria-label="${h(label)}" max="${Math.max(1, max)}" value="${number}"></progress></div>`
const options = (items, chosen) => items.map(([v, name]) => `<option value="${h(v)}" ${v === chosen ? 'selected' : ''}>${h(name)}</option>`).join('')
const table = (titles, rows) => `<div class="scroll" tabindex="0"><table><thead><tr>${titles.map(t => `<th scope="col">${h(t)}</th>`).join('')}</tr></thead><tbody>${rows.map(r =>
  `<tr>${r.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
const person = id => operatorRoster.find(s => s.id === id)
const DESK = () => ({
  held: new Set(), drills: [], log: [], checked: {}, reviews: {}, show: '', event: '', auditFilter: '',
  model: { tier: 10, fill: 100, community: true, seats: 4, vip: false, cheered: true }
})
let run = DESK(), data, busy = false, paused = false, automatic = false
let tab = 'overview'
const local = location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname)
const log = note => { run.log.unshift({ at: new Date().toLocaleTimeString(), note }); run.log.length = Math.min(run.log.length, 50) }
function tell(text) { $('#notice').textContent = text }
function modal(title, content) {
  dialog.innerHTML = `<div class="row"><h2 id="modal-title">${h(title)}</h2><button type="button" data-do="close" aria-label="Close">×</button></div>${content}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog.querySelector('[data-do="close"]').focus({ preventScroll: true })
}
function pop(title) { return `<p class="note">${h(title)}</p>` }
function operatorState() {
  return {
    checkedAt: data.checkedAt, boards: data.club.boards, hits: data.club.hits,
    rooms: data.server?.rooms, events: data.journal?.entries.length,
    pending: run.drills.filter(c => c.status === 'Open').length, conflicts: data.issues.length,
    failed: data.server?.failed,
    credits: Number.isInteger(data.journal?.balance / 100) ? data.journal.balance / 100 : undefined
  }
}
function overview() {
  const b = data.boards, bank = data.journal
  const issues = data.issues.length
  return `<div class="summary">
    <div><span class="eyebrow">Operations · This device</span>
      <h2>${issues ? 'Review the scorebook' : !b ? 'Start a local playtest' : 'Game day report'}</h2>
      <p>${issues ? 'A saved record needs attention. Review the checks before relying on these totals.' : !b ? 'Play a board in this browser, then refresh to check the draw, results and practice journal.' :
      'Use this snapshot to review saved boards, check the practice journal and test staff handoffs.'}</p>
      <div class="actions">${issues ? section('security', 'Review checks') : route('board', 'Open board')}${btn('staff', 'Brief Jerry', 'jerry', 'light')}</div>
    </div>
    <img alt="" src="/play/media/home-helmet-1.svg" width="146" height="146"></div>
    <div class="metrics">
      ${metric('Active boards', n(b?.active), 'With picks or in play')}
      ${metric('Open rooms', n(data.server?.rooms), 'On this local server')}
      ${metric('Practice balance', credits(bank?.balance), 'Credits in this browser')}
      ${metric('Custom art', n(data.markers?.personal), 'Saved personal markers')}
    </div>
    <div class="columns">
      ${panel('Saved board slots', b ? `
        ${lineChart('Picking', b.picking, b.rows.length)}
        ${lineChart('In play', b.playing, b.rows.length)}
        ${lineChart('Final', b.finals, b.rows.length)}
        ${section('security', 'Check replays')}` : `<p>No board history recorded in this browser yet.</p>${section('pages', 'Plan a walkthrough')}`)}
      ${panel('Review queue', `${label('Diagnostic flags', n(issues))}${label('Open practice tickets', n(bank?.tickets))}${label('Staff drills awaiting review', n(operatorState().pending))}${label('Roles held in rehearsal', n(run.held.size))}
        ${section('transfers', 'Open staff desk')}`)}
    </div>${pop('A dash means no local reading. Totals are limited to this browser and the local room service.')}`
}
function wallet() {
  const book = data.journal
  const history = book?.entries.filter(e => !run.event || e.kind === run.event) || []
  return header('Wallets', 'Review the practice credit journal in this browser. Real wallets and account balances are disconnected.') + `
    <div class="metrics">
      ${metric('Available', credits(book?.balance), 'Practice credits')}
      ${metric('Open tickets', n(book?.tickets), 'Boards awaiting awards')}
      ${metric('History', n(book?.retained), 'Up to 120 events')}
      ${metric('Balance flags', n(book?.broken), 'Running total checks')}
    </div>
    ${panel('Practice statement', book ? `
      <div class="row"><label>Event type<select data-field="event">${options([['', 'All events'], ...[...new Set(book.entries.map(e => e.kind))].map(k => [k, k])], run.event)}</select></label>${route('wallet', 'Open wallet')}</div>
      ${history.length ? table(['Event', 'Change', 'Balance'], history.map(e => [h(e.kind), cashless(e.cents), credits(e.balance)])) : '<p>No matching entries.</p>'}
      ${pop('Newest first. Event notes and identifiers are omitted.')}` :
      `<p>No saved statement. Finish a practice credit board or collect a game reward, then refresh.</p>${route('wallet')}`)}
    ${panel('Agent wallet monitoring', `<p>Staff have scripted review roles here. No addresses, network balances or signing privileges are attached to those roles.</p>
      <div class="actions">${btn('staff', 'Ask Count De Moné', 'count')}${btn('staff', 'Ask Jordan Banks', 'jordan')}${section('finances', 'Check flows')}</div>`)}`
}
function staffCards() {
  return `<div class="people">${operatorRoster.map(p => `<div class="person">
    <div><b>${h(p.name)}</b><p>${h(p.role)}</p></div>
    <div class="actions">${btn('staff', 'Inspect', p.id)}${btn('hold', run.held.has(p.id) ? 'Resume' : 'Quarantine', p.id, run.held.has(p.id) ? 'accent' : '')}</div>
  </div>`).join('')}</div>`
}
function caseCard(item, i) {
  const open = item.status === 'Open', held = run.held.has(item.owner)
  const action = (name, label) => btn('step', label, i + ':' + name)
  const tools = item.owner === 'morgan' ? action('review', 'Send to Count') : action('approve', 'Accept drill') + (item.owner === 'count' ? action('refer', 'Refer to Jerry') : '')
  return `<div class="case">
    <div class="row"><b>Drill ${i + 1} · ${n(item.credits)} test credits</b>${flag(item.status, open ? 'review' : '')}</div>
    <p>Assigned to ${h(person(item.owner).name)}${held && open ? ' · On hold' : ''}</p>
    ${open ? `<div class="actions">${held ? btn('hold', 'Resume role', item.owner) : tools + action('reject', 'Decline drill')}</div>` : ''}
  </div>`
}
function logbook() {
  return panel('Intervention log', run.log.length ? table(['Time', 'Session action'], run.log.map(e => [h(e.at), h(e.note)])) :
    '<p>No practice interventions in this session. Closing this desk clears the log.</p>')
}
function transfers() {
  return header('Transfers', 'Practice a review with synthetic credits. These actions affect only this dashboard tab.') +
    `<div class="alert">No payout, blockchain operation, external dispatch or change to your game balance is possible here.</div>
    ${panel('Approval rehearsal', `
      <p>Morgan opens a case. Count accepts, declines or refers it to Jerry for a final call. Holding a role pauses that step.</p>
      <div class="actions"><label>Test credits<select data-field="amount">${options(tiers.map(t => [t, t]), 20)}</select></label>${btn('drill', 'Start rehearsal', '', 'accent')}</div>
      <div class="cases">${run.drills.map(caseCard).reverse().join('')}</div>`)}
    ${panel('Staff controls', `<p>Inspect a briefing or quarantine a role for this rehearsal. The player-facing coaches and live game stay available.</p>${staffCards()}`)}
    ${logbook()}`
}

function pages() {
  const visited = Object.values(run.checked).filter(v => v === 'Checked').length
  return header('Pages', 'Open each screen in a fresh tab, then record your manual check for this session.') + `
    ${panel('Playtest reviews', `<p>Test the original four evaluation areas. Check only steps you completed yourself. These notes stay in the current tab.</p>
      <div class="reviews">${Object.entries(reviews).map(([key, [name, ...steps]]) =>
        `<details ${run.reviews[key]?.size ? 'open' : ''}><summary>${name} <b data-count="${key}">${run.reviews[key]?.size || 0} / ${steps.length}</b></summary>
          ${steps.map((step, i) => `<label class="choice"><input type="checkbox" data-field="review" data-id="${key}" data-key="${i}" ${run.reviews[key]?.has(i) ? 'checked' : ''}>${h(step)}</label>`).join('')}
          ${route(key)}</details>`).join('')}</div>`)}
    <div class="panel"><div class="row"><label>Category<select data-field="category">${options([['', 'All categories'], ...Object.keys(groups).map(k => [k, k])], run.show)}</select></label>
      ${flag(visited + ' / ' + Object.keys(routes).length + ' checked')}</div></div>
    ${Object.entries(groups).filter(([group]) => !run.show || group === run.show).map(([group, pages]) =>
      panel(group, Object.entries(pages).map(([key, title]) => `<div class="route">
        <b>${h(title)}</b><div class="actions">${route(key, 'Visit')}
          <select data-field="check" data-id="${key}" aria-label="Review ${h(title)}">${options([['', 'Unchecked'], ['Checked', 'Checked'], ['Review', 'Needs work']], run.checked[key])}</select></div>
      </div>`).join(''))).join('')}
    ${panel('Original page guide', `<p>The legacy development routes are grouped by the work they supported. Some tools now live together on one screen.</p>
      ${table(['Original area', 'Local destination'], [
        ['Free boards and free play', route('board')],
        ['Season pass, conferences and standings', route('season')],
        ['Community leader onboarding and board creation', route('host')],
        ['NFT collection and six marker types', route('studio')],
        ['Player display and featured artwork', route('locker')],
        ['Rules, help and game education', route('rules')],
        ['Player dashboard', route('profile')],
        ['Practice credits and wallet guide', route('wallet')],
        ['Privacy and terms', route('privacy') + ' ' + route('terms')],
        ['Evaluation forms', 'Session checklists above'],
        ['Business and feedback drafts', route('support')],
        ['Email delivery and admin submissions', 'Disconnected'],
        ['Service status and local diagnostics', section('health')]
      ])}`)}`
}

function distribution() {
  const model = run.model
  const rule = terms(model.tier, model.community, model.vip)
  const calc = estimate(rule, model.fill)
  const bonus = model.community ? groupBonus(model.seats, model.cheered ? model.seats : 0) : 0
  return `<div class="row"><b>${n(rule.min)} squares required</b>${flag(calc.ready ? 'Ready' : 'Below threshold', calc.ready ? '' : 'review')}</div>
    ${label('Collected credits', credits(calc.paid))}
    ${label('Simulated guarantee', credits(calc.guarantee))}
    ${label('Total pool', credits(calc.gross))}
    ${lineChart('Player share', calc.playerPool, calc.gross, credits(calc.playerPool))}
    ${lineChart('Host share', calc.host, calc.gross, credits(calc.host))}
    ${lineChart('House share', calc.house, calc.gross, credits(calc.house))}
    ${lineChart('Reserved', calc.reserved, calc.gross, credits(calc.reserved))}
    ${label('Separate team bonus', credits(bonus))}
    ${pop('These are estimates before winner bonuses and empty-square adjustments. Group bonuses come from outside the pool.')}`
}
function finances() {
  const b = data.journal, m = run.model
  const net = b ? b.incoming - b.outgoing : null
  const count = (key, min, max, text) => `<label>${text}<select data-field="model" data-key="${key}">${options(
    Array.from({ length: max - min + 1 }, (_, n) => [n + min, n + min]), m[key]
  )}</select></label>`
  const check = (key, text) => `<label class="choice"><input type="checkbox" data-field="model" data-key="${key}" ${m[key] ? 'checked' : ''}>${text}</label>`
  return header('Finances', 'Use practice credits to inspect the game’s accounting. This desk has no revenue, tax, insurance or treasury accounts.') + `
    <div class="metrics">
      ${metric('In', credits(b?.incoming), 'Includes practice grants')}
      ${metric('Out', credits(b?.outgoing), 'Practice entries')}
      ${metric('Net change', credits(net), 'Retained history only')}
      ${metric('Host awards', credits(data.host.host), 'Recorded group results')}
    </div>
    ${panel('Activity by type', b?.entries.length ? table(['Type', 'Count', 'Net credits'], Object.entries(b.totals).map(([kind, row]) =>
      [h(kind), n(row.count), cashless(row.cents)])) : '<p>No saved statement in this browser.</p>')}
    ${panel('Practice pool calculator', `<p>Try the same split rules as the board. This example never creates an entry.</p>
      <div class="columns">
        <div class="stack">
          <label>Credits per square<select data-field="model" data-key="tier">${options(tiers.map(t => [t, t]), m.tier)}</select></label>
          ${count('fill', 90, 100, 'Filled squares')}
          ${check('community', 'Community game')}
          <div class="stack" id="group" ${m.community ? '' : 'hidden'}>
            ${count('seats', 2, 10, 'Players')}
            ${check('cheered', 'Everyone cheered')}
            <div id="premium" ${m.tier >= 50 ? '' : 'hidden'}>${check('vip', 'VIP only')}</div>
          </div>
          ${pop('Group bonus estimates assume a completed board. Only real participants count toward the bonus.')}
        </div><div id="split" aria-live="polite">${distribution()}</div>
      </div>`)}`
}
function security() {
  const b = data.boards
  const filtered = b?.rows.filter(r => run.auditFilter === 'flags' ? r.issue : run.auditFilter === 'finals' ? r.phase === 'Final' : true)
  return header('Security', 'Local consistency checks can reveal a broken save or duplicate entry. No user blacklist, threat feed or platform audit is connected.') + `
    ${panel('Review items', data.issues.length ? data.issues.map(([name, why]) =>
      `<div class="case"><b>${h(stores[name])}</b><p>${h(why)}</p></div>`).join('') :
      `<p>${Object.values(data.stores).some(v => v.status === 'Read') ? 'No inconsistencies found in the checks below.' : 'There are no saved records to check yet.'}</p>`)}
    ${panel('Board replay', b ? `
      <div class="row"><label>Show<select data-field="auditFilter">${options([['', 'All slots'], ['finals', 'Finals'], ['flags', 'Flagged only']], run.auditFilter)}</select></label>
        ${flag(n(b.verified) + ' verified receipts')}</div>
      ${filtered.length ? table(['Slot', 'Mode', 'Phase', 'Picks', 'Periods', 'Direct hits', 'Receipt', 'Review'], filtered.map(r => [
        n(r.index + 1), h(r.mode ? r.mode + ' · ' + r.engine : '—'), h(r.phase), n(r.picks), n(r.periods), n(r.direct), h(r.sealed || '—'),
        r.issue ? flag(r.issue, 'review') : '—'
      ])) : '<p>No matching slots.</p>'}
      ${pop('V3 checks the opening fingerprint after lock and the full receipt at the final. Legacy boards replay from their seed and may lack a saved fingerprint. Weekly checks compare open tickets and look for the same entry under both versions. Local checks cannot certify fairness or ownership.')}` : '<p>Play a game in this browser, then refresh this page.</p>')}
    ${panel('Follow up', `<div class="actions">${btn('staff', 'Brief Dean', 'dean')}${btn('staff', 'Ask Oracles', 'oracle')}${section('transfers', 'Review staff controls')}${route('verify')}</div>`)}
    ${logbook()}`
}
function users() {
  const c = data.club, s = data.season, host = data.host
  return header('Users', 'Anonymous counts from one browser. The host totals count appearances, so one player can be counted more than once.') + `
    <div class="metrics">
      ${metric('Boards finished', n(c.boards), 'Profile record')}
      ${metric('Quarter wins', n(c.hits), 'Direct results')}
      ${metric('Level', n(c.level), n(c.xp) + ' XP recorded')}
      ${metric('Best streak', n(c.longest), 'Days')}
    </div>
    <div class="columns">
      ${panel('Season & collection', `
        ${label('Season records', n(s?.games))}
        ${label('Group records', n(s?.groups))}
        ${label('Reward activities', n(s?.activities))}
        ${label('Collected designs', n(data.markers?.collected))}
        ${label('Featured markers', n(data.markers?.featured))}
        ${label('Custom markers', n(data.markers?.personal))}`)}
      ${panel('Hosted games', `
        ${label('Finished rooms', n(host.finished))}
        ${label('Player appearances', n(host.players))}
        ${label('Human picks', n(host.squares))}
        ${label('Simulated seats', n(host.crowd))}
        ${label('Group bonus credits', credits(host.group))}
        ${route('host')}`)}
    </div>
    ${panel('Player-facing coaches', `<p>Test local replies with sample questions. No player conversation is loaded or sent.</p>
      <div class="people">${coachRoster.map(c => `<button type="button" class="coach" data-do="coach" data-id="${c.id}">
        ${c.avatar ? `<img alt="" width="49" height="49" src="/play/${h(c.avatar)}">` : `<span class="initials">${h(c.initials)}</span>`}
        <span><b>${h(c.name)}</b><small>${h(c.role)}</small></span></button>`).join('')}</div>`)}`
}
function system() {
  const server = data.server
  const count = server?.requests
  const minutes = server ? (Date.parse(data.checkedAt) - server.upSince) / 60000 : null
  const uptime = minutes == null ? '—' : minutes < 1 ? 'Under 1 min' : n(Math.floor(minutes)) + ' min'
  const status = bool => bool ? 'Available' : 'Unavailable'
  return header('System', 'The local room server counts requests to the room endpoint only. Counts restart when the server restarts.') + `
    <div class="metrics">
      ${metric('Room requests', n(count), 'Since startup')}
      ${metric('Failed requests', n(server?.failed), count ? (100 * server.failed / count).toFixed(1) + '% of requests' : 'No observed rate')}
      ${metric('Rooms', n(server?.rooms), 'At last check')}
      ${metric('Uptime', uptime, 'This local server')}
    </div>
    <div class="columns">
      ${panel('Storage coverage', table(['Record', 'Status', 'Characters'], Object.entries(data.stores).map(([key, r]) =>
        [h(stores[key]), h(r.status), n(r.size)])) + pop('Lengths refer to stored text. No private prompts, keys or room access records are included.'))}
      ${panel('Browser support', `
        ${label('Web Locks', status(navigator.locks))}
        ${label('Draw checks', status(window.crypto?.subtle))}
        ${label('Clipboard', status(navigator.clipboard))}
        ${label('Image import', status(window.createImageBitmap))}
        ${label('MP4 playback', status(document.createElement('video').canPlayType('video/mp4')))}
        ${label('WebM playback', status(document.createElement('video').canPlayType('video/webm')))}
        ${pop('Capability checks indicate browser support. They do not test permissions or device settings.')}`)}
    </div>
    ${panel('Service scope', `<p>Health reads are limited to this machine. Remote databases, uptime monitoring, external agents and production queues are disconnected.</p>${section('management', 'Manage this session')}`)}`
}
function management() {
  return header('Management', 'Controls here affect this desk only. The game, server, player saves and room service continue independently.') + `
    <div class="columns">
      ${panel('Desk controls', `<p>Pause or resume readings and practice interventions. Manual refresh is always available when the desk is running.</p>
        <label class="choice"><input type="checkbox" data-field="automatic" ${automatic ? 'checked' : ''}>Refresh every 30 seconds while visible</label>
        <div class="actions">${btn('pause', paused ? 'Resume desk' : 'Pause desk', '', 'accent')}${btn('reset', 'Clear rehearsals')}</div>`)}
      ${panel('Download a summary', `<p>Save an aggregate JSON snapshot. It includes counts and practice totals. It excludes individual board slots, journal entries, art, names, identifiers and logs.</p>
        <div class="actions">${btn('export', 'Download JSON')}${btn('scope', 'Review access', '', 'link')}</div>`)}
    </div>
    ${panel('Operations huddle', `<p>Review a local briefing, pause someone’s role, or follow a handoff. These are scripted guides using aggregate counts.</p>${staffCards()}`)}
    ${panel('Platform controls', '<p>Service restarts, emergency shutdowns, database backups and clearing player data require administrative infrastructure. They are disconnected here.</p>')}
    ${logbook()}`
}

const panels = { overview, wallets: wallet, transfers, pages, finances, security, users, health: system, management }
function render() {
  if (!data) return
  main.innerHTML = panels[tab]()
  document.title = sections[tab] + ' · God Mode · Football Squares'
  $('#connection').textContent = paused ? 'Desk paused' : data.server ? 'Local service online' : 'Health unavailable'
  $('#stamp').textContent = 'Checked ' + new Date(data.checkedAt).toLocaleTimeString()
  $('[data-do=refresh]').disabled = busy || paused
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === '#' + tab) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
}
function navigate() {
  if (location.hash === '#content') return main.focus()
  const page = location.hash.slice(1)
  tab = Object.hasOwn(sections, page) ? page : 'overview'
  if (dialog.open) dialog.close()
  tell(paused ? 'Desk paused. Resume at Management.' : '')
  render()
  window.scrollTo(0, 0)
  main.focus({ preventScroll: true })
}
async function refresh(manual = false) {
  if (busy || paused || !local) return
  busy = true
  $('[data-do=refresh]').disabled = true
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4000)
  let health = null
  try {
    const res = await fetch('/internal/health', {
      signal: controller.signal, method: 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error', mode: 'same-origin'
    })
    if (res.ok && res.headers.get('content-type')?.startsWith('application/json')) health = await res.json()
  } catch { /* Independent local records can still be reviewed. */ }
  finally { clearTimeout(timeout) }
  try {
    const result = await snapshot({ read: key => localStorage.getItem(key), health, api })
    if (!paused) {
      data = result
      const message = data.server ? (manual ? 'Local snapshot refreshed.' : '') : 'Room totals are unavailable. Showing local records only.'
      tell(message)
    }
  } catch {
    if (!data) main.innerHTML = '<section class="panel">The local snapshot could not be prepared. Refresh to try again.</section>'
    tell('Check failed. No data was changed.')
  } finally {
    busy = false
    $('[data-do=refresh]').disabled = paused
    render()
  }
}

function briefing(id) {
  const p = person(id)
  if (!p) return
  if (run.held.has(id)) {
    modal(p.name, `<p>${h(p.role)} · This role is quarantined in the current rehearsal. Resume to see the briefing.</p>${btn('hold', 'Resume role', id)}`)
    return
  }
  const note = operatorBrief(id, operatorState())
  modal(p.name, `<p>${h(p.role)} · Local briefing</p><h3>${h(note.title)}</h3>
    ${note.lines.map(line => `<p>${h(line)}</p>`).join('')}
    <h3>Next checks</h3><ul>${note.next.map(item => `<li>${h(item)}</li>`).join('')}</ul>
    <h3>Hand off to</h3><div class="actions">${note.handoff.map(key => btn('staff', person(key).name, key)).join('')}</div>`)
}
function coach(id, prompt) {
  const source = coachRoster.find(p => p.id === id)
  if (!source) return
  const question = source.prompts[Number(prompt)] || ''
  const { body, guide, handoff } = coachReply({ id, question })
  modal(guide.name, `<p>${h(guide.role)} · Sample game state</p>
    ${handoff ? flag('Handoff from ' + handoff) : ''}
    ${question ? `<b>${h(question)}</b>` : ''}<p>${h(body)}</p>
    <div class="actions">${guide.prompts.map((q, i) => btn('coach', q, guide.id + ':' + i)).join('')}</div>`)
}
function scope() {
  modal('Local access', `<p>This dashboard reads six saved records from this browser’s game origin to calculate activity and consistency checks. It requests room counts and service health from this local server.</p>
    <p>It does not inspect room credentials, files, contacts or external services. It writes nothing to the game. Names, private messages, secrets and artwork are excluded from the dashboard and JSON summary.</p>
    <p>Rehearsals, page checks and intervention logs exist in this tab’s memory. Reloading clears them.</p>`)
}
function download() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(aggregate(data), null, 2) + '\n'], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'football-squares-local-summary.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function action(e) {
  const target = e.target.closest('[data-do]')
  if (!target) return
  const { do: cmd, id } = target.dataset
  if (cmd === 'scope') return scope()
  if (cmd === 'close') return dialog.close()
  if (cmd === 'refresh') return refresh(true)
  if (!data) return
  if (paused && ['hold', 'drill', 'step'].includes(cmd)) return tell('Resume at Management to continue rehearsals.')
  switch (cmd) {
    case 'coach': return coach(...id.split(':'))
    case 'staff': return briefing(id)
    case 'export': return download()
    case 'hold': {
      const p = person(id)
      if (!p) return
      if (dialog.open) dialog.close()
      if (run.held.has(id)) run.held.delete(id)
      else run.held.add(id)
      const note = p.name + (run.held.has(id) ? ' paused for this rehearsal.' : ' resumed in this rehearsal.')
      log(note)
      tell(note)
      break
    }
    case 'drill': {
      const credits = Number($('[data-field=amount]').value)
      if (!tiers.includes(credits)) return
      if (run.drills.length >= 20) return tell('This rehearsal has reached 20 cases. Clear the session under Management to start again.')
      run.drills.push({ credits, status: 'Open', owner: 'morgan' })
      log(`Drill ${run.drills.length} opened for ${n(credits)} test credits.`)
      tell('Practice case opened. No credits were moved.')
      break
    }
    case 'step': {
      const [index, event] = id.split(':')
      const drill = run.drills[Number(index)]
      if (!moveCase(drill, event, run.held)) return
      const status = drill.status === 'Open' ? 'Sent to ' + person(drill.owner).name : drill.status
      log(`Drill ${Number(index) + 1} · ${status}.`)
      tell(status + '. This rehearsal leaves game credits unchanged.')
      break
    }
    case 'pause':
      paused = !paused
      log(paused ? 'Dashboard checks paused.' : 'Dashboard checks resumed.')
      if (!paused) { refresh(true); return }
      tell('Refresh and practice interventions paused. Games remain available.')
      break
    case 'reset':
      return modal('Clear rehearsals?', `<p>This removes only this tab’s practice cases, intervention log, page checks and role holds. Your game stays intact.</p>
        <div class="actions">${btn('close', 'Keep session')}${btn('erase', 'Clear desk session', '', 'accent')}</div>`)
    case 'erase':
      run = DESK()
      dialog.close()
      tell('Cleared this dashboard’s practice session.')
      break
    default: return
  }
  render()
  if (cmd === 'hold') document.querySelector(`[data-do="hold"][data-id="${id}"]`)?.focus({ preventScroll: true })
}
function input(e) {
  const el = e.target, { field, key, id } = el.dataset
  if (!field || !data) return
  if (field === 'automatic') { automatic = el.checked; return }
  if (field === 'review' && Object.hasOwn(reviews, id)) {
    const item = run.reviews[id] ??= new Set()
    if (el.checked) item.add(Number(key))
    else item.delete(Number(key))
    $(`[data-count="${id}"]`).textContent = item.size + ' / ' + (reviews[id].length - 1)
    return
  }
  if (field === 'event' || field === 'auditFilter') run[field] = el.value
  else if (field === 'category') run.show = el.value
  else if (field === 'check' && Object.hasOwn(routes, id)) run.checked[id] = el.value
  else if (field === 'model' && Object.hasOwn(run.model, key)) {
    run.model[key] = el.type === 'checkbox' ? el.checked : Number(el.value)
    $('#group').hidden = !run.model.community
    $('#premium').hidden = run.model.tier < 50
    $('#split').innerHTML = distribution()
    return
  } else return
  render()
  const next = [...main.querySelectorAll('[data-field]')].find(x => x.dataset.field === field && x.dataset.id === id)
  next?.focus({ preventScroll: true })
}
if (!local) {
  $('body').innerHTML = '<main class="panel"><h1>Local access required</h1><p>Use the loopback development server to open the operator desk.</p></main>'
} else {
  $('nav').innerHTML = Object.entries(sections).map(([id, name], i) =>
    `<a href="#${id}"><span aria-hidden="true">0${i + 1}</span>${name}</a>`).join('')
  document.addEventListener('click', action)
  document.addEventListener('change', input)
  window.addEventListener('hashchange', navigate)
  window.addEventListener('storage', e => {
    if (Object.values(keys).includes(e.key)) tell('The game has changed. Refresh to see the latest local totals.')
  })
  setInterval(() => {
    if (automatic && !paused && !document.hidden && !dialog.open && document.activeElement?.tagName !== 'SELECT') refresh()
  }, 30000)
  navigate()
  refresh()
}
