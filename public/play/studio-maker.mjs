import { artStyles } from './catalog.mjs'
import { EFFECTS, VIP_EFFECTS, current, cleanText, saveCustom, escapeHTML as h, listMarkers, getCard } from './studio-store.mjs'
import { icon, options, frameClass, copyText } from './studio-atoms.mjs'
import { createPractice, readPractice, setClock, selectDown, practicePanel, paintDowns } from './studio-practice.mjs'
import {
  SIZE, PENS, DEVICE_FONTS, INKS, PALETTES, SUBJECTS, STYLES, RECIPES, recipe, artBrief, signatureName,
  contrast, writeSignature, printMotif, readIllustration, compactPreview, downloadPNG, paintBase, paintStroke,
  readClip, paintFlipbook, compactFlipbook, signatureInput, signatureSVG, downloadSVG,
  CLASSICS, FINISHES, printOptions, suggestion, applyFinish, dropFlatBackground
} from './studio-art.mjs'

const DRAFT = 'football-squares.studio.prompt.v1'
const briefGuides = {
  Character: {
    Role: ['Quarterback', 'Mascot', 'Coach', 'Fan', 'Referee', 'Cheerleader'], Action: ['Throwing', 'Cheering', 'Running', 'Celebrating'],
    Mood: ['Confident', 'Excited', 'Determined', 'Joyful'], Prop: ['Football', 'Trophy', 'Foam finger', 'Whistle', 'Pom-poms', 'None']
  },
  Object: {
    Item: ['Helmet', 'Football', 'Cleats', 'Trophy', 'Shoulder pads', 'Whistle', 'Jersey', 'Stadium'], Condition: ['Pristine', 'Vintage', 'Weathered', 'Gleaming', 'Muddy'],
    Mood: ['Professional', 'Rugged', 'Classic', 'Modern'], Setting: ['Field', 'Locker room', 'Spotlight', 'Grass']
  },
  Food: {
    Item: ['Hot dog', 'Nachos', 'Popcorn', 'Pretzel', 'Soda'], Flavor: ['Sweet', 'Salty', 'Extra cheese', 'Spicy', 'Mustard', 'Loaded', 'Savory'],
    Temperature: ['Steaming', 'Fresh', 'Ice cold', 'Hot'], Container: ['Paper tray', 'Helmet cup', 'Bucket', 'Box']
  },
  Emblem: {
    Symbol: ['Number seven', 'Star', 'Lightning bolt', 'Shield', '88'], Finish: ['Neon', 'Chrome', 'Vintage', 'Holographic', 'College block'],
    Shape: ['Circle', 'Crest', 'Square', 'Diamond'], Metal: ['Gold', 'Silver', 'Bronze', 'Platinum']
  }
}
function validatedGuide(raw) {
  if (!Object.hasOwn(briefGuides, raw?.group)) return { group: '' }
  const detail = { group: raw.group }
  for (const [key, choices] of Object.entries(briefGuides[raw.group])) {
    detail[key] = choices.includes(raw[key]) ? raw[key] : choices[0]
  }
  return detail
}
const tools = [
  ['signature', 'sign', 'Signature', 'Sign a square', 'Try a nickname or initials. Short names are easiest to read on the grid.'],
  ['color', 'paint', 'Color ink', 'Mix your ink', 'Choose a two-tone combination, or pick your own ink and paper.'],
  ['drawing', 'pen', 'Draw', 'Draw your own', 'Sketch on the square or add your own image underneath the ink.'],
  ['house', 'art', 'House art', 'House gallery', 'Find a collectible illustrated marker.'],
  ['prompt', 'spark', 'AI artwork', 'Start with a prompt', 'Make a print here, or copy a brief to your own AI app and bring the result back.'],
  ['animated', 'motion', 'Animated', 'Light up the frame', 'Choose artwork and try a moving foil finish. Downloads keep the still picture.']
]
const defaults = () => ({ zoom: 100, x: 0, y: 0, cover: false, background: '#fffdf7', removeFlat: false })
const select = (key, label, entries, value) => `<label>${h(label)}<select data-key="${key}">${options(entries, value)}</select></label>`
const button = (action, title, img = '', attrs = '') =>
  `<button type="button" class="st-btn" data-make="${action}" ${attrs}>${img && icon(img)}${h(title)}</button>`
const listed = table => table.map(([label], i) => [i, label])
const drawLimit = 240

