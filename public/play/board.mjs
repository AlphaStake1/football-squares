import { icon, helmet } from './art.mjs';
import { markerHTML } from './studio-atoms.mjs';
import { getEquipped, listMarkers } from './studio-store.mjs';
import { scoringPeriods, periodResults, patterns } from './scoring.mjs';
import { terms, estimate, seating, fmt } from './pool.mjs';
import { canChooseQuick } from './sessions.mjs';
import { pickLimit } from './engine.mjs';
import { correctCalls } from './club.mjs';
import { standings } from './party.mjs';
import { coachCard } from './coach.mjs';
import { restoreDuel, duelPanel } from './crew-duel.mjs';

export const teams = [
  ['Seattle','Surge','SEA','#7966eb','Phoenix','Firebirds','PHX','#e65f33'],
  ['Charlotte','Royals','CLT','#9851ad','Austin','Stampede','AUS','#e08736'],
  ['Dallas','Stars','DAL','#3a72bd','Denver','Summit','DEN','#ce5136'],
  ['Miami','Tide','MIA','#168389','Chicago','Hawks','CHI','#ca4560'],
].map(([city,name,abbr,color,c,n,a,h], i) => ({
  home:{city,name,abbr,color,id:i*2}, away:{city:c,name:n,abbr:a,color:h,id:i*2+1},
}));
export const seatColors = ['#5545b8','#b43e26','#146777','#884073'];
export const esc = val => String(val ?? '').replace(/[&<>"']/g, s => '&#'+s.charCodeAt(0)+';');
export const label = i => String(i+1).padStart(2,'0');
const last = (game, selected) => game.quarters[selected] || game.quarters.at(-1);
export const matchupName = ({home,away}) => home.name+' vs '+away.name;

export function scoreboard({game, fixture, activeQuarter, config, regulation}) {
  const {home,away} = fixture || teams[game.match];
  const selected = last(game,activeQuarter);
  const q = regulation && selected?.regulation ? selected.regulation : selected;
  const overtime = selected?.regulation && !regulation;
  const block = (team, side) => `<div class="team ${side}${fixture?' scheduled':''}" style="--letters:${Math.max(1,team.name.length)}">${helmet(team)}
    <div><span>${side}${fixture?'':' · '+team.city}</span><strong>${team.name}</strong></div></div>`;
  const phase = activeQuarter>=0 ? 'Replay '+(overtime?'OT':'Q'+(activeQuarter+1)) :
    selected?.regulation && regulation ? 'End of Q4' :
    game.phase==='picking'?'Pre-game':game.phase==='final'?'Final'+(overtime?' · OT':''):q?'End of Q'+game.quarters.length:'Kickoff';
  return `<section class="scoreboard" aria-label="Matchup">
      <div class="poster-lines"></div>
      ${block(home,'home')}
      <div class="board-center">
        <div class="status">${phase} <em>·</em> Sim</div>
        <div class="points" aria-live="polite"><span>${q?.home??0}</span><i>–</i><span>${q?.away??0}</span></div>
        <button class="matchmenu" data-action="matches" title="Change matchup">${fixture?'Week '+fixture.week+(config.tier?'<span class="match-tier"> · '+config.tier+' cr</span>':''):game.quickFive?'Quick Five':'Quick play'} ${icon('down',14)}</button>
      </div>
      ${block(away,'away')}
    </section>`;
}

let largeTiles=false;
function gridTools(){
  const tooltip=largeTiles?'Fit all squares':'Enlarge squares';
  return `<div class="grid-tools"><button class="textbutton" data-action="zoom" aria-label="${tooltip}" title="${tooltip}" aria-pressed="${largeTiles}">
    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6${largeTiles?'':'M10 7v6'}"/></svg>
    <span class="zoom-label">${largeTiles?'Fit':'Zoom'}</span></button>
    <button class="textbutton" data-action="help" aria-label="How to play">${icon('help',16)} <span class="help-label">How to play</span></button></div>`;
}
export function zoomBoard(root) {
  const field=root.querySelector('.field');
  if(!field)return;
  largeTiles=!largeTiles;
  field.classList.toggle('large-grid',largeTiles);
  const active=field.querySelector('.tile[tabindex="0"]');
  const tools=field.querySelector('.grid-tools');
  const focused=document.activeElement===tools.querySelector('[data-action="zoom"]');
  tools.outerHTML=gridTools();
  if(focused)field.querySelector('[data-action="zoom"]').focus({preventScroll:true});
  const tiles=field.querySelector('.tiles');
  if(largeTiles&&active){
    const t=active.getBoundingClientRect(), area=tiles.getBoundingClientRect();
    tiles.scrollTop=t.top-area.top-tiles.clientHeight/2;
    tiles.scrollLeft=t.left-area.left-tiles.clientWidth/2;
  }
}

// The identical physical square and keyboard order is used for quick play,
// season games, pass-and-play and invite-only boards.
export function grid({game, home, away, players = [], me=0, cursor=0, focus=null, locked,
  room=true, opponent=null, markers={}, fill=0, coveredPicks=[], pending=[], reserveLabel='House', pattern='forward', round='', regulation=false}) {
  const picks=game.picks, owned=new Map();
  players.forEach((p,n)=>p.picks.forEach(i=>owned.set(i,n)));
  const table = locked && fill && !room ?
    seating(game.seed,[{picks}],fill) : [];
  const results = periodResults(game,round);
  const ix = focus ? game.quarters.indexOf(focus) : -1;
  const current = ix<0 ? null : ix===3 && !regulation ? results.at(-1) : results[ix];
  const win = current?.hits.find(h=>h.type===pattern)?.index ?? focus?.index ?? -1;
  const row=Math.floor(win/10), col=win%10;
  let cells=`<span class="axis corner" aria-hidden="true">${icon(locked?'board':'lock',15)}</span>`;
  for(let i=0;i<10;i++) cells+=`<span class="axis x ${col===i?'target':''}">${game.homeDigits[i]??'?'}</span>`;
  for(let i=0;i<100;i++){
    const x=i%10, y=Math.floor(i/10), picked=picks.includes(i), seat=owned.get(i);
    const person=players[seat], winner=win===i, isOther=person && seat!==me;
    if(!x) cells+=`<span class="axis y ${row===y?'target':''}">${game.awayDigits[y]??'?'}</span>`;
    const result=results.filter(p=>p.hits[0].index===i).map(p=>p.period).join(', ');
    const empty = table[i]===null || (locked && room && coveredPicks.includes(i));
    const versus=locked && opponent?.picks.includes(i);
    const desc=locked?`, home ${game.homeDigits[x]}, away ${game.awayDigits[y]}`:'';
    const joined = !locked && pending.includes(i);
    const crowd = joined || table[i]?.crowd || (locked && room && !person && !picked && !empty);
    const text=`Square ${i+1}${person?', '+esc(person.name):picked?', your pick':empty?', '+reserveLabel.toLowerCase()+' square':crowd?', simulated crowd':''}${versus?', '+esc(opponent.name)+' pick':''}${desc}${result?', direct '+result:''}`;
    const glyph = !picked && !isOther ? '' : room ? person?.marker : markers[i];
    const mark = glyph ? markerHTML(glyph,0) : '';
    cells+=`<button type="button" class="tile${joined?' joined':''}${picked?' picked':''}${winner?' winner':''}${x===col||y===row?' line':''}${result?' past':''}${empty?' unclaimed':''}${mark?' marked':''}"
      ${person?`style="--seat:${seatColors[seat%4]}" data-seat="${seat+1}"`:''}
      ${room?`data-room-square="${i}"`:`data-action="pick" data-id="${i}"`}
      aria-label="${text}" aria-pressed="${picked}" tabindex="${cursor===i?0:-1}">
      ${mark}${versus?'<i class="opponent-pin" aria-hidden="true"></i>':''}${empty?'<img src="media/home-helmet-2.svg" alt="">':''}<span class="square-number" aria-hidden="true">${label(i)}</span></button>`;
  }
  return `<section class="surface field${largeTiles?' large-grid':''}">
    <div class="row fieldhead"><h1>${locked?'Game board':'Pick your squares'}</h1>
      ${gridTools()}</div>
    <p class="zoom-hint">Scroll the grid to see more squares. Choose Fit to see all 100.</p>
    <div class="fieldbody"><div class="homeaxis">${home.abbr} <span>·</span> Home</div>
    <div class="matrix"><div class="awayaxis">${away.abbr} <span>·</span> Away</div>
    <div class="tiles" role="group" aria-label="100 squares. Use arrow keys to move and Space to select.">${cells}</div></div></div>
    <div class="legend"><span><i></i>${locked&&(fill||room)?'Crowd':locked?'Square':'Open'}</span><span><i></i>${players.length?'Player pick':'Your pick'}</span><span><i></i>${pending.length?'Crowd':pattern==='forward'?(results.length===5?'Period winner':'Quarter winner'):patterns[pattern]}</span>${locked&&opponent?`<span><i class="opponent-pin"></i>${esc(opponent.name)}</span>`:''}${table.includes(null)||locked&&coveredPicks.length?'<span><i></i>'+reserveLabel+'</span>':''}</div>
  </section>`;
}

function quarterCall({game,party,calls},home,away) {
  if(party || game.phase==='picking') return '';
  const n=game.quarters.length;
  const total=calls.slice(0,n).filter(Boolean).length;
  const correct=correctCalls(game.quarters,calls);
  if(n===4) return total?`<span class="calls-result">Quarter calls · ${correct} / ${total} correct</span>`:'';
  return `<div class="calls"><div class="row"><strong>Who scores more in Q${n+1}?</strong><span>+10 XP</span></div>
    <div class="options">${[home.abbr,'Tie',away.abbr].map((name,i)=>`<button data-action="predict" data-id="${i}" aria-pressed="${calls[n]===['home','tie','away'][i]}">${name}</button>`).join('')}</div>
    <small>${total?correct+' of '+total+' correct · ':''}Optional · This quarter only</small></div>`;
}

function feed({game,party,pattern,activeQuarter,regulation,fixture},home,away) {
  const q=last(game,activeQuarter);
  const periods=periodResults(game,fixture?.round);
  const index = q?.regulation && regulation ? 3 : activeQuarter>=0 && !q?.regulation ? activeQuarter : periods.length-1;
  const period = periods[index];
  const report=text=>text.replaceAll('Home',home.name).replaceAll('Away',away.name);
  const seatOf=i=>party?.players.findIndex(p=>p.picks.includes(i))??-1;
  const call = q?.regulation && regulation
    ? '<strong>Tied at the whistle.</strong> The Q4 square wins at regulation. Select OT to see the deciding play.'
    : q ? `<strong>${report(q.headline)}</strong> ${report(q.detail)}` : 'Digits revealed. Play the first quarter to find the winning square.';
  return `<section class="surface panel game-feed"><div class="row"><h2>Game log</h2><span class="eyebrow">${home.abbr} / ${away.abbr}</span></div>
   <p class="call">${call}</p>
   <div class="log">${periods.map((r,i)=>{
    const direct = r.hits[0].index, seat = seatOf(direct);
    const result = seat>=0 ? 'Seat '+(seat+1) : game.picks.includes(direct) ? 'Hit' : 'Miss';
    return `<button data-action="replay" data-id="${i}" aria-pressed="${i===index}"><b>${r.period}</b><span>${r.home} – ${r.away}</span><span>#${label(direct)}</span><b>${result}</b></button>`;
   }).join('')}</div>
   ${period?`<div class="row result-heading"><b>${period.period} · Scoring patterns</b><button class="textbutton" data-action="patterns">${icon('info')} Green points</button></div>
    <div class="pattern-list">${period.hits.map((h,n)=>`<button data-action="pattern" data-id="${n}" aria-pressed="${pattern===h.type}"><span>${patterns[h.type]}</span><b>#${label(h.index)}</b><small>${game.picks.includes(h.index)?'+':''}${h.green} GP</small></button>`).join('')}</div>`:''}
   </section>`;
}

function scorecard(party,game) {
  if(!party)return '';
  return `<section class="surface panel group"><div class="row"><h2>${game.phase==='picking'?'Group picks':'Standings'}</h2><span class="eyebrow">${party.players.length} players${game.phase==='final'?' · '+scoringPeriods(game.quarters).length+' periods':''}</span></div>
  ${standings(party,game.quarters).map(p=>`<div class="seat" style="--seat:${seatColors[p.seat]}"><b>${esc(p.name)}</b><span>${p.picks.map(label).join(' · ')||'—'}</span><strong>${game.phase==='picking'?p.seat===party.turn?'Picking':p.seat<party.turn?'Ready':'Next':p.hits+' hit'+(p.hits===1?'':'s')}</strong></div>`).join('')}</section>`;
}

function quickFormat(s) {
  if (!canChooseQuick(s)) return '';
  const count=s.game.picks.length;
  const item=(limit,label,title)=>`<button type="button" data-action="format" data-id="${limit}"
    aria-pressed="${pickLimit(s.game)===limit}" aria-label="${label} · up to ${limit} picks" title="${title}"
    ${limit<count?'aria-disabled="true"':''}>${limit} picks</button>`;
  return `<div class="quick-format" role="group" aria-label="Quick play format">
    ${item(3,'Classic','Classic scoring. Choose one to three squares.')}
    ${item(5,'Quick Five','Up to five squares. Stronger scoring chances late in Q2 and Q4.')}
  </div>`;
}

function sidebar(state,picks) {
  const {game,party,fixture,config,award,rival,auto,statement,bonus,earned,duel}=state;
  const picking=game.phase==='picking', final=game.phase==='final', n=picks.length;
  const limit=party?3:pickLimit(game);
  const periods=scoringPeriods(game.quarters);
  const hits=ids=>periods.filter(q=>ids.includes(q.index)).length;
  const {home,away}=fixture || teams[game.match];
  const tier=config.tier;
  const slots=Array.from({length:limit},(_,slot)=>{
    const i=picks[slot];
    if(i===undefined)return `<span class="slot empty" aria-hidden="true">${icon('plus',16)}</span>`;
    return picking?`<button class="slot" aria-label="Remove square ${i+1}" data-action="pick" data-id="${i}">${label(i)}${icon('close',14)}</button>`:
      `<span class="slot ${hits([i])?'hit':''}">${label(i)}<small>${game.homeDigits[i%10]} · ${game.awayDigits[Math.floor(i/10)]}</small></span>`;
  }).join('');
  const summary=final?`<div class="summary">${icon('cup',30)}<div><h2>${party?esc(party.players[0].name)+' · ':''}${hits(game.picks)} of ${periods.length} ${periods.length===5?'periods':'quarters'} won</h2>
    <span>${award?'+'+award+' XP earned':'Replay complete'}${rival?' · '+esc(rival.name)+' won '+hits(rival.picks):''}</span>
    ${earned?.green?`<span>+${earned.green} Green points</span>`:''}${bonus?`<span>+${fmt(bonus)} team credits</span>`:''}</div></div>`:'';
  const controls=picking?`<div class="pick-row"><button class="secondary" data-action="quick" ${n===limit?'disabled':''}>${icon('shuffle')} Quick pick</button>
    <button class="clear" data-action="clear" ${!n?'disabled':''}>Clear</button></div>
    <button class="primary" data-action="lock" ${!n?'disabled':''}>${icon('lock')} ${party&&party.turn+1<party.players.length?'Pass to next player':tier?'Review · '+tier*n+' cr':'Lock in '+(n===1?'pick':'picks')}</button>`:
    `<button class="primary" data-action="${final?(fixture?'schedule':duel?'duels':'matches'):'advance'}">${final?(fixture?'Back to schedule':duel?'Play a guide':'Play again'):'Play quarter '+(game.quarters.length+1)} ${icon('next')}</button>
    <div class="row"><button class="secondary" data-action="share">${icon('share',16)} Challenge</button>
    ${final?'<button class="secondary" data-action="lounge">Lounge</button>':`<button class="secondary" data-action="auto">${auto?'Pause':'Auto play'}</button>`}</div>`;
  const marker=config.next||getEquipped(), current=listMarkers().find(m=>m.id===marker);
  const plan=tier?estimate(terms(tier),config.fill):null;
  const format=quickFormat(state);
  const guidance=`<p>${picking?game.quickFive?
    (n>3?`Remove ${n-3} ${n===4?'pick':'picks'} to switch back to Classic.`:'Quick Five gives both teams a late push in Q2 and Q4.'):
    `Choose 1–${limit} squares. Lock in to reveal the digits.`:'Home digit first, then away.'}</p>`;
  return `<aside class="side">
    <section class="surface panel ticket">${summary}
      <div class="row"><h2>${party?esc(party.players[party.turn]?.name||party.players[0].name)+'’s picks':'Your picks'}</h2>
      ${picking && fixture && !rival && !state.replay?`<button class="textbutton tier-edit" data-action="tiers">Change tier ${icon('down',14)}</button>`:''}
      ${format}<span class="count" aria-live="polite">${n} / ${limit}</span></div>
      ${game.version!==3?'<p><b>Legacy draw</b> · Replays the original simulation.</p>':''}
      ${state.replay?'<p><b>Free replay</b> · Your first result keeps its rewards.</p>':''}
      ${config.friendly&&!state.replay?'<p><b>Friendly challenge</b> · Compare picks separately from your weekly board.</p>':''}
      ${rival?`<p>Challenge from <strong>${esc(rival.name)}</strong></p>`:''}
      <div class="slots ${limit===10?'five ten':limit===5?'five':''}">${slots}</div>
      ${format?'':guidance}
      ${tier?`<button class="rate-row" data-action="receipt"><span>${tier} cr each · ${config.fill}/100 incl. crowd</span><b>${statement?fmt(statement.totals[0])+' cr won':fmt(plan.playerPool)+' cr pool'} ${icon('info',15)}</b></button>`:''}
      ${quarterCall(state,home,away)}
      <div class="ticket-actions">${controls}</div>
      ${format?guidance:''}
      ${picking&&!party?`<div class="marker-line"><button class="marker-select" data-action="markers">${markerHTML(marker,34)}<span><small>Square marker</small><b>${esc(current?.name||'Choose a marker')}</b></span>${icon('down',16)}</button><button class="textbutton" data-action="studio">${icon('studio')} Studio</button></div>`:''}
    </section>
    ${duel?duelPanel(duel,game,state.calls):''}
    ${scorecard(party,game)}
    ${coachCard({...state,home,away})}
    ${picking?`<section class="advice"><div><span class="eyebrow">Coach B’s tip</span>
      <p>Match the <b>last digit</b> of both scores. A 17–13 quarter goes to home 7, away 3.</p>
      <button class="textbutton" data-action="learn">Try an example ${icon('next',16)}</button></div><img src="media/b.webp" alt="Coach B"></section>`:feed(state,home,away)}
    ${picking&&!party&&!rival&&!duel?`<div class="board-links"><button data-action="party">${icon('user')}Game night</button><button data-action="rooms">${icon('lounge')}${state.roomsEnabled?'Invite room':'Host practice'}</button></div>`:''}
    <div class="board-links quiet"><button data-action="verify">${icon('verify')}Verify draw</button><button data-action="active">${icon('board')}My boards</button></div>
  </aside>`;
}

export function boardHTML(state) {
  const {game,fixture,party,config,activeQuarter,cursor,pattern,regulation}=state;
  const picks = party?.players[party.turn]?.picks || game.picks;
  const {home,away}=fixture||teams[game.match];
  const field = grid({game:{...game,picks},home,away,players:party?.players,me:party?.players[party.turn]?party.turn:0,
    cursor, focus:last(game,activeQuarter), room:false, locked:game.phase!=='picking',
    opponent:state.duel?restoreDuel(state.duel):null,markers:config.markers, fill:config.tier?config.fill:0, pattern, round:fixture?.round, regulation});
  return scoreboard(state)+`<div class="layout">${field}${sidebar(state,picks)}</div>`;
}
