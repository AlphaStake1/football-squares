import { playSnap } from './arcade-snap.mjs'

// The game physics use yards and degrees.
const rounds = [
  { yards: 25, wind: 0 }, { yards: 32, wind: 5 }, { yards: 39, wind: -8 },
  { yards: 47, wind: 11 }, { yards: 54, wind: -14 }
]

export function flight({ yards, wind }, angle, power) {
  const target = 28 + yards
  const drift = wind * yards * 0.009 * (1 + (target - power) / 130)
  const aim = Math.tan(angle * Math.PI / 180) * yards
  const offset = aim + drift
  const height = 8 + (power - target) * 0.41
  const points = height < 10 / 3 || Math.abs(offset) > 37 / 12 ? 0
    : 3 + Number(Math.abs(offset) < 1) + Number(Math.abs(target - power) <= 3)
  const status = height < 10 / 3 ? 'Too short' : offset < -37 / 12 ? 'Wide left'
    : offset > 37 / 12 ? 'Wide right' : points === 5 ? 'Perfect kick' : 'It’s good'
  return { aim, offset, height, target, points, status }
}

export function readRoute(state, key) {
  const { route, index, lives, score } = state
  if (state.done || !Number.isInteger(key) || key < 0 || key > 3) return state
  if (key !== route[index]) {
    return { ...state, lives: lives - 1, done: lives === 1, index: 0, phase: 'miss' }
  }
  if (index + 1 < route.length) return { ...state, index: index + 1 }
  return { ...state, phase: 'match', done: route.length === 7, index: 0, score: score + route.length }
}

const directions = ['Left', 'Up', 'Down', 'Right']
const icons = {
  kick: '<path d="M4 3v10h16V3M12 13v8M8 21h8"/>',
  snap: '<path d="M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM9 3v18m6-18v18M3 9h18M3 15h18"/>',
  rush: '<circle cx="5" cy="17" r="3"/><path d="M8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h11m-3-3 3 3-3 3"/>',
  retry: '<path d="M3 12a9 9 0 1 1 2 6M3 5v7h7"/>',
  dir: '<path d="M4 12h16M13 5l7 7-7 7"/>'
}
function icon(name, rotation = 0) {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" aria-hidden="true"><g transform="rotate(${rotation} 12 12)">${icons[name]}</g></svg>`
}

