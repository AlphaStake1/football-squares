import {
  COLORS, TIERS, earnedTier, tierGoal, escapeHTML as h, current, getCard, listMarkers, publicMarker,
  lockerFragment, change, readLocker, cards
} from './studio-store.mjs'
import { icon, options, markerHTML } from './studio-atoms.mjs'
import { lockerPins } from './clubhouse-nav.mjs'

export function displayTier(club, s = current()) {
  const earned = earnedTier(club)
  return Math.min(earned, s.tier ?? earned)
}
const rankID = i => ['I', 'II', 'III', 'IV', 'V'][i]

function trophyCase(club, total) {
  const badges = [
    ['First down', 'Finish a board', club.boards >= 1],
    ['Right on', 'Win a quarter', club.hits >= 1],
    ['Collector', 'Own ten markers', total >= 10],
    ['Veteran', 'Finish 10 boards', club.boards >= 10]
  ]
  return `<div class="st-trophies" aria-label="Trophy shelf">${badges.map(([name, goal, won]) =>
    `<span class="${won ? 'st-earned' : ''}" title="${goal}">${icon(won ? 'trophy' : 'lock', 22)}<b>${name}</b><small>${won ? 'Earned' : goal}</small></span>`
  ).join('')}</div>`
}
function displayCases(ids, editable) {
  return `<div class="st-shelf">${Array.from({ length: 3 }, (_, i) => {
    const card = getCard(ids[i])
    if (card) return `<button type="button" class="st-feature" data-st="open" data-card="${card.id}" aria-label="Preview ${h(card.name)}" title="${h(card.name)}">${markerHTML(card.id, 0)}</button>`
    return editable ? `<button type="button" class="st-feature st-blank" data-st="pick-feature" aria-label="Add a featured marker">${icon('plus', 28)}</button>` : ''
  }).join('')}</div>`
}
function lockerScene(tier, ids, player, team) {
  const s = current()
  const own = !!player
  const color = own && tier >= 3 && s.color || COLORS[0]
  const headline = own ? h(player.name) : 'Visiting team'
  return `<div class="st-stage st-stage-${tier}${s.motion ? '' : ' st-still'}" style="--st-accent:${color}">
    <div class="st-plaque"><span>${tier === 4 ? '★ VIP ★' : 'Locker ' + rankID(tier)}</span>${h(TIERS[tier].name)}</div>
    <div class="st-jersey">
      <div class="st-kit">
        <b>${headline}</b>
        <strong>${own ? s.number : 'FS'}</strong>
        <span>${own && team?.abbr ? h(team.abbr) : 'Squares'}</span>
      </div>
    </div>
    ${displayCases(ids, own)}
  </div>`
}
export function nextTier(club) {
  const i = earnedTier(club) + 1, t = TIERS[i]
  if (!t) return `<div><b>All five lockers unlocked</b><p>Choose any finish in Locker styles.</p></div>`
  const ratio = Math.max(club.xp / t.xp, club.boards / t.boards) || 0
  return `<div class="st-progress">
    <div class="st-row"><b>Next · ${h(t.name)}</b><span>${Math.floor(ratio * 100)}%</span></div>
    <progress value="${ratio}" max="1" aria-label="Progress to ${h(t.name)}"></progress>
    <p>${t.boards - club.boards} more board${t.boards - club.boards === 1 ? '' : 's'} or ${t.xp - club.xp} XP to go. Either goal unlocks the next locker and more art.</p>
  </div>`
}

