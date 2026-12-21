import { helmet } from './art.mjs'
import { grid, teams, label } from './board.mjs'
import { accountFor, capFor, confirmed, countFor, drawn, finished, rules, seriesKey, seriesStore, startSeries, stepSeries } from './series.mjs'
import { bonusPoolContribution, fmt, seating } from './pool.mjs'
import { periodResults } from './scoring.mjs'

const status={draft:'Picking',waiting:'Confirmed · digits hidden',sold:'Sold out',covered:'House covered',cancelled:'Cancelled · no draw'}
const action=(key,text,main=false)=>`<button type="button" class="${main?'primary':'secondary'}" data-series="${key}">${text}</button>`
const name=i=>teams[i].away.name+' at '+teams[i].home.name
const pair=(g,i)=>g.homeDigits[i%10]+' / '+g.awayDigits[Math.floor(i/10)]

export function squareSummary(game,picks=game.picks) {
  if (!picks.length) return ''
  const revealed=game.phase!=='picking', periods=periodResults(game)
  return `<div class="series-pairs" aria-label="Your squares">${picks.map(i=>{
    const won=periods.filter(p=>p.hits[0].index===i).map(p=>p.period)
    return '<span><b>#'+label(i)+'</b>'+(revealed?' · '+pair(game,i):'')+
      (won.length?' · <strong>'+won.join(' + ')+' hit</strong>':'')+'</span>'
  }).join('')}</div>`
}

function scoreLine(s){
  const game=s.boards.find(drawn)?.game
  if(!game)return ''
  const last=game.quarters.at(-1)
  const tag=game.phase==='final'?(last.regulation?'Final · OT':'Final'):last?'After Q'+game.quarters.length:s.closed?'Kickoff':'Before kickoff'
  const pair=teams[s.match]
  return '<p>'+tag+' · '+pair.home.abbr+' '+(last?.home??0)+' · '+pair.away.abbr+' '+(last?.away??0)+'</p>'
}

export function seriesHelp(show,limit){
  return show('How to play a series',`<ol class="guide">
    <li><strong>Pick up to ${limit} ${limit===1?'square':'squares'} here</strong>Standard allows 5 and VIP allows 10 per board. A lower host limit applies to both. Use Quick pick, or choose with a tap or Space. Tap again to remove. Your total across boards is for reference.</li>
    <li><strong>Confirm and practice the cutoff</strong>At 100, digits appear immediately and you can open another board. At cutoff the House takes the last one or two. Below 98, only that board cancels with no draw.</li>
    <li><strong>Read the score</strong>Home 17 and away 13 means top 7 and left 3. Each board draws separately. One score updates them all. A tied fourth quarter splits the last prize between Q4 and overtime.</li>
    <li><strong>Return to My boards</strong>Find all your series and sample results here on this device. The practice balance stays the same.</li>
  </ol><button class="secondary" data-action="close">Got it</button>`)
}

export function seriesSummary(saved){
  return `<section class="surface panel series-saved"><h2>My Squares · Practice series</h2>
    <p>${saved.length?'Each pair reads home / away. Totals exclude drafts and cancellations.':'Try several boards for one matchup. Each draws its own digits and follows the same scores.'}</p>
    ${saved.map(s=>`<article><h3>${name(s.match)} · ${countFor(s)} confirmed</h3>${scoreLine(s)}
    ${s.boards.map((b,i)=>`<div class="series-mini"><b>Board ${i+1} · ${b.game.phase==='final'?'Final':status[b.state]}</b>
    ${b.state==='cancelled'?'<p>No entry used.</p>':squareSummary(b.game)}
      ${b.game.phase==='final'?'<p>Final result · '+fmt(accountFor(b).totals[0])+' sample credits</p>':''}</div>`).join('')}
    <button class="secondary" data-go="series" data-arg="${s.match}">View series</button></article>`).join('')}
    ${saved.length?'':'<button class="secondary" data-go="series">Try multiple boards</button>'}
  </section>`
}

