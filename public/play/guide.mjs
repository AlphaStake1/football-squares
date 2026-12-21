import { icon } from './art.mjs';
import { clubhousePicker } from './clubhouse-nav.mjs';
import { houseStore } from './clubhouse-state.mjs';
import { getRewards, getFavorite } from './season.mjs';
import { label, matchupName, teams, esc } from './board.mjs';
import { fmt, estimate, terms } from './pool.mjs';
import { readBank, refill } from './bank.mjs';
import { scheduled, keyOf, progress, storageKey } from './sessions.mjs';
import { restoreGame } from './engine.mjs';
import { verifyDraw } from './proof.mjs';
import { markerHTML, getEquipped, hasSignature } from './studio.mjs';
import { notice } from './notices.mjs';
import { walletPicker } from './wallet.mjs';
import { catalog } from './catalog.mjs';
import { coachRoster } from './coach.mjs';
import { seriesStore } from './series.mjs';
import { seriesSummary, squareSummary } from './series-view.mjs';
import { duelCard, duelResult } from './crew-duel.mjs';

const title=s=>matchupName(scheduled(s)||teams[s.game.match]);
const link=(key,name,style='secondary')=>`<button class="${style}" data-go="${key}">${name}</button>`;
const actions=(...items)=>`<div class="guide-actions">${items.join('')}</div>`;
const box=(title,content)=>`<section class="surface panel"><h2>${title}</h2>${content}</section>`;
const facts=values=>`<dl class="gd-facts">${values.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const stats=values=>`<div class="gd-stats">${values.map(([k,v])=>`<div><strong>${v}</strong><span>${k}</span></div>`).join('')}</div>`;
const hero=(tag,heading,copy,img,buttons)=>`<div class="gd-hero">
  <div><span class="eyebrow">${tag}</span><h1>${heading}</h1><p>${copy}</p>${buttons}</div><img src="media/${img}.webp" alt=""></div>`;

export function receiptHTML(s,receipt=null) {
  const {tier,fill,vip}=s.config;
  if (!tier) return '<p>This board is free. It has no entry or prize allocation.</p>';
  const rules=terms(tier), amounts=estimate(rules,fill);
  return `<p>House board · ${fill} occupied, including ${fill-s.game.picks.length} simulated crowd squares. ${100-fill} house squares. Minimum ${rules.min}.</p>
    ${facts([['Entries',fmt(amounts.paid)+' cr'],['House top-up',fmt(amounts.guarantee)+' cr'],['Pool after '+rules.house+'% allocation',fmt(amounts.playerPool)+' cr']])}
    <p>The quarters split the pool 15%, 25%, 15% and 45%. Overtime halves the last share. The house keeps unclaimed hits. ${(s.game.phase==='picking'?getRewards().vip:vip)?'Your VIP pass adds 5% to direct hits.':'Only direct hits pay practice credits.'}</p>
    ${receipt?`<h3>Final receipt</h3>${facts(receipt.lines.map(l=>[l.period+' · #'+label(l.index)+' · '+(!l.winner?'House':l.winner.crowd?'Crowd':'You'), fmt(l.winner?l.total:l.base)+' cr']))}
    ${facts([['House after bonuses',fmt(receipt.house)+' cr'],['Crowd prizes',fmt(receipt.crowd)+' cr'],['Your total',fmt(receipt.totals[0])+' cr'],['After entry',fmt(receipt.totals[0]-s.game.picks.length*tier*100)+' cr']])}`:''}`;
}

export function extras({view,club,boards,rooms,roomsEnabled,rewards,team,balance}){
  const ongoing=boards.filter(s=>s.game.phase!=='final');
  const slots=rooms.map(r=>`<button class="gd-room" data-go="room" data-arg="${esc(r.id)}">${icon('lounge')} ${esc(r.title)} · ${r.isHost?'Hosting':'Guest'} ${icon('arrow')}</button>`).join('');
  if(view==='lounge')return `<div class="club-span gd-social">
    <section class="gd-social-invite">${roomsEnabled?`<span class="eyebrow">Invite only · Up to 20 players</span>
      <h2>Bring the whole crew.</h2><p>Share one board, cheer each other on and earn up to 30 extra practice credits apiece. Rooms last up to 24 hours. Join before kickoff.</p>
      ${actions(link('host','Host a board','primary'),link('room','Join a room'))}`:
      `<span class="eyebrow">Host practice</span><h2>Plan a game night.</h2><p>Try the board calculator or learn to host. Invite rooms require the Netlify game or the local server.</p>
      ${actions(link('host','Practice hosting','primary'))}`}
      <img src="media/crew-phil.webp" alt="OC Phil"></section>
    <section class="surface panel ch-door"><div><span class="eyebrow">No squares needed</span><h2>Visit a clubhouse</h2>
      <p>Open a leader’s invitation to share one flag. Choose a club you follow or try a sample on this device.</p>
      ${clubhousePicker()}
      ${actions(link('clubhouse','Open clubhouse','primary'))}</div>
      <img src="media/crew-dali.webp" alt="Dali Palette"></section>
    <section class="surface panel"><h2>Game night</h2><p>2–4 players on this device. Take turns picking and play all four quarters together.</p>
      ${actions('<button class="secondary" data-action="party">Pass the device</button>')}
      ${slots}</section></div>${duelCard()}`;
  const rate=club.boards?Math.round(100*club.hits/(club.periods||club.boards*4)):0;
  return `<section class="club-card club-span">
    <div class="club-row"><h2>Your season</h2>${link('active',ongoing.length+' active boards '+icon('arrow',14),'textbutton')}</div>
    ${stats([['Hit rate',rate+'%'],['Credits',fmt(balance)],['Blue',rewards.blue],['Orange',rewards.orange],['Green',rewards.green]])}
    <div class="club-row"><div class="gd-player-pick">${markerHTML(getEquipped(),42)}<strong>${team?.name||'Pick a favorite city'} · ${rewards.vip?'VIP':'Standard'}</strong></div>
    ${actions(link('schedule','Favorite team'),hasSignature()?'':'<button class="secondary" data-go="studio" data-arg="onboarding">Free signature</button>',link('locker','Locker'),link('rewards','Rewards'),link('privacy','Data controls'))}</div></section>`;
}

function activeList(boards,filter='all') {
  const match=s=>({all:true,playing:s.game.phase!=='final',free:!s.config.tier,credit:!!s.config.tier,done:s.game.phase==='final'})[filter];
  return boards.map((s,i)=>{
    if(!match(s))return '';
    const f=scheduled(s), q=s.game.quarters.at(-1);
    const duel=s.duel?duelResult(s.duel,s.game,s.calls):null;
    return `<div class="gd-game"><div><span class="eyebrow">${f?(s.config.friendly?'Friend · ':'')+'Week '+f.week:s.party?'Game night':duel?'Solo vs '+esc(duel.name):s.game.quickFive?'Quick Five':'Quick play'} · ${s.config.tier?s.config.tier+' cr each':s.config.replay?'Free replay':'Free'}</span>
      <h3>${title(s)}</h3><p>${s.game.phase==='final'?'Final':q?'Q'+s.game.quarters.length:s.game.phase==='playing'?'Kickoff':'Picking'}${q?' · '+q.home+'–'+q.away:''} · ${s.game.picks.length} picks${duel?.winner?' · '+({you:'You won',opponent:'Rival won',tie:'Tied'}[duel.winner]):''}</p>${s.party?'':squareSummary(s.game)}</div>
      <button class="secondary" data-resume="${i}">${s.game.phase==='final'?'Review':'Resume'} ${icon('next')}</button></div>`;
  }).join('')||'<p>No boards in this view yet. Pick a matchup or head to the lounge.</p>';
}
function dashboard(boards,rooms){
  const series=seriesStore.read().slots.filter(Boolean);
  return `<span class="eyebrow">On this device</span><h1>My boards</h1>
    ${actions(link('schedule','Find a game','primary'),link('season','Season standings'),link('lounge','Lounge'))}
    ${series.length?seriesSummary(series):''}
    ${box('Saved boards',`<p>Switch between unfinished games and the 12 most recent finals. Revealed pairs read home / away.</p>
      <div class="options">${[['all','All'],['playing','Active'],['free','Free'],['credit','Credit'],['done','Final']].map(([key,name])=>`<button data-list="${key}" aria-pressed="${key==='all'}">${name}</button>`).join('')}</div><div data-board-list>${activeList(boards)}</div>`)}
    ${series.length?'':seriesSummary(series)}
    ${rooms.length?box('My rooms',rooms.map(r=>`<button class="gd-room" data-go="room" data-arg="${esc(r.id)}">${esc(r.title)} · ${r.isHost?'Host':'Guest'} ${icon('arrow')}</button>`).join('')):''}`;
}
const hexValue=(value,size)=>typeof value==='string' && value.length===size && /^[a-f0-9]+$/.test(value);
function proof(s){
  const {game,config}=s, done=game.phase==='final', picking=game.phase==='picking';
  const v3=game.version===3, replay=v3 && config.replay===true && Array.isArray(config.replayDraw);
  const badge=!v3?'Legacy draw · V2':replay?'Saved draw rematch · V3':'Local practice draw · V3';
  const how=!v3?
    'This legacy board uses one seed and matchup to reproduce both the digits and the scores. Its results can be calculated in advance.':
    replay?'This free rematch reuses the digits and scores of a completed board. You can try other picks against that saved draw.':
    'Your public practice ID identifies this board. It does not determine the result. Locking your picks draws the digits for both edges. Each quarter uses a new independent draw after you make or skip your call.';
  const summary=v3?[['Public practice ID',game.seed],['Pick limit',game.limit??3]]:[];
  if(game.quickFive)summary.push(['Format','Quick Five']);
  if(!picking){
    if(!v3 && done)summary.push(['Legacy seed',game.seed]);
    summary.push(['Match index',game.match],['Home digits',game.homeDigits.join(' ')],['Away digits',game.awayDigits.join(' ')]);
  }
  const fingerprint=v3 && picking?
    `<p>${replay?'Lock your picks to replay the saved draw.':'No draw exists yet. Lock your picks to see the opening fingerprint.'}</p>`:
    `<span class="eyebrow">${v3?'Opening fingerprint':'Legacy fingerprint'}</span><code data-digest>${hexValue(config.digest,64)?config.digest:done?'Unavailable':'Preparing fingerprint…'}</code>`;
  const details=done?`
    ${v3?`<span class="eyebrow">Final receipt</span><code data-receipt>${hexValue(config.receipt,64)?config.receipt:'Unavailable'}</code>`:''}
    <details><summary>View replay values</summary>
      <span class="eyebrow">Salt</span><code>${hexValue(config.salt,32)?config.salt:'Unavailable'}</code>
      ${v3?game.draw.map((value,i)=>`<span class="eyebrow">${i?'Quarter '+i:'Opening draw'}</span><code>${hexValue(value,32)?value:'Unavailable'}</code>`).join(''):''}
    </details>
    <div class="guide-actions"><button class="primary" data-guide="verify">Replay and check</button><button class="secondary" data-guide="proof">Save draw</button></div>
    <p role="status" data-verification></p>
    <p>Save draw downloads the replay values, digits and scores. It leaves out nicknames, picks, calls and personal hits.</p>`:
    `<p>Finish all four quarters to check and save the draw. ${game.quarters.length} of 4 complete.</p>`;
  return `<span class="eyebrow">${badge}</span><h1>Verify a board</h1>
    ${box(title(s),`<p>${how}</p>${summary.length?facts(summary):''}${fingerprint}${details}
      ${actions(link('board','View board'),link('active','Switch boards'))}`)}
    ${box('What this proves',`<p>${v3?
      'The opening SHA-256 fingerprint covers the board ID, matchup, format, pick limit, salt and opening draw. The final receipt also covers all four quarter draws. Compare the opening fingerprint with a copy you kept at lock.':
      'The legacy SHA-256 fingerprint covers the seed, matchup and salt. A matching replay shows that those values reproduce the saved result.'}</p>
      <p>Anyone can edit browser saves or replace a receipt. A local check cannot certify fairness, ownership, a competition or an official sports result.</p>
      <p>Hosted rooms run separately on the room service. Use the draw check inside your room to review a shared game.</p>
      ${actions('<button class="secondary" data-ask="patch">Ask Doc Patch</button>')}`)}`;
}

function wallet(){
  const b=readBank(), vip=getRewards().vip;
  const cap=vip?10000:5000;
  return `<span class="eyebrow">${vip?'VIP':'Standard'} · No cash value</span><h1>Practice wallet</h1>
    <div class="gd-split">
    ${box(fmt(b.cents)+' credits',`<p>Play a house board with free practice credits. Refill up to ${cap.toLocaleString('en-US')} any time. There are no purchases, transfers, withdrawals or cash prizes.</p>
      <p>Each private room has its own allowance. Only the huddle bonus adds credits here. Credits stay in this browser.</p>
      ${actions(`<button class="primary" data-guide="refill" ${b.cents>=cap*100?'disabled':''}>Free refill</button>`,link('schedule','Browse boards'))}
      ${actions('<button class="textbutton" data-ask="vicky">Ask Vicky Cash</button>',link('terms','Terms','textbutton'))}`)}
    ${box('Optional account preview',`<p>You never need a wallet to play. For a local Solana account preview, choose a compatible browser extension and share only its public account. We display a shortened address until you leave this screen. This does not sign you in.</p>
       <p><b>Never enter a seed phrase or approve signing or a transaction here.</b> A wallet may remember site permission.</p>
       ${window.top===window?`<div class="guide-actions"><button class="secondary" data-find>Find wallets</button><button class="secondary" data-forget hidden>Hide account</button></div>
       <p role="status" data-wallet-status></p><div data-wallet-choices class="guide-actions"></div>`:'<a href="./index.html#wallet" target="_blank" rel="noopener">Open the game directly to preview an account</a>'}`)}
    </div>
    ${box('Recent activity',`<p>Latest 120 entries · Device time${b.session?' · Storage unavailable, session only':''}</p>
      <div class="gd-journal">${b.entries.map(e=>`<div><div><b>${esc(e.kind)}</b><small>${esc(e.info)} · ${new Date(e.at).toLocaleString()}</small></div><b>${e.cents>=0?'+':''}${fmt(e.cents)}</b><span>${fmt(e.balance)} left</span></div>`).join('')}</div>`)}`;
}

function rulebook(){
  return `${hero('Official playtest guide','Learn the board','Pick a square. Reveal the digits. Follow four simulated quarters to the final whistle.','art-30',actions('<button class="primary" data-action="learn">Try a score</button>','<button class="secondary" data-ask="coach101">Ask Coach 101</button>'))}
    <div class="gd-split">
    ${box('1 · Choose your game',`<p>Quick play starts with up to three picks. Choose 5 picks for Quick Five, where both teams are more likely to score late in the second and fourth quarters. To return to three, remove any extra picks first. Game night and crew duels stay at three. Weekly free games allow five. Standard credit players can take five. VIP players can take ten on weekly credit boards. A room host may set a lower limit.</p><p>Hover over a square to see its number. Tap an open square to add it to your picks, where you can check the number. Tap the square again to remove it. Quick pick fills the remaining spots. Choose Zoom for larger squares, then Fit to see all 100. Use a keyboard with the arrow keys, Home, End and Space.</p>${actions(link('board','Quick play'),link('schedule','Weekly games'))}`)}
    ${box('2 · Add your marker',`<p>Open the studio to use a signature, a color, a drawing, a built-in illustration, a design from a prompt or an animated edition. In the pick panel, choose a square and change just its marker.</p><p>Artwork never changes your chances. Use Change tier to adjust an unlocked weekly entry. Before locking, review the total and the simulated crowd.</p>${actions(link('studio','Open studio'),link('collectibles','NFT guide'))}`)}
    ${box('3 · Follow the game',`<p>Lock your picks to shuffle the digits 0–9 on both edges. On a fresh local board, each quarter gets an independent draw after your call or skip. Read the last digit of the cumulative home score across the top and the away score down the left. Their intersection is the direct winner.</p><p>Each fresh board earns 25 XP, each direct hit 40 XP including regulation and overtime and each correct solo quarter call 10 XP. Calls compare points scored in that quarter, including any overtime in Q4. Replays do not earn board XP.</p>${actions(link('verify','Verify a draw'))}`)}
    ${box('4 · Find all four patterns',`<p>Direct wins 45% of the Green points for a period. Reverse the digits for 30%. Add 5 to each digit and wrap from 9 to 0 for 15%. Reverse that pair for 10%. A single square can earn several patterns.</p><p>Q1–Q4 are worth 200, 250, 200 and 250 points. Overtime adds 200. Playoff multipliers are 1.5×, 2×, 3.5× and 5×. Tap a game log row to explore its patterns. Only direct wins earn practice prizes.</p>${actions(link('rewards','Rewards'),link('season','Standings'))}`)}
    ${box('House boards',`<p>The simulated crowd brings the board to at least 95 occupied squares, or 97 at the VIP tiers of 100 credits and up. The house tops up to a full 100-square pool. Its allocation is 5% below 100 and 8% at VIP tiers. A VIP pass adds 5% to your direct hits from that allocation.</p><p>Prizes split 15%, 25%, 15% and 45%. A tie after regulation splits the last 45% equally between Q4 and overtime. Unclaimed hits go to the house.</p>${actions(link('wallet','Practice wallet'))}`)}
    ${box('Community boards',`<p>At 10 credits per square, 98 confirmed positions fund a full board. The House uses up to 20 of its 20 credits to cover the rest. Prizes stay at 950 and the host share stays at 30. Other tiers require 97 and use the funded amount. The host chooses a simulated crowd or real participants only. Below 50 credits the host gets 3% and house 2%. At 50 and above the host gets 5%. Mixed rooms reserve 3% for the house, which funds 3% extra on VIP hits. VIP-only rooms set aside 2% for the house and 3% for bonuses.</p><p>When a House-covered square wins on a 10-credit community board, the entire period prize goes into a pool for occasional bonus payouts. The board’s players and simulated crowd receive no share of that prize. On other community tiers, reserve shares split 10% house, 5% host and 85% equally across occupied winning periods. If none qualify or shares are under one credit, that balance remains unawarded on this statement.</p>${actions(link('host','Host a board'))}`)}
    </div>
    ${box('Friendly challenges',`<p>Share a challenge to compare picks on a friend’s device. Each new link gives the recipient a fresh local draw for both sets of picks. Your original scores stay on your device. Legacy links can replay an older result.</p><p>The daily matchup is the same for everyone. Each device draws its own game. To play in a hosted room, open the Lounge and choose Host Private Daily. For two players, choose Host one friend. If calls are on, everyone seals a prediction or passes before the host plays the quarter. Correct calls break ties on direct hits.</p>${actions(link('lounge','Compare picks'),link('host','Host a board'))}`)}
    ${box('Beat the crew',`<p>Challenge one of the twelve guides in a free solo game. Each rival commits to three picks and four quarter calls before the draw. Both sides can hold the same square. Rust diamonds reveal rival picks after lock. Direct hits decide the game. If you make at least one call, correct calls break a tie. The result earns regular board XP with no entry or prize pool.</p><button class="secondary" data-action="duels">Pick an opponent</button>`)}
    ${box('Team bonuses',`<p>Finish a group game to earn 5 extra practice credits per teammate, up to 20. Private rooms add 10 more per player if everyone reacts before the final. Verified rooms also count once toward XP, prize picks and Starter points for the current round. Room draws use regular Green points. Simulated crowd seats never count. On a shared device, the first seat receives local progress.</p><p>All games are free simulations for adult playtesters. Credits have no monetary value. No league, team, player or fantasy platform endorses this game.</p>${actions(link('lounge','Go to lounge'),link('terms','Read terms'))}`)}`;
}
function collectibles(){
  return `${hero('The locker room','What is an NFT?','A non-fungible token is a distinguishable record on a blockchain. Your game markers here are local collectibles.','art-28',actions(link('studio','Create artwork','primary'),link('locker','My locker')))}
    ${box('Collect and customize',`<div class="gd-stack">${catalog.filter(x=>!x.private).filter((_,i)=>i%9===0).slice(0,7).map(c=>`<img src="${c.src}" alt="${esc(c.name)}">`).join('')}</div><p>Choose a starter design, make a hand-drawn symbol or unlock new artwork through play. Your locker advances through five levels. Favorite, equip and reuse your markers. The locker share option only includes public gallery items.</p>`)}
    ${box('Original ownership and safety',`<p>These designs live in this browser. No token is minted, no wallet is required, and a collectible does not transfer copyright or guarantee resale value. Save a copy of art you make before erasing your data.</p><p>Use only images and video you have the rights to use. For a signature, use a nickname. Keep legal signatures, recovery phrases and private keys out of the studio.</p>${actions('<button class="secondary" data-ask="dali">Ask Dali Palette</button>',link('privacy','Privacy notice'))}`)}`;
}
function clubhouse(roomsEnabled){
  return `${hero('Football Squares · 2026','It’s game day.','Choose a city, open a season pass or bring your own crew to the lounge. Every board is a free simulation.','art-22',actions(link('board','Jump in','primary'),link('rules','How to play')))}
    <div class="gd-split">
      ${box('Season ticket',`<p>Make the home game your first stop, then line up two more matchups from that week. Choose a free season pass for conference standings and VIP perks.</p>${actions(link('schedule','Pick games'),link('season','Get a pass'))}`)}
      ${box('From the sidelines',`<p>Try the daily arcade drill, browse fantasy guides or download the latest game-day bulletin from the help desk.</p>${actions(link('arcade','Arcade'),link('fantasy','Fantasy'),link('support','Bulletin'))}`)}
      ${box('Design lab',`<p>Turn your artwork into a game piece. Style your locker and share a collection of public designs.</p>${actions(link('studio','Create'),link('collectibles','NFTs'))}`)}
      ${box('Group play',`<p>${roomsEnabled?'Run your own private board or play':'Play'} together on one device. Earn extra practice credits together.</p>${actions(link('host',roomsEnabled?'Host a room':'Practice hosting'),link('lounge','See lounge'))}`)}
    </div>
    ${box('Meet the crew',`<p>Local, scripted guides can read your board, explain a rule and hand you to a specialist. They cannot transfer credits or operate your wallet.</p>
      <div class="gd-crew">${coachRoster.map(c=>`<button data-ask="${c.id}">${c.avatar?`<img src="${c.avatar}" alt="">`:`<span>${esc(c.initials)}</span>`}<b>${esc(c.name)}</b><small>${esc(c.role)}</small></button>`).join('')}</div>`)}`;
}
function download(name,data){
  const href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=href;a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),4000);
}
// Rebuild before projecting. Never copy stored captions, player state, future
// rematch values or unrecognized fields into a public file.
export function exportDraw(s){
  if(s?.game?.phase!=='final')return null;
  const game=restoreGame(s.game);
  const {salt,digest,receipt}=s.config||{};
  if(!game || !hexValue(salt,32) || !hexValue(digest,64))return null;
  const {seed,match,homeDigits,awayDigits,quarters}=game;
  const v3=game.version===3;
  if(v3 && !hexValue(receipt,64))return null;
  const result=({home,away,index})=>({home,away,index});
  return {
    seed,match,homeDigits,awayDigits,salt,digest,
    ...(v3?{version:3,limit:game.limit??3,draw:game.draw,receipt}:{}),
    ...(game.quickFive?{quickFive:true}:{}),
    quarters:quarters.map(q=>({
      ...result(q),...(q.regulation?{regulation:result(q.regulation)}:{}),
      ...(v3?{headline:q.headline,detail:q.detail}:{}),
    })),
  };
}

export function mountGuide(root,{view,book,boards,rooms,roomsEnabled,show,club,toast,resume,header,go,ask}){
  const controller=new AbortController();
  const {signal}=controller;
  let stopWallet;
  const views={
    wallet, guides:()=>clubhouse(roomsEnabled),rules:rulebook,collectibles,privacy:()=>notice(view),terms:()=>notice(view),
    active:()=>dashboard(boards,rooms),verify:()=>proof(book.current),
  };
  function draw(){
    stopWallet?.();
    root.innerHTML=`<div class="guide-page">${views[view]()}</div>`;
    if(view==='wallet' && root.querySelector('[data-find]'))stopWallet=walletPicker(root);
  }
  draw();
  root.addEventListener('click',async e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const {resume:index,list,guide}=b.dataset;
    if(index!==undefined && boards[index])return resume(boards[index]);
    if(list){
      for(const item of root.querySelectorAll('[data-list]'))item.setAttribute('aria-pressed',String(item===b));
      root.querySelector('[data-board-list]').innerHTML=activeList(boards,list);
    }
    if(guide==='refill'){
      const result=await refill(getRewards().vip);
      if(!signal.aborted){header();draw();toast(result.repeated?'Wallet already full':'Added '+fmt(result.cents)+' practice credits');}
    }
    if(guide==='verify' || guide==='proof'){
      const note=root.querySelector('[data-verification]'), session=book.current;
      if(!note || session.game.phase!=='final')return;
      note.textContent='Checking the saved draw…';
      try{
        const record=exportDraw(session);
        const match=record && await verifyDraw(record);
        if(signal.aborted || session!==book.current)return;
        if(!match){note.textContent='Mismatch or missing receipt. Treat this replay as unverified.';return;}
        note.textContent=record.version===3?'Verified. Both fingerprints, both edges and every scoring period match.':
          'Verified. The legacy fingerprint, both edges and every scoring period match.';
        if(guide==='proof'){
          try{download('football-squares-draw',record);}
          catch{note.textContent='The draw matched, but the download could not start.';}
        }
      }catch{if(!signal.aborted)note.textContent='Verification unavailable. Use a secure page or localhost.';}
      return;
    }
    if(guide==='export'){
      const {xp,level,boards,hits,periods,streak,best}=club;
      download('football-squares-progress',{xp,level,boards,hits,periods,streak,best,points:getRewards(),practiceCredits:readBank().cents/100});
    }
    if(guide==='erase'){
      const active=rooms.length>0;
      const live=houseStore.read().live.filter(seat=>seat.expires>Date.now());
      const leader=live.some(seat=>seat.manager);
      show('Erase this device’s game data?',`<p>This permanently removes saved games, credits, progress, local artwork and any room keys. Close your live clubs and rooms before erasing their keys. Close other game tabs and download designs you want to keep.</p>
        ${active?`<p>${rooms.length} room(s) still have access here. Close or leave your rooms first. Erasing a key alone cannot remove shared room records.</p>${link('room','Manage rooms','secondary')}`:''}
        ${live.length?`<p>${leader?'This browser holds the only leader key for a live club. Erasing it removes your ability to manage or close the club. Open Club leader to close it first.':'Erasing removes your saved live club invitations. You’ll need the original links to return.'} Erasing device data does not close a live club.</p>
          <button class="secondary" data-go="clubhouse"${leader?' data-arg="home"':''}>${leader?'Manage my live club':'Review live clubs'}</button>`:''}
        <button class="primary" data-action="accept">Erase my local game data</button><button class="secondary" data-action="close">Cancel</button>`,()=>{
        try{
          const keys=Object.keys(localStorage).filter(k=>k.startsWith('football-squares.'));
          for(const key of keys)localStorage.removeItem(key);
          for(const key of Object.keys(sessionStorage))if(key.startsWith('football-squares.club-turn.'))sessionStorage.removeItem(key);
          location.replace(location.pathname+location.search+'#privacy');
          location.reload();
        }catch{toast('Browser storage unavailable. Clear site data through your browser.');}
      });
    }
  },{signal});
  return ()=>{controller.abort();stopWallet?.();};
}
