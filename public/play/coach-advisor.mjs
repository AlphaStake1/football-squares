import { guideFor } from './coach-playbook.mjs'

// Each card stays beside the ticket, including after a saved board is resumed.
// No clock jobs, browser notifications or contact details are required.
const escape = text => String(text).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const abbr = (team,fallback) => /^[A-Z0-9]{2,4}$/.test(team?.abbr) ? team.abbr : fallback
const square = i => Number.isInteger(i) && i >= 0 && i < 100 ? '#' + String(i+1).padStart(2,'0') : ''
const count = n => Number.isInteger(n) && n > 0 && n < 100000 ? n : 0

export function advisorUpdate({game={},home,away,party,fixture,config,statement,activeQuarter=-1,regulation=false}={},now=Date.now()) {
  const note = (id,title,text,ask,question) => ({id,title,text,ask,question})
  const a = abbr(away,'Away'), h = abbr(home,'Home')
  const seats = Array.isArray(party?.players) ? party.players : []
  const picks = seats[party?.turn]?.picks || game.picks || []
  const selected = game.quarters?.[activeQuarter] || game.quarters?.at(-1)
  const latest = regulation && selected?.regulation ? selected.regulation : selected
  if (latest) {
    const replay = activeQuarter >= 0 || regulation
    const final = game.phase === 'final' && !replay
    const period = latest.regulation ? 'OT' : 'Q'+(activeQuarter >= 0 ? activeQuarter+1 : game.quarters.length)
    const seat = seats.findIndex(s=>s.picks?.includes(latest.index))
    const mine = !seats.length && picks.includes(latest.index)
    const awarded = statement?.totals?.[0]
    const score = count(latest.home)+'–'+count(latest.away)
    const spot = square(latest.index)
    const win = seat >= 0 ? 'Seat '+(seat+1)+' hit '+spot+'!' : mine ? 'You hit '+spot+'!' : 'Direct '+spot
    const headline = final ? 'Final' : replay ? 'Replay '+period : period === 'Q2' ? 'Halftime' : period
    if (final && Number.isSafeInteger(awarded) && awarded > 0)
      return note('vicky',headline,`+${(awarded/100).toLocaleString('en-US')} cr this game`,'flags',`Who won ${period}?`)
    if (final && latest.regulation) {
      const tag = i=>square(i)+(picks.includes(i) && !seats.length ? ' hit' : '')
      return note('monae',headline,`Q4 ${tag(latest.regulation.index)} · OT ${tag(latest.index)}`,'flags','Who won OT?')
    }
    return note('monae',headline,`${score} · ${win}`,'flags',`Who won ${period}?`)
  }
  if (game.phase === 'playing') {
    const x = picks[0]
    const pair = [game.homeDigits?.[x%10],game.awayDigits?.[Math.floor(x/10)]]
    const preview = square(x) && pair.every(n=>Number.isInteger(n) && n >= 0 && n < 10)
      ? `${square(x)} · ${h} ${pair[0]} / ${a} ${pair[1]}` : 'Read the digits above and left.'
    return note('monae','Kickoff',preview,'b','Which digits do I own?')
  }
  const minutes = Math.ceil((Date.parse(fixture?.kickoff)-now)/60000)
  if (minutes > 0 && minutes <= 15)
    return note('monae','Pregame',`Kickoff in ${minutes} min · ${a} at ${h}`,'monae','Scout the matchup')
  if (seats.length)
    return note('buzz','Game night',`Seat ${count(party.turn)+1} of ${seats.length} · ${picks.length} picked`,'phil','How do group bonuses work?')
  const tier = count(config?.tier)
  if (tier && picks.length)
    return note('vicky','Entry',`${picks.length} × ${tier} = ${picks.length*tier} cr`,'vicky','How are awards split?')
  if (tier && config?.fill >= 95)
    return note('dave','Board fill',`${count(config.fill)}/100 incl. crowd`,'flags','Show the board rules')
  if (picks.length)
    return note('buzz','First drive',`${square(picks[0])} · Invite a rival to play`,'buzz','Play with friends')
  const week = count(fixture?.week)
  return note('monae','Pregame',`${week ? 'Week '+week+' · ' : ''}${a} visits ${h}`,'monae','Scout the matchup')
}

export function coachCard(state) {
  const {id,title,text,ask,question} = advisorUpdate(state)
  const guide = guideFor(id), specialist = guideFor(ask)
  return `<section class="co-advisor" aria-label="Sideline update">
    <span class="co-advisor-art co-person-${id}"><img src="${guide.avatar}" alt="" width="44" height="44"></span>
    <div class="co-advisor-copy">
      <b>${guide.name} <span>· ${title}</span></b>
      <p>${escape(text)}</p>
    </div>
    <button type="button" class="co-ask" data-ask="${id}" data-question="${escape(question)}" aria-haspopup="dialog"
      aria-label="Ask ${specialist.name} • ${escape(question)}" title="${escape(question)}">Ask</button>
  </section>`
}