function ticket(s,b,current){
  const picks=b.game.picks, n=picks.length, closed=s.closed
  const nTotal=countFor(s)
  const panel=`<div class="series-ticket" role="status"><div><span class="eyebrow">Board ${s.boards.indexOf(b)+1}</span>
    <h2 tabindex="-1" data-series-focus>${b.game.phase==='final'?'Final':status[b.state]}</h2></div>
    <strong>${nTotal} confirmed in this matchup</strong>
    <p>${confirmed(b)} confirmed on this board · Limit ${capFor(b)}</p>
    ${squareSummary(b.game)}
    ${drawn(b)?'<p>Digits shown as home / away.</p>':''}
  </div>`
  if(!current)return panel+action('latest','Go to latest board')
  if(b.state==='draft')return panel+`
    ${!n?`<div class="series-inputs"><label>Practice seat<select data-series-input="limit"><option value="5">Standard · 5</option><option value="10" ${b.game.limit===10?'selected':''}>VIP · 10</option></select></label>
    <label>Host limit<select data-series-input="cap">${Array.from({length:10},(_,i)=>'<option '+(i+1===b.cap?'selected':'')+'>'+(i+1)+'</option>').join('')}</select></label></div>`:''}
    <p>${n} selected · ${capFor(b)-n} more allowed here. Each square uses 10 sample credits.</p>
    ${n<capFor(b)?action('quick','Quick pick · add '+(capFor(b)-n)):''}
    ${n?action('confirm','Confirm '+n+' · '+10*n+' sample credits',true)+action('clear','Clear picks'):
      '<p>The lower of the two limits applies. Score digits stay hidden until all 100 squares are assigned.</p>'}
    ${s.boards.length>1?action('cutoff','Close this draft and kick off'):''}`
  if(b.state==='waiting')return panel+`
    <strong>${b.fill} / 100 confirmed · ${b.fill-n} simulated</strong>
    <div class="series-sim"><span class="eyebrow">Practice controls</span><p>Add a crowd to reach a total below. At 100 the board locks and draws immediately.</p>
    <div class="series-fill">${[97,98,99,100].filter(i=>i>b.fill).map(i=>action('fill-'+i,'To '+i)).join('')}</div>
    <p>${b.fill<rules.min?'Below 98 at cutoff, this board cancels. Your '+n*10+' sample credits return and there is no draw.':
      'At cutoff the House covers '+(100-b.fill)+' and the full pool stays at 1,000.'}</p>
    ${action('cutoff',b.fill<rules.min?'Cancel at cutoff':'Cover and draw at cutoff',b.fill>=rules.min)}</div>`
  return panel+(b.state==='cancelled'?'<p>'+(b.fill?10*n+' sample credits returned.':'The draft was released.')+' No score digits drawn.</p>':'')+
    (!closed?action('next','Open board '+(s.boards.length+1),true)+action('cutoff','Close entries and kick off'):'')
}

function result(b) {
  const r=accountFor(b)
  if(!r)return ''
  const listed=b.covered.map(label).join(', ')
  return `<section class="surface panel"><h2>Practice receipt</h2>
    <p>${b.fill} confirmed · ${listed?'House covers '+listed:'No House squares'} · 1,000 total</p>
    <p>950 in prizes · 30 host · 20 House before coverage · ${fmt(r.houseAfterCover)} left after coverage</p>
    ${r.lines?`<p><strong>Your result · ${fmt(r.totals[0])} sample credits</strong></p>
      ${r.lines.map(line=>'<p>'+line.period+' · '+line.home+'–'+line.away+' · #'+label(line.index)+' · '+
        (!line.winner?'House · bonus pool':line.winner.crowd?'Crowd':'You')+' · '+fmt(line.base)+'</p>').join('')}
      <p>Bonus pool contribution · ${fmt(bonusPoolContribution(rules,r))} sample credits</p>`:
      '<p>One result per period. Each House hit goes in full to the bonus pool for occasional payouts.</p>'}
  </section>`
}

