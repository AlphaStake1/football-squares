import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  createGame, createFreshGame, quickPick, toggle, lock, advance,
  lockWithDraw, advanceWithDraw, restoreGame,
} from '../public/play/engine.mjs';
import { commitment, drawCommitment, drawReceipt, verifyDraw } from '../public/play/proof.mjs';

const salt = '00112233445566778899aabbccddeeff';
const copy = x => JSON.parse(JSON.stringify(x));
// Reproducible byte strings only for the test harness. Production draws come
// from getRandomValues at the time of each successful action.
const value = (sample, step = 0) => createHash('sha256')
  .update('test-draw-' + sample + '-' + step).digest('hex').slice(0, 32);
const start = (id = 17, match = 0, limit = 3, picks = [2]) =>
  picks.reduce(toggle, createFreshGame(id, match, limit));
function finish(sample, match = 0, id = 17, limit = 3, picks = [2]) {
  let game = lockWithDraw(start(id, match, limit, picks), value(sample));
  for (let step = 1; step <= 4; step++) game = advanceWithDraw(game, value(sample, step));
  return game;
}
const publicResults = game => game.quarters.map(({ hit, ...quarter }) => quarter);
async function proofOf(game) {
  const { picks, ...rest } = game;
  return {
    ...rest, quarters: publicResults(game), salt,
    digest: await drawCommitment(game, salt), receipt: await drawReceipt(game, salt),
  };
}

test('legacy game JSON and proof hashes match the pre-v3 corpus exactly', async () => {
  const corpus = createHash('sha256');
  for (let match = 0; match < 4; match++) for (let seed = 0; seed < 1000; seed++) {
    const initial = createGame(seed, match, [3, 5, 10][seed % 3]);
    let game = lock(quickPick(toggle(initial, seed % 100)));
    for (let i = 0; i < 4; i++) game = advance(game);
    corpus.update(JSON.stringify(game));
  }
  assert.equal(corpus.digest('hex'), 'a2bb142d12bdcb90c35c3e18c6c34a37867d483023f1bd4d4d49c5879736788e');
  const digest = await commitment(22, 0, salt);
  assert.equal(digest, '60c330afb5ed4f010397fd3f560a30b4eb66b3ed8de4ae2481c51b7c969f8ad7');
  let old = lock(quickPick(createGame(22)));
  for (let n = 0; n < 4; n++) old = advance(old);
  assert.deepEqual(restoreGame({ ...old, unknown: true }), old);
  const quarters = old.quarters.map(({ home, away, index, regulation }) => ({ home, away, index, regulation }));
  assert.equal(await verifyDraw({ ...old, quarters, salt, digest }), true);
});

test('fresh entropy is requested only for accepted picks, lock and each individual quarter', async t => {
  const generated = [];
  t.mock.method(crypto, 'getRandomValues', bytes => {
    assert.ok(bytes instanceof Uint8Array);
    assert.equal(bytes.length, 16);
    const next = value(7, generated.length);
    generated.push(next);
    bytes.set(Buffer.from(next, 'hex'));
    return bytes;
  });
  const blank = createFreshGame(42, 2, 5);
  assert.deepEqual(blank, { ...createGame(42, 2, 5), version: 3, draw: [] });
  assert.equal(lock(blank), blank);
  assert.equal(advance(blank), blank);
  assert.deepEqual(restoreGame(copy(blank)), blank);
  assert.equal(generated.length, 0);
  const one = toggle(blank, 13);
  const first = quickPick(one);
  const game = quickPick(one);
  assert.notDeepEqual(first.picks, game.picks);
  assert.equal(game.picks[0], 13);
  assert.equal(new Set(game.picks).size, 5);
  assert.equal(quickPick(game), game);
  assert.deepEqual(game.draw, []);
  assert.equal(generated.length, 2);
  let live = lock(game);
  assert.equal(generated.length, 3);
  assert.deepEqual(live, lockWithDraw(game, generated[2]));
  assert.equal(lock(live), live);
  assert.equal(quickPick(live), live);
  const digest = await drawCommitment(live, salt);
  for (let turn = 0; turn <= 4; turn++) {
    assert.equal(live.quarters.length, turn);
    assert.equal(live.draw.length, 1 + turn);
    assert.deepEqual(live.draw, generated.slice(2));
    assert.equal(live.phase, turn === 4 ? 'final' : 'playing');
    const restored = restoreGame(copy(live));
    assert.deepEqual(restored, live);
    assert.notEqual(restored.draw, live.draw);
    assert.equal(await drawCommitment(restored, salt), digest);
    assert.equal(generated.length, 3 + turn);
    if (turn < 4) {
      const before = copy(live);
      live = advance(restored);
      assert.deepEqual(restored, before);
      assert.deepEqual(live, advanceWithDraw(before, generated.at(-1)));
    }
  }
  assert.equal(advance(live), live);
  assert.equal(lock(live), live);
  assert.equal(await verifyDraw(await proofOf(live)), true);
  assert.equal(generated.length, 7);
});

