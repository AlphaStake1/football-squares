import { getCard, current, getEquipped, escapeHTML as h } from './studio-store.mjs'

const symbols = {
  sign: 'M2 18Q13 3 8 4Q4 5 7 13Q11 20 14 10Q10 19 17 13Q16 16 22 12M3 21L20 18',
  paint: 'M12 3a9 9 0 1 0 0 18c5 0-2-6 4-6 7 0 6-12-4-12M7 10v.5M11 7v.5M16 9v.5M8 15v.5',
  pen: 'M4 15L16 3L21 8L9 20L3 21ZM13 6l5 5M4 15l5 5M12 21h9',
  motion: 'M10 5l11 7-11 7ZM3 7h3M1 12h5M3 17h3',
  star: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
  spark: 'M10 5l2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM18 2v6M15 5h6',
  art: 'M3 4h18v16H3ZM4 17l6-6 5 5 3-3 3 3M15 9v.3',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 8v.2M11 11h1v5h1',
  close: 'M5 5l14 14M5 19L19 5',
  plus: 'M4 12h16M12 4v16',
  save: 'M12 3v12M6 9l6 6 6-6M4 15v5h16v-5',
  up: 'M12 16V4M6 10l6-6 6 6M4 15v5h16v-5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  locker: 'M5 2h14v19H5ZM9 6h6M9 9h6M15 14v2M7 21v1M17 21v1',
  share: 'M9 7h-5v14h15v-7M9 15L21 3M11 3h10v10',
  check: 'M4 12l5 5L20 6',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3M12 15v1',
  trophy: 'M6 3h12v4q0 9-6 9T6 7ZM6 5H2q0 8 6 8M18 5h4q0 8-6 8M12 16v5M7 21h10',
  copy: 'M8 8h12v13H8ZM5 16H3V3h12v2',
  next: 'M4 12h16M14 6l6 6-6 6',
  back: 'M20 12H4M10 6l-6 6 6 6',
  undo: 'M4 11h10a5 5 0 0 1 0 10H9M10 5l-6 6 6 6',
  redo: 'M20 11H10a5 5 0 0 0 0 10h5M14 5l6 6-6 6',
  grid: 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  eraser: 'M3 14L14 3l7 7-10 11H9ZM7 10l7 7M11 21h10',
  shuffle: 'M4 5h3l10 14h4M17 15l4 4-4 3M4 19h3l3-4M14 9l3-4h4M17 1l4 4-4 4'
}
export function icon(key, size = 18) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[key] || ''}"/></svg>`
}

export function options(entries, current) {
  return entries.map(([key, label]) => `<option value="${h(key)}"${key === current ? ' selected' : ''}>${h(label)}</option>`).join('')
}

export function frameClass(effect, motion = current().motion) {
  return 'st-mark' + (effect && motion ? ` st-fx st-fx-${h(effect)}` : '')
}

// Inline cards work without a hydration pass, including on a compact board.
// Full videos play in the expanded preview. The grid uses an eight-frame
// strip or a still poster so a board never opens dozens of video players.
export function markerHTML(id = getEquipped(), size = 40) {
  const card = getCard(id)
  if (!card) return ''
  const dimension = size === 0 ? '100%' : `${Math.max(12, Math.min(1024, Math.round(Number(size)) || 40))}px`
  const loop = card.strip && current().motion
  return `<span aria-hidden="true" class="${frameClass(card.effect || (card.video ? 'glint' : ''))}" style="width:${dimension};height:${dimension}"><img class="${loop ? 'st-strip' : ''}" decoding="async" src="${h(loop ? card.strip : card.src)}" alt="" draggable="false"></span>`
}

export async function copyText(value, fallback) {
  try { await navigator.clipboard.writeText(value); return true }
  catch {
    fallback.hidden = false
    fallback.value = value
    fallback.focus()
    fallback.select()
    return false
  }
}
