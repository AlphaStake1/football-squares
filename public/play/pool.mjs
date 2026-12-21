// Practice credits are non-transferable game counters. All amounts in a
// statement are integer hundredths. This module is also used by the room server.
import { periodResults } from './scoring.mjs';

export const tiers = [5, 10, 20, 50, 100, 250, 500, 1000];
export const fmt = cents => (cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const family = tier => tier < 20 ? 'Casual' : tier < 100 ? 'Regular' : 'High roller';

export function terms(tier, community = false, vipOnly = false) {
  if (!tiers.includes(tier)) throw new RangeError('Unknown entry tier');
  const premium = tier >= (community ? 50 : 100);
  const host = community ? (premium ? 5 : 3) : 0;
  const house = community ? (premium && !vipOnly ? 3 : 2) : (premium ? 8 : 5);
  const vip = community ? (premium ? 3 : 0) : 5;
  const reserved = community && premium && vipOnly ? 3 : 0;
  // Only the ten-credit community example has an agreed full-pool guarantee.
  // Store the version in each room so an older room keeps its original terms.
  const covered = community && tier === 10;
  return {
    tier, community, min: covered ? 98 : community || premium ? 97 : 95,
    ...(covered ? { coverage:'full-pool-v1' } : {}),
    vipOnly: premium && (!community || vipOnly),
    house, host, vip, reserved, players: 100 - house - host - reserved,
  };
}

export function estimate(rules, fill) {
  if (!Number.isInteger(fill) || fill < 0 || fill > 100) throw new RangeError('Invalid fill count');
  const paid = fill * rules.tier * 100;
  const full = !rules.community || (rules.coverage && fill>=rules.min);
  const gross = full ? rules.tier * 10000 : paid;
  const house = gross * rules.house / 100;
  return {
    gross, paid, guarantee: gross - paid, ready: fill >= rules.min,
    playerPool: gross * rules.players / 100,
    host: gross * rules.host / 100, house,
    ...(rules.coverage ? {houseAfterCover:house-(gross-paid)} : {}),
    reserved: gross * rules.reserved / 100,
  };
}

// Allocate any fractional hundredths by largest remainder, breaking ties in
// period order. The pieces always sum to the supplied amount.
export function portions(amount, weights) {
  const total = weights.reduce((s, w) => s + w, 0);
  if (!Number.isSafeInteger(amount) || amount < 0 || total <= 0) throw new RangeError('Invalid split');
  const result = weights.map(w => Math.floor(amount * w / total));
  const priority = weights.map((w, i) => ({i, rem: (amount * w) % total}))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  const remaining = amount - result.reduce((s, n) => s + n, 0);
  for (let j = 0; j < remaining; j++) result[priority[j].i]++;
  return result;
}

// Additional seats belong to a simulated crowd. A generated seat is never
// represented as a live member and never earns a social bonus.
export function seating(seed, players, fill, vipOnly = false) {
  const seats = Array(100).fill(null);
  let count = 0;
  players.forEach((p, seat) => {
    if (vipOnly && !p.vip) throw new RangeError('VIP pass required');
    for (const i of p.picks) {
      if (!Number.isInteger(i) || i < 0 || i > 99 || seats[i]) throw new RangeError('Invalid or duplicate square');
      seats[i] = { seat, vip: !!p.vip, crowd: false };
      count++;
    }
  });
  if (!Number.isInteger(fill) || fill < count || fill > 100) throw new RangeError('Invalid fill count');
  let s = (seed ^ 0x4cf5ad43) >>> 0;
  const empty = seats.flatMap((v, i) => v ? [] : [i]);
  while (count < fill) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const i = empty.splice(s % empty.length, 1)[0];
    seats[i] = { seat: -1, vip: vipOnly || s % 9 === 1, crowd: true };
    count++;
  }
  return seats;
}

// The receipt already balances carry within gross. On covered boards all
// carry funds occasional bonuses. Other tiers can have unrelated carry.
export function bonusPoolContribution(rules, statement) {
  return rules.coverage ? statement.carry : 0;
}

// Direct hits only. Unclaimed community shares settle once, after the final.
// A quarter won twice by the same seat counts twice in the equal split.
export function settle(game, rules, players, fill) {
  if (game.phase !== 'final' || game.quarters?.length !== 4) throw new Error('Play all four quarters first');
  const split = estimate(rules, fill);
  if (!split.ready) throw new Error('Board is below its launch threshold');
  const table = seating(game.seed, players, fill, rules.vipOnly);
  const periods = periodResults(game);
  const weights = periods.length === 5 ? [30, 50, 30, 45, 45] : [30, 50, 30, 90];
  const prizes = portions(split.playerPool, weights);
  const reserve = portions(split.reserved, weights);
  let house = split.house, host = split.host, dead = 0, carry = 0;
  const lines = periods.map(({period, home, away, hits}, n) => {
    const index = hits[0].index, winner = table[index];
    const base = prizes[n];
    const bonus = !winner?.vip ? 0 : rules.reserved ? reserve[n] : Math.floor(base * rules.vip / 100);
    if (!rules.reserved) house -= bonus;
    if (!winner) dead += base + reserve[n];
    return { period, home, away, index, winner, base, bonus, shared: 0, total: winner ? base + bonus : 0 };
  });
  const won = lines.filter(line => line.winner);
  // Pool every covered period prize in full, separately from coverage costs.
  if (rules.coverage) carry = dead;
  else if (rules.community && dead) {
    const [overhead, management, share] = portions(dead, [10, 5, 85]);
    house += overhead;
    host += management;
    if (!won.length || share < won.length * 100) carry = share;
    else {
      const extras = portions(share, won.map(() => 1));
      won.forEach((line, n) => { line.shared = extras[n]; line.total += line.shared; });
    }
  } else house += dead;
  const totals = players.map((_, seat) => won.reduce((s, l) => s + (l.winner.seat === seat ? l.total : 0), 0));
  const crowd = won.reduce((s, l) => s + (l.winner.crowd ? l.total : 0), 0);
  if (house + host + carry + crowd + totals.reduce((s, n) => s + n, 0) !== split.gross)
    throw new Error('Practice pool did not balance');
  return { ...split, lines, totals, host, house, crowd, dead, carry };
}

// Extra practice awards live outside the prize pool, with one fixed cap per
// board. A team can earn the same bonus even if every drawn square missed.
export function groupBonus(seats, cheers = 0) {
  if (!Number.isInteger(seats) || seats < 2) return 0;
  return (Math.min(20, (seats - 1) * 5) + (cheers >= seats ? 10 : 0)) * 100;
}
