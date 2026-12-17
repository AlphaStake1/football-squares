// Score Snap builds the same training board for everyone on a given UTC day.
// Its timer and score are independent from the main game's draw and awards.
const letters = ['A','B','C','D']
const digits = [0,1,2,3,4,5,6,7,8,9]
export const SNAP_MS = 12000
const DAY = 86400000

// Use a separate deterministic stream and fresh arrays for each daily deck.
export function dailySnap(day=Math.floor(Date.now()/DAY)) {
  if (!Number.isSafeInteger(day) || day < 0 || day > 1e8) throw new RangeError('Invalid UTC day')
  let seed = (day ^ 0x657219cb) >>> 0
  const random = limit => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0
    return Math.floor(seed*limit/4294967296)
  }
  function shuffle(list) {
    const deck = [...list]
    for (let i=deck.length-1;i>0;i--) {
      const j = random(i+1)
      ;[deck[j],deck[i]] = [deck[i],deck[j]]
    }
    return deck
  }
  const homeDigits = shuffle(digits), awayDigits = shuffle(digits)
  const awayOrder = shuffle(digits)
  const calls = shuffle(digits).map((h,i)=>{
    const a = awayOrder[i]
    const home = 10*(1+random(4))+h, away = 10*(1+random(4))+a
    const col = homeDigits.indexOf(h), row = awayDigits.indexOf(a)
    // The three decoys deliberately test swapped axes and following just one digit.
    const nearCol = h===a ? (col+1+random(9))%10 : homeDigits.indexOf(a)
    const nearRow = h===a ? (row+1+random(9))%10 : awayDigits.indexOf(h)
    const index = row*10+col
    const options = shuffle([index,row*10+nearCol,nearRow*10+col,nearRow*10+nearCol])
    return {home,away,index,options,correct:options.indexOf(index)}
  })
  return {day,homeDigits,awayDigits,calls}
}

export function readSnap(state,call,choice,elapsed) {
  if (state.phase!=='live' || !Number.isFinite(elapsed) || elapsed<0) return state
  const late = state.timed && elapsed>=SNAP_MS
  if (!late && (!Number.isInteger(choice) || choice<0 || choice>=letters.length)) return state
  const success = !late && call.correct === choice
  const outcomes = [...state.outcomes,success]
  return {...state,phase:outcomes.length===10 ? 'done' : 'review',outcomes,
    score:state.score + (success ? 10 : 0),late,choice:late ? null : choice,success}
}

