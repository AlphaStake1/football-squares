import { bonusPoolContribution, fmt, estimate, terms, tiers } from './pool.mjs'
import { announcements, reactions, colors, boosts, roomCalls } from './room-options.mjs'
import { alerts, goals, groups, stages, preview, balance, roomSummary, hostStats, allowance, seatCap, personalCap, openSeats, maxFill } from './community-data.mjs'
import { fixturesForWeek, getFixture, rounds } from './season-fixtures.mjs'
import { markerHTML } from './studio-atoms.mjs'
import { publicMarker } from './studio-store.mjs'
import { hostStyles, hostTip, playExamples, roomStage } from './community-coach.mjs'
import { rankSeats } from './community-standings.mjs'

export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')
const btn = (action, text, cls = '', extra = '') =>
  `<button type="button" class="cm-btn ${cls}" data-cm="${action}" ${extra}>${text}</button>`
const press = state => `aria-pressed="${Boolean(state)}"`
const disabled = state => state ? 'disabled' : ''
const join = array => array.join('')
const options = (items, value) => join(items.map(i => {
  const [key,label] = Array.isArray(i) ? i : [i,i]
  return `<option value="${escape(key)}" ${key === value ? 'selected' : ''}>${escape(label)}</option>`
}))
const field = (key, label, opts, value, extra = '') => `<label class="cm-field">
  <span>${label}</span><select data-cm-field="${key}" ${extra}>${options(opts,value)}</select></label>`
const toggle = (key, label, checked) => `<label class="cm-toggle">
  <input type="checkbox" data-cm-field="${key}" ${checked ? 'checked' : ''}>${label}</label>`
const input = (key, label, value, length, placeholder = '') => `<label class="cm-field">
  <span>${label}</span><input type="text" spellcheck="false" data-cm-field="${key}"
  autocomplete="off" maxlength="${length}" value="${escape(value)}" placeholder="${placeholder}"></label>`
