// A browser-local practice journal. There is no cash value or external account.
// Every grant and debit uses a stable event key. Reopening a result cannot
// grant a second prize. Simultaneous tabs cooperate using Web Locks.
import { restoreGame } from './engine.mjs';
import { drawCommitment, drawReceipt } from './proof.mjs';
import { fixtureForBoard, matchesFixture, practiceId, publicFill } from './season-fixtures.mjs';
import { tiers, terms } from './pool.mjs';

const KEY = 'football-squares.bank.v2';
const start = 500000;
export const starter = start;
let memory, snapshot, erased = false;
const valid = n => Number.isSafeInteger(n) && Math.abs(n) < 1e13;
const key = s => typeof s === 'string' && /^[a-zA-Z0-9:_-]{1,118}$/.test(s);
const kinds = ['Starter pack','Entry','Prize','Huddle bonus','Arcade bonus','Practice refill','Weekly set'];
const fresh = () => ({
  cents: start, seen: [], tickets: {},
  entries: [{ at: Date.now(), kind: 'Starter pack', cents: start, balance: start, info: 'Practice credits only' }],
});
const unavailable = code => Object.assign(new Error('Practice wallet could not be saved.'), {code});
function stored() {
  try { return localStorage.getItem(KEY); } catch { return undefined; }
}
function readJournal(required = false) {
  const raw = stored();
  if (raw === null && typeof snapshot === 'string') {
    // Never restore a cached wallet from before another tab erased game data.
    memory = undefined;
    snapshot = null;
    erased = true;
  }
  if (required && erased) throw unavailable('WALLET_ERASED');
  if (required && raw === undefined) throw unavailable('WALLET_UNAVAILABLE');
  if (required && memory?.session && snapshot !== raw) throw unavailable('WALLET_CHANGED');
  if (memory?.session) return memory;
  if (raw !== undefined) snapshot = raw;
  let x;
  try { x = JSON.parse(raw); } catch { /* Private browsing or invalid data */ }
  if (!x || !valid(x.cents) || x.cents < 0 || !Array.isArray(x.seen) ||
      !Array.isArray(x.entries) || !x.tickets || typeof x.tickets !== 'object') {
    if (required && raw !== null) throw unavailable('WALLET_UNAVAILABLE');
    return memory || (memory = fresh());
  }
  const entries = x.entries.filter(e => e && valid(e.at) && valid(e.cents) && valid(e.balance) &&
    kinds.includes(e.kind) && typeof e.info === 'string' && e.info.length <= 140).slice(0, 120);
  const tickets = Object.fromEntries(Object.entries(x.tickets).filter(([s,v]) =>
    key(s) && typeof v === 'string' && (/^[0-9:,-]{1,80}$/.test(v) || decodeTicket(s,v))));
  const recovery = typeof x.recovery === 'string' && x.recovery.length<=12000 ? x.recovery : undefined;
  return memory = { cents:x.cents, entries, tickets, seen:x.seen.filter(key), ...(recovery?{recovery}:{}) };
}
export const readBank = () => readJournal();

function save(bank, required) {
  // Keep solo games playable in memory. Never replace another tab's newer
  // balance with a stale session-only copy when storage becomes writable.
  try {
    if (erased || stored() !== snapshot) throw unavailable('WALLET_CHANGED');
    const raw = JSON.stringify(bank);
    localStorage.setItem(KEY, raw);
    snapshot = raw;
  } catch (err) {
    if (required) throw unavailable(err?.code === 'WALLET_CHANGED' ? err.code : 'WALLET_UNAVAILABLE');
    bank.session = true;
  }
  memory = bank;
}
const serialized = fn => globalThis.navigator?.locks?.request ?
  navigator.locks.request(KEY, fn) : Promise.resolve().then(fn);

function post(bank, id, cents, kind, info, required = false) {
  if (bank.seen.includes(id)) return { repeated:true, cents:0 };
  if (!key(id) || !valid(cents) || !valid(bank.cents + cents) || !kinds.includes(kind))
    throw new Error('Invalid practice entry.');
  if (bank.cents + cents < 0) throw new Error('You need more practice credits. Pick fewer squares or refill in the wallet.');
  // Build a candidate first. A failed room grant must leave both the
  // visible balance and the once-per-room receipt unchanged.
  const balance = bank.cents + cents;
  const entry = { at:Date.now(), kind, cents, balance, info:String(info).slice(0,140) };
  save({ cents:balance, seen:[...bank.seen,id], tickets:bank.tickets,
    ...(bank.recovery ? {recovery:bank.recovery} : {}),
    entries:[entry,...bank.entries.slice(0,119)] }, required);
  return { repeated:false, cents };
}
const ticketKey = game => 'entry:' + game.seed + ':' + game.match;

// Both versions are one weekly entry, even if the board save has disappeared.
// Keep the native key first for old readers and already-issued receipts.
export function boardAliases(game) {
  const first = game.seed + ':' + game.match;
  const f = fixtureForBoard(game);
  if (!f) return [first];
  const other = game.seed === f.seed ? practiceId(f) : f.seed;
  return [first, other + ':' + f.match];
}
const settled = (bank, game) => boardAliases(game).some(key => bank.seen.includes('prize:' + key));
export const alreadyPlayed = game => settled(readBank(),game);

function fingerprint(game, config) {
  const base = [config.tier,config.fill,Number(config.vip),game.picks.join(',')];
  return (game.version === 3
    ? ['v3', ...base, game.limit, game.draw?.[0], config.salt, config.digest]
    : base).join(':');
}

