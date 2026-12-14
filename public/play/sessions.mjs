import { createGame, lock, restoreGame } from './engine.mjs';
import { restoreParty } from './party.mjs';
import { fixturesForWeek, getFixture } from './season-fixtures.mjs';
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
export const keyOf = s => (s.config.replay?'replay:':'')+(s.config.fixture || boardKey(s.game));

export function createSession(seed=randomSeed(),match=0,f=null,tier=0,rival=null,party=null,vip=false) {
  const fixture = getFixture(f?.id);
  const game = createGame(fixture?.seed??seed,fixture?.match??match,fixture?(vip || rival?.limit===10 ? 10 : 5):3);
  const amount = fixture && !rival && !party && tiers.includes(tier) ? tier : 0;
  const min = amount ? terms(amount).min : 0;
  return { game, party, rival, award:0, calls:[], bonus:0, earned:null, config:{
    fixture:fixture?.id || '', tier:amount, vip:false, markers:{},
    fill:amount?min+(game.seed%(101-min)):0, salt:randomHex(), digest:'',
  } };
}
// Switch an unlocked weekly ticket without changing its draw, calls, or artwork.
// Returning null leaves the original ticket intact, even if a new cap is lower.
export function switchTier(s,tier,vip=false) {
  const fixture=scheduled(s);
  if(!fixture || s.rival || s.party || s.game.phase!=='picking' ||
     (tier!==0 && (!tiers.includes(tier) || (terms(tier).vipOnly && !vip))))return null;
  const limit=tier && vip?10:5;
  if(s.game.picks.length>limit)return null;
  const min=tier?terms(tier).min:0;
  const fill=min?min+(s.game.seed%(101-min)):0;
  return {...s,game:{...s.game,limit},config:{...s.config,tier,fill}};
}
function readRival(r,game) {
  if (!r || r.seed!==game.seed || r.match!==game.match || typeof r.name!=='string' ||
    !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]{0,17}$/u.test(r.name) ||
    !Array.isArray(r.picks) || !r.picks.length || r.picks.length>(game.limit||3)  ||
    new Set(r.picks).size!==r.picks.length || !r.picks.every(p=>num(p,99))) return null;
  return {name:r.name,picks:r.picks,seed:r.seed,match:r.match};
}
export function recover(obj) {
  const game=restoreGame(obj?.game);
  if(!game)return null;
  const cfg=obj.config;
  const f=getFixture(cfg?.fixture);
  if ((f && (game.match!==f.match || game.seed!==f.seed)) || (!!f !== ([5,10].includes(game.limit)))) return null;
  let party=restoreParty(obj.party);
  if(party && (game.phase==='picking' ? party.turn>=party.players.length || game.picks.length :
    party.turn!==party.players.length || String(party.players[0].picks)!==String(game.picks))) party=null;
  const rival=party?null:readRival(obj.rival,game);
  // Use only the validated weekly draw. Without its limit a restored four-
  // to ten-square challenger is mistaken for an invalid Quick play result.
  if(rival && f)Object.assign(rival,{fixture:f.id,limit:game.limit});
  const s=createSession(game.seed,game.match,f,cfg?.tier,rival,party);
  s.game=game;
  if(cfg?.replay===true && !s.config.tier && !party)s.config.replay=true;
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
  if(!current)return;
  const seen=new Set([keyOf(current)]);
  const other=[];
  if(Array.isArray(x?.other)) for(const raw of x.other.slice(0,350)){
    const s=recover(raw);
    if(s && !seen.has(keyOf(s)) && progress(s)){other.push(s);seen.add(keyOf(s));}
  }
  return {current,other,sound:x?.sound===true};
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
export function selectBoard(book,session) {
  if(!session.config.tier && !session.party && session.game.phase==='picking' &&
    entries(book).some(s=>s.game.phase==='final' && !s.config.replay && boardKey(s.game)===boardKey(session.game))){
    session.config.replay=true;
  }
  book.other=trim(session,entries(book));
  book.current=session;
}
// A credit entry and the board are separate storage records. If the tab
// closed after a debit, rebuild the locked board from the unpaid receipt.
// Accept only exact fingerprints of real scheduled games and legal picks.
export function recoverEntries(book,bank) {
  const pending = Object.entries(bank.tickets);
  if(!pending.length)return 0;
  const fixtures=new Map();
  for(let week=1;week<=22;week++)for(const f of fixturesForWeek(week))fixtures.set('entry:'+boardKey(f),f);
  const seen=new Set(bank.seen);
  let restored=0;
  for(const [id,receipt] of pending){
    const f=fixtures.get(id);
    if(!f || !seen.has(id) || seen.has('prize:'+boardKey(f)))continue;
    const saved=entries(book).find(s=>keyOf(s)===f.id);
    if(saved && saved.game.phase!=='picking')continue;
    if(typeof receipt!=='string' || !/^\d+:\d+:[01]:\d{1,2}(,\d{1,2}){0,9}$/.test(receipt))continue;
    const [rate,fill,mode,squares]=receipt.split(':');
    const vip=mode==='1', tier=Number(rate), picks=squares.split(',').map(Number);
    if(!tiers.includes(tier) || (!vip && (terms(tier).vipOnly || picks.length>5)) ||
       new Set(picks).size!==picks.length)continue;
    const session=createSession(f.seed,f.match,f,tier,null,null,vip);
    if([tier,session.config.fill,mode,picks.join(',')].join(':')!==receipt)continue;
    session.config.vip=vip;
    session.game=lock({...session.game,picks});
    if(saved){
      session.config.salt=saved.config.salt;
      session.config.digest=saved.config.digest;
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