export function lockerView(club, team, playing = false) {
  const s = current(), tier = displayTier(club)
  const total = listMarkers().length
  return `<div class="st-locker">
    ${lockerScene(tier, s.featured, club, team)}
    <div class="st-record st-flow">
      <div class="st-row">
        <div><small>Level ${h(club.level)} · ${h(club.xp)} XP</small><h2>${h(club.name)} <span>#${s.number}</span></h2>
          ${team ? `<p>${h(team.city)} ${h(team.name)}</p>` : ''}
        </div>
        <button type="button" class="st-btn" data-st="edit">${icon('pen')}Edit locker</button>
      </div>
      <div class="st-stats">
        <span><b>${h(club.boards)}</b>Boards</span>
        <span><b>${h(club.hits)}</b>Quarter wins</span>
        <span><b>${total}</b>Markers</span>
      </div>
      ${nextTier(club)}
      <div class="st-fields">
        <button type="button" class="st-btn st-primary" data-st="styles">${icon('locker')}Locker styles</button>
        <button type="button" class="st-btn" data-st="board">Play board ${icon('next')}</button>
      </div>
      ${tier > 0 ? trophyCase(club, total) : '<p class="st-note">Your trophy shelf opens at Pro. Finish a board to earn the first trophy.</p>'}
      ${tier === 4 ? `<button class="st-btn st-plain" data-st="music" type="button" aria-pressed="${playing}">${playing ? 'Stop locker music' : 'Play locker music'}</button>` : ''}
    </div>
  </div>
  <div class="st-row st-subhead">
    ${lockerPins()}
    <div><h2>Featured markers</h2><p>Choose up to three favorites for the shelf. Any of your markers can sign a square.</p></div>
    <div class="st-fields">
      <button type="button" class="st-btn" data-st="pick-feature">${icon('star')}Arrange shelf</button>
      <button type="button" class="st-btn" data-st="discover">${icon('locker')}Explore lockers</button>
    </div>
  </div>`
}
export function visitorView(guest) {
  const saved = current().bookmarks.some(mark => mark.link === lockerFragment(guest.ids, guest.tier))
  return `<div class="st-locker st-visitor">${lockerScene(guest.tier, guest.ids)}
    <div class="st-record st-flow"><small>From a locker link</small><h2>${h(TIERS[guest.tier].name)} showcase</h2>
      <p>This anonymous snapshot contains ${guest.ids.length} public design${guest.ids.length === 1 ? '' : 's'}. Open a card to check the unlock goal or add an available design to your own collection.</p>
      <div class="st-fields">
        <button class="st-btn st-primary" type="button" data-st="leave">Go to my locker ${icon('next')}</button>
        <button class="st-btn" type="button" data-st="bookmark">${saved ? 'Remove bookmark' : 'Bookmark locker'}</button>
      </div>
      <p class="st-note">Bookmarks save only this public selection in your browser. Find them under Explore lockers.</p>
    </div></div>
    <h2 class="st-subhead">Guest collection</h2>`
}

export function discoveryList() {
  const available = cards.filter(c => publicMarker(c.id))
  const pack = (name, tier, test) => ({ name, tier, ids: available.filter(test).slice(0, 6).map(c => c.id) })
  const examples = [
    pack('Sideline motion', 4, c => c.category === 'Referee series'),
    pack('Helmet showcase', 3, c => c.category === 'Gridiron Helmets'),
    pack('Concession stand', 2, c => c.category === 'Game Day Snacks'),
    pack('Dali’s prints', 1, c => c.kind === 'prompt')
  ].filter(item => item.ids.length)
  const saved = current().bookmarks.map(({ link, views }, i) => ({
    ...readLocker(link), name: 'Bookmark ' + (i + 1), views
  })).sort((a, b) => b.tier - a.tier)
  return [...saved, ...examples]
}
export function discoveryPicker() {
  return `<p>Browse your saved links and curated sample shelves. Higher locker styles appear first in each group. Opens count only visits from this list on this device.</p>
    <div class="st-pick-list">${discoveryList().map((item, i) => `
      <button class="st-pick-item" type="button" data-st="visit" data-index="${i}">
        ${markerHTML(item.ids[0], 55)}
        <span>${h(item.name)} · ${h(TIERS[item.tier].name)}<small>${item.ids.length} cards · ${item.views == null ? 'Sample' : nViews(item.views)}</small></span>
      </button>`).join('')}</div>`
}
const nViews = n => n + (n === 1 ? ' local open' : ' local opens')
export function stylePicker(club) {
  const earned = earnedTier(club)
  return `<p>Earn designs by playing. Switch between unlocked styles whenever you like.</p>
    <button class="st-btn" type="button" data-st="style" data-tier="" aria-pressed="${current().tier === null}">Automatically wear my highest tier</button>
    <div class="st-tiers">${TIERS.map((t, i) => `<div class="st-tier">
      <strong class="st-rank st-rank-${i}">${rankID(i)}</strong>
      <div><h3>${t.name}</h3><p>${t.detail}</p>
      ${earned < i ? `<b>${icon('lock', 15)} ${tierGoal(i)}</b>` : ''}</div>
      ${earned >= i ? `<button class="st-btn" type="button" data-st="style" data-tier="${i}" aria-label="Wear ${t.name}" aria-pressed="${i === displayTier(club)}">${i === displayTier(club) ? 'Active' : 'Wear'}</button>` : ''}
    </div>`).join('')}</div>`
}
export function settings(club, sound) {
  const s = current(), tier = earnedTier(club)
  return `<label>Jersey number<input type="text" data-jersey inputmode="numeric" autocomplete="off" maxlength="2" value="${s.number}" placeholder="00" aria-describedby="st-number-tip"></label>
    <p id="st-number-tip" class="st-note">Choose 00 through 99. Change your display name under Profile.</p>
    ${tier < 3 ? '<p>Custom jersey colors unlock at Hall of Fame.</p>' : `
      <label>Jersey color<select data-jersey-color>${options(COLORS.map((value, i) => [value, ['Violet', 'Brick', 'Navy', 'Plum', 'Ink', 'Teal'][i]]), s.color || COLORS[0])}</select></label>
      <p class="st-note">Your color appears on Hall of Fame and VIP jerseys.</p>`}
    ${tier === 4 ? `<label class="st-check"><input type="checkbox" data-chime ${s.chime ? 'checked' : ''}>VIP entrance chime</label>
      <p class="st-note">${sound ? 'Plays on entering the VIP locker.' : 'Turn on game sound to hear the chime.'}</p>` : ''}
    <button type="button" class="st-btn st-primary" data-st="save-settings">Save changes</button>`
}
export function saveSettings(dialog) {
  const number = dialog.querySelector('[data-jersey]').value.trim()
  if (!/^\d{1,2}$/.test(number)) return 'Choose a jersey number between 00 and 99.'
  return change(s => {
    s.number = number
    s.color = dialog.querySelector('[data-jersey-color]')?.value ?? s.color
    s.chime = dialog.querySelector('[data-chime]')?.checked ?? s.chime
  })
}
export function localLink(ids, club) {
  const fragment = lockerFragment(ids, displayTier(club))
  return fragment && /^https?:$/.test(location.protocol) ? location.origin + location.pathname + fragment : ''
}
export function sharePicker(club) {
  const s = current()
  const allowed = s.collected.filter(publicMarker)
  const initial = [...new Set([...s.featured.filter(publicMarker), ...allowed])].slice(0, 3)
  if (!allowed.length) return '<p>Add public gallery artwork before sharing a locker.</p>'
  const link = localLink(initial, club)
  if (!link) return '<p>Open the game on its regular website to share your locker.</p>'
  return `<p>Choose up to nine gallery cards. Anyone with the link can see the selected designs and locker style. Your name, number, stats, private art and uploads stay here. Shared snapshots cannot be revoked.</p>
    <div class="st-pick-list">${allowed.map(id => {
      const card = getCard(id)
      return `<label class="st-pick-item"><input type="checkbox" data-share="${id}" ${initial.includes(id) ? 'checked' : ''}>${markerHTML(id, 46)}${h(card.name)}</label>`
    }).join('')}</div>
    <label>Share link<textarea readonly rows="2" data-url>${h(link)}</textarea></label>
    <button type="button" class="st-btn st-primary" data-st="copy">${icon('copy')}Copy link</button>`
}