test('an unavailable entropy source never falls back to the public ID', t => {
  t.mock.method(crypto, 'getRandomValues', () => { throw new Error('No entropy'); });
  const initial = start();
  const locked = lockWithDraw(initial, value(1));
  assert.throws(() => quickPick(initial), /No entropy/);
  assert.throws(() => lock(initial), /No entropy/);
  assert.throws(() => advance(locked), /No entropy/);
  assert.equal(locked.draw.length, 1);
  assert.equal(advanceWithDraw(locked, value(2)).draw.length, 2);
  assert.equal(advance(lock(quickPick(createGame(42)))).quarters.length, 1);
});

test('a public ID and every prior result leave later outcomes open', () => {
  const initial = start();
  const left = lockWithDraw(initial, value(1));
  const right = lockWithDraw(initial, value(2));
  assert.notDeepEqual(left.homeDigits, right.homeDigits);
  assert.notDeepEqual(left.awayDigits, right.awayDigits);
  // Branch from identical stored prefixes, including after three quarters.
  let live = left;
  for (let turn = 1; turn <= 4; turn++) {
    const saved = copy(live);
    const possible = new Set();
    for (let i = 0; i < 32; i++) {
      const next = advanceWithDraw(restoreGame(saved), value(i, turn));
      const { home, away } = next.quarters.at(-1);
      possible.add(home + '-' + away);
      assert.deepEqual(next.quarters.slice(0,-1), live.quarters);
    }
    assert.ok(possible.size >= 6);
    assert.deepEqual(live, saved);
    live = advanceWithDraw(live, value(1, turn));
  }
  const other = finish(1, 0, 0xffffffff, 10, [22, 31, 46, 95, 30, 1]);
  assert.deepEqual(live.homeDigits, other.homeDigits);
  assert.deepEqual(live.awayDigits, other.awayDigits);
  assert.deepEqual(publicResults(live), publicResults(other));
});

test('strict v3 replay rejects injected future data, bad tapes, changed scores and false overtime', () => {
  const game = finish(2);
  assert.deepEqual(game.quarters[3].regulation, { home: 17, away: 17, index: 4 });
  assert.deepEqual(restoreGame(copy(game)), game);
  assert.deepEqual(restoreGame(copy(start(37, 3, 10, [1, 2, 3, 4, 5, 6]))),
    start(37, 3, 10, [1, 2, 3, 4, 5, 6]));
  for (const bad of [undefined, null, 'ab', 'F'.repeat(32), 'a'.repeat(31), 'a'.repeat(33), 42, []]) {
    assert.throws(() => lockWithDraw(start(), bad), TypeError);
    assert.throws(() => advanceWithDraw(lockWithDraw(start(), value(0)), bad), TypeError);
    assert.equal(restoreGame({ ...game, draw: [bad, ...game.draw.slice(1)] }), null);
  }
  const extra = { ...start(), draw:[value(2)] };
  assert.equal(restoreGame(extra), null);
  const locked = lockWithDraw(start(), value(3));
  assert.equal(restoreGame({ ...locked, draw:[...locked.draw, value(4)] }), null);
  for (const change of [
    g => { delete g.version; }, g => { g.version = 2; }, g => { g.version = '3'; },
    g => { g.limit = 6; }, g => { g.seed = 2**32; }, g => { g.match = 4; },
    g => { g.phase = 'playing'; }, g => { g.future = value(4); },
    g => { g.draw.pop(); }, g => { g.draw.push(value(1)); }, g => { delete g.draw[2]; },
    g => { g.draw[0] = value(5); }, g => { g.draw[2] = value(10); },
    g => { g.picks = []; }, g => { g.picks = [7, 7]; }, g => { g.picks = [100]; },
    g => { g.homeDigits.reverse(); }, g => { g.awayDigits.reverse(); },
    g => { g.quarters[0].index++; }, g => { g.quarters[0].home++; },
    g => { g.quarters[0].away++; }, g => { g.quarters[0].extra = 5; },
    g => { g.quarters[2].hit = !g.quarters[2].hit; },
    g => { g.quarters[1].detail = 'Changed'; }, g => { g.quarters[1].headline = 'Changed'; },
    g => { g.quarters[3].regulation.home++; }, g => { delete g.quarters[3].regulation; },
    g => { g.quarters[0].regulation = g.quarters[3].regulation; },
  ]) {
    const bad = copy(game);
    change(bad);
    assert.equal(restoreGame(bad), null, String(change));
  }
});

