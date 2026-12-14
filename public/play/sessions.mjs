import { createGame, restoreGame } from './engine.mjs';
import { restoreParty } from './party.mjs';
import { getFixture } from './season-fixtures.mjs';
import { terms, tiers } from './pool.mjs';
import { randomHex } from './proof.mjs';

export const storageKey = 'football-squares.board.v1';
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
export const boardKey = g => g.seed + ':' + g.match;
export const scheduled = s => getFixture(s.config.fixture);
const num = (n, max) => Number.isInteger(n) && n>=0 && n<=max;
const validHex = (s,len) => typeof s==='string' && s.length===len && /^[a-f0-9]+$/.test(s);
export const progress = s => !!(s.game.picks.length || s.party || s.config.fixture || s.rival);
export const keyOf = s => s.config.fixture || boardKey(s.game);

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
  const s=createSession(game.seed,game.match,f,cfg?.tier,rival,party);
  s.game=game;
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
  book.other=trim(session,entries(book));
  book.current=session;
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
