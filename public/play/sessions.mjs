import { createGame, createFreshGame, lock, lockWithDraw, restoreGame } from './engine.mjs';
import { restoreParty } from './party.mjs';
import { getFixture, matchesFixture, practiceId, publicFill } from './season-fixtures.mjs';
import { boardAliases, decodeTicket } from './bank.mjs';
import { terms, tiers } from './pool.mjs';
import { randomHex } from './proof.mjs';
import { restoreDuel } from './crew-duel.mjs';

export const storageKey = 'football-squares.board.v1';
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
export const boardKey = g => g.seed + ':' + g.match;
export const scheduled = s => getFixture(s.config.fixture);
const num = (n, max) => Number.isInteger(n) && n>=0 && n<=max;
const validHex = (s,len) => typeof s==='string' && s.length===len && /^[a-f0-9]+$/.test(s);
export const progress = s => !!(s.game.picks.length || s.party || s.config.fixture || s.rival || s.duel);
// A replay owns a separate free slot. The first final keeps its draw proof,
// credit breakdown and markers when a player accepts a rematch.
export const isFriendly = s => !!(s.config.friendly && s.rival && s.config.fixture && s.game.version===3);
const slot = s => (isFriendly(s)?'friendly:':'')+(s.config.fixture || boardKey(s.game));
export const keyOf = s => (s.config.replay?'replay:':'')+slot(s);
const filling = (f,game,min) => !min ? 0 :
  game.version===3 ? publicFill(f,min) : min+(game.seed%(101-min));

export function createSession(seed=randomSeed(),match=0,f=null,tier=0,rival=null,party=null,vip=false,version=3) {
  if(version!==1 && version!==3)throw new TypeError('Unrecognized board version.');
  const fixture = getFixture(f?.id);
  const create = version===3 ? createFreshGame : createGame;
  const id = fixture ? (version===3 ? practiceId(fixture) : fixture.seed) : seed;
  const game = create(id,fixture?.match??match,fixture?(vip || rival?.limit===10 ? 10 : 5):3);
  if (!fixture && version===3 && !party && rival?.quickFive===true)
    Object.assign(game,{limit:5,quickFive:true});
  const amount = fixture && !rival && !party && tiers.includes(tier) ? tier : 0;
  const min = amount ? terms(amount).min : 0;
  return { game, party, rival, award:0, calls:[], bonus:0, earned:null, config:{
    fixture:fixture?.id || '', tier:amount, vip:false, markers:{},
    fill:filling(fixture,game,min), salt:version===3?'':randomHex(), digest:'',
    ...(version===3 ? {receipt:''} : {}),
  } };
}
// Quick Five is a separate game format. Weekly and hosted boards can also
// have five picks and keep their own rules.
export function canChooseQuick(s) {
  return s.game.version===3 && s.game.phase==='picking' && !s.config.fixture &&
    !s.config.replay && !s.config.tier && !s.party && !s.rival && !s.duel;
}
export function chooseQuick(s,limit) {
  if(!canChooseQuick(s) || ![3,5].includes(limit) || s.game.picks.length>limit)return null;
  const game={...s.game};
  if(limit===5)Object.assign(game,{limit:5,quickFive:true});
  else { delete game.limit; delete game.quickFive; }
  return {...s,game};
}

// Switch an unlocked weekly ticket without changing its draw, calls, or artwork.
// Returning null leaves the original ticket intact, even if a new cap is lower.
export function switchTier(s,tier,vip=false) {
  const fixture=scheduled(s);
  if(!fixture || s.rival || s.party || s.config.replay || s.config.replayDraw || s.game.phase!=='picking' ||
     (tier!==0 && (!tiers.includes(tier) || (terms(tier).vipOnly && !vip))))return null;
  const limit=tier && vip?10:5;
  if(s.game.picks.length>limit)return null;
  const min=tier?terms(tier).min:0;
  const fill=filling(fixture,s.game,min);
  return {...s,game:{...s.game,limit},config:{...s.config,tier,fill}};
}
function readRival(r,game) {
  if (!r || r.seed!==game.seed || r.match!==game.match || typeof r.name!=='string' ||
    !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]{0,17}$/u.test(r.name) ||
    !Array.isArray(r.picks) || !r.picks.length || r.picks.length>(game.limit||3)  ||
    new Set(r.picks).size!==r.picks.length || !r.picks.every(p=>num(p,99))) return null;
  return {name:r.name,picks:[...r.picks],seed:r.seed,match:r.match,...(game.version===3?{version:3}:{})};
}

