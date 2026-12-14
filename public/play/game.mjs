import { createParty, partyToggle, partyNext, partyClear, partyQuick } from './party.mjs';
import { toggle, quickPick, lock, advance, pickLimit } from './engine.mjs';
import { icon, crest } from './art.mjs';
import { loadClub, recordGame, recordArcade, mountClub, shareGame, readChallenge } from './club.mjs';
import { mountArcade } from './arcade.mjs';
import { mountStudio, hasSignature, getEquipped, listMarkers, markerHTML, recordMarkerUse } from './studio.mjs';
import { mountSeason, getFavorite, getFixture, getRewards, recordSeason, recordActivity } from './season.mjs';
import { mountSupport } from './support.mjs';
import { mountCoach } from './coach.mjs';
import { boardHTML, grid, teams, seatColors, label, matchupName, esc } from './board.mjs';
import { loadBoards, selectBoard, saveBoards, syncBoards, storageKey, createSession, keyOf, scheduled, progress, randomSeed, boardKey } from './sessions.mjs';
import { periodResults, patterns } from './scoring.mjs';
import { terms, estimate, settle, fmt, groupBonus } from './pool.mjs';
import { readBank, enter, pay, alreadyPlayed, awardBonus } from './bank.mjs';
import { commitment } from './proof.mjs';
import { mountGuide, receiptHTML, extras, example } from './guide.mjs';
import { mountCommunity, parseInvite, roomSummary } from './community.mjs';

const $=sel=>document.querySelector(sel);
const main=$('#main'), modal=$('#modal');
const book=loadBoards(), club=loadClub();
const roomsEnabled=location.hostname.endsWith('.netlify.app') ||
  (['localhost','127.0.0.1'].includes(location.hostname) && location.pathname.startsWith('/play/'));
