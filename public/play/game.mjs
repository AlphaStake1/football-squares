import { createParty, partyToggle, partyNext, partyClear, partyQuick } from './party.mjs';
import { challengeSession, weeklyRematch, prepareOpening, prepareQuarter } from './practice.mjs';
import { toggle, quickPick, pickLimit } from './engine.mjs';
import { icon, crest } from './art.mjs';
import { loadClub, recordRoomFinish, recordGame, recordArcade, mountClub, shareGame, readChallenge } from './club.mjs';
import { mountArcade } from './arcade.mjs';
import { mountSeries, seriesHelp } from './series-view.mjs';
import { seriesKey } from './series.mjs';
import { enableClubMenus } from './clubhouse-nav.mjs';
import { readPass } from './clubhouse-state.mjs';
import { mountStudio, hasSignature, getEquipped, listMarkers, markerHTML, recordMarkerUse } from './studio.mjs';
import { mountSeason, getFavorite, getFixture, getRewards, recordSeason, recordActivity } from './season.mjs';
import { readSeason, temporarySeason } from './season-rewards.mjs';
import { mountSupport } from './support.mjs';
import { mountCoach } from './coach.mjs';
import { boardHTML, grid, zoomBoard, teams, seatColors, label, matchupName, esc } from './board.mjs';
import { canChooseQuick, chooseQuick, isFriendly, recoverEntries, loadBoards, selectBoard, saveBoards, syncBoards, storageKey, createSession, switchTier, keyOf, scheduled, progress, randomSeed, boardKey } from './sessions.mjs';
import { periodResults, patterns } from './scoring.mjs';
import { terms, estimate, settle, fmt, tiers, groupBonus } from './pool.mjs';
import { readBank, enter, pay, alreadyPlayed, awardBonus } from './bank.mjs';
import { commitment, drawCommitment } from './proof.mjs';
import { mountGuide, receiptHTML, extras } from './guide.mjs';
import { openLesson } from './lesson.mjs';
import { buildDuel, duelChoices, duelResult } from './crew-duel.mjs';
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
const withFixture=s=>s.config.fixture?{...s.game,fixture:s.config.fixture,...(isFriendly(s)?{friendly:true}:{})}:s.game;
const changing=()=>book.current.game.phase==='picking';
const info=s=>matchupName(scheduled(s)||teams[s.game.match]);
let view='board', cursor=0, activeQuarter=-1, pattern='forward', regulation=false;
let cleanup, pending, toastTimer, autoTimer, audio, busy=false, roomInvite, assignSquare=null;
let coach, roomContext, lastMarker=getEquipped();
const active=()=>visible().filter(s=>!s.config.replay&&!isFriendly(s)).map(s=>({id:keyOf(s),picks:s.game.picks.length,phase:s.game.phase}));
const currentPicks=()=>book.current.party?.players[book.current.party.turn]?.picks||book.current.game.picks;
const routes={
  series:['board','Practice series'],
  clubhouse:['lounge','Clubhouse'],
  board:['board','Game board'], schedule:['schedule','Schedule'], locker:['locker','Locker'],
  lounge:['lounge','Lounge'], arcade:['arcade','Arcade'], more:['more','More'],
  studio:['studio','Marker studio'], season:['season','Season pass'], rewards:['cup','Rewards'],
  profile:['user','My profile'], host:['flag',roomsEnabled?'Host a board':'Host practice'], room:['lounge','Invite rooms'],
  active:['board','My boards'], wallet:['wallet','Practice wallet'], verify:['verify','Verify draw'],
  rules:['help','How to play'], support:['info','Support'], privacy:['lock','Privacy notice'], terms:['info','Terms of play'],
  collectibles:['studio','NFT guide'],fantasy:['cup','Fantasy football'],guides:['info','Game day guide'],
};
function toast(text) {
  clearTimeout(toastTimer);
  const live=$('#notice'), legend=main.querySelector('.field .legend');
  const rect=legend?.getBoundingClientRect();
  const inView=rect && rect.top>4 && rect.bottom<innerHeight-(innerWidth<=760?80:12);
  const inline=!!inView && text.length<=60;
  main.querySelector('.field-note')?.remove();
  live.classList.toggle('docked',inline);
  live.textContent=text;
  if(inline){
    // Reuse the legend space. Feedback never covers a pick or a lock button.
    const note=document.createElement('span');
    note.className='field-note';note.setAttribute('aria-hidden','true');
    note.textContent=text;legend.append(note);
  }
  toastTimer=setTimeout(()=>{
    main.querySelector('.field-note')?.remove();
    live.textContent='';live.classList.remove('docked');
  },inline?2400:3200);
}
function persist() {
  const saved=saveBoards(book);
  if(!saved)$('#storage').textContent='Session only · Storage unavailable';
  return saved;
}
function seal(s) {
  if(s.config.digest || !crypto.subtle || (s.game.version===3 && !s.game.draw.length))return;
  const {game,config}=s;
  const opening=game.version===3 ? drawCommitment(game,config.salt) : commitment(game.seed,game.match,config.salt);
  opening.then(d=>{
    if(config!==s.config)return;
    config.digest=d;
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
  const nav=['board','schedule','locker','lounge','arcade','more'];
  const selected=nav.includes(view)?view:['room','host','clubhouse'].includes(view)?'lounge':view==='studio'?'locker':'more';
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
// Clear share links, draft inputs and callbacks even after a browser Escape.
// A queued close from the previous dialog must leave a new one alone.
modal.addEventListener('close',()=>{
  if(modal.open)return;
  pending=null;
  modal.replaceChildren();
});
function ask(id,question) {
  if(modal.open)modal.close();
  if(autoTimer){stopAuto();render();}
  coach.open(id,question);
}
function menu(){
  const links = ids=>ids.map(id=>`<button data-go="${id}">${icon(routes[id][0])}${routes[id][1]}</button>`).join('');
  show('Club directory',`<div class="menu-list">
    <h3>Play & compete</h3><button data-action="duels">${icon('flag')} Beat the crew</button>${links(['schedule','active','season','rewards','host',...(roomsEnabled?['room']:[])])}
    <h3>Your clubhouse</h3>${links(['clubhouse','profile','wallet','studio','locker','verify','guides'])}
    <h3>Help & information</h3><button data-action="coach">${icon('user')}Meet the crew</button>
    ${links(['rules','support','privacy','terms','collectibles','fantasy'])}</div>`);
}
function help(){
  if(view==='series')return seriesHelp(show,Number(main.querySelector('.series-page')?.dataset.limit));
  const r=['host','room'].includes(view) ? roomContext : null;
  const s=book.current;
  const cap=r?.pickLimit??(r?Math.min(r.cap||5,r.players?.[r.me]?.vip?10:5):s.party?3:pickLimit(s.game));
  const pick=r?'Choose at least one square and tap Ready. Every guest needs one open spot.':
    s.party?'The first player chooses, then passes this device. Each seat needs a different square.':
      'Tap an open square or use Quick pick. Tap again to release it. Arrow keys move, Space selects.';
  const lock=r?(r.calls?'After lock, seal a call or pass before each quarter. The host plays when everyone has answered. Correct calls break ties on direct hits.':'At 100 confirmed player picks the room locks immediately. Otherwise the host locks the ready lineup at cutoff, then plays each quarter.'):
    s.config.tier?'Review the entry in practice credits. Confirm to lock your picks and show the digits.':
    s.party?'The draw starts when the last player locks in.':'Lock in to reveal the shuffled digits.';
  const extra=r?'Send a preset reaction before the final. Everyone gets 5 credits per teammate, up to 20, plus 10 each if all react.':
    s.party?'Compare direct hits in Standings. The first seat earns XP and 5 practice credits per teammate.':
      s.duel?'Each of you gets three picks. Direct hits decide the game. Predict at least one quarter to let correct calls break a tie.':
        'Predict which team adds more points in the next quarter for 10 XP. A fresh board earns 25 XP. Each direct hit adds 40 XP.';
  show('How to play',`<ol class="guide">
    <li><strong>Pick up to ${cap} ${cap===1?'square':'squares'}</strong>${pick} Hover to see a square’s number. On touchscreens, selected numbers appear in your picks.
    ${!r && (canChooseQuick(s) || s.game.quickFive)?'Quick Five allows up to five picks and gives both teams a stronger scoring chance late in Q2 and Q4. The digit shuffle stays the same.':''}</li>
    <li><strong>Lock in</strong>${lock} Home digits run across the top, away digits down the left.</li>
    <li><strong>Read the last digits</strong>At 17–13, find home 7 and away 3. Their intersection wins. A tie in Q4 gives regulation and overtime a winner each.</li>
    <li><strong>${r||s.party?'Play together':s.duel?'Face the crew':'Make a quarter call'}</strong>${extra}</li>
    </ol><p>All games are simulations. Credits and collectibles have no cash value.</p>
    <div class="row"><button class="secondary" data-action="learn">Try an example</button><button class="primary" data-action="close">Got it ${icon('check')}</button></div>
    <button class="textbutton" data-go="rules">Rules & scoring ${icon('next')}</button>`);
}
function markerMenu(target=null){
  if(!changing()||book.current.party)return;
  const {game,config}=book.current;
  const valid=game.picks.includes(target);
  const list=listMarkers(), id=valid?config.markers[target]:config.next||getEquipped();
  show(valid?'Marker for #'+label(target):'Choose a marker',`<p>${valid?'Only this pick will change.':'Choose a marker for all current and future picks on this board. Select a number first to change only that square.'}</p>
    ${game.picks.length?`<div class="options">${game.picks.map(i=>`<button data-action="one" data-id="${i}" aria-pressed="${target===i}">#${label(i)}</button>`).join('')}</div>`:''}
    <div class="choose-markers">${list.map((m,n)=>`<button data-action="use" data-id="${n}" aria-pressed="${id===m.id}">${markerHTML(m.id,54)}${esc(m.name)}</button>`).join('')}</div>
    ${hasSignature()?'':'<button class="secondary" data-go="studio" data-arg="onboarding">Make a free signature</button>'}
    <button class="primary" data-action="markerStudio">${icon('studio')} Open marker studio</button>`);
  assignSquare=valid?target:null;
}
function applyMarker(id){
  const {config,game}=book.current;
  if(!changing() || book.current.party || assignSquare!==null && !game.picks.includes(assignSquare)){
    assignSquare=null;
    go('board');
    toast('This board changed. Check your picks before choosing a marker.');
    return;
  }
  if(assignSquare!==null) config.markers[assignSquare]=id;
  else {
    config.next=id;
    for(const i of game.picks) config.markers[i]=id;
  }
  assignSquare=null;
  modal.close(); persist(); go('board'); coach.notify('equip'); toast('Square marker selected');
}
function startDuel(index){
  const opponent=buildDuel(index,randomSeed());
  if(!opponent)return;
  const session=createSession(randomSeed(),book.current.game.match);
  session.duel={id:opponent.id,nonce:opponent.nonce};
  useBoard(session);
  toast('You vs '+opponent.name+' · Pick up to three squares');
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
function useBoard(s,{fresh=false}={}){
  if(busy)return;
  cursor=0; resetFocus();main.querySelector('.large-grid .tiles')?.scrollTo(0,0);selectBoard(book,s,{fresh});seal(s);persist();go('board');
  if(!s.game.picks.length)coach.notify('pregame');
}
function newBoard(seed,match,rival=null,source=null){
  // Choose squares returns to the exact session including its party, entry,
  // rival and markers. A daily card has no phase and starts its own session.
  if(!rival && source?.phase)return useBoard(book.current);
  const candidate=rival ? challengeSession(rival,source) : createSession(seed,match);
  const slot=s=>keyOf(s).replace(/^replay:/,'');
  const related=all().filter(s=>slot(s)===slot(candidate));
  const same=related.find(s=>s.game.phase!=='final' && !!s.config.replay===!!candidate.config.replay);
  const create=()=>useBoard(candidate,{fresh:rival?.version===3 && !source});
  const finished=related.find(s=>s.game.phase==='final' && !s.config.replay);
  if(finished && finished.game.version!==candidate.game.version)candidate.config.replay=true;
  // Opening a completed challenge again cannot replace a live rematch.
  const pending=same||related.find(s=>s.game.phase!=='final' && s.config.replay);
  if(!pending || !progress(pending))return create();
  if(!rival || (pending.rival?.name===rival.name && String(pending.rival.picks)===String(rival.picks))){
    useBoard(pending);toast('Resumed your saved game.');return;
  }
  if(pending.game.phase==='playing' || pending.config.tier || pending.game.version!==candidate.game.version){
    show('This matchup is underway',`<p>Finish your saved board, then reopen the invitation from ${esc(rival.name)} to play a free rematch. Your first result keeps its rewards.</p>
      <button class="primary" data-action="resume" data-id="${esc(keyOf(pending))}">Resume saved board</button>
      <button class="secondary" data-action="close">Go back</button>`);
    return;
  }
  show('Same matchup',`<p>Replace your unfinished picks with a fresh start?</p><button class="primary" data-action="accept">Start the challenge</button>`,create);
}
function onPlay(f){
  const candidates=all().filter(s=>s.config.fixture===f.id && !isFriendly(s));
  const found=candidates.find(s=>s.game.phase!=='final') || candidates.find(s=>!s.config.replay) || candidates[0];
  if(found && found.game.phase!=='final') {
    if (!found.rival && !isReplay(found) && !found.game.picks.length && found.game.phase==='picking' && found.config.tier!==(f.tier||0))
      return useBoard(createSession(f.seed,f.match,f,f.tier,null,null,!!f.tier && getRewards().vip));
    useBoard(found);toast('Resumed your saved matchup');return;
  }
  if(found || alreadyPlayed(f) || readSeason().games.some(g=>g.id===f.id)){
    const original=found?.game||club.history.find(g=>g.fixture===f.id&&!g.friendly);
    const detail=original?'The same scores and digits will play again for free.':'The original draw has left your recent history. Play a new practice draw for free.';
    show('Replay this game?',`<p>${detail} The first result keeps its points and credits.</p>
      <button class="primary" data-action="accept">Replay for practice</button>
      ${found?'<button class="secondary" data-action="resume" data-id="'+esc(keyOf(found))+'">View final board</button>':''}`,
      ()=>useBoard(weeklyRematch(f,original)));
    return;
  }
  useBoard(createSession(f.seed,f.match,f,f.tier,null,null,!!f.tier && getRewards().vip));
}
function isReplay(s) {
  return !!s.config.replay || !!s.config.fixture && !isFriendly(s) && (alreadyPlayed(s.game) || readSeason().games.some(g=>g.id===s.config.fixture));
}
function setFormat(limit){
  const s=book.current;
  if(!canChooseQuick(s) || limit===pickLimit(s.game))return;
  const next=chooseQuick(s,limit);
  if(!next){toast('Keep up to three picks to switch back.');return;}
  book.current=next;
  persist();render();
  main.querySelector('[data-action="format"][aria-pressed="true"]')?.focus({preventScroll:true});
  toast(limit===5?'Quick Five · Up to 5 picks · Late push in Q2 and Q4':'Classic · Up to 3 picks');
}
function chooseTier(){
  const s=book.current;
  if(!changing() || !fixture() || s.rival || isReplay(s))return;
  const vip=getRewards().vip;
  const count=s.game.picks.length;
  const choices=[0,...tiers].map(tier=>{
    const next=switchTier(s,tier,vip);
    const active=tier===s.config.tier && next?.game.limit===s.game.limit;
    const detail=!next?(tier?'VIP only':'5 max'):active?'Current':next.game.limit+' picks';
    return `<button data-action="setTier" data-id="${tier}" aria-pressed="${active}" ${!next||active?'disabled':''}>
      <b>${tier?fmt(tier*100)+' cr':'Free'}</b><small>${detail}</small></button>`;
  }).join('');
  show('Change this board’s tier',`<p>Choose the practice credits per square. This keeps your picks and markers. You’ll review the total before locking a credit board.</p>
    <div class="entry-tiers">${choices}</div>
    ${count>5?'<p>To switch to Free, remove picks until you have five or fewer.</p>':''}
    ${!vip?'<button class="textbutton" data-go="season">Get VIP with a free season pass</button>':''}
    <button class="secondary" data-action="close">Keep this tier</button>`);
}
function setTier(tier){
  const s=book.current;
  if(isReplay(s))return;
  const next=switchTier(s,tier,getRewards().vip);
  if(!next)return;
  modal.close();book.current=next;seal(next);persist();render();
  $('[data-action="tiers"]')?.focus({preventScroll:true});
  toast(tier?`${tier} practice credits per square · Up to ${next.game.limit} picks`:'Free board · Up to 5 picks');
}
function statement(s){
  if(!s.config.tier || s.game.phase!=='final')return null;
  return settle(s.game,terms(s.config.tier),[{picks:s.game.picks,vip:s.config.vip}],s.config.fill);
}
function render(){
  if(view!=='board')return;
  const s=book.current;
  const previous=main.querySelector('.large-grid .tiles');
  const x=previous?.scrollLeft||0, y=previous?.scrollTop||0;
  main.innerHTML=boardHTML({...s,roomsEnabled,replay:!!s.config.replay || changing() && isReplay(s),fixture:fixture(),auto:!!autoTimer,cursor,activeQuarter,pattern,regulation,statement:statement(s)});
  const tiles=main.querySelector('.large-grid .tiles');
  if(tiles)tiles.scrollTo(x,y);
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
    ${!enough?'<button class="secondary" data-action="tiers">Change tier</button>':''}
    <button class="textbutton" data-go="terms">Terms of play</button>`,lockIn);
}
// Hold one short, origin-local lock across the state check, awaited checksum
// and save. The ledger uses a different lock. A stale tab never plays a second
// quarter in response to a button pressed for the previous turn.
async function takeTurn(s, play){
  if(busy)return;
  busy=true;
  main.setAttribute('aria-busy','true');
  const run=async()=>{
    const changed=syncBoards(book);
    if(changed==='erased'){location.reload();return;}
    if(changed || book.current!==s){
      stopAuto();resetFocus();render();toast('This board changed in another tab. Check it before playing.');
      return;
    }
    await play();
  };
  try {
    if(navigator.locks?.request)await navigator.locks.request(storageKey,run);
    else await run();
  } catch {
    stopAuto();render();toast('Play paused. Check your secure browser connection and retry.');
  } finally {main.removeAttribute('aria-busy');busy=false;}
}
async function lockIn(){
  const s=book.current;
  if(busy||!changing()||!currentPicks().length)return;
  await takeTurn(s,async()=>{
    const party=s.party && partyNext(s.party);
    if(party && party.turn<party.players.length){
      s.party=party;
      cursor=0;persist();render();
      show('Pass the device',`<p>${esc(party.players[party.turn].name)}, choose your squares. Other players’ picks are marked with seat numbers.</p><button class="primary" data-action="ready">My turn ${icon('next')}</button>`);
      return;
    }
    const draft=party?{...s,game:{...s.game,picks:[...party.players[0].picks]}}:s;
    const opened=await prepareOpening(draft,getRewards().vip);
    if(book.current!==s)return;
    if(s.config.tier){
      try { await enter(opened.game,opened.config,info(s)); }
      catch(error){
        if(recoverEntries(book,readBank(),club.history)){persist();render();toast('Your previous entry is restored. Check My boards.');}
        else if(error.code?.startsWith('WALLET_')){
          show('Entry paused',`<p>Your browser could not save the practice entry. No new credits were used. Free up browser storage and retry or switch this board to Free.</p>
            <button class="primary" data-action="tiers">Change tier</button>
            <button class="secondary" data-action="close">Keep my picks</button>`);
        } else toast(error.message);
        return;
      }
      if(book.current!==s){recoverEntries(book,readBank(),club.history);persist();render();return;}
    }
    Object.assign(s,opened,{party});
    if(!s.config.replay)markerUsed(s);
    persist();header();render();playTone(320,true);
    if(innerWidth<=760)window.scrollTo(0,0);
    toast('Digits revealed · Your picks are locked');
    coach.notify('locked');
  });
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
async function settleFinal(s,saved=true){
  const {game,config,party}=s;
  if(config.tier)await pay(game,config,statement(s),info(s),saved?undefined:s);
  if(party && s.bonus)await awardBonus('party:'+boardKey(game),s.bonus,'Game night · '+party.players.length+' seats');
}
function finish(s){
  const {game,party,rival,calls,config}=s;
  s.award=recordGame(club,withFixture(s),rival,calls,s.duel?duelResult(s.duel,game,calls):undefined,{replay:!!config.replay});
  if(!config.replay){
    if(!isFriendly(s))s.earned=recordSeason(game,scheduled(s),{groupSize:party?.players.length||1,club,tier:config.tier});
    markerUsed(s,true);
  }
  if(party && s.award)s.bonus=groupBonus(party.players.length);
  // Save and show the final before waiting on the cross-tab ledger lock.
  // An interrupted write can be completed exactly once after a reload.
  const saved=persist();render();
  return saved;
}
async function advanceQuarter(){
  const s=book.current;
  if(busy||s.game.phase!=='playing'||$('dialog[open]')||document.hidden||view!=='board')return;
  await takeTurn(s,async()=>{
    const result=await prepareQuarter(s);
    if(book.current!==s)return;
    Object.assign(s,result);resetFocus();
    const {game,party}=s;
    const last=game.quarters.at(-1), seat=party?.players.findIndex(p=>p.picks.includes(last.index))??-1;
    let note;
    if(game.phase==='final'){
      stopAuto();
      const saved=finish(s);
      try { await settleFinal(s,saved); }
      catch(error){note=error.message;}
      header();
    }
    const regulationSeat=party?.players.findIndex(p=>p.picks.includes(last.regulation?.index))??-1;
    const won=last.hit||seat>=0||game.picks.includes(last.regulation?.index)||regulationSeat>=0;
    persist();render();playTone(won?520:280,won);
    toast(note||`${last.regulation?'Q4 #'+label(last.regulation.index)+' · OT':'Q'+game.quarters.length} · ${last.home} – ${last.away} · Square ${label(last.index)}${seat>=0?' · '+party.players[seat].name+' wins!':last.hit?' · You hit!':''}`);
    coach.notify(game.phase==='final'?'final':'quarter');
    if(won)confetti();
  });
}
async function share(){
  const s=book.current;
  if(!s.game.picks.length || changing())return;
  const url=await shareGame(withFixture(s),club);
  show('Challenge a friend',`<p>The link includes your nickname and picks. Send it only to people you trust. ${s.game.version===3 || s.game.phase!=='final'?'Both sets of picks play on a fresh draw on your friend’s device.':'This completed legacy game shares its original draw.'}</p>
    <input readonly id="link" aria-label="Challenge link"><button class="primary" data-action="copy">Copy link ${icon('share')}</button>
    ${roomsEnabled?'<button class="secondary" data-action="friend">Host a private two-player board</button><button class="textbutton" data-go="host">Set up a group room</button>':'<button class="textbutton" data-action="party">Play on one device</button>'}`);
  $('#link').value=url; $('#link').select();
}
function openChallenge(){
  const r=readChallenge();
  history.replaceState(null,'',location.pathname+location.search);
  if(!r){toast('This challenge link is incomplete.');return;}
  const {home,away}=getFixture(r.fixture)||teams[r.match];
  show('Friend challenge',`<p><strong>${esc(r.name)}</strong> invited you to play ${home.name} vs ${away.name}. ${r.quickFive?'Quick Five gives both players up to five picks and a late push in Q2 and Q4. Both sets play on a fresh draw here.':r.version===3?'Choose your squares. Both sets play on a fresh draw here.':'Legacy draw · Your picks replay the original simulation.'}</p>
    <button class="primary" data-action="accept">Accept challenge ${icon('next')}</button>`,
    ()=>newBoard(r.seed,r.match,r));
}
function coachState(){
  const s=book.current, room=['room','host'].includes(view)?roomContext:null;
  const f=room?getFixture(room.fixture):fixture();
  const game=room?.game||(s.party && changing()?{...s.game,picks:currentPicks()}:s.game);
  return {view,club,game,...(room?.match||match()),rewards:getRewards(),week:f?.week,partySize:room?.count??s.party?.players.length??1,
    duel:!room && s.duel ? duelResult(s.duel,game,s.calls) : null,
    credits:readBank().cents/100,markerName:listMarkers().find(m=>m.id===getEquipped())?.name,
    roomsEnabled,roomCalls:room?.calls===true,pickLimit:room?(room.pickLimit??Math.min(room.cap || 5,room.players?.[room.me]?.vip?10:5)):(s.party?3:pickLimit(game)),tier:room?.rules?.tier??s.config.tier,rules:room?'community':'house',fill:room?.fill??s.config.fill,
    round:f?.round||'',vip:getRewards().vip,results:periodResults(game,f?.round)};
}
function rewardRoom(r){
  const mine=r.players[r.me];
  if(!mine || mine.left || r.turn!==4)return;
  // The room draw has its own random seed, distinct from a scheduled game.
  // The season journal records scores and the pick count, never the seat key.
  const xp=recordRoomFinish(club,r);
  if(xp && mine.marker){
    const wins=periodResults(r).filter(p=>mine.picks.includes(p.hits[0].index)).length;
    recordMarkerUse(mine.marker,{squares:mine.picks.length,games:1,wins});
  }
  recordSeason({seed:r.seed,match:r.match,phase:'final',picks:mine.picks,
    homeDigits:r.homeDigits,awayDigits:r.awayDigits,quarters:r.quarters},null,{groupSize:r.count});
  if(temporarySeason())$('#storage').textContent='Season points in this tab only · Storage unavailable';
  return xp;
}
async function roomFinish(r,current){
  if(!r?.id||r.turn!==4||!r.bonus)return;
  const credited=await awardBonus('room:'+r.id,r.bonus,'Room huddle · '+r.count+' players','Huddle bonus',current);
  if(current && !current())return;
  const xp=rewardRoom(r);
  if(!credited.repeated || xp){
    toast(['+'+fmt(r.bonus)+' huddle credits',xp?'+'+xp+' XP':''].filter(Boolean).join(' · '));
    coach.notify('final');header();
  }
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
  const shared={view,club,go,toast,ask,roomsEnabled,onChange:header};
  if(next==='board'){
    if(changing() && s.config.tier && s.game.limit===5 && getRewards().vip){
      const upgrade=switchTier(s,s.config.tier,true);
      if(upgrade){book.current=upgrade;seal(upgrade);persist();}
    }
    render();
  }
  else if(next==='support'||next==='fantasy')cleanup=mountSupport(main,shared);
  else if(next==='arcade')cleanup=mountArcade(main,{best:club.best,onResult(id,score){
    const xp=recordArcade(club,id,score);
    const activity=recordActivity('arcade',id+':'+club[id]);
    if(activity.orange)awardBonus('arcade:'+Math.floor(Date.now()/86400000),1000,'First arcade round today','Arcade bonus').then(header);
    header();toast('Round complete · +'+xp+' XP'+(activity.orange?' · +10 practice credits':''));coach.notify('arcade');
  }});
  else if(next==='lounge'||next==='profile')cleanup=mountClub(main,{...shared,game:()=>withFixture(book.current),teams,onPlay:newBoard,onHost:preset=>go('host',preset),
    onShare:g=>recordActivity('share',boardKey(g)),
    extras:()=>extras({view,club,boards:visible(),rooms:roomSummary(),roomsEnabled,rewards:getRewards(),team:getFavorite(),balance:readBank().cents})});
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
      },select:arg==='select'?applyMarker:undefined,allPicks:assignSquare===null});
  }
  else if(next==='series')cleanup=mountSeries(main,{arg,toast,show});
  else if(next==='clubhouse'){
    let disposed=false,unmount;
    cleanup=()=>{disposed=true;unmount?.();};
    main.innerHTML='<p role="status">Opening clubhouse…</p>';
    import('./clubhouse.mjs').then(({mountHouse})=>{
      if(!disposed)unmount=mountHouse(main,{pass:arg,toast,liveEnabled:roomsEnabled});
    }).catch(()=>{
      if(!disposed)main.innerHTML='<p role="alert">Couldn’t open the clubhouse. Check your connection and reload.</p><button data-go="lounge">Back to lounge</button>';
    });
  }
  else if(next==='host'||next==='room'){
    const preset=next==='host' && typeof arg==='object' ? arg : null;
    const invite=next==='room' ? arg||roomInvite : null;
    if(next==='room')roomInvite=null;
    cleanup=mountCommunity(main,{...shared,game:s.game,teams,grid,invite,preset,enabled:roomsEnabled,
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
  if(hash.startsWith('#join-club=')){
    const join=hash.slice('#join-club='.length);
    history.replaceState(null,'',location.pathname+'#clubhouse');
    return go('clubhouse',{join},true);
  }
  if(hash.startsWith('#clubhouse=')){
    const code=hash.slice('#clubhouse='.length);
    if(readPass(code))return go('clubhouse',code,true);
    history.replaceState(null,'',location.pathname+'#clubhouse');
    go('clubhouse',undefined,true);
    toast('That flag link is incomplete. Showing your saved selection.');
    return;
  }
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
  duels:()=>show('Beat the crew',duelChoices()),duel:startDuel,
  zoom:()=>zoomBoard(main),more:menu,help,matches,match:i=>useBoard(createSession(randomSeed(),i)),coach:()=>ask(),
  close:()=>modal.close(),accept:()=>{const fn=pending;pending=null;modal.close();return fn?.();},
  sound:()=>{book.sound=!book.sound;header();persist();playTone();},
  resume:(_,id)=>{
    const item=all().find(s=>keyOf(s)===id);
    if(item)useBoard(item);
    else {modal.close();go('active');toast('This game changed in another tab.');}
  },
  markers:()=>markerMenu(),one:i=>markerMenu(i),use:i=>applyMarker(listMarkers()[i].id),
  markerStudio:()=>go('studio','select'),
  friend:()=>roomsEnabled && go('host',{kind:'friend',match:book.current.game.match,fixture:book.current.config.fixture}),
  rooms:()=>go(roomSummary().length?'room':'host'),
  party:partyMenu,host:startParty,ready:()=>{modal.close();window.scrollTo(0,0);},
  format:setFormat,tiers:chooseTier,setTier,pick,lock:review,receipt:()=>show('Practice breakdown',receiptHTML(book.current,statement(book.current))),
  learn:()=>openLesson(show,modal),
  explain:()=>ask('coach101','17–13'),
  patterns:()=>ask('flags','How do Green points work?'),
  predict:i=>{
    const {game,calls}=book.current,n=game.quarters.length;
    const answer=['home','tie','away'][i];
    calls[n]=calls[n]===answer?null:answer;persist();render();
  },
  quick:()=>{
    const {game,party}=book.current;
    if(party)return update(partyQuick(party,game.version===3?randomSeed():game.seed),true);
    update(quickPick(game));
  },
  clear:()=>{
    const {game,party}=book.current;
    if(party)return update(partyClear(party),true);
    update({...game,picks:[]});
  },
  advance:()=>{stopAuto();return advanceQuarter();},
  auto:()=>{
    if(autoTimer){stopAuto();render();return;}
    autoTimer=setInterval(async()=>{
      const focused=document.activeElement?.dataset.action==='auto';
      await advanceQuarter();
      if(focused && view==='board' && document.activeElement===document.body)focusControl('auto');
    },3100);
    return advanceQuarter();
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
function focusControl(action,id,tile=false){
  const target=tile?$('.tile[tabindex="0"]'):
    main.querySelector(`button[data-action="${action}"]${id===undefined?'':'[data-id="'+CSS.escape(id)+'"]'}:not(:disabled)`) ||
    main.querySelector('.ticket .primary:not(:disabled)') || main.querySelector('.primary:not(:disabled)');
  if(!target)return;
  target.focus({preventScroll:true});
  const rect=target.getBoundingClientRect(),nav=$('.nav nav');
  const end=getComputedStyle(nav).position==='fixed'?nav.getBoundingClientRect().top:innerHeight;
  if(rect.top<6 || rect.bottom>end-6)target.scrollIntoView({block:'center',inline:'nearest'});
}
enableClubMenus();
document.addEventListener('click',async e=>{
  if(busy)return;
  const option=e.target.closest('.ch-door [data-house-option]');
  if(option)return go('clubhouse',option.dataset.houseOption);
  const btn=e.target.closest('button[data-action],button[data-go],button[data-ask]');
  if(!btn)return;
  const {action,id,go:dest,ask:persona}=btn.dataset;
  if(dest)return go(dest,btn.dataset.arg);
  if(persona)return ask(persona,btn.dataset.question);
  if(!Object.hasOwn(actions,action))return;
  if(['matches','help','share'].includes(action)&&autoTimer){stopAuto();render();}
  const origin=view;
  await actions[action](Number(id),id);
  if(e.detail===0 && view===origin && !modal.open && !btn.getClientRects().length &&
    (document.activeElement===document.body || document.activeElement===btn)){
    focusControl(action,id,btn.matches('.tile'));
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
  if(e.key===seriesKey&&view==='active')go('active');
  if(e.key==='football-squares.bank.v2')header();
  if(e.key==='football-squares.club.v1'){Object.assign(club,loadClub());header();}
});
coach=mountCoach($('#coach'),{getState:coachState,go,toast,ask});
// A reload might interrupt a credit entry or a final before the second
// storage write. Pending receipts are recoverable even on non-current boards.
const journal=readBank();
const restored=recoverEntries(book,journal,club.history);
seal(book.current);
persist();
route(true);
if(restored)toast('Restored a saved result or entry. Check My boards.');
if(book.current.game.phase==='picking' && !currentPicks().length && view==='board')coach.notify('pregame');
for(const s of all()){
  const id=boardKey(s.game);
  if(s.game.phase==='final' && ((s.config.tier && journal.tickets['entry:'+id]) ||
    (s.party && s.bonus && !journal.seen.includes('bonus:party:'+id))))
    settleFinal(s).then(header).catch(error=>toast(error.message));
}
