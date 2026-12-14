import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { advance, createGame, lock, toggle } from '../public/play/engine.mjs';
import { terms, tiers, groupBonus, settle } from '../public/play/pool.mjs';
import { commitment } from '../public/play/proof.mjs';
import { getFixture } from '../public/play/season-fixtures.mjs';
import { cards } from '../public/play/studio-store.mjs';
import { reactions, announcements, colors, boosts, roomLifetime, isRoomId, isKey, validLabel } from '../public/play/room-options.mjs';

const markers = new Set(cards.filter(x => !x.private).map(x => x.id));
const token = (bytes = 32) => randomBytes(bytes).toString('hex');
const digest = value => createHash('sha256').update(value).digest('hex');
const within = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
const missing = 'This invitation is invalid, closed or expired.';
const expired = (id, now) => Number(id.slice(0, 13)) + roomLifetime <= now;
const prefix = 'huddle-v2/';
const msg = (text, code = 400) => { throw new RoomError(text, code); };
class RoomError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

// Capabilities stay with the participants. The store holds an opaque ciphertext,
// its nonce and its authentication tag. Bind the ciphertext to the locator.
function seal(id, key, content) {
  const iv = randomBytes(12);
  const enc = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
  enc.setAAD(Buffer.from(id));
  const data = Buffer.concat([enc.update(JSON.stringify(content)), enc.final()]);
  return Buffer.concat([iv, enc.getAuthTag(), data]).toString('base64');
}
function open(id, key, encoded) {
  try {
    const buf = Buffer.from(encoded, 'base64');
    const dec = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), buf.subarray(0,12));
    dec.setAAD(Buffer.from(id));
    dec.setAuthTag(buf.subarray(12,28));
    return JSON.parse(Buffer.concat([dec.update(buf.subarray(28)), dec.final()]).toString('utf8'));
  } catch { msg(missing, 404); }
}

function person(x, auth, people) {
  if (!validLabel(x.name)) msg('Use a nickname of 1–16 letters or numbers, spaces, hyphens or underscores.');
  const norm = n => n.normalize('NFKC').toUpperCase().replace(/\s+/g, ' ');
  if (people.some(p => norm(p.name) === norm(x.name))) msg('That nickname is taken. Try another.', 409);
  return {
    id: token(8), name: x.name, auth, marker: markers.has(x.marker) ? x.marker : '',
    vip: x.vip === true, picks: [], ready: false, cheer: '', left: false,
  };
}
function announce(r, who, event) {
  r.events.unshift({ who, event });
  r.events.length = Math.min(12, r.events.length);
}
async function createRoom(x, now, store, auth) {
  if (!validLabel(x.title, 28) || !tiers.includes(x.tier) || !within(x.match, 4) ||
      !colors.includes(x.color) || !boosts.includes(x.boost)) msg('Choose a title, matchup, room color, crowd and tier.');
  const fixture = typeof x.fixture === 'string' && x.fixture.length <= 48 && getFixture(x.fixture);
  if (x.fixture && !fixture) msg('Choose a known matchup.');
  const rules = terms(x.tier, true, x.vipOnly === true);
  const cap = x.cap ?? 5;
  if (!within(cap, 11) || cap === 0) msg('Choose a limit from 1 to 10.');
  if (rules.vipOnly && x.vip !== true) msg('Activate a free VIP pass first.');
  const owner = person(x, auth, []);
  const id = now + '-' + token(16), key = token();
  const seed = randomBytes(4).readUInt32BE(), salt = token(16);
  const r = {
    title: x.title, match: fixture ? fixture.match : x.match, fixture: fixture?.id || '',
    color: x.color, boost: x.boost, rules, cap, players: [owner], invite: token(),
    turn: 0, locked: false, rev: 1, seed, salt, events: [], announcement: announcements[0],
  };
  r.digest = await commitment(seed, r.match, salt);
  announce(r, owner.id, 'opened the room');
  const saved = await store.setJSON(prefix + id, seal(id, key, r), { onlyIfNew: true });
  if (!saved.modified) msg('Try creating a room again.', 409);
  return { ...project(id, r, 0), id, key };
}

