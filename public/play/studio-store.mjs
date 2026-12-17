// The collection is local. Only curated public card IDs may leave this browser.
// No marker, visual effect or locker level participates in scoring.
import { catalog } from './catalog.mjs'

export const STORAGE = 'football-squares.studio.v1'
export const LIMIT = 48
export const EFFECTS = { glint: 'Foil sweep', dots: 'Marquee', halo: 'Halo', spark: 'Starlight', holo: 'VIP spectrum', race: 'VIP ribbons' }
export const VIP_EFFECTS = ['holo', 'race']
export const TYPES = { signature: 'Signature', color: 'Color ink', drawing: 'Drawing', prompt: 'Prompt art', animated: 'Animated', house: 'House art', extra: 'Bonus art' }
export const RARITIES = ['Common', 'Rare', 'Epic', 'Legendary']
export const TIERS = [
  { name: 'Rookie', xp: 0, boards: 0, detail: 'Steel locker, jersey number and a personal display.' },
  { name: 'Pro', xp: 100, boards: 1, detail: 'Wood panels, a bronze nameplate and a trophy shelf.' },
  { name: 'All-Star', xp: 300, boards: 5, detail: 'Spotlights, a glowing nameplate and special editions.' },
  { name: 'Hall of Fame', xp: 700, boards: 10, detail: 'Gold trim, a trophy case and custom locker colors.' },
  { name: 'VIP Legendary', xp: 1400, boards: 20, detail: 'Holographic finish, VIP insignia and optional entrance chime.' }
]
export const COLORS = ['#5545b8', '#c84428', '#134872', '#853b66', '#202442', '#086865']

export const escapeHTML = value => String(value ?? '').replace(/[<>&'"]/g, c => (
  { '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&#39;', '"': '&quot;' }[c]
))
export const cleanText = (value, max = 32) => typeof value === 'string'
  ? Array.from(value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim()).slice(0, max).join('')
  : ''
const count = (n, max = 1e9) => Number.isInteger(n) && n >= 0 && n <= max ? n : 0
const list = a => Array.isArray(a) ? a : []
const stamp = n => count(n, 8640000000000000)
const unique = a => [...new Set(a)]
export const hash = text => Array.from(String(text)).reduce((sum, c) =>
  Math.imul(sum ^ c.codePointAt(0), 16777619) >>> 0, 2166136261)

export function earnedTier(club) {
  return TIERS.findLastIndex(t => count(club?.xp) >= t.xp || count(club?.boards) >= t.boards)
}
export function tierGoal(index) {
  const tier = TIERS[index]
  return index ? `${tier.name} · ${tier.boards} board${tier.boards === 1 ? '' : 's'} or ${tier.xp} XP` : 'Ready now'
}

// Stable per edition, independent of catalog ordering. Keep new players' helmets available.
export function prepareCatalog(items) {
  const seen = new Set()
  const cards = items.filter(item => {
    if (!item || !/^[a-z0-9][a-z0-9_.-]{0,95}$/i.test(item.id) || seen.has(item.id)
        || item.id.startsWith('made-') || typeof item.name !== 'string' || !item.src) return false
    seen.add(item.id)
    return true
  }).map(item => {
    const roll = hash(item.id) % 100
    const helmet = /helmet/i.test(`${item.name} ${item.category}`)
    const tier = helmet && roll < 65 ? 0 : roll < 42 ? 0 : roll < 67 ? 1 : roll < 84 ? 2 : roll < 95 ? 3 : 4
    return { ...item, tier, effect: item.kind === 'animated' && !item.video ? Object.keys(EFFECTS)[roll % 4] : '' }
  })
  const first = isMatch => cards.find(x => !x.private && isMatch(x))
  const starters = unique([
    first(c => c.id === 'home-helmet-1'),
    first(c => /helmet/i.test(`${c.name} ${c.category}`)),
    first(c => c.id === 'art-22'),
    first(c => c.kind === 'animated' && /stadium/i.test(c.name)),
    first(c => c.style === 'Chibi'),
    first(c => /snack/i.test(c.category)),
    first(c => c.kind === 'animated'),
    first(c => c.kind === 'house'),
    ...cards.filter(c => !c.private), ...cards
  ].filter(Boolean)).slice(0, 5)
  for (const card of starters) card.tier = 0
  if (!cards.some(c => c.kind === 'animated' && !c.tier)) {
    const animated = first(c => c.kind === 'animated')
    if (animated) animated.tier = 0
  }
  cards.forEach(c => { c.rarity = RARITIES.includes(c.rarity) ? c.rarity : RARITIES[Math.min(3, c.tier)] })
  return { cards, starters: starters.map(c => c.id) }
}