export function featurePicker() {
  const s = current()
  const order = [...new Set([...s.featured, ...listMarkers().map(c => c.id)])]
  return `<p>Select cards in display order. Remove a check to free a slot. Your shelf is private until you share a public selection.</p>
    <div class="st-pick-list">${order.map(id => {
      const card = getCard(id)
      const rank = s.featured.indexOf(id)
      return `<label class="st-pick-item"><input type="checkbox" data-feature="${id}" ${rank >= 0 ? 'checked' : ''}>${markerHTML(id, 46)}${h(card.name)}<span>${rank >= 0 ? rank + 1 : ''}</span></label>`
    }).join('')}</div>
    <button class="st-btn st-primary" type="button" data-st="save-shelf">Save shelf</button>`
}

export function playEntrance(club, sound) {
  if (!sound || displayTier(club) !== 4 || !current().chime || !window.AudioContext) return
  let context
  try {
    context = new AudioContext()
    if (context.state !== 'running') { context.close(); return }
    ;[392, 523.25, 659.25].forEach((frequency, i) => {
      const gain = context.createGain(), voice = context.createOscillator()
      const t = context.currentTime + i * .11
      voice.frequency.value = frequency
      gain.gain.setValueAtTime(.001, t)
      gain.gain.exponentialRampToValueAtTime(.038, t + .024)
      gain.gain.exponentialRampToValueAtTime(.001, t + .3)
      voice.connect(gain).connect(context.destination)
      if (i === 2) voice.onended = () => context.close()
      voice.start(t)
      voice.stop(t + .32)
    })
  } catch { context?.close() }
}

// Opt-in, original three-chord locker loop. Follow the game's master sound
// preference and release both the timer and audio resources on every exit.
export function lockerMusic(getSound, onStop) {
  if (!window.AudioContext || !getSound()) return
  let context, timer, index = 0
  const stop = () => {
    clearInterval(timer)
    if (context?.state !== 'closed') context?.close()
    onStop()
  }
  try {
    context = new AudioContext()
    const notes = [196, 294, 392, 494, 164.81, 247, 329.63, 392, 130.81, 196, 261.63, 329.63, 196, 294, 392, 0]
    const beat = () => {
      if (!getSound() || document.hidden) return stop()
      const hz = notes[index++ % notes.length]
      if (!hz) return
      const gain = context.createGain(), tone = context.createOscillator(), t = context.currentTime
      tone.frequency.value = hz
      gain.gain.setValueAtTime(.001, t)
      gain.gain.exponentialRampToValueAtTime(.027, t + .034)
      gain.gain.exponentialRampToValueAtTime(.001, t + .38)
      tone.connect(gain).connect(context.destination)
      tone.start(t)
      tone.stop(t + .4)
    }
    timer = setInterval(beat, 380)
    beat()
    return stop
  } catch { stop() }
}