function proofState(game,cfg) {
  if(game.phase==='picking')return cfg.salt==='' && cfg.digest==='' && cfg.receipt==='';
  const interrupted=game.phase==='playing' && game.quarters.length===0 && cfg.digest==='';
  return validHex(cfg.salt,32) && (interrupted || validHex(cfg.digest,64)) &&
    (game.phase==='final' ? validHex(cfg.receipt,64) : cfg.receipt==='');
}
function completeDraw(draw) {
  return Array.isArray(draw) && draw.length===5 && Array.from(draw).every(x=>validHex(x,32));
}
export function recover(obj) {
  const game=restoreGame(obj?.game);
  if(!game)return null;
  const cfg=obj.config;
  const f=getFixture(cfg?.fixture);
  if ((f && !matchesFixture(game,f)) || (!!f !== (!game.quickFive && [5,10].includes(game.limit)))) return null;
  if(game.quickFive && (obj.party || obj.duel || cfg?.fixture || cfg?.tier))return null;
  let party=restoreParty(obj.party);
  if(party && (game.phase==='picking' ? party.turn>=party.players.length || game.picks.length :
    party.turn!==party.players.length || String(party.players[0].picks)!==String(game.picks))) party=null;
  const rival=party?null:readRival(obj.rival,game);
  // Use only the validated weekly draw. Without its limit a restored four-
  // to ten-square challenger is mistaken for an invalid Quick play result.
  if(rival && f)Object.assign(rival,{fixture:f.id,limit:game.limit});
  if(rival && game.quickFive)Object.assign(rival,{limit:5,quickFive:true});
  const s=createSession(game.seed,game.match,f,cfg?.tier,rival,party,false,game.version??1);
  s.game=game;
  if(cfg?.replay===true && !s.config.tier && !party)s.config.replay=true;
  if(game.version===3){
    if(!cfg || cfg.fixture!==s.config.fixture || cfg.tier!==s.config.tier || cfg.fill!==s.config.fill ||
      !proofState(game,cfg) || (cfg.replay===true && !s.config.replay))return null;
    if(cfg.friendly===true){
      s.config.friendly=true;
      if(!isFriendly(s))return null;
    }
    s.config.receipt=cfg.receipt;
  }
  if(cfg?.replayDraw!==undefined){
    if(!s.config.replay || game.version!==3 || !completeDraw(cfg.replayDraw) ||
      game.draw.some((value,i)=>value!==cfg.replayDraw[i]))return null;
    s.config.replayDraw=[...cfg.replayDraw];
  }
  if(!rival&&!f&&!party) {
    const duel=restoreDuel(obj.duel);
    if(duel)s.duel={id:duel.id,nonce:duel.nonce};
  }
  if(Array.isArray(obj.calls)&&!party) s.calls=obj.calls.slice(0,Math.min(4,game.quarters.length+1))
    .map(c=>['home','away','tie'].includes(c)?c:null);
  s.award = num(obj.award,300) ? obj.award : 0;
  s.bonus = num(obj.bonus,3000) ? obj.bonus : 0;
  if (obj.earned && ['blue','orange','green'].every(k=>Number.isFinite(obj.earned[k])&&obj.earned[k]>=0))
    s.earned={blue:obj.earned.blue,orange:obj.earned.orange,green:obj.earned.green};
  s.config.vip = cfg?.vip===true;
  if (s.config.tier && game.phase!=='picking' && terms(s.config.tier).vipOnly && !s.config.vip) return null;
  if(validHex(cfg?.salt,32))s.config.salt=cfg.salt;
  if(validHex(cfg?.digest,64))s.config.digest=cfg.digest;
  if(typeof cfg?.next==='string' && /^[\w-]{1,90}$/.test(cfg.next)) s.config.next=cfg.next;
  for(const i of game.picks) {
    const id=cfg?.markers?.[i];
    if(typeof id==='string' && /^[\w-]{1,90}$/.test(id))s.config.markers[i]=id;
  }
  return s;
}