// Include a small public foil series using the same curated illustrations.
// This keeps animation available even on builds without local-only videos.
const foilSource = catalog.filter(c => c.kind === 'house' && !c.private && c.id !== 'home-helmet-1')
const uniqueCategories = new Map(foilSource.map(c => [c.category, c]))
const foils = unique([...uniqueCategories.values(), ...foilSource]).slice(0, 8).map(c => ({
  ...c, id: 'foil-' + c.id, kind: 'animated', category: 'Foil series', name: c.name + ' · Foil'
}))
// Preserve legacy exhibition titles for search and the examples gallery.
// Always inherit publication status from the screened catalog.
// The original sideline celebration stays in the local collection. Use the
// approved crowd scene for a public edition when that image is unavailable.
const victory = catalog.some(c => c.id === 'art-31') ? 'art-31' : 'art-30'
const exhibition = new Map([
  ['art-26', ['Digital Champion', 'Epic']], ['art-81', ['Neon Stadium', 'Rare']],
  [victory, ['Victory Moment', 'Legendary']], ['art-22', ['Abstract Game', 'Rare']]
])
const alternateNames = new Map([
  ['art-361', '16-Bit Receiver'], ['art-368', 'Anime Linebacker'], ['clip-1', 'Running Back Elite']
])
const originals = catalog.map(c => {
  const sample = exhibition.get(c.id)
  if (sample) return { ...c, kind: 'prompt', alias: sample[0], rarity: sample[1] }
  return { ...c, alias: alternateNames.get(c.id) }
})
const referees = [
  ['retro', 'Retro Referee', 'Retro', 'flags-retro'],
  ['chibi', 'Chibi Referee', 'Chibi', 'style-378'],
  ['sketch', 'Sketch Style', 'Sketch', 'flags-sketch'],
  ['sticker', 'Sticker Style', 'Sticker', 'flags-sticker']
].map(([id, name, style, asset]) => ({
  id: 'flags-' + id, name, category: 'Referee series', style, src: 'media/' + asset + '.webp', kind: 'animated'
}))
export const { cards, starters } = prepareCatalog([...originals, ...foils, ...referees])
const library = new Map(cards.map(c => [c.id, c]))
const effects = Object.keys(EFFECTS)
export const publicMarker = id => library.has(id) && !library.get(id).private ? id : ''
const owned = s => new Set([...s.collected, ...s.custom.map(c => c.id)])
export const getCard = (id, s = current()) => library.get(id) || s.custom.find(c => c.id === id)

const validArt = (src, max) => typeof src === 'string' && src.length <= max &&
  /^data:image\/(?:webp;base64,UklGR|png;base64,iVBORw0KGgo)[A-Za-z0-9+/]{30,}={0,2}$/.test(src)
function cleanCustom(c) {
  if (typeof c?.id !== 'string' || !/^made-[a-f0-9]{24}$/.test(c.id)
      || !cleanText(c.name) || !['signature', 'color', 'drawing', 'prompt', 'animated'].includes(c.kind)
      || !validArt(c.src, 125000)) return
  return {
    id: c.id, name: cleanText(c.name), kind: c.kind, created: stamp(c.created),
    src: c.src, private: true, tier: 0, category: 'Made by me', style: TYPES[c.kind],
    strip: c.kind === 'animated' && validArt(c.strip, 224000) ? c.strip : '',
    rarity: c.kind === 'animated' ? 'Epic' : c.kind === 'prompt' || c.kind === 'drawing' ? 'Rare' : 'Common',
    effect: c.kind === 'animated' ? (effects.includes(c.effect) ? c.effect : 'glint') : ''
  }
}

