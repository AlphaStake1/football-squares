import { createGame, lock, toggle, advance } from './engine.mjs';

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

export async function verifyDraw({ seed, match, salt, digest, homeDigits, awayDigits, quarters }) {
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