// One painted sunset stadium per kick. The foreground ball and aim path move.
function stadium(canvas, yards) {
  const g = canvas.getContext('2d')
  const gradient = (from, to, a, b) => {
    const grad = g.createLinearGradient(0, from, 0, to)
    grad.addColorStop(0, a)
    grad.addColorStop(1, b)
    return grad
  }
  function box(x, y, w, h, color) {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  function poly(points, color) {
    g.fillStyle = color
    g.beginPath()
    points.forEach(([x,y]) => g.lineTo(x,y))
    g.closePath()
    g.fill()
  }
  let seed = 12345
  function random() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  box(0, 0, 880, 200, gradient(0,160,'#332958','#dd7760'))
  for (let i=0;i<150;i++) box(random()*880, random()*95, 1.5, 1.5, '#fff8da83')
  const sun = g.createRadialGradient(602,85,8,602,85,147)
  sun.addColorStop(0,'#fff1bd')
  sun.addColorStop(.3,'#ffba6e92')
  sun.addColorStop(1,'#ffba6e00')
  box(450,0,350,200,sun)
  g.beginPath()
  g.arc(602,85,35,0,Math.PI*2)
  g.fillStyle='#ffe5a9'
  g.fill()
  for(let i=0;i<10;i++) box(80+random()*660,15+random()*70,20+random()*88,1+random()*2,'#ffc59442')
  for (let x=0; x<880;) {
    const w = 8 + random()*30
    const y = 70 + random()*60
    box(x,y,w,120,'#2a2547')
    for (let j=0;j<8;j++) box(x+random()*w,y+random()*40,2,2,'#ffdea49c')
    x += w
  }
  for (const x of [133,747]) {
    box(x-5,58,10,110,'#2d2a4a')
    box(x-54,29,108,35,'#202442')
    const bloom = g.createRadialGradient(x,46,10,x,46,135)
    bloom.addColorStop(0,'#fff7d7ae')
    bloom.addColorStop(1,'#ffd49500')
    box(x-135,-90,270,270,bloom)
    g.shadowColor = '#ffeec8'
    g.shadowBlur = 15
    for(let i=0;i<10;i++) for(let j=0;j<3;j++) box(x-49+i*10,33+j*10,8,7,'#fff')
    g.shadowBlur = 0
    poly([[x-51,60],[x+51,60],[x+290,320],[x-144,320]],'#fff4d91c')
  }
  for(let x=0;x<880;x++) {
    const y = 137 - 78*Math.pow((x-440)/440,2)
    box(x,y,1,180,'#23223f')
    for (let i=0;i<32;i++) {
      const dot = ['#eab892','#db7664','#635aa9','#faf0d9','#d6e9f6','#947cad'][Math.floor(random()*6)]
      box(x,y+5+random()*(230-y),2,2,dot+'a0')
    }
    box(x,y,1,3,'#ffe8ab')
    box(x, y/2+113,1,13,'#393560')
    box(x, y/2+120,1,2,'#ffab64')
  }
  box(0,230,880,19,'#282445')
  box(0,248,880,272,gradient(248,520,'#417c80','#1c4c5e'))
  box(0,250,880,18,'#5144a0')
  g.fillStyle='#fffdf7'
  g.font='900 14px sans-serif'
  g.textAlign='center'
  for(const x of [150,730]) g.fillText('F O O T B A L L    S Q U A R E S',x,264)
  let last = 268
  for(let y=0;y<=yards+8;y++) {
    const depth = 1/(1-y/(yards*1.42))
    const row = 268+72*(depth-1)
    if(y%5===0) {
      if(y%10===0) box(0,last,880,row-last,'#d6e9f616')
      box(0,row,880,1.5*depth,'#f8efcdbe')
      last = row
      if(y) for(const side of [-1,1]) {
        const x=440+side*177*depth
        g.font='bold '+11*depth+'px sans-serif'
        g.fillStyle='#fffdf7b0'
        g.fillText(String(y>50?100-y:y),x,row-3)
      }
    }
    for(const side of [-1,1]) box(440+side*52*depth,row,8*depth*side,depth,'#fffdf7d9')
  }
  for(let i=0;i<4200;i++) box(random()*880,268+random()*252,random()*3,1,'#d6e9f612')
  const yellow='#ffca61'
  g.shadowColor='#001634'
  g.shadowBlur=6
  box(436,205,8,63,yellow)
  box(432,237,16,31,'#12375c')
  box(381.5,80,6,130,yellow)
  box(492.5,80,6,130,yellow)
  box(382,205,116,6,yellow)
  g.shadowBlur=0
  box(382,80,2,126,'#fff1a1')
  box(493,80,2,126,'#fff1a1')
  box(382,205,116,2,'#fff1a1')
}

function football(g,x,y,size,spin) {
  g.save()
  g.translate(x,y)
  g.scale(size,size)
  g.rotate(spin)
  const leather=g.createLinearGradient(-26,0,26,0)
  leather.addColorStop(0,'#592422')
  leather.addColorStop(0.34,'#d58447')
  leather.addColorStop(0.83,'#842e20')
  leather.addColorStop(1,'#411e21')
  g.fillStyle=leather
  g.beginPath()
  g.moveTo(0,-43)
  g.bezierCurveTo(33,-27,33,27,0,43)
  g.bezierCurveTo(-33,27,-33,-27,0,-43)
  g.fill()
  g.strokeStyle='#24181a'
  g.lineWidth=2
  g.stroke()
  g.clip()
  g.fillStyle='#fff5da'
  g.fillRect(-26,-29,52,5)
  g.fillRect(-26,24,52,5)
  g.fillRect(-3,-18,3,36)
  for(let y=-15;y<=15;y+=5) g.fillRect(-8,y,13,2)
  g.restore()
}

function drawKick(canvas, field, result, t = null) {
  const g=canvas.getContext('2d')
  g.drawImage(field,0,0)
  const airborne=t!==null
  const progress=t??0
  const x=440+18*(result.aim*progress+(result.offset-result.aim)*progress**2)
  const landing=Math.max(82,Math.min(357,268-18*result.height))
  const y=448+(landing-448)*progress-405*progress*(1-progress)
  g.fillStyle='#001f25a0'
  g.beginPath()
  g.ellipse(x,488-progress*220,48-progress*39,9-progress*7,0,0,Math.PI*2)
  g.fill()
  if(!airborne) {
    const end=440+result.aim*18
    g.strokeStyle='#fff4e0'
    g.lineWidth=3
    g.setLineDash([8,10])
    g.beginPath()
    g.moveTo(440,425)
    g.lineTo(end,155)
    g.stroke()
    g.setLineDash([])
    g.beginPath()
    g.arc(end,155,12,0,Math.PI*2)
    g.stroke()
    g.fillStyle='#fff4e0'
    g.fillRect(end-3,152,6,6)
  }
  football(g,x,y,1-progress*0.77,progress*Math.PI*5)
}

export function mountArcade(root, { onResult = () => {}, best = {} } = {}) {
  const records = { ...best }
  let current = 'kick'
  let alive = true
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const session = new AbortController()
  let round, timer, frame
  const el = selector => root.querySelector(selector)
  const bind = (element, event, fn) => element.addEventListener(event,fn,{signal:round.signal})
  function stop() {
    round?.abort()
    clearTimeout(timer)
    cancelAnimationFrame(frame)
  }
  const games = {
    kick:['Field goal','Special teams'],
    rush:['Route rush','Playbook'],
    snap:['Score Snap','Daily board'],
  }
  function card(id) {
    const [title,category] = games[id]
    return `<div class="arc-shell arc-game-${id}">
      <div class="arc-head">
        <div><small>Solo practice</small><h1>Arcade</h1></div>
        <div class="arc-tabs" role="group" aria-label="Select game">
          ${Object.keys(games).map(key=>`<button type="button" data-arc="${key}" aria-pressed="${key===id}">${icon(key)} ${games[key][0]}</button>`).join('')}
        </div>
      </div>
      <div class="arc-board">
        <section class="arc-match">
          <div class="arc-top"><div><small>${category}</small><h2>${title}</h2></div>
            <div class="arc-tally"><small>Score</small><b data-score>0</b></div>
            <div class="arc-tally"><small>Best</small><b data-best>${Number(records[id])||0}</b></div>
          </div>
          <div class="arc-stage"></div>
          <div class="arc-track"></div>
        </section>
        <section class="arc-side">
          <div class="arc-row"><small data-step></small><button type="button" class="arc-reset" data-arc="${id}">${icon('retry')} Restart</button></div>
          <div class="arc-status" role="status" aria-live="polite" aria-atomic="true"></div>
          <div class="arc-controls"></div>
          <button class="arc-play" type="button"></button>
          <p class="arc-hint"></p>
        </section>
      </div>
    </div>`
  }
  function mount(id, focus = false) {
    stop()
    round = new AbortController()
    current = id
    root.innerHTML = card(current)
    if (id==='kick') playKick()
    else if(id==='rush') playRush()
    else playSnap(root,{signal:round.signal,finish})
    if(focus) el('.arc-tabs [aria-pressed=true]').focus({preventScroll:true})
  }
  function message(title,text) {
    el('.arc-status').innerHTML = `<h3>${title}</h3><p>${text}</p>`
  }
  function finish(score) {
    records[current] = Math.max(records[current]||0,score)
    el('[data-best]').textContent=records[current]
    el('.arc-play').textContent='Play again'
    onResult(current, score)
  }
  function playKick() {
    let step=0, score=0, result, state='aim'
    const outcomes=[]
    const stage=el('.arc-stage')
    stage.innerHTML='<canvas width="880" height="520" aria-label="Stadium with a yellow goal and adjustable aim. Use the sliders to line up a kick."></canvas>'
    const canvas=el('canvas')
    const field=document.createElement('canvas')
    field.width=880
    field.height=520
    const button=el('.arc-play')
    el('.arc-controls').innerHTML=`
      <label class="arc-slide"><span>Aim <output data-aim></output></span>
        <input aria-label="Aim in degrees" type="range" min="-15" max="15" value="0" step="1"></label>
      <label class="arc-slide"><span>Power <output data-power></output></span>
        <input aria-label="Kick power" type="range" min="20" max="100" value="50" step="1"></label>`
    const [aim,power]=root.querySelectorAll('.arc-slide input')
    el('.arc-hint').textContent='Use the sliders or tap the field to aim. Each goal earns 3 points. Add 1 for a centered kick and 1 for power within three percentage points of the target.'
    function update() {
      const angle=Number(aim.value)
      result=flight(rounds[step],angle,Number(power.value))
      el('[data-aim]').textContent=angle===0?'Center':Math.abs(angle)+'° '+(angle<0?'left':'right')
      el('[data-power]').textContent=power.value+'% / '+result.target+'%'
      if(state==='aim') drawKick(canvas,field,result)
    }
    function track() {
      const {yards,wind}=rounds[step]
      el('.arc-track').innerHTML=`<strong>${yards} yd</strong><span>Wind ${wind?(wind<0?'← ':'→ ')+Math.abs(wind)+' mph':'calm'}</span>
        <div class="arc-dots" aria-hidden="true">${rounds.map((_,i)=>`<i class="${i<outcomes.length?(outcomes[i]?'arc-good':'arc-miss'):step===i?'arc-now':''}"></i>`).join('')}</div>`
    }
    function ready() {
      const {wind,yards}=rounds[step]
      state='aim'
      el('[data-step]').textContent='Kick '+(step+1)+' of 5'
      message(wind?'Read the wind':'Split the posts',wind?'Aim '+(wind<0?'right':'left')+' against the wind. Match the power target for a clean strike.':'Line up between the uprights. Match the power target, then kick.')
      aim.disabled=power.disabled=false
      aim.value=0
      power.value=50
      button.textContent='Kick ball'
      stadium(field,yards)
      update()
      track()
    }
    function settle() {
      if (!alive || state!=='flight') return
      state=step===rounds.length-1?'done':'next'
      button.removeAttribute('aria-disabled')
      const { points,status }=result
      score+=points
      outcomes.push(points)
      track()
      el('[data-score]').textContent=score
      const text=points?'+ '+points+' points':'0 points'
      const detail=points?'Keep it up.':status==='Too short'?'Increase your power.':'Adjust for the crosswind.'
      message(status+' · '+text,state==='done'?'Final score '+score+' of 25. You made '+outcomes.filter(Boolean).length+' of 5 kicks.':detail)
      if(state==='done') finish(score)
      else button.textContent='Next kick'
    }
    function action() {
      if(state==='done') { mount('kick'); el('.arc-play').focus({preventScroll:true}); return }
      if(state==='next') { step++; ready(); return }
      if(state!=='aim') return
      state='flight'
      aim.disabled=power.disabled=true
      button.setAttribute('aria-disabled','true')
      button.textContent='In flight…'
      const start=performance.now()
      function tick(now) {
        const t=reduced.matches?1:Math.min(1,Math.max(0,(now-start)/950))
        drawKick(canvas,field,result,t)
        if(t<1) frame=requestAnimationFrame(tick)
        else settle()
      }
      tick(start)
    }
    bind(canvas,'click',event=>{
      if(state!=='aim') return
      const pos=(event.clientX-canvas.getBoundingClientRect().left)/canvas.getBoundingClientRect().width
      aim.value=Math.round(Math.atan((pos-.5)*880/(18*rounds[step].yards))*180/Math.PI)
      update()
    })
    bind(aim,'input',update)
    bind(power,'input',update)
    bind(button,'click',action)
    ready()
  }
  function playRush() {
    let state={route:[0,0],score:0,index:0,lives:2,phase:'ready',done:false}
    const button=el('.arc-play')
    el('.arc-stage').innerHTML=`<div class="arc-route">
      <svg class="arc-playchart" viewBox="0 0 500 260" preserveAspectRatio="none" aria-hidden="true">
        <path d="M70 210L75 57L170 18M158 10L170 18L170 31M112 210Q154 110 165 109T230 18M216 27L230 18L231 36M410 200L420 70L350 20M351 38L350 20L366 19" />
        <path d="M44 222L60 238M60 222L44 238M235 30L251 46M251 30L235 46M454 38L472 56M472 38L454 56M343 225L361 243M361 225L343 243"/>
        <circle cx="75" cy="226" r="11"/><circle cx="105" cy="225" r="11"/><circle cx="405" cy="217" r="11"/>
      </svg>
      <div class="arc-route-label" aria-live="polite" aria-atomic="true"></div>
      <div class="arc-pad">${directions.map((name,i)=>`<button type="button" class="arc-key arc-key${i}" aria-label="${name}" aria-disabled="true">${icon('dir',[180,270,90,0][i])}<span>${name}</span></button>`).join('')}</div>
      <div class="arc-slots"></div>
    </div>`
    const keys=[...root.querySelectorAll('.arc-key')]
    const label=el('.arc-route-label')
    el('.arc-hint').textContent='Use arrow keys or tap each direction in order. Complete a route to earn one point per step. You have two lives.'
    function hud() {
      el('[data-step]').textContent='Round '+(state.route.length-1)+' of 6'
      el('.arc-track').innerHTML=`<strong>${state.route.length} steps</strong><span>${state.lives} ${state.lives===1?'life':'lives'} left</span>
        <div class="arc-dots" aria-hidden="true">${Array.from({length:6},(_,i)=>`<i class="${i<state.route.length-2||i===state.route.length-2&&state.phase==='match'?'arc-good':i===state.route.length-2?'arc-now':''}"></i>`).join('')}</div>`
      el('[data-score]').textContent=state.score
      el('.arc-slots').innerHTML=state.route.map((_,i)=>`<i class="${i<state.index||state.phase==='match'?'arc-lit':''}"></i>`).join('')
    }
    function setMode(input) {
      keys.forEach(k=>k.setAttribute('aria-disabled',String(!input)))
    }
    function highlight(i) {
      keys.forEach((key,j)=>key.classList.toggle('arc-lit',i===j))
    }
    function start() {
      if(state.done) {mount('rush');el('.arc-play').focus({preventScroll:true});return}
      if(state.phase==='watch'||state.phase==='input') return
      if(state.phase!=='miss') {
        const count=state.route.length+(state.phase==='match'?1:0)
        state.route=Array.from({length:count},()=>Math.floor(Math.random()*4))
      }
      state.phase='watch'
      button.setAttribute('aria-disabled','true')
      button.textContent='Watch the route'
      hud()
      highlight(-1)
      message('Watch closely','Memorize the order of the highlighted directions.')
      let cursor=0
      function flash() {
        if(cursor===state.route.length) {
          state.phase='input'
          label.textContent='Your turn'
          setMode(true)
          message('Run the route','Repeat the '+state.route.length+' directions in order.')
          button.textContent='Your turn'
          return
        }
        const i=state.route[cursor++]
        highlight(i)
        label.textContent=cursor+' / '+state.route.length+' · '+directions[i]
        timer=setTimeout(()=>{
          highlight(-1)
          label.textContent='Watch'
          timer=setTimeout(flash,230)
        },reduced.matches?1000:710)
      }
      flash()
    }
    function input(key) {
      if(state.phase!=='input') return
      clearTimeout(timer)
      highlight(key)
      state=readRoute(state,key)
      hud()
      if(state.phase==='input') {
        label.textContent='Correct · '+state.index+' / '+state.route.length
        timer=setTimeout(()=>highlight(-1),190)
        return
      }
      setMode(false)
      button.removeAttribute('aria-disabled')
      const match=state.phase==='match'
      label.textContent=match?'Touchdown!':'Incomplete'
      if(state.done) {
        message(match?'Perfect run!':'End of drive','You scored '+state.score+' of 27 points.')
        finish(state.score)
        return
      }
      message(match?'Route complete':'Try once more',match?'You earned '+state.route.length+' points. The next route adds one step.':'One life left. Watch the same route again.')
      button.textContent=match?'Next route':'Replay route'
    }
    label.textContent='Ready to play'
    message('Remember the route','Watch the directions light up. When it’s your turn, repeat them in the same order.')
    button.textContent='Start route'
    hud()
    keys.forEach((key,i)=>bind(key,'click',()=>input(i)))
    bind(button,'click',start)
    bind(document,'keydown',event=>{
      if(event.metaKey||event.ctrlKey||event.altKey||state.phase!=='input') return
      const i=directions.findIndex(name=>event.key==='Arrow'+name)
      if(i>=0 && !event.defaultPrevented && (root.contains(event.target)||event.target===document.body)) {
        event.preventDefault()
        if(!event.repeat) input(i)
      }
    })
  }
  root.addEventListener('click',event=>{
    const tab=event.target.closest('[data-arc]')
    if(tab && Object.hasOwn(games,tab.dataset.arc) && (tab.classList.contains('arc-reset')||tab.dataset.arc!==current)) mount(tab.dataset.arc,true)
  },{signal:session.signal})
  mount('kick')
  return () => {
    alive=false
    stop()
    session.abort()
  }
}
