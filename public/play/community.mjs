import {
  access, countFinish, forget, fromLink, guestLink, parseInvite, preferences, remember,
  requestRoom, savePreferences, maxFill, seatCap, openSeats, roomPreset,
} from './community-data.mjs'
import {
  confirmDialog, content, countdown, drawDialog, infoDialog, invitationDialog,
  inviteBlurb, pasteDialog, questions, showDialog, coachRoom,
} from './community-views.mjs'
import { announcements, reactions, validLabel, isRoomId, roomCalls, boosts } from './room-options.mjs'
import { fixturesForWeek } from './season-fixtures.mjs'
import { getRewards } from './season-rewards.mjs'
import { getEquipped, publicMarker } from './studio-store.mjs'
import { randomHex, verifyDraw } from './proof.mjs'
import { hostTip, hostTone, roomStage } from './community-coach.mjs'

export { parseInvite, roomSummary } from './community-data.mjs'

const none = () => {}
const credentials = seat => ({ id:seat.id, key:seat.key, secret:seat.secret })
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const validIndex = i => Number.isInteger(i) && i >= 0 && i < 100
// Large groups often share a single Wi-Fi connection. Poll less as
// membership grows, and stop polling a background tab entirely.
export const pollDelay = room => room.turn===4 ? 30000 : Math.max(4500,Math.min(12000,room.count*600))

