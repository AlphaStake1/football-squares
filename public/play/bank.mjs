// A browser-local practice journal. There is no cash value or external account.
// Every grant and debit uses a stable event key. Reopening a result cannot
// grant a second prize. Simultaneous tabs cooperate using Web Locks.
const KEY = 'football-squares.bank.v2';
const start = 500000;
export const starter = start;
let memory;
const valid = n => Number.isSafeInteger(n) && Math.abs(n) < 1e13;
const key = s => typeof s === 'string' && /^[a-zA-Z0-9:_-]{1,118}$/.test(s);
const kinds = ['Starter pack','Entry','Prize','Huddle bonus','Arcade bonus','Practice refill','Weekly set'];
const fresh = () => ({
  cents: start, seen: [], tickets: {},
  entries: [{ at: Date.now(), kind: 'Starter pack', cents: start, balance: start, info: 'Practice credits only' }],
});
export function readBank() {
  let x;
  try { x = JSON.parse(localStorage.getItem(KEY)); } catch { /* Private browsing */ }
  if (memory?.session) return memory;
  if (!x || !valid(x.cents) || x.cents < 0 || !Array.isArray(x.seen) ||
      !Array.isArray(x.entries) || !x.tickets || typeof x.tickets !== 'object') return memory || (memory = fresh());
  const entries = x.entries.filter(e => e && valid(e.at) && valid(e.cents) && valid(e.balance) &&
    kinds.includes(e.kind) && typeof e.info === 'string' && e.info.length <= 140).slice(0, 120);
  const tickets = Object.fromEntries(Object.entries(x.tickets).filter(([s,v]) =>
    key(s) && typeof v === 'string' && /^[0-9:,-]{1,80}$/.test(v)));
  return memory = { cents:x.cents, entries, tickets, seen:x.seen.filter(key) };
}

function save(bank) {
  memory = bank;
  try { localStorage.setItem(KEY, JSON.stringify(bank)); }
  catch { memory.session = true; }
}
const serialized = fn => globalThis.navigator?.locks?.request ?
  navigator.locks.request(KEY, fn) : Promise.resolve(fn());

function post(bank, id, cents, kind, info) {
  if (bank.seen.includes(id)) return { repeated:true, cents:0 };
  if (!key(id) || !valid(cents) || !valid(bank.cents + cents) || !kinds.includes(kind))
    throw new Error('Invalid practice entry.');
  if (bank.cents + cents < 0) throw new Error('You need more practice credits. Pick fewer squares or refill in the wallet.');
  bank.cents += cents;
  bank.seen.push(id);
  bank.entries.unshift({ at:Date.now(), kind, cents, balance:bank.cents, info:String(info).slice(0,140) });
  bank.entries.length = Math.min(bank.entries.length, 120);
  save(bank);
  return { repeated:false, cents };
}
const ticketKey = game => 'entry:' + game.seed + ':' + game.match;
const fingerprint = (game, config) => [config.tier,config.fill,Number(config.vip),game.picks.join(',')].join(':');
export const alreadyPlayed = game => readBank().seen.includes('prize:' + game.seed + ':' + game.match);
export function enter(game, config, info) {
  return serialized(() => {
    const bank = readBank(), id = ticketKey(game), mark = fingerprint(game, config);
    if (bank.seen.includes(id) && (bank.tickets[id] !== mark || alreadyPlayed(game)))
      throw new Error('This matchup has already had a credit entry. You can replay it for free.');
    bank.tickets[id] = mark;
    try { return post(bank,id,-game.picks.length * config.tier * 100,'Entry',info); }
    catch (error) { delete bank.tickets[id]; throw error; }
  });
}
export function pay(game, config, statement, info) {
  return serialized(() => {
    const bank = readBank(), id = ticketKey(game), done = 'prize:' + game.seed + ':' + game.match;
    if (bank.seen.includes(done)) return { repeated:true, cents:0 };
    if (bank.tickets[id] !== fingerprint(game,config) || !bank.seen.includes(id))
      throw new Error('This board has no matching practice entry on this device.');
    delete bank.tickets[id];
    return post(bank,done,statement.totals[0],'Prize',info);
  });
}

export function awardBonus(id, cents, info, kind = 'Huddle bonus') {
  return serialized(() => {
    if (!valid(cents) || cents < 0 || cents > 10000) throw new Error('Invalid practice bonus.');
    return post(readBank(),'bonus:'+id,cents,kind,info);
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