// A tab keeps its own active board. Other tabs may have paid for, finished,
// or started a different board since this tab rendered. Track the last
// snapshot we actually saw, and merge only when storage changed.
const snapshots = new WeakMap();
const entries = book => [book.current,...book.other];
const signature = s => JSON.stringify({...s,config:{...s.config,digest:''}});
function snapshot(book,raw) {
  snapshots.set(book,{raw,sound:book.sound,versions:new Map(entries(book).map(s=>[keyOf(s),signature(s)]))});
}
function decode(raw) {
  let x;
  try { x=JSON.parse(raw); } catch { return; }
  const current=recover(x);
  const seen=new Set(current?[keyOf(current)]:[]);
  const other=[];
  if(Array.isArray(x?.other)) for(const raw of x.other.slice(0,350)){
    const s=recover(raw);
    if(s && !seen.has(keyOf(s)) && progress(s)){other.push(s);seen.add(keyOf(s));}
  }
  if(!current && !other.length)return;
  return {current:current || other.shift(),other,sound:x?.sound===true};
}
export function loadBoards(){
  let raw=null;
  try { raw=localStorage.getItem(storageKey); } catch { /* session only */ }
  const book=decode(raw)||{current:createSession(),other:[],sound:false};
  snapshot(book,raw);
  return book;
}
function trim(current,list){
  const seen=new Set([keyOf(current)]);
  let done=0;
  return list.filter(s=>{
    const key=keyOf(s);
    if(seen.has(key)||!progress(s))return false;
    seen.add(key);
    return s.game.phase!=='final'||++done<=12;
  });
}
export function selectBoard(book,session,{fresh=false}={}) {
  if(!session.config.tier && !session.party && session.game.phase==='picking'){
    const original=entries(book).find(s=>s.game.phase==='final' && !s.config.replay &&
      slot(s)===slot(session) && s.game.version===session.game.version);
    if(original){
      session.config.replay=true;
      if(!fresh && original.game.quickFive)Object.assign(session.game,{limit:5,quickFive:true});
      if(!fresh && session.game.version===3 && !session.config.replayDraw && completeDraw(original.game.draw))
        session.config.replayDraw=[...original.game.draw];
    }
  }
  book.other=trim(session,entries(book));
  book.current=session;
}
// A rare storage failure can leave a locked or picking board beside an
// already paid journal. Prefer the exact last final retained with the award.
// Older snapshots can still replay the club transcript for free.
function recoverSettled(book,bank,seen,history) {
  let restored=0, backup;
  if(bank.recovery)try { backup=recover(JSON.parse(bank.recovery)); } catch { /* Ignore damaged recovery data. */ }
  if(backup?.game.phase==='final' && backup.config.tier && !backup.config.replay &&
      seen.has('prize:'+boardKey(backup.game)) && seen.has('entry:'+boardKey(backup.game))){
    const saved=entries(book).find(s=>keyOf(s)===keyOf(backup));
    if(saved && saved.game.phase!=='final'){
      if(saved===book.current)book.current=backup;
      else book.other[book.other.indexOf(saved)]=backup;
      restored++;
    } else if(!saved && !progress(book.current)){
      book.current=backup;
      restored++;
    }
  }
  for (const s of entries(book)) {
    if(!s.config.fixture || s.config.replay || s.game.phase==='final')continue;
    const prior=history.find(g=>g.fixture===s.config.fixture && !!g.friendly===isFriendly(s) &&
      g.version===s.game.version && g.seed===s.game.seed);
    const paid=!isFriendly(s) && boardAliases(s.game).some(key=>seen.has('prize:'+key));
    if(!paid && (!prior || s.config.tier))continue;
    const same=prior && completeDraw(prior.draw) && s.game.draw?.every((v,i)=>v===prior.draw[i]);
    if(s.game.version===3 && s.game.phase==='playing' && !same){
      // Do not finish a settled board from a different prefix.
      s.game={...createFreshGame(s.game.seed,s.game.match,s.game.limit),picks:s.game.picks};
      Object.assign(s.config,{salt:'',digest:'',receipt:''});
      s.calls=[];
    }
    Object.assign(s.config,{tier:0,fill:0,replay:true});
    if(same)s.config.replayDraw=[...prior.draw];
    restored++;
  }
  if(restored)book.other=trim(book.current,book.other);
  return restored;
}

