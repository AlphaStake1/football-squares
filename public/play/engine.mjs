// Legacy simulations and challenge links replay from their seed and matchup.
// In version 3, seed identifies the board. Only completed draws are recorded.
// Quick Three remains the default. The limit alone never selects Quick Five:
// scheduled and hosted boards can also have a five-square cap.
export function pickLimit(game) { return game?.limit === 10 ? 10 : game?.limit === 5 ? 5 : 3; }
export function validQuickMode(game) {
  return !('quickFive' in game) || (Object.hasOwn(game, 'quickFive') && game.quickFive === true &&
    game.version === 3 && game.limit === 5 && !('turn' in game) && !('players' in game) &&
    !game.fixture && !game.tier);
}
const MATCHUPS = [
  { touchdown: 0.20, fieldGoal: 0.15 },
  { touchdown: 0.24, fieldGoal: 0.12 },
  { touchdown: 0.16, fieldGoal: 0.18 },
  { touchdown: 0.27, fieldGoal: 0.13 },
];

function randomFor({ seed, match }, stream) {
  // Mulberry32. The 32-bit arithmetic is identical in the browser and Node.
  let state = seed ^ Math.imul(match + 1, 0x9e3779b9) ^ Math.imul(stream, 0x85ebca6b);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isDraw = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
function entropy() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
}

// Expand one independent Web Crypto value with a small, reproducible sfc32
// stream. Its four words are local to this operation. No generator state,
// public board ID or previous draw supplies randomness for the next quarter.
function streamFor(value, domain) {
  if (!isDraw(value)) throw new TypeError('Expected a 128-bit lowercase hex draw.');
  let a = parseInt(value.slice(0, 8), 16) | 0;
  let b = parseInt(value.slice(8, 16), 16) | 0;
  let c = parseInt(value.slice(16, 24), 16) | 0;
  let d = parseInt(value.slice(24), 16) ^ Math.imul(domain, 0x9e3779b9);
  function next() {
    const result = (a + b + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + result) | 0;
    return (result >>> 0) / 4294967296;
  }
  for (let n = 0; n < 16; n++) next();
  return next;
}

