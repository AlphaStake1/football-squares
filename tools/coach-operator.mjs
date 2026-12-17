// Internal huddle. Keep out of the static game. An operator can pass aggregate
// counters from a review. These helpers cannot read accounts, execute tasks,
// change privileges, or dispatch the work suggested in a handoff.
const roles = [
  ['jerry','Jerry Not-Jones','General manager'],
  ['count','Count De Moné','Practice treasury'],
  ['jordan','Jordan Banks','Accounting review'],
  ['dean','Dean / Sentinel','Safety review'],
  ['morgan','Morgan Reese','Community partnerships'],
  ['patel','Patel Neil','Growth experiments'],
  ['oracle','Oracles & Randomizer','Simulation integrity'],
  ['qa','QA / Test Harness','Release review'],
]
export const operatorRoster = Object.freeze(roles.map(
  ([id,name,role])=>Object.freeze({id,name,role})
))

const reading = n => Number.isSafeInteger(n) && n >= 0 ? n.toLocaleString('en-US') : 'unreported'
const observed = stamp => {
  if (typeof stamp !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(stamp)) return 'No dated snapshot'
  const date = new Date(stamp)
  return Number.isFinite(date.getTime()) ? `As of ${date.toISOString()}` : 'No dated snapshot'
}
const draft = (title,lines,next,handoff) => ({title,lines,next,handoff})
const briefings = {
  jerry: s => draft('Call the huddle',[
    `Boards ${s.boards} • active rooms ${s.rooms} • unresolved items ${s.pending}.`,
    'I want a name against every open item and a replay for every disputed ruling.',
  ],['Ask QA for the smallest reproducible game.','Review the practice credit statement before calling it settled.'],['qa','count']),
  count: s => draft('Close the practice book',[
    `Reported credits ${s.credits} • pending items ${s.pending}.`,
    'Finishing a game twice should leave precisely one award. Treat every practice credit as a counter with no cash value.',
  ],['Compare the player pool and reserves with the board total.','Check all empty-square shares, carries and rounding.'],['jordan','oracle']),
  jordan: s => draft('Reconcile the score sheet',[
    `Reported events ${s.events} • conflicts ${s.conflicts}.`,
    'A missing number is a blank, never a zero. Totals alone cannot reconcile a board.',
  ],['Match one unique final result to each board.','Record discrepancies separately from the original statement.'],['count','qa']),
  dean: s => draft('Check the perimeter',[
    `Conflicts ${s.conflicts} • offline reports ${s.offline} • failures ${s.failed}.`,
    'Counts only. No incident verdict from a summary.',
  ],['Keep reports private. Remove identifying details before sharing examples.','Verify that special roles stay outside the public build.'],['qa','jerry']),
  morgan: s => draft('Plan the welcome',[
    `Rooms ${s.rooms} • boards ${s.boards}.`,
    'Invite one host to explain the game back to us. A clear first turn is the best introduction.',
  ],['Check that a first-time host can preview the host share and empty-square rules.','Agree a voluntary feedback channel before the next test.'],['patel','jerry']),
  patel: s => draft('Try one change at a time',[
    `Boards ${s.boards} • hits ${s.hits}.`,
    'That score tells us nothing about return visits. Test a single guided first pick and watch what players do next.',
  ],['Define completion before comparing two onboarding flows.','Use an opt-in playtest and report group counts only.'],['morgan','jordan']),
  oracle: s => draft('Replay a ruling',[
    `Hits ${s.hits} • conflicts ${s.conflicts}.`,
    'A local simulated result can be reproduced. It is no proof of an outside score or an independent lottery.',
  ],['Match the board and draw first. Compare direct, reverse and both plus-five results.','Confirm regulation and overtime were recorded separately.'],['qa','count']),
  qa: s => draft('Make the failure repeatable',[
    `Events ${s.events} • failures ${s.failed} • offline reports ${s.offline}.`,
    'A quiet dashboard does not establish a successful test.',
  ],['Try a fresh board, an overtime finish and a restored board at small and large screen sizes.','Check repeat awards, keyboard controls and group handoff before sign-off.'],['oracle','dean','jerry']),
}

export function operatorBrief(id='jerry',state={}) {
  const person = operatorRoster.find(p=>p.id === id)
  if (!person) throw new RangeError('Unknown staff member')
  const source = state && typeof state === 'object' ? state : {}
  const counts = Object.fromEntries(
    ['boards','hits','rooms','events','pending','conflicts','offline','credits','failed']
      .map(key=>[key,reading(source[key])])
  )
  const review = briefings[person.id](counts)
  return {...person,...review,lines:[observed(source.checkedAt),...review.lines]}
}