export function mountCommunity(root, {
  view = 'host', club, game, teams, go = none, ask = none, toast = none, onChange = none,
  onFinish = none, onEvent = none, onContext = none, grid, invite, preset, enabled = false,
}) {
  const lifecycle = new AbortController()
  const { signal } = lifecycle
  const prefs = preferences()
  const ctx = {
    prefs, teams, grid, enabled, vip:getRewards().vip, choice:'',
    preset:enabled && view==='host' ? roomPreset(preset) : null,
    panel:enabled && view === 'room' ? 'rooms' : 'create',
    answers:[], checked:false, loading:false, issue:'', cursor:0,
    notice:announcements[0], promo:'Game night', quarter:-1, regulation:false, example:'welcome',
    form:{
      name: validLabel(club?.name) ? club.name : '', title:'Game Night',
      kind:'group', seats:20, calls:false, acceptCalls:false,
      marker:publicMarker(getEquipped()), showMarker:true,
      tier:prefs.tier, color:prefs.color, boost:prefs.boost, vipOnly:false,
      cap:prefs.cap, count:4, vipCount:0, real:Math.min(12, 4 * prefs.cap), allCheered:true,
      week:0, match:teams[game?.match] ? game.match : 0, fixture:'',
    },
  }
  function adaptExample() {
    const form = ctx.form
    if (form.seats===2 && form.boost===boosts[2]) form.boost = boosts[0]
    form.count = Math.min(form.count,form.seats)
    form.vipCount = Math.min(form.count,form.vipCount)
    form.real = clamp(form.real,form.count,maxFill(form))
  }
  function useMode(kind) {
    const f = ctx.form
    if (kind===f.kind) return
    const config = ctx.preset?.kind===kind ? ctx.preset :
      kind==='friend' ? roomPreset({kind,match:f.match,fixture:f.fixture}) :
        kind==='group' ? {kind,seats:20,title:'Game Night'} : null
    if (!config) return
    const title = ['Game Night','Friend Challenge','Private Daily'].includes(f.title) ? config.title : f.title
    Object.assign(f,config,{title})
    adaptExample()
  }
  if (ctx.preset) useMode(ctx.preset.kind)
  onContext(null)
  root.innerHTML = '<div class="cm-surface">' +
    '<div class="cm-feedback" role="alert" hidden></div><div class="cm-status" role="status"></div><div class="cm-body"></div>' +
    '<dialog class="cm-modal" aria-labelledby="cm-heading"></dialog></div>'
  const body = root.querySelector('.cm-body')
  const feedback = root.querySelector('.cm-feedback')
  const status = root.querySelector('.cm-status')
  const dialog = root.querySelector('.cm-modal')
  let seat, draft, poll, sending = false, reading = false, epoch = 0
  let pending, finishedRoom, timer, retryAfter = 0, posting = false
  let target = invite

  function report(text = '') {
    feedback.hidden = !text
    feedback.textContent = text
  }
  function draw() {
    if (signal.aborted) return
    const active = document.activeElement
    const restore = !dialog.open && body.contains(active)
    const focus = active?.dataset || {}
    const drawer = active?.closest('[data-cm-drawer]')?.dataset.cmDrawer
    const open = [...body.querySelectorAll('[data-cm-drawer][open]')].map(d => d.dataset.cmDrawer)
    const grid = body.querySelector('.large-grid .tiles')
    const x = grid?.scrollLeft || 0, y = grid?.scrollTop || 0
    body.innerHTML = content(ctx)
    if (grid) body.querySelector('.large-grid .tiles')?.scrollTo(x,y)
    for (const el of body.querySelectorAll('[data-cm-drawer]')) el.open = open.includes(el.dataset.cmDrawer)
    if (!restore) return
    const key = ['roomSquare','cm','cmField','cmHeading','action'].find(k => focus[k] !== undefined)
    const scope = drawer && body.querySelector('[data-cm-drawer="'+drawer+'"]')
    const same = active.tagName==='SUMMARY' ? scope?.querySelector('summary') :
      key && [...(scope || body).querySelectorAll('button,input,select,[data-cm-heading]')].find(
        el => el.dataset[key]===focus[key] && el.tagName===active.tagName && !el.disabled &&
          (!focus.cm?.startsWith('remove-') || el.getAttribute('aria-label')===active.getAttribute('aria-label')))
    if (same) return same.focus({preventScroll:true})
    // A phase change can replace or disable the focused button. Give keyboard
    // users a sensible next step without stealing focus outside this module.
    const next = {ready:'unready',unready:'ready',quick:'ready',clear:'quick',
      lock:ctx.room?.calls ? 'call-home' : 'advance',advance:'call-home',seal:'advance'}[focus.cm]
    const target = next && body.querySelector('[data-cm="'+next+'"]:enabled')
    const result = body.querySelector('.cm-recap [data-cm-heading]')
    const fallback = result && body.clientWidth<=855 ? body.querySelector('.cm-score') :
      result || body.querySelector('[data-cm-heading]')
    const destination = target || (focus.cm==='seal' && body.querySelector('[data-cm-heading="calls"]')) || fallback
    destination?.focus()
  }
  const modal = topic => showDialog(dialog, topic)
  function dismiss() {
    dialog.close()
    dialog.replaceChildren()
  }
  function errorPage(message, retry = false) {
    onContext(null)
    clearTimeout(poll)
    dismiss()
    report()
    Object.assign(ctx,{room:null,preview:null,issue:message,loading:false,retry})
    draw()
  }

  function notify(prev, room) {
    if (!prev) return
    if (prev.turn !== room.turn && prefs.score) toast('Quarter ' + room.turn + ' complete')
    else if (prev.locked !== room.locked) toast('Board locked. Digits revealed.')
    else if (prev.count !== room.count && prefs.people) toast(room.count + ' players in the room')
    else if (prev.announcement !== room.announcement && prefs.message) toast(room.announcement)
    else if (prefs.ready && room.me===0 && readyToPlay(room) && !readyToPlay(prev))
      toast('Calls are in. Play Q' + (room.turn+1) + ' when ready.')
    else if (prefs.ready && room.count >= 2 && !room.locked && room.players.every(p=>p.ready) &&
      !prev.players.every(p=>p.ready)) toast('Everyone is ready')
  }
  function readyToPlay(room) {
    return room.callState && room.turn<4 && room.players.every((p,i)=>p.left || room.callState.submitted[i])
  }

  async function postResult(room) {
    if (posting || !ctx.verified || room.turn!==4 || finishedRoom===seat.id) return
    // The local rewards journal and coaches never need individual calls.
    const {callState, ...publicResult} = room
    const result = {...publicResult,id:seat.id}
    const current = () => !signal.aborted && ctx.room===room && seat?.id===result.id &&
      access(result.id)?.secret===seat.secret
    posting = true
    try {
      await onFinish(result,current)
      if (!current()) return
      finishedRoom = result.id
      ctx.paymentFailed = false
      report()
      countFinish(result)
      onChange()
    } catch (err) {
      if (signal.aborted || ctx.room!==room) return
      if (err?.code==='WALLET_ERASED') {
        return errorPage('This seat or its local game data was removed. Wallet changes stopped.')
      }
      ctx.paymentFailed = err?.code==='WALLET_CHANGED' ? 'changed' : 'storage'
      report('Group bonus pending. See Final statement for recovery steps.')
    } finally {
      posting = false
    }
  }

  async function applyRoom(room, silent = false) {
    if (!room || !Array.isArray(room.players) || !room.players[room.me]) throw new Error('Invalid room state.')
    if (ctx.room && room.rev <= ctx.room.rev && !ctx.paymentFailed && ctx.verified !== false) return
    const previous = ctx.room
    if (previous?.turn !== room.turn) { ctx.quarter = -1; ctx.regulation = false }
    if (previous?.turn !== room.turn || room.callState?.mine) ctx.choice = ''
    if (previous?.invite && previous.invite !== room.invite) dismiss()
    if (!previous) ctx.notice = room.announcement
    Object.assign(ctx,{ room, loading:false, issue:'', preview:null })
    if (previous && previous.turn !== room.turn && prefs.score) {
      const q = room.quarters?.at(-1)
      if (q) status.textContent = (room.turn===4 ? 'Final' : 'Quarter ' + room.turn) +
        '. Home ' + q.home + ', away ' + q.away + '. Square ' + (q.index+1) + '.' +
        (room.callState && room.turn<4 ? ' Choose a call or pass for Q' + (room.turn+1) + '.' : '')
    } else if (room.callState && room.turn<4) {
      const active = room.players.filter(p=>!p.left).length
      status.textContent = 'Q' + (room.turn+1) + '. ' +
        (room.callState.mine ? 'Your response is sealed. ' : 'Call or pass. ') +
        room.callState.submitted.filter(Boolean).length + ' of ' + active + ' responses in.'
    }
    report()
    onContext(coachRoom(ctx))
    if (silent) notify(previous, room)
    if (room.axisDigest && room.turn<4 && !seat.axisDigest && seat.digest===room.digest) {
      seat.axisDigest=room.axisDigest
      // Never re-create a key that another tab erased while this one was open.
      const stored=access(seat.id)
      if (stored?.secret===seat.secret && !stored.axisDigest) remember(seat,room)
    }
    if (room.turn === 4 && finishedRoom !== seat.id) {
      const valid = (!seat.digest || seat.digest === room.digest) && (!previous || previous.digest === room.digest) &&
        (!seat.axisDigest || seat.axisDigest===room.axisDigest) &&
        (!previous?.axisDigest || previous.axisDigest===room.axisDigest) &&
        (room.version!==3 || !!room.axisDigest) && await verifyDraw(room).catch(()=>false)
      if (signal.aborted || ctx.room !== room) return
      ctx.verified = valid
      if (valid) await postResult(room)
    }
    draw()
  }

  function schedule() {
    clearTimeout(poll)
    if (!signal.aborted && ctx.room && document.visibilityState !== 'hidden') {
      poll = setTimeout(() => refresh(true), Math.max(pollDelay(ctx.room),retryAfter-Date.now()))
    }
  }
  async function refresh(silent = false) {
    if (!seat || !ctx.room || signal.aborted) return
    if (reading || sending || posting || (silent && (dialog.open || Date.now()<retryAfter))) return schedule()
    const token = epoch
    reading = true
    try {
      const result = await requestRoom({
        action:'read', ...credentials(seat), rev:silent && !ctx.paymentFailed ? ctx.room.rev : undefined,
      },signal)
      if (signal.aborted || token !== epoch) return
      if (!result.unchanged) await applyRoom(result, silent)
      if (!silent && !ctx.paymentFailed) { report(); toast('Room up to date') }
    } catch (err) {
      if (signal.aborted || token !== epoch) return
      if (err.status === 429) retryAfter = Date.now() + 60000
      if (err.status === 403 || err.status === 404) {
        forget(seat.id)
        errorPage(err.message)
      } else report(err.message)
    } finally {
      reading = false
      schedule()
    }
  }

  async function enter(value) {
    if (!enabled || sending) return
    const id = typeof value === 'string' ? value : value?.id
    if (!isRoomId(id)) return errorPage('Paste a complete invitation from your host.')
    target = value
    const token = ++epoch
    const userAction = body.contains(document.activeElement)
    clearTimeout(poll)
    pending = null
    draft = null
    ctx.form.acceptCalls = false
    ctx.choice = ''
    status.textContent = ''
    onContext(null)
    seat = access(id)
    finishedRoom = null
    Object.assign(ctx,{ issue:'', loading:true, preview:null, room:null, verified:undefined,
      paymentFailed:false, reviewLineup:false, cursor:0, quarter:-1, regulation:false, promo:'Game night' })
    report()
    draw()
    const clean = typeof value==='object' && parseInvite('#room=' + id + '.' + value.key + '.' + value.invite)
    try {
      if (seat) {
        try {
          const r = await requestRoom({action:'read',...credentials(seat)},signal)
          if (signal.aborted || token !== epoch) return
          await applyRoom(r)
          return schedule()
        } catch (err) {
          // The host may have removed a guest while this tab was closed.
          // A renewed invitation can still be previewed in the same visit.
          if (signal.aborted || token !== epoch) return
          if (err.status!==403 || !clean) throw err
          forget(id)
          seat = null
        }
      }
      if (!clean) return errorPage('No saved seat found. Ask the host for a fresh invitation.')
      const r = await requestRoom({ action:'peek',...clean },signal)
      if (signal.aborted || token !== epoch) return
      draft = { ...clean, secret:randomHex(32) }
      ctx.preview = r
      ctx.loading = false
      draw()
      if (userAction && document.activeElement===document.body) body.querySelector('[data-cm-heading]')?.focus()
    } catch (err) {
      if (signal.aborted || token !== epoch) return
      if (err.status===429) retryAfter = Date.now() + 60000
      const invalid = err.status === 403 || err.status === 404
      if (invalid && seat) forget(id)
      errorPage(err.message,!invalid)
    }
  }

  function validate(create) {
    const { name, title } = ctx.form
    if (create && !validLabel(title.trim(),28)) {
      report('Enter a short room title. Use letters, numbers, spaces, underscores or hyphens.')
      body.querySelector('[data-cm-field="title"]')?.focus()
      return false
    }
    if (validLabel(name.trim())) return true
    report('Choose a nickname with 1–16 letters, numbers, spaces, underscores or hyphens.')
    body.querySelector('[data-cm-field="name"]')?.focus()
    return false
  }

  async function act(action, more = {}, autoPick = false) {
    const create = action === 'create'
    const joining = action === 'join'
    if (!enabled || sending || (!create && !joining && !seat)) return
    if ((create || joining) && !validate(create)) return
    const f = ctx.form
    let identity
    if (create || joining) {
      if (joining && !draft) return
      if (joining && ctx.preview?.calls && !f.acceptCalls) return report('Agree to call or pass each quarter to join.')
      identity = {
        name:f.name.trim(), marker:f.showMarker ? f.marker : '', vip:getRewards().vip,
        ...(joining ? {...draft,...(ctx.preview?.calls ? {acceptCalls:true} : {})} : {
          secret:randomHex(32), title:f.title.trim(), tier:f.tier, color:f.color, boost:f.boost, cap:f.cap,
          match:f.match, fixture:f.week ? f.fixture : '', vipOnly:f.tier>=50 && f.vipOnly,
          ...(f.calls ? {calls:true} : {}), ...(f.seats===2 ? {seats:2} : {}),
        }),
      }
    } else identity = credentials(seat)
    if (action==='pick' || action==='unready') {
      more = {...more,expectedPicks:ctx.room.players[ctx.room.me].picks,expectedPickRevision:ctx.room.pickRevision}
    }
    sending = true
    epoch++
    body.setAttribute('aria-busy','true')
    report()
    clearTimeout(poll)
    let conflict = false
    try {
      let result
      try {
        result = await requestRoom({action,...identity,...more},signal)
      } catch (err) {
        // Another guest can claim a random square between refreshes. Redraw
        // only the random additions once. Never substitute a hand-picked tile.
        if (!autoPick || err.status !== 409 || signal.aborted) throw err
        const latest = await requestRoom({action:'read',...identity},signal)
        if (signal.aborted) return
        await applyRoom(latest)
        const mine = latest.players[latest.me]
        if (latest.pickRevision!==more.expectedPickRevision || mine.picks.length!==more.expectedPicks.length ||
            mine.picks.some((value,i)=>value!==more.expectedPicks[i])) return toast(err.message)
        if (latest.locked || mine.ready || mine.picks.length >= seatCap(latest)) return
        result = await requestRoom({action:'pick',...identity,expectedPicks:mine.picks,
          expectedPickRevision:latest.pickRevision,picks:randomPicks(latest)},signal)
      }
      if (signal.aborted) return
      if (result.closed || result.left) {
        forget(seat.id)
        toast(result.closed ? 'Room closed for everyone.' : 'You left the room.')
        onChange()
        return go('host')
      }
      if (create || joining) {
        seat = create ? {id:result.id,key:result.key,secret:identity.secret} : credentials(identity)
        seat.digest = result.digest
        const stored = remember(seat,result)
        target = seat.id
        draft = null
        onEvent(create ? 'host' : 'joined',seat.id)
        onChange()
        if (!stored) toast('Room access lasts in this tab only.')
        if (view === 'host') return go('room',seat.id)
      }
      await applyRoom(result)
      if (action === 'rotate' || action === 'remove') toast('Invitation renewed. Previous links no longer work.')
      if (action === 'announce') toast('Notice posted to this room.')
    } catch (err) {
      if (signal.aborted) return
      if (err.status===429) retryAfter = Date.now() + 60000
      if (joining && err.status===409) {
        // Keep the name field available if the nickname alone conflicted.
        // The preview excludes the roster even when a room becomes full.
        try {
          const { id, key, invite } = draft
          const preview = await requestRoom({action:'peek',id,key,invite},signal)
          if (signal.aborted) return
          ctx.preview = preview
          draw()
          if (!openSeats(preview)) return
          body.querySelector('[data-cm-field="name"]')?.focus()
        } catch (e) {
          if (!signal.aborted) errorPage(e.message,true)
          return
        }
      }
      if ((err.status === 403 || err.status === 404) && (seat || joining)) {
        if (seat) forget(seat.id)
        return errorPage(err.message,joining && err.status===403)
      }
      report(err.message)
      if (err.status === 409 && seat) {
        conflict = true
        if (action==='lock') {
          ctx.reviewLineup = true
          draw()
        }
        toast(err.message)
      } else feedback.scrollIntoView({block:'nearest'})
    } finally {
      sending = false
      body.removeAttribute('aria-busy')
      if (conflict) refresh(true)
      else schedule()
    }
  }

  function pick(index) {
    if (!ctx.room || !validIndex(index)) return
    const r = ctx.room, player = r.players[r.me]
    ctx.cursor = index
    if (r.locked) return toast('Digits are locked. Review the score after each quarter.')
    if (player.ready) return toast('Choose Edit picks to change your squares.')
    if (r.players.some((p,i)=>i!==r.me && p.picks.includes(index))) return toast('Another player has this square.')
    if (player.picks.includes(index)) return act('pick',{picks:player.picks.filter(i=>i!==index)})
    if (player.picks.length>=seatCap(r)) return toast('At your limit. Tap one of your squares to release it.')
    return act('pick',{picks:[...player.picks,index]})
  }
  function randomPicks(r) {
    const picks = [...r.players[r.me].picks]
    const taken = new Set(r.players.flatMap(p=>p.picks))
    const choices = Array.from({length:100},(_,i)=>i).filter(i=>!taken.has(i))
    const limit = seatCap(r)
    while (picks.length<limit && choices.length) {
      const n = crypto.getRandomValues(new Uint32Array(1))[0] % choices.length
      picks.push(choices.splice(n,1)[0])
    }
    return picks
  }

  async function share(kind) {
    if (ctx.room.me !== 0 || !ctx.room.invite || !openSeats(ctx.room)) return
    const link = guestLink(location.origin,seat,ctx.room.invite)
    if (!link) return
    const blurb = inviteBlurb(ctx)
    const text = kind==='copy' ? link : blurb + '\n' + link
    const message = dialog.querySelector('[data-cm-feedback]')
    const native = kind==='share' && typeof navigator.share === 'function'
    try {
      if (native) await navigator.share({ title:ctx.room.title, text:blurb, url:link })
      else await navigator.clipboard.writeText(text)
      if (signal.aborted) return
      message.textContent = native ? 'Invitation shared.' : 'Copied. Send privately to your group.'
      onEvent('share',seat.id)
      onChange()
    } catch (err) {
      if (err.name==='AbortError' || signal.aborted) return
      const backup = dialog.querySelector('[data-cm-backup]')
      if (!backup) return
      backup.hidden = false
      const input = backup.querySelector('textarea')
      input.value = text
      input.focus()
      input.select()
      message.textContent = 'Use your device’s copy command, then share privately.'
    }
  }

  function savePrefs() {
    const ok = savePreferences(prefs)
    Object.assign(ctx.form,{tier:prefs.tier,color:prefs.color,boost:prefs.boost,cap:prefs.cap})
    adaptExample()
    toast(ok ? 'Host settings saved.' : 'Saved in this tab only.')
  }
  root.addEventListener('input', event => {
    const field = event.target.dataset.cmField
    if (field==='name' || field==='title') ctx.form[field] = event.target.value
  },{signal})
  root.addEventListener('change', event => {
    const el = event.target
    const field = el.dataset.cmField
    if (!field || field==='name' || field==='title') return
    const value = el.type === 'checkbox' ? el.checked : el.value
    if (field==='notice') { ctx.notice = value; return }
    if (field==='coach-example') {
      ctx.example = value
      return draw()
    }
    if (field==='pref-tone' || field==='room-tone') {
      prefs.tone = hostTone(value)
      if (field==='room-tone') {
        savePreferences({...preferences(),tone:prefs.tone})
        toast('Host coach updated on this device.')
      }
      return draw()
    }
    if (field==='boostRoom') return act('boost',{value})
    if (field==='promo') {
      ctx.promo = value
      dialog.querySelector('[data-cm-blurb]').textContent = inviteBlurb(ctx)
      return
    }
    if (field.startsWith('quiz-')) {
      ctx.answers[+field.slice(5)] = Number(value)
      ctx.checked = false
      return
    }
    if (field.startsWith('pref-')) {
      const key = field.slice(5)
      prefs[key] = key==='tier' || key==='cap' ? Number(value) : value
      return
    }
    if (['goal','stage','group'].includes(field)) { prefs[field] = value; return }
    if (!Object.hasOwn(ctx.form,field)) return
    const form = ctx.form
    form[field] = typeof form[field] === 'number' ? Number(value) : value
    if (field==='week') form.fixture = form.week ? fixturesForWeek(form.week)[0].id : ''
    if (field==='tier' && form.tier<50) form.vipOnly = false
    adaptExample()
    draw()
  },{signal})

  root.addEventListener('keydown', event => {
    const tile = event.target.closest('[data-room-square]')
    if (!tile || !ctx.room) return
    const index = Number(tile.dataset.roomSquare)
    const row = Math.floor(index/10)*10
    const moves = {
      ArrowUp:Math.max(index-10,index%10), ArrowDown:Math.min(index+10,90+index%10),
      ArrowLeft:Math.max(row,index-1), ArrowRight:Math.min(row+9,index+1),
      Home:event.ctrlKey ? 0 : row, End:event.ctrlKey ? 99 : row+9,
    }
    if (!Object.hasOwn(moves,event.key)) return
    event.preventDefault()
    event.stopPropagation()
    ctx.cursor = moves[event.key]
    tile.tabIndex = -1
    const next = body.querySelector('[data-room-square="'+ctx.cursor+'"]')
    next.tabIndex = 0
    next.focus()
  },{signal})

  function confirm(action, index) {
    const member = action==='remove' ? ctx.room.players[index] : null
    // Confirm the lineup the host actually saw, even if the room changes
    // while the confirmation dialog is open.
    pending = {action, payload:member ? {member:member.id} :
      action==='lock' ? {expectedLineupRevision:ctx.room.lineupRevision} : {}}
    modal(confirmDialog(action,member?.name,ctx.paymentFailed,ctx.room))
  }

  root.addEventListener('click', event => {
    const tile = event.target.closest('[data-room-square]')
    if (tile && sending) return toast('Saving your last change. Tap again in a moment.')
    if (tile) return pick(Number(tile.dataset.roomSquare))
    const button = event.target.closest('button[data-cm]')
    if (!button || button.disabled) return
    const action = button.dataset.cm
    const [key,...parts] = action.split('-')
    const value = parts.join('-')
    const r = ctx.room
    if (action==='dismiss') return dismiss()
    if (sending || posting) return toast('Saving your change…')
    if (key==='info') return modal(infoDialog(value))
    if (key==='go') return go(value)
    if (key==='open') return go('room',value)
    if (key==='mode' && !r) {
      useMode(value)
      return draw()
    }
    if (action==='ask') {
      dismiss()
      return ask('phil','How do I host a community board and earn a group bonus?')
    }
    if (key==='tab') {
      ctx.panel = value
      report()
      return draw()
    }
    if (action==='save-prefs') return savePrefs()
    if (action==='grade') {
      ctx.checked = true
      if (questions.every((q,i)=>q[2]===ctx.answers[i])) {
        prefs.trained = true
        savePrefs()
      } else toast('Check the guidance under each question and try again.')
      return draw()
    }
    if (action==='paste') return modal(pasteDialog())
    if (action==='preview') {
      const input = dialog.querySelector('[data-cm-invite]')
      const found = fromLink(input.value.trim(),location.origin)
      if (!found) {
        dialog.querySelector('[data-cm-feedback]').textContent = 'Use the entire invitation for this site, including #room=.'
        return
      }
      input.value = ''
      dismiss()
      return enter(found)
    }
    if (action==='create' || action==='join') return act(action)
    if (action==='retry') return enter(target)
    if (!r) return
    if (key==='jump') {
      const target = [...body.querySelectorAll('[data-cm-heading]')].find(el=>el.dataset.cmHeading===value)
      target?.focus({preventScroll:true})
      const start = value==='score' && body.clientWidth>855 ? body.querySelector('.cm-room') : target
      start?.scrollIntoView({block:'start'})
      return
    }
    if (action==='refresh') return refresh()
    if (action==='retry-bonus' && ctx.paymentFailed && ctx.verified) {
      if (reading) return toast('Checking room updates. Try again in a moment.')
      // The draw was verified. Retry only the local journal write.
      return postResult(r).then(draw)
    }
    if (action==='use-notice' && r.me===0) {
      const suggestion = hostTip(prefs.tone,roomStage(r))?.notice
      if (!suggestion) return
      ctx.notice = suggestion
      const field = body.querySelector('[data-cm-field="notice"]')
      field.value = suggestion
      field.focus()
      return toast('Selected. Choose Announce to post to your room.')
    }
    if (action==='invite') return modal(invitationDialog(ctx))
    if (action==='proof') return modal(drawDialog(r,ctx.verified))
    if (['share','copy','promo'].includes(action)) return share(action)
    if (['close','leave','lock','remove','rotate'].includes(key)) return confirm(key,Number(value))
    if (action==='confirm' && pending) {
      const {action:op,payload} = pending
      pending = null
      dismiss()
      return act(op,payload)
    }
    if (key==='cheer') return act('cheer',{value:reactions[+value]})
    if (action==='announce') return act('announce',{value:ctx.notice})
    if (action==='ready') return act('pick',{picks:r.players[r.me].picks, ready:true})
    if (action==='unready') return act('unready')
    if (action==='quick') return act('pick',{picks:randomPicks(r)},true)
    if (action==='clear') return act('pick',{picks:[]})
    if (r.callState && r.turn<4 && !r.callState.mine) {
      if (key==='call' && roomCalls.includes(value)) {
        ctx.choice = value
        return draw()
      }
      if (action==='seal' && roomCalls.includes(ctx.choice))
        return act('call',{turn:r.turn,value:ctx.choice})
    }
    if (action==='advance') return act('advance',{turn:r.turn})
    if (key==='quarter' || action==='overtime') {
      ctx.quarter = action==='overtime' ? 3 : Number(value)
      ctx.regulation = key==='quarter' && Boolean(r.quarters[ctx.quarter]?.regulation)
      draw()
    }
  },{signal})

  dialog.addEventListener('cancel', () => { pending = null; dialog.replaceChildren() }, {signal})
  function tick() {
    if (ctx.preview && ctx.preview.expires<=Date.now()) {
      return errorPage('This invitation has expired. Ask your host for a new room.')
    }
    if (ctx.room && ctx.room.expires<=Date.now()) {
      forget(seat.id)
      return errorPage('This room has expired. Create a new room to play again.')
    }
    for (const el of body.querySelectorAll('[data-cm-time]')) el.textContent = countdown(+el.dataset.cmTime)
  }
  function resume() {
    clearTimeout(poll)
    if (document.visibilityState!=='hidden') {
      tick()
      if (ctx.room) refresh(true)
    }
  }
  if (enabled) {
    timer = setInterval(tick,1000)
    document.addEventListener('visibilitychange',resume,{signal})
    window.addEventListener('online',resume,{signal})
  }
  if (enabled && view==='room' && target) enter(target)
  else draw()
  return () => {
    lifecycle.abort()
    onContext(null)
    clearTimeout(poll)
    clearInterval(timer)
    dismiss()
    draft = null
    target = null
  }
}