export function mountSeries(root,{arg,toast,show}){
  const cancel=new AbortController(), opts={signal:cancel.signal}
  let data=seriesStore.read(), match=/^[0-3]$/.test(arg)?Number(arg):data.active
  let s=data.slots[match]||startSeries(match), cursor=0, current=s.boards.length-1

  function render(focus=''){
    const b=s.boards[current], played=s.boards.find(drawn)?.game, q=played?.quarters.at(-1)
    const last=current===s.boards.length-1
    const pending=b.state==='waiting'?seating(b.game.seed,[{picks:b.game.picks}],b.fill).flatMap((v,i)=>v?.crowd?[i]:[]):[]
    const field=b.state==='cancelled' ? '<div class="surface panel"><h2>Board closed</h2><p>No draw. Any earlier sellouts remain valid.</p></div>':
      grid({game:b.game,...teams[match],cursor,locked:drawn(b),pending,coveredPicks:b.covered,focus:b.game.quarters.at(-1)})
    root.innerHTML=`<div class="series-page" data-limit="${capFor(b)}">
      <div class="series-heading"><div class="series-contest">
        <div class="series-helmets">${helmet(teams[match].away)}${helmet(teams[match].home)}</div>
        <div><span class="eyebrow">My Squares · Local practice</span><h1>${name(match)}</h1>
        <p>Simulated game · Your practice balance stays the same.</p></div></div>
      <div class="series-inputs"><label>Matchup<select data-series-input="match">${teams.map((_,i)=>'<option value="'+i+'" '+(match===i?'selected':'')+'>'+name(i)+'</option>').join('')}</select></label>
      <button class="secondary" data-go="active">My boards</button></div></div>
      <div class="series-tabs" role="group" aria-label="Boards for this game">${s.boards.map((board,i)=>
        '<button class="secondary" data-series="board-'+i+'" aria-pressed="'+(i===current)+'">Board '+(i+1)+' · '+(board.state==='draft'?board.game.picks.length+' selected':board.state==='cancelled'?'Cancelled':confirmed(board)+' confirmed · '+(drawn(board)?'Drawn':'Waiting'))+'</button>').join('')}</div>
      <div class="layout series-columns">${field}
      <div class="series-side"><section class="surface panel">${ticket(s,b,last)}</section>
      ${s.closed&&played?`<section class="surface panel"><h2>${played.phase==='final'?'Final':q?'After Q'+played.quarters.length:'Kickoff'}</h2>
        <p>${teams[match].home.abbr} ${q?.home??0} · ${teams[match].away.abbr} ${q?.away??0} · Shared game score</p>
        ${!finished(s)?action('advance','Play Q'+(played.quarters.length+1)+' on all drawn boards',true):''}</section>`:''}
      ${result(b)}
      ${finished(s)?action('new','Start a fresh series'):''}
      ${seriesStore.temporary()?'<p>Storage unavailable. Series lasts for this tab only.</p>':''}
      </div></div></div>`
    const tile=root.querySelector('[data-room-square="'+cursor+'"]')
    if(b.state!=='draft')root.querySelectorAll('[data-room-square]').forEach(el=>el.setAttribute('aria-disabled','true'))
    const control=focus==='grid'?tile:focus?root.querySelector('[data-series="'+focus+'"],[data-series-input="'+focus+'"]'):null
    if(control)control.focus({preventScroll:focus==='grid'})
    else if(focus)root.querySelector('[data-series-focus]')?.focus()
  }
  function reload(){
    data=seriesStore.read()
    s=data.slots[match]||startSeries(match)
    current=s.boards.length-1
    render()
    toast('Series updated in another tab. Check the latest picks.')
  }
  function save(next,focus){
    const latest=seriesStore.read()
    if(JSON.stringify(latest.slots[match])!==JSON.stringify(data.slots[match]))return reload()
    latest.slots[match]=next
    latest.active=match
    seriesStore.write(latest)
    data=seriesStore.read()
    s=data.slots[match]||startSeries(match)
    if(focus!=='advance')current=s.boards.length-1
    if(focus==='limit')cursor=0
    render(focus)
  }
  function change(key,value,focus){
    const next=stepSeries(s,key,value)
    if(next!==s)save(next,focus)
    else if(key==='pick')toast('Board limit reached. Unselect a square to change your picks.')
  }
  root.addEventListener('click',e=>{
    const el=e.target.closest('button')
    if(!el)return
    if(el.hasAttribute('data-room-square')){
      if(s.boards[current].state!=='draft')return
      cursor=Number(el.dataset.roomSquare)
      change('pick',cursor,'grid')
      return
    }
    if(!el.dataset.series)return
    const [key,n]=el.dataset.series.split('-')
    if(key==='board'||key==='latest'){
      current=key==='latest'?s.boards.length-1:+n
      render('board-'+current);return
    }
    if(key==='new' && finished(s)){
      const prior=s
      show('Replace this practice series?',`<p>This replaces all series boards for ${name(match)} on this device. Other matchups, saved games and practice credits stay the same.</p>
        <button class="primary" data-action="accept">Replace series</button><button class="secondary" data-action="close">Keep results</button>`,()=>{
        if(!cancel.signal.aborted && s===prior)save(startSeries(match),'limit')
      })
    } else if(key==='quick')change('quick',null,'confirm')
    else if(key==='clear'){
      const next=s.boards.at(-1).game.picks.reduce((a,i)=>stepSeries(a,'pick',i),s)
      save(next,'grid')
    } else if(key==='fill')change(key,+n,+n===100?'next':'cutoff')
    else if(key==='next')change(key,null,'limit')
    else if(key==='confirm')change(key,null,'fill-97')
    else if(key==='cutoff'||key==='advance')change(key,null,'advance')
  },opts)
  root.addEventListener('change',e=>{
    const key=e.target.dataset.seriesInput
    if(!key)return
    if(key==='match'){
      data=seriesStore.read();match=e.target.selectedIndex
      s=data.slots[match]||startSeries(match);current=s.boards.length-1;cursor=0
      render('match')
    } else change(key,Number(e.target.value),key)
  },opts)
  root.addEventListener('keydown',e=>{
    if(!e.target.hasAttribute('data-room-square'))return
    const i=Number(e.target.dataset.roomSquare)
    const next={ArrowRight:i+1,ArrowLeft:i-1,ArrowUp:i-10,ArrowDown:i+10,Home:0,End:99}[e.key]
    if(next===undefined)return
    e.preventDefault();cursor=Math.min(99,Math.max(0,next))
    e.target.tabIndex=-1
    const target=root.querySelector('[data-room-square="'+cursor+'"]')
    target.tabIndex=0;target.focus()
  },opts)
  window.addEventListener('storage',e=>{if(e.key===seriesKey || e.key===null)reload()},opts)
  render()
  return ()=>cancel.abort()
}