// A credit entry and the board are separate storage records. If the tab
// closed after a debit, rebuild the locked board from the unpaid receipt.
// Accept only exact fingerprints of real scheduled games and legal picks.
export function recoverEntries(book,bank,history=[]) {
  const pending = Object.entries(bank.tickets);
  const seen=new Set(bank.seen);
  let restored=recoverSettled(book,bank,seen,history);
  for(const [id,receipt] of pending){
    const ticket=decodeTicket(id,receipt);
    if(!ticket || !seen.has(id) || boardAliases(ticket).some(key=>seen.has('prize:'+key)))continue;
    const {seed,match,fixture,version,tier,vip,picks,limit,opening,salt,digest}=ticket;
    const saved=entries(book).find(s=>keyOf(s)===fixture);
    if(saved && saved.game.phase!=='picking'){
      if(version===3 && !saved.config.digest && saved.game.draw?.[0]===opening && saved.config.salt===salt){
        saved.config.digest=digest;
        restored++;
      }
      continue;
    }
    const session=createSession(seed,match,getFixture(fixture),tier,null,null,limit===10,version);
    session.config.vip=vip;
    const draft={...session.game,picks};
    if(version===3){
      session.game=lockWithDraw(draft,opening);
      session.config.salt=salt;
      session.config.digest=digest;
    } else {
      session.game=lock(draft);
      if(saved && !saved.game.version){
        session.config.salt=saved.config.salt;
        session.config.digest=saved.config.digest;
      }
    }
    if(saved){
      for(const i of picks)if(saved.config.markers[i])session.config.markers[i]=saved.config.markers[i];
    }
    if(saved===book.current || !progress(book.current))selectBoard(book,session);
    else book.other=trim(book.current,[session,...book.other]);
    restored++;
  }
  return restored;
}
export function syncBoards(book) {
  const last=snapshots.get(book);
  let raw;
  try { raw=localStorage.getItem(storageKey); } catch { return false; }
  if(!last||last.raw===raw)return false;
  // Never let an old tab put erased data back.
  if(raw===null && last.raw!==null) return 'erased';
  const remote=decode(raw);
  if(!remote)return false;
  const local=book.current;
  const id=keyOf(local);
  const latest=entries(remote).find(s=>keyOf(s)===id);
  let changed=false;
  if(latest && signature(latest)!==last.versions.get(id)) {
    const paid=s=>!!s.config.tier && s.game.phase!=='picking';
    // A debit just confirmed in this tab takes precedence over a stale draft.
    const justPaid=paid(local) && !paid(latest) && signature(local)!==last.versions.get(id);
    if(!justPaid && signature(latest)!==signature(local)){
      book.current=latest;
      changed=true;
    }
  } else if(latest?.config.digest && latest.config.salt===local.config.salt) {
    local.config.digest=latest.config.digest;
  }
  if(book.sound===last.sound)book.sound=remote.sound;
  book.other=trim(book.current,[...entries(remote),...book.other]);
  snapshot(book,raw);
  return changed;
}
export function saveBoards(book){
  try {
    const result=syncBoards(book);
    if(result==='erased') return false;
    const raw=JSON.stringify({...book.current,other:book.other,sound:book.sound});
    localStorage.setItem(storageKey,raw);
    snapshot(book,raw);
    return true;
  } catch { return false; }
}
