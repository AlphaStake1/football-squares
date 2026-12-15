import {
  currentWeek, fixturesForWeek, getFixture, hash, includesTeam, nflTeams, playoffs,
  rounds, suggestedEntry, teamFor,
} from './season-fixtures.mjs'
import { conferences, formats, prizeTable, standings } from './season-standings.mjs'
import { fmt } from './pool.mjs'
import { approaches, ranges, recommendedTiers, kickoffStatus } from './season-discovery.mjs'
import { activities, blueBreakdown, earnedToday, progress, rewardsFor, temporarySeason, tiers } from './season-rewards.mjs'
import { patterns, periodResults } from './scoring.mjs'

const num = n => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const pad = n => String(n).padStart(2, '0')
const safe = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
const button = (action, label, cls = '', extra = '') =>
  `<button type="button" class="sn-btn ${cls}" data-sn="${action}" ${extra}>${label}</button>`
const opt = (id, name, current, disabled = false) =>
  `<option value="${id}" ${id === current ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${name}</option>`
const choice = (label, name, options) =>
  `<label class="sn-select"><span>${label}</span><select data-sn-field="${name}">${options}</select></label>`
const info = (key, title) => button('help-' + key, 'i', 'sn-info', `aria-label="${title}" title="${title}"`)
const press = active => `aria-pressed="${active}"`
const join = arr => arr.join('')
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
const weekly = n => n <= 18 ? 'Week ' + n : rounds[n - 19].name
const label = n => n <= 18 ? 'W' + n : ['WC', 'Div', 'Conf', 'Final'][n - 19]
const accessLabel = tier => tier ? num(tier) + ' credits per square' : 'Starter · Free'
const clubLabel = p => formats[p.type].name + ' · ' + conferences[p.conference].name
const brief = ({ away, home }) => away.abbr + ' at ' + home.abbr
const stamp = () => temporarySeason()
  ? '<p class="sn-alert" role="status">Storage is unavailable. Changes will last for this tab only.</p>' : ''
const mainTitle = (serial, title, copy, controls) => `<header class="sn-top">
  <div><div class="sn-label">${serial}</div><h1>${title}</h1><p>${copy}</p></div>
  <div class="sn-tools">${controls}</div>
  </header>${stamp()}`

const zone = 'America/New_York'
const formatDate = (kickoff, local = false, withTime = true) => {
  const opts = { weekday: 'short', month: 'short', day: 'numeric' }
  if (withTime) Object.assign(opts, { hour: 'numeric', minute: '2-digit' })
  if (!local) opts.timeZone = zone
  return new Date(kickoff).toLocaleString('en-US', opts)
}
const when = (f, local) => f.kickoff ? formatDate(f.kickoff, local) :
  f.window + (f.round ? ' · Practice' : ' · Time TBD')
const weekRange = n => {
  const games = fixturesForWeek(n)
  if (n >= 18) return games[0].window
  const dates = games.filter(g => g.kickoff).map(g => new Date(g.kickoff.slice(0, 10)))
  const month = date => date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
  const first = dates[0], last = dates.at(-1)
  return month(first) + ' ' + first.getUTCDate() + '–' +
    (month(first) === month(last) ? '' : month(last) + ' ') + last.getUTCDate()
}

export function weeklyPicks(state, ui) {
  const { week, reroll } = ui
  if (state.slots[week]) return state.slots[week]
  const list = fixturesForWeek(week)
  const favorite = teamFor(state.favorite)
  const rank = f => Number(ui.active.has(f.id) && ui.active.get(f.id).phase !== 'final') * 2 +
    Number(includesTeam(f, favorite)) * 4 + Number(!state.games.some(g => g.id === f.id))
  return [...list].sort((a, b) => rank(b) - rank(a) ||
    hash(a.id + ':' + reroll) - hash(b.id + ':' + reroll)).slice(0, 3).map(f => f.id)
}

function weekRail(week, state) {
  const visited = new Set(state.games.map(g => g.week))
  const car = (label, step) => button(step < 0 ? 'earlier' : 'later', label, 'sn-arrow',
    `aria-label="${step < 0 ? 'Previous' : 'Next'} round" ${[0,23].includes(week + step) ? 'disabled' : ''}`)
  return `<div class="sn-rail">
    ${car('‹', -1)}
    <div class="sn-weeks">${join(range(1, 22).map(n =>
      button('week-' + n, n < 19 ? n : label(n), 'sn-week' + (visited.has(n) ? ' sn-visited' : ''),
        press(n === week) + ` aria-label="${weekly(n)} · ${weekRange(n)}" title="${weekly(n)} · ${weekRange(n)}"`)))}</div>
    ${choice('Round', 'week', join(range(1, 22).map(n => opt(n, weekly(n) + ' · ' + weekRange(n), week))))}
    ${car('›', 1)}
  </div>`
}