const counters = st => ({
  squares: count(st?.squares), games: count(st?.games), wins: count(st?.wins),
  last: stamp(st?.last), added: stamp(st?.added)
})
// The same origin may occasionally serve a reduced catalog. Keep just
// recognized serial numbers and play counters for absent editions. They
// cannot render, appear in an export or enter a room until reinstalled.
const serial = id => typeof id === 'string' && /^(?:(?:foil-)?(?:art|home-helmet)-\d{1,5}|clip-\d{1,3}|flags-(?:retro|sketch|sticker|chibi))$/.test(id)
export function normalize(data) {
  const x = data || {}
  const seen = new Set()
  const custom = list(x.custom).slice(0, LIMIT).map(cleanCustom).filter(c => {
    if (!c || seen.has(c.id)) return false
    seen.add(c.id)
    return true
  })
  const saved = new Map()
  for (const record of list(x.unavailable).slice(0, 512)) {
    if (serial(record?.id)) saved.set(record.id, record)
  }
  const claims = unique([...starters, ...list(x.collected).filter(id => library.has(id) || serial(id)), ...saved.keys()])
  const collected = claims.filter(id => library.has(id))
  const prizeIds = new Set(list(x.prizes))
  const prize = id => prizeIds.has(id) || saved.get(id)?.prize === true
  const unavailable = claims.filter(id => !library.has(id)).slice(0, 512).map(id => ({
    id, prize: prize(id), stats: counters(x.stats?.[id] || saved.get(id)?.stats)
  }))
  const ids = owned({ collected, custom })
  const equipped = ids.has(x.equipped) ? x.equipped : collected[0] || custom[0]?.id || ''
  const featured = unique(list(x.featured).filter(id => ids.has(id))).slice(0, 3)
  const bookmarks = []
  for (const mark of list(x.bookmarks).slice(0, 12)) {
    const guest = readLocker(mark?.link)
    if (!guest) continue
    const link = lockerFragment(guest.ids, guest.tier)
    if (!bookmarks.some(b => b.link === link)) bookmarks.push({ link, views: count(mark.views) })
  }
  const stats = Object.create(null)
  for (const id of ids) {
    const st = x.stats?.[id] || saved.get(id)?.stats
    if (!st) continue
    stats[id] = counters(st)
  }
  return {
    custom, collected, equipped, featured: x.featured ? featured : collected.slice(0, 3), stats, bookmarks,
    unavailable, prizes: collected.filter(id => prize(id) && library.get(id)?.kind === 'house'),
    number: typeof x.number === 'string' && /^\d{1,2}$/.test(x.number) ? x.number.padStart(2, '0') : '07',
    color: COLORS.includes(x.color) ? x.color : '',
    tier: Number.isInteger(x.tier) && x.tier >= 0 && x.tier < TIERS.length ? x.tier : null,
    chime: x.chime === true, motion: x.motion !== false
  }
}

// Read once during a render. Always refresh before changing anything, so a
// second tab can add a card without the first tab silently losing it.
let cache, sessionOnly = false, unreadable = false
export const isSession = () => sessionOnly || unreadable
export const hasUnreadableSave = () => unreadable
export function current(refresh = false) {
  if (!cache || (refresh && !sessionOnly)) {
    let input
    try { input = globalThis.localStorage.getItem(STORAGE) }
    catch { sessionOnly = true }
    if (!sessionOnly || !cache) {
      try {
        const data = input === null ? {} : input?.length <= 1_900_000 && JSON.parse(input)
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error()
        cache = normalize(data)
        unreadable = false
      } catch {
        // Keep the original storage entry intact for recovery. Automatic
        // board-use counters must never replace a damaged collection.
        if (!cache || !unreadable) cache = normalize()
        unreadable = true
      }
    }
  }
  return cache
}

const full = 'Storage is full. Download your design, then remove an older custom marker and try again.'
export function change(update) {
  const next = normalize(current(true))
  const error = update(next)
  if (error) return error
  const normalized = normalize(next)
  const json = JSON.stringify(normalized)
  if (json.length > 1_800_000) return full
  if (!isSession()) {
    try { globalThis.localStorage.setItem(STORAGE, json) }
    catch (e) {
      if (e?.name !== 'SecurityError') return full
      sessionOnly = true
    }
  }
  cache = normalized
  return ''
}

