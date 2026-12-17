// Original screen-print motifs. Prompt matching is entirely deterministic
// and offline. The player can copy the full brief into an AI app by choice.
import { hash, cleanText, escapeHTML as h } from './studio-store.mjs'

export const SIZE = 512
// These names complete the original 19-family list alongside the seven
// bundled handwriting families. They are labels only, never CSS sources.
export const DEVICE_FONTS = Object.freeze([
  'CAC Champagne', 'Arizona', 'Black Jack', 'La Luxes Script', 'Madelyn', 'Warm Script',
  'Stephen Type', 'Alamanda', 'Violet Bee', 'Majesty', 'Snell Roundhand', 'Citadel Script'
])
export const signatureFamily = (pen, selected) => DEVICE_FONTS.includes(selected) ? selected : PENS[pen][1]
export const PENS = [
  ['Casual', 'Patrick Hand', 0, 0, 0],
  ['Elegant', 'Pinyon Script', 5, 1, 0],
  ['Professional', 'The Girl Next Door', 15, 0, -6],
  ['Artistic', 'Qwigley', 3, 1, 0],
  ['Casual II', 'Caveat', -2, 0, 0],
  ['Elegant II', 'Qwigley', 6, 1, -3],
  ['Professional II', 'Shadows Into Light', 4, 0, -7],
  ['Artistic II', 'Pinyon Script', 2, 1, 5],
  ['Modern', 'Reenie Beanie', 12, 0, -6],
  ['Handwritten', 'Patrick Hand', 7, 1, -2],
  ['Cursive', 'Qwigley', 0, 1, -8],
  ['Bold', 'Caveat', 7, 0, 2],
  ['Script', 'Pinyon Script', 2, 1, -5],
  ['Formal', 'The Girl Next Door', 0, 0, 0]
]
const tipWidths = [2, 1.5, 2, 2.2, 2, 1.6, 1.9, 2.1, 1.4, 1.8, 2.2, 6, 1.6, 1.4]
const tracking = [.02, .05, .06, .04, .02, .06, .03, .05, .08, .04, .01, .04, .02, .07]
export const INKS = [
  ['Black', '#000000', '#fffdf7'],
  ['Orange', '#ed5925', '#fffdf7'], ['Blue', '#96abdc', '#202442'],
  ['Teal', '#004953', '#fffdf7'], ['Navy', '#002244', '#fffdf7'],
  ['Brown', '#8d594d', '#fffdf7'], ['Purple', '#6b46c1', '#fffdf7'],
  ['Green', '#059669', '#fffdf7'], ['Red', '#dc2626', '#fffdf7'],
  ['Ink', '#202442', '#fffdf7'], ['Cherry', '#ac2436', '#fff7ed'],
  ['Ocean', '#093b79', '#d6e9f6'], ['Orchid', '#5545b8', '#efe9ff'],
  ['Midnight', '#ffca61', '#202442'], ['Clay', '#933922', '#ffdac1'],
  ['Marine', '#fffdf7', '#175655'], ['Arrow', '#ffe7e4', '#713963']
]
export const PALETTES = [
  ['Violet', '#202442', '#7057cd', '#ffce68', '#fff9e9', /purple|violet|lavender|lilac/i],
  ['Sunset', '#461e30', '#dd5735', '#ffbb48', '#fff3da', /sunset|orange|amber|fire|rust/i],
  ['Coastal', '#102e52', '#2e79be', '#80dacf', '#fffbdf', /blue|coast|aqua|sea|teal|turquoise/i],
  ['Crimson', '#321d38', '#c63347', '#ffacd0', '#fff7e8', /ruby|red|pink|cherry|rose|crimson/i],
  ['Varsity', '#192447', '#327878', '#f6ae37', '#fff8d9', /varsity|gold|yellow|brass/i],
  ['Silver', '#242740', '#667794', '#d2ddf1', '#ffffff', /gray|silver|grey/i],
  ['Gridiron Classic', '#013369', '#d50a0a', '#bee4ff', '#ffffff', /gridiron|classic/i],
  ['Neon Nights', '#201346', '#ff006e', '#3a86ff', '#ffdf71', /neon|synthwave/i],
  ['90s Retro', '#352655', '#ff6b6b', '#4ecdc4', '#ffe66d', /nineties|retro/i],
  ['Pastel Pop', '#422442', '#ffb3ba', '#bae1ff', '#e2f9ef', /pastel|cotton candy/i],
  ['Monochrome', '#000000', '#666666', '#c7c7c7', '#ffffff', /black|monochrome/i],
  ['Chrome & Gold', '#3e2d32', '#cd7f32', '#c0c0c0', '#ffd700', /chrome|trophy/i],
  ['Golden Hour', '#462348', '#ff6b35', '#ffa500', '#ffefae', /golden hour/i],
  ['Midnight Blue', '#120d35', '#483d8b', '#999bff', '#f9edff', /midnight/i]
]
export const SUBJECTS = [
  ['Helmet', /helmet|headgear|facemask/i, 'Striped varsity helmet with a star on the ear guard'],
  ['Football', /football|pigskin|ball|touchdown/i, 'A leather game ball streaking toward the end zone'],
  ['Fox', /fox|mascot|fan|coach|player|quarterback/i, 'A clever fox mascot in a team headband'],
  ['Owl', /owl|bird|eagle/i, 'A determined owl with round goggles and striped feathers'],
  ['Popcorn', /popcorn|snack|soda|food/i, 'A striped carton overflowing with popcorn'],
  ['Pretzel', /pretzel|twist/i, 'A stadium pretzel with sea salt and a soft golden crust'],
  ['Pennant', /pennant|flag|banner/i, 'A vintage team pennant with a stitched edge'],
  ['Shield', /shield|badge|crest|star|emblem|medal/i, 'A five-point championship badge in a shield'],
  ['Hot dog', /hot ?dog|mustard/i, 'A stadium hot dog in a bun with zigzag mustard'],
  ['Shoulder pads', /pads|equipment/i, 'Pristine varsity shoulder pads ready for kickoff'],
  ['Number 88', /88|number|numeral/i, 'Athletic block numerals 88, bright and bold'],
  ['Pom-poms', /pom.?pom|cheer/i, 'Two cheerful pom-poms crossing at the handles'],
  ['Soda', /soda|drink|beverage/i, 'An ice-cold stadium drink with a bendy straw and ice'],
  ['Trophy', /trophy|cup|hardware/i, 'A gleaming championship trophy on a pedestal'],
  ['Star badge', /star badge|vintage badge/i, 'A vintage star badge with twin ribbons'],
  ['Pep squad', /foam finger|anime|pep squad/i, 'A tiny team mascot waving a number-one foam finger']
]
export const STYLES = ['Halftone', 'Sunburst', 'Pinstripe', 'Scatter']
export const RECIPES = [
  'Violet fox mascot in a headband, sunburst rays',
  'Orange helmet, vintage halftone dots',
  'Coastal blue football, diagonal pinstripes',
  'Gold pretzel with scattered stars',
  'Red popcorn carton, pinstripes',
  'Silver owl mascot with sunburst rays',
  'Violet championship shield with stars',
  'Crimson pennant stamped in halftone'
]
export const CLASSICS = [
  ['Stadium Snack', 8, 6, 0, 'Sticker', 'Balanced', 'Scene', 'Icon', 'Sticker border'],
  ['Locker Shelf', 9, 11, 2, 'Sketch', 'Chill', 'Scene', 'Bust', 'Plain'],
  ['Neon 88', 10, 7, 2, 'Pixel', 'Hype', 'Gradient', 'Icon', 'Outline glow'],
  ['Game Item', 11, 7, 1, 'Sticker', 'Hype', 'Scene', 'Bust', 'Outline glow'],
  ['Ice Cold', 12, 9, 3, 'Chibi', 'Chill', 'Gradient', 'Full', 'Holo sheen'],
  ['MVP Trophy', 13, 11, 1, 'Collector card', 'Hype', 'Gradient', 'Full', 'Holo sheen'],
  ['Vintage Badge', 14, 8, 0, 'Sketch', 'Chill', 'Plain', 'Icon', 'Grain'],
  ['Anime MVP', 15, 7, 3, 'Chibi', 'Hype', 'Gradient', 'Full', 'Sticker border']
]
export const FINISHES = {
  Energy: ['Balanced', 'Chill', 'Hype'],
  Background: ['Plain', 'Gradient', 'Scene'],
  Framing: ['Icon', 'Bust', 'Full'],
  Finish: ['Plain', 'Outline glow', 'Halftone', 'Sticker border', 'Holo sheen', 'Grain']
}
export function printOptions(values = {}) {
  return Object.fromEntries(Object.entries(FINISHES).map(([key, choices]) =>
    [key, choices.includes(values?.[key]) ? values[key] : choices[0]]))
}
export function suggestion(config, reference) {
  if (['Neon', 'Cyberpunk', 'Pixel'].includes(reference)) return [7, 'A bright magenta edge stands out against dark electric blue.']
  if ([4, 5, 8, 12].includes(config.subject)) return [12, 'Warm orange and gold make stadium snacks read clearly on small squares.']
  if ([7, 10, 13, 14].includes(config.subject)) return [11, 'Bronze and bright gold pick out a medal or number at a glance.']
  if (config.style === 3) return [13, 'A midnight field gives the scattered stars room to shine.']
  return [6, 'Red against deep blue keeps the outline clear even at board size.']
}
export function recipe(text, variation = 0) {
  const seed = hash(cleanText(text, 340).toLowerCase() + '|' + variation)
  const named = table => table.findIndex(([label]) => String(text).toLowerCase().includes(label.toLowerCase()))
  const match = named(SUBJECTS) >= 0 ? named(SUBJECTS) :
    SUBJECTS.findIndex(([, re]) => re.test(text))
  const color = named(PALETTES) >= 0 ? named(PALETTES) : PALETTES.findIndex(p => p[5].test(text))
  const style = [/halftone|dot/i, /sunburst|rays|sunshine/i, /stripe/i, /scatter|stars|confetti/i].findIndex(re => re.test(text))
  return {
    subject: match < 0 ? seed % SUBJECTS.length : match,
    palette: color < 0 ? (seed >>> 8) % PALETTES.length : color,
    style: style < 0 ? (seed >>> 4) % STYLES.length : style, seed
  }
}
export function artBrief(text, config, inspiration, guided = '', settings) {
  const [palette, ...swatches] = PALETTES[config.palette]
  const motif = SUBJECTS[config.subject][2]
  return [
    guided ? cleanText(guided, 180) + '.' : [cleanText(text, 340), motif + '.'].filter(Boolean).join('\n'),
    `Square sports collectible. ${STYLES[config.style]} background. ${palette} palette (${swatches.slice(0, 4).join(', ')}).`,
    inspiration && `Illustration direction: ${cleanText(inspiration, 60)}.`,
    settings && Object.entries(printOptions(settings)).map(([key, choice]) => key + ' · ' + choice).join(', '),
    'Create original art with a bold silhouette and clean outline. Keep the subject centered with a generous margin so it reads at 40 pixels. No captions, brands, logos or real people.'
  ].filter(Boolean).join('\n')
}
export function signatureName(name) {
  const parts = cleanText(name, 30).split(/\s+/)
  return cleanText(parts[0] + (parts.length > 1 ? ' ' + Array.from(parts.at(-1))[0].toUpperCase() + '.' : ''), 18) || 'Rookie'
}
export function contrast(a, b) {
  const lum = color => {
    const [r, g, bl] = color.slice(1).match(/../g).map(hex => {
      const v = parseInt(hex, 16) / 255
      return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
    })
    return .2126 * r + .7152 * g + .0722 * bl
  }
  const x = lum(a), y = lum(b)
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05)
}

