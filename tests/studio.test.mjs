import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  STORAGE, cards, starters, current, normalize, prepareCatalog, change, saveCustom, claim, recordMarkerUse,
  getEquipped, listMarkers, publicMarker, lockerFragment, readLocker, earnedTier, RARITIES, TIERS,
  hasSignature, hasUnreadableSave, awardArt, prizeCount, toggleBookmark
} from '../public/play/studio-store.mjs'
import { markerHTML } from '../public/play/studio.mjs'
import { createPractice, readPractice, setClock, selectDown } from '../public/play/studio-practice.mjs'
import { imageDimensions, recipe, SUBJECTS, PALETTES, STYLES, artBrief, signatureName, contrast,
  signatureInput, signatureVariation, signatureSVG, PENS, DEVICE_FONTS, INKS, CLASSICS, printOptions } from '../public/play/studio-art.mjs'

const data = new Map()
let reject = false
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: key => data.get(key) || null,
    setItem(key, value) {
      if (reject) throw new DOMException('Too much data', 'QuotaExceededError')
      data.set(key, value)
    }
  }
})
const reset = () => { data.clear(); reject = false; current(true) }
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAD0lEQVQYV2NkYGD4z0AEYBxVAAA6hAEPEpnzIgAAAABJRU5ErkJggg=='
const rookie = { xp: 0, boards: 0 }
const master = { xp: 1400, boards: 0 }

test('starter pack always has an original helmet and usable animated marker', () => {
  reset()
  assert.equal(getEquipped(), 'home-helmet-1')
  assert.equal(new Set(starters).size, starters.length)
  assert.equal(new Set(cards.map(c => c.id)).size, cards.length)
  assert(starters.every(id => cards.find(c => c.id === id)?.tier === 0))
  assert(starters.some(id => cards.find(c => c.id === id)?.kind === 'animated'))
  assert.equal(listMarkers().length, starters.length)
  assert.match(markerHTML(undefined, 0), /width:100%;height:100%/)
  assert.match(markerHTML(undefined, '0;position:fixed'), /width:40px/)
  assert.equal(markerHTML('unknown'), '')
  assert.deepEqual(new Set(cards.map(c => c.rarity)), new Set(RARITIES))
  assert.deepEqual(new Set(cards.map(c => c.tier)), new Set([0, 1, 2, 3, 4]))
})

test('all original helmets are self-contained named SVGs and cataloged', async () => {
  for (let i = 1; i <= 8; i++) {
    const id = 'home-helmet-' + i
    const c = cards.find(card => card.id === id)
    assert(c && !c.private && c.category.includes('Helmet'))
    const file = await readFile(new URL('../public/play/' + c.src, import.meta.url), 'utf8')
    assert(file.includes('<title>' + c.name + '</title>'))
    assert.doesNotMatch(file, /<script|<image|<foreignObject|href=|onload=/i)
  }
})

test('all four exhibition titles stay searchable using screened art for the installed catalog', () => {
  for (const [alias, rarity] of [
    ['Digital Champion', 'Epic'], ['Neon Stadium', 'Rare'],
    ['Victory Moment', 'Legendary'], ['Abstract Game', 'Rare']
  ]) {
    const entries = cards.filter(c => c.alias === alias)
    assert.equal(entries.length, 1, alias)
    const [card] = entries
    assert.equal(card.kind, 'prompt')
    assert.equal(card.rarity, rarity)
    if (alias === 'Victory Moment') {
      assert.equal(card.id, cards.some(c => c.id === 'art-31') ? 'art-31' : 'art-30')
    }
    assert.equal(publicMarker(card.id), card.private ? '' : card.id)
  }
})

test('catalog adapts to missing categories, invalid and private IDs', () => {
  const src = 'marker.webp'
  const input = [
    { id: 'local', name: 'Example', private: true, src },
    { id: 'local', name: 'Duplicate', src },
    { id: 'bad" onclick="', name: 'Other', src },
    { id: 'made-user', name: 'Other', src },
    { id: 'ball', name: 'Pigskin', src }
  ]
  const result = prepareCatalog(input)
  assert.deepEqual(result.cards.map(c => c.id), ['local', 'ball'])
  assert.deepEqual(prepareCatalog([]), { cards: [], starters: [] })
  assert.equal(publicMarker('random'), '')
  for (const card of cards) assert.equal(publicMarker(card.id), card.private ? '' : card.id)
})