// The exact opening, not a seed for future scores, goes into the same atomic
// journal write as the debit. Reject noncanonical values before reconstructing.
export function decodeTicket(id, mark) {
  if (typeof id !== 'string' || !/^entry:\d{1,10}:[0-3]$/.test(id) ||
      typeof mark !== 'string' || mark.length > 192) return null;
  const [, rawSeed, rawMatch] = id.split(':');
  const seed = Number(rawSeed), match = Number(rawMatch);
  const version = mark.startsWith('v3:') ? 3 : 1;
  const fields = (version === 3 ? mark.slice(3) : mark).split(':');
  if (fields.length !== (version === 3 ? 8 : 4)) return null;
  const [rate, density, mode, squares, cap, opening = '', salt = '', digest = ''] = fields;
  if (!/^[01]$/.test(mode) || !/^\d{1,2}(,\d{1,2}){0,9}$/.test(squares)) return null;
  const tier = Number(rate), fill = Number(density), vip = mode === '1';
  const picks = squares.split(',').map(Number);
  const limit = version === 3 ? Number(cap) : vip ? 10 : 5;
  if (!tiers.includes(tier) || ![5,10].includes(limit) || picks.length > limit ||
      new Set(picks).size !== picks.length || (!vip && (limit > 5 || terms(tier).vipOnly))) return null;
  if (version === 3 && (!/^[a-f0-9]{32}$/.test(opening) || !/^[a-f0-9]{32}$/.test(salt) ||
      !/^[a-f0-9]{64}$/.test(digest))) return null;
  const game = { seed, match, limit, picks, ...(version === 3 ? { version, draw:[opening] } : {}) };
  if (ticketKey(game) !== id || fingerprint(game,{tier,fill,vip,salt,digest}) !== mark) return null;
  const f = fixtureForBoard(game);
  if (!matchesFixture(game,f)) return null;
  const {min} = terms(tier);
  if (fill !== (version === 3 ? publicFill(f,min) : min + seed % (101-min))) return null;
  return { version, seed, match, fixture:f.id, tier, fill, vip, picks, limit, opening, salt, digest };
}

async function validOpening(game, config, mark, final) {
  const ticket = decodeTicket(ticketKey(game),mark);
  if (!ticket || ticket.fixture !== config.fixture || config.replay || config.friendly ||
      config.replayDraw || !restoreGame(game) || (final ? game.phase !== 'final' :
      game.phase !== 'playing' || game.quarters.length || config.receipt)) return false;
  if (await drawCommitment(game,config.salt) !== ticket.digest) return false;
  return !final || await drawReceipt(game,config.salt) === config.receipt;
}

export async function enter(game, config, info) {
  const mark = fingerprint(game, config);
  if (game.version === 3 && !await validOpening(game,config,mark,false))
    throw new Error('This practice board has no valid locked opening.');
  return serialized(() => {
    const durable = !!config.fixture;
    const bank = readJournal(durable), id = ticketKey(game);
    const hasEntry = boardAliases(game).some(key => bank.seen.includes('entry:' + key));
    if (mark !== fingerprint(game,config) || settled(bank,game) ||
        (hasEntry && (!bank.seen.includes(id) || bank.tickets[id] !== mark)))
      throw new Error('This matchup has already had a credit entry. You can replay it for free.');
    const tickets = {...bank.tickets,[id]:mark};
    return post({...bank,tickets},id,-game.picks.length * config.tier * 100,'Entry',info,durable);
  });
}
export async function pay(game, config, statement, info, unsaved) {
  const mark = fingerprint(game, config);
  if (game.version === 3 && !await validOpening(game,config,mark,true))
    throw new Error('This board has no matching practice entry on this device.');
  return serialized(() => {
    const durable = !!config.fixture;
    const bank = readJournal(durable), id = ticketKey(game), done = 'prize:' + game.seed + ':' + game.match;
    if (settled(bank,game)) return { repeated:true, cents:0 };
    if (bank.tickets[id] !== mark || mark !== fingerprint(game,config) || !bank.seen.includes(id))
      throw new Error('This board has no matching practice entry on this device.');
    const tickets = {...bank.tickets};
    delete tickets[id];
    // Keep at most one emergency final in the same atomic write as the prize.
    // This covers a failed board write. Normal settlements clear the backup.
    const recovery = durable && unsaved?.game===game && unsaved.config===config
      ? JSON.stringify({game,config,calls:unsaved.calls,award:unsaved.award,earned:unsaved.earned}) : undefined;
    return post({...bank,tickets,recovery},done,statement.totals[0],'Prize',info,durable);
  });
}

export function awardBonus(id, cents, info, kind = 'Huddle bonus', current = () => true) {
  return serialized(() => {
    if (!valid(cents) || cents < 0 || cents > 10000) throw new Error('Invalid practice bonus.');
    const room = id.startsWith('room:');
    const bank = readJournal(room);
    // Web Locks may have queued this callback behind an erase or a leave.
    if (room && !current()) throw unavailable('WALLET_ERASED');
    return post(bank,'bonus:'+id,cents,kind,info,room);
  });
}
export function refill(vip=false) {
  return serialized(() => {
    const bank = readBank();
    const cap = vip ? 2 * start : start;
    if (bank.cents >= cap) return { cents:0, repeated:true };
    return post(bank,'refill:' + bank.seen.length,cap - bank.cents,'Practice refill',vip?'VIP refill to 10,000':'Free refill to 5,000');
  });
}
