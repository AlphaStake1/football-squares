import {
  cards, current, isSession, hasUnreadableSave, STORAGE, getCard, listMarkers, claim, earnedTier, tierGoal, TIERS, RARITIES, TYPES,
  EFFECTS, change, readLocker, escapeHTML as h, hash, hasSignature, awardArt, prizeCount, toggleBookmark, lockerFragment
} from './studio-store.mjs'
import { markerHTML, icon, options, copyText } from './studio-atoms.mjs'
import { mountMaker } from './studio-maker.mjs'
import { downloadPNG } from './studio-art.mjs'
import {
  lockerView, visitorView, stylePicker, settings, saveSettings, sharePicker, featurePicker, localLink, playEntrance,
  discoveryList, discoveryPicker, lockerMusic, displayTier
} from './studio-locker.mjs'

export { getEquipped, listMarkers, publicMarker, readLocker, recordMarkerUse, hasSignature } from './studio-store.mjs'
export { markerHTML } from './studio-atoms.mjs'

const pageSize = 18
const defaults = () => ({ search: '', category: '', kind: '', rarity: '', status: '', sort: 'mix', shown: pageSize })
const txt = n => n.toLocaleString('en-US')
const when = n => n ? new Date(n).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''
const button = (action, text, symbol = '', css = '', attrs = '') =>
  `<button type="button" class="st-btn ${css}" data-st="${action}" ${attrs}>${symbol ? icon(symbol) : ''}${h(text)}</button>`
const filter = (key, caption, entries, value) =>
  `<label><span class="st-sr">${caption}</span><select aria-label="${caption}" data-filter="${key}">${options([['', caption], ...entries], value)}</select></label>`
const unique = array => [...new Set(array.filter(Boolean))].sort((a, b) => a.localeCompare(b))
const pair = s => [s, s]
const cardSerials = new Map(cards.map((item, i) => [item.id, String(i + 1).padStart(3, '0')]))
const points = (item, s) => s.stats[item.id]?.squares || 0
const rank = item => RARITIES.indexOf(item.rarity)

function filtered(items, f, club, owned, s) {
  const words = f.search.toLowerCase().trim().split(/\s+/)
  const level = earnedTier(club)
  const available = item => owned.has(item.id) || level >= item.tier
  const order = {
    alpha: (a, b) => a.name.localeCompare(b.name),
    rare: (a, b) => rank(b) - rank(a),
    uses: (a, b) => points(b, s) - points(a, s),
    mix: (a, b) => Number(available(b)) - Number(available(a)) || hash('studio' + a.id) - hash('studio' + b.id)
  }[f.sort]
  const results = items.filter(c => {
    if (f.category && c.category !== f.category || f.kind && c.kind !== f.kind || f.rarity && c.rarity !== f.rarity) return false
    if (f.status === 'prize' && (owned.has(c.id) || c.kind !== 'house' || available(c))) return false
    if (f.status === 'owned' && !owned.has(c.id) || f.status === 'open' && (!available(c) || owned.has(c.id))
        || f.status === 'locked' && available(c) || f.status === 'featured' && !s.featured.includes(c.id)) return false
    const text = [c.name, c.alias, c.category, c.style, c.rarity, TYPES[c.kind], cardSerials.get(c.id)].join(' ').toLowerCase()
    return words.every(w => text.includes(w))
  })
  if (order) results.sort(order)
  if (f.sort === 'mix') {
    // Alternate categories within each unlock band so a run of related
    // numbers never fills the first page with near-identical editions.
    const seen = new Map(), position = new Map()
    for (const card of results) {
      const key = available(card) + '|' + card.category
      const index = seen.get(key) || 0
      position.set(card, index)
      seen.set(key, index + 1)
    }
    results.sort((a, b) => Number(available(b)) - Number(available(a)) || position.get(a) - position.get(b))
  }
  return results
}

