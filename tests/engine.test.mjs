import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, toggle, quickPick, lock, advance, restoreGame,
} from '../public/play/engine.mjs';

function finish(game) {
  let next = lock(game);
  for (let i = 0; i < 4; i++) next = advance(next);
  return next;
}

test('picking is bounded and reversible, including at the cap', () => {
  const start = createGame(-1, 5);
  assert.equal(start.seed, 0xffffffff);
  assert.equal(start.match, 0);
  assert.equal(start.phase, 'picking');
  assert.equal(lock(start), start);
  assert.equal(advance(start), start);
  for (const i of [-1, 100, 1.5, '1', true, null, undefined, NaN, Infinity]) {
    assert.equal(toggle(start, i), start);
  }
  const full = [0, 29, 99].reduce(toggle, start);
  assert.deepEqual(start.picks, []);
  assert.deepEqual(full.picks, [0, 29, 99]);
  assert.equal(toggle(full, 6), full);
  assert.equal(quickPick(full), full);
  const swapped = toggle(toggle(full, 29), 6);
  assert.deepEqual(swapped.picks, [0, 99, 6]);
  assert.deepEqual(full.picks, [0, 29, 99]);
});

test('quick picks are repeatable, unique, and keep user selections', () => {
  const start = createGame(1);
  assert.deepEqual(quickPick(start).picks, [86, 87, 96]);
  assert.deepEqual(quickPick(toggle(start, 87)).picks, [87, 86, 96]);
  const partial = toggle(toggle(start, 1), 2);
  const next = quickPick(partial);
  assert.deepEqual(next.picks, [1, 2, 86]);
  assert.deepEqual(quickPick(partial), next);
});

test('no selection, redraw or extra turns after lock and final', () => {
  const playing = lock(toggle(createGame(49, 1), 42));
  assert.equal(playing.phase, 'playing');
  const final = finish(playing);
  assert.equal(playing.quarters.length, 0);
  for (const game of [playing, final]) {
    assert.equal(lock(game), game);
    assert.equal(toggle(game, 42), game);
    assert.equal(toggle(game, 20), game);
    assert.equal(quickPick(game), game);
  }
  assert.equal(final.phase, 'final');
  assert.equal(advance(final), final);
});

test('each quarter scores the cumulative last digits, home across and away down', () => {
  const game = finish(toggle(createGame(1), 55));
  assert.deepEqual(game.quarters.map(q => [q.home, q.away, q.index, q.hit]), [
    [3, 0, 40, false], [6, 7, 55, true], [6, 7, 55, true], [20, 7, 57, false],
  ]);
  assert.equal(game.homeDigits[5], 6);
  assert.equal(game.awayDigits[5], 7);
  assert.equal(game.homeDigits[7], 0);
  assert.equal(game.awayDigits[4], 0);
});

test('an overtime win counts toward the fourth square only', () => {
  const game = finish(quickPick(createGame(22)));
  assert.equal(game.quarters.length, 4);
  const last = game.quarters.at(-1);
  assert.match(last.headline, /overtime/);
  assert.deepEqual([last.home, last.away, last.index, last.hit], [16, 22, 14, true]);
});

test('opponents get identical digits and outcomes regardless of selection order', () => {
  const start = createGame(1);
  const a = finish(toggle(start, 40));
  const b = finish(quickPick(start));
  assert.equal(a.quarters[0].hit, true);
  assert.equal(b.quarters[0].hit, false);
  const plays = g => g.quarters.map(({ hit, ...play }) => play);
  assert.deepEqual(plays(a), plays(b));
  assert.deepEqual(a.homeDigits, b.homeDigits);
  assert.deepEqual(a.awayDigits, b.awayDigits);
  assert.notDeepEqual(plays(a), plays(finish(quickPick(createGame(1, 2)))));
});

test('every intermediate stage round-trips as plain JSON and discards unknown fields', () => {
  let game = createGame(0xffffffff, 3);
  for (const action of [g => g, quickPick, lock, advance, advance, advance, advance]) {
    game = action(game);
    const stored = JSON.parse(JSON.stringify(game));
    stored.unknown = 'extra';
    if (stored.quarters.length) stored.quarters[0].other = 'extra';
    const restored = restoreGame(stored);
    assert.deepEqual(restored, game);
    assert.notEqual(restored.picks, stored.picks);
    assert.deepEqual(finish(restored), finish(game));
  }
});

test('restoration rejects corrupt or forged picks, axes, results and captions', () => {
  const game = finish(quickPick(createGame(22)));
  const start = createGame(4);
  for (const bad of [
    null, false, 123, 'hello', [], {}, { ...start, phase: 'playing' },
    { ...game, seed: -1 }, { ...game, seed: 2 ** 32 }, { ...game, match: 4 },
    { ...game, match: 1.5 }, { ...game, picks: [0, 0] }, { ...game, picks: [] },
    { ...game, picks: [0, 2, 3, 4] }, { ...start, picks: ['1'] },
    { ...start, picks: [100] }, { ...start, picks: {} }, { ...game, phase: 'playing' },
    { ...game, homeDigits: game.awayDigits }, { ...game, awayDigits: Array(10).fill(0) },
    { ...game, awayDigits: 'junk' }, { ...game, quarters: [null] },
    { ...game, quarters: [...game.quarters, game.quarters[0]] },
    { ...start, quarters: game.quarters }, { ...game, quarters: game.quarters.slice(1) },
  ]) assert.equal(restoreGame(bad), null);
  for (const key of ['home', 'away', 'index', 'hit', 'headline', 'detail']) {
    const bad = structuredClone(game);
    bad.quarters[2][key] = 'forged';
    assert.equal(restoreGame(bad), null);
  }
});

test('4,000 complete games preserve board and scoring invariants', () => {
  for (let match = 0; match < 4; match++) {
    for (let seed = 0; seed < 1000; seed++) {
      const game = finish(quickPick(createGame(seed, match)));
      assert.equal(new Set(game.picks).size, 3);
      assert.ok(game.picks.every(i => Number.isInteger(i) && i >= 0 && i < 100));
      for (const axis of [game.homeDigits, game.awayDigits]) {
        assert.equal([...axis].sort().join(''), '0123456789');
      }
      let home = 0, away = 0;
      for (const q of game.quarters) {
        assert.ok(q.home >= home && q.away >= away);
        assert.equal(game.homeDigits[q.index % 10], q.home % 10);
        assert.equal(game.awayDigits[Math.floor(q.index / 10)], q.away % 10);
        assert.equal(q.hit, game.picks.includes(q.index));
        assert.ok(q.headline.length && q.detail.length);
        home = q.home;
        away = q.away;
      }
      assert.notEqual(home, away);
    }
  }
});