test('the axes commitment and final receipt bind distinct canonical fields', async () => {
  const game = finish(2);
  const proof = await proofOf(game);
  assert.equal(proof.digest, '2979d985e8fc2387ef4412497f4df9fa085f6d0a4289ac255569d3ebb13b5263');
  assert.equal(proof.receipt, 'ac4a24a7d4efe80950ea6a9f878ecf3a24839384b182e3009ca2d5855bf11ab3');
  assert.ok(!('picks' in proof));
  assert.ok(proof.quarters.every(q => !('hit' in q)));
  assert.equal(await verifyDraw(copy(proof)), true);
  assert.equal(await verifyDraw({ ...proof, quarters:game.quarters }), true);
  const room = { ...proof, turn:4, limit:3, players:[{picks:[1]}] };
  delete room.phase;
  assert.equal(await verifyDraw(room), true);
  const locked = lockWithDraw(start(), game.draw[0]);
  assert.equal(await drawCommitment(locked, salt), proof.digest);
  await assert.rejects(drawCommitment(start(), salt), TypeError);
  await assert.rejects(drawReceipt(locked, salt), TypeError);

  for (let step = 0; step < 5; step++) {
    const changed = copy(proof);
    changed.draw[step] = value(89, step);
    assert.equal(await drawCommitment(changed, salt) === proof.digest, step > 0);
    assert.notEqual(await drawReceipt(changed, salt), proof.receipt);
    assert.equal(await verifyDraw(changed), false);
  }
  for (const change of [
    p => { p.version = 4; }, p => { delete p.version; }, p => { p.phase = 'playing'; },
    p => { p.seed++; }, p => { p.match++; }, p => { p.limit = 5; },
    p => { p.salt = value(23); }, p => { p.digest = p.receipt; }, p => { delete p.receipt; },
    p => { p.receipt = p.digest; }, p => { p.draw.pop(); }, p => { p.draw.push(value(0)); },
    p => { p.quarters[3].regulation.index++; }, p => { delete p.quarters[3].regulation; },
    p => { p.quarters[3].detail = 'Changed'; }, p => { p.quarters[1].home++; },
    p => { p.quarters[2].headline = 'Changed'; }, p => { p.homeDigits.reverse(); },
  ]) {
    const bad = copy(proof);
    change(bad);
    assert.equal(await verifyDraw(bad), false, String(change));
  }
});

test('local practice is reproducible, not certified or protected against complete replacement', async () => {
  const original = await proofOf(finish(2));
  const replacement = await proofOf(finish(3));
  assert.equal(original.seed, replacement.seed);
  assert.equal(await verifyDraw(original), true);
  assert.equal(await verifyDraw(replacement), true);
  assert.notEqual(original.digest, replacement.digest);
  assert.notEqual(original.receipt, replacement.receipt);
  assert.equal(await verifyDraw({ ...replacement, digest:original.digest }), false);
});

test('10,000 deterministic tapes cover both axes, joint digits, winners, matchups and overtime', () => {
  // Fixed input makes these broad distribution regression checks reproducible.
  // They do not assess the quality of the browser entropy source.
  const count = 10000;
  const positions = Array.from({ length:20 }, () => new Uint32Array(10));
  const pair = new Uint32Array(100);
  const winners = new Uint32Array(100);
  const scoring = [0, 0, 0, 0];
  let hits = 0, overtime = 0;
  for (let sample = 0; sample < count; sample++) {
    const game = finish(sample, sample % 4);
    assert.equal(game.phase, 'final');
    assert.equal(game.draw.length, 5);
    for (const axis of [game.homeDigits, game.awayDigits]) {
      assert.equal([...axis].sort().join(''), '0123456789');
    }
    for (let n = 0; n < 10; n++) {
      positions[n][game.homeDigits[n]]++;
      positions[n + 10][game.awayDigits[n]]++;
    }
    pair[10 * game.homeDigits[0] + game.awayDigits[0]]++;
    winners[game.quarters[0].index]++;
    let home = 0, away = 0;
    for (const q of game.quarters) {
      assert.ok(q.home >= home && q.away >= away);
      assert.equal(game.homeDigits[q.index % 10], q.home % 10);
      assert.equal(game.awayDigits[Math.floor(q.index / 10)], q.away % 10);
      assert.equal(q.hit, q.index === 2);
      home = q.home;
      away = q.away;
      if (q.hit) hits++;
    }
    if (game.quarters.at(-1).regulation) overtime++;
    assert.notEqual(home, away);
    scoring[game.match] += home + away;
  }
  const chi2 = bins => {
    const mean = count / bins.length;
    return bins.reduce((sum, n) => sum + (n - mean)**2 / mean, 0);
  };
  assert.ok(positions.every(bins => chi2(bins) < 42));
  assert.ok(chi2(pair) < 180);
  assert.ok(chi2(winners) < 180);
  assert.ok(hits > 280 && hits < 520); // one fixed square over 40,000 quarters
  assert.ok(overtime > 150 && overtime < 650);
  const means = scoring.map(sum => sum * 4 / count);
  assert.ok(means[2] < means[0] && means[0] < means[1] && means[1] < means[3]);
});
