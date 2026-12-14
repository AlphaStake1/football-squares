// Optional creative practice. No tokens, credit balance, provider calls or
// persisted prompt text. The editor owns the lifetime of this exercise.
import { EFFECTS } from './studio-store.mjs'
import { frameClass } from './studio-atoms.mjs'
import { SIZE, STYLES, printMotif, applyFinish } from './studio-art.mjs'

const downs = ['1st', '2nd', '3rd', '4th']
const effects = ['glint', 'dots', 'halo', 'spark']
const finishes = ['Halftone', 'Outline glow', 'Sticker border', 'Holo sheen']
const hour = 3600000
export const createPractice = () => ({ count: 0, target: 40, elapsed: 0, start: null })

export function readPractice(s, now) {
  const live = s.start !== null
  const consumed = Math.min(hour, s.elapsed + (live ? Math.max(0, now - s.start) : 0))
  const remaining = Math.ceil((hour - consumed) / 1000)
  const time = [Math.floor(remaining / 60), remaining % 60].map(n => String(n).padStart(2, '0')).join(':')
  const key = remaining === 0 ? 'Restart hour' : live ? 'Pause clock' : consumed ? 'Resume clock' : 'Start hour'
  const tip = s.count >= s.target ? 'You reached your goal. Save a favorite or keep experimenting.' :
    s.count >= s.target - 4 ? 'Try the smallest preview. Which design is easiest to spot?' :
    s.count >= (s.target === 40 ? 21 : 30) ? 'Try a Dali palette suggestion or a simpler frame for a fresh look.' :
    'Compare the edges on all four. A clear silhouette holds up on a small square.'
  return { consumed, time, key, tip, running: live && remaining > 0 }
}

export function setClock(s, now, pauseOnly = false) {
  const { consumed, running } = readPractice(s, now)
  s.elapsed = consumed === hour && !pauseOnly ? 0 : consumed
  s.start = running || pauseOnly ? null : now
}

export function practicePanel(motion, state, open) {
  return `<details class="st-details st-practice" ${open ? 'open' : ''}>
    <summary>Dali’s four downs</summary>
    <div class="st-flow">
      <p>Compare four ${motion ? 'animated frames on your picture' : 'print treatments of your subject'}. Choose one to try it. Change your pick anytime.</p>
      <div class="st-downs">${downs.map((label, i) => `<button type="button" data-make="down" data-value="${i}">
        <span class="${frameClass(motion && effects[i])}"><canvas width="148" height="148" aria-hidden="true"></canvas></span>
        <b>${label} down</b><small>${motion ? EFFECTS[effects[i]] : STYLES[i]}</small>
      </button>`).join('')}</div>
      <p class="st-note" data-tip></p>
      <div class="st-fields">
        <label>Try a goal<select data-key="target"><option value="40" ${state.target === 40 ? 'selected' : ''}>40 tries</option><option value="70" ${state.target === 70 ? 'selected' : ''}>70 tries</option></select></label>
        <b data-tries></b>
        <span role="timer" aria-label="Time remaining" data-clock></span>
        <button type="button" class="st-btn" data-make="clock"></button>
      </div>
      <p class="st-note">Downs, variations, surprise prints and Dali palettes count as tries. The optional hour pauses when you switch tools or leave the tab. Keep creating after time runs out. Leaving Create resets this exercise.</p>
    </div>
  </details>`
}

export function selectDown(i, config, print) {
  return { config: { ...config, style: i }, print: { ...print, Finish: finishes[i] }, effect: effects[i] }
}

export function paintDowns(panel, source, motion, effect, config, print) {
  if (!panel?.open) return
  for (const item of panel.querySelectorAll('[data-make="down"]')) {
    const i = Number(item.dataset.value)
    const canvas = item.querySelector('canvas')
    const ctx = canvas.getContext('2d')
    const next = selectDown(i, config, print)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (motion) ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    else {
      ctx.save()
      ctx.scale(canvas.width / SIZE, canvas.height / SIZE)
      printMotif(ctx, next.config, next.print)
      applyFinish(ctx, next.print.Finish)
      ctx.restore()
    }
    item.setAttribute('aria-pressed', motion ? effect === next.effect :
      config.style === i && print.Finish === next.print.Finish)
  }
}
