import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  createFreshGame, createGame, toggle, quickPick, lock, advance, lockWithDraw, advanceWithDraw, restoreGame,
} from '../public/play/engine.mjs';
import { commitment, drawCommitment, drawReceipt, verifyDraw } from '../public/play/proof.mjs';
import { scoringPeriods } from '../public/play/scoring.mjs';

const salt = 'aa'.repeat(16);
const picks = [9, 32, 58, 73, 4];
// Fixed, paired test inputs. Production draws are made only as each phase begins.
const value = (i, q) => createHash('sha256').update('quick-five/' + i + '/' + q).digest('hex').slice(0, 32);
const tape = i => [0, 1, 2, 3, 4].map(q => value(i, q));
function draft(i, limit, five, chosen = [9]) {
  const game = createFreshGame(i, i % 4, limit);
  if (five) game.quickFive = true;
  return chosen.reduce(toggle, game);
}
function finish(game, draws = tape(game.seed)) {
  return draws.slice(1).reduce(advanceWithDraw, lockWithDraw(game, draws[0]));
}
async function proofOf(game) {
  const { picks, phase, ...rest } = game;
  return {
    ...rest, quarters: game.quarters.map(({ hit, ...q }) => q), salt,
    digest: await drawCommitment(game, salt), receipt: await drawReceipt(game, salt),
  };
}

test('standard v3 games including scheduled and hosted five-pick games retain their original draws and hashes', async () => {
  // Captured with the pre-Quick Five engine using the same inputs.
  const corpus = createHash('sha256');
  for (let i = 0; i < 1200; i++) {
    const game = finish(draft(i, [3, 5, 10][i % 3], false));
    corpus.update(JSON.stringify(game));
  }
  assert.equal(corpus.digest('hex'), '228853cbad2b1016b4187c5ea47d8454380b4acf27857d798afa4784aa194d07');
  const regular = await proofOf(finish(draft(23, 5, false)));
  assert.equal(regular.digest, '778900b71045c298e66066262b0574104c4c4caaeb9930520297698caf5fde74');
  assert.equal(regular.receipt, '17558f0cca90d47265541ae64f8b2ba47a93d93373ee6f3f67eec458a737f1e3');
  assert.equal(await verifyDraw({ ...regular, turn: 4, players: [] }), true);
  const five = await proofOf(finish(draft(23, 5, true)));
  assert.equal(five.digest, '3b6fdc9d95595736b16bbc93d3200dc8d537e9ea7dd00537433f5493359e13ba');
  assert.equal(five.receipt, '21d7aa182e6eb91d2b498cbab78472221b30cceee965adabf14184055933079f');
  assert.notDeepEqual(five.quarters, regular.quarters);
  assert.equal(await verifyDraw(five), true);
});

test('Quick Five restores at every step including a regulation tie, without drawing future values', async t => {
  let requests = 0;
  const draws = tape(41);
  t.mock.method(crypto, 'getRandomValues', bytes => {
    bytes.set(Buffer.from(draws[requests++], 'hex'));
    return bytes;
  });
  let game = draft(41, 5, true, picks);
  assert.equal(toggle(game, 99), game);
  assert.equal(quickPick(game), game);
  assert.equal(requests, 0);
  assert.deepEqual(restoreGame(structuredClone(game)), game);
  const onePick = finish(draft(41, 5, true));
  assert.equal(requests, 0);
  game = lock(game);
  const opening = await drawCommitment(game, salt);
  for (let turn = 0; turn <= 4; turn++) {
    assert.equal(game.quickFive, true);
    assert.equal(game.limit, 5);
    assert.equal(requests, turn + 1);
    assert.deepEqual(game.draw, draws.slice(0, turn + 1));
    assert.equal(await drawCommitment(game, salt), opening);
    const restored = restoreGame(structuredClone(game));
    assert.deepEqual(restored, game);
    game = advance(restored);
  }
  assert.equal(requests, 5);
  assert.equal(scoringPeriods(game.quarters).length, 5);
  assert.deepEqual(await proofOf(onePick), await proofOf(game));
  assert.equal(await verifyDraw(await proofOf(game)), true);
  assert.equal(restoreGame({ ...game, picks: [...picks, 99] }), null);
  assert.equal(restoreGame({ ...game, extra: true }), null);
  const corrupt = structuredClone(game);
  corrupt.quarters[3].regulation.index++;
  assert.equal(restoreGame(corrupt), null);
  assert.equal(await verifyDraw(await proofOf(corrupt)), false);
});

test('a mode change breaks both checksums even when the same draws happen to produce identical results', async () => {
  const regular = await proofOf(finish(draft(19, 5, false)));
  const five = await proofOf(finish(draft(19, 5, true)));
  assert.deepEqual(five.quarters, regular.quarters);
  assert.notEqual(five.digest, regular.digest);
  assert.notEqual(five.receipt, regular.receipt);
  assert.equal(await verifyDraw(five), true);
  const { quickFive, ...removed } = five;
  for (const change of [removed, { ...regular, quickFive }, { ...five, digest: regular.digest },
    { ...five, receipt: regular.receipt }]) {
    assert.equal(await verifyDraw(change), false);
  }
});