test('boards or XP independently unlock each style, claims are idempotent', () => {
  reset()
  for (let i = 0; i < TIERS.length; i++) {
    assert.equal(earnedTier({ xp: TIERS[i].xp }), i)
    assert.equal(earnedTier({ boards: TIERS[i].boards }), i)
    const { id } = cards.find(c => c.tier === i && !starters.includes(c.id))
    if (i) assert.match(claim(id, rookie, true), /Unlock/)
    assert.equal(claim(id, { xp: TIERS[i].xp }, true), '')
    assert.equal(claim(id, master), '')
    assert.equal(listMarkers().filter(c => c.id === id).length, 1)
    assert.equal(getEquipped(), id)
  }
  assert.equal(earnedTier({ xp: -1, boards: Number.MAX_VALUE }), 0)
  assert.match(claim('forged', master, true), /no longer available/)
})

test('use stats respect marker ownership and reject invalid counts', () => {
  reset()
  const id = getEquipped()
  assert(recordMarkerUse(id, { games: 1, squares: 3 }))
  assert(recordMarkerUse(id, { wins: 2 }))
  assert(!recordMarkerUse('unowned', { squares: 2 }))
  assert(!recordMarkerUse(id, { games: -3, squares: 0.5, wins: 'abc' }))
  const { games, squares, wins, last } = current(true).stats[id]
  assert.equal(games, 1)
  assert.equal(squares, 3)
  assert.equal(wins, 2)
  assert(last > 0)
})

test('corrupt storage never provides markup, IDs, colors, effects or unexpected fields', () => {
  reset()
  const id = 'made-' + 'a'.repeat(24)
  const unsafe = { id, name: 'bad', src: 'data:image/svg+xml,<svg onload="alert(1)"/>', kind: 'animated' }
  const s = normalize({
    number: 'x', chime: 'true', color: '#f00;position:fixed', featured: ['nonexistent'],
    collected: ['constructor', 'made-test'], equipped: 'made-test', tier: 21,
    custom: [unsafe, { ...unsafe, src: png, strip: 'data:text/html,abc', effect: '" onmouseover="' }, { ...unsafe, src: png }],
    other: 'secret'
  })
  assert.equal(s.number, '07')
  assert.equal(s.tier, null)
  assert.equal(s.color, '')
  assert.equal(s.chime, false)
  assert.equal(s.custom.length, 1)
  assert.equal(s.custom[0].effect, 'glint')
  assert.equal(s.custom[0].strip, '')
  assert.equal(s.equipped, starters[0])
  assert.deepEqual(s.featured, [])
  assert.equal(s.other, undefined)
  data.set(STORAGE, '{')
  assert.deepEqual(current(true).collected, starters)
  assert(hasUnreadableSave())
  recordMarkerUse(starters[0], { games: 1 })
  assert.equal(data.get(STORAGE), '{')
  assert.equal(current(true).stats[starters[0]].games, 1)
  reset()
  assert(!hasUnreadableSave())
})

test('smaller catalogs preserve local-only claims and stats but never expose unavailable cards', () => {
  const missing = 'art-99999'
  const s = normalize({
    collected: [missing, 'fake', 'made-any', missing], featured: [missing], prizes: [missing],
    equipped: missing, stats: { [missing]: { wins: 4, label: 'Do not save' } }
  })
  assert.equal(listMarkers(s).some(c => c.id === missing), false)
  assert.equal(publicMarker(missing), '')
  assert.equal(lockerFragment([missing], 0), '')
  assert.equal(s.unavailable.length, 1)
  assert.equal(s.unavailable[0].stats.wins, 4)
  assert(!JSON.stringify(s).includes('Do not save'))
  assert.equal(prizeCount({ hits: 2 }, s), 1)
  assert.deepEqual(normalize(s), s)
  const available = cards.find(c => c.kind === 'house' && !starters.includes(c.id)).id
  s.unavailable[0].id = available
  const restored = normalize(s)
  assert.equal(restored.stats[available].wins, 4)
  assert.deepEqual(restored.unavailable, [])
  assert.deepEqual(restored.prizes, [available])
  assert(restored.collected.includes(available))
})

test('custom markers save locally, reject unsafe sources, and never enter share fragments', () => {
  reset()
  assert(saveCustom({ name: 'Testing', kind: 'drawing', src: 'https://example.test/a.png' }).error)
  const { id } = saveCustom({ name: '<b>private name</b>', kind: 'drawing', src: png })
  assert(id)
  assert.equal(claim(id, rookie, true), '')
  assert.equal(current(true).equipped, id)
  assert.doesNotMatch(markerHTML(), /private name|<b>/)
  assert.equal(publicMarker(id), '')
  assert.equal(lockerFragment([id], 1), '')
  assert.equal(change(s => { s.featured = [id] }), '')
  const fragment = lockerFragment([id, starters[0], starters[0], 'unknown'], 2)
  assert.deepEqual(readLocker(fragment), { ids: [starters[0]], tier: 2 })
  assert(!decodeURIComponent(fragment).includes('private'))
  assert.equal(change(s => { s.custom.length = 0 }), '')
  assert.equal(current().equipped, starters[0])
  assert.deepEqual(current().featured, [])
})

