import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { advance, createGame, createFreshGame, lock, toggle } from '../public/play/engine.mjs';
import { terms, tiers, estimate, seating, groupBonus, settle } from '../public/play/pool.mjs';
import { commitment, drawCommitment, drawReceipt } from '../public/play/proof.mjs';
import { getFixture } from '../public/play/season-fixtures.mjs';
import { cards } from '../public/play/studio-store.mjs';
import { reactions, announcements, colors, boosts, roomLifetime, roomCalls, isRoomId, isKey, validLabel } from '../public/play/room-options.mjs';
import { rankSeats } from '../public/play/community-standings.mjs';

const markers = new Set(cards.filter(x => !x.private).map(x => x.id));
const token = (bytes = 32) => randomBytes(bytes).toString('hex');
const digest = value => createHash('sha256').update(value).digest('hex');
const within = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
const missing = 'This invitation is invalid, closed or expired.';
const expired = (id, now) => Number(id.slice(0, 13)) + roomLifetime <= now;
const prefix = 'huddle-v2/';
const retiredLimit = 64;
// The random invitation scopes each digest to this room and link. These
// values cannot identify a guest in another room or authorize a request.
const retiredSeat = (r,auth) => digest(r.invite + ':' + auth);
function renewInvitation(r) {
  r.invite = token();
  delete r.retired;
}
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
  if (x.calls !== undefined && typeof x.calls !== 'boolean') msg('Choose whether to enable quarter calls.');
  if (x.seats !== undefined && x.seats !== 2 && x.seats !== 20) msg('Choose a friend game or a group room.');
  if (x.seats === 2 && x.boost === boosts[2]) msg('Choose a simulated crowd for a two-player room.');
  if (rules.vipOnly && x.vip !== true) msg('Activate a free VIP pass first.');
  const owner = person(x, auth, []);
  const id = now + '-' + token(16), key = token();
  const seed = randomBytes(4).readUInt32BE(), salt = token(16);
  const r = {
    title: x.title, match: fixture ? fixture.match : x.match, fixture: fixture?.id || '',
    color: x.color, boost: x.boost, rules, cap, players: [owner], invite: token(),
    ...(x.calls ? {calls:true} : {}), ...(x.seats===2 ? {seats:2} : {}),
    turn: 0, locked: false, rev: 1, version: 3, seed, salt, events: [], announcement: announcements[0],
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

// In practice the host declares the cutoff. A full, confirmed human
// lineup closes automatically, without counting draft or crowd positions.
function lockLineup(r, automatic) {
  const { fill } = projection(r);
  const split = estimate(r.rules,fill);
  if (!split.ready) msg('Players only needs '+r.rules.min+' squares. Edit picks to change the crowd.');
  if (r.rules.coverage && split.houseAfterCover < 0) msg('The House cannot cover this board.');
  const table = seating(r.seed,r.players,fill,r.rules.vipOnly);
  r.coveredPicks = table.flatMap((seat,i)=>seat===null ? [i] : []);
  // The opening seed places the practice crowd. Both axis draws use fresh
  // entropy only after every position has an owner. Store the draw once so
  // reads and competing writes cannot reroll an accepted lineup.
  if (r.version === 3) r.game = lock(toggle(createFreshGame(r.seed,r.match),0));
  r.locked = true;
  if (r.calls) r.ballots = [];
  r.invite = '';
  delete r.retired;
  delete r.lineupRevision;
  for (const player of r.players) delete player.pickRevision;
  announce(r, automatic ? '' : r.players[0].id, automatic ? 'Sold out · board locked' : 'locked the board');
}
// Each seated player needs at least one square to mark Ready. Reserve that
// space even while another player is finishing a Quick pick.
const openSquares = r => 100 - r.players.reduce((n,p)=>n+Math.max(1,p.picks.length),0);
function pickLimit(r, player) {
  return Math.min(r.cap, player.vip ? 10 : 5, openSquares(r) + Math.max(1,player.picks.length));
}

// Ballots are stored inside the encrypted room, indexed by quarter and seat.
// Seats only become fixed at lock. Never spread this data into the roster,
// activity feed or preview. Each seat can see only its own pending choice.
export function projectCalls({players, quarters, turn, me}, ballots) {
  const played = quarters.slice(0,turn);
  const correct = players.map(()=>0);
  const results = played.map((q,i)=>{
    // One call for all of Q4 including OT. The direct-hit count separately
    // includes both the regulation tie and the deciding square.
    const home = q.home - (played[i-1]?.home ?? 0);
    const away = q.away - (played[i-1]?.away ?? 0);
    const winner = home > away ? 'home' : home < away ? 'away' : 'tie';
    const choices = players.map((_,seat)=>{
      const choice = ballots[i]?.[seat] ?? null;
      if (choice===winner) correct[seat]++;
      return choice;
    });
    return {home,away,winner,choices};
  });
  const current = turn < 4 ? ballots[turn] : null;
  return {
    results, standings:rankSeats(players,played,correct),
    mine:current?.[me] ?? null,
    submitted:players.map((p,i)=>!p.left && Boolean(current?.[i])),
  };
}

function project(id, r, seat) {
  const {title, match, fixture, color, boost, rules, digest: proof, rev, locked, turn, announcement} = r;
  const room = {
    title, match, fixture, color, boost, rules, digest: proof, locked, turn, rev,
    ...(r.version === 3 ? { version:3 } : {}),
    announcement, cap:r.cap, allowance:Math.max(5000,rules.tier*r.cap), count: r.players.length, expires: Number(id.slice(0, 13)) + roomLifetime,
    ...(r.calls ? {calls:true} : {}), ...(r.seats===2 ? {seats:2} : {}),
    openSeats:locked ? 0 : Math.min((r.seats || 20)-r.players.length,openSquares(r)),
    ...projection(r),
  };
  if (seat < 0) return room; // Room preview never discloses its roster.
  room.me = seat;
  room.pickLimit = pickLimit(r,r.players[seat]);
  if (!locked) {
    room.pickRevision = r.players[seat].pickRevision ?? 0;
    if (!seat) {
      room.invite = r.invite;
      room.lineupRevision = r.lineupRevision ?? 0;
    }
  }
  room.players = r.players.map(({auth, pickRevision, ...player}) => player);
  room.events = r.events;
  room.bonus = groupBonus(r.players.length, r.players.filter(p => p.cheer).length);
  if (locked) {
    room.coveredPicks = r.coveredPicks ?? seating(r.seed,r.players,room.fill,rules.vipOnly)
      .flatMap((seat,i)=>seat===null ? [i] : []);
    let g = r.game;
    if (r.version === 3) {
      room.axisDigest = r.axisDigest;
      if (turn === 4) { room.draw = g.draw; room.receipt = r.receipt; }
    } else {
      // Rooms opened before this release retain their original replay.
      g = lock(toggle(createGame(r.seed, match), 0));
      for (let i = 0; i < turn; i++) g = advance(g);
    }
    room.homeDigits = g.homeDigits;
    room.awayDigits = g.awayDigits;
    room.quarters = g.quarters.map(({hit, ...q}) => q);
    if (r.calls) room.callState = projectCalls(room,r.ballots);
    if (turn === 4) {
      room.seed = r.seed;
      room.salt = r.salt;
      room.statement = settle(g, rules, r.players, room.fill);
    }
  }
  return room;
}
function unlink(r, seat, removed = false) {
  const p = r.players[seat];
  r.events = r.events.filter(e => e.who !== p.id);
  if (!r.locked) {
    r.players.splice(seat, 1);
    if (removed) renewInvitation(r);
    else if ((r.retired?.length ?? 0) >= retiredLimit) {
      // Retiring the link invalidates every delayed join it could admit.
      // Never drop an old digest while the associated link is still valid.
      renewInvitation(r);
      announce(r,'','Guest link renewed. The host can share the new invitation.');
    } else (r.retired ??= []).push(retiredSeat(r,p.auth));
  } else {
    // Locked picks and any sealed calls stay with the anonymous seat.
    // The count of team reactions is preserved without storing the phrase.
    Object.assign(p, { name: 'Former player', id: token(8), auth: '', marker: '', left: true,
      cheer: p.cheer ? 'Cheered' : '' });
  }
  announce(r, '', 'A player left');
}
function edit(r, x, seat) {
  const p = r.players[seat];
  // Keep validating the selection snapshot sent by older clients, in
  // addition to the seat revision pinned across storage retries below.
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
  if (x.action === 'call') {
    if (!r.calls) msg('This room plays without quarter calls.');
    if (!r.locked || r.turn>=4 || x.turn!==r.turn) msg('That quarter is not open for calls. Refresh first.',409);
    if (!roomCalls.includes(x.value)) msg('Choose Home, Tie, Away or Pass.');
    const row = r.ballots[r.turn] ??= [];
    if (row[seat]) msg('Your call is already sealed. Refresh to see it.',409);
    row[seat] = x.value;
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
    if (p.ready && r.players.every(member=>member.ready) && projection(r).real===100)
      lockLineup(r,true);
    return;
  }
  if (x.action === 'unready') {
    if (r.locked) msg('The host locked this board. Refresh for the latest score.',409);
    p.ready = false;
    return;
  }
  if (seat !== 0) msg('Only the host can do that.', 403);
  if (x.action === 'announce' && announcements.includes(x.value)) {
    r.announcement = x.value;
    announce(r, p.id, x.value);
  } else if (x.action === 'advance') {
    if (!r.locked || r.turn >= 4 || x.turn !== r.turn) msg('The scoreboard changed. Refresh first.', 409);
    if (r.calls && r.players.some((player,i)=>!player.left && !r.ballots[r.turn]?.[i]))
      msg('Wait for everyone to call or pass before playing this quarter.',409);
    if (r.version === 3) r.game = advance(r.game);
    announce(r, p.id, 'played Q' + (++r.turn));
  } else if (r.locked) msg('The board is locked.', 409);
  else if (x.action === 'rotate') {
    renewInvitation(r);
    announce(r, p.id, 'renewed the invitation');
  } else if (x.action === 'remove') {
    const n = r.players.findIndex(member => member.id === x.member);
    if (n <= 0) msg('Choose a guest currently in the room.');
    unlink(r, n, true);
  } else if (x.action === 'boost' && boosts.includes(x.value)) {
    if (r.seats===2 && x.value===boosts[2]) msg('Choose a simulated crowd for a two-player room.');
    if (r.players.some(player => player.ready)) msg('All players must be editing before changing the fill.');
    r.boost = x.value;
    announce(r, p.id, 'set ' + x.value);
  } else if (x.action === 'lock') {
    if (r.players.length < 2 || !r.players.every(member => member.ready && member.picks.length))
      msg('At least two players must join and everyone must be ready.');
    lockLineup(r,false);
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
  let attempts = 5, previousCount;
  const editing = x.action === 'pick' || x.action === 'unready';
  let pickRevision = x.expectedPickRevision, lineupRevision = x.expectedLineupRevision;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const saved = await store.getWithMetadata(locator, { type: 'json', consistency: 'strong' });
    if (!saved?.data || !saved.etag) msg(missing, 404);
    const r = open(id, key, saved.data);
    let seat = r.players.findIndex(p => p.auth === auth);
    if (x.action === 'peek' || (x.action === 'join' && seat < 0)) {
      if (r.locked || !isKey(x.invite) || x.invite !== r.invite) msg(missing, 404);
      if (x.action === 'peek') return project(id, r, -1);
      if (r.retired?.includes(retiredSeat(r,auth)))
        msg('That seat already left. Reopen the invitation to join with a new seat.',403);
      if (r.players.length >= (r.seats || 20)) msg(r.seats===2 ? 'Both seats are taken.' : 'This room has 20 players.', 409);
      if (openSquares(r) <= 0) msg('All available squares are taken. Ask the host for a new board.', 409);
      if (r.rules.vipOnly && x.vip !== true) msg('Activate a free VIP pass first.');
      if (r.calls && x.acceptCalls !== true) msg('Agree to call or pass each quarter before joining.');
      const guest = person(x, auth, r.players);
      seat = r.players.push(guest) - 1;
      announce(r, guest.id, 'joined');
    } else {
      if (seat < 0) msg('This seat is unavailable.', 403);
      if (x.action === 'read' || x.action === 'join')
        return x.rev === r.rev ? {unchanged: true} : project(id, r, seat);
      if (x.action === 'close' && !seat) { await store.delete(locator); return {closed: true}; }
      // A selection may change and return to the same squares. Pin the
      // first observed version for clients without an explicit revision.
      // A change from another seat does not invalidate this player's edit.
      if (!r.locked && editing) {
        const current = r.players[seat].pickRevision ?? 0;
        if (pickRevision === undefined) pickRevision = current;
        if (pickRevision !== current)
          msg('Your picks or Ready status changed in another tab. Review your squares and try again.',409);
      }
      if (!r.locked && seat===0 && x.action==='lock') {
        const current = r.lineupRevision ?? 0;
        if (lineupRevision === undefined) lineupRevision = current;
        if (lineupRevision !== current)
          msg('The lineup changed. Review the updated players, picks and crowd before locking.',409);
      }
      edit(r, x, seat);
      if (r.version === 3 && r.locked && !r.axisDigest)
        r.axisDigest = await drawCommitment(r.game,r.salt);
      if (r.version === 3 && r.turn === 4 && !r.receipt)
        r.receipt = await drawReceipt(r.game,r.salt);
      if (editing && !r.locked) r.players[seat].pickRevision = pickRevision+1;
    }
    r.rev++;
    if (!r.locked && (editing || ['join','leave','remove','boost'].includes(x.action)))
      r.lineupRevision = r.rev;
    const savedChange = await store.setJSON(locator, seal(id, key, r), { onlyIfMatch: saved.etag });
    if (savedChange.modified) return x.action === 'leave' ? {left: true} : project(id, r, seat);
    if (x.action === 'call') {
      // A new quarter can prompt 20 replies at once. Space conflicting
      // writers by seat. Allow an extra retry only when another response
      // made progress, with a hard ceiling of one attempt per possible seat.
      // Every retry rechecks the active turn and the immutable seat choice.
      const count = r.ballots[r.turn].filter(Boolean).length;
      if (previousCount !== undefined && count > previousCount) attempts = Math.min(20, attempts+1);
      previousCount = count;
      if (attempt+1 < attempts) await new Promise(resolve=>setTimeout(resolve,5*(seat+1)));
    }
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