function projection(r) {
  const rules = r.rules;
  const real = r.players.reduce((n, p) => n + p.picks.length, 0);
  const fill = r.boost === boosts[2] ? real : r.boost === boosts[1] ? 100 : Math.max(real, rules.min);
  return { real, fill, crowd: fill - real };
}
// Each seated player needs at least one square to mark Ready. Reserve that
// space even while another player is finishing a Quick pick.
const openSquares = r => 100 - r.players.reduce((n,p)=>n+Math.max(1,p.picks.length),0);
function pickLimit(r, player) {
  return Math.min(r.cap, player.vip ? 10 : 5, openSquares(r) + Math.max(1,player.picks.length));
}
function project(id, r, seat) {
  const {title, match, fixture, color, boost, rules, digest: proof, rev, locked, turn, announcement} = r;
  const room = {
    title, match, fixture, color, boost, rules, digest: proof, locked, turn, rev,
    announcement, cap:r.cap, allowance:Math.max(5000,rules.tier*r.cap), count: r.players.length, expires: Number(id.slice(0, 13)) + roomLifetime,
    openSeats:locked ? 0 : Math.min(20-r.players.length,openSquares(r)),
    ...projection(r),
  };
  if (seat < 0) return room; // Room preview never discloses its roster.
  room.me = seat;
  room.pickLimit = pickLimit(r,r.players[seat]);
  if (!seat && !locked) room.invite = r.invite;
  room.players = r.players.map(({auth, ...player}) => player);
  room.events = r.events;
  room.bonus = groupBonus(r.players.length, r.players.filter(p => p.cheer).length);
  if (locked) {
    let g = lock(toggle(createGame(r.seed, match), 0));
    for (let i = 0; i < turn; i++) g = advance(g);
    room.homeDigits = g.homeDigits;
    room.awayDigits = g.awayDigits;
    room.quarters = g.quarters.map(({hit, ...q}) => q);
    if (turn === 4) {
      room.seed = r.seed;
      room.salt = r.salt;
      room.statement = settle(g, rules, r.players, room.fill);
    }
  }
  return room;
}
function unlink(r, seat) {
  const p = r.players[seat];
  r.events = r.events.filter(e => e.who !== p.id);
  if (!r.locked) r.players.splice(seat, 1);
  else {
    // Keep only the anonymous picks and tier status needed by the fixed draw.
    // The count of team reactions is preserved without storing the phrase.
    Object.assign(p, { name: 'Former player', id: token(8), auth: '', marker: '', left: true,
      cheer: p.cheer ? 'Cheered' : '' });
  }
  announce(r, '', 'A player left');
}
function edit(r, x, seat) {
  const p = r.players[seat];
  // A guest can have this seat open in more than one tab. A room-level
  // revision would also reject unrelated players' independent edits. Check
  // the original seat selection on every ETag retry instead. Older clients
  // that did not supply a selection snapshot retain their existing behavior.
  if (!r.locked && (x.action === 'pick' || x.action === 'unready') &&
      Object.hasOwn(x, 'expectedPicks') &&
      (!Array.isArray(x.expectedPicks) || x.expectedPicks.length !== p.picks.length ||
       p.picks.some((value,i) => x.expectedPicks[i] !== value))) {
    msg('Your picks changed in another tab. Review your squares and try again.', 409);
  }
  if (x.action === 'leave') {
    if (!seat) msg('Hosts can close the room for everyone.');
    unlink(r, seat);
    return;
  }
  if (x.action === 'cheer') {
    if (r.turn === 4 || !reactions.includes(x.value)) msg('Choose a reaction before the final.');
    p.cheer = x.value;
    announce(r, p.id, p.cheer);
    return;
  }
  if (x.action === 'pick') {
    if (r.locked || p.ready) msg('Your picks are locked. Choose Edit picks before kickoff.', 409);
    const max = Math.min(r.cap,p.vip ? 10 : 5);
    if (!Array.isArray(x.picks) || x.picks.length > max || new Set(x.picks).size !== x.picks.length ||
        !x.picks.every(i => within(i, 100))) msg('Pick up to ' + (max===5?'five':max) + ' different squares.');
    if (x.picks.length > pickLimit(r,p)) msg('Leave at least one square for every other player. Refresh and try again.', 409);
    if (r.players.some(other => other !== p && other.picks.some(i => x.picks.includes(i))))
      msg('Someone just took that square. Refresh and choose another.', 409);
    if (x.ready && !x.picks.length) msg('Choose a square first.');
    p.picks = x.picks;
    p.ready = x.ready === true;
    if (p.ready) announce(r, p.id, 'is ready');
    return;
  }
  if (x.action === 'unready' && !r.locked) { p.ready = false; return; }
  if (seat !== 0) msg('Only the host can do that.', 403);
  if (x.action === 'announce' && announcements.includes(x.value)) {
    r.announcement = x.value;
    announce(r, p.id, x.value);
  } else if (x.action === 'advance') {
    if (!r.locked || r.turn >= 4 || x.turn !== r.turn) msg('The scoreboard changed. Refresh first.', 409);
    announce(r, p.id, 'played Q' + (++r.turn));
  } else if (r.locked) msg('The board is locked.', 409);
  else if (x.action === 'rotate') {
    r.invite = token();
    announce(r, p.id, 'renewed the invitation');
  } else if (x.action === 'remove') {
    const n = r.players.findIndex(member => member.id === x.member);
    if (n <= 0) msg('Choose a guest currently in the room.');
    unlink(r, n);
    r.invite = token();
  } else if (x.action === 'boost' && boosts.includes(x.value)) {
    if (r.players.some(player => player.ready)) msg('All players must be editing before changing the fill.');
    r.boost = x.value;
    announce(r, p.id, 'set ' + x.value);
  } else if (x.action === 'lock') {
    if (r.players.length < 2 || !r.players.every(member => member.ready && member.picks.length))
      msg('At least two players must join and everyone must be ready.');
    if (projection(r).fill < r.rules.min) msg('Players only needs 97 squares. Edit picks to change the crowd.');
    r.locked = true;
    r.invite = '';
    announce(r, p.id, 'locked the board');
  } else msg('Unknown action.');
}