export function saveCustom({ name, kind, src, effect, strip, equip = false }) {
  const uid = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('')
  const card = cleanCustom({ name, kind, src, strip, effect, id: 'made-' + uid, created: Date.now() })
  if (!card) return { error: 'Give this marker a name and a valid picture.' }
  const error = change(s => {
    if (s.custom.length >= LIMIT) return `Your ${LIMIT} custom slots are full. Export a marker and remove it to free a slot.`
    s.custom.unshift(card)
    if (equip) s.equipped = card.id
    s.stats[card.id] = { added: card.created }
  })
  return error ? { error } : { id: card.id }
}

export function claim(id, club, equip = false) {
  return change(s => {
    if (!owned(s).has(id)) {
      const item = library.get(id)
      if (!item) return 'That marker is no longer available.'
      if (item.tier > earnedTier(club)) return `Unlock with ${tierGoal(item.tier)}.`
      s.collected.push(id)
      s.stats[id] = { added: Date.now() }
    }
    if (equip) s.equipped = id
  })
}

export function recordMarkerUse(id, { squares = 0, games = 0, wins = 0 } = {}) {
  if (!count(squares) && !count(games) && !count(wins)) return false
  return !change(s => {
    if (!owned(s).has(id)) return 'Unknown marker.'
    const st = s.stats[id] || {}
    s.stats[id] = { ...st, last: Date.now(),
      squares: (st.squares || 0) + count(squares), games: (st.games || 0) + count(games),
      wins: (st.wins || 0) + count(wins) }
  })
}

export const getEquipped = () => current().equipped
export const hasSignature = () => current().custom.some(c => c.kind === 'signature' || c.kind === 'color')
export const prizeCount = (club, s = current()) =>
  Math.max(0, count(club?.hits) - s.prizes.length - list(s.unavailable).filter(c => c.prize).length)
export function awardArt(id, club) {
  return change(s => {
    if (!prizeCount(club, s)) return 'Win a quarter to earn another house pick.'
    if (library.get(id)?.kind !== 'house' || s.collected.includes(id)) return 'Choose a house illustration you do not own yet.'
    s.prizes.push(id)
    s.collected.push(id)
    s.stats[id] = { added: Date.now() }
  })
}
export function listMarkers(s = current()) {
  const ids = unique([s.equipped, ...s.custom.map(c => c.id), ...s.collected])
  return ids.map(id => getCard(id, s)).filter(Boolean).map(({ id, name }) => ({ id, name }))
}

export function lockerFragment(ids, tier) {
  const safe = unique(list(ids).map(publicMarker).filter(Boolean)).slice(0, 9)
  return safe.length ? '#locker=' + encodeURIComponent(JSON.stringify([1, count(tier, TIERS.length - 1), ...safe])) : ''
}

export function readLocker(fragment = globalThis.location?.hash) {
  if (typeof fragment !== 'string' || !fragment.startsWith('#locker=') || fragment.length > 1250) return null
  try {
    const raw = JSON.parse(decodeURIComponent(fragment.slice(8)))
    if (!Array.isArray(raw) || raw.length < 3 || raw.length > 11) return null
    const [version, tier, ...ids] = raw
    if (version !== 1 || tier !== count(tier, TIERS.length - 1) || !ids.every(publicMarker)
        || ids.length !== new Set(ids).size) return null
    return { tier, ids }
  } catch { return null }
}

export function toggleBookmark(guest) {
  const link = lockerFragment(guest.ids, guest.tier)
  if (!link || !readLocker(link)) return 'Only public locker links can be saved.'
  return change(s => {
    const i = s.bookmarks.findIndex(b => b.link === link)
    if (i >= 0) s.bookmarks.splice(i, 1)
    else if (s.bookmarks.length === 12) return 'Your 12 saved slots are full. Open a saved locker and remove it first.'
    else s.bookmarks.unshift({ link, views: 0 })
  })
}
