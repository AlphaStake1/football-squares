import {createParty,restoreParty,partyToggle,partyNext,partyClear,partyQuick,standings} from './party.mjs'
let party=null, calls=[]
import { createGame, toggle, quickPick, lock, advance, restoreGame } from './engine.mjs'
import { icon, crest } from './art.mjs'
import { correctCalls, loadClub, recordGame, recordArcade, mountClub, shareGame, readChallenge } from './club.mjs'
import { mountArcade } from './arcade.mjs'

const teams = [
  ['Seattle','Surge','SEA','#62d7ff','Phoenix','Firebirds','PHX','#ff8962'],
  ['Charlotte','Royals','CLT','#c49aff','Austin','Stampede','AUS','#fcbd58'],
  ['Dallas','Stars','DAL','#83b6ff','Denver','Summit','DEN','#ff8859'],
  ['Miami','Tide','MIA','#43e8c8','Chicago','Hawks','CHI','#ff7890']
].map(([city,name,abbr,color,c,n,a,h], i) => ({
  home:{city,name,abbr,color,id:i*2}, away:{city:c,name:n,abbr:a,color:h,id:i*2+1}
}))
const $ = sel => document.querySelector(sel)
const main = $('#main'), modal = $('#modal'), storageKey='football-squares.board.v1'
const club = loadClub()
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0]
const label = i => String(i+1).padStart(2,'0')
const hits = picks => game.quarters.filter(q=>picks.includes(q.index)).length
let game = createGame(seed()), rival=null, view='board', sound=false, award=0
let audio, cleanup, toastTimer, autoTimer, activeQuarter=-1, cursor=0, invite=null
function readRival(r) {
  if (!r || r.seed!==game.seed || r.match!==game.match || typeof r.name!=='string' ||
      !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]{0,17}$/u.test(r.name) ||
      !Array.isArray(r.picks) || !r.picks.length || r.picks.length>3 ||
      !r.picks.every(p=>Number.isInteger(p)&&p>=0&&p<=99)) return null
  return {name:r.name,picks:r.picks,seed:r.seed,match:r.match}
}
try {
  const saved=JSON.parse(localStorage.getItem(storageKey))
  game=restoreGame(saved?.game) || game
  party=restoreParty(saved?.party)
  if(party && (game.phase==='picking' ? (party.turn>=party.players.length || game.picks.length) :
    (party.turn!==party.players.length || String(party.players[0].picks)!==String(game.picks)))) party=null
  if (Array.isArray(saved?.calls) && !party) {
    calls=saved.calls.slice(0,Math.min(4,game.quarters.length+1)).map(c=>['home','away','tie'].includes(c)?c:null)
  }
  sound=saved?.sound===true
  rival=readRival(saved?.rival)
  award=Number.isInteger(saved?.award)&&saved.award>=0&&saved.award<300?saved.award:0
} catch { /* Invalid or disabled storage starts a fresh board. */ }
function persist(){
  try { localStorage.setItem(storageKey,JSON.stringify({game,sound,rival,award,party,calls})) }
  catch { $('#storage').textContent='Session only · Storage unavailable' }
}
function toast(text) {
  clearTimeout(toastTimer)
  $('#notice').textContent=text
  toastTimer=setTimeout(()=>$('#notice').textContent='',3000)
}
function playTone(freq=460,win=false) {
  if (!sound || !window.AudioContext) return
  try {
    audio ||= new AudioContext()
    if (audio.state==='suspended') audio.resume().catch(()=>{})
    for (const [i,m] of (win?[1,1.25,1.5,2]:[1]).entries()){
      const t=audio.currentTime+i*.09, tone=audio.createOscillator(), gain=audio.createGain()
      tone.frequency.value=freq*m
      gain.gain.setValueAtTime(.055,t)
      gain.gain.exponentialRampToValueAtTime(.0001,t+.21)
      tone.connect(gain).connect(audio.destination)
      tone.start(t);tone.stop(t+.23)
    }
  } catch { sound=false }
}
function header(){
  $('nav').innerHTML=['board','lounge','arcade'].map((v,i)=>`<button data-action="${v}" aria-current="${view===v?'page':'false'}">${icon(v)}${['Game board','Lounge','Arcade'][i]}</button>`).join('')
  $('#player').innerHTML=`<span class="avatar">${icon('user',21)}</span><span class="identity"><strong>${club.name}</strong><span class="meter"><i style="width:${club.xp%100}%"></i></span></span><b>LV ${club.level}</b>`
  $('#player').setAttribute('aria-label',`Player profile, ${club.name}, level ${club.level}, ${club.xp} XP`)
  $('.sound').innerHTML=icon(sound?'sound':'mute',20)
  $('.sound').setAttribute('aria-label',sound?'Mute sound':'Enable sound')
  $('.sound').setAttribute('aria-pressed',String(sound))
}
function show(title,body){
  modal.innerHTML=`<div class="row"><h2 id="modalTitle">${title}</h2><button class="icon" aria-label="Close" data-action="close">${icon('close',22)}</button></div>${body}`
  if(!modal.open)modal.showModal()
}
function help(){
  show('How to play',`<ol class="guide">
  <li><strong>Choose up to three squares</strong>Tap a square again to remove it. Quick pick fills any open slots. Hover over a square to see its number, or check the picks panel after selecting it.</li>
  <li><strong>Lock in to reveal the digits</strong>The home team runs across the top. The away team runs down the left. Each axis gets a shuffled set of digits from 0 to 9.</li>
  <li><strong>Follow four simulated quarters</strong>Use the last digit of each team's total. A 17–13 score means home column 7 and away row 3. Their intersection wins that quarter. Ties at full time include overtime.</li>
  <li><strong>Call a quarter</strong>In solo play, predict which side will score more points in the next quarter alone. Earn an extra 10 XP for each correct call at full time.</li>
  <li><strong>Build your record</strong>Earn 25 XP per fresh board and 40 XP per quarter hit. Replay a challenge for fun. Repeats don't earn board XP.</li></ol>
  <button class="primary" data-action="close">Got it ${icon('check')}</button>`)
}
const seats=['#c1fc55','#83d4ff','#ff9571','#d2adff']
const partyPicks=()=>party?.players[party.turn]?.picks || game.picks
const seatOf=i=>party?.players.findIndex(p=>p.picks.includes(i))??-1
const inProgress=()=> game.phase!=='final' && (game.picks.length>0||party?.players.some(p=>p.picks.length))
function partyMenu(){
  show('Game night',`<p>Two to four players take turns on this device. Each picks up to three unclaimed squares. The first seat earns profile XP.</p>
   <div class="names">${seats.map((color,i)=>`<label><b style="color:${color}">Seat ${i+1}</b><input maxlength="16" autocomplete="off" placeholder="${i<2?'Nickname':'Optional'}" value="${i===0?club.name.slice(0,16):i===1?'Guest':''}"></label>`).join('')}</div>
   <p id="partyNote" role="status">${inProgress()?'This replaces your current picks. ':''}The current matchup stays the same.</p>
   <button class="primary" data-action="host">Start group game ${icon('next')}</button>`)
}
function host(){
  const names=[...modal.querySelectorAll('input')].map(el=>el.value.trim())
  const next=names[0]&&names[1]&&createParty(names.filter(Boolean))
  if(!next){
    $('#partyNote').textContent='Enter different nicknames in seats 1 and 2. Use letters, numbers, spaces, hyphens or underscores.'
    return
  }
  modal.close()
  newBoard(seed(),game.match)
  party=next
  persist();render()
}
function scorecard(){
  if(!party)return ''
  return `<section class="surface panel group"><div class="row"><h2>${game.phase==='picking'?'Group picks':'Standings'}</h2><span class="eyebrow">${party.players.length} players</span></div>
  ${standings(party,game.quarters).map(p=>`<div class="seat" style="--seat:${seats[p.seat]}"><b>${p.name}</b><span>${p.picks.map(label).join(' · ')||'—'}</span><strong>${game.phase==='picking'?p.seat===party.turn?'Picking':p.seat<party.turn?'Ready':'Next':p.hits+' hit'+(p.hits===1?'':'s')}</strong></div>`).join('')}</section>`
}
function lockIn(){
  if(party){
    party=partyNext(party)
    if(party.turn<party.players.length){
      cursor=0;persist();render()
      show('Pass the device',`<p>${party.players[party.turn].name}, choose your squares. Other players’ picks are marked with their seat numbers.</p><button class="primary" data-action="ready">My turn ${icon('next')}</button>`)
      return
    }
    game={...game,picks:[...party.players[0].picks]}
  }
  game=lock(game);persist();render();playTone(320,true)
  if(innerWidth<=760)window.scrollTo(0,0)
  toast('Digits revealed · Your picks are locked')
}
function updateParty(next){
  party=next;persist();render()
}
function matchup(){
  show('Choose a matchup',`<p>${game.phase==='final'?'Play a new simulation.':'Starting a new matchup replaces your current board.'}</p><div class="matches">${teams.map(({home,away},i)=>`<button data-action="match" data-id="${i}">${crest(home)}<span>${home.city} ${home.name}<small>vs ${away.city} ${away.name}</small></span>${crest(away)}${icon('next')}</button>`).join('')}</div>`)
}
function newBoard(s,m,challenger){
  const start=()=>{
    party=null;calls=[];game=createGame(s,m);rival=readRival(challenger);cursor=0;activeQuarter=-1;award=0
    persist();navigate('board')
  }
  if(view!=='board' && game.seed===s && game.match===m && !challenger && !game.picks.length){navigate('board');return}
  if(view!=='board' && inProgress()){
    show('Switch boards?',`<p>Your unfinished board will be replaced.</p><button class="primary" data-action="accept">Switch boards</button>`)
    pending=start
  } else start()
}
let pending=null
function checkLink(){
  if(!location.hash.startsWith('#challenge=')) return
  invite=readChallenge()
  history.replaceState(null,'',location.pathname+location.search)
  if(!invite || !invite.picks.length){toast('This challenge link is incomplete.');return}
  stopAuto()
  const {home,away}=teams[invite.match]
  const incoming=invite
  show('Friend challenge',`<p><strong>${incoming.name}</strong> invited you to play ${home.city} vs ${away.city}. Choose your own squares to compare results on the same simulation.</p>
  ${inProgress()?'<p>This replaces your current picks.</p>':''}
  <button class="primary" data-action="accept">Accept challenge ${icon('next')}</button>`)
  pending=()=>{view='board';newBoard(incoming.seed,incoming.match,incoming)}
}
async function share(){
  if(!game.picks.length || game.phase==='picking')return
  stopAuto()
  const url=await shareGame(game,club)
  show('Challenge a friend',`<p>Send this link to play the same matchup and compare hits. It includes your nickname and picks. Each player keeps an independent local record.</p><input readonly id="link" aria-label="Challenge link"><button class="primary" data-action="copy">Copy link ${icon('share')}</button>`)
  $('#link').value=url
  $('#link').select()
}
function teamBlock(team,side){
  return `<div class="team ${side}">${crest(team)}<div><span>${team.city}</span><strong>${team.name}</strong></div></div>`
}
function scoreboard(){
  const {home,away}=teams[game.match], q=game.quarters[activeQuarter]||game.quarters.at(-1)
  return `<section class="scoreboard" aria-label="Matchup" style="--home:${home.color};--away:${away.color}">
  <button class="matchmenu" data-action="matches">${game.phase==='picking'?'Choose matchup':'New matchup'} ${icon('down',14)}</button>
  <div class="teams">${teamBlock(home,'home')}
    <div class="points" aria-live="polite"><span>${q?.home??0}</span><i>:</i><span>${q?.away??0}</span></div>
    ${teamBlock(away,'away')}
  </div>
  <div class="status"><i></i>${activeQuarter>=0?'Replay Q'+(activeQuarter+1):game.phase==='picking'?'Pre-game':game.phase==='final'?'Final':q?'End of Q'+game.quarters.length:'Kickoff'}<em></em>Simulation</div></section>`
}
function grid(){
  const {home,away}=teams[game.match]
  const focus=game.quarters[activeQuarter]||game.quarters.at(-1)
  const row=focus?Math.floor(focus.index/10):-1, col=focus?focus.index%10:-1
  const locked=game.phase!=='picking'
  let cells=`<span class="axis corner" aria-hidden="true">${icon(locked?'board':'lock',14)}</span>`
  for(let i=0;i<10;i++)cells+=`<span class="axis x ${col===i?'target':''}">${game.homeDigits[i]??'?'}</span>`
  for(let i=0;i<100;i++){
    const x=i%10,y=Math.floor(i/10),picked=partyPicks().includes(i),seat=seatOf(i),winner=focus?.index===i
    if(!x)cells+=`<span class="axis y ${row===y?'target':''}">${game.awayDigits[y]??'?'}</span>`
    const result=game.quarters.flatMap((q,n)=>q.index===i?['Q'+(n+1)]:[]).join(', ')
    const desc=locked?`, home ${game.homeDigits[x]}, away ${game.awayDigits[y]}`:''
    cells+=`<button class="tile${picked?' picked':''}${winner?' winner':''}${x===col||y===row?' line':''}${result?' past':''}"
      ${seat>=0?`style="--seat:${seats[seat]}" data-seat="${seat+1}"`:''}
      data-action="pick" data-id="${i}" aria-label="Square ${i+1}${seat>=0?', '+party.players[seat].name:''}${desc}${result?', won '+result:''}" aria-pressed="${picked}" tabindex="${cursor===i?0:-1}"><span class="tile-number" aria-hidden="true">${label(i)}</span></button>`
  }
  return `<section class="surface field" style="--home:${home.color};--away:${away.color}">
    <div class="row fieldhead"><h1>${locked?'Game board':'Pick your squares'}</h1><button class="textbutton" data-action="help">${icon('help',16)} How to play</button></div>
    <div class="fieldbody"><div class="homeaxis">${home.abbr} · Home</div>
    <div class="matrix"><div class="awayaxis">${away.abbr} · Away</div>
    <div class="tiles" role="group" aria-label="100 squares. Use arrow keys to move and Space to select.">${cells}</div></div></div>
    <div class="legend"><span><i></i>${locked?'Square':'Available'}</span><span><i></i>${party?'Player pick':'Your pick'}</span><span><i></i>Quarter winner</span></div>
    </section>`
}
function quarterCall(){
  if(party || game.phase==='picking')return ''
  const n=game.quarters.length
  const {home,away}=teams[game.match]
  const total=calls.slice(0,n).filter(Boolean).length
  const correct=correctCalls(game.quarters,calls)
  if(n===4)return total?`<span class="calls-result">Quarter calls · ${correct} / ${total} correct</span>`:''
  return `<div class="calls"><div class="row"><strong>Who scores more in Q${n+1}?</strong><span>+10 XP</span></div>
    <div class="options">${[home.abbr,'Tie',away.abbr].map((name,i)=>`<button data-action="predict" data-id="${i}" aria-pressed="${calls[n]===['home','tie','away'][i]}">${name}</button>`).join('')}</div>
    <small>${total?correct+' of '+total+' correct · ':''}Optional · This quarter only</small></div>`
}
function sidebar(){
  const picking=game.phase==='picking', final=game.phase==='final', n=partyPicks().length
  const {home,away}=teams[game.match]
  const slots=Array.from({length:3},(_,slot)=>{
    const i=partyPicks()[slot]
    if(i===undefined)return '<span class="slot empty">–</span>'
    return picking?`<button class="slot" aria-label="Remove square ${i+1}" data-action="pick" data-id="${i}">${label(i)}${icon('close',14)}</button>`:
      `<span class="slot ${hits([i])?'hit':''}">${label(i)}<small>${game.homeDigits[i%10]} · ${game.awayDigits[Math.floor(i/10)]}</small></span>`
  }).join('')
  const q=game.quarters[activeQuarter]||game.quarters.at(-1)
  const report=text=>text.replaceAll('Home',home.name).replaceAll('Away',away.name)
  const summary=final?`<div class="summary">${icon('cup',30)}<div><h2>${party?party.players[0].name+' · ':''}${hits(game.picks)} of 4 quarters won</h2>
  <span>${award?'+'+award+' XP earned':'Replay complete'}${rival?' · '+rival.name+' won '+hits(rival.picks):''}</span></div></div>`:''
  const controls=picking?`<div class="row"><button class="secondary" data-action="quick" ${n===3?'disabled':''}>${icon('shuffle')} Quick pick</button><button class="clear" data-action="clear" ${!n?'disabled':''}>Clear</button></div>
  <button class="primary" data-action="lock" ${!n?'disabled':''}>${icon('lock')} ${party&&party.turn+1<party.players.length?'Pass to next player':'Lock in '+(n===1?'pick':'picks')}</button>`:
  `<button class="primary" data-action="${final?'matches':'advance'}">${final?'Play again':'Play quarter '+(game.quarters.length+1)} ${icon('next')}</button>
   <div class="row"><button class="secondary" data-action="share">${icon('share',16)} Challenge</button>
   ${final?'<button class="secondary" data-action="lounge">Lounge</button>':`<button class="secondary" data-action="auto">${autoTimer?'Pause':'Auto play'}</button>`}</div>`
  const feed=`<section class="surface panel"><div class="row"><h2>Game log</h2><span class="eyebrow">${home.abbr} / ${away.abbr}</span></div>
   ${q?`<p class="call"><strong>${report(q.headline)}</strong> ${report(q.detail)}</p>`:'<p>Digits revealed. Play the first quarter to find the winning square.</p>'}
   <div class="log">${game.quarters.map((r,i)=>`<button data-action="replay" data-id="${i}" aria-pressed="${q===r}"><b>Q${i+1}</b><span>${r.home} – ${r.away}</span><span>#${label(r.index)}</span><b>${seatOf(r.index)>=0?'Seat '+(seatOf(r.index)+1):r.hit?'Hit':'Miss'}</b></button>`).join('')}</div></section>`
  return `<aside class="side"><section class="surface panel">${summary}
   <div class="row"><h2>${party?(party.players[party.turn]?.name||party.players[0].name)+'’s picks':'Your picks'}</h2><span class="count">${n} / 3</span></div>
   ${rival?`<p>Challenge from <strong>${rival.name}</strong></p>`:''}
   <div class="slots">${slots}</div>
   <p>${picking?'Choose 1–3 squares. Lock in to reveal the home and away digits.':'Digits under each pick show home first, then away.'}</p>${quarterCall()}${controls}
  </section>
  ${scorecard()}
  ${picking&&!party&&!rival?`<button class="invite groupstart" data-action="party">${icon('user',25)}<span><strong>Game night</strong>2–4 players on this device</span>${icon('next')}</button>`:''}
  ${picking?`<section class="surface panel explain"><div class="row"><h2>How to win</h2>${icon('cup',24)}</div>
  <p>Match the last digit of both scores at the end of a quarter.</p>
  <div class="example"><div><span>${home.abbr}</span>1<b style="color:${home.color}">7</b></div><div><span>${away.abbr}</span>1<b style="color:${away.color}">3</b></div>${icon('next')}<div><span>Winning digits</span>7 · 3</div></div>
  <div class="earn">${icon('bolt')} 25 XP per board &nbsp; +40 XP per hit</div></section>`:feed}
  <button class="invite" data-action="lounge">${icon('lounge',27)}<span><strong>Sports lounge</strong>Daily goals and friend challenges</span>${icon('next')}</button></aside>`
}
function render(){
  main.innerHTML=scoreboard()+`<div class="layout">${grid()}${sidebar()}</div>`
}
function stopAuto(){clearInterval(autoTimer);autoTimer=null}
function navigate(next){
  cleanup?.();cleanup=null;stopAuto()
  clearTimeout(toastTimer);$('#notice').textContent=''
  view=next;header()
  if(next==='board') render()
  if(next==='arcade')cleanup=mountArcade(main,{best:club.best,onResult(id,score){
    const xp=recordArcade(club,id,score);header();toast('Round complete · +'+xp+' XP')
  }})
  if(next==='lounge'||next==='profile')cleanup=mountClub(main,{view,game,teams,club,onPlay:newBoard,onChange:header})
  window.scrollTo(0,0)
  main.focus({preventScroll:true})
}
function advanceQuarter(){
  if(game.phase!=='playing'||modal.open||document.hidden)return
  const next=advance(game)
  activeQuarter=-1;game=next
  const last=game.quarters.at(-1)
  const seat=seatOf(last.index)
  if(game.phase==='final'){
    stopAuto()
    award=recordGame(club,game,rival,calls);header()
  }
  persist();render()
  playTone(last.hit?520:280,last.hit||seat>=0)
  toast(`Q${game.quarters.length} · ${last.home} – ${last.away} · Square ${label(last.index)}${seat>=0?' · '+party.players[seat].name+' wins!':last.hit?' · You hit!':''}`)
  if((last.hit||seat>=0) && !matchMedia('(prefers-reduced-motion: reduce)').matches){
    for(let i=0;i<46;i++){
      const bit=document.createElement('i')
      bit.className='confetti'
      bit.style.cssText=`left:${Math.random()*100}%;animation-delay:${Math.random()*.5}s;background:${['#c1fc55','#63caff','#ff9765'][i%3]}`
      document.body.append(bit);setTimeout(()=>bit.remove(),2400)
    }
  }
}
function select(i){
  cursor=i
  if(game.phase!=='picking'){
    const q=game.quarters.findIndex(g=>g.index===i)
    if(q!==-1){stopAuto();activeQuarter=q;render()}
    toast(`Square ${label(i)} · Home ${game.homeDigits[i%10]} · Away ${game.awayDigits[Math.floor(i/10)]}`)
    return
  }
  if(party){
    const next=partyToggle(party,i)
    if(next===party){toast(seatOf(i)>=0?'Another player has this square.':'Remove a square to make room.');return}
    updateParty(next);playTone();return
  }
  const next=toggle(game,i)
  if(next===game){toast('Remove one of your three picks to choose another.');return}
  game=next;persist();render();playTone(game.picks.includes(i)?570:320)
}
const actions = {
  board:()=>navigate('board'),lounge:()=>navigate('lounge'),arcade:()=>navigate('arcade'),profile:()=>navigate('profile'),
  help,matches:matchup,match:i=>{modal.close();newBoard(seed(),i)},
  close:()=>modal.close(),accept:()=>{modal.close();pending?.();pending=null},
  sound:()=>{sound=!sound;header();persist();playTone()},
  pick:select,
  predict:i=>{
    const value=['home','tie','away'][i], n=game.quarters.length
    calls[n]=calls[n]===value?null:value
    persist();render()
  },
  party:partyMenu,host,ready:()=>{modal.close();window.scrollTo(0,0)},
  quick:()=>{if(party)return updateParty(partyQuick(party,game.seed));game=quickPick(game);persist();render();playTone(420,true)},
  clear:()=>{if(party)return updateParty(partyClear(party));game={...game,picks:[]};persist();render()},
  lock:lockIn,
  advance:()=>{stopAuto();advanceQuarter()},
  auto:()=>{
    if(autoTimer)stopAuto()
    else {autoTimer=setInterval(advanceQuarter,3100);advanceQuarter()}
    render()
  },
  replay:i=>{stopAuto();activeQuarter=i;render()},
  share,
  copy:async()=>{
    try{await navigator.clipboard.writeText($('#link').value);modal.close();toast('Challenge link copied')}
    catch{$('#link').select();$('#modalTitle').textContent='Copy the selected link'}
  }
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-action]')
  if(!btn)return
  const {action,id}=btn.dataset
  if(!Object.hasOwn(actions,action))return
  if(['matches','help','share'].includes(action)&&autoTimer){stopAuto();render()}
  actions[action](Number(id))
  if(e.detail===0 && !modal.open && !btn.isConnected){
    const next=btn.matches('.tile')?$('.tile[tabindex="0"]'):id!==undefined?document.querySelector(`button[data-action="${action}"][data-id="${id}"]`):document.querySelector(`button[data-action="${action}"]:not(:disabled)`)||$('.primary:not(:disabled)')
    next?.focus({preventScroll:true})
  }
})
main.addEventListener('keydown',e=>{
  if(!e.target.matches('.tile'))return
  const i=Number(e.target.dataset.id)
  const next={ArrowRight:i+1,ArrowLeft:i-1,ArrowDown:i+10,ArrowUp:i-10,Home:0,End:99}[e.key]
  if(next===undefined)return
  e.preventDefault()
  cursor=Math.max(0,Math.min(99,next))
  e.target.tabIndex=-1
  const tile=main.querySelector(`.tile[data-id="${cursor}"]`)
  tile.tabIndex=0;tile.focus()
})
window.addEventListener('hashchange',checkLink)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && autoTimer){stopAuto();render()}
})
navigate('board')
persist()
checkLink()