export function mountMaker(root, { club, toast, gallery, done, initial = 'signature', vip = false, leave }) {
  const $ = query => root.querySelector(query)
  const field = key => $(`[data-key="${key}"]`)
  const control = key => $(`[data-make="${key}"]`)
  const listeners = new AbortController()
  const on = (el, type, handle) => el.addEventListener(type, handle, { signal: listeners.signal })
  const inkLayer = document.createElement('canvas')
  inkLayer.width = inkLayer.height = SIZE
  const inkCtx = inkLayer.getContext('2d')
  let guided = initial === 'onboarding'
  let kind = guided ? 'signature' : initial, source = 'prompt', effect = 'glint'
  let name = signatureName(club.name), pen = 0, ink = INKS[1][1], paper = INKS[1][2]
  let first = name.split(' ')[0], initialLetter = name.split(' ')[1]?.replace('.', '') || ''
  let finish = 'plain', accent = '#5545b8'
  let brush = '#202442', width = 14, erase = false, pointer, stroke
  const strokes = [], redo = [], titles = {}, uploads = {}, transforms = {}, cutouts = {}
  let prompt = RECIPES[0], variation = 0, config = recipe(prompt), styleRef = -1
  let guideFields = validatedGuide()
  let print = printOptions(), slot = 1
  let canvas, ctx, cursor, revision = 0, busy = false, living = true
  let clipTask, frames
  const practice = createPractice()
  let clockTimer
  function updateClock() {
    const panel = $('.st-practice')
    const status = readPractice(practice, performance.now())
    if (panel) {
      $('[data-clock]').textContent = status.time
      control('clock').textContent = status.key
      $('[data-tries]').textContent = `${practice.count} / ${practice.target}`
      $('[data-tip]').textContent = status.tip
    }
    if (status.running && panel && !clockTimer) clockTimer = setInterval(updateClock, 1000)
    if ((!status.running || !panel) && clockTimer) { clearInterval(clockTimer); clockTimer = null }
  }
  function pauseClock() {
    setClock(practice, performance.now(), true)
    updateClock()
  }
  on(document, 'visibilitychange', () => { if (document.hidden) pauseClock() })
  const usingClip = () => kind === 'animated' && selectedSource() === 'upload' && frames
  const ownedArt = listMarkers().map(({ id }) => getCard(id)).filter(c => !c.video && (!c.private || c.created))
  if (kind === 'animated' && ownedArt.length) source = 'owned'
  const guide = c => selectedSource() === 'prompt' ? SUBJECTS[config.subject][0] + ' · ' + PALETTES[config.palette][0] :
    selectedSource() === 'owned' ? c?.name : 'My picture'
  const selectedSource = () => kind === 'animated' || kind === 'prompt' ? source : kind
  let base = ownedArt[0]?.id || ''
  const crop = () => (transforms[kind] ??= defaults())
  const isPen = () => kind === 'signature' || kind === 'color'
  let deviceFace, fontRequest = 0, fontTimer
  const signatureArgs = () => [cleanText(name, 34), pen,
    ...(kind === 'signature' ? [...INKS[0].slice(1), 'plain', INKS[0][1]] : [ink, paper, finish, accent]),
    deviceFace?.name]
  function forgetFont() {
    if (deviceFace) document.fonts.delete(deviceFace.face)
    deviceFace = null
  }
  function showFontState(message = '', error = false, loading = false) {
    const status = $('[data-font-status]')
    status.textContent = message
    status.classList.toggle('st-error', error)
    $('[data-font-label]').textContent = deviceFace ? 'Device font · ' + deviceFace.name : 'Device fonts · optional'
    control('font-clear').hidden = !deviceFace
    control('font-apply').disabled = loading || !DEVICE_FONTS.includes(field('devicefont').value)
    for (const key of ['save', 'svg', 'download']) control(key).disabled = loading
  }
  function cancelFontRequest() {
    ++fontRequest
    clearTimeout(fontTimer)
  }
  function clearFont(message = '') {
    cancelFontRequest()
    forgetFont()
    field('devicefont').value = ''
    showFontState(message)
  }
  // Only an explicit Apply button press reaches this code. Do not check
  // fonts while rendering the menu, typing a name or changing the selection.
  async function applyDeviceFont() {
    const name = field('devicefont').value
    if (!DEVICE_FONTS.includes(name)) return
    cancelFontRequest()
    const request = fontRequest
    const fallback = deviceFace?.name || PENS[pen][1]
    const currentRequest = () => living && isPen() && request === fontRequest
    const failed = () => {
      if (!currentRequest()) return
      cancelFontRequest()
      field('devicefont').value = deviceFace?.name || ''
      showFontState(`${name} is unavailable. It may be missing or blocked by your browser. Your signature still uses ${fallback}.`, true)
    }
    showFontState('Checking ' + name + ' on this device…', false, true)
    fontTimer = setTimeout(failed, 4000)
    try {
      const face = await new FontFace(name, `local("${name}")`).load()
      if (!currentRequest()) return
      clearTimeout(fontTimer)
      document.fonts.add(face)
      forgetFont()
      deviceFace = { name, face }
    } catch { return failed() }
    showFontState(`Using ${name} with the ${PENS[pen][0]} style. Choose PNG to preserve this look on another device.`)
    draw()
  }
  function defaultTitle() {
    if (isPen()) return name ? name + (kind === 'color' ? ' · Ink' : ' · Signature') : 'My signature'
    if (kind === 'drawing') return 'My drawing'
    const item = guide(getCard(base))
    return kind === 'animated' ? EFFECTS[effect] + ' · ' + item : item
  }
  function say(message = '', error = false) {
    const status = $('.st-feedback')
    if (status) { status.textContent = message; status.classList.toggle('st-error', error) }
  }
  function title() {
    field('title').value = titles[kind] ?? cleanText(defaultTitle(), 32)
    $('.st-mini-name').textContent = field('title').value || 'Untitled marker'
  }
  function initialTools() {
    return `<div class="st-tools" role="group" aria-label="Choose a marker type">${tools.map(([id, image, label, , tip]) =>
      `<button type="button" data-make="type" data-value="${id}" aria-pressed="${kind === id}" title="${tip}">${icon(image, 22)}${label}</button>`
    ).join('')}</div>`
  }
  function penTools() {
    return `${guided ? `<div class="st-fields">
      <label>First name or nickname<input type="text" autocomplete="off" data-key="first" maxlength="30" placeholder="Ace" value="${h(first)}"></label>
      <label>Last initial · optional<input type="text" autocomplete="off" data-key="initial" maxlength="1" placeholder="R" value="${h(initialLetter)}"></label>
    </div><p class="st-note">Your signature stays in this browser. Choose a style, then save to set your default and replace the markers on all unlocked picks on your current solo board.</p>` :
      `<label>Display signature<input type="text" autocomplete="off" data-key="name" maxlength="34" placeholder="Your initials" value="${h(name)}"></label>`}
      <div class="st-options" role="group" aria-label="Handwriting style">${PENS.slice(0, 9).map(([label, font, slant,, angle], i) =>
        `<button type="button" data-make="pen" data-value="${i}" aria-pressed="${pen === i}" title="${font}"><span aria-hidden="true" style="font-family:'${font}',cursive;transform:rotate(${angle}deg) skewX(${-slant}deg)">Ace</span>${label}</button>`
      ).join('')}</div>
      ${select('morepens', 'Additional handwriting styles', [['', 'Use the selected style above'], ...PENS.slice(9).map(([label, font], i) => [i + 9, label + ' · ' + font])], pen >= 9 ? pen : '')}
      <details class="st-details st-fonts">
        <summary data-font-label>${deviceFace ? 'Device font · ' + h(deviceFace.name) : 'Device fonts · optional'}</summary>
        <div class="st-flow">
          <p class="st-note">Choose a font you already have. Apply checks only that name on this device. No font list is scanned or shared. Choosing a handwriting style above restores its bundled font.</p>
          ${select('devicefont', 'Installed font', [['', 'Choose a font name'], ...DEVICE_FONTS.map(name => [name, name])], deviceFace?.name || '')}
          <div class="st-fields">
            ${button('font-apply', 'Apply font', 'check', deviceFace ? '' : 'disabled')}
            ${button('font-clear', 'Use bundled font', 'undo', deviceFace ? '' : 'hidden')}
          </div>
          <p class="st-note" role="status" data-font-status></p>
        </div>
      </details>
      ${kind !== 'color' ? button('colors', 'Add color', 'paint') : `
        <div class="st-swatches" role="group" aria-label="Ink combinations">${INKS.map(([label, fore, back], i) =>
          `<button type="button" data-make="swatch" aria-label="${label}" title="${label}" data-value="${i}" aria-pressed="${ink === fore && paper === back}" style="background:${back};color:${fore}">Aa</button>`
        ).join('')}</div>
        <div class="st-fields">${colorPick('ink', 'Ink', ink)}${colorPick('paper', 'Paper', paper)}</div>
        <div class="st-fields">
          ${select('finish', 'Ink finish', [['plain', 'Solid ink'], ['glow', 'Soft glow'], ['gradient', 'Two-tone gradient']], finish)}
          ${colorPick('accent', 'Second color', accent)}</div>
        <p class="st-note" data-contrast></p>`}`
  }
  function colorPick(key, caption, value) {
    return `<label class="st-colorpick"><input type="color" data-key="${key}" value="${value}">${caption}</label>`
  }
  function slider(key, caption, value, min, max) {
    return `<label class="st-slider">${caption}<input data-key="${key}" type="range" min="${min}" max="${max}" value="${value}"><output>${value}</output></label>`
  }
  function uploadTools() {
    const t = crop()
    return `<div class="st-fields">
      <label class="st-upload st-btn">${icon('up')}${uploads[kind] ? 'Replace' : kind === 'animated' ? 'Image or clip' : 'Choose image'}<input type="file" data-key="file" accept="image/png,image/jpeg,image/webp${kind === 'animated' ? ',video/mp4,video/webm' : ''}"></label>
      ${uploads[kind] ? button('remove', 'Remove image', 'close') : ''}
    </div>
    <p class="st-note">Use art you own. PNG, JPG or WebP, up to 5 MB and 20 megapixels. Only the still image stays on this device.${kind === 'animated' ? ' For clips, choose MP4 or WebM up to 8 MB, 1080p and six seconds. We keep eight silent frames.' : ''}</p>
    ${!uploads[kind] ? '' : `<div class="st-flow">
      <label class="st-check"><input data-key="cover" type="checkbox" ${t.cover ? 'checked' : ''}>Fill the square</label>
      ${usingClip() ? '' : `<div class="st-fields">
        <label class="st-check"><input data-key="removeFlat" type="checkbox" ${t.removeFlat ? 'checked' : ''}>Remove plain background</label>
        ${colorPick('background', 'Matte color', t.background)}</div>
        <p class="st-note">Best on a solid background. Uncheck to restore the edges.</p>`}
      ${slider('zoom', 'Zoom', t.zoom, 50, 250)}
      ${slider('x', 'Across', t.x, -50, 50)}
      ${slider('y', 'Down', t.y, -50, 50)}
      ${button('reset', 'Recenter', 'undo')}</div>`}`
  }
  function drawingTools() {
    return `<div class="st-fields">
      ${button('brush', 'Pen', 'pen', `aria-pressed="${!erase}"`)}
      ${button('erase', 'Eraser', 'eraser', `aria-pressed="${erase}"`)}
      ${colorPick('brush', 'Color', brush)}</div>
      ${slider('width', 'Size', width, 2, 48)}
      <div class="st-fields">
        ${button('undo', 'Undo', 'undo')}${button('redo', 'Redo', 'redo')}
        ${button('clear', 'Clear ink')}
      </div>
      <p class="st-note">Draw with a mouse, pen or finger. Keyboard players can focus the square, move with arrow keys and toggle the pen with Space. Hold Shift for finer steps.</p>
      <div class="st-divider"></div>${uploadTools()}`
  }
  function sourceTools() {
    const choices = [...(kind === 'animated' && ownedArt.length ? [['owned', 'My art']] : []), ['prompt', 'Prompt'], ['upload', 'Upload']]
    return `<div class="st-switch" role="group" aria-label="Art source">${choices.map(([key, label]) =>
      `<button type="button" data-make="source" data-value="${key}" aria-pressed="${source === key}">${label}</button>`
    ).join('')}</div>
    ${kind === 'animated' ? select('effect', 'Motion effect', Object.entries(EFFECTS).filter(([key]) => vip || !VIP_EFFECTS.includes(key)), effect) : ''}
    ${kind === 'animated' && !vip ? '<p class="st-note">Earn the VIP Legendary locker or use a season VIP pass for two more effects.</p>' : ''}
    ${kind === 'animated' ? button('motion-gallery', 'Browse animated editions', 'motion') : button('examples', 'Browse original examples', 'art')}
    ${source === 'upload' ? uploadTools() : source === 'owned' ?
      select('base', 'Collected illustration', ownedArt.map(c => [c.id, c.name]), base) : promptTools()}`
  }
  function guidedFields() {
    if (!guideFields.group) return ''
    return Object.entries(briefGuides[guideFields.group]).map(([key, choices]) =>
      select('guide-' + key, key, choices.map(entry => [entry, entry]), guideFields[key])).join('')
  }
  function promptTools() {
    return `<p class="st-note">The local designer matches keywords to ${SUBJECTS.length} original illustrations. It works offline. The AI brief below is optional.</p>
      <label>Describe the print<textarea data-key="prompt" rows="2" maxlength="340" placeholder="Try a red owl or a silver helmet">${h(prompt)}</textarea></label>
      <div class="st-fields">${button('surprise', 'Surprise me', 'shuffle')}${button('variation', 'New variation', 'spark')}${button('palette', 'Let Dali choose', 'paint')}</div>
      <p class="st-note" data-suggestion role="status"></p>
      <div class="st-fields">
        ${select('subject', 'Subject', listed(SUBJECTS), config.subject)}
        ${select('palette', 'Palette', listed(PALETTES), config.palette)}
        ${select('style', 'Pattern', STYLES.map((s, i) => [i, s]), config.style)}
      </div>
      <details class="st-details"><summary>Framing &amp; finish</summary>
        <div class="st-fields">${Object.entries(FINISHES).map(([label, choices]) =>
          select('print-' + label, label, choices.map(value => [value, value]), print[label])).join('')}</div>
      </details>
      <details class="st-details"><summary>Recipes &amp; drafts</summary>
        <div class="st-flow">
          ${select('classic', 'Original studio recipes', [['', 'Choose a classic'], ...CLASSICS.map(([label], i) => [i, label])], '')}
          ${select('recipe', 'Print recipes', [['', 'Choose a print'], ...RECIPES.map((r, i) => [i, r])], '')}
          ${select('slot', 'Draft slot', Array.from({ length: 6 }, (_, i) => [i + 1, 'Draft ' + (i + 1)]), slot)}
          <div class="st-fields">${button('draft', 'Save draft')}${button('restore', 'Load draft')}${button('discard', 'Delete draft')}</div>
          <p class="st-note" data-draft-status role="status"></p>
          <p class="st-note">Six local slots. Saving replaces only the chosen draft. Prompt text is stored in this browser when you save.</p>
        </div>
      </details>
      <details class="st-details"><summary>Make an image in your AI app</summary>
        <div class="st-flow">
          <ol><li>Review the brief and remove personal details.</li><li>Copy it to your preferred image generator. Your provider’s costs and limits apply.</li><li>Save the result as a picture, then choose Upload here.</li></ol>
          ${select('group', 'Guided subject for your AI app', [['', 'Use the local print'], ...Object.keys(briefGuides).map(key => [key, key])], guideFields.group)}
          <div class="st-fields" data-brief-fields>${guidedFields()}</div>
          <p class="st-note">A guided subject replaces the local subject in the brief. Style references below affect only the text you copy.</p>
          ${artStyles.length ? `<div class="st-refs" role="group" aria-label="Style reference for AI brief">${artStyles.map((style, index) =>
            `<button type="button" data-make="ref" data-value="${index}" aria-pressed="${styleRef === index}"><img src="${h(style.src)}" alt="" loading="lazy">${h(style.name)}</button>`
          ).join('')}</div>` : ''}
          <label>Brief for your AI app<textarea data-key="brief" rows="5" readonly></textarea></label>
          <div class="st-fields">${button('copy', 'Copy brief', 'copy')}${button('bring', 'Upload result', 'up')}</div>
        </div>
      </details>`
  }
  function render(focus) {
    const open = $('.st-practice')?.open
    clipTask?.abort()
    revision++
    busy = false
    stopStroke()
    cursor = null
    const [, , , heading, intro] = tools.find(([id]) => id === kind)
    root.innerHTML = `${initialTools()}<div class="st-workbench">
      <div class="st-preview">
        <div class="st-editor-art"><div class="st-mark">
          <canvas width="${SIZE}" height="${SIZE}" aria-label="${kind === 'drawing' ? 'Drawing surface, arrow keys to move, Space to start or stop' : 'Current marker preview'}" ${kind === 'drawing' ? 'tabindex="0" class="st-draw"' : ''}></canvas>
          ${usingClip() && current().motion ? '<canvas class="st-strip" aria-hidden="true"></canvas>' : ''}
          <span class="st-cursor" hidden></span>
        </div></div>
        <div class="st-mini"><canvas width="48" height="48" aria-hidden="true"></canvas><div><small>On your board</small><strong class="st-mini-name"></strong></div></div>
      </div>
      <div class="st-adjust st-flow">
        <div><h2>${guided ? 'Set up your signature' : heading}</h2><p>${intro}</p></div>
        ${isPen() ? penTools() : kind === 'drawing' ? drawingTools() : sourceTools()}
        ${kind === 'animated' ? '<p class="st-note" data-motion></p>' : ''}
        ${kind === 'animated' || kind === 'prompt' ? practicePanel(kind === 'animated', practice, open) : ''}
      </div>
      <div class="st-save st-flow">
        <label>Marker name<input data-key="title" type="text" maxlength="32" autocomplete="off" placeholder="Give your marker a name"></label>
        <div class="st-fields">
          <button class="st-btn st-primary" type="button" data-make="save">${icon(guided ? 'check' : 'plus')}${guided ? 'Save &amp; use signature' : 'Add to locker'}</button>
          ${button('download', 'PNG', 'save', 'title="Download a full-size still image"')}
          ${isPen() ? button('svg', 'SVG', 'save', 'title="Download an editable text SVG"') : ''}
        </div>
        ${guided ? button('skip', 'Skip for now') : ''}
        <p class="st-feedback" role="status"></p>
        <p class="st-note">Save before leaving Create. Personal markers stay in this browser. Download a PNG to keep a separate copy.${isPen() ? ' An editable SVG uses the selected font if installed on your device.' : ''}</p>
      </div>
    </div>`
    canvas = $('.st-editor-art canvas')
    ctx = canvas.getContext('2d')
    if ($('.st-practice')) {
      $('.st-practice').ontoggle = () => {
        if (!living || !$('.st-practice')) return
        if ($('.st-practice').open) preview()
        else pauseClock()
      }
      updateClock()
    }
    title()
    if (kind === 'drawing') setupDrawing()
    if (selectedSource() === 'prompt') updateSlots()
    if (kind === 'animated') {
      const paused = !current().motion || matchMedia('(prefers-reduced-motion: reduce)').matches
      $('[data-motion]').textContent = paused ? 'Motion is paused by your settings. The effect stays on the marker.' : 'The border animates wherever you play. Pause effects in the marker guide.'
    }
    if (selectedSource() === 'owned') loadBase()
    else draw()
    if (isPen()) document.fonts?.ready.then(() => { if (living && isPen()) draw() })
    if (focus) focusElement(focus)
  }

  function focusElement(selector) { $(selector)?.focus({ preventScroll: true }) }
  function switchKind(next) {
    if (next === 'house') return gallery()
    if (next === kind) return
    cancelFontRequest()
    pauseClock()
    if (next !== 'color' && next !== 'signature') guided = false
    kind = next
    source = kind === 'animated' && ownedArt.length ? 'owned' : 'prompt'
    render(`[data-value="${next}"]`)
  }
  async function loadBase() {
    const token = ++revision
    busy = true
    control('save').disabled = control('download').disabled = true
    const image = new Image()
    try {
      const selected = getCard(base)
      if (!selected) return say('That marker was removed. Choose another illustration.', true)
      image.src = selected.src
      await image.decode()
      if (!living || token !== revision) return
      busy = false
      paintBase(ctx, image, defaults())
      preview()
      title()
      control('save').disabled = control('download').disabled = false
      say()
    } catch { if (living && token === revision) say('Could not load this illustration. Try another one.', true) }
  }
  function preview() {
    canvas.parentElement.className = frameClass(kind === 'animated' ? effect : '')
    $('.st-mini canvas').getContext('2d').drawImage(canvas, 0, 0, 48, 48)
    paintDowns($('.st-practice'), canvas, kind === 'animated', effect, config, print)
  }
  function draw() {
    if (isPen()) {
      writeSignature(ctx, ...signatureArgs())
      for (const sample of root.querySelectorAll('[data-make="pen"] span')) {
        sample.textContent = cleanText(name, 34) || 'Ace'
        sample.style.fontSize = Math.min(36, Math.max(12, Math.round(174 / Math.max(1, name.length)))) + 'px'
      }
      if (kind === 'color') {
        const ratio = Math.min(contrast(ink, paper), finish === 'gradient' ? contrast(accent, paper) : 21)
        const message = $('[data-contrast]')
        message.textContent = ratio < 3 ? 'Choose more contrasting colors so your signature is visible.' : `Ink contrast ${ratio.toFixed(1)} to 1`
        message.classList.toggle('st-error', ratio < 3)
      }
    } else if (selectedSource() === 'prompt') {
      printMotif(ctx, config, print)
      applyFinish(ctx, print.Finish)
      const guided = guideFields.group && Object.values(guideFields).join(' · ')
      field('brief').value = artBrief(prompt, config, artStyles[styleRef]?.name, guided, print)
    } else if (selectedSource() !== 'owned') {
      const t = crop()
      paintBase(ctx, t.removeFlat && cutouts[kind] || uploads[kind], t, t.background)
      if (usingClip() && $('.st-strip')) paintFlipbook($('.st-strip'), frames, crop())
      if (kind === 'drawing') ctx.drawImage(inkLayer, 0, 0)
    }
    preview()
  }

  function stopStroke() {
    stroke = pointer = null
  }
  function redrawInk() {
    inkCtx.clearRect(0, 0, SIZE, SIZE)
    for (const s of strokes) paintStroke(inkCtx, s)
    updateHistory()
    draw()
  }
  function updateHistory() {
    control('undo').disabled = control('clear').disabled = !strokes.length
    control('redo').disabled = !redo.length
    control('brush').setAttribute('aria-pressed', !erase)
    control('erase').setAttribute('aria-pressed', erase)
  }
  function beginStroke(id, point) {
    if (strokes.length >= drawLimit) {
      say('Your sketch has 240 strokes. Undo some ink or download it as a PNG to use as a new background.', true)
      return
    }
    pointer = id
    stroke = { color: brush, size: width, erase, points: [point] }
    strokes.push(stroke)
    redo.length = 0
    paintStroke(inkCtx, stroke)
    updateHistory()
    draw()
  }
  function moveStroke(point) {
    if (!stroke || stroke.points.length > 4096) return
    const last = stroke.points.at(-1)
    stroke.points.push(point)
    paintStroke(inkCtx, { ...stroke, points: [last, point] })
    draw()
  }
  function setupDrawing() {
    updateHistory()
    function point(e) {
      const rect = canvas.getBoundingClientRect()
      return [(e.clientX - rect.left) * SIZE / rect.width, (e.clientY - rect.top) * SIZE / rect.height]
    }
    function showCursor(visible) {
      const el = $('.st-cursor')
      el.hidden = !visible
      if (visible) {
        el.style.left = cursor[0] * 100 / SIZE + '%'
        el.style.top = cursor[1] * 100 / SIZE + '%'
        el.classList.toggle('st-down', !!stroke)
      }
    }
    // These handlers belong to the canvas and disappear when this mode closes.
    canvas.onpointerdown = e => {
      if (e.button !== 0 || !e.isPrimary) return
      e.preventDefault()
      canvas.setPointerCapture(e.pointerId)
      showCursor(false)
      beginStroke(e.pointerId, point(e))
    }
    canvas.onpointermove = e => { if (pointer === e.pointerId) moveStroke(point(e)) }
    canvas.onlostpointercapture = canvas.onpointerup = canvas.onpointercancel = e => {
      if (e.pointerId === pointer) stopStroke()
    }
    canvas.onblur = () => { showCursor(false); stopStroke() }
    canvas.onkeydown = e => {
      const offset = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]
      if (!offset && e.key !== ' ') return
      e.preventDefault()
      cursor ??= [256, 256]
      if (offset) {
        cursor = cursor.map((v, i) => Math.max(0, Math.min(SIZE, v + (e.shiftKey ? 3 : 14) * offset[i])))
        if (pointer === 'key') moveStroke(cursor)
      } else if (!e.repeat) {
        if (stroke) stopStroke()
        else beginStroke('key', cursor)
      }
      showCursor(true)
    }
  }
  const draftKey = n => n === 1 ? DRAFT : `${DRAFT}.${n}`
  function draftStatus(message, error = false) {
    const output = $('[data-draft-status]')
    output.textContent = message
    output.classList.toggle('st-error', error)
  }
  function updateSlots() {
    for (const option of field('slot').options) {
      const n = Number(option.value)
      let label = 'Empty'
      try {
        const data = JSON.parse(localStorage.getItem(draftKey(n)))
        if (data) label = SUBJECTS[data.config?.subject]?.[0] || 'Saved design'
      } catch { label = 'Unavailable' }
      option.textContent = `Draft ${n} · ${label}`
    }
  }
  function draft(action) {
    try {
      if (action === 'draft') {
        localStorage.setItem(draftKey(slot), JSON.stringify({ prompt, variation, config, styleRef, guideFields, print }))
        updateSlots()
        return draftStatus('Draft saved on this device.')
      }
      if (action === 'discard') {
        localStorage.removeItem(draftKey(slot))
        updateSlots()
        return draftStatus('Draft removed.')
      }
      const d = JSON.parse(localStorage.getItem(draftKey(slot)))
      if (!d) return draftStatus('No saved draft in this slot.')
      const valid = (i, table) => Number.isInteger(i) && i >= 0 && i < table.length
      if (!valid(d.config?.subject, SUBJECTS) || !valid(d.config?.palette, PALETTES) ||
          !valid(d.config?.style, STYLES) || typeof d.prompt !== 'string') throw new Error()
      prompt = cleanText(d.prompt, 340)
      variation = Number.isSafeInteger(d.variation) ? d.variation : 0
      config = { subject: d.config.subject, palette: d.config.palette, style: d.config.style, seed: recipe(prompt, variation).seed }
      styleRef = valid(d.styleRef, artStyles) ? d.styleRef : -1
      print = printOptions(d.print)
      guideFields = validatedGuide(d.guideFields)
      field('group').value = guideFields.group
      $('[data-brief-fields]').innerHTML = guidedFields()
      field('prompt').value = prompt
      updatePrompt()
      draftStatus('Draft loaded.')
    } catch { draftStatus('Draft storage is full or unavailable. Copy your brief to keep it.', true) }
  }
  function updatePrompt() {
    for (const key of ['subject', 'palette', 'style']) field(key).value = config[key]
    for (const key of Object.keys(FINISHES)) field('print-' + key).value = print[key]
    for (const el of root.querySelectorAll('[data-make="ref"]')) el.setAttribute('aria-pressed', Number(el.dataset.value) === styleRef)
    draw()
    title()
  }
  async function selectFile(input) {
    const file = input.files?.[0]
    if (!file) return
    const token = ++revision
    clipTask?.abort()
    clipTask = new AbortController()
    busy = true
    input.value = ''
    say('Preparing your picture…')
    try {
      const video = kind === 'animated' && file.type.startsWith('video/')
      const asset = video ? await readClip(file, clipTask.signal) : await readIllustration(file)
      if (!living || token !== revision) return
      if (kind === 'animated') frames = video ? asset : null
      uploads[kind] = video ? frames[0] : asset
      delete cutouts[kind]
      transforms[kind] = defaults()
      render('[data-key="file"]')
      say('Ready to position your picture.')
    } catch (e) {
      if (living && token === revision) { busy = false; say(e.message, true) }
    }
  }
  function input(e) {
    const el = e.target, { key } = el.dataset, { value } = el
    if (!key || key === 'file') return
    if (el.type === 'range') el.nextElementSibling.textContent = value
    say()
    if (key === 'title') { titles[kind] = value; $('.st-mini-name').textContent = value || 'Untitled marker'; return }
    if (key === 'target') { practice.target = value === '70' ? 70 : 40; return updateClock() }
    if (key === 'devicefont') {
      cancelFontRequest()
      return showFontState()
    }
    if (key === 'name') name = value
    if (key === 'first' || key === 'initial') {
      first = field('first').value
      initialLetter = field('initial').value.toUpperCase()
      field('initial').value = initialLetter
      name = signatureInput(first, initialLetter).text || first
    }
    if (key === 'morepens') {
      pen = value ? Number(value) : 0
      clearFont()
      for (const item of root.querySelectorAll('[data-make="pen"]')) item.setAttribute('aria-pressed', Number(item.dataset.value) === pen)
    }
    if (key === 'finish') finish = value
    if (key === 'accent') accent = value
    if (key === 'ink' || key === 'paper') {
      if (key === 'ink') ink = value
      else paper = value
      for (const swatch of root.querySelectorAll('[data-make="swatch"]')) swatch.setAttribute('aria-pressed', 'false')
    }
    if (key === 'brush') { brush = value; erase = false; updateHistory() }
    if (key === 'width') width = Number(value)
    if (key === 'slot') { slot = Number(value); draftStatus(''); return }
    if (key === 'classic' && value !== '') {
      const [label, subject, palette, style, inspiration, Energy, Background, Framing, Finish] = CLASSICS[Number(value)]
      print = printOptions({ Energy, Background, Framing, Finish })
      styleRef = artStyles.findIndex(s => s.name === inspiration)
      prompt = SUBJECTS[subject][2]
      config = { subject, palette, style, seed: recipe(prompt).seed }
      variation = 0
      guideFields = validatedGuide()
      field('group').value = ''
      $('[data-brief-fields]').innerHTML = ''
      field('prompt').value = prompt
      field('recipe').value = ''
      draftStatus(label + ' loaded. Preview the print or use the AI brief.')
      return updatePrompt()
    }
    if (key === 'prompt' || key === 'recipe') {
      field('classic').value = ''
      if (key === 'recipe') {
        if (value === '') return
        field('prompt').value = RECIPES[Number(value)]
      } else field('recipe').value = ''
      prompt = field('prompt').value
      variation = 0
      config = recipe(prompt)
      updatePrompt()
      return
    }
    if (['subject', 'palette', 'style'].includes(key)) config[key] = Number(value)
    if (key.startsWith('print-')) print[key.slice(6)] = value
    if (key === 'group') {
      guideFields = validatedGuide({ group: value })
      $('[data-brief-fields]').innerHTML = guidedFields()
    }
    if (key.startsWith('guide-')) guideFields[key.slice(6)] = value
    if (key === 'effect') effect = value
    if (key === 'base') { base = value; loadBase(); return }
    if (key === 'cover') crop().cover = el.checked
    if (key === 'background') crop().background = value
    if (key === 'removeFlat') {
      if (el.checked) {
        cutouts[kind] ??= dropFlatBackground(uploads[kind])
        if (!cutouts[kind]) {
          el.checked = false
          return say('No clear background edge found. Try a picture with a single, solid background.', true)
        }
      }
      crop().removeFlat = el.checked
    }
    if (['zoom', 'x', 'y'].includes(key)) crop()[key] = Number(value)
    draw()
    title()
  }
  function save(action) {
    if (busy) return say('Please wait for your image to finish loading.')
    if (guided && signatureInput(first, initialLetter).error) return say(signatureInput(first, initialLetter).error, true)
    if (isPen() && !cleanText(name)) return say('Add your initials or a short signature.', true)
    if (kind === 'color' && (contrast(ink, paper) < 3 || (finish === 'gradient' && contrast(accent, paper) < 3))) return say('Choose more contrast between the ink and the paper.', true)
    if (kind === 'drawing' && !uploads[kind] && !strokes.some(s => !s.erase)) return say('Draw a mark or add a picture first.', true)
    if (selectedSource() === 'upload' && !uploads[kind]) return say('Choose your image to continue.', true)
    if (action === 'download') { downloadPNG(canvas); return }
    if (action === 'svg') { downloadSVG(signatureSVG(...signatureArgs())); return }
    if (!cleanText(field('title').value)) { field('title').focus(); return say('Your marker needs a name.', true) }
    const strip = usingClip() ? compactFlipbook(frames, crop()) : ''
    if (usingClip() && !strip) return say('Try a shorter clip or a still picture. This flipbook is too large.', true)
    const result = saveCustom({ name: field('title').value, kind, src: compactPreview(canvas), effect, strip, equip: guided })
    if (result.error) return say(result.error, true)
    done(result.id)
  }
  async function click(e) {
    const el = e.target.closest('[data-make]')
    if (!el || !root.contains(el)) return
    const { make, value } = el.dataset
    say()
    if (['variation', 'palette', 'surprise', 'down'].includes(make)) {
      practice.count++
      updateClock()
    }
    switch (make) {
      case 'clock':
        setClock(practice, performance.now())
        return updateClock()
      case 'down': {
        const next = selectDown(Number(value), config, print)
        if (kind === 'animated') {
          effect = next.effect
          field('effect').value = effect
          preview()
          return title()
        }
        config = next.config
        print = next.print
        return updatePrompt()
      }
      case 'type': return switchKind(value)
      case 'colors': return switchKind('color')
      case 'save': case 'download': case 'svg': return save(make)
      case 'skip': return leave()
      case 'examples': return gallery('prompt')
      case 'motion-gallery': return gallery('animated')
      case 'draft': case 'restore': case 'discard': return draft(make)
      case 'source': case 'bring':
        source = make === 'bring' ? 'upload' : value
        return render(`[data-make="source"][data-value="${source}"]`)
      case 'pen': pen = Number(value); field('morepens').value = ''; clearFont(); break
      case 'font-apply':
        if (e.isTrusted) return applyDeviceFont()
        return
      case 'font-clear':
        clearFont('Using ' + PENS[pen][1] + ' again.')
        field('devicefont').focus({ preventScroll: true })
        return draw()
      case 'swatch':
        ;[, ink, paper] = INKS[Number(value)]
        field('ink').value = ink
        field('paper').value = paper
        break
      case 'brush': case 'erase':
        erase = make === 'erase'
        return updateHistory()
      case 'undo': if (strokes.length) redo.push(strokes.pop()); return redrawInk()
      case 'redo': if (redo.length) strokes.push(redo.pop()); return redrawInk()
      case 'clear': redo.push(...strokes.splice(0).reverse()); return redrawInk()
      case 'reset': transforms[kind] = defaults(); return render('[data-make="reset"]')
      case 'remove':
        delete uploads[kind]
        delete cutouts[kind]
        if (kind === 'animated') frames = null
        return render('[data-key="file"]')
      case 'ref': styleRef = styleRef === Number(value) ? -1 : Number(value); return updatePrompt()
      case 'surprise':
        prompt = RECIPES[(Math.max(0, RECIPES.indexOf(prompt)) + 1 + Math.floor(Math.random() * (RECIPES.length - 1))) % RECIPES.length]
        field('prompt').value = prompt
        field('recipe').value = RECIPES.indexOf(prompt)
        field('classic').value = ''
        styleRef = Math.floor(Math.random() * artStyles.length)
        config = recipe(prompt, ++variation)
        return updatePrompt()
      case 'palette': {
        const [index, why] = suggestion(config, artStyles[styleRef]?.name)
        config.palette = index
        $('[data-suggestion]').textContent = `Dali picked ${PALETTES[index][0]}. ${why}`
        return updatePrompt()
      }
      case 'variation':
        config.seed = recipe(prompt, ++variation).seed
        return updatePrompt()
      case 'copy':
        if (await copyText(field('brief').value, field('brief'))) toast('Brief copied')
        else if (living) say('Copy the selected text with your browser’s Copy command.')
        return
      default: return
    }
    for (const button of root.querySelectorAll(`[data-make="${make}"]`)) button.setAttribute('aria-pressed', button === el)
    draw()
    title()
  }
  on(root, 'click', click)
  on(root, 'input', input)
  on(root, 'change', e => { if (e.target.dataset.key === 'file') selectFile(e.target) })
  render()
  return () => {
    living = false
    cancelFontRequest()
    forgetFont()
    clearInterval(clockTimer)
    clipTask?.abort()
    listeners.abort()
  }
}