const all=()=>[book.current,...book.other];
const visible=()=>all().filter(progress);
const fixture=()=>scheduled(book.current);
const match=()=>fixture()||teams[book.current.game.match];
const withFixture=s=>s.config.fixture?{...s.game,fixture:s.config.fixture}:s.game;
const changing=()=>book.current.game.phase==='picking';
const info=s=>matchupName(scheduled(s)||teams[s.game.match]);
let view='board', cursor=0, activeQuarter=-1, pattern='forward', regulation=false;
let cleanup, pending, toastTimer, autoTimer, audio, busy=false, roomInvite, assignSquare=null;
let coach, roomContext, lastMarker=getEquipped();
const active=()=>visible().map(s=>({id:keyOf(s),picks:s.game.picks.length,phase:s.game.phase}));
const currentPicks=()=>book.current.party?.players[book.current.party.turn]?.picks||book.current.game.picks;
const routes={
  board:['board','Game board'], schedule:['schedule','Schedule'], locker:['locker','Locker'],
  lounge:['lounge','Lounge'], arcade:['arcade','Arcade'], more:['more','More'],
  studio:['studio','Marker studio'], season:['season','Season pass'], rewards:['cup','Rewards'],
  profile:['user','My profile'], host:['flag','Host a board'], room:['lounge','Invite rooms'],
  active:['board','My boards'], wallet:['wallet','Practice wallet'], verify:['verify','Verify draw'],
  rules:['help','How to play'], support:['info','Support'], privacy:['lock','Privacy notice'], terms:['info','Terms of play'],
  collectibles:['studio','NFT guide'],fantasy:['cup','Fantasy football'],guides:['info','Game day guide'],
};
function toast(text) {
  clearTimeout(toastTimer);
  $('#notice').textContent=text;
  toastTimer=setTimeout(()=>$('#notice').textContent='',3500);
}
function persist() {
  if (!saveBoards(book)) $('#storage').textContent='Session only · Storage unavailable';
}
function seal(s) {
  if(s.config.digest || !crypto.subtle)return;
  commitment(s.game.seed,s.game.match,s.config.salt).then(d=>{
    s.config.digest=d;
    if(all().includes(s))persist();
    if(view==='verify' && s===book.current && $('[data-digest]'))$('[data-digest]').textContent=d;
  }).catch(()=>{});
}
function resetFocus() { activeQuarter=-1; pattern='forward'; regulation=false; }
function stopAuto(){ clearInterval(autoTimer); autoTimer=null; }
function playTone(freq=460,win=false) {
  if(!book.sound || !window.AudioContext)return;
  try {
    audio ||= new AudioContext();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
    for(const [i,m] of (win?[1,1.25,1.5,2]:[1]).entries()){
      const t=audio.currentTime+i*.09,tone=audio.createOscillator(),gain=audio.createGain();
      tone.frequency.value=freq*m;
      gain.gain.setValueAtTime(.055,t);
      gain.gain.exponentialRampToValueAtTime(.0001,t+.21);
      tone.connect(gain).connect(audio.destination);tone.start(t);tone.stop(t+.23);
    }
  } catch { book.sound=false; }
}
function header() {
  const nav=Object.keys(routes).slice(0,6);
  const selected=nav.includes(view)?view:['room','host'].includes(view)?'lounge':view==='studio'?'locker':'more';
  $('nav').innerHTML=nav.map(v=>`<button data-action="${v}" aria-current="${selected===v?'page':'false'}">${icon(routes[v][0],19)}<span>${v==='board'?'<span class="long">Game </span>board':routes[v][1]}</span></button>`).join('');
  $('#player').innerHTML=`<span class="avatar">${esc(Array.from(club.name)[0])}</span><span class="identity"><strong>${esc(club.name)}</strong><span class="meter"><i style="width:${club.xp%100}%"></i></span></span><b>LV ${club.level}</b>`;
  $('#player').setAttribute('aria-label',`Player profile, ${club.name}, level ${club.level}, ${club.xp} XP`);
  $('.sound').innerHTML=icon(book.sound?'sound':'mute',20);
  $('.sound').setAttribute('aria-label',book.sound?'Mute sound':'Enable sound');
  $('.sound').setAttribute('aria-pressed',String(book.sound));
  const balance=fmt(readBank().cents);
  $('#balance').innerHTML=`<span class="coin">C</span> ${balance}`;
  $('#balance').title=balance+' practice credits · No cash value';
  $('#balance').setAttribute('aria-label',balance+' practice credits. Open wallet');
  const team=getFavorite();
  document.documentElement.style.setProperty('--favorite',team?.color || '#5545b8');
  document.title='Football Squares · '+(routes[view]?.[1]||'Game day');
}
function show(title,body,onAccept) {
  pending=onAccept;
  if(autoTimer){stopAuto();render();}
  modal.innerHTML=`<div class="row"><h2 id="modalTitle">${title}</h2><button class="icon" aria-label="Close" data-action="close">${icon('close',22)}</button></div>${body}`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function ask(id,question) {
  if(modal.open)modal.close();
  if(autoTimer){stopAuto();render();}
  coach.open(id,question);
}
function menu(){
  const links = ids=>ids.map(id=>`<button data-go="${id}">${icon(routes[id][0])}${routes[id][1]}</button>`).join('');
  show('Club directory',`<div class="menu-list">
    <h3>Play & compete</h3>${links(['schedule','active','season','rewards','host','room'])}
    <h3>Your clubhouse</h3>${links(['profile','wallet','studio','locker','verify','guides'])}
    <h3>Help & information</h3><button data-action="coach">${icon('user')}Meet the crew</button>
    ${links(['rules','support','privacy','terms','collectibles','fantasy'])}</div>`);
}
function help(){
  show('How to play',`<ol class="guide">
    <li><strong>Pick up to ${book.current.party?3:pickLimit(book.current.game)} squares</strong>Tap any open number or use Quick pick. Tap again to remove. Arrow keys move, Space selects.</li>
    <li><strong>Lock in</strong>Digits 0–9 appear across the top for home and along the left for away.</li>
    <li><strong>Read the last digits</strong>At 17–13, find home 7 and away 3. Their intersection wins that period. Play four simulated quarters, including overtime if tied.</li>
    <li><strong>Make a quarter call</strong>Predict which team adds more points in the next quarter alone for 10 XP. A new board earns 25 XP and each direct hit adds 40 XP. Tied in Q4? Regulation and overtime each get a winner.</li>
    </ol><p>All games are simulations. Credits and collectibles have no cash value.</p>
    <div class="row"><button class="secondary" data-action="learn">Try an example</button><button class="primary" data-action="close">Got it ${icon('check')}</button></div>
    <button class="textbutton" data-go="rules">Rules & scoring ${icon('next')}</button>`);
}
function markerMenu(target=null){
  if(!changing()||book.current.party)return;
  const {game,config}=book.current;
  const valid=game.picks.includes(target);
  const list=listMarkers(), id=valid?config.markers[target]:config.next||getEquipped();
  show(valid?'Marker for #'+label(target):'Choose a marker',`<p>${valid?'Only this pick will change.':'Select a pick to style it individually, or set a marker for all picks in the studio.'}</p>
    ${game.picks.length?`<div class="options">${game.picks.map(i=>`<button data-action="one" data-id="${i}" aria-pressed="${target===i}">#${label(i)}</button>`).join('')}</div>`:''}
    <div class="choose-markers">${list.map((m,n)=>`<button data-action="use" data-id="${n}" aria-pressed="${id===m.id}">${markerHTML(m.id,54)}${esc(m.name)}</button>`).join('')}</div>
    ${hasSignature()?'':'<button class="secondary" data-go="studio" data-arg="onboarding">Make a free signature</button>'}
    <button class="primary" data-action="markerStudio">${icon('studio')} Open marker studio</button>`);
  assignSquare=valid?target:null;
}
function applyMarker(id){
  const {config,game}=book.current;
  if(assignSquare!==null && game.picks.includes(assignSquare)) config.markers[assignSquare]=id;
  else {
    config.next=id;
    for(const i of game.picks) config.markers[i]=id;
  }
  assignSquare=null;
  modal.close(); persist(); go('board'); coach.notify('equip'); toast('Square marker selected');
}
function partyMenu(){
  show('Game night',`<p>2–4 players take turns here. Each picks up to three unclaimed squares. Seat 1 earns XP and 5 practice credits per teammate.</p>
    <div class="names">${seatColors.map((color,i)=>`<label><b style="color:${color}">Seat ${i+1}</b><input maxlength="16" autocomplete="off" placeholder="${i<2?'Nickname':'Optional'}" value="${i===0?esc(club.name.slice(0,16)):i===1?'Guest':''}"></label>`).join('')}</div>
    <p id="partyNote" role="status">New quick game · No entry cost. Your current board stays in My boards.</p>
    <button class="primary" data-action="host">Start group game ${icon('next')}</button>`);
}
function startParty(){
  const names=[...modal.querySelectorAll('input')].map(el=>el.value.trim());
  const party=names[0]&&names[1]&&createParty(names.filter(Boolean));
  if(!party){
    $('#partyNote').textContent='Enter different nicknames in seats 1 and 2. Use letters, numbers, spaces, hyphens or underscores.';
    return;
  }
  useBoard(createSession(randomSeed(),book.current.game.match,null,0,null,party));
  recordActivity('group',boardKey(book.current.game));coach.notify('joined');
}
function matches(){
  show('Choose a matchup',`<p>Play a quick simulation. Unfinished games stay in My boards.</p><div class="matches">${teams.map(({home,away},i)=>`<button data-action="match" data-id="${i}">${crest(home)}<span>${home.city} ${home.name}<small>vs ${away.city} ${away.name}</small></span>${crest(away)}${icon('next')}</button>`).join('')}</div>
  <button class="primary" data-go="schedule">${icon('schedule')} 2026 weekly schedule</button>
  <button class="textbutton" data-go="active">Return to a saved board</button>`);
}
function useBoard(s){
  if(busy)return;
  cursor=0; resetFocus();selectBoard(book,s);seal(s);persist();go('board');
  if(!s.game.picks.length)coach.notify('pregame');
}
function newBoard(seed,match,rival=null){
  const f=getFixture(rival?.fixture);
  const same=all().find(s=>s.game.seed===seed&&s.game.match===match&&s.game.phase!=='final');
  const create=()=>useBoard(createSession(seed,match,f,0,rival));
  // An accepted challenge uses exactly the sender’s pick limit.
  if(!same || !progress(same))return create();
  if(!rival || same.game.phase==='playing'){
    useBoard(same);toast('Resumed your saved game.');return;
  }
  show('Same matchup',`<p>This challenge uses your current draw. Replace your unfinished picks with a fresh start?</p><button class="primary" data-action="accept">Start the challenge</button>`,create);
}
function onPlay(f){
  const found=all().find(s=>s.config.fixture===f.id);
  if(found && found.game.phase!=='final') {
    if (!found.game.picks.length && found.game.phase==='picking' && found.config.tier!==(f.tier||0))
      return useBoard(createSession(f.seed,f.match,f,f.tier,null,null,!!f.tier && getRewards().vip));
    useBoard(found);toast('Resumed your saved matchup');return;
  }
  if(found || alreadyPlayed(f)){
    show('Replay this game?',`<p>The same scores and digits will play again for free. The first result keeps its points and credits.</p>
      <button class="primary" data-action="accept">Replay for practice</button>
      ${found?'<button class="secondary" data-action="resume" data-id="'+all().indexOf(found)+'">View final board</button>':''}`,
      ()=>useBoard(createSession(f.seed,f.match,f)));
    return;
  }
  useBoard(createSession(f.seed,f.match,f,f.tier,null,null,!!f.tier && getRewards().vip));
}
function statement(s){
  if(!s.config.tier || s.game.phase!=='final')return null;
  return settle(s.game,terms(s.config.tier),[{picks:s.game.picks,vip:s.config.vip}],s.config.fill);
}
function render(){
  if(view!=='board')return;
  const s=book.current;
  main.innerHTML=boardHTML({...s,fixture:fixture(),auto:!!autoTimer,cursor,activeQuarter,pattern,regulation,statement:statement(s)});
}
function markerUsed(s,after=false){
  const tally=new Map();
  for (const i of s.game.picks){
    const id=s.config.markers[i];
    if(!id)continue;
    const stat=tally.get(id)||{squares:0,games:after?1:0,wins:0};
    if(after)stat.wins+=periodResults(s.game).filter(p=>p.hits[0].index===i).length;
    else stat.squares++;
    tally.set(id,stat);
  }
  for (const [id,stat] of tally)recordMarkerUse(id,stat);
}

function update(next,party=false){
  const s=book.current;
  const before=currentPicks();
  if(party)s.party=next;
  else {
    s.game=next;
    for(const i of before)if(!next.picks.includes(i))delete s.config.markers[i];
    for(const i of next.picks)s.config.markers[i] ||= s.config.next||getEquipped();
  }
  if(!before.length && currentPicks().length)coach.notify('first-pick');
  persist();render();playTone(currentPicks().length>before.length?570:320);
}
function pick(i){
  const {game,party}=book.current;
  cursor=i;
  if(game.phase!=='picking'){
    const n=game.quarters.findIndex(g=>g.index===i||g.regulation?.index===i);
    if(n!==-1){stopAuto();resetFocus();activeQuarter=n;regulation=game.quarters[n].regulation?.index===i;render();}
    toast(`Square ${label(i)} · Home ${game.homeDigits[i%10]} · Away ${game.awayDigits[Math.floor(i/10)]}`);
    return;
  }
  if(party){
    const next=partyToggle(party,i);
    if(next===party){toast(party.players.some(p=>p.picks.includes(i))?'Another player has this square.':'Remove a pick to make room.');return;}
    update(next,true);return;
  }
  const next=toggle(game,i);
  if(next===game){toast('Remove a pick to make room.');return;}
  update(next);
}
function review(){
  const s=book.current;
  if(!changing() || !s.config.tier) return lockIn();
  const rules=terms(s.config.tier);
  if(rules.vipOnly && !getRewards().vip){
    show('VIP practice board',`<p>Choose a free season pass first, or play a standard tier. No purchase is required.</p><button class="primary" data-go="season">View free passes</button>`);return;
  }
  const cost=s.config.tier*s.game.picks.length;
  const enough=readBank().cents>=cost*100;
  show('Confirm practice entry',`<p><strong>${info(s)}</strong> · ${s.game.picks.map(i=>'#'+label(i)).join(', ')}</p>
    ${receiptHTML(s)}
    <p>${s.game.picks.length} × ${s.config.tier} = <b>${cost} practice credits</b>. You have ${fmt(readBank().cents)}. Locking fixes these picks. Credits are free and have no cash value.</p>
    ${enough?`<button class="primary" data-action="accept">Lock for ${cost} credits</button>`:'<button class="primary" data-go="wallet">Free refill</button>'}
    <button class="textbutton" data-go="terms">Terms of play</button>`,lockIn);
}
async function lockIn(){
  const s=book.current;
  if(busy||!changing()||!currentPicks().length)return;
  if(s.party){
    s.party=partyNext(s.party);
    if(s.party.turn<s.party.players.length){
      cursor=0;persist();render();
      show('Pass the device',`<p>${esc(s.party.players[s.party.turn].name)}, choose your squares. Other players’ picks are marked with seat numbers.</p><button class="primary" data-action="ready">My turn ${icon('next')}</button>`);
      return;
    }
    s.game={...s.game,picks:[...s.party.players[0].picks]};
  }
  s.config.vip=getRewards().vip;
  if(s.config.tier){
    busy=true;
    try { await enter(s.game,s.config,info(s)); }
    catch(error){toast(error.message);return;}
    finally {busy=false;}
  }
  s.game=lock(s.game);
  markerUsed(s);persist();header();render();playTone(320,true);
  if(innerWidth<=760)window.scrollTo(0,0);
  toast('Digits revealed · Your picks are locked');
  coach.notify('locked');
}
function confetti(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(let i=0;i<40;i++){
    const bit=document.createElement('i');
    bit.className='confetti';
    bit.style.cssText=`left:${Math.random()*98}%;animation-delay:${Math.random()*.5}s;background:${['#ffca61','#8265d7','#ec6a40'][i%3]}`;
    document.body.append(bit);setTimeout(()=>bit.remove(),2400);
  }
}
async function settleFinal(s){
  const {game,config,party}=s;
  if(config.tier)await pay(game,config,statement(s),info(s));
  if(party && s.bonus)await awardBonus('party:'+boardKey(game),s.bonus,'Game night · '+party.players.length+' seats');
}
function finish(s){
  const {game,party,rival,calls,config}=s;
  s.award=recordGame(club,withFixture(s),rival,calls);
  s.earned=recordSeason(game,scheduled(s),{groupSize:party?.players.length||1,club,tier:config.tier});
  markerUsed(s,true);
  if(party && s.award)s.bonus=groupBonus(party.players.length);
  // Save and show the final before waiting on the cross-tab ledger lock.
  // An interrupted write can be completed exactly once after a reload.
  persist();render();
}
async function advanceQuarter(){
  const s=book.current;
  if(busy||s.game.phase!=='playing'||$('dialog[open]')||document.hidden||view!=='board')return;
  resetFocus();s.game=advance(s.game);
  const {game,party}=s;
  const last=game.quarters.at(-1), seat=party?.players.findIndex(p=>p.picks.includes(last.index))??-1;
  let note;
  if(game.phase==='final'){
    stopAuto();busy=true;
    try { finish(s);await settleFinal(s); }
    catch(error){note=error.message;}
    finally{busy=false;}
    header();
  }
  const regulationSeat=party?.players.findIndex(p=>p.picks.includes(last.regulation?.index))??-1;
  const won=last.hit||seat>=0||game.picks.includes(last.regulation?.index)||regulationSeat>=0;
  persist();render();playTone(won?520:280,won);
  toast(note||`${last.regulation?'Q4 #'+label(last.regulation.index)+' · OT':'Q'+game.quarters.length} · ${last.home} – ${last.away} · Square ${label(last.index)}${seat>=0?' · '+party.players[seat].name+' wins!':last.hit?' · You hit!':''}`);
  coach.notify(game.phase==='final'?'final':'quarter');
  if(won)confetti();
}
async function share(){
  const s=book.current;
  if(!s.game.picks.length || changing())return;
  const url=await shareGame(withFixture(s),club);
  show('Challenge a friend',`<p>The link includes your nickname and picks. Send it only to people you trust. Each player plays the same simulation independently.</p>
    <input readonly id="link" aria-label="Challenge link"><button class="primary" data-action="copy">Copy link ${icon('share')}</button>
    <button class="textbutton" data-go="host">Want a live group board? Host a room</button>`);
  $('#link').value=url; $('#link').select();
}
function openChallenge(){
  const r=readChallenge();
  history.replaceState(null,'',location.pathname+location.search);
  if(!r){toast('This challenge link is incomplete.');return;}
  const {home,away}=getFixture(r.fixture)||teams[r.match];
  show('Friend challenge',`<p><strong>${esc(r.name)}</strong> invited you to play ${home.name} vs ${away.name}. Choose your own squares to compare results on the same simulation.</p>
    <button class="primary" data-action="accept">Accept challenge ${icon('next')}</button>`,
    ()=>newBoard(r.seed,r.match,r));
}
function coachState(){
  const s=book.current, room=['room','host'].includes(view)?roomContext:null;
  const f=room?getFixture(room.fixture):fixture();
  const game=room?.game||(s.party && changing()?{...s.game,picks:currentPicks()}:s.game);
  return {view,club,game,...(room?.match||match()),rewards:getRewards(),week:f?.week,partySize:room?.count??s.party?.players.length??1,
    credits:readBank().cents/100,markerName:listMarkers().find(m=>m.id===getEquipped())?.name,
    roomsEnabled,pickLimit:room?(room.pickLimit??Math.min(room.cap || 5,room.players?.[room.me]?.vip?10:5)):(s.party?3:pickLimit(game)),tier:room?.rules?.tier??s.config.tier,rules:room?'community':'house',fill:room?.fill??s.config.fill,
    round:f?.round||'',vip:getRewards().vip,results:periodResults(game,f?.round)};
}
async function roomFinish(r){
  if(!r?.id||r.turn!==4||!r.bonus)return;
  const credited=await awardBonus('room:'+r.id,r.bonus,'Room huddle · '+r.count+' players');
  if(!credited.repeated){toast('+'+fmt(r.bonus)+' huddle credits');coach.notify('final');header();}
}
function go(next,arg,fromLink=false){
  if(!Object.hasOwn(routes,next)||next==='more'||busy)return;
  if(modal.open)modal.close();
  coach?.close();cleanup?.();cleanup=null;stopAuto();
  clearTimeout(toastTimer);$('#notice').textContent='';
  view=next;
  if(!fromLink && location.hash!=='#'+next)history.pushState(null,'','#'+next);
  header(); main.dataset.view=next;
  const s=book.current;
  const shared={view,club,go,toast,ask,onChange:header};
  if(next==='board')render();
  else if(next==='support'||next==='fantasy')cleanup=mountSupport(main,shared);
  else if(next==='arcade')cleanup=mountArcade(main,{best:club.best,onResult(id,score){
    const xp=recordArcade(club,id,score);
    const activity=recordActivity('arcade',id+':'+club[id]);
    if(activity.orange)awardBonus('arcade:'+Math.floor(Date.now()/86400000),1000,'First arcade round today','Arcade bonus').then(header);
    header();toast('Round complete · +'+xp+' XP'+(activity.orange?' · +10 practice credits':''));coach.notify('arcade');
  }});
  else if(next==='lounge'||next==='profile')cleanup=mountClub(main,{...shared,game:withFixture(s),teams,onPlay:newBoard,
    onShare:g=>recordActivity('share',boardKey(g)),
    extras:()=>extras({view,club,boards:visible(),rooms:roomSummary(),rewards:getRewards(),team:getFavorite(),balance:readBank().cents})});
  else if(['schedule','season','rewards'].includes(next))cleanup=mountSeason(main,{...shared,onPlay,active:active()});
  else if(['studio','locker'].includes(next)) {
    cleanup=mountStudio(main,{...shared,start:arg,vip:getRewards().vip,team:getFavorite(),getSound:()=>book.sound,
      onChange:(kind,id)=>{
        if(kind==='marker' && id)recordActivity('marker',id);
        const current=getEquipped();
        if(lastMarker!==current){
          lastMarker=current; delete s.config.next;
          if(changing()&&!s.party)for(const i of s.game.picks)s.config.markers[i]=current;
          persist();coach.notify('equip');
        }
        header();
      },select:arg==='select'?applyMarker:undefined});
  }
  else if(next==='host'||next==='room'){
    const invite=arg||roomInvite;
    if(next==='room')roomInvite=null;
    cleanup=mountCommunity(main,{...shared,game:s.game,teams,grid,invite,enabled:roomsEnabled,
      onFinish:roomFinish,onContext:r=>{
        const old=roomContext;
        roomContext=r;
        if(r && r.turn!==old?.turn && r.turn)coach.notify(r.turn===4?'final':'quarter');
        else if(r?.locked && !old?.locked)coach.notify('locked');
      },
      onEvent:(event,id)=>{recordActivity(event==='host'?'host':event==='share'?'share':'group',id);coach.notify(event);}});
  }
  else cleanup=mountGuide(main,{...shared,book,boards:visible(),show,statement,rooms:roomSummary(),resume:useBoard,header});
  window.scrollTo(0,0);
  main.focus({preventScroll:true});
}
function route(initial=false){
  const hash=location.hash;
  if(hash==='#main'){main.focus();return;}
  if(hash.startsWith('#challenge=')){
    if(initial)go('board',undefined,true);
    return openChallenge();
  }
  if(hash.startsWith('#room=')){
    roomInvite=parseInvite(hash);
    history.replaceState(null,'',location.pathname+location.search+'#room');
    go('room',undefined,true);
    if(!parseInvite(hash))toast('This invitation is incomplete.');
    return;
  }
  if(hash.startsWith('#locker='))return go('locker',undefined,true);
  if(/^#studio\/(signature|color|drawing|prompt|animated|gallery|house|onboarding)$/.test(hash))return go('studio',hash.slice(8),true);
  const legacy=new URLSearchParams(location.search).get('legacy');
  if(!hash && ['host','locker','verify','season'].includes(legacy)){
    history.replaceState(null,'',location.pathname+'#'+legacy);
    go(legacy,undefined,true);
    show('This link belongs to an earlier version',`<p>Old profiles, host settings and results are unavailable here. This page shows the current game on this device. For a private room, ask the host for a fresh invitation.</p><button class="primary" data-action="close">Open ${routes[legacy][1]}</button>`);
    return;
  }
  const page=hash.slice(1);
  go(Object.hasOwn(routes,page)&&page!=='more'?page:'board',undefined,true);
}

const actions={
  ...Object.fromEntries(['board','lounge','arcade','profile','locker','schedule','studio','verify','active','wallet'].map(v=>[v,()=>go(v)])),
  more:menu,help,matches,match:i=>useBoard(createSession(randomSeed(),i)),coach:()=>ask(),
  close:()=>modal.close(),accept:()=>{const fn=pending;pending=null;modal.close();fn?.();},
  sound:()=>{book.sound=!book.sound;header();persist();playTone();},
  resume:i=>useBoard(all()[i]),
  markers:()=>markerMenu(),one:i=>markerMenu(i),use:i=>applyMarker(listMarkers()[i].id),
  markerStudio:()=>go('studio','select'),
  rooms:()=>go(roomSummary().length?'room':'host'),
  party:partyMenu,host:startParty,ready:()=>{modal.close();window.scrollTo(0,0);},
  pick,lock:review,receipt:()=>show('Practice breakdown',receiptHTML(book.current,statement(book.current))),
  learn:()=>show('Read a winning score',example()),
  explain:()=>ask('coach101','17–13'),
  patterns:()=>ask('flags','How do Green points work?'),
  predict:i=>{
    const {game,calls}=book.current,n=game.quarters.length;
    const answer=['home','tie','away'][i];
    calls[n]=calls[n]===answer?null:answer;persist();render();
  },
  quick:()=>{
    const {game,party}=book.current;
    if(party)return update(partyQuick(party,game.seed),true);
    update(quickPick(game));
  },
  clear:()=>{
    const {game,party}=book.current;
    if(party)return update(partyClear(party),true);
    update({...game,picks:[]});
  },
  advance:()=>{stopAuto();advanceQuarter();},
  auto:()=>{
    if(autoTimer)stopAuto();
    else {autoTimer=setInterval(advanceQuarter,3100);advanceQuarter();}
    render();
  },
  replay:i=>{
    stopAuto();resetFocus();
    activeQuarter=Math.min(i,3);
    regulation=i===3&&!!book.current.game.quarters[3]?.regulation;
    render();
  },
  pattern:i=>{stopAuto();pattern=Object.keys(patterns)[i];render();},
  reg:()=>{regulation=true;render();},ot:()=>{regulation=false;render();},
  share,
  copy:async()=>{
    try{
      await navigator.clipboard.writeText($('#link').value);
      recordActivity('share',boardKey(book.current.game));
      modal.close();toast('Challenge link copied');
    }catch{$('#link').select();$('#modalTitle').textContent='Copy the selected link';}
  }
};
document.addEventListener('click',e=>{
  if(busy)return;
  const btn=e.target.closest('button[data-action],button[data-go],button[data-ask]');
  if(!btn)return;
  const {action,id,go:dest,ask:persona}=btn.dataset;
  if(dest)return go(dest,btn.dataset.arg);
  if(persona)return ask(persona,btn.dataset.question);
  if(!Object.hasOwn(actions,action))return;
  if(['matches','help','share'].includes(action)&&autoTimer){stopAuto();render();}
  actions[action](Number(id));
  if(e.detail===0 && !modal.open && !btn.isConnected){
    const next=btn.matches('.tile')?$('.tile[tabindex="0"]'):id!==undefined?
      $(`button[data-action="${action}"][data-id="${id}"]`):
      $(`button[data-action="${action}"]:not(:disabled)`)||$('.primary:not(:disabled)');
    next?.focus({preventScroll:true});
  }
});
main.addEventListener('keydown',e=>{
  if(!e.target.matches('.tile[data-action="pick"]'))return;
  const i=Number(e.target.dataset.id);
  const next={ArrowRight:i+1,ArrowLeft:i-1,ArrowDown:i+10,ArrowUp:i-10,Home:0,End:99}[e.key];
  if(next===undefined)return;
  e.preventDefault();
  cursor=Math.max(0,Math.min(99,next));
  e.target.tabIndex=-1;
  const tile=main.querySelector(`.tile[data-id="${cursor}"]`);
  tile.tabIndex=0;tile.focus();
});
window.addEventListener('hashchange',()=>route());
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&autoTimer){stopAuto();render();}
});
window.addEventListener('storage',e=>{
  if(e.key===null || e.key===storageKey && e.newValue===null){
    stopAuto();location.reload();return;
  }
  if(e.key===storageKey){
    const changed=syncBoards(book);
    if(changed==='erased'){location.reload();return;}
    if(changed){
      stopAuto();resetFocus();
      if(modal.open)modal.close();
      if(view==='board'){render();toast('This board was updated in another tab.');}
      if(view==='verify')go('verify');
      seal(book.current);
    }
    if(view==='active')go('active');
    header();
  }
  if(e.key==='football-squares.bank.v2')header();
  if(e.key==='football-squares.club.v1'){Object.assign(club,loadClub());header();}
});
coach=mountCoach($('#coach'),{getState:coachState,go,toast,ask});
seal(book.current);
persist();
route(true);
if(book.current.game.phase==='picking' && !currentPicks().length && view==='board')coach.notify('pregame');
if(book.current.game.phase==='final')settleFinal(book.current).then(header).catch(error=>toast(error.message));