function teamRow(team, seed, score) {
  return `<div class="sn-team"><b class="sn-patch" style="--patch:${team.color}">${team.abbr}</b>
    <strong>${team.name}</strong>${seed ? `<small>#${seed}</small>` : ''}
    ${score !== undefined ? `<span>${score}</span>` : ''}</div>`
}
function playButton(f, result, ui) {
  const current = ui.active.get(f.id)
  const action = current?.phase === 'final' ? 'Review' : current ? 'Resume' : result ? 'Replay' : 'Play'
  return button('play-' + f.id, action + ' ↗', result ? 'sn-outline' : 'sn-fill',
    `aria-label="${action} ${brief(f)}" title="${action} ${brief(f)}${result ? ' · rewards already recorded' : ''}"`)
}
function pinButton(f, selected) {
  const action = selected ? 'Unpin' : 'Pin'
  return button('pin-' + f.id, selected ? '− Unpin' : '+ Pin', 'sn-link',
    press(selected) + ` aria-label="${action} ${brief(f)}" title="${action} ${brief(f)}"`)
}
function ticket(id, ui, results, index, favorite) {
  if (!id) return `<div class="sn-empty">${button('jump-list', '+ Pin a matchup', 'sn-outline')}</div>`
  const f = getFixture(id), result = results.get(id), current = ui.active.get(id)
  const status = result ? 'Final · ' + num(result.green) + ' Green' :
    current ? current.picks + ' selected' : f.venue || 'Away / Home'
  const featured = includesTeam(f,favorite)
  return `<article class="sn-ticket${featured ? ' sn-favorite' : ''}">
    <div class="sn-line"><span class="sn-label">${featured ? '★ My city' : pad(index + 1) + ' / ' + (result ? 'Final' : weekly(f.week))}</span>
      ${pinButton(f, true)}</div>
    <div class="sn-when">${when(f, ui.local)}${f.kickoff ? cutoff(f) : ''}</div>
    ${teamRow(f.away, f.awaySeed, result?.away)}${teamRow(f.home, f.homeSeed, result?.home)}
    <div class="sn-line sn-stub"><span>${status}</span>${playButton(f, result, ui)}</div>
  </article>`
}
function dateList(state, ui, results, favorite, pinned) {
  const { week, filter } = ui
  const list = fixturesForWeek(week).filter(f => {
    if (filter === 'open') return !results.has(f.id)
    if (filter === 'played') return results.has(f.id)
    if (filter === 'active') return ui.active.has(f.id) && !results.has(f.id)
    if (filter === 'home') return includesTeam(f, favorite)
    return true
  })
  const filterOptions = [['all','All games'],['open','Unfinished'],['active','In progress'],['played','Finished']]
  if (favorite) filterOptions.push(['home',favorite.name])
  return `<section class="sn-panel" data-sn-area="list" tabindex="-1">
    <div class="sn-line"><h2>${weekly(week)} <span class="sn-sub">· ${list.length} ${list.length === 1 ? 'game' : 'games'}</span></h2>
      <div class="sn-tools">${choice('Filter', 'filter', join(filterOptions.map(([id, name]) => opt(id, name, filter))))}
      ${choice('Kickoff', 'local', opt('et','Eastern',ui.local ? '' : 'et') + opt('local','My time',ui.local ? 'local' : ''))}</div>
    </div>
    <p class="sn-note">All games use simulated scores. ${week > 18 ? 'Teams come from a simulated bracket.' :
      'Flex times can change. Dates for unassigned games use Eastern time.'}</p>
    <div class="sn-fixtures">${join(list.map(f => {
      const result = results.get(f.id), active = ui.active.get(f.id)
      const note = result ? `Final ${result.away}–${result.home}` : active ? 'In progress' :
        includesTeam(f, favorite) ? '★ My city' : ''
      return `<div class="sn-row">
        <div class="sn-time">${when(f, ui.local)}${f.kickoff && Date.parse(f.kickoff)>Date.now() ? cutoff(f) : ''}${f.venue ? `<small>${f.venue}</small>` : ''}</div>
        <div class="sn-vs"><strong>${f.away.name}</strong> at <strong>${f.home.name}</strong>${note ? `<small>${note}</small>` : ''}</div>
        <div class="sn-tools">${pinButton(f, pinned.includes(f.id))}${playButton(f, result, ui)}</div>
      </div>`
    })) || '<p class="sn-zero">No games match this filter. Choose All games or try another week.</p>'}</div>
  </section>`
}

function bracket() {
  const { seeds, games } = playoffs()
  return `<details class="sn-panel sn-drawer"><summary>See the simulated playoff bracket</summary>
    <p>Four division winners and three wild cards per side. We break equal records by score differential, then city code. Top seeds skip the first round. Later matchups reveal earlier winners.</p>
    <div class="sn-bracket">${join(['A', 'N'].map(side => `<div>
      <h3>Side ${side} · Seeds</h3>
      ${join(seeds[side].map(({ team, wins }, i) => `<p>${i+1}. ${team.name} · ${wins}–${17-wins}</p>`))}</div>`))}
    ${join(rounds.map(({week, name, factor}, i) => `<div>
      <h3>${name}</h3>${join(games[i].map(f => `<p>${brief(f)}</p>`))}
      ${button('week-' + week, '×' + factor + ' Green ↗', 'sn-link')}</div>`))}
    </div></details>`
}

export function calendar(state, ui) {
  const { week } = ui
  const games = fixturesForWeek(week)
  const results = new Map(state.games.map(g => [g.id, g]))
  const favorite = teamFor(state.favorite)
  const bye = favorite && !games.some(f => includesTeam(f, favorite)) && week <= 18
  const slots = weeklyPicks(state, ui)
  const completed = state.games.filter(g => g.week === week).length
  const shared = rewardsFor(state).vip
  const n = Math.min(games.length, 3)
  const tierOptions = join([...tiers.keys()].map(tier => opt(tier,
    accessLabel(tier) + (tier >= 100 ? ' · VIP' : ''), state.tier, tier >= 100 && !shared)))
  return mainTitle('2026 / Game calendar', weekly(week) + ' · ' + weekRange(week),
    week < 21 ? 'Pin up to three matchups. Make your own picks in each board.' : 'Choose your squares and simulate this playoff round.',
    button('favorite', favorite ? '★ ' + favorite.name : 'Choose home city', 'sn-outline',
      favorite ? `style="border-color:${favorite.color};color:${favorite.color}"` : '') +
    (favorite ? button('city',favorite.abbr + ' schedule','sn-link') : '') +
    button('current', 'Current round', 'sn-link') + info('calendar', 'How the calendar works')) +
    weekRail(week, state) + `<section class="sn-feature" style="--sn-city:${favorite?.color || 'var(--violet)'}">
      <div class="sn-line"><h2>My lineup</h2><div class="sn-tools">
      ${button('quick', 'Quick pick', 'sn-outline', 'title="Refresh the lineup with your city and unfinished games first"')}
      ${button('tiers','Compare tiers','sn-outline','title="Use the tiered Quick Pick assistant"')}
      ${choice('New boards', 'tier', tierOptions)}</div></div>
      <p class="sn-note">${bye ? favorite.name + ' has a bye. ' : ''}${completed} complete · ${ui.local ? 'Local' : 'Eastern'} time · ${week <= 20 ?
        (completed >= 3 ? 'Weekly bonus earned' : 'Finish three for +' + (shared ? 750 : 500) + ' Blue and +25 Orange') :
        '×' + rounds[week - 19].factor + ' Green'}</p>
      <div class="sn-tickets sn-count-${n}">${join(range(0, n-1).map(i => ticket(slots[i], ui, results, i, favorite)))}</div>
      <div class="sn-line sn-under"><span>${shared ? 'VIP · Up to 10 on credit boards.' : 'Up to 5 per board.'} Starter picks are free. Each matchup has its own squares.</span>
      ${button('go-season', shared ? 'View my pass ↗' : 'Unlock VIP free ↗', 'sn-link')}</div>
    </section>` + (week > 18 ? bracket() : '') + dateList(state, ui, results, favorite, slots) +
    `<div class="sn-line sn-source"><span>Schedule snapshot · Dec 14, 2026 · 24 kickoffs pending · All scores simulated</span>
    ${button('go-rewards', 'My rewards ↗', 'sn-link')}</div>`
}

function conferencePass(pass, active = false) {
  const league = conferences[pass.conference]
  return `<div class="sn-pass">
    <div class="sn-pass-art">
      <div class="sn-label">2026 · ${formats[pass.type].name}</div>
      <strong>${league.name}<br>Conference</strong>
      <div class="sn-line"><span>${league.tier} · ${pass.count} ${pass.count === 1 ? 'seat' : 'seats'}</span>
      <span>W${pad(pass.joined)} – Final</span></div>
    </div>
    <div class="sn-pass-stub"><span>${active ? 'Issued' : 'Preview'}</span><strong>VIP</strong>
      <div class="sn-bars"></div><span>26-${pass.type[0].toUpperCase()}${pass.conference+1}</span></div>
  </div>`
}

function ladderText() {
  return `<details class="sn-drawer sn-panel"><summary>Scoring, catch-up and trophy rules</summary>
    <h3>One automatic square per game</h3>
    <p>Each seat gets one of 100 different squares before each game. All 100 seats score the same four patterns each period. An exact hit earns 45% of the pool, reversed digits 30%, both digits shifted by five 15%, and the reversed shift 10%. Wrap at 10. Matches can stack.</p>
    <p>Q1, Q3 and overtime each distribute 200 Green. Q2 and Q4 distribute 250 each. Wild cards multiply that pool by 1.5, divisionals by 2, conference games by 3.5 and the final by 5.</p>
    <h3>Joining late</h3>
    <p>We multiply missed games by the simulated field’s 40th percentile of Green per game, capped at the 85th percentile and rounded down. The half season starts fresh at Week 10. No missed full-season weeks carry over.</p>
    <h3>Top 21 finishers</h3>
    <p>Green determines rank. More matching patterns break ties, followed by a seeded draw. Your seat earns its final place’s trophy points after the last game. The trophy scale is a keepsake only. It cannot change board credits or personal rewards.</p>
  </details>`
}

function prizeList(conference) {
  const prizes = prizeTable(conferences[conference].size)
  return `<details class="sn-drawer sn-panel"><summary>Top 21 · Trophy points by finish</summary>
    <div class="sn-track">${join([[1, '1st'],[2, '2nd'],[3, '3rd'],[4, '4th–7th'],[8, '8th–14th'],[15, '15th–21st']].map(([n, name]) =>
      `<div><span>${name}</span><strong>${num(prizes[n-1])}</strong></div>`))}</div>
      <p>Projected until the final. Each seat ranks independently. These points have no cash value.</p></details>`
}

function enrollment(ui) {
  const { type, count, joined, conference } = ui
  const { first, last } = formats[type]
  const start = suggestedEntry()
  const suggested = start >= first && start <= last
  const selectWeek = choice('Starting week', 'joined',
    join(range(first, last).map(w => opt(w, weekly(w) + (w === start ? ' · Suggested' : ''), joined))))
  const selectCount = type === 'full' ? '' : choice('Seats', 'count',
    join(range(1, 5).map(n => opt(n, n, count))))
  const played = range(first, joined-1).reduce((total, week) => total + fixturesForWeek(week).length, 0)
  return `<div class="sn-enroll">
    <section class="sn-panel">
      <h2>Choose your conference</h2>
      <p>Each field has 100 seats. The tier changes trophy points, with equal chances for every seat.</p>
      <div class="sn-conferences">${join(conferences.map((c, i) =>
        button('conf-' + i, `<span class="sn-award" aria-hidden="true">${pad(i+1)}</span>
          <span><strong>${c.name}</strong><small>${c.tier}</small></span>
          <span>${num(prizeTable(c.size)[0])} <small>1st place</small></span>`,
          'sn-conference', press(i === conference))))}</div>
    </section>
    <section class="sn-panel sn-side">
      ${conferencePass(ui)}
      <div class="sn-line"><h2>Choose your start</h2>${info('entry', 'How starting weeks work')}</div>
      <p>${type === 'full' ? 'One seat. Enter from Week 1 to 10.' : 'Up to five seats. Enter from Week 10 to 15.'}
        ${suggested ? 'Use the suggested week or pick another for practice.' : 'Replay an entry window at any time.'}</p>
      <div class="sn-tools">${selectWeek}${selectCount}</div>
      <p class="sn-note">${played ? `Catch-up applies to ${played} missed games.` : 'No catch-up needed.'}
        You can simulate through the final at your own pace. This private season draws its own results as you advance. Weekly boards use separate draws.</p>
      ${button('review-pass', 'Review free pass →', 'sn-fill sn-wide')}
      <p class="sn-note">Includes VIP boards and 1.5× on all Blue awards. Saved only on this device.</p>
    </section>
  </div>${prizeList(conference)}${ladderText()}`
}

function boardTable(pass, standingsData, ui) {
  const { field, mine } = standingsData
  const settled = pass.through === 22
  const page = ui.page, offset = page * 10
  return `<section class="sn-panel" data-sn-area="table" tabindex="-1">
    <div class="sn-line"><h2>Conference standings</h2>${button('my-rank', 'Find my best seat', 'sn-link')}</div>
    <p>${pass.version === 3 ? 'Local season' : 'Legacy season'} · ${100 - pass.count} simulated opponents · ${pass.through >= pass.joined ? 'Through ' + weekly(pass.through) :
      'Before ' + weekly(pass.joined)} · ${settled ? 'Final trophy points' : 'Projected trophy points'}</p>
    <p class="sn-note">${standingsData.games || standingsData.missed ? 'Select a seat for its ranking history.' : 'Simulate a week to reveal rankings and projections.'}</p>
    <table class="sn-table"><thead><tr><th scope="col">Rank</th><th scope="col">Seat</th>
      <th scope="col">Green</th><th scope="col">Hits</th><th scope="col">Trophy</th></tr></thead>
    <tbody>${join(field.slice(offset, offset + 10).map(row => `<tr class="${row.mine ? 'sn-mine' : ''}">
      <td>${row.history.length ? row.rank : '–'}</td><th scope="row">${button('rank-'+row.seat,
        row.mine ? 'You · ' + (row.seat+1) : row.label,'sn-link sn-rank',row.history.length ? '' : 'disabled')}</th>
      <td>${num(row.green)}</td><td>${row.hits}</td><td>${row.prize && row.history.length ? num(row.prize) : '–'}</td></tr>`))}</tbody></table>
    <div class="sn-line sn-turn">
    ${button('page-' + (page-1), '‹ Back', 'sn-outline', page === 0 ? 'disabled' : '')}
    <span>${page+1} / 10</span>
    ${button('page-' + (page+1), 'Next ›', 'sn-outline', page === 9 ? 'disabled' : '')}
    </div>
    ${mine.length > 1 ? `<p>My seats · ${join(mine.map(row =>
      button('page-' + Math.floor((row.rank - 1) / 10), (row.seat+1) + ' at #' + row.rank, 'sn-link')))}</p>` : ''}
  </section>`
}
function receiptList(pass, data, ui) {
  if (!data.games) return `<section class="sn-panel"><h2>Assigned squares</h2>
    <p>Simulate your first week to see your square, the final score and Green for each game.</p></section>`
  const seat = ui.seat
  const weeks = choice('Round', 'receipt',
    join(range(pass.joined, pass.through).map(n => opt(n, weekly(n), ui.receipt))))
  const seats = pass.count > 1 ? choice('Seat', 'seat',
    join(range(0, pass.count - 1).map(n => opt(n, n+1, seat)))) : ''
  return `<section class="sn-panel" data-sn-area="receipts" tabindex="-1">
    <div class="sn-line"><h2>Assigned squares</h2>
      <div class="sn-tools">${weeks}${seats}</div></div>
    <p>${weekly(ui.receipt)} · +${num(data.mine.find(row => row.seat === seat).last)} Green. Open a game to check each period.</p>
    <div class="sn-receipts">${join(data.receipts.map(({fixture, home, away, entries}) => {
      const entry = entries[seat]
      return button('receipt-' + fixture.id, `<strong>${fixture.away.abbr} ${away} · ${fixture.home.abbr} ${home}</strong>
        <span>Square ${pad(entry.square+1)}</span><span>+${num(entry.green)} ↗</span>`, 'sn-game-line')
    }))}</div></section>`
}

function campaign(pass, ui) {
  const data = standings(pass, ui.receipt)
  const best = data.mine[0]
  const next = pass.through + 1
  const finished = next > 22
  const visible = data.games || data.missed
  return `<div class="sn-enroll">
    <div class="sn-side">
      ${conferencePass(pass, true)}
      <section class="sn-panel">
        <div class="sn-line"><h2>${finished ? 'Final result' : 'Your season'}</h2>${info('season', 'How season passes work')}</div>
        <p>${pass.count > 1 ? 'Best seat · ' + (best.seat + 1) + ' · ' : ''}${data.games} games simulated</p>
        <div class="sn-track">
          <div><span>Rank</span><strong>${visible ? '#' + best.rank : '—'}</strong></div>
          <div><span>Green</span><strong>${num(best.green)}</strong></div>
          <div><span>${finished ? 'Trophy' : 'Projected'}</span><strong>${visible ? num(best.prize) : '—'}</strong></div>
        </div>
        ${data.missed ? `<p class="sn-note">Includes ${num(data.baseline)} catch-up Green for ${data.missed} missed games.</p>` : ''}
        ${finished ? `<p>All rounds complete. Browse assigned squares below or play your own board.</p>${button('go-schedule','Pick a matchup →','sn-fill')}` :
          `<div class="sn-sim">${choice('Simulate through', 'advance',
            join(range(next, 22).map(n => opt(n, weekly(n), ui.through))))}
            ${button('advance', 'Simulate →', 'sn-fill')}</div>
          <p class="sn-note">All seats play automatically. You can revisit results, but the simulation cannot rewind. Manual boards still earn personal points separately.</p>`}
      </section>
    </div>
    ${boardTable(pass, data, ui)}
  </div>
  ${receiptList(pass, data, ui)}${prizeList(pass.conference)}${ladderText()}`
}

export function season(state, ui) {
  const pass = state.passes[ui.type]
  return mainTitle('Season pass / 2026', pass ? conferences[pass.conference].name + ' Conference' : 'Claim your season pass',
    'Get an automatic square in every game. Race a simulated field to finish in the top 21.',
    button('go-schedule','Play a board ↗','sn-link') + info('season','How season passes work')) +
    `<div class="sn-options">${join(Object.entries(formats).map(([id, def]) =>
      button('format-' + id, def.name + (state.passes[id] ? ' ✓' : ''), 'sn-outline', press(id === ui.type))))}</div>` +
    (pass ? campaign(pass, ui) : enrollment(ui))
}

function rewardDetails(vip) {
  function example(tier,picks) {
    const value = !vip && (tier>=100 || picks===10) ? 'VIP' : num(blueBreakdown({tier,picks,vip}).total)
    return value+(picks===10 && !tier?'*':'')
  }
  return `<details class="sn-drawer sn-panel"><summary>Board tiers and Blue points</summary>
    <p>Starter boards earn base Blue on your first three per week. After that you can keep playing for Green and weekly goals. Each extra square adds 25% of base Blue. VIP multiplies all Blue, including bonuses, by 1.5. Round play points down. These figures use your current status.</p>
    <table class="sn-table"><thead><tr><th>Tier</th><th>1 pick</th><th>5 picks</th><th>10 picks</th></tr></thead>
    <tbody>${join([...tiers.keys()].map(tier => `<tr><th scope="row">${tier ? num(tier) + ' cr' : 'Starter'}</th>
      ${join([1,5,10].map(picks=>`<td>${example(tier,picks)}</td>`))}</tr>`))}</tbody></table>
    <p>* Only VIP players in invite rooms can make ten Starter picks, and the host must allow ten. Free scheduled boards allow up to five. Quick play allows three.</p>
    <p>Each draw counts once. Quick play and verified invite rooms count as Starter boards in the current round, with regular Green points. The matchup and credit tier in a room affect its prizes separately.</p>
  </details>`
}
function weeklyMission(label, done, benefit) {
  return `<div class="sn-mission"><span>${label}</span><strong>${done ? '✓ Earned' : benefit}</strong></div>`
}

export function rewards(state, ui) {
  const { blue, orange, green, vip } = rewardsFor(state)
  const { longest, weeks } = progress(state.games)
  const weeklyGames = state.games.filter(g => g.week === ui.week).length
  const completed = state.games.slice(-8).reverse()
  const copy = vip ? 'VIP active · 1.5× all Blue · All board tiers open' : 'Join a free pass to unlock VIP, a 1.5× Blue boost and 100 Orange.'
  return mainTitle('Player rewards / 2026', 'Your points', copy,
    button('go-season', vip ? 'Season standings ↗' : 'Get a free pass →', 'sn-fill') + info('points','How points work')) +
    `<div class="sn-balances">
      ${join([['Blue',blue,'Playing boards'],['Orange',orange,'Community & goals'],['Green',green,'Matching score patterns']].map(([kind, value, note]) =>
        `<div class="sn-balance sn-${kind.toLowerCase()}">
          <div class="sn-line"><span class="sn-label">${kind}</span>${info(kind.toLowerCase(), kind + ' scoring')}</div>
          <strong>${num(value)}</strong><span>${note}</span>
        </div>`))}
    </div>
    <div class="sn-enroll">
      <section class="sn-panel">
        <div class="sn-line"><h2>Weekly goals</h2>${choice('Round', 'week',
          join(range(1, 22).map(n => opt(n, weekly(n), ui.week))))}</div>
        <p>${weeklyGames} boards finished · ${weeks} of 18 regular weeks played</p>
        ${weeklyMission('Finish three boards', weeklyGames >= 3, vip ? '+750 Blue · +25 Orange' : '+500 Blue · +25 Orange')}
        ${weeklyMission('Finish four boards', weeklyGames >= 4, '+40 Orange')}
        ${weeklyMission('Four straight weeks', longest >= 4, '+40 Orange')}
        ${weeklyMission('Play all 18 weeks', weeks === 18, vip ? '+7,500 Blue' : '+5,000 Blue')}
        <p class="sn-note">Best run · ${longest} weeks. Each block of four consecutive regular weeks earns the streak bonus. Unscheduled games count toward the current round.</p>
        ${button('go-schedule','Browse matchups →','sn-fill')}
      </section>
      <section class="sn-panel"><h2>Daily activities</h2>
        <p>Earn Orange once per activity per UTC day. Repeating the same event earns no extra points.</p>
        ${join(Object.entries(activities).map(([kind, { name, value, view }]) =>
          `<div class="sn-mission">${button('go-'+view, name + ' ↗', 'sn-link')}
          <strong>${earnedToday(state, kind) ? '✓ Earned' : '+' + value}</strong></div>`))}
        <p class="sn-note">Finish a board together for another 5 Orange per extra player, up to 15 per board.</p>
      </section>
    </div>
    ${rewardDetails(vip)}${completed.length ? `<section class="sn-panel">
      <h2>Recent boards</h2><p>Select a result for the breakdown. Each matchup earns points once.</p>
      <table class="sn-table"><thead><tr><th>Game</th><th>Blue</th><th>Orange</th><th>Green</th></tr></thead>
      <tbody>${join(completed.map(g => {
        const f = getFixture(g.id)
        return `<tr><th scope="row">${button('reward-'+g.id,label(g.week) + ' · ' + (f ? brief(f) : 'Practice'),'sn-link sn-rank')}</th>
          <td>${num(g.blue)}</td><td>${num(g.orange)}</td><td>${num(g.green)}</td></tr>`
      }))}</tbody></table></section>` : ''}
    <p class="sn-note">Saved on this device. Practice points have no cash value. Conference standings track assigned squares separately.</p>`
}

const topics = {
  calendar: ['Build your week', 'Use Quick pick to fill three spots or pin any game. A new pin replaces the last one if all three spots are taken. Unpinning never deletes a board. Play your matchups in any order. Compare tiers to see practice fill and popularity. Cutoffs are one hour before scheduled kickoff. They do not limit simulations. A finished matchup earns points only once.'],
  entry: ['When can I start?', 'The suggested entry moves forward one hour before the first Thursday kickoff, or the first game if there is no Thursday game. This is a practice league, so you can replay an earlier entry window even after it closes.'],
  season: ['How your pass works', 'Select a conference and starting week. Review your pass, then simulate one week or several at once. We draw a new square for each game. Check Assigned squares for the score, your numbers and points. You get one full-season seat and up to five half-season seats on this device.'],
  points: ['Three ways to earn', 'Blue tracks your board play. Orange rewards streaks and community activities. Green comes from matching score patterns. Every balance is local. A season pass unlocks VIP access for free.'],
  blue: ['Blue points', 'Finish up to three free Starter boards per week for 100 base Blue each. Credit tiers have different base values. More squares and a free VIP pass boost that amount. Open Board tiers below for the full table.'],
  orange: ['Orange points', 'Reach weekly goals, complete daily activities or finish a group board. Every extra participant adds 5 Orange, up to 15. Activating your first season pass adds 100 once.'],
  green: ['Green points', 'Match the last digit of each score at the end of a period. Home is the column and away the row. Also check reversed digits, both digits shifted by five, and the reversed shift. Matching patterns stack. Your season pass uses a separate automatic square.'],
}
export function helpTopic(key) {
  const [title, copy] = topics[key]
  return [title, `<p>${copy}</p><div class="sn-tools">${button('ask-' + key, 'Ask Coach ↗','sn-link')}
    ${button('close', 'Got it', 'sn-fill')}</div>`]
}

export function reviewPass(ui) {
  return ['Confirm your pass', `${conferencePass(ui)}
    <p>${clubLabel(ui)} · ${ui.count} ${ui.count === 1 ? 'seat' : 'seats'} starting Week ${ui.joined}.</p>
    <p>Choose carefully. The conference, seat count and start week are fixed once you join. No purchase or credits required.</p>
    <div class="sn-tools">${button('close','Edit choices','sn-link')}${button('enroll','Join free','sn-fill')}</div>`]
}

export function favoriteDialog(favorite, nearby = [], status = '') {
  const options = opt('', 'No preference', favorite) + join(nflTeams.map(t => opt(t.abbr, t.name + ' · ' + t.abbr, favorite)))
  return ['Choose a home city', `<p>Quick pick will favor this city, even on the road. Saved on this device.</p>
    ${choice('Favorite city', 'favorite', options)}
    <details class="sn-drawer" ${status || nearby.length ? 'open' : ''}><summary>Suggest a city near me</summary>
      <p>Optional. Your browser may request permission. This game compares coordinates on your device without saving or sending them. Only a city you choose is saved.</p>
      ${button('locate','Use location once','sn-outline', status === 'Checking…' ? 'disabled' : '')}
      <div aria-live="polite"><p>${status}</p>
        ${join(nearby.map(t => button('nearest-' + t.abbr, t.name + ' · ' + t.abbr,'sn-link')))}</div>
    </details>
    <div class="sn-tools">${button('close','Cancel','sn-link')}${button('save-favorite','Save city','sn-fill')}</div>`]
}

export function receiptDialog(pass, ui, id) {
  const data = standings(pass, ui.receipt)
  const receipt = data.receipts.find(r => r.fixture.id === id)
  if (!receipt) return null
  const { fixture, entries, game } = receipt
  const { square, green } = entries[ui.seat]
  const col = game.homeDigits[square % 10], row = game.awayDigits[Math.floor(square / 10)]
  const rows = periodResults(game, fixture.round).map(p => {
    const matched = p.hits.filter(h => h.index === square)
    return `<tr><th>${p.period}</th><td>${p.away}–${p.home}</td>
      <td>${matched.map(h => patterns[h.type]).join(', ') || '—'}</td>
      <td>${num(matched.reduce((n,h) => n + h.green, 0))}</td></tr>`
  })
  return [brief(fixture), `<p>Seat ${ui.seat+1} · Square ${pad(square+1)} · ${num(green)} Green</p>
    <p>Away row ${row} · Home column ${col}</p>
    <table class="sn-table"><thead><tr><th>End</th><th>Score</th><th>Hit</th><th>Green</th></tr></thead>
    <tbody>${join(rows)}</tbody></table>
    <p class="sn-note">Simulated scores, away first. Each pattern can score on the same square. ${pass.version === 3 ? 'This result belongs to your pass only.' : 'Legacy pass · Original season simulation.'}</p>
    ${button('close','Done','sn-fill')}`]
}

export function displayDialog(dialog, [title, html]) {
  dialog.innerHTML = `<div class="sn-dial-body"><div class="sn-line"><h2 id="sn-dial-title">${safe(title)}</h2>
    ${button('close', '×', 'sn-x', 'aria-label="Close"')}</div>${html}</div>`
  if (!dialog.open) dialog.showModal()
}


function cutoff(f) {
  return `<span class="sn-countdown" data-sn-time="${f.id}">${kickoffStatus(f)}</span>`
}

export function tierDialog(state,ui) {
  const vip = rewardsFor(state).vip
  const game = getFixture(ui.game)
  const choices = recommendedTiers(game,[...tiers.keys()],ui.range,ui.approach,vip)
  const shown = ui.allTiers ? choices : choices.slice(0,2)
  const selection = choice('Matchup','game',join(fixturesForWeek(ui.week).map(f=>opt(f.id,brief(f),ui.game))))
  const bands = choice('Tier range','range',join(ranges.map(([name],i)=>opt(i,name,ui.range))))
  const style = choice('Preference','approach',join(approaches.map((name,i)=>opt(i,name,ui.approach))))
  const inPlay = ui.active.get(game.id)
  const locked = state.games.some(g=>g.id===game.id) || Boolean(inPlay && (inPlay.phase!=='picking' || inPlay.picks))
  return ['Find a board tier',`<p>Rank new boards by simulated popularity and your preference. Every tier uses free practice credits.</p>
    ${selection}<div class="sn-pair">${bands}${style}</div>
    <div class="sn-note">${when(game,ui.local)}${game.kickoff ? (ui.local ? ' local' : ' ET') : ''}${cutoff(game)}</div>
    ${locked ? '<p class="sn-alert">Open a draft to change its tier before locking. Locked entries keep their tier and finished games replay free.</p>' : ''}
    <div class="sn-recommendations">${join(shown.map(({ tier, rules, available, interest, before, fill, forecast, normal, overtime, limit },i)=>
      `<section class="sn-tier">
        <div class="sn-line"><h3>${num(tier)} credits <span class="sn-sub">per square</span></h3>
          <b class="sn-label">${!available ? 'VIP only' : !i ? 'Top match' : 'Up to ' + limit + ' picks'}</b></div>
        <div class="sn-line sn-note"><span>Sample fill ${before}/100 · ${100-before} open</span>
          <span>Popularity ${interest}/100</span></div>
        <progress max="100" value="${before}" aria-label="Simulated seats filled">${before}%</progress>
        <div class="sn-line"><span>${fmt(forecast.playerPool)} player pool</span>
          ${available ? btnTier(tier,locked) : button('go-season','Get VIP free ↗','sn-link')}</div>
        <details class="sn-detail"><summary>Quarter split and fill rule</summary>
          <p>After lock, the practice crowd fills ${fill}/100, including your picks. Minimum ${rules.min}. The house covers ${fmt(forecast.guarantee)} credits.</p>
          <p>Q1 ${fmt(normal[0])} · Q2 ${fmt(normal[1])} · Q3 ${fmt(normal[2])} · Q4 ${fmt(normal[3])}.</p>
          <p>In overtime, Q4 gets ${fmt(overtime[3])} and OT gets ${fmt(overtime[4])}. VIP direct winners get a 5% boost from the house.</p>
        </details>
      </section>`))}</div>
    ${choices.length>2 ? button('moretiers',ui.allTiers ? 'Show best two' : 'Show all ' + choices.length + ' tiers','sn-outline') : ''}
    <p class="sn-note">The waiting crowd is a simulation. You choose squares first. Settings apply to new boards. The reference cutoff is one hour before published kickoff. Practice stays open.</p>
    ${button('starter','Use free Starter boards','sn-link')}`]
}

const btnTier = (tier,locked) => button('tier-'+tier,'Use ' + num(tier),'sn-fill',locked ? 'disabled' : '')

export function rankDialog(pass, seat) {
  const data = standings(pass)
  const row = data.field.find(row=>row.seat===seat)
  if (!row) return null
  const trend = row.change ? (row.change>0 ? 'Up ' : 'Down ') + Math.abs(row.change) + ' places' :
    row.history.length>1 ? 'Rank held' : 'First position'
  const gap = data.field[20].green - row.green
  const finalized = pass.through===22
  const title = row.mine ? 'Your seat · ' + (seat+1) : row.label
  return [title,`<div class="sn-track">
      <div><span>Rank</span><strong>#${row.rank}</strong></div>
      <div><span>Green</span><strong>${num(row.green)}</strong></div>
      <div><span>Hits</span><strong>${row.hits}</strong></div>
    </div><p>${trend} · ${finalized ? 'Final' : 'Projected'} trophy points ${num(row.prize)}.</p>
    <p class="sn-note">${row.rank <= 21 ? 'Inside the top 21.' : gap ? num(gap) + ' Green behind 21st place.' :
      'Tied on Green with 21st place.'} Ties use total hits, then a seeded draw.</p>
    <table class="sn-table"><thead><tr><th>Round</th><th>Hits</th><th>Earned</th><th>Total</th><th>Rank</th></tr></thead>
      <tbody>${join([...row.history].reverse().map(point=>`<tr>
        <th scope="row">${point.baseline?'Catch-up':label(point.week)}</th><td>${point.matches}</td>
        <td>${num(point.earned)}</td><td>${num(point.total)}</td><td>#${point.rank}</td>
      </tr>`))}</tbody></table>
      ${button('close','Done','sn-fill')}`]
}

export function rewardDialog(game) {
  const f = getFixture(game.id)
  const base = game.blue-game.weekBonus-game.seasonBonus
  return [f ? brief(f) : 'Practice board', `<p>${weekly(game.week)} · ${accessLabel(game.tier)} · ${game.picks} ${game.picks===1?'square':'s'}</p>
    <p>Simulated final · ${game.away} away to ${game.home} home.</p>
    <div>
      ${weeklyMission('Play and extra squares',false,'+'+num(base)+' Blue')}
      ${weeklyMission('Three-board bonus',false,'+'+num(game.weekBonus)+' Blue')}
      ${weeklyMission('Perfect season',false,'+'+num(game.seasonBonus)+' Blue')}
      ${weeklyMission('Total Blue',false,num(game.blue))}
      ${weeklyMission('Orange',false,num(game.orange))}
      ${weeklyMission('Green',false,num(game.green))}
    </div>
    <p class="sn-note">${game.vip?'All Blue includes your 1.5× VIP multiplier.':'Standard Blue rates applied.'}
      ${!base && !game.tier?'The three-Starter weekly limit was reached.':''}</p>
    ${button('close','Done','sn-fill')}`]
}

export function cityDialog(state,ui) {
  const team = teamFor(state.favorite)
  if (!team) return null
  const results = new Map(state.games.map(g => [g.id,g]))
  const games = range(1,18).map(n => fixturesForWeek(n).find(f=>includesTeam(f,team)))
  const complete = games.filter(f=>f && results.has(f.id)).length
  return [team.name + ' · 2026',`<p>${complete} of 17 regular games complete. Choose a matchup to pin it. Times are ${ui.local ? 'local' : 'Eastern'}.</p>
    <div class="sn-city" style="--sn-city:${team.color}">${join(games.map((f,i)=>{
      if (!f) return `<p class="sn-note">Week ${i+1} · Bye</p>`
      const home = f.home.abbr === team.abbr
      const score = results.get(f.id)
      const opponent = (home ? 'vs ' + f.away.name : 'at ' + f.home.name)
      const end = score ? 'Sim final · ' + score.away + '–' + score.home + ' away–home' : when(f,ui.local)
      return button('follow-'+f.id,`<span>W${pad(f.week)}</span><span>${opponent}<small>${end}</small></span><span>↗</span>`,
        'sn-city-row',press(f.week===ui.week))
    }))}</div>`]
}