function filters(items, f, gallery) {
  const categories = unique(items.map(c => c.category))
  const kinds = unique(items.map(c => c.kind)).map(k => [k, TYPES[k]])
  return `<div class="st-filters">
    <label class="st-search">${icon('search', 19)}<input aria-label="Search markers" title="Find a name, style, category, rarity or card number" type="search" autocomplete="off" maxlength="80" data-filter="search" value="${h(f.search)}" placeholder="Search"></label>
    ${categories.length > 1 ? filter('category', 'All categories', categories.map(pair), f.category) : ''}
    ${kinds.length > 1 ? filter('kind', 'All types', kinds, f.kind) : ''}
    ${filter('rarity', 'All rarities', RARITIES.map(pair), f.rarity)}
    ${filter('status', 'All statuses', gallery ? [['open', 'Ready to add'], ['locked', 'Locked'], ['owned', 'Collected'], ['prize', 'Prize picks']] : [['featured', 'Featured']], f.status)}
    <label><span class="st-sr">Sort markers</span><select aria-label="Sort markers" data-filter="sort">${options([
      [gallery ? 'mix' : 'default', gallery ? 'Available first' : 'Default first'], ['alpha', 'A to Z'], ['rare', 'Rarest first'],
      ...(!gallery ? [['uses', 'Most played']] : [])
    ], f.sort)}</select></label>
  </div>`
}

function thumbnail(item, club, owned, s) {
  const equipped = s.equipped === item.id, featured = s.featured.includes(item.id)
  const locked = !owned && item.tier > earnedTier(club)
  const status = equipped ? 'Default' : owned ? 'Collected' : locked ? TIERS[item.tier].name : 'Ready to add'
  const canWin = locked && item.kind === 'house' && prizeCount(club) > 0
  const label = canWin ? 'Prize pick available' : locked ? `Unlock at ${status}` : status
  return `<button type="button" data-st="open" data-card="${item.id}" class="st-card st-r${rank(item)}${equipped ? ' st-active' : ''}"
    aria-label="${h(item.name)}. ${h(item.rarity)}. ${h(label)}.${featured ? ' Featured.' : ''} Preview">
    <span class="st-illustration">${markerHTML(item.id, 0)}
      ${featured ? `<span class="st-pin" title="On your shelf">${icon('star', 15)}</span>` : ''}
    </span>
    <span class="st-caption">
      <span class="st-edition"><span class="st-rarity">${item.rarity}</span><span>${cardSerials.has(item.id) ? '#' + cardSerials.get(item.id) : 'Studio'}</span></span>
      <strong>${h(item.name)}</strong>
      <span class="st-state">${icon(canWin ? 'trophy' : equipped || owned ? 'check' : locked ? 'lock' : 'plus', 15)}${canWin ? 'Prize pick' : h(status)}
        ${item.kind === 'animated' ? icon('motion', 16) : ''}
      </span>
    </span>
  </button>`
}

function album(s, selection) {
  const card = getCard(s.equipped, s)
  const previews = cards.filter(c => !s.collected.includes(c.id)).sort((a, b) => hash(a.id) - hash(b.id)).slice(0, 3)
  return `<div class="st-album">
    <div class="st-lineup">
      ${card ? `<button type="button" class="st-loaded" data-st="open" data-card="${card.id}" aria-label="Preview default marker">${markerHTML(card.id, 0)}</button>` : ''}
      <div>
        <small>${selection?.heading || 'Your default marker'}</small>
        <h2>${h(card?.name || 'Make your first marker')}</h2>
        <p>${selection ? `Open a card and choose “${selection.action}”. ${selection.scope}` : 'Set a default for all picks or choose one marker per square.'}</p>
        <div class="st-fields">${button('board', selection ? 'Back to board' : 'Play board', 'grid', 'st-cream')}
          ${!hasSignature() ? button('onboarding', 'Sign your name', 'sign', 'st-sign') : ''}</div>
      </div>
    </div>
    <div class="st-album-count">
      <div><small>Gallery collection</small><strong>${txt(s.collected.length)} <span>/ ${txt(cards.length)}</span></strong>
      ${button('gallery', 'Find more', 'next', 'st-plain')}</div>
      <div class="st-fan" aria-hidden="true">${previews.map(c => markerHTML(c.id, 0)).join('')}</div>
    </div>
  </div>`
}

