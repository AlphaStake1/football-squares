import { scoringPeriods } from './scoring.mjs'

// The service resolves ties in call rooms. Classic rooms use the same
// competition ranking in the browser, with no call column or tiebreak.
export function rankSeats(players, quarters, correct) {
  const periods = scoringPeriods(quarters)
  const rows = players.map(({picks},seat)=>{
    const wins = periods.flatMap((q,i)=>picks.includes(q.index) ? [i===4 ? 'OT' : 'Q'+(i+1)] : [])
    return {seat,wins,hits:wins.length,...(correct ? {correct:correct[seat]} : {})}
  }).sort((a,b)=>b.hits-a.hits || (correct ? b.correct-a.correct : 0) || a.seat-b.seat)
  const equal = (a,b) => a.hits===b?.hits && a.correct===b.correct
  let rank = 0
  return rows.map((row,i)=>{
    const same = equal(row,rows[i-1])
    if (!same) rank = i+1
    return {...row,rank:periods.length ? rank : null,
      tied:!!periods.length && (same || equal(row,rows[i+1]))}
  })
}