export function playSnap(root,{signal,finish,initialTimed=false}) {
  const board = dailySnap()
  const date = new Date(board.day*DAY).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'})
  const el = selector=>root.querySelector(selector)
  const bind = (node,event,fn)=>node.addEventListener(event,fn,{signal})
  const button = el('.arc-play')
  const scoreboard = el('.arc-track')
  const counts = el('.arc-status')
  let state = {score:0,timed:initialTimed,phase:'ready',outcomes:[]}
  let timer, started, hint = false
  let call = board.calls[0]

  el('.arc-stage').innerHTML = `<div class="arc-snap">
    <div class="arc-setup"></div>
    <div class="arc-snap-scores" aria-live="polite">
      <span class="arc-home">Home <b data-sn-home></b></span>
      <span class="arc-clock"></span>
      <span class="arc-away">Away <b data-sn-away></b></span>
    </div>
    <div class="arc-meter" aria-hidden="true"><i></i></div>
    <div class="arc-cross">
      <div class="arc-origin" aria-hidden="true">×</div>
      <div class="arc-cols">Home across →</div>
      <div class="arc-rows">Away down</div>
      <div class="arc-grid" aria-hidden="true"></div>
    </div>
    <div class="arc-choices" role="group" aria-label="Choose the square">
      ${letters.map((l,i)=>`<button class="arc-choice" type="button" data-choice="${i}">${l}</button>`).join('')}
    </div>
  </div>`
  el('.arc-controls').innerHTML = `<div class="arc-formats" role="group" aria-label="Game speed">
    <button type="button" data-speed="learn">Practice</button>
    <button type="button" data-speed="daily">Timed · 12s</button>
  </div><button type="button" class="arc-hint-btn">Show the path</button>`
  const grid = el('.arc-grid'), clock = el('.arc-clock')
  const meter = el('.arc-meter i'), help = el('.arc-hint-btn'), formats = el('.arc-formats')
  const choices = [...root.querySelectorAll('.arc-choice')]
  const compact = window.matchMedia('(max-width:880px)')
  const setup = el('.arc-setup'), controls = el('.arc-controls')
  const stage = el('.arc-snap'), sideHint = el('.arc-hint')
  const upper = document.createElement('p')
  upper.className = 'arc-lesson'
  const feedback = document.createElement('div')
  feedback.className = 'arc-feedback'
  stage.append(feedback)
  function dock() {
    if(compact.matches) {
      if(state.phase==='ready') setup.append(upper,formats,button)
      else feedback.append(upper,formats,button)
      feedback.append(help)
    } else {
      upper.remove()
      controls.append(formats,help)
      sideHint.before(button)
    }
  }
  bind(compact,'change',dock)
  const homeScore = el('[data-sn-home]'), awayScore = el('[data-sn-away]')
  el('.arc-match').classList.add('arc-snap-match')
  el('.arc-hint').textContent='Use the last digit of each score. Follow Home across the top and Away down the left. Tap A–D or press the matching key. Each correct call earns 10 points.'
  const say = (headline,copy)=>{
    const h = document.createElement('h3'), p = document.createElement('p')
    h.textContent = headline
    p.textContent = copy
    counts.replaceChildren(h,p)
  }
  function updateGrid() {
    const live = state.phase==='live', ready = state.phase==='ready', solved = !live && !ready
    const trace = hint || solved
    const col = call.index%10, row = Math.floor(call.index/10)
    const mark = x=>trace && x ? ' arc-trace' : ''
    const cells = ['<span class="arc-corner">#</span>']
    board.homeDigits.forEach((d,i)=>cells.push(`<b class="arc-axis${mark(i===col)}">${d}</b>`))
    board.awayDigits.forEach((d,i)=>{
      cells.push(`<b class="arc-axis${mark(i===row)}">${d}</b>`)
      for(let j=0;j<10;j++){
        const pos = i*10+j, letter = call.options.indexOf(pos)
        let cls = 'arc-square'+mark(i===row || j===col)
        if(letter!==-1) cls += ' arc-option'
        if(trace && pos===call.index) cls += ' arc-correct'
        if(solved && !state.success && letter===state.choice) cls += ' arc-wrong'
        cells.push(`<span class="${cls}" data-letter="${letter}">${letters[letter] || ''}</span>`)
      }
    })
    grid.innerHTML = cells.join('')
    choices.forEach((key,i)=>{
      const pos = call.options[i], h = board.homeDigits[pos%10], a = board.awayDigits[Math.floor(pos/10)]
      key.setAttribute('aria-label',`${letters[i]} • Home ${h}, away ${a}`)
      key.setAttribute('aria-disabled',String(!live))
      key.classList.toggle('arc-correct',trace && i===call.correct)
      key.classList.toggle('arc-wrong',solved && !state.success && i===state.choice)
      key.textContent = letters[i]+(trace && i===call.correct ? ' ✓' : solved && i===state.choice ? ' ×' : '')
    })
    homeScore.textContent = ready ? '—' : call.home
    awayScore.textContent = ready ? '—' : call.away
    dock()
    el('.arc-choices').hidden = !live
    upper.hidden = live
    formats.hidden = !ready && state.phase!=='done'
    help.hidden = !live || state.timed || hint
    button.hidden = live
    el('[data-step]').textContent=`Call ${Math.min(10,state.outcomes.length + (live || ready ? 1 : 0))} of 10`
    el('[data-score]').textContent=state.score
    scoreboard.innerHTML = `<strong>${date} UTC</strong>
      <span>${state.timed ? 'Timed' : 'Practice'}</span>
      <div class="arc-dots" aria-hidden="true">${digits.map(i=>`<i class="${i<state.outcomes.length ? state.outcomes[i] ? 'arc-good' : 'arc-miss' : i===state.outcomes.length ? 'arc-now' : ''}"></i>`).join('')}</div>`
  }
  function prep(timed) {
    state = {score:0,timed,phase:'ready',outcomes:[]}
    hint = false
    call = board.calls[0]
    updateGrid()
    for(const mode of formats.querySelectorAll('button')) {
      mode.setAttribute('aria-pressed',String((mode.dataset.speed==='daily')===timed))
    }
    meter.style.width = '100%'
    clock.textContent = timed ? '12s' : 'Learn'
    upper.textContent = timed ? 'Ten calls • 12 seconds per score. Only timed rounds record a best.'
      : 'Match the last digits of Home and Away. Choose the letter where they meet.'
    button.textContent = timed ? 'Start timed round' : 'Start practice'
    say(timed ? 'Beat the clock' : 'Find the square',timed
      ? 'Ten calls. Twelve seconds each. The clock stops between calls. Finish to record your best.'
      : 'Learn today’s grid without a timer. Ask for a hint on any call. Only timed rounds count toward your best.')
  }
  function resolve(choice) {
    if (signal.aborted || state.phase!=='live') return
    const next = readSnap(state,call,choice,performance.now()-started)
    if (next===state) return
    clearTimeout(timer)
    state = next
    updateGrid()
    const stamp = state.late ? 'Time’s up' : state.success ? '+10 points' : 'Missed it'
    clock.textContent = state.success ? '+10' : state.late ? 'Time' : 'Miss'
    meter.style.width = '100%'
    const spot = `Home ${call.home%10} meets Away ${call.away%10} at ${letters[call.correct]} (square ${call.index+1}).`
    upper.textContent = stamp + ' • ' + spot
    if(state.phase==='done'){
      say(`${state.score}/100 · ${state.timed ? 'Full time' : 'Practice'}`,`${stamp}. ${spot} ${state.timed ? 'Challenge a friend to beat your score on today’s grid.' : 'Try the timed round when you’re ready.'}`)
      button.textContent='Play again'
      if(state.timed) finish(state.score)
    } else {
      say(stamp,spot)
      button.textContent='Next call'
    }
    if(root.contains(document.activeElement)) button.focus({preventScroll:true})
    if(compact.matches && !document.querySelector('dialog[open]') && button.getBoundingClientRect().bottom>window.innerHeight-76)
      feedback.scrollIntoView({block:'center',behavior:'instant'})
  }
  function tick() {
    if(signal.aborted || !state.timed || state.phase!=='live') return
    const left = Math.max(0,SNAP_MS-(performance.now()-started))
    if (!left) {resolve(null);return}
    clock.textContent=Math.ceil(left/1000)+'s'
    meter.style.width=(left/SNAP_MS*100)+'%'
    timer=setTimeout(tick,Math.min(100,Math.ceil(left)))
  }
  function start() {
    if(state.phase==='live') return
    if(state.phase==='done') prep(state.timed)
    call = board.calls[state.outcomes.length]
    state = {...state,phase:'live',choice:null}
    hint = false
    updateGrid()
    say('Make the call',`Home ${call.home}, away ${call.away}. Which letter marks the winning square?`)
    clock.textContent = state.timed ? '12s' : 'Learn'
    choices[0].focus({preventScroll:true})
    const panel = el('.arc-snap')
    const box = panel.getBoundingClientRect()
    if (box.top<64 || box.bottom>window.innerHeight-76) panel.scrollIntoView({block:'center',behavior:'instant'})
    started = performance.now()
    tick()
  }
  bind(button,'click',start)
  bind(help,'click',()=>{
    if(state.phase!=='live' || state.timed) return
    hint = true
    updateGrid()
    say('Trace the gold lines',`Start in the column marked ${call.home%10}. Follow it down to row ${call.away%10}. Tap ${letters[call.correct]} where they cross.`)
    choices[call.correct].focus({preventScroll:true})
  })
  for(const mode of formats.querySelectorAll('button')) {
    bind(mode,'click',()=>{
      if(state.phase==='ready' || state.phase==='done') prep(mode.dataset.speed==='daily')
    })
  }
  choices.forEach((key,i)=>bind(key,'click',()=>resolve(i)))
  bind(grid,'click',event=>{
    const slot = event.target.closest('[data-letter]')
    if(slot) resolve(Number(slot.dataset.letter))
  })
  bind(document,'keydown',event=>{
    if(state.phase!=='live' || event.metaKey || event.ctrlKey || event.altKey || event.repeat || event.defaultPrevented) return
    if(!root.contains(event.target) && event.target!==document.body) return
    const key = event.key.toUpperCase()
    const index = /^[1-4]$/.test(key) ? Number(key)-1 : letters.indexOf(key)
    if(index>=0) {event.preventDefault();resolve(index)}
  })
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
  prep(initialTimed)
}