export async function operate(store, x, now = Date.now()) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) msg('Invalid room request.');
  if (x.action !== 'peek' && !isKey(x.secret)) msg('This seat is unavailable.', 403);
  const auth = x.action === 'peek' ? null : digest(x.secret);
  if (x.action === 'create') return createRoom(x, now, store, auth);
  const {id, key} = x;
  if (!isRoomId(id) || !isKey(key) || Number(id.slice(0,13)) > now + 60000) msg(missing, 404);
  const locator = prefix + id;
  if (expired(id,now)) { await store.delete(locator); msg(missing, 404); }
  for (let attempt = 0; attempt < 5; attempt++) {
    const saved = await store.getWithMetadata(locator, { type: 'json', consistency: 'strong' });
    if (!saved?.data || !saved.etag) msg(missing, 404);
    const r = open(id, key, saved.data);
    let seat = r.players.findIndex(p => p.auth === auth);
    if (x.action === 'peek' || (x.action === 'join' && seat < 0)) {
      if (r.locked || !isKey(x.invite) || x.invite !== r.invite) msg(missing, 404);
      if (x.action === 'peek') return project(id, r, -1);
      if (r.players.length >= 20) msg('This room has 20 players.', 409);
      if (openSquares(r) <= 0) msg('All available squares are taken. Ask the host for a new board.', 409);
      if (r.rules.vipOnly && x.vip !== true) msg('Activate a free VIP pass first.');
      const guest = person(x, auth, r.players);
      seat = r.players.push(guest) - 1;
      announce(r, guest.id, 'joined');
    } else {
      if (seat < 0) msg('This seat is unavailable.', 403);
      if (x.action === 'read' || x.action === 'join')
        return x.rev === r.rev ? {unchanged: true} : project(id, r, seat);
      if (x.action === 'close' && !seat) { await store.delete(locator); return {closed: true}; }
      edit(r, x, seat);
    }
    r.rev++;
    const savedChange = await store.setJSON(locator, seal(id, key, r), { onlyIfMatch: saved.etag });
    if (savedChange.modified) return x.action === 'leave' ? {left: true} : project(id, r, seat);
  }
  msg('The room changed. Please refresh and try again.', 409);
}

export async function prune(store, now = Date.now()) {
  // Omitting paginate makes the Blobs SDK collect every page before
  // returning. Keep one sweep small. Expiry is also checked on every access.
  const pages = await store.list({ prefix, paginate:true });
  const stale = [];
  let scanned = 0;
  for await (const {blobs} of pages) {
    for (const {key} of blobs) {
      const id = key.slice(prefix.length);
      if (key.startsWith(prefix) && isRoomId(id) && expired(id, now)) stale.push(key);
      if (stale.length === 32) break;
    }
    if (stale.length === 32 || ++scanned === 2) break;
  }
  await Promise.all(stale.map(k => store.delete(k)));
}

export async function handle(request, store, origin = new URL(request.url).origin, context) {
  const reply = (json, status = 200) => Response.json(json, { status, headers: {
    'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin',
  } });
  try {
    if (request.method !== 'POST') msg('Use a room action.', 405);
    if (request.headers.get('origin') !== origin ||
        !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) msg('Use this site to play.', 403);
    const limit = 4096;
    if (Number(request.headers.get('content-length')) > limit) msg('Request too large.', 413);
    const reader = request.body?.getReader();
    if (!reader) msg('Missing request.');
    const blocks = [];
    let size = 0;
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); msg('Request too large.', 413); }
      blocks.push(value);
    }
    let data;
    try { data = JSON.parse(Buffer.concat(blocks).toString('utf8')); }
    catch { msg('Invalid request.'); }
    const result = await operate(store, data);
    if (data.action === 'create') {
      // The response carries the host's only copy of this new room's key.
      // A slow or failed cleanup must never delay or invalidate that response.
      const cleanup = prune(store).catch(() => {});
      try { context?.waitUntil?.(cleanup); } catch { /* Optional background hook. */ }
    }
    return reply(result);
  } catch (err) {
    if (err instanceof RoomError) return reply({error: err.message}, err.status);
    return reply({error: 'The room service is temporarily unavailable. Try again or play on one device.'}, 503);
  }
}