function shuffle(size, random) {
  const values = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

export function createGame(seed, match = 0, limit = 3) {
  return {
    ...(limit === 5 || limit === 10 ? { limit } : {}),
    seed: seed >>> 0,
    match: Number.isInteger(match) && match >= 0 && match < MATCHUPS.length ? match : 0,
    picks: [],
    homeDigits: [],
    awayDigits: [],
    quarters: [],
    phase: 'picking',
  };
}

export function createFreshGame(seed, match = 0, limit = 3) {
  return { ...createGame(seed, match, limit), version: 3, draw: [] };
}

const isSquare = index => Number.isInteger(index) && index >= 0 && index < 100;

export function toggle(game, index) {
  if (game.phase !== 'picking' || !isSquare(index)) return game;
  // Always allow removing a selection, even when the board is at its cap.
  if (game.picks.includes(index)) {
    return { ...game, picks: game.picks.filter(pick => pick !== index) };
  }
  if (game.picks.length >= pickLimit(game)) return game;
  return { ...game, picks: [...game.picks, index] };
}

export function quickPick(game) {
  if (game.phase !== 'picking' || game.picks.length >= pickLimit(game) || !validQuickMode(game)) return game;
  const random = game.version === 3 ? streamFor(entropy(), 1) : randomFor(game, 1);
  const pool = shuffle(100, random).filter(i => !game.picks.includes(i));
  return { ...game, picks: [...game.picks, ...pool.slice(0, pickLimit(game) - game.picks.length)] };
}

function canDraw(game) {
  return game.version === 3 && validQuickMode(game) && game.phase === 'picking' && game.draw.length === 0 &&
    game.picks.length > 0 && game.picks.length <= pickLimit(game) &&
    game.picks.every(isSquare) && new Set(game.picks).size === game.picks.length;
}

// Pure draw transitions are shared with the room service and replay checks.
// Entropy belongs only in lock/advance, after a transition is accepted.
export function lockWithDraw(game, value) {
  if (!canDraw(game)) return game;
  return {
    ...game, draw: [value],
    homeDigits: shuffle(10, streamFor(value, 2)),
    awayDigits: shuffle(10, streamFor(value, 3)),
    phase: 'playing',
  };
}

export function lock(game) {
  if (game.version === 3) return canDraw(game) ? lockWithDraw(game, entropy()) : game;
  if (!validQuickMode(game) || game.phase !== 'picking' || !game.picks.length || game.picks.length > pickLimit(game)) {
    return game;
  }
  return {
    ...game,
    homeDigits: shuffle(10, randomFor(game, 2)),
    awayDigits: shuffle(10, randomFor(game, 3)),
    phase: 'playing',
  };
}

const touchdownCalls = [
  'breaks a tackle and goes all the way',
  'hauls in a fade at the back pylon',
  'gets a diving catch on fourth down',
  'turns a screen into six points',
  'punches it in from the one',
];

function simulateQuarter(game, random) {
  const previous = game.quarters.at(-1);
  const scores = { home: previous?.home ?? 0, away: previous?.away ?? 0 };
  const period = game.quarters.length + 1;
  const rates = MATCHUPS[game.match];
  const side = team => team === 'home' ? 'Home' : 'Away';
  const yards = () => 20 + Math.floor(random() * 38);
  let lastPlay;
  let headline;

  // Six alternating possessions. Report the final scoring play, including
  // whether it tied the game or changed the lead at the end of the quarter.
  const homeFirst = random() < 0.5;
  for (let i = 0; i < 6; i++) {
    // Quick Five shifts scoring chances to the final possession of each
    // team before halftime and regulation end. Six drives at 0.90 plus
    // four at 1 and two at 1.30 keep the same expected points per half.
    // Safeties, conversion odds, overtime and the number draw stay fixed.
    const pace = !game.quickFive ? 1 : period % 2 ? 0.90 : i >= 4 ? 1.30 : 1;
    const touchdown = rates.touchdown * pace, fieldGoal = rates.fieldGoal * pace;
    const team = (i % 2 === 0) === homeFirst ? 'home' : 'away';
    const opponent = team === 'home' ? 'away' : 'home';
    const margin = scores[team] - scores[opponent];
    const roll = random();
    if (roll < touchdown) {
      const call = touchdownCalls[Math.floor(random() * touchdownCalls.length)];
      const extra = random();
      const conversion = extra < 0.04 ? 0 : extra < 0.10 ? 2 : 1;
      scores[team] += 6 + conversion;
      headline = side(team) + ' touchdown';
      lastPlay = side(team) + ' ' + call + '. ' +
        ['The extra point sails wide.', 'The kick is good.', 'They run it in for two.'][conversion];
    } else if (roll < touchdown + fieldGoal) {
      scores[team] += 3;
      headline = side(team) + ' field goal';
      lastPlay = side(team) + ' splits the uprights from ' + yards() + ' yards out.';
    } else if (roll < touchdown + fieldGoal + 0.006) {
      scores[opponent] += 2;
      headline = 'Safety for ' + opponent;
      lastPlay = side(opponent) + ' traps the runner in the end zone for two points.';
      continue;
    } else {
      continue;
    }
    if (scores[team] === scores[opponent]) headline = 'All tied up';
    else if (margin <= 0 && scores[team] > scores[opponent]) {
      headline = side(team) + (period === 4 ? ' seals the win' : ' takes the lead');
    }
  }

  // The fourth result includes overtime, with one decisive score after a tie.
  let regulation;
  if (period === 4 && scores.home === scores.away) {
    regulation = { ...scores, index: game.awayDigits.indexOf(scores.away % 10) * 10 +
      game.homeDigits.indexOf(scores.home % 10) };
    const team = random() < 0.5 ? 'home' : 'away';
    const kick = random() < 0.55;
    scores[team] += kick ? 3 : 6;
    headline = side(team) + ' wins in overtime';
    lastPlay = kick
      ? side(team) + ' nails a ' + yards() + '-yard field goal for the win.'
      : side(team) + ' ends it with a walk-off touchdown.';
  }
  return {
    ...scores,
    ...(regulation ? { regulation } : {}),
    headline: headline ?? 'Defenses hold firm',
    detail: lastPlay ?? 'Both defenses force stops. The score stays put this quarter.',
  };
}

function playQuarter(game, random) {
  const result = simulateQuarter(game, random);
  const column = game.homeDigits.indexOf(result.home % 10);
  const row = game.awayDigits.indexOf(result.away % 10);
  const index = row * 10 + column;
  const quarters = [...game.quarters, { ...result, index, hit: game.picks.includes(index) }];
  return { ...game, quarters, phase: quarters.length === 4 ? 'final' : 'playing' };
}

function canAdvance(game) {
  return game.version === 3 && validQuickMode(game) && game.phase === 'playing' && game.quarters.length < 4 &&
    game.draw.length === game.quarters.length + 1;
}
export function advanceWithDraw(game, value) {
  if (!canAdvance(game)) return game;
  const random = streamFor(value, 11 + game.quarters.length);
  return playQuarter({ ...game, draw: [...game.draw, value] }, random);
}

export function advance(game) {
  if (game.version === 3) return canAdvance(game) ? advanceWithDraw(game, entropy()) : game;
  if (!validQuickMode(game) || game.phase !== 'playing' || game.quarters.length >= 4) return game;
  return playQuarter(game, randomFor(game, 11 + game.quarters.length));
}

const sameArray = (given, expected) =>
  Array.isArray(given) && given.length === expected.length &&
  expected.every((value, i) => given[i] === value);

// Follow only the freshly generated structure. Never trust stored captions,
// scores, flags, extra future values or missing regulation results.
function exactReplay(given, expected) {
  if (!expected || typeof expected !== 'object') return given === expected;
  if (!given || typeof given !== 'object' || Array.isArray(given) !== Array.isArray(expected) ||
      (Array.isArray(expected) && given.length !== expected.length)) return false;
  const keys = Object.keys(expected);
  return keys.length === Object.keys(given).length &&
    keys.every(key => Object.hasOwn(given, key) && exactReplay(given[key], expected[key]));
}

function restoreFresh(obj) {
  const count = obj.phase === 'picking' ? 0 : 1 + obj.quarters.length;
  if (!Array.isArray(obj.draw) || obj.draw.length !== count || !Array.from(obj.draw).every(isDraw) ||
      !obj.picks.every(isSquare) || new Set(obj.picks).size !== obj.picks.length) return null;
  let game = createFreshGame(obj.seed, obj.match, obj.limit);
  if (obj.limit === 3) game.limit = 3;
  if (obj.quickFive) game.quickFive = true;
  for (const index of obj.picks) game = toggle(game, index);
  if (count) game = lockWithDraw(game, obj.draw[0]);
  for (let i = 1; i < count; i++) game = advanceWithDraw(game, obj.draw[i]);
  return exactReplay(obj, game) ? game : null;
}

// Treat storage as untrusted. Replay the game instead of accepting stored
// outcomes, labels or grid axes, and discard any unrecognized properties.
export function restoreGame(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) || !validQuickMode(obj) ||
      !Number.isInteger(obj.seed) || obj.seed < 0 || obj.seed > 0xffffffff ||
      !Number.isInteger(obj.match) || obj.match < 0 || obj.match >= MATCHUPS.length ||
      !Array.isArray(obj.picks) || obj.picks.length > pickLimit(obj) ||
      !Array.isArray(obj.quarters) || obj.quarters.length > 4) return null;
  if ('version' in obj) return obj.version === 3 ? restoreFresh(obj) : null;
  if ('draw' in obj) return null;

  let game = createGame(obj.seed, obj.match, pickLimit(obj));
  for (const index of obj.picks) {
    if (!isSquare(index) || game.picks.includes(index)) return null;
    game = toggle(game, index);
  }
  if (obj.phase !== 'picking') game = lock(game);
  if (!sameArray(obj.homeDigits, game.homeDigits) ||
      !sameArray(obj.awayDigits, game.awayDigits)) return null;

  for (const stored of obj.quarters) {
    if (game.phase !== 'playing' || !stored || typeof stored !== 'object' ||
        Array.isArray(stored)) return null;
    game = advance(game);
    const actual = game.quarters.at(-1);
    // Earlier saves only included the final OT score. Rebuild regulation on
    // replay. If supplied, every field must agree with the replay.
    if (Object.keys(actual).some(key => key !== 'regulation' && actual[key] !== stored[key])) return null;
    if ('regulation' in stored && (!actual.regulation || !stored.regulation ||
        ['home', 'away', 'index'].some(key => actual.regulation[key] !== stored.regulation[key]))) return null;
  }
  return game.phase === obj.phase ? game : null;
}
