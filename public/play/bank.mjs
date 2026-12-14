// A browser-local practice journal. There is no cash value or external account.
// Every grant and debit uses a stable event key. Reopening a result cannot
// grant a second prize. Simultaneous tabs cooperate using Web Locks.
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
    key(s) && typeof v === 'string' && /^[0-9:,-]{1,80}$/.test(v)));
  return memory = { cents:x.cents, entries, tickets, seen:x.seen.filter(key) };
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
    entries:[entry,...bank.entries.slice(0,119)] }, required);
  return { repeated:false, cents };
}
const ticketKey = game => 'entry:' + game.seed + ':' + game.match;
const fingerprint = (game, config) => [config.tier,config.fill,Number(config.vip),game.picks.join(',')].join(':');
export const alreadyPlayed = game => readBank().seen.includes('prize:' + game.seed + ':' + game.match);
export function enter(game, config, info) {
  return serialized(() => {
    const durable = !!config.fixture;
    const bank = readJournal(durable), id = ticketKey(game), mark = fingerprint(game, config);
    if (bank.seen.includes(id) && (bank.tickets[id] !== mark || alreadyPlayed(game)))
      throw new Error('This matchup has already had a credit entry. You can replay it for free.');
    const tickets = {...bank.tickets,[id]:mark};
    return post({...bank,tickets},id,-game.picks.length * config.tier * 100,'Entry',info,durable);
  });
}
export function pay(game, config, statement, info) {
  return serialized(() => {
    const durable = !!config.fixture;
    const bank = readJournal(durable), id = ticketKey(game), done = 'prize:' + game.seed + ':' + game.match;
    if (bank.seen.includes(done)) return { repeated:true, cents:0 };
    if (bank.tickets[id] !== fingerprint(game,config) || !bank.seen.includes(id))
      throw new Error('This board has no matching practice entry on this device.');
    const tickets = {...bank.tickets};
    delete tickets[id];
    return post({...bank,tickets},done,statement.totals[0],'Prize',info,durable);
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