test('Quick Five requires an explicit true flag, v3, limit five and local play', async () => {
  const start = draft(23, 5, true);
  const live = lockWithDraw(start, value(23, 0));
  const game = finish(start);
  const proof = await proofOf(game);
  for (const change of [
    ...[undefined, null, false, 1, 'true', [], {}].map(quickFive => ({ quickFive })),
    ...[undefined, '5', 3, 10].map(limit => ({ limit })),
    { version: 1 }, { fixture: 'week' }, { tier: 10 }, { turn: 4 }, { players: [] },
  ]) {
    const badStart = { ...start, ...change };
    const badLive = { ...live, ...change };
    const badGame = { ...game, ...change };
    assert.equal(restoreGame(badStart), null);
    assert.equal(restoreGame(badGame), null);
    assert.equal(lockWithDraw(badStart, value(23, 0)), badStart);
    assert.equal(advanceWithDraw(badLive, value(23, 1)), badLive);
    await assert.rejects(drawCommitment(badGame, salt), TypeError);
    await assert.rejects(drawReceipt(badGame, salt), TypeError);
    assert.equal(await verifyDraw({ ...proof, ...change }), false);
  }
  const legacy = [1, 2, 3, 4].reduce(advance, lock(toggle(createGame(17, 0, 5), 9)));
  const oldProof = { ...legacy, salt, digest: await commitment(17, 0, salt) };
  assert.equal(await verifyDraw(oldProof), true);
  assert.equal(await verifyDraw({ ...oldProof, quickFive: true }), false);
  assert.equal(restoreGame({ ...legacy, quickFive: true }), null);
});

function totals() {
  return { points: [0, 0, 0, 0], total: 0, ot: 0, direct: 0, any: 0, winners: new Uint32Array(100) };
}
function record(stats, game) {
  const periods = scoringPeriods(game.quarters);
  let previous = 0, hits = 0;
  for (let n = 0; n < periods.length; n++) {
    const { home, away, index } = periods[n];
    const score = home + away;
    if (n < 4) stats.points[n] += score - previous;
    previous = score;
    if (game.picks.includes(index)) hits++;
    stats.winners[index]++;
  }
  stats.total += previous;
  stats.direct += hits;
  stats.any += Number(hits > 0);
  stats.ot += periods.length - 4;
}
function chiSquare(bins) {
  const mean = bins.reduce((a, b) => a + b, 0) / bins.length;
  return bins.reduce((sum, n) => sum + (n - mean) ** 2 / mean, 0);
}

test('40,000 paired tapes keep the axes and total scoring stable while shifting the tempo in Quick Five', t => {
  // Distribution checks on a reproducible corpus, not a certification or a
  // claim about real football. Matchups are evenly represented in both groups.
  const count = 40000, three = totals(), five = totals();
  const positions = Array.from({ length: 20 }, () => new Uint32Array(10));
  const pair = new Uint32Array(100);
  for (let i = 0; i < count; i++) {
    const draws = tape(i);
    const a = finish(draft(i, 3, false, picks.slice(0, 3)), draws);
    const b = finish(draft(i, 5, true, picks), draws);
    assert.deepEqual(a.homeDigits, b.homeDigits);
    assert.deepEqual(a.awayDigits, b.awayDigits);
    for (let n = 0; n < 10; n++) {
      positions[n][b.homeDigits[n]]++;
      positions[n + 10][b.awayDigits[n]]++;
    }
    pair[10 * b.homeDigits[0] + b.awayDigits[0]]++;
    record(three, a);
    record(five, b);
  }
  assert.ok(positions.every(bins => chiSquare(bins) < 42));
  assert.ok(chiSquare(pair) < 180);
  for (const [stats, cap] of [[three, 3], [five, 5]]) {
    const directRate = stats.direct / (4 * count + stats.ot);
    t.diagnostic(JSON.stringify({
      cap, games: count, regulationPoints: stats.points.map(n => n / count),
      totalPoints: stats.total / count, directHits: stats.direct, directPerPeriod: directRate,
      atLeastOne: stats.any / count, overtime: stats.ot / count,
    }));
    assert.ok(chiSquare(stats.winners) < 210);
    assert.ok(Math.abs(directRate - cap / 100) < 0.002);
    assert.ok(stats.ot / count > 0.015 && stats.ot / count < 0.065);
    assert.ok(Math.abs(stats.any / count - (1 - (1 - cap / 100) ** 4)) < 0.025);
  }
  assert.ok(five.any > three.any * 1.4);
  assert.ok(Math.abs(five.total - three.total) / count < 0.25);
  for (let n = 0; n < 4; n++) {
    const expected = n % 2 ? 1.10 : 0.90;
    assert.ok(Math.abs(five.points[n] / three.points[n] - expected) < 0.02);
  }
});
