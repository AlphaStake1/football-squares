import { announcements } from './room-options.mjs'

// Local, preset-only host advice. The room receives only the selected
// allowlisted announcement after the host explicitly chooses Announce.
export const hostStyles = [
  ['oc_phil','OC Phil'],
  ['professional','Professional Advisor'],
  ['community_buddy','Community Friend'],
  ['hype_master','Hype Master'],
  ['zen_mentor','Zen Mentor'],
  ['off','Off'],
]
export const hostTone = id => hostStyles.find(([key])=>key===id)?.[0] || hostStyles[0][0]

// Each row covers the five styles in the order above. The sample selector
// and the active room use the same tips so a host can rehearse every stage.
const plays = {
  welcome: ['Welcome','Check the rules',[
    'Build your huddle. Send the link privately and walk your first guest through the split.',
    'You need two players to start. Confirm the entry tier and host share before inviting anyone.',
    'Make room for a first timer. Share the private link with a friend and offer to walk through one pick.',
    'Time to rally the crew! Send a private invite and give everyone the game plan.',
    'Start with one friend. Take a moment to explain the room credits before anyone chooses.',
  ]],
  picks: ['First picks','Pick your squares',[
    'Call the first play. Everyone needs a square. Quick pick can help a rookie get started.',
    'Check for empty seats in the roster. Every player needs at least one pick before marking Ready.',
    'Check in with anyone still choosing. Show them where to check their picks and how to use Quick pick.',
    'Let’s fill that board! One square gets each teammate in the game.',
    'Give everyone time to choose. One square is enough to join the draw.',
  ]],
  fill: ['More picks needed','Check the rules',[
    'The board needs more picks. Add players or have everyone edit picks so you can switch to Standard.',
    'Players only needs more picks. Ask everyone to edit picks to enable a crowd change.',
    'Ask who wants more squares. If the group prefers fewer, everyone can edit picks so you can add a crowd.',
    'Almost there! Reach the minimum together or have everyone edit picks to bring in the crowd.',
    'Pause before kickoff. You can wait for more picks or ask everyone to edit so you can change the crowd.',
  ]],
  ready: ['Ready check','Ready up',[
    'Check the lineup. Give everyone a last look at their picks and ask them to tap Ready.',
    'Compare the ready count with attendance. Each player should confirm their entry before kickoff.',
    'Is everyone happy with their picks? Invite questions before asking the group to tap Ready.',
    'Sound off, team! Check those squares and tap Ready for kickoff.',
    'Take one last look together. Wait until every player feels ready to lock in.',
  ]],
  kickoff: ['Ready to lock','Kickoff soon',[
    'All set, coach. Make sure nobody else is coming, then lock the board to reveal the digits.',
    'The board qualifies. Locking ends admission and fixes all picks. Confirm the roster first.',
    'One last head count. Once everyone is here, lock the board and show friends where to find their digits.',
    'The lineup is ready! Give the last call, then lock the board and reveal those digits.',
    'Check the roster one more time. Lock the board when the group is ready to begin.',
  ]],
  play: ['Early game','Check the rules',[
    'Coach the read. Show the home and away digits, then play one quarter at a time.',
    'Review how the last digit of each score maps to the grid. Advance one quarter per step.',
    'Find one player’s square together and point out the two digits they need.',
    'Here we go! Find your digits and give the group a moment to cheer between quarters.',
    'Follow the last digit of each score. Leave time between quarters to see the board change.',
  ]],
  half: ['Halftime','Halftime huddle',[
    'Halftime huddle. Review the first two squares and give your bench a chance to cheer.',
    'Two quarters complete. Use the Q1 and Q2 buttons to review the scores and highlight each square.',
    'Take a halftime break. Check whether anyone needs help reading the first two results.',
    'Halfway home! Replay those first two scoring squares and cheer on the group.',
    'Pause at halftime. Revisit the first two quarters together before starting the second half.',
  ]],
  stretch: ['Final drive','Final drive',[
    'One quarter left. Give the whole roster a chance to cheer before you play the final.',
    'Advancing to the final ends reactions. Check the cheer count and allow time for remaining players.',
    'This is the last chance to cheer. Make sure your friends know where the reactions are.',
    'Final drive! Give everyone a beat to cheer before the last quarter.',
    'Take a breath before the last quarter. Let anyone who wants to cheer do so now.',
  ]],
  final: ['Final statement',null,[
    'Great game, coach. Keep the room open while everyone checks the draw and collects their group bonus.',
    'Each player must open the verified result on their own device. Confirm receipt before closing the room.',
    'Thank your group and make sure everyone saw their bonus before you close the room.',
    'Game in the books! Give the whole crew time to open the final and collect their bonus.',
    'Leave the room open a little longer. Give every player time to check their final statement.',
  ]],
}
export const playExamples = Object.entries(plays).map(([key,[name]])=>[key,name])
export function roomStage(r) {
  if (r.locked) return r.turn===4 ? 'final' : r.turn===3 ? 'stretch' : r.turn===2 ? 'half' : 'play'
  if (r.count<2) return 'welcome'
  if (r.players.some(p=>!p.picks.length)) return 'picks'
  if (r.fill<r.rules.min) return 'fill'
  return r.players.every(p=>p.ready) ? 'kickoff' : 'ready'
}
export function hostTip(tone, stage) {
  const key = hostTone(tone)
  if (key==='off') return null
  const i = hostStyles.findIndex(([id])=>id===key)
  const [title, notice, tips] = Object.hasOwn(plays,stage) ? plays[stage] : plays.welcome
  return {
    name:hostStyles[i][1], title, text:tips[i],
    notice:announcements.includes(notice) ? notice : null,
  }
}