function fillSheet(ctx, color) {
  ctx.fillStyle = color
  ctx.fillRect(0, 0, SIZE, SIZE)
}

export function signatureInput(first, last) {
  const start = cleanText(first, 32)
  const suffix = cleanText(last, 2)
  if (!/^[\p{L}][\p{L}\p{M}\s'’-]{0,29}$/u.test(start)) return { error: 'Use up to 30 letters, spaces, apostrophes or hyphens for your first name or nickname.' }
  if (suffix && !/^\p{L}$/u.test(suffix)) return { error: 'Use a single letter for the last initial, or leave it empty.' }
  return { text: start + (suffix ? ' ' + suffix.toUpperCase() + '.' : '') }
}
export function signatureVariation(label, pen) {
  const value = hash(label.trim().toLowerCase() + '|' + pen)
  return {
    slant: PENS[pen][2] + value % 5 - 2,
    size: 165 + ((value >>> 5) % 9) - 4,
    tracking: tracking[pen] + ((value >>> 10) % 3 - 1) / 100,
    width: tipWidths[pen] + ((value >>> 16) % 5 - 2) / 10
  }
}
export function writeSignature(ctx, label, pen, ink, paper, finish = 'plain', accent = ink, deviceFont) {
  fillSheet(ctx, paper)
  const family = signatureFamily(pen, deviceFont)
  const [,,, curve, angle] = PENS[pen]
  const variation = signatureVariation(label, pen)
  ctx.save()
  ctx.translate(256, 256)
  ctx.rotate(angle * Math.PI / 180)
  ctx.transform(1, 0, -Math.tan(variation.slant * Math.PI / 180), 1, 0, 0)
  ctx.font = `${variation.size}px "${family}", cursive`
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${variation.size * variation.tracking}px`
  if (finish === 'glow') { ctx.shadowColor = accent; ctx.shadowBlur = 14 }
  ctx.textBaseline = 'alphabetic'
  const m = ctx.measureText(label)
  const width = m.actualBoundingBoxRight + m.actualBoundingBoxLeft || m.width
  const scale = Math.min(1.45, 424 / Math.max(width, 1), 282 / Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent))
  ctx.save()
  ctx.scale(scale, scale)
  ctx.lineJoin = 'round'
  ctx.lineWidth = variation.width
  const x = m.actualBoundingBoxLeft - width / 2
  const y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
  const color = ctx.createLinearGradient(x, 0, x + width, 0)
  color.addColorStop(0, ink)
  color.addColorStop(1, accent)
  ctx.fillStyle = ctx.strokeStyle = finish === 'gradient' ? color : ink
  ctx.fillText(label, x, y)
  ctx.strokeText(label, x, y)
  ctx.restore()
  if (label) {
    ctx.lineCap = 'round'
    ctx.lineWidth = curve ? 5 : 8
    ctx.strokeStyle = ink
    ctx.beginPath()
    const base = Math.min(172, 36 + scale * (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 2)
    ctx.moveTo(-166, base)
    if (curve) ctx.bezierCurveTo(-43, base + 38, 201, base - 47, 166, base + 3)
    else ctx.lineTo(166, base - 12)
    ctx.stroke()
  }
  ctx.restore()
}

// Editable text for users with the corresponding font installed. A PNG is
// the portable option when exact lettering is needed on another device.
export function signatureSVG(label, pen, ink, paper, finish = 'plain', accent = ink, deviceFont) {
  const family = signatureFamily(pen, deviceFont)
  const [,,, curve, angle] = PENS[pen]
  const v = signatureVariation(label, pen)
  const line = curve ? 'M90 366C213 404 457 319 422 369' : 'M90 366L422 354'
  const color = finish === 'gradient' ? 'url(#ink)' : ink
  const length = Math.min(424, Array.from(label).length * 68)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<defs><linearGradient id="ink"><stop stop-color="${h(ink)}"/><stop offset="1" stop-color="${h(accent)}"/></linearGradient>
<filter id="glow"><feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="${h(accent)}"/></filter></defs>
<rect width="512" height="512" fill="${h(paper)}"/>
<g transform="rotate(${angle} 256 256)"${finish === 'glow' ? ' filter="url(#glow)"' : ''}>
<text transform="translate(256 302) skewX(${-v.slant})" fill="${h(color)}" stroke="${h(color)}" stroke-width="${v.width}" text-anchor="middle" font-family="${h(family)}, cursive" font-size="${v.size}" letter-spacing="${v.tracking}em" textLength="${length}" lengthAdjust="spacingAndGlyphs">${h(label)}</text>
<path d="${line}" fill="none" stroke="${h(ink)}" stroke-width="${curve ? 5 : 8}" stroke-linecap="round"/></g></svg>`
}
export function downloadSVG(svg) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  link.href = url
  link.download = 'football-squares-signature.svg'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function printMotif(ctx, { subject, palette, style, seed }, settings = printOptions()) {
  const [, ink, primary, accent, paper] = PALETTES[palette]
  const rotate = degrees => ctx.rotate(degrees * Math.PI / 180)
  const path = (shape, fill, line = ink, weight = 10) => {
    const p = typeof shape === 'string' ? new Path2D(shape) : shape
    if (fill) { ctx.fillStyle = fill; ctx.fill(p, 'evenodd') }
    if (line) { ctx.lineWidth = weight; ctx.strokeStyle = line; ctx.stroke(p) }
  }
  const oval = (x, y, r, fill, line = ink, weight = 10, ry = r) => {
    const p = new Path2D()
    p.ellipse(x, y, r, ry, 0, 0, Math.PI * 2)
    path(p, fill, line, weight)
  }
  const star = (x, y, r, fill, line = null, weight = 7) => {
    const p = new Path2D()
    for (let i = 0; i < 10; i++) {
      const a = (i - 2.5) * Math.PI / 5, d = i % 2 ? r * .47 : r
      p.lineTo(x + d * Math.cos(a), y + d * Math.sin(a))
    }
    p.closePath()
    path(p, fill, line, weight)
  }

  ctx.save()
  ctx.lineJoin = ctx.lineCap = 'round'
  if (settings.Background === 'Gradient') {
    const gradient = ctx.createLinearGradient(0, 0, SIZE, SIZE)
    gradient.addColorStop(0, ink); gradient.addColorStop(.6, primary); gradient.addColorStop(1, accent)
    fillSheet(ctx, gradient)
  } else fillSheet(ctx, (seed & 4) ? primary : ink)
  ctx.translate(256, 256)
  ctx.save()
  ctx.globalAlpha = settings.Energy === 'Hype' ? .47 : settings.Energy === 'Chill' ? .11 : .24
  rotate((seed % 47) - 23)
  if (style === 0) {
    for (let x = -360; x < 360; x += 24) {
      for (let y = -360; y < 360; y += 24) oval(x, y, 3 + Math.hypot(x, y) / 88, paper, null)
    }
  } else if (style === 1) {
    for (let i = 0; i < 18; i++) { path('M0 0L-38 -420H38Z', paper, null); rotate(20) }
  } else if (style === 2) {
    rotate(-30)
    for (let x = -390; x < 390; x += 32) {
      path(`M${x} -400v800m9 -800v800`, null, paper, 4)
    }
  } else {
    for (let x = -300; x < 390; x += 68)
      for (let y = -300; y < 390; y += 62) star(x + (y % 4 ? 28 : 0), y, 14, paper)
  }
  ctx.restore()
  if (settings.Background === 'Scene') {
    path('M-256 91Q0 0 256 91V256H-256Z', primary, paper, 6)
    path('M-256 148Q0 56 256 148M-256 209Q0 118 256 209', null, paper, 4)
    for (const x of [-211, 211]) {
      path(`M${x} -197V95`, null, ink, 13)
      for (const y of [-217, -197]) for (let n = -1; n <= 1; n++) oval(x + n * 19, y, 9, paper, ink, 3)
    }
  }
  if (settings.Framing === 'Full') ctx.scale(.85, .85)
  if (settings.Framing === 'Bust') ctx.scale(1.09, 1.09)
  oval(0, 8, 210, ink, null)
  oval(0, 0, 210, paper, ink, 8)
  oval(0, 0, 189, accent, ink, 7)
  oval(0, 0, 171, null, paper, 4)
  rotate((seed % 13 - 6) * (settings.Energy === 'Chill' ? .45 : settings.Energy === 'Hype' ? 2 : 1))
  star(-161, -142, 32, paper, ink, 6)
  star(164, 138, 25, paper, ink, 6)
  rotate((seed >>> 10) % 11 - 5)
  switch (SUBJECTS[subject][0]) {
    case 'Helmet':
      path('M-120 91Q-173 42 -142 -55C-102 -193 113 -164 135 -29L58 -13L44 56L-9 125Z', primary)
      path('M-51 -139Q25 -111 56 -11L96 -21Q79 -98 9 -141Q-19 -148 -51 -139Z', paper)
      path('M-112 -45Q-101 -71 -81 -80', null, paper, 9)
      star(-46, -23, 46, accent, ink)
      oval(-20, 58, 20, paper)
      const cage = 'M71 -10Q142 -8 149 9L145 80L119 119L8 67M32 30L144 44M91 43L92 103'
      path(cage, null, ink, 23)
      path(cage, null, paper, 9)
      break
    case 'Football':
      rotate(-38)
      path('M-184 0C-116 -133 117 -133 184 0C117 133 -117 133 -184 0Z', primary, ink, 13)
      path('M-173 9Q-31 38 177 3M-173 -6Q15 -39 177 -3', null, ink, 6)
      for (let i = 0; i < 2; i++) {
        path('M91 -80Q121 1 91 80Q108 76 131 57Q146 1 131 -57Q119 -69 91 -80Z', paper, ink, 7)
        ctx.scale(-1, 1)
      }
      path('M-66 0H66', null, ink, 30)
      path('M-66 0H66', null, accent, 12)
      for (let x = -50; x <= 50; x += 25) path(`M${x} -25v50`, null, paper, 13)
      break
    case 'Fox':
      path('M-126 -5L-137 -123Q-96 -118 -52 -87Q0 -112 52 -87Q96 -118 137 -123L126 -5L158 64L0 145L-158 64Z', primary)
      for (let i = 0; i < 2; i++) {
        path('M-111 -87L-102 -24L-66 -53Z', accent, ink, 7)
        path('M-144 62Q-105 19 -73 25L-35 61L0 53V138Z', paper, null)
        path('M-84 5L-36 21', null, ink, 12)
        oval(-55, 32, 11, ink, null, 0, 16)
        ctx.scale(-1, 1)
      }
      path('M-128 -48Q0 -86 128 -48L131 -7Q0 -41 -131 -7Z', paper, ink, 8)
      star(0, -45, 22, primary)
      path('M-24 74Q0 66 24 74Q7 102 0 102Q-5 102 -24 74Z', ink)
      break
    case 'Owl':
      path('M-119 -21L-136 -132L-45 -92Q0 -110 45 -92L136 -132L119 -21Q135 129 0 149Q-135 129 -119 -21Z', primary)
      for (let y = 75; y < 135; y += 24) path(`M-38 ${y}l19 12l19 -12l19 12l19 -12`, null, paper, 8)
      for (let i = 0; i < 2; i++) {
        oval(-62, -8, 65, paper)
        oval(-55, -6, 32, ink)
        oval(-44, -15, 10, paper, null)
        path('M-116 -69L-26 -43', null, ink, 19)
        ctx.scale(-1, 1)
      }
      path('M-21 38L0 13L21 38L0 65Z', accent)
      break
    case 'Popcorn':
      for (const [x, y] of [[-44, -89], [21, -99], [68, -78], [-94, -51], [95, -33], [-31, -33], [32, -35]]) {
        oval(x, y, 42, paper, ink, 8)
        path(`M${x - 17} ${y}q6 -18 23 -17`, null, accent, 9)
      }
      path('M-117 -35H117L77 136H-77Z', paper)
      for (let x = -72; x <= 72; x += 48) path(`M${x} -25L${x * .63} 125`, null, primary, 24)
      oval(0, 49, 59, accent, ink, 8)
      star(0, 49, 38, ink)
      break
    case 'Pretzel':
      const braid = 'M81 90C44 12 -68 -169 -136 -67C-201 30 -73 117 0 117C73 117 201 30 136 -67C68 -169 -44 12 -81 90'
      path(braid, null, ink, 71)
      path(braid, null, primary, 49)
      path('M-102 -77Q-69 -90 -42 -54M113 42Q76 93 24 93', null, accent, 8)
      for (const [x, y] of [[-116, 32], [0, 0], [64, -55], [-92, -64], [95, 17], [14, 120], [-47, 64], [-152, -17], [145, -31]]) {
        path(`M${x} ${y}l6 -8`, null, paper, 10)
      }
      break
    case 'Pennant':
      rotate(-18)
      path('M-114 -129V118', null, ink, 21)
      path('M-114 -129V118', null, paper, 7)
      path('M-114 -109L170 -28L-114 60Z', primary)
      path('M-79 -98V44', null, paper, 16)
      star(-8, -26, 50, paper, ink)
      oval(-114, -125, 17, accent)
      break
    case 'Shield':
      path('M-132 -101L0 -141L132 -101Q146 70 0 151Q-146 70 -132 -101Z', primary, ink, 13)
      path('M-105 -80L0 -111L105 -80Q115 41 0 117Q-115 41 -105 -80Z', null, paper, 7)
      star(0, -8, 99, paper, ink, 9)
      star(0, -8, 58, accent, ink, 7)
      break
    case 'Hot dog': {
      rotate(-33)
      const bun = 'M-101 -11H103'
      path(bun, null, ink, 166)
      path(bun, null, paper, 145)
      path('M-144 -9H144', null, ink, 90)
      path('M-144 -9H144', null, primary, 71)
      path('M-130 -7q15 -29 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0', null, accent, 13)
      path('M-136 39Q-97 23 2 33Q104 22 150 39Q148 92 86 95H-72Q-134 94 -136 39Z', paper)
      for (const x of [-89, -41, 7, 55, 99]) path(`M${x} 67l8 -9`, null, primary, 8)
      break
    }
    case 'Shoulder pads':
      path('M-95 -97H-45Q0 -36 45 -97H95L126 50L75 110H-75L-126 50Z', paper)
      for (let i = 0; i < 2; i++) {
        path('M25 -70Q53 -129 104 -104Q167 -83 166 12L115 30L92 90H22Q11 60 25 -70Z', primary)
        path('M83 -103Q135 -121 160 -64L181 -17L109 9L97 -27Q86 -29 63 -24Z', paper, ink, 9)
        path('M99 -47L153 -63', null, accent, 14)
        oval(50, 54, 10, accent, ink, 6)
        ctx.scale(-1, 1)
      }
      path('M-27 -12H27M-27 15H27M-27 42H27', null, ink, 11)
      break
    case 'Number 88':
      for (const x of [-66, 66]) {
        ctx.save()
        ctx.translate(x, 0)
        const eight = 'M-56 -86L-35 -110H35L56 -86V-24L38 -4L56 13V84L35 105H-35L-56 84V13L-38 -4L-56 -24Z M-15 -71H15V-29H-15Z M-15 20H15V65H-15Z'
        path(eight, primary, ink, 17)
        path(eight, primary, paper, 6)
        ctx.restore()
      }
      break
    case 'Pom-poms':
      for (let i = 0; i < 2; i++) {
        path('M-70 8L59 132', null, ink, 35)
        path('M-70 8L59 132', null, paper, 17)
        ctx.scale(-1, 1)
      }
      for (const x of [-77, 77]) {
        ctx.save()
        ctx.translate(x, -39)
        const pom = new Path2D()
        for (let k = 0; k < 38; k++) {
          const a = k * Math.PI / 19
          const r = k % 2 ? 56 : 95
          pom.lineTo(Math.cos(a) * r, Math.sin(a) * r)
        }
        pom.closePath()
        path(pom, x < 0 ? primary : paper, ink, 7)
        for (let j = 0; j < 8; j++) { rotate(45); path('M-5 -52L1 -31L-5 -18', null, x < 0 ? paper : primary, 8) }
        star(0, 0, 22, accent)
        ctx.restore()
      }
      break
    case 'Soda':
      path('M19 -55L53 -147L103 -165', null, ink, 33)
      path('M19 -55L53 -147L103 -165', null, paper, 16)
      path('M-100 -74H100L70 140H-70Z', primary)
      path('M-101 -100H101L111 -64H-111Z', paper)
      path('M-80 42L78 4M-74 83L79 45', null, paper, 14)
      oval(0, 31, 53, accent, ink, 8)
      star(0, 31, 38, primary, ink, 5)
      oval(-145, -35, 12, paper, ink, 6)
      oval(-130, -72, 7, paper, ink, 5)
      break
    case 'Trophy':
      path('M-90 -71H-150Q-138 30 -49 26M90 -71H150Q138 30 49 26', null, ink, 29)
      path('M-90 -71H-150Q-138 30 -49 26M90 -71H150Q138 30 49 26', null, paper, 13)
      path('M-107 -108H107Q97 6 23 40V72L66 93H-66L-23 72V40Q-97 6 -107 -108Z', paper)
      path('M-96 99H96L102 144H-102Z', primary)
      path('M-55 120H55M-116 -109H116', null, ink, 11)
      star(0, -41, 48, primary, ink, 7)
      break
    case 'Star badge':
      path('M-84 21L-123 142L-62 123L-37 156L0 53L42 156L70 120L125 140L83 21Z', primary)
      oval(0, -29, 116, paper)
      oval(0, -29, 97, primary, ink, 7)
      star(0, -29, 87, accent, ink, 8)
      star(0, -29, 47, paper)
      break
    case 'Pep squad':
      path('M-113 118Q-89 46 -25 48Q19 51 53 119Q-28 151 -113 118Z', primary)
      path('M-117 -47L-129 -111L-80 -88Q-41 -101 -3 -89L49 -111L43 -48Q61 17 -39 55Q-143 17 -117 -47Z', paper)
      path('M-116 -43Q-36 -67 44 -43L-5 -54L-58 -42L-87 -55Z', primary, ink, 8)
      oval(-75, -9, 11, ink, null, 0, 16)
      oval(-9, -9, 11, ink, null, 0, 16)
      path('M-54 8H-29L-42 21Z', primary, ink, 6)
      path('M79 95L43 12Q40 -9 61 0L79 11L78 -100Q81 -132 105 -111L113 -40Q137 -28 150 -4L142 83Z', primary)
      path('M94 14L109 6V52M97 52H124', null, paper, 10)
      star(-35, 93, 25, paper)
      break
  }
  ctx.restore()
}

export function applyFinish(ctx, finish) {
  if (finish === 'Plain') return
  ctx.save()
  if (finish === 'Outline glow' || finish === 'Sticker border') {
    ctx.strokeStyle = '#fffaf0'
    ctx.lineWidth = finish === 'Sticker border' ? 16 : 7
    if (finish === 'Outline glow') {
      ctx.shadowColor = '#99e6ff'
      ctx.shadowBlur = 24
    }
    ctx.beginPath()
    ctx.roundRect(18, 18, SIZE - 36, SIZE - 36, 50)
    ctx.stroke()
  } else if (finish === 'Holo sheen') {
    const tint = ctx.createLinearGradient(0, 0, SIZE, SIZE)
    const colors = ['#248cec55', '#8354ff00', '#fff57c66', '#ffabdf55', '#66e6ed00', '#c8c6ff55']
    colors.forEach((color, i) => tint.addColorStop(i / (colors.length - 1), color))
    fillSheet(ctx, tint)
  } else if (finish === 'Halftone') {
    ctx.fillStyle = '#16133344'
    for (let x = 0; x < SIZE; x += 12) for (let y = 0; y < SIZE; y += 12) {
      ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill()
    }
  } else if (finish === 'Grain') {
    const stamp = ctx.createRadialGradient(256, 256, 42, 256, 256, 362)
    stamp.addColorStop(0, '#ffdb9e06')
    stamp.addColorStop(1, '#54191670')
    fillSheet(ctx, stamp)
    ctx.fillStyle = '#fff7df44'
    for (let n = 0; n < 3600; n++) ctx.fillRect((n * 3569) % 509, (n * 7919) % 503, 2, 2)
  }
  ctx.restore()
}

// Limit compressed bytes AND pixels before decoding user-supplied files. MIME
// labels and extensions alone don't identify the formats supported by canvas.
export function imageDimensions(bytes, type) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 32) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const ascii = (at, n) => String.fromCharCode(...bytes.subarray(at, at + n))
  const u16 = i => view.getUint16(i)
  const u32 = i => view.getUint32(i)
  if (type === 'image/png' && u32(0) === 0x89504e47 && u32(4) === 0x0d0a1a0a
    && u32(8) === 13 && ascii(12, 4) === 'IHDR') return [u32(16), u32(20)]
  if (type === 'image/webp' && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    const little = n => view.getUint16(n, true)
    const u24 = n => little(n) + bytes[n + 2] * 65536
    const kind = ascii(12, 4)
    if (kind === 'VP8X') return [1 + u24(24), 1 + u24(27)]
    if (kind === 'VP8 ') return [little(26) & 16383, little(28) & 16383]
    if (kind === 'VP8L') return [1 + (little(21) & 16383), 1 + ((view.getUint32(21, true) >>> 14) & 16383)]
  }
  if (type === 'image/jpeg' && u16(0) === 0xffd8) {
    let i = 2
    while (i + 9 < bytes.length && bytes[i] === 255) {
      const marker = bytes[i + 1]
      if (marker === 255) { i++; continue }
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) return [u16(i + 7), u16(i + 5)]
      if (marker === 218 || marker === 217 || u16(i + 2) < 2) break
      i += 2 + u16(i + 2)
    }
  }
  return null
}

