import {
  closestTeams, currentWeek, fixturesForWeek, getFixture, includesTeam, suggestedEntry, teamFor,
} from './season-fixtures.mjs'
import { kickoffStatus } from './season-discovery.mjs'
import { formats, standings } from './season-standings.mjs'
import {
  advancePass, enroll, readSeason, saveSeason, storageKey, tiers,
} from './season-rewards.mjs'
import {
  calendar, displayDialog, favoriteDialog, helpTopic, receiptDialog,
  reviewPass, rewards, season, weeklyPicks, tierDialog, rankDialog, rewardDialog, cityDialog,
} from './season-views.mjs'

export { nflTeams, getFixture } from './season-fixtures.mjs'
export { getFavorite, getRewards, recordActivity, recordSeason } from './season-rewards.mjs'

const pages = { schedule: calendar, season, rewards }
const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const missing = () => {}

export function mountSeason(root, {
  view = 'schedule', active = [], onChange = missing, onPlay = missing, go = missing,
  toast = missing, ask = missing,
} = {}) {
  const scope = new AbortController()
  const { signal } = scope
  const first = readSeason()
  const ui = {
    week: first.week || currentWeek(), local: false, filter: 'all', reroll: 0,
    range:0, approach:1, allTiers:false, game:'',
    active: new Map(active.map(board => [board.id, board])),
  }
  const selectedFormat = first.passes.full ? 'full' : first.passes.half ||
    (suggestedEntry() >= 10 && suggestedEntry() <= 15) ? 'half' : 'full'

  function chooseFormat(type) {
    const pass = readSeason().passes[type]
    const { first, last } = formats[type]
    const suggested = suggestedEntry()
    Object.assign(ui, {
      type, count: 1, conference: 0, joined: suggested >= first && suggested <= last ? suggested : first,
      page: 0, seat: 0, receipt: pass?.through || first, through: (pass?.through ?? first-1) + 1,
    })
  }
  chooseFormat(selectedFormat)
  root.innerHTML = '<div class="sn-surface"><div class="sn-body"></div>' +
    '<dialog class="sn-dial" aria-labelledby="sn-dial-title"></dialog></div>'
  const area = root.querySelector('.sn-body')
  const dialog = root.querySelector('.sn-dial')
  let geoAttempt = 0
  const close = () => { geoAttempt++; dialog.close() }
  const popup = topic => displayDialog(dialog, topic)

  function clock() {
    if (document.hidden) return
    for (const item of root.querySelectorAll('[data-sn-time]')) {
      const f = getFixture(item.dataset.snTime)
      if (f) item.textContent = kickoffStatus(f)
    }
  }
  const timer = view === 'schedule' ? setInterval(clock,30000) : null

  function focusArea(name) {
    const target = area.querySelector('[data-sn-area="' + name + '"]')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start' })
  }

  function redraw(moveTo) {
    const el = document.activeElement
    const previous = el?.dataset.sn
    const field = el?.dataset.snField
    area.innerHTML = pages[view](readSeason(), ui)
    if (moveTo) return focusArea(moveTo)
    const next = [...area.querySelectorAll('[data-sn], [data-sn-field]')].find(node =>
      previous ? node.dataset.sn === previous : field && node.dataset.snField === field)
    next?.focus({ preventScroll: true })
  }

  function save(state) {
    saveSeason(state)
    onChange()
  }
  function setWeek(week) {
    const state = readSeason()
    state.week = ui.week = clamp(week, 1, 22)
    ui.filter = 'all'
    ui.reroll = 0
    save(state)
    redraw()
  }
  function suggestCity() {
    const field = dialog.querySelector('[data-sn-field="favorite"]')
    const value = field.value
    const attempt = ++geoAttempt
    const done = (nearby, status) => {
      if (signal.aborted || attempt !== geoAttempt || !dialog.open) return
      const preferred = dialog.querySelector('[data-sn-field="favorite"]')?.value ?? value
      popup(favoriteDialog(preferred, nearby, status))
    }
    const denied = () => done([], 'Location unavailable. Choose a city from the list above.')
    done([], 'Checking…')
    try {
      if (!navigator.geolocation) return denied()
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        const nearby = closestTeams(coords.latitude, coords.longitude)
        if (!nearby.length) return denied()
        done(nearby, 'Choose a nearby city, then save.')
      }, denied, { maximumAge: 300000, timeout: 10000, enableHighAccuracy: false })
    } catch { denied() }
  }

  dialog.addEventListener('cancel', () => { geoAttempt++ }, { signal })
  root.addEventListener('change', e => {
    const field = e.target.dataset.snField
    if (!field || field === 'favorite') return
    const value = e.target.value
    if (field === 'week') return setWeek(+value)
    if (['game','approach','range'].includes(field)) {
      ui[field] = field === 'game' ? value : +value
      ui.allTiers = false
      popup(tierDialog(readSeason(),ui))
      dialog.querySelector('[data-sn-field="'+field+'"]')?.focus({ preventScroll:true })
      return
    }
    if (field === 'tier') {
      if (!tiers.has(+value)) return
      const state = readSeason()
      state.tier = +value
      save(state)
    } else if (field === 'filter') ui.filter = value
    else if (field === 'local') ui.local = value === 'local'
    else if (field === 'advance') ui.through = +value
    else if (['count','joined','receipt','seat'].includes(field)) ui[field] = +value
    redraw()
  }, { signal })

  root.addEventListener('click', e => {
    const button = e.target.closest('button[data-sn]')
    if (!button || button.disabled) return
    const action = button.dataset.sn
    const [key, ...args] = action.split('-')
    const value = args.join('-')
    const state = readSeason()
    const pass = state.passes[ui.type]
    if (key === 'go') return go(value)
    if (key === 'help') return popup(helpTopic(value))
    if (key === 'ask') {
      close()
      return ask('coach101', helpTopic(value)[0] + ' — can you explain?')
    }
    if (action === 'close') return close()
    if (action === 'favorite') return popup(favoriteDialog(state.favorite))
    if (action === 'city' && state.favorite) return popup(cityDialog(state,ui))
    if (key === 'follow') {
      const fixture = getFixture(value)
      if (!fixture || !includesTeam(fixture,teamFor(state.favorite))) return
      close()
      state.week = ui.week = fixture.week
      ui.filter = 'all'
      ui.reroll = 0
      const rest = weeklyPicks(state,ui).filter(id=>id!==value)
      state.slots[ui.week] = [value,...rest].slice(0,3)
      save(state)
      toast('City matchup pinned to Week ' + ui.week)
      return redraw()
    }
    if (action === 'locate') return suggestCity()
    if (key === 'nearest') {
      const picker = dialog.querySelector('[data-sn-field="favorite"]')
      picker.value = value
      picker.focus()
      return
    }
    if (action === 'tiers') {
      ui.game = weeklyPicks(state,ui)[0] || fixturesForWeek(ui.week)[0].id
      ui.allTiers = false
      return popup(tierDialog(state,ui))
    }
    if (action === 'moretiers') {
      ui.allTiers = !ui.allTiers
      popup(tierDialog(state,ui))
      dialog.querySelector('[data-sn="moretiers"]')?.focus({preventScroll:true})
      return
    }
    if (action === 'starter' || key === 'tier') {
      const tier = action === 'starter' ? 0 : +value
      if (!tiers.has(tier) || getFixture(ui.game)?.week !== ui.week) return
      state.tier = tier
      if (tier) {
        const old = weeklyPicks(state,ui).filter(id=>id!==ui.game)
        state.slots[ui.week] = [ui.game,...old].slice(0,3)
      }
      close()
      save(state)
      toast(tier ? 'Pinned matchup. New boards use ' + tier + ' credits per square.' : 'New boards use the free Starter tier.')
      return redraw()
    }
    if (key === 'rank' && pass) {
      const topic = rankDialog(pass,+value)
      if (topic) popup(topic)
      return
    }
    if (key === 'reward') {
      const game = state.games.find(g=>g.id===value)
      if (game) popup(rewardDialog(game))
      return
    }
    if (action === 'save-favorite') {
      const team = teamFor(dialog.querySelector('[data-sn-field="favorite"]').value)
      const prior = state.favorite
      state.favorite = team?.abbr || ''
      const game = fixturesForWeek(ui.week).find(f=>includesTeam(f,team))
      if (game && prior !== state.favorite) {
        const old = weeklyPicks(state,ui).filter(id=>id!==game.id)
        state.slots[ui.week] = [game.id,...old].slice(0,3)
      }
      ui.filter = 'all'
      close()
      save(state)
      toast(team ? team.name + ' selected. Quick pick favors your city.' : 'City preference removed.')
      return redraw()
    }
    if (action === 'earlier') return setWeek(ui.week - 1)
    if (action === 'later') return setWeek(ui.week + 1)
    if (action === 'current') return setWeek(currentWeek())
    if (key === 'week') return setWeek(+value)
    if (action === 'jump-list') return focusArea('list')
    if (key === 'play') {
      const f = getFixture(value)
      if (!f) return
      state.week = ui.week
      state.slots[ui.week] ??= weeklyPicks(state, ui)
      save(state)
      const played = state.games.some(g=>g.id===value)
      return onPlay(state.tier && !played ? { ...f, tier: state.tier } : { ...f })
    }
    if (action === 'quick') {
      const before = weeklyPicks(state, ui)
      delete state.slots[ui.week]
      let picks
      for (let i = 0; i < 5; i++) {
        ui.reroll++
        picks = weeklyPicks(state, ui)
        if (picks.some(id => !before.includes(id))) break
      }
      state.slots[ui.week] = picks
      save(state)
      toast('Lineup refreshed. Your saved boards are unchanged.')
    } else if (key === 'pin') {
      if (getFixture(value)?.week !== ui.week) return
      const ids = weeklyPicks(state, ui)
      const pinned = ids.includes(value)
      state.slots[ui.week] = pinned ? ids.filter(id => id !== value) : [value, ...ids].slice(0, 3)
      save(state)
      toast(pinned ? 'Removed from your lineup.' : 'Added to your lineup.')
    } else if (key === 'format' && Object.hasOwn(formats, value)) chooseFormat(value)
    else if (key === 'conf') ui.conference = +value
    else if (action === 'review-pass') return popup(reviewPass(ui))
    else if (action === 'enroll') {
      close()
      if (enroll(ui.type, ui.joined, ui.conference, ui.count)) {
        const wasVIP = state.passes.full || state.passes.half
        toast(wasVIP ? 'Pass ready.' : 'VIP unlocked · +100 Orange')
        onChange()
      } else toast('Check your existing pass and choices.')
      chooseFormat(ui.type)
    } else if (action === 'advance' && pass) {
      if (advancePass(ui.type, ui.through)) {
        ui.receipt = ui.through
        const updated = readSeason().passes[ui.type]
        const best = standings(updated).mine[0]
        toast('Through ' + (ui.through === 22 ? 'the final' : 'round ' + ui.through) + ' · Best rank #' + best.rank)
        ui.page = Math.floor((best.rank - 1) / 10)
        ui.through++
        onChange()
      } else chooseFormat(ui.type)
    } else if (action === 'my-rank' && pass) {
      ui.page = Math.floor((standings(pass).mine[0].rank - 1) / 10)
      return redraw('table')
    } else if (key === 'page') {
      ui.page = clamp(+value, 0, 9)
      return redraw('table')
    } else if (key === 'receipt' && pass) {
      const topic = receiptDialog(pass, ui, value)
      if (topic) popup(topic)
      return
    }
    redraw()
  }, { signal })

  window.addEventListener('storage', e => {
    if (e.key === storageKey || e.key === null) {
      close()
      chooseFormat(ui.type)
      ui.week = readSeason().week || currentWeek()
      redraw()
      onChange()
    }
  }, { signal })
  redraw()
  return () => { scope.abort(); clearInterval(timer); close() }
}