function details(item, club, selection) {
  const s = current(), stats = s.stats[item.id] || {}
  const made = !cardSerials.has(item.id)
  const owned = made || s.collected.includes(item.id)
  const playable = owned || item.tier <= earnedTier(club)
  const featured = s.featured.includes(item.id)
  const actions = []
  if (playable) {
    if (selection) actions.push(button('select', selection.action, 'grid', 'st-primary'))
    if (!owned) actions.push(button('claim', 'Add to locker', 'plus', selection ? '' : 'st-primary'))
    if (s.equipped !== item.id) actions.push(button('equip', owned ? 'Make default' : 'Add & make default', 'check', owned && !selection ? 'st-primary' : ''))
    if (owned) actions.push(button('feature', featured ? 'Unfeature' : 'Feature', 'star', '', `aria-pressed="${featured}"`))
  } else if (item.kind === 'house' && prizeCount(club) > 0) {
    actions.push(button('prize', 'Use 1 prize pick', 'trophy', 'st-primary'))
  } else actions.push(button('board', 'Play board', 'grid', 'st-primary'))
  const meta = unique([item.category, item.style, TYPES[item.kind], EFFECTS[item.effect]]).join(' · ')
  return `<div class="st-detail st-r${rank(item)}">
    <div class="st-detail-image">${item.video ?
      `<video playsinline controls muted preload="metadata" loop poster="${h(item.src)}" src="${h(item.video)}"></video>` :
      `<button type="button" class="st-zoom" data-st="zoom" aria-label="Enlarge artwork" title="Enlarge artwork">${markerHTML(item.id, 0)}<span>${icon('search', 19)}</span></button>`}</div>
    <div class="st-flow">
      <div><span class="st-rarity">${item.rarity}</span><p>${h(meta)}</p>
        ${item.alias ? `<p class="st-note">Original title · ${h(item.alias)}</p>` : ''}</div>
      ${owned ? `<div class="st-stats">
        <span><b>${txt(stats.squares || 0)}</b>Squares</span>
        <span><b>${txt(stats.games || 0)}</b>Boards</span>
        <span><b>${txt(stats.wins || 0)}</b>Wins</span>
      </div>
      <p class="st-note">${when(stats.added || item.created) ? 'Added ' + when(stats.added || item.created) : 'Starter collection'}${stats.last ? ' · Last used ' + when(stats.last) : ''}</p>` : ''}
      ${s.prizes.includes(item.id) ? '<b>Won with a quarter prize pick</b>' : ''}
      <p>${!playable ? 'Unlock at ' + tierGoal(item.tier) + (item.kind === 'house' ? ' or use a prize pick earned by winning a quarter.' : '.') : s.equipped === item.id ?
        'This is your default for new square picks.' : owned ? 'Feature it on your locker shelf or use it on the board.' :
        selection ? 'Using this marker adds it to your locker.' : 'Ready to collect. Add it to your locker to use it on a square.'}</p>
      ${playable && selection ? `<p><b>${selection.action}</b> · ${selection.scope}</p>` : ''}
      ${playable && s.equipped !== item.id ? '<p class="st-note">Changing your default replaces the markers on all unlocked picks on your current solo board.</p>' : ''}
      <div class="st-fields">${actions.join('')}</div>
      ${made ? `<div class="st-fields">${button('export', 'Save still PNG', 'save', 'st-plain')}${button('delete', 'Remove', '', 'st-plain st-danger')}</div>` : ''}
      ${item.private ? '<p class="st-note">Private artwork. Excluded from locker links and multiplayer previews.</p>' : ''}
    </div>
  </div>`
}

function guide() {
  return `<ol class="st-guide">
    <li><b>Collect.</b> Open any gallery card to preview it. Each recorded quarter win also earns one pick to unlock a house illustration early. Claiming it never spends credits.</li>
    <li><b>Create.</b> Try a signature, colored ink, a drawing, house artwork, a prompt or an animated frame. Bring your own art to the studio with Upload.</li>
    <li><b>Play.</b> Changing your default also updates all open picks on your current solo board. For a single pick, open Square marker on the board, select its number and choose a design.</li>
    <li><b>Display.</b> Feature three markers on your locker shelf. A share link includes selected public designs and your locker style only.</li>
  </ol>
  <p>Rarity is cosmetic. Markers have no impact on scores or rewards. Your collection stays in this browser and can disappear when you clear site data.</p>
  <label class="st-check"><input type="checkbox" data-motion-setting ${current().motion ? 'checked' : ''}>Animate marker frames and locker lights</label>
  <p class="st-note">Your device’s reduced motion setting takes priority.</p>
  ${button('ask', 'Ask Dali about markers', 'spark', 'st-primary')}`
}