export async function readIllustration(file) {
  if (!file || file.size > 5 * 1024 * 1024) throw new Error('Choose a file up to 5 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const [w, h] = imageDimensions(bytes, file.type) || []
  if (!w || !h) throw new Error('Choose a PNG, JPEG or WebP picture.')
  if (w > 8192 || h > 8192 || w * h > 20000000) throw new Error('Use an image under 20 megapixels and 8192 pixels per side.')
  try {
    // Decode and redraw once. Source metadata, file names and URLs are never stored.
    const bitmap = await createImageBitmap(file)
    const scaled = document.createElement('canvas')
    const scale = Math.min(1, 1536 / Math.max(bitmap.width, bitmap.height))
    scaled.width = Math.max(1, Math.round(bitmap.width * scale))
    scaled.height = Math.max(1, Math.round(bitmap.height * scale))
    scaled.getContext('2d').drawImage(bitmap, 0, 0, scaled.width, scaled.height)
    bitmap.close()
    return scaled
  } catch { throw new Error('This picture could not be read. Try another PNG, JPEG or WebP.') }
}

export function paintBase(ctx, image, crop, background = '#fffdf7') {
  fillSheet(ctx, background)
  if (!image) return
  const scale = SIZE / (crop.cover ? Math.min(image.width, image.height) : Math.max(image.width, image.height)) * crop.zoom / 100
  const w = image.width * scale, h = image.height * scale
  ctx.drawImage(image, (SIZE - w) / 2 + crop.x * SIZE / 100, (SIZE - h) / 2 + crop.y * SIZE / 100, w, h)
}

export function paintStroke(ctx, stroke) {
  ctx.save()
  ctx.strokeStyle = stroke.color
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.lineWidth = stroke.size
  if (stroke.erase) ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath()
  const [x, y] = stroke.points[0]
  ctx.moveTo(x - .05, y)
  for (const point of stroke.points) ctx.lineTo(...point)
  ctx.stroke()
  ctx.restore()
}

export function compactPreview(canvas) {
  const small = document.createElement('canvas')
  for (const width of [384, 256, 192, 140]) {
    small.width = small.height = width
    const ctx = small.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(canvas, 0, 0, width, width)
    const preview = small.toDataURL('image/webp', .87)
    if (preview.length <= 125000) return preview
  }
  return ''
}

export function downloadPNG(canvas) {
  const anchor = document.createElement('a')
  anchor.href = canvas.toDataURL('image/png')
  anchor.download = 'football-squares-marker.png'
  anchor.click()
}

// Import only a short silent flipbook. The original clip is never persisted.
// Keep each seek bounded so corrupt media cannot hold the editor open forever.
function waitForMedia(video, event, signal) {
  return new Promise((resolve, reject) => {
    function finish(e) {
      clearTimeout(timer)
      video.removeEventListener(event, finish)
      video.removeEventListener('error', finish)
      signal.removeEventListener('abort', finish)
      if (e?.type === event) resolve()
      else reject(new Error('Could not read the clip. Try a different MP4 or WebM.'))
    }
    const timer = setTimeout(finish, 4000)
    video.addEventListener(event, finish)
    video.addEventListener('error', finish)
    signal.addEventListener('abort', finish)
    if (signal.aborted) finish()
  })
}

export async function readClip(file, signal) {
  if (!file || file.size > 8 * 1024 * 1024) throw new Error('Choose a clip up to 8 MB.')
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const mp4 = file.type === 'video/mp4' && String.fromCharCode(...header.slice(4, 8)) === 'ftyp'
  const webm = file.type === 'video/webm' && header.slice(0, 4).join() === '26,69,223,163'
  if (!mp4 && !webm) throw new Error('Choose an MP4 or WebM clip.')
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  const url = URL.createObjectURL(file)
  try {
    const loaded = waitForMedia(video, 'loadeddata', signal)
    video.src = url
    await loaded
    if (!(video.duration > 0 && video.duration <= 6)) throw new Error('Choose a clip of six seconds or less.')
    const w = video.videoWidth, h = video.videoHeight
    if (!w || !h || w > 1920 || h > 1920 || w * h > 2073600) throw new Error('Choose a clip at 1080p or lower.')
    const scale = Math.min(1, SIZE / Math.max(w, h))
    const frames = []
    for (let i = 0; i < 8; i++) {
      if (i) {
        const seek = waitForMedia(video, 'seeked', signal)
        video.currentTime = i * video.duration / 8
        await seek
      }
      const frame = document.createElement('canvas')
      frame.width = Math.max(1, Math.round(w * scale))
      frame.height = Math.max(1, Math.round(h * scale))
      frame.getContext('2d').drawImage(video, 0, 0, frame.width, frame.height)
      frames.push(frame)
    }
    return frames
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

export function paintFlipbook(canvas, frames, transform, width = 192) {
  canvas.width = width * 8
  canvas.height = width
  const context = canvas.getContext('2d')
  context.scale(width / SIZE, width / SIZE)
  for (const frame of frames) {
    context.save()
    context.beginPath()
    context.rect(0, 0, SIZE, SIZE)
    context.clip()
    paintBase(context, frame, transform)
    context.restore()
    context.translate(SIZE, 0)
  }
}
export function compactFlipbook(frames, transform) {
  const sheet = document.createElement('canvas')
  for (const width of [192, 160, 128, 96, 72]) {
    paintFlipbook(sheet, frames, transform, width)
    const strip = sheet.toDataURL('image/webp', .76)
    if (strip.length <= 224000) return strip
  }
  return ''
}

// Remove only edge-connected patches close to a corner's color. This is
// intentionally conservative and reversible; it never changes the source.
export function dropFlatBackground(image) {
  const out = document.createElement('canvas')
  out.width = image.width
  out.height = image.height
  const ctx = out.getContext('2d')
  ctx.drawImage(image, 0, 0)
  const { width: w, height: h } = out
  const pixels = ctx.getImageData(0, 0, w, h)
  const rgb = pixels.data
  const queue = new Uint32Array(w * h)
  const seen = new Uint8Array(w * h)
  let count = 0
  for (const corner of [0, w - 1, w * (h - 1), w * h - 1]) {
    if (seen[corner]) continue
    const color = rgb.slice(corner * 4, corner * 4 + 4)
    let start = 0, end = 0
    const visit = i => {
      if (seen[i]) return
      const p = i * 4
      if (rgb[p + 3] > 12 && (
        Math.abs(rgb[p] - color[0]) > 26 || Math.abs(rgb[p + 1] - color[1]) > 26 ||
        Math.abs(rgb[p + 2] - color[2]) > 26 || Math.abs(rgb[p + 3] - color[3]) > 42
      )) return
      seen[i] = 1
      rgb[p + 3] = 0
      queue[end++] = i
    }
    visit(corner)
    while (start < end) {
      const i = queue[start++]
      if (i % w) visit(i - 1)
      if (i % w < w - 1) visit(i + 1)
      if (i >= w) visit(i - w)
      if (i < w * (h - 1)) visit(i + w)
    }
    count += end
  }
  if (count > .985 * w * h || count < Math.min(10, w * h * .02)) return null
  ctx.putImageData(pixels, 0, 0)
  return out
}