test('visitor links carry no names or activity and strict validation rejects unsupported versions', () => {
  const id = starters[0]
  for (const link of ['#x', '#locker=%ZZ', '#locker=0', '#locker=' + 'a'.repeat(1400),
    ...[[1, 1], [1, 5, id], [1, '1', id], [2, 1, id], [1, 0, 'unknown'], [1, 0, id, id], [1, 1, id, 3]]
      .map(x => '#locker=' + encodeURIComponent(JSON.stringify(x)))]) assert.equal(readLocker(link), null)
  assert.equal(readLocker(lockerFragment(cards.map(c => c.id), 4)).ids.length, 9)
})

test('writes refresh newer changes from other tabs, quota failures preserve the last good state', () => {
  reset()
  const state = current()
  data.set(STORAGE, JSON.stringify({ ...state, number: '91' }))
  assert.equal(change(s => { s.motion = false }), '')
  assert.equal(current().number, '91')
  const before = data.get(STORAGE)
  reject = true
  assert.match(saveCustom({ name: 'Sketch', kind: 'drawing', src: png }).error, /Storage is full/)
  assert.equal(data.get(STORAGE), before)
  assert.equal(current().custom.length, 0)
  reject = false
})

test('prompt recipes honor keywords and always materialize supported motifs and patterns', () => {
  const config = recipe('violet fox sunburst')
  assert.deepEqual(config, recipe('VIOLET FOX SUNBURST'))
  assert.equal(SUBJECTS[config.subject][0], 'Fox')
  assert.equal(STYLES[config.style], 'Sunburst')
  assert.equal(PALETTES[config.palette][0], 'Violet')
  assert.notEqual(config.seed, recipe('violet fox sunburst', 1).seed)
  assert.match(artBrief('violet fox', config, 'Sticker'), /Sticker/)
  for (const [i, [word]] of SUBJECTS.entries()) assert.equal(recipe(word).subject, i)
  for (const [i, word] of STYLES.entries()) assert.equal(recipe(word).style, i)
  for (const [i, [word]] of PALETTES.entries()) assert.equal(recipe(word).palette, i)
  assert.equal(signatureName('Alex Rookie'), 'Alex R.')
  assert.equal(contrast('#ffffff', '#ffffff'), 1)
  assert.equal(contrast('#ffffff', '#000000'), 21)
})

test('check image signatures and dimensions before decoding', () => {
  const file = Buffer.from(png.split(',')[1], 'base64')
  assert.deepEqual(imageDimensions(file, 'image/png'), [8, 8])
  assert.equal(imageDimensions(file, 'image/jpeg'), null)
  assert.equal(imageDimensions(file, 'image/svg+xml'), null)
  const webp = Buffer.alloc(35)
  webp.write('RIFF'); webp.write('WEBPVP8X', 8); webp.writeUInt16LE(123, 24); webp.writeUInt16LE(321, 27)
  assert.deepEqual(imageDimensions(webp, 'image/webp'), [124, 322])
  const jpg = Buffer.alloc(40)
  jpg.set([255, 216, 255, 192, 0, 12, 8, 0, 14, 0, 20])
  assert.deepEqual(imageDimensions(jpg, 'image/jpeg'), [20, 14])
  for (let i = 0; i < 40; i++) imageDimensions(jpg.subarray(0, i), 'image/jpeg')
})

test('a quarter win can unlock exactly one house illustration early', () => {
  reset()
  const [a, b] = cards.filter(c => c.kind === 'house' && c.tier >= 2)
  const winner = { ...rookie, hits: 1 }
  assert.equal(prizeCount(winner), 1)
  assert(awardArt(a.id, rookie))
  assert(awardArt(starters[0], winner))
  assert.equal(awardArt(a.id, winner), '')
  assert.equal(prizeCount(winner, current(true)), 0)
  assert(awardArt(b.id, winner))
  assert.equal(claim(a.id, rookie, true), '')
  assert.equal(getEquipped(), a.id)
  assert.deepEqual(current().prizes, [a.id])
})

