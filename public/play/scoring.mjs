// A direct hit earns that period's practice prize. The other patterns are
// Green points only. Multiple patterns may land on the same square.
export const patterns = {
  forward: 'Direct', backward: 'Reverse', '+5f': 'Plus five', '+5b': 'Reverse plus five',
};
const factors = { WC: 1.5, DIV: 2, CONF: 3.5, SB: 5 };
const awards = [200, 250, 200, 250, 200];

// The fourth call covers all of Q4, including any overtime. Scoring and
// standings keep both the regulation tie and the deciding play.
export function scoringPeriods(quarters) {
  return quarters.flatMap(q => q?.regulation ? [q.regulation, q] : [q]);
}

export function periodResults(game, round = '') {
  if (!game?.homeDigits?.length || !game.awayDigits?.length) return [];
  const factor = Object.hasOwn(factors, round) ? factors[round] : 1;
  return scoringPeriods(game.quarters)
    .map(({home, away}, n) => {
      const hit = (type, x, y, weight) => ({
        type, index: game.awayDigits.indexOf(y % 10) * 10 + game.homeDigits.indexOf(x % 10),
        green: awards[n] * weight * factor / 100,
      });
      return {
        period: n === 4 ? 'OT' : 'Q' + (n + 1), home, away,
        hits: [
          hit('forward', home, away, 45), hit('backward', away, home, 30),
          hit('+5f', home + 5, away + 5, 15), hit('+5b', away + 5, home + 5, 10),
        ],
      };
    });
}