const info = (topic, text) => btn('info-' + topic, 'i', 'cm-info', `aria-label="${text}" title="${text}"`)
const economics = (text, amount) => `<div class="cm-item"><span>${text}</span><strong>${amount}</strong></div>`
const timeLabel = ms => new Date(ms).toLocaleString('en-US', {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
export const countdown = expiry => {
  const seconds = Math.max(0, Math.ceil((expiry-Date.now())/1000))
  if (!seconds) return 'Expired'
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(x => String(x).padStart(2, '0')).join(':') + ' left'
}
const expiry = time => `<span title="Expires ${timeLabel(time)}" data-cm-time="${time}">${countdown(time)}</span>`
const roomPalette = ['#5545b8', '#a84026', '#185e7b', '#80530e']
const roomColor = name => roomPalette[colors.indexOf(name)] || roomPalette[0]
const matchup = pair => pair.away.name + ' at ' + pair.home.name
const roomPair = (ctx, room) => getFixture(room.fixture) || ctx.teams[room.match]
const caps = Array.from({length:10},(_,i)=>i+1)
const tierOptions = tiers.map(tier => [tier, tier.toLocaleString('en-US') + ' per square'])
const selection = n => n === 1 ? '1 square' : n + ' squares'
const vacancy = n => n === 1 ? '1 seat open' : n + ' seats open'
const square = i => String(i+1).padStart(2, '0')
const passText = 'VIP-only rooms require a free season pass for every player.'
const callNames = {home:'Home',tie:'Tie',away:'Away',pass:'Pass'}
const callRules = 'After the digits appear, everyone must call or pass before each quarter. ' +
  'Predict who scores more points that quarter. Q4 includes overtime. Choices lock when sealed and appear after play. ' +
  'Correct calls break direct-hit ties only. No extra credits, XP or points.'
const callInfo = () => info('calls','Quarter call rules')
const policies = `<p class="cm-note">Practice only. Use a nickname and keep personal details out of room titles.
  Players see nicknames, public markers, picks and reactions. Links grant admission before kickoff.
  Rooms expire after 24 hours. Hosts can close them sooner.</p>`

function who(ctx) {
  const { name, marker, showMarker } = ctx.form
  return `${input('name','Your nickname',name,16,'Up to 16 characters')}
    ${marker ? `<div class="cm-mark">${markerHTML(marker,34)}${toggle('showMarker','Show my public marker',showMarker)}</div>` :
    '<p class="cm-note">Private art stays on this device. Your squares will use numbers.</p>'}`
}
const sheet = (r, split) => r.coverage && !split.ready ?
  '<p class="cm-note">Need '+(r.min-split.paid/(100*r.tier))+' more for the full pool. No entry is charged below the minimum.</p>' :
  `<div class="cm-meter" aria-hidden="true">
  <span style="flex:${r.players}"></span><span style="flex:${r.host}"></span><span style="flex:${r.house}"></span>
  ${r.reserved ? `<span style="flex:${r.reserved}"></span>` : ''}</div>
  ${economics('Period prizes · ' + r.players + '%', fmt(split.playerPool))}
  ${economics('Host · ' + r.host + '%', fmt(split.host))}
  ${economics('House · ' + r.house + '%', fmt(split.house))}
  ${r.coverage ? economics('House covers '+split.guarantee/(r.tier*100)+' squares',fmt(split.guarantee)) +
    economics('House left after coverage',fmt(split.houseAfterCover)) : ''}
  ${r.reserved ? economics('VIP reserve · ' + r.reserved + '%', fmt(split.reserved)) : ''}
  ${r.vip && !r.reserved ? '<p class="cm-note">VIP direct hits add 3% of that prize from the house share.</p>' : ''}`

function projected(ctx) {
  const { form } = ctx
  const split = preview(form)
  return `<div class="cm-sticker" style="--room:${roomColor(form.color)}">
      <span class="cm-kicker">Projected room pool</span><strong>${split.ready ? fmt(split.gross) : 'Waiting'}</strong>
      <span>Practice credits · ${split.real} player + ${split.crowd} simulated squares</span></div>
    ${sheet(split.rules,split)}
    <div class="cm-pair">
      ${field('count','Players',Array.from({length:(form.seats || 20)-1},(_,i)=>i+2),form.count,disabled(form.seats===2))}
      ${field('real','Player squares',Array.from({length:maxFill(form)-form.count+1},(_,i)=>i+form.count),form.real)}
    </div>
    ${form.cap > 5 && !split.rules.vipOnly ? field('vipCount','VIP seats in example',
      Array.from({length:form.count+1},(_,i)=>i),form.vipCount) : ''}
    ${toggle('allCheered','Everyone cheers',form.allCheered)}
    ${economics('Extra per player', '+' + fmt(split.bonus) + ' credits')}
    <p class="cm-note">${split.ready ? 'This meets the '+split.rules.min+'-square minimum.' : 'Below '+split.rules.min+'. Add picks or a simulated crowd.'}
      ${split.rules.coverage ? 'At cutoff, the House covers up to two squares. The full pool stays at 1,000. If a House square wins, its entire prize goes into the bonus pool for occasional payouts.' : ''}
      Estimates change with participation. No game credits have a cash value.</p>`
}

const weekOptions = [[0,'Quick matchups'], ...Array.from({length:18},(_,i)=>[i+1,'Week '+(i+1)]),
  ...rounds.map(r=>[r.week,r.name+' · Simulated'])]
export function setup(ctx) {
  const { form, vip, enabled } = ctx
  const pairs = form.week ? fixturesForWeek(form.week) : ctx.teams
  const menu = pairs.map((pair,i)=>[form.week ? pair.id : i, matchup(pair)])
  const premium = form.tier >= 50
  const impossible = form.boost === boosts[2] && form.cap < 5
  const showUpgrade = premium && form.vipOnly && !vip
  const friend = form.kind==='friend', daily = form.kind==='daily'
  const modes = [['group','Group'],['friend','One friend']]
  if (ctx.preset?.kind==='daily') modes.push(['daily','Private Daily'])
  return `<div class="cm-cols">
    <section class="cm-panel">
      <div class="cm-line"><h2>Set up a board</h2>${info('host','How to start a room')}</div>
      ${enabled ? `<div class="cm-modes" role="group" aria-label="Room format">
        ${join(modes.map(([key,label])=>btn('mode-'+key,label,'cm-plain',press(form.kind===key))))}
        </div>
        ${friend ? '<p class="cm-note">Invite one friend. The second seat closes the room to new players. Both of you play a fresh draw.</p>' :
          daily ? '<p class="cm-note">Invite your group to today’s matchup. This private draw is separate from the solo Daily and every other room.</p>' : ''}` : ''}
      <p>${friend ? '2' : '2–20'} players · ${Math.max(5000, form.tier * form.cap).toLocaleString('en-US')} room credits per player</p>
      ${enabled ? `<div class="cm-pair">${input('title','Room title',form.title,28,'No personal details')}
      ${who(ctx)}</div>` : ''}
      <div class="cm-pair">
        ${field('week','Schedule',weekOptions,form.week,disabled(daily))}
        ${field(form.week ? 'fixture' : 'match','Matchup',menu,form.week ? form.fixture : form.match,disabled(daily))}
        ${field('tier','Practice credits',tierOptions,form.tier)}
        ${field('color','Room color',colors,form.color)}
      </div>
      <div class="cm-pair">
        ${field('cap','Limit per player',caps,form.cap)}
        ${field('boost','Simulated crowd',friend ? boosts.slice(0,2) : boosts,form.boost)}
      </div>
      <p class="cm-note">${capCopy(form.cap)} ${crowdCopy(form.boost,form.cap,terms(form.tier,true,form.vipOnly))}</p>
      ${impossible ? '<p class="cm-warning">For Players only, set a limit of at least five or choose a simulated crowd.</p>' : ''}
      ${premium ? toggle('vipOnly','VIP members only',form.vipOnly) : ''}
      ${showUpgrade ? `<p>${passText} ${btn('go-season','Get a pass ↗','cm-link')}</p>` : ''}
      ${enabled ? `<div class="cm-agreement">
        <div class="cm-line">${toggle('calls','Play with sealed quarter calls',form.calls)}${callInfo()}</div>
        <p class="cm-note">${form.calls ? callRules : 'Optional tiebreak. Every player agrees to call or pass four times.'}</p>
        </div>${policies}
        ${btn('create','Open a private room →','cm-main cm-wide',disabled(showUpgrade || impossible))}` :
        `<p class="cm-warning">Private links are unavailable on this site. Try the calculator, then start a separate Game night on one device.</p>
         <button type="button" class="cm-btn cm-main" data-action="party">Play on one device →</button>`}
    </section>
    <div class="cm-stack">
      <section class="cm-panel">
        <div class="cm-line"><h2>Practice calculator</h2>${info('split','How prizes are divided')}</div>
        ${projected(ctx)}
      </section>
      ${ctx.prefs.trained ? '' : `<div class="cm-callout"><h3>First time leading a board?</h3>
        <p>Learn the rules, try three scenarios and save your host preferences.</p>
        ${btn('tab-training','Start host training ↗','cm-link')}</div>`}
    </div>
  </div>`
}

function capCopy(cap = 5) {
  return cap <= 5 ? 'Each player can pick up to ' + selection(cap) + '.' :
    'Up to five picks per player, or ' + cap + ' with a free VIP pass.'
}
function ownership(r) {
  const count = 100-r.fill
  const assigned = !count ? 'Full board' : r.fill<r.rules.min ? (r.rules.min-r.fill)+' more needed' :
    r.rules.coverage ? count+' House-covered' : count+' held in reserve'
  return r.real+' player picks · '+r.crowd+' simulated · '+assigned
}
function crowdCopy(boost, cap, rules) {
  if (boost === boosts[1]) return 'Full stands fills every unclaimed square with a simulated player.'
  const details = rules.coverage ? ' At cutoff the House covers up to two remaining squares.' : ' Any remaining positions are held in reserve.'
  if (boost === boosts[2]) return 'Players only needs '+rules.min+' picks. At least '+Math.ceil(rules.min/cap)+' people must participate at this cap.'+details
  return 'Standard adds simulated players to reach '+rules.min+' squares.'+details
}

function roomList(ctx) {
  const saved = roomSummary()
  return `<section class="cm-panel">
    <h2>My rooms</h2><p>Only rooms joined in this browser appear here. Room access expires 24 hours after creation.</p>
    ${join(saved.map(room => `<div class="cm-room-link"><div><h3>${escape(room.title)}</h3>
      <span>${room.isHost ? 'Host' : 'Guest'} · ${expiry(room.expires)}</span></div>
      ${btn('open-' + room.id, 'Resume ↗','cm-plain')}</div>`)) || '<p>No open rooms on this device yet.</p>'}
    <div class="cm-tools">${btn('paste','Paste invite link','cm-main')}${btn('tab-create','Host a room','cm-link')}</div>
  </section>`
}

export const questions = [
  ['Who can enter before kickoff?', ['Only your contacts', 'Anyone holding the current link'], 1,
    'Send it privately. Renew the invitation if it reaches someone unintended.'],
  ['One guest is new to the rules. What should you do?', ['Explain the split and wait for ready signals', 'Begin while they are choosing'], 0,
    'Everyone needs a square and must mark themselves ready. You need two or more players.'],
  ['A guest disrupts the group before kickoff. What should you do?', ['Post their personal details', 'Remove them and renew the link'], 1,
    'Protect privacy. Removal renews the invitation. Send the replacement privately to trusted guests.'],
]
function training(ctx) {
  const { prefs } = ctx
  return `<div class="cm-cols"><section class="cm-panel">
    <h2>Community board leader</h2>
    <p>Set a goal, practice moderating and choose how to welcome guests. This local host profile is optional and free.</p>
    ${field('stage','Hosting experience',stages,prefs.stage)}
    ${field('group','My community',groups,prefs.group)}
    ${field('goal','My main goal',goals,prefs.goal)}
    ${btn('save-prefs','Save profile','cm-plain')}
    <h3>Before sending a link</h3>
    <p>Agree on a meeting time. Share the entry tier, the simulated crowd setting and the host share. Invite people privately, never in bulk.</p>
    <h3>At kickoff</h3>
    <p>Check readiness, answer questions, then lock the board. Advance one quarter at a time. Leave time to cheer, especially before the final.</p>
    <div class="cm-tools">${btn('ask','Talk to OC Phil ↗','cm-link')}
      ${btn('tab-settings','Try host coaching styles','cm-plain')}</div>
  </section><section class="cm-panel">
    <h2>Host assessment</h2><p>Answer three questions to complete training.</p>
    ${join(questions.map(([q,answers,correct,note], i) => `<fieldset class="cm-question">
      <legend>${i+1}. ${q}</legend>${join(answers.map((answer,j) =>
      `<label class="cm-toggle"><input type="radio" data-cm-field="quiz-${i}" name="cm-q${i}" value="${j}"
        ${ctx.answers[i]===j?'checked':''}>${answer}</label>`))}
      ${ctx.checked ? `<p class="cm-note">${ctx.answers[i]===correct?'Correct. ':'Try again. '}${note}</p>` : ''}
      </fieldset>`))}
    ${btn('grade','Check answers','cm-main')}
    ${prefs.trained ? '<p class="cm-earned">✓ Host training complete on this device</p>' : ''}
  </section></div>`
}

function coaching(ctx) {
  const room = ctx.room
  const stage = room ? roomStage(room) : ctx.example
  const tip = hostTip(ctx.prefs.tone,stage)
  const message = tip ? `<div data-cm-tip role="status"><span class="cm-kicker">${escape(tip.title)}</span>
      <p>${escape(tip.text)}</p></div>` : '<p data-cm-tip role="status">Coaching tips are off.</p>'
  if (!room) return `<section class="cm-callout cm-stack">
      <h3>Host coach</h3>
      <p>Practice leading a room. Your coaching style stays in this browser. Guests only see the preset announcements you post.</p>
      <div class="cm-pair">${field('pref-tone','Coaching style',hostStyles,ctx.prefs.tone)}
        ${field('coach-example','Preview a moment',playExamples,stage)}</div>
      ${message}
    </section>`
  return `<details class="cm-log cm-callout" data-cm-drawer="coach">
    <summary>Host coach · ${escape(tip?.name || 'Off')}</summary>
    <div class="cm-stack">
      ${message}
      ${tip?.notice ? btn('use-notice','Select “' + escape(tip.notice) + '”','cm-plain') : ''}
      ${field('room-tone','Coaching style',hostStyles,ctx.prefs.tone)}
      <p class="cm-note">Saved only in this browser.${room.turn===4 ? '' : ' Review the announcement below before posting it.'}</p>
    </div>
  </details>`
}

function settings(ctx) {
  const { prefs } = ctx
  return `<section class="cm-panel"><h2>Host settings</h2>
    <p>${ctx.enabled ? 'Use these defaults when you create your next room. A room’s entry tier is fixed once created.' :
      'Save calculator defaults and practice your host coaching style on this browser. Game night has its own rules.'}</p>
    <div class="cm-pair">
      ${field('pref-tier','Default tier',tierOptions,prefs.tier)}
      ${field('pref-color','Color',colors,prefs.color)}
      ${field('pref-cap','Limit per player',caps,prefs.cap)}
      ${field('pref-boost','Crowd',boosts,prefs.boost)}
    </div>
    ${coaching(ctx)}
    ${ctx.enabled ? `<h3>In-room notices</h3><p>Show a short update in the game when the room changes. No push or email notifications.</p>
    ${join(Object.entries(alerts).map(([key,name])=>toggle('pref-'+key,name,prefs[key])))}` : ''}
    ${btn('save-prefs','Save settings','cm-main')}
    ${btn('go-privacy','Privacy notice ↗','cm-link')}
  </section>`
}

function analytics() {
  const stats = hostStats()
  const n = stats.finished
  const open = roomSummary().filter(s=>s.isHost).length
  return `<section class="cm-panel">
    <h2>Hosting record</h2>
    <p>Verified finals you viewed as host in this browser. Totals count player seats, so returning friends count on each new board.</p>
    <div class="cm-stats">
      ${economics('Saved host rooms',open)}
      ${economics('Boards finished',n)}
      ${economics('Player seats',stats.players)}
      ${economics('Player picks',stats.squares)}
      ${economics('Simulated picks',stats.crowd)}
      ${economics('Mean player fill',n ? (stats.squares/n).toFixed(1)+'%' : '—')}
      ${economics('Room host credits',fmt(stats.host))}
      ${economics('Group bonuses for you',fmt(stats.group))}
      ${economics('House hits added to the bonus pool',fmt(stats.bonusPool))}
    </div>
    <p>${n ? 'Ask OC Phil for ideas to reach the next participation bonus.' :
      'Host a board, play through the final and check the result to start your record.'}</p>
    <div class="cm-tools">${btn('tab-create','Set up a board →','cm-main')}${btn('ask','Ask OC Phil ↗','cm-link')}</div>
  </section>`
}

export function dashboard(ctx) {
  const panels = { create:[ctx.enabled ? 'Create' : 'Calculator',setup],
    ...(ctx.enabled ? {rooms:['My rooms',roomList], analytics:['Record',analytics]} : {}),
    training:['Training',training], settings:['Settings',settings] }
  const panel = Object.hasOwn(panels,ctx.panel) ? ctx.panel : 'create'
  const tabs = `<div class="cm-tabs">${join(Object.entries(panels).map(([id,[name]]) =>
    btn('tab-'+id,name,'cm-plain',press(panel===id))))}</div>`
  return `<header class="cm-top">
    <div><div class="cm-kicker">Community / ${ctx.enabled ? 'Invite only' : 'Practice'}</div>
    <h1>${ctx.enabled ? 'Host desk' : 'Board calculator'}</h1>
    <p>${ctx.enabled ? 'Pick the matchup, share a private link and lead four quarters.' :
      'Try a room setup and see how the practice pool changes.'}</p></div>
    <div class="cm-tools">${ctx.enabled ? btn('paste','Join by link','cm-main') : ''}
      <button type="button" class="cm-plain" data-go="series">Try multiple boards</button>
      ${btn('ask','Ask OC Phil ↗','cm-link')}</div></header>
    ${tabs}${panels[panel][1](ctx)}`
}

export function joinView(ctx) {
  const r = ctx.preview
  const slots = openSeats(r)
  const vipNeeded = r.rules.vipOnly && !ctx.vip
  return `<div class="cm-cols"><section class="cm-panel">
    <div class="cm-kicker">Guest invitation · ${expiry(r.expires)}</div>
    <h1 tabindex="-1" data-cm-heading>${escape(r.title)}</h1><h2>${escape(matchup(roomPair(ctx,r)))}</h2>
    <p>${r.count} playing · ${vacancy(slots)} · ${r.rules.tier} practice credits per square</p>
    <p>${r.seats===2 ? 'One host and one guest. ' : ''}${crowdCopy(r.boost, r.cap, r.rules)} This matchup uses a new simulated draw.</p>
    ${r.calls ? `<div class="cm-agreement">
      <div class="cm-line"><strong>Sealed quarter calls</strong>${callInfo()}</div>
      <p class="cm-note">${callRules}</p>
      ${slots && !vipNeeded ? toggle('acceptCalls','I agree to call or pass before each quarter.',ctx.form.acceptCalls) : ''}
      </div>` : ''}
    ${slots ? who(ctx) : ''}${policies}
    ${!slots ? `<p class="cm-warning" role="status">Room full. ${r.seats===2 ? 'Both seats are taken.' : 'Every player needs a square. Check again if someone releases a spot.'}</p>
      ${btn('retry','Check for a seat','cm-main')}` :
      vipNeeded ? `<p class="cm-warning">${passText} Reopen your invitation after activating a pass.</p>
      ${btn('go-season','Get a free pass ↗','cm-main')}` :
      btn('join','Join this room →','cm-main',disabled(r.calls && !ctx.form.acceptCalls))}
    ${btn('go-host','Back to host desk','cm-link')}
  </section><section class="cm-panel">
    <h2>Your room credits</h2>
    <p>You start with ${allowance(r).toLocaleString('en-US')} credits for this room only. ${capCopy(r.cap)} The group bonus goes to your local practice wallet after the final.</p>
    ${economics('Current fill',r.fill + ' / 100')}
    ${economics('Simulated squares',r.crowd)}
    ${sheet(r.rules,estimate(r.rules, r.fill))}
    ${btn('info-split','Explain the split','cm-link')}
  </section></div>`
}

// The room projection has already disclosed these quarter results. Never
// predict a future period or infer a prize from a simulated seat.
export function roomStandings(r) {
  const rows = r.locked && r.calls ? r.callState.standings :
    rankSeats(r.players, r.locked ? (r.quarters || []).slice(0,r.turn) : [])
  return rows.map(row=>({...row,
    prize:r.locked && r.turn===4 ? r.statement?.totals?.[row.seat] ?? null : null,
  }))
}

function callRecap(r) {
  const last = r.callState.results.at(-1)
  if (!last) return ''
  const mine = last.choices[r.me]
  const result = mine==='pass' ? 'You passed.' :
    mine===last.winner ? 'You called it!' : 'Your call was ' + callNames[mine] + '.'
  return `<p class="cm-last-call"><strong>Q${r.turn}${r.quarters.at(-1)?.regulation ? ' + OT' : ''} points
    · ${last.home}–${last.away} · ${callNames[last.winner]}</strong> · ${result}</p>`
}

function callHistory(r) {
  const {results} = r.callState
  if (!results.length) return ''
  return `<details class="cm-history" data-cm-drawer="calls"><summary>Review quarter calls</summary>
    <p class="cm-note">Quarter points show Home first. A check marks a correct call. A dash means the player left without calling.</p>
    <table aria-label="Revealed calls by player">
      <thead><tr><th scope="col">Player</th>${join(results.map((q,i)=>
        `<th scope="col">Q${i+1}${r.quarters[i].regulation ? ' + OT' : ''}<br>${q.home}–${q.away}</th>`))}</tr></thead>
      <tbody><tr><th scope="row">Winner</th>${join(results.map(q=>`<td>${callNames[q.winner]}</td>`))}</tr>
        ${join(r.players.map((p,seat)=>`<tr ${seat===r.me ? 'class="cm-mine"' : ''}>
          <th scope="row">${p.left ? 'Seat '+(seat+1) : escape(p.name)}${seat===r.me ? ' · You' : ''}</th>
          ${join(results.map(q=>{
            const choice = q.choices[seat]
            const name = callNames[choice] || '–'
            return choice===q.winner ? `<td class="cm-right" aria-label="${name}, correct">${name} ✓</td>` : `<td>${name}</td>`
          }))}</tr>`))}
      </tbody>
    </table>
  </details>`
}

function rankings(r) {
  const final = r.turn===4
  const rows = roomStandings(r)
  return `<section class="cm-panel cm-ranks" aria-label="Room standings">
    <div class="cm-line"><h2 tabindex="-1" data-cm-heading="standings">Standings</h2>
      ${info('ranks','How room standings work')}</div>
    <p class="cm-note">${!r.turn ? 'Ranks appear after the first quarter.' :
      r.calls ? 'Direct hits first. Correct calls break ties. Equal totals share a rank.' :
      'Ranked by direct hits. Equal hits share a rank.'}${final ? ' Room prizes only.' : ''}</p>
    ${final && r.calls ? callRecap(r) : ''}
    <table aria-label="Direct hits by player">
      <thead><tr><th scope="col">Rank</th><th scope="col">Player</th>
        <th scope="col">Hits</th>${final ? '<th scope="col">Prize</th>' : ''}</tr></thead>
      <tbody>${join(rows.map(row=>{
        const p = r.players[row.seat]
        const mine = row.seat===r.me
        const marker = publicMarker(p.marker)
        return `<tr ${mine ? 'class="cm-mine"' : ''}>
          <td aria-label="${row.rank ? (row.tied ? 'Tied for rank ' : 'Rank ') + row.rank : 'Pending'}">${row.rank ? (row.tied ? 'T' : '') + row.rank : '–'}</td>
          <th scope="row"><div class="cm-member">
            ${marker ? markerHTML(marker,28) : '<span class="cm-seat">'+(row.seat+1)+'</span>'}
            <div><strong>${escape(p.name)}${mine ? ' · You' : ''}</strong>
              <span>Seat ${row.seat+1}${row.seat===0 ? ' · Host' : ''}${p.vip ? ' · VIP' : ''} · ${selection(p.picks.length)}</span>
              ${r.calls ? `<span class="cm-call-count">${row.correct} correct ${row.correct===1 ? 'call' : 'calls'}${final ? '' :
                p.left ? ' · Left' : ' · Q' + (r.turn+1) + (r.callState.submitted[row.seat] ? ' sealed' : ' pending')}</span>` : ''}
              ${row.wins.length ? '<span class="cm-wins">'+row.wins.join(' · ')+'</span>' : ''}
              ${p.cheer ? '<span class="cm-quote">'+escape(p.cheer)+'</span>' : ''}
            </div></div></th>
          <td>${row.hits}</td>${final ? '<td>'+ (row.prize===null ? '–' : fmt(row.prize))+'</td>' : ''}
        </tr>`
      }))}</tbody>
    </table>
    ${r.calls ? callHistory(r) : ''}
    <p class="cm-note">${ownership(r)}</p>
  </section>`
}

function roster(ctx) {
  const r = ctx.room
  if (r.locked) return rankings(r)
  return `<section class="cm-panel">
    <div class="cm-line"><h2 tabindex="-1" data-cm-heading="standings">Players · ${r.players.length}</h2>
      <strong class="cm-kicker">${vacancy(openSeats(r))}</strong></div>
    <p class="cm-note">We hold one square for each player. Standings appear after kickoff.</p>
    <p>${ownership(r)}</p>
    <ul class="cm-roster">${join(r.players.map((p,i) => {
      const icon = publicMarker(p.marker)
      return `<li><div class="cm-member">
        ${icon ? markerHTML(icon,34) : `<span class="cm-seat">${i+1}</span>`}
        <div><strong>${escape(p.name)}${i===r.me ? ' · You' : ''}</strong>
          <span>Seat ${i+1} · ${i===0 ? 'Host · ' : ''}${p.vip ? 'VIP · ' : ''}${p.ready ? 'Ready' : selection(p.picks.length) + ' · Editing'}</span>
          ${p.cheer ? `<span class="cm-quote">${escape(p.cheer)}</span>` : ''}</div>
      </div>
      ${r.me===0 && i>0 ? btn('remove-' + i,'Remove','cm-link cm-danger',
        `aria-label="Remove ${escape(p.name)}"`) : ''}</li>`
    }))}</ul>
  </section>`
}

function social(r) {
  return `<section class="cm-panel">
      <div class="cm-line"><h2 tabindex="-1" data-cm-heading="cheer">Cheer for your group</h2>
        ${info('bonus','How group bonuses work')}</div>
      <div class="cm-tools cm-cheer">${join(reactions.map((phrase,i)=>
        btn('cheer-'+i,escape(phrase),'cm-plain',press(r.players[r.me].cheer===phrase))))}</div>
      <p class="cm-note">${r.players.filter(p=>p.cheer).length} of ${r.players.length} cheered.
        ${r.players.some(p=>p.left && !p.cheer) ? 'A player left before cheering. The group keeps its base bonus.' :
          'Everyone cheering adds 10 extra practice credits each.'}</p>
  </section>`
}

function lead(ctx) {
  const r = ctx.room
  const canChange = !r.players.some(p => p.ready)
  return `<section class="cm-panel">
    <div class="cm-line"><h2 tabindex="-1" data-cm-heading="host">Host controls</h2>${info('host','Leading the group')}</div>
    ${!r.locked ? `<div class="cm-tools">${openSeats(r) ? btn('invite','Invite friends','cm-main') : '<strong>Room full</strong>'}
      ${btn('rotate','Renew link','cm-link')}</div>
      ${field('boostRoom','Crowd',r.cap < 5 || r.seats===2 ? boosts.slice(0,2) : boosts,r.boost,disabled(!canChange))}
      <p class="cm-note">${canChange ? crowdCopy(r.boost,r.cap,r.rules) : 'Ask everyone to edit their picks before changing the crowd.'}</p>` : ''}
    ${coaching(ctx)}
    ${field('notice','Announcement',announcements,ctx.notice)}
    <div class="cm-tools">${btn('announce','Announce','cm-plain')}
      ${btn('ask','Ask OC Phil ↗','cm-link')}</div>
    <p class="cm-note">Only members see notices. ${r.locked ? 'New joins are closed.' :
      'Renewing the link invalidates the old one. Current players stay in the room.'}</p>
  </section>`
}

function activity(ctx) {
  const r = ctx.room
  return `<details class="cm-panel cm-log" data-cm-drawer="events"><summary>Activity · Latest ${r.events.length}</summary>
    <ol>${join(r.events.map(e => `<li><strong>${escape(r.players.find(p=>p.id===e.who)?.name || '')}</strong> ${escape(e.event)}</li>`))}</ol>
  </details>`
}

function controls(r, reviewLineup) {
  const mine = r.players[r.me]
  const ready = r.players.filter(p=>p.ready).length
  const limit = seatCap(r)
  const canLock = r.count >= 2 && ready===r.count && r.fill >= r.rules.min
  const tip = r.count<2 ? 'Invite at least one more player.' :
    r.fill < r.rules.min ? 'Need '+r.rules.min+' player picks. Close at cutoff to cancel without a draw or charge.' :
    ready!==r.count ? 'Everyone must be ready.' :
    r.me===0 ? 'Lock to reveal digits.' : 'Waiting for the host to lock.'
  return `<section class="cm-panel cm-controls">
    <div class="cm-line"><h2>My picks · ${mine.picks.length}/${limit}</h2>
      <span>${fmt(allowance(r)*100 - mine.picks.length*r.rules.tier*100)} room credits left</span></div>
    <p>${mine.picks.length ? 'Squares ' + mine.picks.map(square).join(' · ') : 'Choose up to ' + selection(limit) + ' or use Quick pick.'}</p>
    ${limit < personalCap(r) ? `<p class="cm-note">Your limit is now ${selection(limit)}. One square is reserved for each player still choosing.</p>` : ''}
    <div class="cm-tools">${mine.ready ?
      btn('unready','Edit picks','cm-plain') :
      btn('ready','Ready' + (mine.picks.length ? ' · ' + (mine.picks.length*r.rules.tier).toLocaleString('en-US') + ' cr' : ''),'cm-main',disabled(!mine.picks.length)) +
      btn('quick','Quick pick','cm-plain',disabled(mine.picks.length>=limit || r.real===100)) +
      btn('clear','Clear','cm-link',disabled(!mine.picks.length))}
      ${r.me===0 && mine.ready ? btn('lock','Lock board →','cm-main',disabled(!canLock)) : ''}</div>
    <p class="cm-note">${ready}/${r.count} ready · ${tip}</p>
    <p class="cm-note">All 100 player picks confirmed? The draw starts immediately. Otherwise the host sets the cutoff by locking.</p>
    ${reviewLineup && r.me===0 ? `<div class="cm-warning cm-review" role="alert">
      The room changed before kickoff. Review the players, picks and crowd before trying again.
      ${btn('jump-standings','Review players','cm-link')}</div>` : ''}
    ${r.calls ? '<p class="cm-note">Quarter calls on · Call or pass before each quarter. Correct calls break ties.</p>' : ''}
  </section>`
}

function callControls(r,pair,ctx) {
  const {mine,submitted} = r.callState
  const active = r.players.filter(p=>!p.left).length
  const n = submitted.filter(Boolean).length
  const ready = n===active
  const turn = 'Q' + (r.turn+1)
  const title = mine ? 'Your ' + turn + ' response · ' + callNames[mine] :
    'Who scores more in ' + turn + '?'
  const helper = mine ? ready ?
    r.me===0 ? 'All responses are in. Play to reveal the calls.' : 'All responses are in. Waiting for the host.' :
    'Waiting for the other players. Check standings to see who’s ready.' :
    'Count this quarter only.' + (r.turn===3 ? ' Include any overtime.' : '') + ' A sealed response is final.'
  return `<section class="cm-panel cm-decide" aria-labelledby="cm-call-title">
    ${callRecap(r)}
    <div class="cm-line"><h2 tabindex="-1" id="cm-call-title" data-cm-heading="calls">${title}</h2>${callInfo()}</div>
    <p class="cm-note">${helper}</p>
    ${mine ? '' : `<div class="cm-options" role="group" aria-labelledby="cm-call-title">
      ${join(roomCalls.map(value=>{
        const side = pair[value]
        const label = callNames[value] + (side ? '<small>' + escape(side.abbr) + '</small>' : '')
        return btn('call-'+value,label,'cm-plain',press(ctx.choice===value))
      }))}</div>`}
    <div class="cm-line"><span>${n} of ${active} sealed</span>
      ${!mine ? btn('seal',ctx.choice ? 'Seal ' + callNames[ctx.choice] : 'Seal response','cm-main',disabled(!ctx.choice)) :
        r.me===0 ? btn('advance','Play '+turn+' →','cm-next',disabled(!ready)) : ''}
    </div>
  </section>`
}

function scoring(r, pair, ctx) {
  const selected = r.quarters?.[ctx.quarter] || r.quarters?.at(-1)
  const q = ctx.regulation && selected?.regulation ? { ...selected.regulation, headline:'Regulation tie' } : selected
  const phase = !r.locked ? 'Picking' : ctx.quarter >= 0 ? selected?.regulation && !ctx.regulation ? 'Review OT' : 'Review Q' + (ctx.quarter+1) :
    r.turn===4 ? 'Final' : r.turn ? 'End of Q'+r.turn : 'Kickoff'
  const block = (team, score, side) => `<div><span>${side} · ${escape(team.abbr)}</span>
    <strong>${escape(team.name)}</strong><b>${score ?? 0}</b></div>`
  const pending = r.locked && r.turn<4
  const seat = q ? r.players.findIndex(p=>p.picks.includes(q.index)) : -1
  const note = q ? 'Square ' + square(q.index) + ' · ' +
    (seat>=0 ? (seat===r.me ? 'You hit!' : escape(r.players[seat].name)) : escape(q.headline)) :
    r.rules.tier + ' cr per square · ' + (r.rules.vipOnly ? 'VIP only' : 'All members')
  return `<section class="cm-score" aria-label="Room scoreboard" tabindex="-1" data-cm-heading="score">
    <div class="cm-line"><span class="cm-kicker">${phase}${q?.regulation && ctx.quarter<0?' · OT':''}</span><span>Practice simulation</span></div>
    <div class="cm-scoreboard">${block(pair.home,q?.home,'Home')}${block(pair.away,q?.away,'Away')}</div>
    <div class="cm-score-actions">
      ${q ? `<div class="cm-tools">
      ${join(r.quarters.map((period,i) => btn('quarter-'+i,'Q'+(i+1),'cm-q',
        press(period===selected && (!period.regulation || ctx.regulation))) +
        (period.regulation ? btn('overtime','OT','cm-q',press(period===selected && !ctx.regulation)) : '')))}</div>` : ''}
      <p>${note}</p>
      ${pending && !r.calls ? r.me===0 ? btn('advance','Play Q' + (r.turn+1) + ' →','cm-next') :
        `<strong>Waiting for Q${r.turn+1}</strong>` : ''}
    </div>
    ${r.turn===3 && !r.players[r.me].cheer ? '<p>Last chance to cheer before the final.</p>' : ''}
  </section>`
}

function result(r, ctx) {
  const { statement:s } = r
  const amounts = balance(r)
  const owner = row => !row.winner ? (r.rules.coverage ? 'House · bonus pool' : 'Reserve') : row.winner.crowd ? 'Simulated crowd' :
    escape(r.players[row.winner.seat].name)
  return `<section class="cm-panel cm-recap">
    <div class="cm-line"><h2 tabindex="-1" data-cm-heading="final">Final statement</h2>${info('split','Explain the split')}</div>
    <div class="cm-stats">
      ${economics('Room balance',fmt(amounts.remaining))}
      ${economics(ctx.paymentFailed ? 'Pending group bonus' : 'Extra group bonus','+' + fmt(amounts.wallet))}
    </div>
    <div class="cm-ledger">
      ${economics('Starting balance',fmt(amounts.start))}
      ${economics('Entry','−' + fmt(amounts.entry))}
      ${economics('My prizes','+' + fmt(amounts.winnings))}
      ${r.me===0 ? economics('My host share','+'+fmt(amounts.host)) : ''}
    </div>
    ${ctx.paymentFailed ? `<div class="cm-warning" data-cm-pending>
      <p>The draw verified. ${ctx.paymentFailed==='changed' ?
        'This wallet changed in another tab. Reopen the saved room in the tab with the latest wallet.' :
        'The bonus is still pending. Allow site storage or free space without deleting game data, then try again.'}
        Keep this room open until the bonus is saved.</p>
      ${btn('retry-bonus','Retry bonus','cm-plain')}</div>` :
      ctx.verified ? '<p>The draw verified. Only the group bonus goes to your practice wallet, once per room.</p>' +
        '<p class="cm-note">Finishing also earns season points, including 5 Orange per teammate, up to 15.</p>' :
      ctx.verified===false ? '<p>The draw could not be verified. No transfer requested. Refresh to check again.</p>' :
        '<p>Checking the draw before transferring the group bonus.</p>'}
    <p class="cm-note">Room credits have no cash value.</p>
    <details data-cm-drawer="periods"><summary>Prizes by period · ${s.lines.length} results</summary>
      <div class="cm-statement">${join(s.lines.map(line => `<div>
      <strong>${line.period} · ${line.home}–${line.away}</strong>
      <span>#${square(line.index)} · ${owner(line)}</span><strong>${fmt(r.rules.coverage && !line.winner ? line.base : line.total)}</strong>
      ${line.bonus || line.shared ? `<small>Includes ${fmt(line.bonus)} VIP and ${fmt(line.shared)} redistributed.</small>` : ''}
      </div>`))}</div>
    </details>
    <details data-cm-drawer="settlement"><summary>Where the pool went</summary>
      ${economics('All player awards',fmt(s.totals.reduce((a,b)=>a+b,0)))}
      ${economics('Simulated crowd',fmt(s.crowd))}
      ${economics('Host',fmt(s.host))}${economics('House',fmt(s.house))}
      ${r.rules.coverage ? economics('Bonus pool contribution',fmt(bonusPoolContribution(r.rules,s))) : economics('Unallocated carry',fmt(s.carry))}
      ${economics('Total',fmt(s.gross))}
      <p class="cm-note">${r.rules.coverage ?
        'The House contributed '+fmt(s.guarantee)+' of its share and kept '+fmt(s.houseAfterCover)+' after coverage. Each House hit funds occasional bonus payouts. Players and simulated crowd seats receive no share of those hits.' :
        fmt(s.dead)+' reserve credits were divided at the final. See split rules for details.'}</p>
    </details>
    <div class="cm-tools">${btn('proof','Review draw','cm-link')}${btn('go-host','Return to host desk','cm-plain')}</div>
  </section>`
}

export function coachRoom(ctx) {
  const { key, invite, secret, callState, ...r } = ctx.room
  const { home, away } = roomPair(ctx, r)
  const game = {
    phase: !r.locked ? 'picking' : r.turn===4 ? 'final' : 'playing',
    picks:r.players[r.me].picks, homeDigits:r.homeDigits || [], awayDigits:r.awayDigits || [], quarters:r.quarters || [],
  }
  return { ...r, game, match:{home,away} }
}

export function roomPage(ctx) {
  const r = ctx.room
  const { game, match:pair } = coachRoom(ctx)
  const focus = game.quarters[ctx.quarter] || game.quarters.at(-1) || null
  const grid = ctx.grid({game,home:pair.home,away:pair.away,players:r.players,me:r.me,cursor:ctx.cursor,focus,locked:r.locked,coveredPicks:r.coveredPicks,reserveLabel:r.rules.coverage?'House':'Reserve',regulation:ctx.regulation})
  const final = r.turn===4
  const jump = (key,label) => btn('jump-'+key,label,'cm-jump')
  return `<div class="cm-room" style="--room:${roomColor(r.color)}">
    <header class="cm-top">
      <div class="cm-room-title"><h1 tabindex="-1" data-cm-heading="room">${escape(r.title)}</h1>
        <div class="cm-kicker">${r.me===0?'Host':'Guest'} · ${expiry(r.expires)}</div></div>
      <div class="cm-tools">
        ${r.me===0 && openSeats(r) ? btn('invite','Invite','cm-main') : ''}
        ${btn('refresh','Refresh','cm-plain')}${info('room','Room access and privacy')}
        ${r.me===0 ? btn('close','Close','cm-link cm-danger','aria-label="Close room"') : btn('leave','Leave','cm-link cm-danger','aria-label="Leave room"')}</div>
    </header>
    <div class="cm-band">
      <nav class="cm-jumps" aria-label="Jump within room">
        ${jump('score','Score')}${jump('grid','Board')}
        ${jump('standings',r.locked ? 'Standings' : 'Players')}
        ${final ? jump('final','Results') : jump('cheer','Cheer')}
        ${!final && r.me===0 ? jump('host','Host') : ''}
      </nav>
      <div class="cm-banner"><span><strong>${r.locked ? 'Last notice' : 'Host'}</strong> · ${escape(r.announcement)}</span>
        <span>Bonus +${fmt(r.bonus)} ${info('bonus','Group bonus details')}</span></div>
    </div>
    <div class="cm-columns">
      <div class="cm-stack cm-play">
        ${scoring(r,pair,ctx)}
        ${!r.locked ? controls(r,ctx.reviewLineup) : r.calls && !final ? callControls(r,pair,ctx) : ''}
        <div class="cm-grid" role="region" aria-label="Game board" tabindex="-1" data-cm-heading="grid">${grid}</div>
      </div>
      <aside class="cm-stack cm-side" aria-label="Room details">
        ${final ? result(r,ctx) : ''}
        ${roster(ctx)}
        ${final ? '' : social(r)}
        ${r.me===0 ? final ? coaching(ctx) : lead(ctx) : ''}
        ${activity(ctx)}
        <details class="cm-panel cm-log" data-cm-drawer="split"><summary>Room rules and draw</summary>
          <p>${escape(r.boost)} · ${r.rules.tier} credits per square. ${capCopy(r.cap)}</p>
          ${r.calls ? '<p>' + callRules + '</p>' : ''}
          ${sheet(r.rules,estimate(r.rules,r.fill))}
          <div class="cm-tools">${btn('info-split','Split rules','cm-link')}${btn('proof','Draw details','cm-link')}</div>
        </details>
        <div class="cm-tools cm-returns">${jump('score','↑ Score')}${jump('grid','↑ Board')}</div>
      </aside>
    </div>
  </div>`
}

const guidance = {
  calls: ['How quarter calls work',
    'After the digits appear, pick Home, Tie or Away for who scores more points during the next quarter. A scoreless quarter counts as a tie. Q4 includes any overtime in the same call.',
    'Choose Pass to sit out a call. A pass earns no correct call. Tap Seal to send your choice. You cannot change a sealed response. Other players see only that you responded until the host plays the quarter.',
    'Everyone still in the room must respond first. A disconnected player can return from My rooms on the same browser. There is no automatic pass. After the host plays, the group sees every response and its result.',
    'Direct hits decide rank first. Correct calls break ties, with no extra XP, credits or season points. Individual choices stay in this room and remain anonymous after a player leaves.'],
  ranks: ['How room standings work',
    'Each direct square counts once per scoring period. A square can win more than once. In overtime, the regulation Q4 result and OT each count as a hit.',
    'If quarter calls are enabled, correct calls break ties in hits. Q4 includes any overtime in a single call. A pass scores zero. In other rooms only hits count.',
    'T means a shared rank. Two players tied for first leave third place next. Seat numbers match the small labels on the grid.',
    'Only seated players appear here. At the final, prizes include direct hits and any VIP or redistributed credits. Host shares and group bonuses are separate.'],
  split: ['How the pool works',
    'Only the direct square wins a period. The player pool splits 15%, 25%, 15%, 45%. If tied after four quarters, regulation Q4 and overtime split that last 45%.',
    'At 10 credits the House fills up to two spots, guaranteeing 950 for prizes and 30 for the host. The entire prize from each House hit goes to the bonus pool for occasional payouts. Other tiers use the funded pool. Their reserve prizes split 10% to the house, 5% to the host and 85% equally across winning periods, including crowd wins. If no period wins or a share is under one credit, that portion remains unallocated.',
    'VIP-only rooms reserve 3% of the total for winning bonuses. In open rooms at tiers 50 and above, a VIP win gets 3% extra from the house. Group bonuses sit outside the pool.'],
  host: ['Leading the game',
    'Choose a title and nickname. Share your private invitation with people you trust. Each player chooses at least one square and taps Ready. The host can limit picks to 1–10. Standard players can pick up to five and VIP members up to ten.',
    'Each player starts with 5,000 room credits. At 1,000 per square, a limit over five raises that free starting balance for everyone to cover the limit.',
    'At least two players are required. The minimum is 98 at 10 credits and 97 at other tiers. Standard adds simulated players. A confirmed sellout draws immediately. Otherwise the host locks at cutoff.',
    'One friend limits the room to two people. Choose quarter calls only if everyone can stay for each round. In that mode all remaining players must call or pass before you play each quarter.'],
  bonus: ['Earn more together',
    'Each additional player adds five practice credits per person, up to 20. If everyone cheers before the final, each player gets another 10. Simulated seats do not count.',
    'Open the verified final on your own device before the host closes the room. Only this bonus transfers to your local practice wallet.'],
  room: ['Room privacy',
    'Invite links admit anyone who has them before kickoff. Use nicknames and only share with trusted players. Your browser saves access to your seat for up to 24 hours. Clearing site data may prevent you from returning.',
    'While this room is open, the game checks for updates. Guests can leave to remove their nickname. After kickoff anonymous picks and sealed calls remain to preserve results. The host can close the room for everyone.'],
}
export function infoDialog(topic) {
  const [title, ...paragraphs] = guidance[topic]
  return [title, join(paragraphs.map(text=>`<p>${text}</p>`)) +
    `<div class="cm-tools">${btn('dismiss','Got it','cm-main')}${btn('ask','Ask OC Phil ↗','cm-link')}</div>`]
}
export function drawDialog(r, verified) {
  return ['Draw details', `<p>${r.version===3 ? 'The first fingerprint covers the matchup and crowd seed. When every square is assigned, the room draws both score axes and saves a second fingerprint. At the final this device checks both and replays the scores.' : 'The room records a fingerprint before the first pick. After the final, this device checks that the revealed seed produces the same fingerprint, digits and scores.'} ${r.calls ? 'Quarter calls cannot change the draw.' : ''}</p>
    <span>SHA-256 fingerprint</span><code>${escape(r.digest)}</code>
    ${r.axisDigest?'<span>Score axes at lock</span><code>'+escape(r.axisDigest)+'</code>':''}
    ${r.turn===4 ? `<strong>${verified ? 'Draw verified' : 'Draw not verified'}</strong>
      <p>Seed ${r.seed} · Match ${r.match}</p><code>Salt ${escape(r.salt)}</code>` :
      '<p>Seed and salt are revealed at the final.</p>'}
    ${btn('dismiss','Done','cm-main')}`]
}
export function invitationDialog(ctx) {
  return ['Invite your group', `<p>Anyone with this link may enter before kickoff. Send it privately. The room expires ${timeLabel(ctx.room.expires)}.</p>
    <div class="cm-tools">${btn('copy','Copy invite link','cm-main')}
      ${btn('share','Share…','cm-plain')}</div>
    <h3>Promote game night</h3>
    ${field('promo','Invitation style',['Game night','New players','Final call'],ctx.promo)}
    <p data-cm-blurb>${escape(inviteBlurb(ctx))}</p>
    ${btn('promo','Copy message and link','cm-plain')}
    <label class="cm-field" data-cm-backup hidden><span>Copy manually</span>
      <textarea readonly rows="5" spellcheck="false" autocomplete="off"></textarea></label>
    <p role="status" data-cm-feedback></p>`]
}
export function inviteBlurb(ctx) {
  const r = ctx.room
  const text = {
    'Game night':'Game night! Join us for ',
    'New players':'First board? We’ll walk through the rules at ',
    'Final call':'We’re almost ready to lock picks for ',
  }
  return text[ctx.promo] + r.title + ' · ' + matchup(roomPair(ctx,r)) + '. ' + r.rules.tier +
    ' practice credits per square. No purchases or cash prizes. ' +
    (r.seats===2 ? 'One guest seat. ' : '') + (r.calls ? 'Call or pass before each quarter. ' : '') +
    (r.rules.vipOnly ? 'Free VIP pass required. ' : '') + 'Keep this invite private.'
}
export function pasteDialog() {
  return ['Join by link', `<p>Paste a private invitation for this site. You’ll see room details before choosing a nickname.</p>
    <label class="cm-field"><span>Invitation</span>
      <textarea data-cm-invite rows="4" autocomplete="off" spellcheck="false" maxlength="1024"></textarea></label>
    <p data-cm-feedback role="alert"></p>${btn('preview','Preview room →','cm-main')}`]
}
export function confirmDialog(action, name, pending = false, room = null) {
  const [title, body, label] = {
    close:['Close for everyone?', 'This deletes the room. Let all players view their results and receive their bonuses first.', 'Close room'],
    leave:['Leave the room?', 'This removes your name and access. Locked picks and any sealed calls remain anonymous. You cannot rejoin after kickoff.', 'Leave room'],
    remove:['Remove ' + name + '?', 'Their picks will be released. The current link stops working and you will need to share a new one.', 'Remove guest'],
    rotate:['Renew invitation?', 'This immediately disables all copies of the old invitation. Current players keep their seats.', 'Renew link'],
    lock:['Lock the board?', 'This reveals the digits and closes invitations. Nobody can change picks after this step.', 'Lock board'],
  }[action]
  const warning = pending && ['close','leave'].includes(action) ?
    '<p class="cm-warning">Your group bonus is pending. Cancel and retry the bonus before losing access to this result.</p>' : ''
  const review = action==='lock' && room ? `<div class="cm-lock-list">
    <strong>${room.count} players · ${escape(room.boost)} · ${room.crowd} simulated</strong>
    <p>${ownership(room)}. Locking is the cutoff. All positions are assigned before the digits appear.</p>
    <ol>${join(room.players.map(p=>`<li>${escape(p.name)} · ${p.picks.map(square).join(', ')}</li>`))}</ol>
    </div>` : ''
  return [title, `${warning}<p>${body}</p>${review}<div class="cm-tools">${btn('dismiss','Cancel','cm-plain')}
    ${btn('confirm',label,'cm-main')}</div>`]
}
export function showDialog(dialog, [title, html]) {
  dialog.innerHTML = `<div class="cm-stack"><div class="cm-line"><h2 id="cm-heading">${escape(title)}</h2>
    ${btn('dismiss','×','cm-info cm-x','aria-label="Close dialog"')}</div>${html}</div>`
  if (!dialog.open) dialog.showModal()
}

export function content(ctx) {
  if (ctx.issue) return `<section class="cm-panel">
    <h2 tabindex="-1" data-cm-heading>Room unavailable</h2><p>${escape(ctx.issue)}</p>
    <div class="cm-tools">${ctx.retry ? btn('retry','Try again','cm-main') : ''}
    ${btn('paste','Paste a new link','cm-plain')}${btn('go-host','Host desk ↗','cm-link')}</div></section>`
  if (ctx.room) return roomPage(ctx)
  if (ctx.preview) return joinView(ctx)
  if (ctx.loading) return '<section class="cm-panel" role="status">Checking room access…</section>'
  return dashboard(ctx)
}