test('signature onboarding, variations and downloads respect private text', () => {
  reset()
  assert(!hasSignature())
  assert.equal(signatureInput("D’Arcy", 'a').text, 'D’Arcy A.')
  assert.equal(signatureInput('Ace', '').text, 'Ace')
  assert(signatureInput('A'.repeat(31), '').error)
  assert(signatureInput('Ace', '<').error)
  const result = saveCustom({ name: 'Rookie', kind: 'signature', src: png, equip: true })
  assert.equal(getEquipped(), result.id)
  assert(hasSignature())
  assert.equal(publicMarker(result.id), '')
  assert.equal(INKS[0][1], '#000000')
  for (const [, fg, bg] of INKS) assert(contrast(fg, bg) >= 3)
  assert.equal(PENS.length, 14)
  PENS.forEach(([, font], i) => {
    assert.deepEqual(signatureVariation('Rookie', i), signatureVariation('Rookie', i))
    const svg = signatureSVG('<script>bad</script>', i, '#202442', '#ffeedd', 'gradient', '#aabbff')
    assert(svg.includes(font))
    assert(!svg.includes('<script>'))
    assert(svg.includes('&lt;script&gt;'))
  })
})

test('all 19 original signature families have explicit paths and SVG exports reject overrides outside the menu', () => {
  const bundled = new Set(PENS.map(([, family]) => family))
  assert.equal(bundled.size, 7)
  assert.equal(DEVICE_FONTS.length, 12)
  assert.deepEqual(new Set([...bundled, ...DEVICE_FONTS]), new Set([
    'Patrick Hand', 'Caveat', 'Shadows Into Light', 'Reenie Beanie', 'CAC Champagne', 'The Girl Next Door',
    'Arizona', 'Black Jack', 'La Luxes Script', 'Qwigley', 'Pinyon Script', 'Madelyn', 'Warm Script',
    'Stephen Type', 'Alamanda', 'Violet Bee', 'Majesty', 'Snell Roundhand', 'Citadel Script'
  ]))
  const args = ['Ace', 4, '#202442', '#fffdf7', 'gradient', '#c84428']
  for (const family of DEVICE_FONTS) {
    const svg = signatureSVG(...args, family)
    assert(svg.includes(`font-family="${family}, cursive"`))
    assert(!svg.includes('local('))
  }
  assert.equal(signatureSVG(...args, 'Unknown'), signatureSVG(...args))
  assert.equal(signatureSVG(...args, '"><script>'), signatureSVG(...args))
})

test('the eight legacy print recipes resolve to supported settings', () => {
  assert.equal(CLASSICS.length, 8)
  for (const [, subject, palette, style, , Energy, Background, Framing, Finish] of CLASSICS) {
    assert(SUBJECTS[subject] && PALETTES[palette] && STYLES[style])
    assert.deepEqual(printOptions({ Energy, Background, Framing, Finish }), { Energy, Background, Framing, Finish })
  }
})

test('optional creation practice compares four treatments and its clock pauses without affecting saved art', () => {
  const state = createPractice()
  assert.equal(readPractice(state, 5).time, '60:00')
  setClock(state, 5)
  assert.equal(readPractice(state, 1005).time, '59:59')
  setClock(state, 2005, true)
  assert.equal(readPractice(state, 50005).time, '59:58')
  setClock(state, 50005)
  assert(!readPractice(state, 3650005).running)
  assert.equal(readPractice(state, 3650005).time, '00:00')
  setClock(state, 3650005)
  assert(readPractice(state, 3650005).running)
  for (const target of [40, 70]) {
    state.target = target
    state.count = target === 40 ? 21 : 30
    assert.match(readPractice(state, 0).tip, /Dali/)
    state.count = target + 1
    assert.match(readPractice(state, 0).tip, /reached/)
  }
  const config = recipe('blue owl')
  const variants = [0, 1, 2, 3].map(index => selectDown(index, config, printOptions()))
  for (const getter of [x => x.config.style, x => x.print.Finish, x => x.effect]) {
    assert.equal(new Set(variants.map(getter)).size, 4)
  }
  assert(variants.every(t => t.config.subject === config.subject && t.config.palette === config.palette))
})

test('only public built-in selections can be bookmarked and pins are reversible', () => {
  reset()
  const id = cards.find(c => !c.private).id
  const guest = { ids: [id, 'fake-id', 'made-' + 'a'.repeat(24)], tier: 3 }
  assert.equal(toggleBookmark(guest), '')
  assert.deepEqual(readLocker(current().bookmarks[0].link), { ids: [id], tier: 3 })
  assert.equal(toggleBookmark(guest), '')
  assert.equal(current(true).bookmarks.length, 0)
  assert.deepEqual(normalize({ bookmarks: [{ link: '#locker=private' }] }).bookmarks, [])
})
