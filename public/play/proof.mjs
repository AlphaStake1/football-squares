import { createGame, lock, toggle, advance, restoreGame, validQuickMode } from './engine.mjs';

export function randomHex(length = 16) {
  return hex(crypto.getRandomValues(new Uint8Array(length)));
}
const hex = bytes => Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('');

// The commitment fixes a simulated matchup and draw, not ownership or real
// scores. A local game is reproducible, never a source of trusted randomness.
export async function commitment(seed, match, salt) {
  const data = new TextEncoder().encode(['squares-v2', seed, match, salt].join(':'));
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', data)));
}

const token = x => typeof x === 'string' && /^[a-f0-9]{32}$/.test(x);
const checksum = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);

function validTape(game, salt, final) {
  return game?.version === 3 && validQuickMode(game) && Number.isInteger(game.seed) && game.seed >= 0 && game.seed <= 0xffffffff &&
    Number.isInteger(game.match) && game.match >= 0 && game.match < 4 &&
    (game.limit === undefined || [3, 5, 10].includes(game.limit)) && token(salt) &&
    Array.isArray(game.draw) && (final ? game.draw.length === 5 && Array.from(game.draw).every(token) :
      game.draw.length >= 1 && game.draw.length <= 5 && token(game.draw[0]));
}

// Fixed-order, typed JSON with separate domains. At kickoff the public digest
// binds the rules and axes. No quarter draw exists yet. The final receipt lets a
// player compare a saved transcript. Neither checksum certifies local play,
// authenticates an issuer or prevents someone replacing the entire record.
async function drawHash(game, salt, final) {
  if (!validTape(game, salt, final)) throw new TypeError('Invalid draw transcript.');
  // Omit the tag on standard games to preserve every existing v3 checksum.
  const fields = ['football-squares', 3, final ? 'receipt' : 'commitment',
    game.seed, game.match, game.limit ?? 3, ...(game.quickFive ? ['quick-five'] : []),
    salt, ...game.draw.slice(0, final ? 5 : 1)];
  const data = new TextEncoder().encode(JSON.stringify(fields));
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', data)));
}
export const drawCommitment = (game, salt) => drawHash(game, salt, false);
export const drawReceipt = (game, salt) => drawHash(game, salt, true);

async function verifyFresh(proof) {
  const { seed, match, limit, draw, salt, digest, receipt, homeDigits, awayDigits, quarters } = proof;
  if (!validTape(proof, salt, true) || !checksum(digest) || !checksum(receipt) ||
      (proof.phase !== undefined && proof.phase !== 'final') ||
      (proof.turn !== undefined && proof.turn !== 4) ||
      !Array.isArray(quarters) || quarters.length !== 4) return false;

  // Public proofs and room projections omit personal picks. Replay with one
  // neutral pick and replace only its derivative hit flag for the comparison.
  // All other outcomes, including the exact regulation result, must match.
  const game = restoreGame({
    version: 3, seed, match, ...(limit === undefined ? {} : { limit }),
    ...(proof.quickFive ? { quickFive: true } : {}),
    phase: 'final', draw, homeDigits, awayDigits, picks: [0],
    quarters: quarters.map(q => ({ ...q, hit: q?.index === 0 })),
  });
  if (!game) return false;
  const [opening, final] = await Promise.all([drawCommitment(game, salt), drawReceipt(game, salt)]);
  return opening === digest && final === receipt;
}

export async function verifyDraw(proof) {
  if (!proof || typeof proof !== 'object' || Array.isArray(proof)) return false;
  if ('axisDigest' in proof) {
    // Rooms publish the crowd fingerprint at creation and the score-axis
    // fingerprint at lock. Both are checked against the final transcript.
    if (proof.version!==3 || proof.turn!==4 || !checksum(proof.axisDigest) || !validTape(proof,proof.salt,true)) return false;
    if (await commitment(proof.seed,proof.match,proof.salt)!==proof.digest) return false;
    return verifyFresh({...proof,digest:proof.axisDigest});
  }
  if ('version' in proof) return proof.version === 3 && verifyFresh(proof);
  if ('draw' in proof || 'receipt' in proof || 'quickFive' in proof) return false;
  const { seed, match, salt, digest, homeDigits, awayDigits, quarters } = proof;
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
      !Number.isInteger(match) || match < 0 || match > 3 ||
      !/^[a-f0-9]{32}$/.test(salt) || !Array.isArray(quarters) || quarters.length !== 4) return false;
  if (await commitment(seed, match, salt) !== digest) return false;
  let g = lock(toggle(createGame(seed, match), 0));
  const eq = (a, b) => Array.isArray(b) && b.length === a.length && a.every((n,i) => n === b[i]);
  if (!eq(g.homeDigits, homeDigits) || !eq(g.awayDigits, awayDigits)) return false;
  return quarters.every(q => {
    g = advance(g);
    const expected = g.quarters.at(-1);
    return ['home','away','index'].every(k => expected[k] === q?.[k] &&
      expected.regulation?.[k] === q?.regulation?.[k]);
  });
}