export function mountStudio(root, {
  view, club, go, toast, ask, team, onChange = () => {}, getSound = () => false, select, allPicks = false, start, vip = false
}) {
  const locker = view === 'locker'
  const selection = typeof select !== 'function' ? null : allPicks ? {
    heading: 'Choose a marker for this board', action: 'Use on all picks',
    scope: 'This changes current and future picks on this board. Your default stays the same.'
  } : {
    heading: 'Choose a marker for this square', action: 'Use for square',
    scope: 'Only the selected square changes.'
  }
  const $ = query => root.querySelector(query)
  let guest = locker && readLocker()
  let badLink = locker && !guest && location.hash.startsWith('#locker=')
  let tab = guest ? 'guest' : 'mine', f = { ...defaults(), sort: 'default' }
  let tool = 'signature'
  if (!locker && ['signature', 'color', 'drawing', 'prompt', 'animated', 'onboarding'].includes(start)) {
    tab = 'create'
    tool = start
  } else if (!locker && (start === 'gallery' || start === 'house')) {
    tab = 'gallery'
    f = { ...defaults(), kind: start === 'house' ? 'house' : '' }
  }
  let activeID = '', shelf = [], makerCleanup, returnFocus, refreshAfterModal = false, stopMusic
  const events = new AbortController()
  const on = (node, type, fn) => node.addEventListener(type, fn, { signal: events.signal })
  root.innerHTML = `<section class="st-root"><div class="st-page"></div><dialog class="st-modal" aria-labelledby="st-modal-title"></dialog></section>`
  const page = $('.st-page'), dialog = $('.st-modal')
  current(true)
  function message(text, error = false) {
    const el = dialog.querySelector('[data-status]')
    if (el) { el.textContent = text; el.classList.toggle('st-error', error) }
  }
  function modal(title, content, size = '') {
    if (!dialog.open) returnFocus = document.activeElement
    dialog.className = 'st-modal ' + size
    dialog.innerHTML = `<div class="st-row st-modal-head"><h2 id="st-modal-title">${h(title)}</h2>
      <button type="button" class="st-close" data-st="close" aria-label="Close">${icon('close', 24)}</button></div>
      <div class="st-modal-body st-flow">${content}<p data-status role="status"></p></div>`
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    dialog.querySelector('.st-close').focus({ preventScroll: true })
  }
  function close() {
    if (!dialog.open) return
    dialog.close()
    dialog.replaceChildren()
    if (refreshAfterModal && tab !== 'create') render()
    refreshAfterModal = false
    const target = returnFocus?.isConnected ? returnFocus :
      (activeID && $(`[data-card="${activeID}"]`)) ||
      [...page.querySelectorAll('[data-st]')].find(el => el.dataset.st === returnFocus?.dataset.st) || $('[data-st="guide"]')
    target?.focus({ preventScroll: true })
    activeID = ''
  }
  function showCard(id) {
    const item = getCard(id)
    if (!item) { close(); return toast('That marker is no longer available.') }
    activeID = id
    modal(item.name, details(item, club, selection), 'st-wide')
  }
  const collection = () => guest ? guest.ids.map(id => getCard(id)) :
    tab === 'gallery' ? cards : listMarkers().map(c => getCard(c.id))
  function results() {
    const s = current(), owned = new Set(listMarkers().map(c => c.id))
    const items = filtered(collection(), f, club, owned, s)
    const shown = items.slice(0, f.shown)
    const searching = !!(f.category || f.search || f.kind || f.status || f.rarity)
    const heading = tab === 'gallery' ? 'Gallery' : 'My markers'
    $('.st-results').innerHTML = `${guest || locker ? '' : `<div class="st-row st-subhead">
      <h2>${heading} <span class="st-total">${items.length}</span></h2>
      ${searching ? button('clear', 'Clear filters', 'close', 'st-plain') : ''}
    </div>`}
    <p role="status" class="st-sr">${items.length} results</p>
    <div class="st-grid">${shown.map(item => thumbnail(item, club, owned.has(item.id), s)).join('')}
      ${!guest && !locker && !searching && tab === 'mine' ? `<button type="button" class="st-add-card" data-st="create">${icon('plus', 29)}Make a marker</button>` : ''}
    </div>
    ${shown.length ? '' : `<div class="st-empty"><h3>No matches</h3><p>Try a different name, type or category.</p>${button('clear', 'Clear filters', 'close')}</div>`}
    ${items.length > shown.length ? `<div class="st-more">${button('more', `Show more · ${shown.length} of ${items.length}`, 'plus')}</div>` : ''}`
  }
  function render() {
    makerCleanup?.()
    makerCleanup = null
    const s = current(), gallery = tab === 'gallery'
    const title = guest ? 'Guest locker' : locker ? 'My locker' : 'Marker studio'
    const intro = `<div class="st-row st-heading">
      <h1>${title}</h1>
      <div class="st-actions">
        <button type="button" class="st-help" data-st="guide" aria-label="How markers work" title="How markers work">${icon('info', 22)}<span>How it works</span></button>
        ${!locker ? button('locker', 'My locker', 'locker') : guest ? '' : button('studio', 'Marker studio', 'pen') + button('share', 'Share', 'share', 'st-primary')}
      </div>
    </div>
    ${isSession() ? `<p class="st-warning" role="status">${hasUnreadableSave() ? 'Your saved collection could not be opened. We left that file untouched.' : 'Storage is unavailable.'} Changes will last only until you reload. Download new designs before leaving.</p>` : ''}
    ${!guest && s.unavailable.length ? '<p class="st-warning" role="status">Some collected editions are missing from this gallery. Their play counts will return when those editions are available again.</p>' : ''}
    ${badLink ? '<p class="st-warning" role="status">That locker link is incomplete or out of date. Showing your own locker.</p>' : ''}`
    if (locker) {
      if (guest || displayTier(club) !== 4) stopMusic?.()
      page.innerHTML = intro + (guest ? visitorView(guest) : lockerView(club, team, !!stopMusic)) +
        '<div class="st-results"></div>'
      if (guest) results()
      else {
        $('.st-results').innerHTML = `<div class="st-grid">
          ${s.featured.map(id => thumbnail(getCard(id), club, true, s)).join('')}
          ${s.featured.length < 3 ? `<button type="button" class="st-add-card" data-st="pick-feature">${icon('plus', 29)}Add favorite</button>` : ''}
        </div>`
      }
      return
    }
    const tabs = `<div class="st-tabs" role="group" aria-label="Marker studio">${
      [['mine', 'My markers', 'grid'], ['gallery', 'Gallery', 'art'], ['create', 'Create', 'plus']].map(([key, label, symbol]) =>
        `<button type="button" data-st="${key}" aria-pressed="${tab === key}">${icon(symbol, 18)}${label}</button>`
      ).join('')}</div>`
    page.innerHTML = intro + tabs
    if (tab === 'create') {
      page.insertAdjacentHTML('beforeend', '<div class="st-maker"></div>')
      makerCleanup = mountMaker($('.st-maker'), {
        club, toast, initial: tool, vip: vip || earnedTier(club) === 4, leave: () => switchTab('mine'),
        gallery: kind => switchTab('gallery', kind || 'house'),
        done: id => {
          switchTab('mine')
          showCard(id)
          message(isSession() ? 'Added until this tab reloads.' : 'Your new marker is in your locker.')
          onChange('marker', id)
        }
      })
      return
    }
    const items = collection()
    const overview = gallery ?
      `<div class="st-row st-context"><p>Preview every design. Open a ready card to collect it, or play to unlock the others.</p>${button('styles', TIERS[earnedTier(club)].name + ' goals', 'trophy', 'st-plain')}</div>` :
      album(s, selection)
    const controls = gallery || items.length > 6 || f.search || f.category || f.kind || f.rarity || f.status ? filters(items, f, gallery) : ''
    const prizes = prizeCount(club)
    const remaining = cards.some(c => c.kind === 'house' && c.tier > earnedTier(club) && !s.collected.includes(c.id))
    const offer = prizes && remaining ? `<div class="st-prize st-row">
      <div>${icon('trophy', 23)}<b>${prizes} prize pick${prizes === 1 ? '' : 's'}</b> · Each quarter win unlocks one house illustration early.</div>
      ${button('prizes', 'Browse prizes', 'next')}</div>` : ''
    page.insertAdjacentHTML('beforeend', overview + offer + controls + '<div class="st-results"></div>')
    results()
  }
  function switchTab(next, kind = '') {
    close()
    tab = next
    if (next === 'create') tool = kind || 'signature'
    const prizes = kind === 'prize'
    f = { ...defaults(), kind: next !== 'gallery' || prizes ? '' : kind, status: prizes ? 'prize' : '', sort: next === 'gallery' ? 'mix' : 'default' }
    render()
    $(`.st-tabs [data-st="${next}"]`)?.focus({ preventScroll: true })
    if (root.getBoundingClientRect().top < -80) root.scrollIntoView({ block: 'start' })
  }

  function commit(error, text) {
    if (error) { message(error, true); return false }
    if (dialog.open) refreshAfterModal = true
    else if (tab !== 'create') render()
    close()
    onChange()
    toast(isSession() ? 'Updated until you reload.' : text)
    return true
  }

  function toggleFeature(id) {
    const s = current()
    if (s.featured.includes(id)) {
      commit(change(x => { x.featured = x.featured.filter(v => v !== id) }), 'Removed from shelf')
    } else if (s.featured.length < 3) {
      commit(change(x => { x.featured.push(id) }), 'Featured in your locker')
    } else {
      modal('Replace a favorite', `<p>Choose which marker to take off the shelf. You will keep all your markers.</p>
        <div class="st-pick-list">${s.featured.map(old =>
          `<button class="st-pick-item" type="button" data-st="replace" data-old="${old}">${markerHTML(old, 52)}${h(getCard(old).name)}</button>`
        ).join('')}</div>`)
    }
  }
  function applyFilter(e) {
    if (!e.target.dataset.filter) return
    f[e.target.dataset.filter] = e.target.value
    f.shown = pageSize
    results()
  }
  function setting(e) {
    const el = e.target
    if (el.hasAttribute('data-feature')) {
      const id = el.dataset.feature
      if (el.checked && shelf.length >= 3) {
        el.checked = false
        return message('Uncheck a featured marker to open a slot.', true)
      }
      shelf = el.checked ? [...shelf, id] : shelf.filter(x => x !== id)
      for (const input of dialog.querySelectorAll('[data-feature]')) {
        const rank = shelf.indexOf(input.dataset.feature)
        input.parentElement.lastElementChild.textContent = rank < 0 ? '' : rank + 1
      }
      message(`${shelf.length} of 3 featured${shelf.length ? '' : '. Your shelf will be empty.'}`)
    }
    if (el.hasAttribute('data-share')) {
      const ids = [...dialog.querySelectorAll('[data-share]:checked')].map(input => input.dataset.share)
      if (ids.length > 9) {
        el.checked = false
        return message('Choose up to nine designs.', true)
      }
      $('[data-url]').value = localLink(ids, club)
      $('[data-st="copy"]').disabled = !ids.length
      message(ids.length ? `${ids.length} selected` : 'Select one or more designs.')
    }
    if (el.hasAttribute('data-motion-setting')) {
      const error = change(s => { s.motion = el.checked })
      if (error) { el.checked = !el.checked; return message(error, true) }
      $('.st-root').classList.toggle('st-pause', !el.checked)
      refreshAfterModal = true
      message(el.checked ? 'Effects enabled where motion is permitted.' : 'Effects paused.')
    }
  }
  async function click(e) {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
      return
    }
    const target = e.target.closest('[data-st]')
    if (!target || !root.contains(target)) return
    const { st, card } = target.dataset
    const id = activeID
    switch (st) {
      case 'close': return close()
      case 'guide': return modal('How markers work', guide())
      case 'music': {
        if (stopMusic) return stopMusic()
        if (!getSound()) return toast('Enable game sound, then try again.')
        stopMusic = lockerMusic(getSound, () => {
          stopMusic = null
          const button = $('[data-st="music"]')
          if (button) {
            button.textContent = 'Play locker music'
            button.setAttribute('aria-pressed', 'false')
          }
        })
        if (!stopMusic) return toast('Audio is unavailable on this device.')
        target.textContent = 'Stop locker music'
        target.setAttribute('aria-pressed', 'true')
        return
      }
      case 'ask':
        close()
        return ask('dali', 'How do I create a marker for my squares?')
      case 'mine': case 'gallery': case 'create':
        if (tab !== st) switchTab(st)
        return
      case 'onboarding': return switchTab('create', 'onboarding')
      case 'prizes': return switchTab('gallery', 'prize')
      case 'prize':
        if (commit(awardArt(id, club), 'House art added to your locker')) showCard(id)
        return
      case 'locker': case 'studio': case 'board':
        close()
        return go(st)
      case 'clear':
        switchTab(tab)
        return $('[data-filter="search"]')?.focus()
      case 'more': {
        const start = f.shown
        f.shown += pageSize
        results()
        return root.querySelectorAll('.st-grid .st-card')[start]?.focus({ preventScroll: true })
      }
      case 'open': return showCard(card)
      case 'zoom': {
        const item = getCard(id)
        if (!item) return close()
        modal(item.name, `<div class="st-enlarged">${markerHTML(id, 0)}</div>${button('back', 'Back to details', 'back')}`, 'st-wide')
        return
      }
      case 'back': return showCard(id)
      case 'claim':
        if (commit(claim(id, club), 'Added to your locker')) showCard(id)
        return
      case 'equip': return commit(claim(id, club, true), 'Default marker updated')
      case 'select': {
        if (selection && commit(claim(id, club), 'Marker selected')) select(id)
        return
      }
      case 'feature': return toggleFeature(id)
      case 'replace':
        return commit(change(s => {
          if (!s.featured.includes(target.dataset.old)) return 'That shelf has changed. Reopen the marker and try again.'
          s.featured = s.featured.map(x => x === target.dataset.old ? id : x)
        }), 'Locker shelf updated')
      case 'export': {
        const image = new Image()
        image.src = getCard(id)?.src || ''
        try {
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = image.naturalWidth
          canvas.getContext('2d').drawImage(image, 0, 0)
          downloadPNG(canvas)
        } catch { message('This image could not be downloaded.', true) }
        return
      }
      case 'delete':
        if (!getCard(id)) { close(); return toast('That marker is no longer available.') }
        return modal('Remove this marker?', `<p>Removing “${h(getCard(id)?.name)}” deletes its art and stats from this browser, including the picture on existing squares. This cannot be undone.</p>
          <div class="st-fields">${button('close', 'Keep marker')}${button('remove', 'Remove permanently', '', 'st-danger')}</div>`)
      case 'remove':
        return commit(change(s => { s.custom = s.custom.filter(x => x.id !== id) }), 'Marker removed')
      case 'styles': return modal('Locker styles', stylePicker(club))
      case 'style':
        if (Number(target.dataset.tier) > earnedTier(club)) return
        return commit(change(s => { s.tier = target.dataset.tier === '' ? null : Number(target.dataset.tier) }), 'Locker style updated')
      case 'edit': return modal('Personalize your locker', settings(club, getSound()))
      case 'save-settings': return commit(saveSettings(dialog), 'Locker updated')
      case 'pick-feature':
        shelf = [...current().featured]
        return modal('Arrange your shelf', featurePicker())
      case 'save-shelf': return commit(change(s => { s.featured = [...shelf] }), 'Locker shelf updated')
      case 'share': return modal('Share a locker', sharePicker(club))
      case 'discover': return modal('Explore lockers', discoveryPicker())
      case 'visit': {
        const item = discoveryList()[Number(target.dataset.index)]
        if (!item) return close()
        const link = lockerFragment(item.ids, item.tier)
        if (item.views != null) {
          const error = change(s => {
            const saved = s.bookmarks.find(b => b.link === link)
            if (saved) saved.views++
          })
          if (error) toast('Local visit count could not be saved.')
        }
        close()
        guest = readLocker(link)
        tab = 'guest'
        history.pushState(history.state, '', link)
        render()
        root.scrollIntoView({ block: 'start' })
        return
      }
      case 'bookmark': {
        const error = toggleBookmark(guest)
        if (error) return toast(error)
        render()
        return toast(isSession() ? 'Bookmark changed until reload.' : 'Locker bookmarks updated')
      }
      case 'copy': {
        const url = $('[data-url]')
        const copied = await copyText(url.value, url)
        message(copied ? 'Link copied.' : 'Copy the selected link with your browser’s Copy command.')
        return
      }
      case 'leave':
        guest = null
        badLink = false
        tab = 'mine'
        history.replaceState(history.state, '', '#locker')
        return render()
    }
  }
  on(root, 'click', click)
  on(root, 'input', applyFilter)
  on(root, 'change', setting)
  on(dialog, 'cancel', e => { e.preventDefault(); close() })
  on(window, 'storage', e => {
    if (e.key !== STORAGE && e.key !== null) return
    current(true)
    if (dialog.open) refreshAfterModal = true
    else if (tab !== 'create') render()
    onChange()
  })
  render()
  if (locker && !guest) playEntrance(club, getSound())
  return () => {
    events.abort()
    makerCleanup?.()
    stopMusic?.()
    if (dialog.open) dialog.close()
  }
}
