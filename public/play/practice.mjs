// Local simulations are editable practice. Only completed rematches receive
// a transcript up front. Network rooms have their own server-side lifecycle.
import { advance, advanceWithDraw, lock, lockWithDraw } from './engine.mjs';
import { drawCommitment, drawReceipt, randomHex } from './proof.mjs';
import { createSession } from './sessions.mjs';
import { getFixture, hash, practiceId } from './season-fixtures.mjs';

export function challengeSession(rival, original) {
  const f = getFixture(rival.fixture);
  const fresh = rival.version === 3;
  // Use only a public identifier to resume the same link on this device.
  const seed = fresh && !original
    ? (f ? practiceId(f) : hash((rival.quickFive?'quick-five/v3/':'pick-slip/v3/')+JSON.stringify([rival.match,rival.name,rival.picks])))
    : rival.seed;
  const session = createSession(seed, rival.match, f, 0, {...rival,seed}, null, false, fresh ? 3 : 1);
  if (fresh && f && (!original || original.friendly)) session.config.friendly = true;
  if (original) markRematch(session, original);
  return session;
}

function markRematch(session, original) {
  session.config.replay = true;
  if (original?.version === 3 && original.draw?.length === 5)
    session.config.replayDraw = [...original.draw];
  return session;
}

export function weeklyRematch(fixture, original) {
  const version = original ? original.version ?? 1 : 3;
  const game = createSession(fixture.seed, fixture.match, fixture, 0, null, null, original?.limit === 10, version);
  return markRematch(game, original);
}

// Prepare the *whole* opening before a debit. A failed write must leave the
// draft and its party turn unchanged and must never reveal a candidate draw.
export async function prepareOpening(session, vip) {
  const { game, config } = session;
  const next = config.replayDraw ? lockWithDraw(game, config.replayDraw[0]) : lock(game);
  if (next === game) throw new Error('Choose at least one available square first.');
  const updated = {...config, vip};
  if (next.version === 3) {
    updated.salt = randomHex();
    updated.digest = await drawCommitment(next, updated.salt);
  }
  return {game:next, config:updated};
}

export async function prepareQuarter({ game, config }) {
  const updated = {...config};
  if (game.version === 3 && !updated.digest)
    updated.digest = await drawCommitment(game, updated.salt);
  // No fresh draw runs until the current call is in and play is requested.
  const next = config.replayDraw
    ? advanceWithDraw(game, config.replayDraw[game.quarters.length + 1]) : advance(game);
  if (next === game) throw new Error('This quarter has already been played.');
  if (next.phase === 'final' && next.version === 3)
    updated.receipt = await drawReceipt(next, updated.salt);
  return {game:next, config:updated};
}
