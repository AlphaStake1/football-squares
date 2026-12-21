import { scoringPeriods } from './scoring.mjs'
import { prints } from './coach-prints.mjs'

// Read-only booth. Only the allowlisted page actions cross into the game.
// Each guide handles one part of a conversation and can bring in a specialist.
const staff = [
  ['b', 'Coach B', 'Head coach', 'CB', 'next', 'Welcome to the huddle. What’s our next play?', 'How do I start?', 'Which square should I pick?'],
  ['coach101', 'Coach 101', 'First game & how to play', '101', 'learn', 'One play at a time. Let’s read a score together.', 'Teach me the grid', 'Try 17–13'],
  ['monae', 'Coach Monaé', 'Quarterback coach', 'CM', 'scout', 'Eyes up. Let’s read the matchup.', 'Scout the matchup', 'How do quarter calls work?'],
  ['flags', 'Ref Flags', 'Scoring & rulings', 'RF', 'result', 'Give me a score and I’ll spot the square.', 'Who won that quarter?', 'What if a square is empty?'],
  ['phil', 'OC Phil', 'Community board leader', 'OC', 'host', 'Clipboard’s out. Let’s put a board together.', 'Help me host', 'How do group bonuses work?'],
  ['buzz', 'Max Buzz', 'Community & challenges', 'MB', 'friends', 'You bring the crew. I’ll bring the halftime show.', 'Play with friends', 'Give me a party challenge'],
  ['dali', 'Dali Palette', 'Artwork & collectibles', 'DP', 'art', 'A tiny square can hold a whole team identity.', 'Change my marker', 'What about NFT artwork?'],
  ['dave', 'Data Dave', 'Progress & statistics', 'DD', 'stats', 'Let’s open the scorebook.', 'Show my stats', 'How do I level up?'],
  ['vicky', 'Vicky Cash', 'Practice credit desk', 'VC', 'credits', 'We’ll check the numbers together.', 'Check my balance', 'How are awards split?'],
  ['right', 'Coach Right', 'Fair play & safety', 'CR', 'fair', 'Play hard. Look out for each other.', 'How is the draw fair?', 'Report bad behavior'],
  ['patch', 'Doc Patch', 'Draw checks & technical help', 'DR', 'diagnose', 'Let’s isolate the issue together.', 'Check my replay', 'I have a transaction problem'],
  ['reviva', 'Trainer Reviva', 'Help & recovery', 'TR', 'support', 'Take a breath. Let’s get you back in the game.', 'My board is stuck', 'How is my data saved?'],
]

export const coachRoster = Object.freeze(staff.map(
  ([id,name,role,initials,topic,greeting,...prompts]) => Object.freeze({
    id,name,role,initials,topic,greeting,prompts:Object.freeze(prompts),
    avatar:`media/${prints[id][0]}.webp`,
  })
))
export const guideFor = id => coachRoster.find(c => c.id === id) || coachRoster[0]

const pages = {
  board:'Board', studio:'Studio', locker:'Locker', arcade:'Arcade', schedule:'Schedule',
  season:'Season', rewards:'Rewards', lounge:'Lounge', host:'Host', profile:'Profile',
  rules:'Rules', privacy:'Privacy', terms:'Terms', wallet:'Wallet', verify:'Verify', support:'Support',
  room:'Invite room', fantasy:'Fantasy guide', collectibles:'NFT guide', active:'My boards',
}
const pageTopics = {
  guides:'walkthrough',collectibles:'nft',active:'resume',fantasy:'fantasy',room:'rooms',board:'next', studio:'art', locker:'art', arcade:'arcade', schedule:'scout', season:'season',
  rewards:'rewards', lounge:'friends', host:'host', profile:'stats',
  rules:'learn', privacy:'privacy', terms:'terms', wallet:'credits', verify:'fair', support:'support',
}
const cues = {
  pregame:['scout','Pregame'],
  'first-pick':['next','First pick'],
  locked:['kickoff','Kickoff'],
  kickoff:['kickoff','Kickoff'],
  quarter:['whistle','Quarter update'],
  final:['recap','Full time'],
  equip:['art','New look'],
  host:['host','Host tip'],
  joined:['friends','Group play'],
  streak:['stats','Streak update'],
  arcade:['arcade','Arcade tip'],
}
export function coachCue(event) {
  if (!Object.hasOwn(cues,event)) return null
  const [topic,label] = cues[event]
  return {topic,label,id:topics[topic].id}
}

const fixed = value => Number.isInteger(value) && value >= 0 && value <= 1e9
const count = value => fixed(value) ? value : 0
const points = value => Number.isFinite(value) && value >= 0 && value <= 1e9 ? value : 0
const plural = (n,singular,multiple=singular+'s') => `${n} ${n===1 ? singular : multiple}`
const label = i => '#' + String(i+1).padStart(2,'0')
const inBoard = x => fixed(x) && x < 100
const norm = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’']/g,'').trim()
const text = (value,fallback) => typeof value === 'string' && value.trim()
  ? value.slice(0,36).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim() : fallback
const digitList = values => Array.isArray(values) && values.length === 10 && new Set(values).size === 10 &&
  values.every(x => fixed(x) && x < 10)
const quarterName = n => n === 5 ? 'OT' : `Q${n}`

function readGame(state) {
  const game = state.game || {}
  const home = text(state.home?.abbr,'Home'), away = text(state.away?.abbr,'Away')
  const drawn = digitList(game.homeDigits) && digitList(game.awayDigits)
  const picks = Array.isArray(game.picks) ? [...new Set(game.picks.filter(inBoard))] : []
  const periods = Array.isArray(game.quarters)
    ? scoringPeriods(game.quarters.slice(0,4)).slice(0,5).filter(q => fixed(q?.home) && fixed(q?.away) && inBoard(q?.index)) : []
  const results = Array.isArray(state.results)
    ? state.results.slice(0,5).filter(q => fixed(q?.home) && fixed(q?.away) && Array.isArray(q?.hits)) : []
  const total = results.length || periods.length, last = results.at(-1) || periods.at(-1)
  const pickLimit = count(state.pickLimit) || ([5,10].includes(game.limit) ? game.limit : 3)
  const room = state.rules === 'community'
  const vip = !!(state.vip || state.rewards?.vip)
  const group = room || count(state.partySize) > 1
  const final = game.phase === 'final'
  const digits = i => `${home} ${game.homeDigits[i%10]} · ${away} ${game.awayDigits[Math.floor(i/10)]}`
  const targets = picks.slice(0,4).map(i => drawn ? `${label(i)} (${digits(i)})` : label(i)).join(', ') +
    (picks.length > 4 ? ` + ${picks.length-4} more` : '')
  const next = final ? 'Choose a fresh board when you’re ready to play again.'
    : drawn && room && state.roomCalls ? `Seal a call or pass for ${quarterName(total+1)}. The host can play when everyone has answered.`
    : drawn ? room ? `The host starts ${quarterName(total+1)}. Keep your room open for the result.` : `Play ${quarterName(total+1)} to see the next result.`
    : room ? picks.length ? 'When you’re happy with your picks, mark yourself Ready. The host starts the game.' : 'Choose an open square in your room, then mark yourself Ready.'
    : picks.length ? group ? 'Pass the board when your picks are ready. The last player locks in.'
      : 'Tap a pick again to remove it. Lock in to reveal the digits.'
    : 'Tap an open square on the board. You can change your mind before you lock in.'
  return {state,game,home,away,drawn,picks,pickLimit,group,room,vip,periods,results,total,last,final,digits,targets,next}
}

// Players can ask about any score or named square without revealing the next result.
function scoreExample(g,[h=17,a=13]) {
  const {home,away,game,drawn} = g
  const read = `${home} ${h}, ${away} ${a}. Follow the home column marked ${h%10} and the away row marked ${a%10}.`
  if (!drawn) return `${read} The digits appear at lock-in. Until then we can’t name the square.`
  const index = game.awayDigits.indexOf(a%10)*10 + game.homeDigits.indexOf(h%10)
  return `${read} Those lines meet at ${label(index)} on this board. That’s the score square before any empty-square ruling.`
}

function squareExample(g,n) {
  const i = n-1
  if (!inBoard(i)) return 'There are 100 squares. Try “square #27” or give me a score like 17–13.'
  const row = Math.floor(i/10)+1, column = i%10+1
  const at = `${label(i)} is in row ${row}, column ${column}, counting from the top left.`
  if (!g.drawn) return `${at} Its digits are still hidden. Every open square gets a fair draw.`
  const hits = g.results.length
    ? g.results.flatMap((q,j) => q.hits.some(h=>h?.type === 'forward' && h.index === i) ? [quarterName(j+1)] : [])
    : g.periods.flatMap((q,j) => q.index === i ? [quarterName(j+1)] : [])
  return `${at} Its labels are ${g.digits(i)}. ${hits.length ? 'It won ' + hits.join(' and ') + '.' : 'No direct hits there yet.'}`
}

function ruling(g,period) {
  const n = period || g.total
  const r = g.results[n-1]
  if (r) {
    const names = {forward:'Forward',backward:'Reverse','+5f':'+5','+5b':'Reverse +5'}
    const hits = r.hits.filter(h=>inBoard(h?.index) && Object.hasOwn(names,h.type))
    const direct = hits.find(h=>h.type === 'forward')
    const mine = hits.filter(h=>g.picks.includes(h.index))
    const summary = mine.map(h=>`${names[h.type]} ${label(h.index)}${!g.room && h.green>0 ? ' (+'+points(h.green)+' Green)' : ''}`)
    const row = `${quarterName(n)} • ${g.home} ${r.home} to ${g.away} ${r.away}. Last digits ${r.home%10} across, ${r.away%10} down.`
    const spot = direct ? ' Direct square ' + label(direct.index) + '.' : ''
    if (g.group && !g.room) return `${row}${spot} Check the seat list for the winner.${summary.length ? ' Seat 1 • ' + summary.join(', ') + '.' : ''}`
    if (g.room) return `${row}${spot} ${direct && g.picks.includes(direct.index) ? 'That’s your square!' : 'No direct hit for your seat.'} Check the room statement after the final.`
    return `${row}${spot} ${summary.length ? 'Your hits • ' + summary.join(', ') + '.' : 'No personal hits recorded.'}`
  }
  const q = g.periods[n-1]
  if (!q) return `No ruling for ${quarterName(n || 1)} yet. ${g.next}`
  const start = `${quarterName(n)} • ${g.home} ${q.home} to ${g.away} ${q.away}. Last digits ${q.home%10} across, ${q.away%10} down.`
  const at = g.drawn ? g.game.awayDigits.indexOf(q.away%10)*10 + g.game.homeDigits.indexOf(q.home%10) : q.index
  const moved = at === q.index ? '' : ` The score points to ${label(at)}. After the board rule,`
  const hit = g.group ? ' Check the seat list for the owner.' : g.picks.includes(q.index) ? ' That’s one of yours!' : ''
  return `${start}${moved} ${label(q.index)} wins.${hit}`
}

function readStats({state}) {
  const c = state.club || {}
  const xp = count(c.xp), level = count(c.level) || 1+Math.floor(xp/100)
  const first = `Level ${level} with ${xp} XP. ${100-xp%100} to the next level. ${plural(count(c.boards),'board')}, ${plural(count(c.hits),'direct hit')} and a ${count(c.streak)}-day streak.`
  return count(c.streak) ? `${first} Come back tomorrow to keep it going.` : `${first} Finish a fresh board to start your run.`
}

function recap(g) {
  if (!g.last) return `${g.home} and ${g.away} haven’t posted a score yet. ${g.next}`
  const {home:h,away:a} = g.last
  const lead = h === a ? 'All even' : (h > a ? g.home : g.away) + (g.final ? ' takes the game' : ' leads')
  const hits = g.results.length ? g.results.flatMap((q,j) => q.hits.some(h=>h?.type === 'forward' && g.picks.includes(h.index)) ? [quarterName(j+1)] : [])
    : g.periods.flatMap((q,j) => g.picks.includes(q.index) ? [quarterName(j+1)] : [])
  const hitLine = g.group ? 'Compare each player’s hits on the seat list.' :
    hits.length ? `You landed ${hits.join(', ')}. That’s the tape to keep!` :
      g.final ? 'No hits this time. Revisit a quarter to trace the winning square.' : 'No hits yet. Every quarter is another chance.'
  return `${g.final ? 'Final' : quarterName(g.total)} • ${g.home} ${h}, ${g.away} ${a}. ${lead}. ${hitLine}`
}

// The board provides only the public score, never a rival's hidden picks,
// seed or future calls. Room and pass-and-play questions use their own rules.
function crewDuel(g) {
  const duel = !g.group && g.state.duel
  const rival = duel && coachRoster.find(person=>person.id===duel.id)
  const rules = 'Direct hits win. If you make at least one call, correct calls break a tie. Your rival calls all four quarters.'
  const pin = 'A rust diamond marks a rival pick. A shared square scores for both of you.'
  if (!rival) return 'In Lounge, choose Beat the crew for a free game against one of 12 guides. Pick up to three squares, then lock to see the rival’s three. '+pin+' '+rules
  if (!g.drawn) return 'You’re playing '+rival.name+'. Choose up to three squares. Lock in to reveal three rival picks marked with diamonds. '+rules
  const score = 'Direct hits • You '+count(duel.playerHits)+' – '+count(duel.opponentHits)+' '+rival.name+'.'
  if (!g.final || !duel.complete) return score+' '+pin+' '+rules+' Overtime is a separate hit. It counts with Q4 for calls.'
  const outcome = duel.winner==='you' ? 'You win' : duel.winner==='opponent' ? rival.name+' wins' : 'Tie game'
  const calls = duel.callsMade ? 'Correct calls • You '+count(duel.playerCorrect)+' – '+count(duel.opponentCorrect)+' '+rival.name+'.' :
    'You skipped all four calls, so only hits count.'
  const reason = duel.decidedBy==='calls' ? ' on calls' : duel.decidedBy==='hits' ? ' on hits' : ''
  return outcome+reason+'. '+score+' '+calls+' '+pin
}

const answer = (id,body,links,questions) => ({id,body,links,questions})
const topics = {
  next:answer('b',g => {
    if (g.final) return `That’s a wrap. ${recap(g)}`
    if (g.drawn) return `Our picks are set. ${g.next} ${g.group ? 'Watch the seat list as the points come in.' : 'A quarter call is optional. You can make one before the next result.'}`
    if (!g.picks.length && g.group) return `For your turn, choose up to ${g.pickLimit}. ${g.next}`
    if (!g.picks.length) return `Let’s get on the board. Pick ${g.pickLimit === 1 ? 'one square' : 'one to '+g.pickLimit+' squares'}. Lock in, then play the quarters. Match the last digit of each team’s total to win a quarter.`
    const room = Math.max(0,g.pickLimit-g.picks.length)
    return `On the board • ${g.targets}. ${room ? 'Room for '+room+' more. ' : 'That’s the limit. '}${g.next}`
  },['board'],['Try 17–13','Which square should I pick?']),
  learn:answer('coach101',g => `Read the board like a map. ${g.home} runs across the top, ${g.away} down the left. Use the last digit of each team’s total at the end of a quarter. Find their intersection. Try a score below.`,
    ['board','rules'],['Try 17–13','Help me set up my wallet']),
  score:answer('coach101',(g,p) => scoreExample(g,p.score || []),['board'],['Which digits do I own?','What if a square is empty?']),
  square:answer('coach101',(g,p) => squareExample(g,p.square),['board'],['Try 17–13','Who won that quarter?']),
  walletSetup:answer('coach101',() => 'Open Wallet to check your practice credits, then choose an entry tier in Schedule. No account is required. Wallet can optionally preview a public account from a compatible extension. It never requires a signature or a payment. Keep recovery phrases private.',
    ['wallet','schedule'],['Check my balance','Compare tiers']),
  walkthrough:answer('reviva',() => 'Let’s walk through one game. Choose a matchup and one square. Lock it in and read the top and left digits. Play the first quarter, then ask me “Who won Q1?” to check your work. Finish all four quarters for the recap.',
    ['board','schedule'],['Teach me the grid','Help me set up my wallet']),
  target:answer('b',g => g.drawn && g.picks.length
    ? `Here’s what to watch • ${g.targets}. Home first, away second. These pairs stay put. ${g.next}`
    : `The digits come after lock-in. ${g.next}`,['board'],['Try 17–13','Who won that quarter?']),
  keyboard:answer('coach101',() => 'On the Board, use Tab to enter the grid. Move with the arrow keys. Space picks a square or removes your pick. Tab to the lock button when you’re ready. In Score Snap, use A–D or 1–4.',
    ['board','arcade'],['Which square should I pick?','How do I play Score Snap?']),
  picks:answer('b',g => g.drawn ? `Those picks are locked. ${g.targets || 'Check the board for your digits.'} ${g.next}` :
    `My pick? A number you’ll remember. The draw comes later, so no square has a built-in edge. Pick up to ${g.pickLimit}. ${g.next}`,
    ['board','verify'],['How is the draw fair?','Try 17–13']),
  scout:answer('monae',g => {
    const week = count(g.state.week) ? `Week ${g.state.week} • ` : ''
    return g.last ? recap(g) : `${week}${g.away} at ${g.home}. It’s a simulation. Keep an eye on the last digits. One field goal moves a team’s digit forward three places. ${g.next}`
  },['board','schedule'],['How do quarter calls work?','Which digits do I own?']),
  calls:answer('monae',g => g.room && g.state.roomCalls ?
    'Who will add more points this quarter? Choose home, away, tie or pass. Seal it once. Your choice stays hidden from the other players until the host plays the quarter. Q4 includes overtime. Correct calls break ties on direct hits without changing credits.' :
    g.room ? 'This room uses direct hits. For predictions, your host can turn on quarter calls when creating the next room. Each guest decides whether to join.' :
    g.group ? 'Call the score out loud in Game night. For sealed predictions, start a private room with quarter calls on.' :
    'Guess who scores more in the next quarter alone. Pick home, away or tie. If Home trails 0–14, then scores 7 while Away scores 3, the Home call wins even though Away leads 17–7. Q4 includes overtime. Each correct call on a fresh board earns 10 XP.',
    ['board'],['Scout the matchup','How do I level up?']),
  kickoff:answer('monae',g => g.drawn && g.picks.length
    ? `Kickoff! ${g.group && !g.room ? 'Seat 1’s' : 'Your'} targets • ${g.targets}. Read ${g.home} first, then ${g.away}. ${g.next}`
    : `Watch for the draw after lock-in. ${g.next}`,
    ['board'],['Which digits do I own?','How do quarter calls work?']),
  whistle:answer('monae',g => {
    const direct = g.results.at(-1)?.hits.find(h=>h?.type === 'forward')?.index ?? g.last?.index
    const hit = inBoard(direct) && g.picks.includes(direct)
    const lead = !g.last || !inBoard(direct) ? '' : `${quarterName(g.total)} goes to ${label(direct)}. ${hit ? g.group && !g.room ? 'Seat 1 landed it! ' : 'That’s yours! ' : ''}`
    return `${lead}${recap(g)}`
  },['board'],['Who won that quarter?','How do quarter calls work?']),
  resume:answer('b',() => 'Open My boards to pick up a saved game. Choose the matchup and check the quarter before playing on. Invite rooms have a separate seat list in the Lounge.',
    ['active','lounge'],['What’s next?','How is my data saved?']),
  recap:answer('monae',recap,['board','profile'],['Who won that quarter?','Show my stats']),
  result:answer('flags',(g,p) => ruling(g,p.quarter),['board','verify'],['What if a square is empty?','How does overtime work?']),
  empty:answer('flags',g => g.state.rules === 'community'
    ? 'At 10 credits the House covers up to two squares. Each House hit goes in full to the bonus pool for occasional payouts. For other community tiers, pool reserve credits at full time. The house gets 10%, the host 5% and occupied winning periods share 85%. If none were occupied or the share would be under one credit each, it stays unawarded on that statement.'
    : 'On a house board, credits on an empty winning square return to the house. On 10-credit community boards, the entire House hit goes to the bonus pool for occasional payouts. Other community tiers share most reserve awards with occupied winning periods.',
    ['verify','rules'],['Who won that quarter?','Show the board rules']),
  green:answer('flags',() => 'Only a direct hit can win practice credits. Four reads earn Green. With home 7 and away 3, forward is 7–3 and reverse is 3–7. Add five to each digit, wrapping after 9, to get 2–8 and 8–2. Their Green shares are 45%, 30%, 15% and 10%, in order.',
    ['verify','rewards'],['Who won that quarter?','How do awards split?']),
  overtime:answer('flags',() => 'At a regulation tie we keep the Q4 reading. The 45% closing share splits evenly between the end of regulation and overtime. That’s 22.5% of the pool for each.',
    ['board','rules'],['How are awards split?','Who won that quarter?']),
  quickFive:answer('monae',g => {
    const how = 'Quick Five gives you up to five picks and a late push on the last drive for each team in Q2 and Q4. The digit shuffle stays the same.'
    if (g.game.quickFive) return how + ' You’re already in Quick Five. ' + g.next
    return how + ' Start a new Quick play board, then choose 5 picks before locking. Weekly boards have separate rules.'
  },['board','rules'],['Which digits do I own?','How do quarter calls work?']),
  boardRules:answer('flags',g => {
    const community = g.state.rules === 'community', tier = count(g.state.tier)
    if (!community && g.game.quickFive) return 'Quick Five is free. Pick up to five squares. Both teams have a stronger chance to score on their last drive of Q2 and Q4. The digit shuffle is unchanged. Read home across the top and away down the side.'
    if (!community && !tier) return `Free board. Choose up to ${g.pickLimit} squares. The columns use the home score and the rows use the away score. The last digits of both totals decide each quarter. No practice credits are at stake.`
    const floor = community && tier === 10 ? 98 : community || tier >= 100 ? 97 : 95
    const fill = fixed(g.state.fill) && g.state.fill<=100 ? ` Current fill is ${g.state.fill} of 100.` : ''
    return `${community ? 'Community' : 'House'} board${tier ? ' • '+tier+' credits per pick' : ''}. Fill at least ${floor} squares.${fill} Check Rules before lock-in to see how the board treats empty squares and bonus hits.`
  },['rules','board'],['What if a square is empty?','How are awards split?']),
  host:answer('phil',() => 'First drill for a community board leader. Choose the matchup and credit tier. Explain how the player pool, host share and empty-square ruling work before anyone picks. Keep all awards in practice credits.',
    ['host','rules'],['How do group bonuses work?','Play with friends']),
  community:answer('phil',() => 'Game night on one device gives Seat 1 five practice credits per teammate. Invite rooms have a huddle bonus for each player. Look for daily rewards of 20 Orange for group play and 50 Orange for hosting. These bonuses leave the quarter awards intact.',
    ['host','rewards'],['How does the huddle bonus work?','Explain host share']),
  huddle:answer('phil',g => {
    const seats = count(g.state.partySize)
    const example = g.room && seats >= 2 && seats <= 20 ? `With ${seats} in this room, that could mean ${Math.min(20,(seats-1)*5)+10} each. ` : ''
    return `In an invite room, each additional player adds 5 practice credits per person, up to 20. Everyone cheers before the final? Add 10 each. ${example}Crowd seats don’t count. Each player must open the verified final before the room closes. Only this bonus goes to the local Wallet.`
  },['lounge','wallet'],['Help me host','How do group bonuses work?']),
  hostShare:answer('phil',() => 'In a 5, 10 or 20 credit room, 95% funds period prizes, 3% goes to the host and 2% to the house. At 10 credits, House hits fund the bonus pool. At 50 and up, the host gets 5%. Open rooms give players 92% and use the house’s 3% to boost VIP hits. VIP-only rooms split 90% players, 5% host, 2% house and 3% for bonuses.',
    ['host','rules'],['How are awards split?','What if a square is empty?']),
  rooms:answer('phil',g => g.state.roomsEnabled
    ? 'Invite 2–20 players. Share the link privately and have everyone pick a square, then tap Ready. At 10 credits, reach 98. Other tiers need 97. A confirmed sellout locks immediately. Standard crowd fills to the minimum. Links admit anyone who has them before kickoff. Rooms last up to 24 hours.'
    : 'Online rooms aren’t enabled here. For a shared screen, choose Game night on the Board and pass the device after each turn. Friends on separate devices can play a shared challenge.',
    ['board','lounge'],['How do group bonuses work?','Help me host']),
  fantasy:answer('b',() => 'Fantasy football starts with a roster. Your starters earn points for catches, yards and touchdowns under your league’s rules. Try the scoring lab with two fictional players and watch who leads when every catch is worth a point.',
    ['fantasy','schedule'],['Teach me the grid','Give me a solo challenge']),
  duel:answer('flags',crewDuel,['lounge','rules'],['How do quarter calls work?','Who won that quarter?']),
  friends:answer('buzz',g => {
    if (g.room) return 'Start a roll call in your invite room. Once everyone has picked and marked Ready, the host can get the game moving. Send a cheer before the final and remind the whole crew to do the same.'
    if (g.group) return `We’ve got ${g.state.partySize} players! Take turns on this device, then watch the seat list. Try naming the next quarter leader before anyone plays it.`
    const online = g.state.roomsEnabled ? 'Choose Invite room on the Board to play on separate devices.' :
      'A shared challenge lets friends play their own copy of the same matchup.'
    return `One screen? Choose Game night on the board. Take turns with 2–4 people and pick up to three unclaimed squares each. ${online}`
  },['lounge','board'],['Give me a party challenge','Help me host']),
  party:answer('buzz',() => 'Try the halftime huddle. Before Q3, each player calls out one last-digit pair. Closest guess gets to name the rematch. It’s a house challenge for bragging rights. The official board stays the same.',
    ['lounge','board'],['Play with friends','Give me a solo challenge']),
  snap:answer('buzz',() => 'Score Snap is the daily grid challenge. Try Practice and tap Show the path for help. In Timed, read ten scores with 12 seconds for each. Earn 10 per correct letter. Compare scores with a friend on the same UTC day.',
    ['arcade'],['Give me a solo challenge','Try 17–13']),
  arcade:answer('buzz',() => 'Solo drill! Five kicks, one route, then today’s Score Snap. Aim into the wind, call the route directions out loud and practice reading the score grid at your own pace before you try the timer.',
    ['arcade'],['How do I play Score Snap?','Give me a party challenge']),
  art:answer('dali',g => {
    const current = text(g.state.markerName,'')
    return `${current ? 'You’re wearing “'+current+'”. ' : ''}Try a bold shape you can spot across the room. Open Studio to draw or choose your marker. Equip a favorite in the Locker. The look changes. Your draw stays fair.`
  },['studio','locker'],['What about NFT artwork?','Suggest a palette','Make a prompt image']),
  markerMaker:answer('dali',() => 'Try a fresh print. In Studio choose AI artwork, then describe one subject and a bold palette. Make a local print or copy the brief to your own image app. Bring back an image you have rights to use. Check the thumbnail before saving.',
    ['studio','locker'],['Suggest a palette','What about NFT artwork?']),
  signature:answer('dali',() => 'Choose Signature in Studio. Start with a nickname or initials. Choose Color ink for contrasting paper and ink. For a freehand mark, open Draw. A mouse, touch or arrow keys and Space can guide the pen.',
    ['studio','locker'],['Suggest a palette','Make a prompt image']),
  palette:answer('dali',() => 'Try a midnight-blue field with a gold football and ivory stitching. Or sketch one rust-colored star against pale sky. Zoom out until the design is thumbnail size. If the edges blur, simplify to two colors and a bold outline.',
    ['studio','locker'],['Change my marker','What about NFT artwork?']),
  nft:answer('dali',() => 'Open the NFT guide to see how the collectible art works, then explore your Locker. The game doesn’t mint, sell or transfer tokens. Your marker lives in this browser and never changes the score.',
    ['locker','collectibles'],['Change my marker','How is my data saved?']),
  stats:answer('dave',readStats,['profile','rewards'],['How do I level up?','Give me a solo challenge']),
  xp:answer('dave',g => `A fresh board earns 25 XP. Add 40 per direct hit. Regulation Q4 and overtime count separately.${g.group ? '' : ' Each correct solo call earns 10 XP.'} Every 100 XP adds a level. Replays are for practice.`,
    ['profile','board'],['Show my stats','How do quarter calls work?']),
  season:answer('monae',g => {
    const round = {WC:'Wild Card',DIV:'Divisional',CONF:'Conference',SB:'Championship'}[g.state.round]
    const context = typeof round === 'string' ? round : count(g.state.week) ? `Week ${g.state.week}` : 'Season play'
    return `${context} • Follow one matchup at a time. Look through the schedule, choose a pairing and watch the results as you play. Scores here are simulated, even for scheduled games.`
  },['season','schedule'],['Scout the matchup','How do quarter calls work?']),
  pass:answer('dave',() => 'A season pass assigns a square per game in a 100-seat conference. Join with one full pass in weeks 1–10, or up to five half passes in weeks 10–15. Check the season page for catch-up progress.',
    ['season','rewards'],['Show my stats','Explain Green points']),
  rewards:answer('dave',g => {
    const r = g.state.rewards || {}
    const totals = ['blue','orange','green'].filter(k=>Number.isFinite(r[k])).map(k=>`${points(r[k])} ${k}`).join(' · ')
    const vip = g.vip ? ' VIP multiplies your Blue by 1.5.' : ' Check free VIP enrollment.'
    return `${totals ? 'Your scorecard • '+totals+'. ' : ''}Finish three fresh boards in one week for ${g.vip ? 750 : 500} Blue and 25 Orange. A fourth earns 40 more Orange.${vip} No cash value.`
  },['rewards','profile'],['Explain Green points','Compare tiers']),
  refill:answer('vicky',g => {
    const cap = g.vip ? 10000 : 5000
    const limit = cap.toLocaleString('en-US')
    const full = Number.isFinite(g.state.credits) && g.state.credits >= cap
    return `Your ${g.vip ? 'VIP' : 'standard'} refill limit is ${limit} practice credits. ${full ? 'You’re already at or above it.' : 'Open Wallet and choose Free refill to bring the balance back to '+limit+'.'} It costs nothing. Invite rooms keep a separate allowance.`
  },['wallet'],['Check my balance','Compare tiers']),
  credits:answer('vicky',g => {
    const balance = Number.isFinite(g.state.credits) && g.state.credits>=0 ? g.state.credits.toLocaleString('en-US',{maximumFractionDigits:2}) : null
    if (g.room) return `${balance !== null ? 'Wallet shows '+balance+' practice credits. ' : ''}Your room starts with its own allowance, normally 5,000. Higher limits at the 1,000 tier may increase it. Entries and awards stay inside the room. Only the huddle bonus goes to Wallet.`
    return `${balance !== null ? 'Your balance is '+balance+' practice credits.' : 'Your wallet shows your practice credits.'} A new profile starts with 5,000. The game has no deposits, cash withdrawals or transfers. Never send funds to play.`
  },['wallet','rules'],['How are awards split?','Can I refill?','Compare tiers']),
  split:answer('vicky',() => 'For every 100 practice credits in the award pool, Q1 gets 15, halftime 25, Q3 15 and Q4 45. Overtime splits that last 45 in half. Check the board rules for how hits share a period.',
    ['rules','wallet'],['How does overtime work?','How do group bonuses work?']),
  tiers:answer('vicky',g => {
    const current = count(g.state.tier)>0 ? `Your board uses ${g.state.tier} credits per square. ` : ''
    return `${current}Choose 5, 10, 20, 50, 100, 250, 500 or 1,000 practice credits. House boards at 100 and above require VIP access. Weekly credit boards allow five standard picks or ten with VIP. Check each room’s limit.`
  },['board','rewards'],['Check my balance','Show the board rules']),
  fair:answer('right',g => g.room ? 'Look for the draw fingerprint in your room. The final checks the shuffled digits and simulated scores against the original draw. A matching result verifies this simulation only. If the check fails, save the quarter and pause for Support.' : 'New practice boards draw digits when you lock and a score when you play each quarter. Your picks and markers don’t steer it. Verify checks a local replay. Legacy games and completed rematches can have a known ending.',
    ['verify','rules'],['Check my replay','Report bad behavior']),
  diagnose:answer('patch',g => {
    if (g.room) return 'Open the final in this room to check the draw. If verification fails, keep the room open and record the quarter and message without the invite code. Opening Verify from the main menu checks a local game instead.'
    const step = g.final ? 'Open Verify and compare both digit strips and all four results, including regulation if there was overtime.' : 'Finish all four quarters before checking the replay in Verify.'
    return `${step} A passing check shows a matching local simulation. It can’t prove ownership, a live score or a blockchain payment. If it fails, note the quarter and device for Support.`
  },['verify','support'],['I have a transaction problem','How is the draw fair?']),
  transaction:answer('patch',() => 'First, check Wallet for the entry and the final prize on the same board. A replay may show no second award. These are practice records. There’s no blockchain transfer to trace here. Keep account details and recovery phrases private.',
    ['wallet','support'],['Check my replay','How are awards split?']),
  report:answer('right',g => g.room ? 'Pause and tell the host privately. Before kickoff the host can remove a disruptive guest and renew the link. Leave the room if needed. Keep invite codes private. Support lets you prepare a draft without sending anything.' : 'Call time out. Step away from the group and keep a note of the board and quarter. Use Support to check the available contact options. Never post a private code or personal details. I can’t file a report for you.',
    ['support','terms'],['How is my data saved?','My board is stuck']),
  contact:answer('reviva',() => 'Open Support and choose a draft type. Describe the screen and what happened, leaving out personal details. Copy or download the draft for your records. Nothing is sent and no ticket is opened automatically.',
    ['support','privacy'],['My board is stuck','How is my data saved?']),
  support:answer('reviva',g => {
    const issue = g.drawn ? 'Picks freeze after lock-in.' : g.picks.length >= g.pickLimit ? 'Try tapping one of your picks to free a spot.' : 'Start by checking whether the square is open.'
    return `${issue} ${g.next} Still stuck? Note the screen and last step for Support. Avoid clearing site data. It can erase your progress.`
  },['board','support'],['How is my data saved?','Walk me through a game']),
  privacy:answer('reviva',() => 'This guide answers on your device. It doesn’t send your questions to anyone. Closing the guide clears your conversation. Your game progress uses this browser’s storage. Check Privacy before sharing a challenge or joining a room.',
    ['privacy','support'],['My board is stuck','Read the terms']),
  terms:answer('right',() => 'This preview is for adults 18 and over. We use simulated scores with no cash prizes. Read the Terms for the full rules of participation and check Privacy before you share anything.',
    ['terms','privacy'],['Show the board rules','Report bad behavior']),
  private:answer('right',() => 'Keep that detail private. Never type a password, recovery phrase, wallet address or payment details here. I can help with a general question about the game.',
    ['privacy','support'],['How is my data saved?','Check my balance']),
}

const patterns = [
  ['fantasy',/\b(fantasy|fb team|ppr|waiver|dynasty|adp|roster)\b/],
  ['terms',/\b(age|eligib\w*|adult|18\+|underage|children|minor)\b/],
  ['transaction',/\b(transaction|tx|transfer|wallet error|blockchain issue|wallet issue|payment failed|missing credits?|duplicate charge)\b/],
  ['diagnose',/\b(check my replay|verify my replay|check replay|troubleshoot|verification failed|draw mismatch|proof|technical help|technical problem|check the hash|digest)\b/],
  ['keyboard',/\b(keyboard|key commands?|accessibility|screen reader|arrow keys?)\b/],
  ['contact',/\b(contact|tickets?|newsletter|feedback|support draft|send a message|suggestion|business inquiry|evaluation|calendar|rss)\b/],
  ['resume',/\b(saved boards?|active boards?|my boards|continue my game|resume|switch games?)\b/],
  ['empty',/\b(house[ -](?:hits?|covered|squares?|positions?|wins?)|bonus pool)\b/],
  ['huddle',/\b(huddle bonus|extra credits|cheer\w*)\b/],
  ['hostShare',/\b(host (?:share|fee|cut|split)|room split|room fees?|community split)\b/],
  ['rooms',/\b(rooms?|room code|lobby|online|invite code)\b/],
  ['refill',/\b(refill|out of credits|more credits|no credits|ran out|top up)\b/],
  ['markerMaker',/\b(prompts?|ai art\w*|generat\w* (an? )?(marker|picture|image)|upload|import|art generator)\b/],
  ['signature',/\b(signatures?|initials?|freehand|drawing|pen)\b/],
  ['snap',/\b(score snap|snap challenge|timed drill|daily grid)\b/],
  ['walletSetup',/\b(?:set ?up|connect|create|open|start|make).*(?:wallet|crypto)|wallet (?:setup|guide|tutorial)/],
  ['walkthrough',/\b(walkthrough|walk me through|step by step|step-by-step|tutorial)\b/],
  ['palette',/\b(palettes?|colou?r scheme|design tip|design idea|art prompt|art idea|good colou?rs?)\b/],
  ['privacy',/\b(privacy|personal data|saved?|storage|delete my data|cookies?|clear data|where.*data)\b/],
  ['terms',/\b(terms|disclaimer|tos|conditions|polic(?:y|ies))\b/],
  ['report',/\b(report|abuse|abusive|bully|spam|scam|harassment|harass|cheat(?:ing)?|threat|bad behavior|kick out|ban)\b/],
  ['support',/\b(stuck|broke[n]?|bug|slow|freez\w*|froze\w*|glitch|fail\w*|recover\w*|restore|reset|lost|missing|error|support|contact|wont|cant|cannot|doesnt|not working)\b/],
  ['green',/\b(green|backward\w*|reverse\w*|forward\w*|plus five|bonus hits?)\b|\+5/],
  ['pass',/\b(season passes?|season pass|half passes?|half pass|full passes?|full pass|catch[ -]?up|conference)\b/],
  ['split',/\b(split|share of|distribut\w*|payouts?|percent\w*|awards?|pot|pool)\b/],
  ['nft',/\b(nfts?|mint|token|blockchain|trade|marketplace|on.chain)\b/],
  ['tiers',/\b(tiers?|cost|fee|entry|access|price|high roller)\b/],
  ['credits',/\b(balance|credits?|wallet|solana|crypto|usdc|sol|cash|withdraw\w*|refund|deposits?|pay|money|funds|real money|buy|payments?|purchase|gamble|gambling|bet|betting)\b/],
  ['community',/\b(bonus\w*|giveback|give back|group activit\w*|group rewards?|donat\w*)\b/],
  ['host',/\b(community|cbl|board leader|host\w*|create (a )?(room|board)|organize)\b/],
  ['party',/\b(party challenge|party game|group challenge|halftime huddle)\b/],
  ['duel',/\b(beat the crew|crew (?:battle|challenge|match)|duels?|rivals?|rust diamond|diamonds?|tie[ -]?break(?:er|ers)?|play (?:a |against a )?guide)\b/],
  ['friends',/\b(invite|friends?|join|lounge|rooms?|party|together|group|multiplayer|pass and play|same (?:screen|phone|device)|game night|online|other players?|share|replay challenge)\b/],
  ['arcade',/\b(arcade|kick\w*|route|memory|mini[ -]?games?|solo challenge|solo drill|play alone)\b/],
  ['art',/\b(art\w*|draw(?:ing)? (a |my )?(marker|picture)|signatures?|collect\w*|design|avatar|marker\w*|studio|lockers?|uniform|equip\w*|colors?|custom\w*|paint)\b/],
  ['xp',/\b(xp|level(?: up|s|ing)?|rank up|experience)\b/],
  ['stats',/\b(stats?|statistics|leaderboard|history|record|streak|badges?|progress|profile|standing\w*)\b/],
  ['rewards',/\b(rewards?|vip|blue|orange|points?|airdrop|unlocks?)\b/],
  ['season',/\b(season|schedule|week|wild card|playoffs?|super bowl|championship|standings)\b/],
  ['fair',/\b(safe|fair\w*|verify|verif\w*|seed|random\w*|rigged|reproduc\w*|prove|draw)\b/],
  ['calls',/\b(calls?|predict\w*|forecast)\b/],
  ['overtime',/\b(overtime|ot|tie|drawn game)\b/],
  ['empty',/\b(empty|dead|vacant|unclaimed|unsold)\b/],
  ['quickFive',/\bquick[ -]?(five|5)\b/],
  ['boardRules',/\b(board rules?|fill\w*|minimum|house)\b/],
  ['recap',/\b(recap|summary|final|won the game|winning team|who leads?|leader|winning the game)\b/],
  ['result',/\b(won|winner\w*|ruling|result\w*|win|los[et]|hit|missed|review|quarter [1-4]|q[1-4])\b/],
  ['scout',/\b(scout|matchup|teams?|pregame|pre-game|preview|playing today)\b/],
  ['target',/\b(digits?|targets?|my numbers?|my picks|my squares?|mine|own)\b/],
  ['picks',/\b(picks?|best|lucky|tips?|odds|choose|which square|select\w*|remove|undo|change|deselect|quick pick)\b/],
  ['learn',/\b(learn|how to play|how do i play|example|teach|rules?|grid|score\w*|scoring|columns?|rows?|how.*work|squares?|explain)\b/],
  ['next',/\b(next|start|begin|first|what now|how do i|lock|new|continue|solo|play|ready|help)\b/],
]
const sensitive = /\b(?:seed phrase|recovery (?:phrase|words?)|private key|password|passcode|mnemonic|credit card|secret key)\b|\S+@\S+\.\S+|(?:\d[ -]?){10,}|[\w-]{30,}/i
const longPhrase = /\b(?:[a-z]{2,10}\s+){11}[a-z]{2,10}\b/i
const asking = /^(?:please |hey )?(?:how|why|which|what|can|could|will|when|where|do|does|would|is|are|explain)\b/
const gameTopic = /\b(?:squares?|picks?|quarters?|boards?|friends?|markers?|score|play|game|rooms?|crew|duel|coach|points?|credits?|season|locker|arcade|matchup|rewards?)\b/
const scorePair = /(?:^|\s)(\d{1,3})\s*(?:[–—:\-]|to|vs\.?)\s*(\d{1,3})\b/
const homeFirst = /\bhome\s*(\d{1,3})\s*(?:[,;–-]|to|and|vs|:)?\s*away\s*(\d{1,3})\b/
const awayFirst = /\baway\s*(\d{1,3})\s*(?:[,;–-]|to|and|vs|:)?\s*home\s*(\d{1,3})\b/
const numbered = /(?:^|\s)(?:square\s*(?:number|no\.?)?\s*#?|#)\s*(\d{1,3})\b/
const qNumber = /\bq(?:uarter)?\s*([1-4])\b/

function parseQuestion(question,id,lastTopic) {
  const original = typeof question === 'string' ? question.slice(0,240).trim() : ''
  const normalized = norm(original)
  if (sensitive.test(normalized)) return {topic:'private',question:''}
  // Never echo a long word sequence. An ordinary game question may still
  // receive a fixed rule answer with none of the original words retained.
  if (longPhrase.test(normalized)) {
    const topic = asking.test(normalized) && gameTopic.test(normalized) &&
      patterns.find(([,pattern])=>pattern.test(normalized))?.[0]
    return {topic:topic || 'private',question:''}
  }
  const addressed = coachRoster.find(guide => {
    const name = norm(guide.name)
    const offset = normalized.indexOf(name)
    return offset >= 0 && (offset === 0 || /(?:^| )(?:ask|to|for|hey|hello|hi|meet|find|call) $/.test(normalized.slice(0,offset))) &&
      !/[a-z0-9]/.test(normalized[offset+name.length] || '')
  })
  const phrase = addressed ? normalized.split(norm(addressed.name)).at(-1).replace(/^[,.?!:\s]+/,'') : normalized
  const match = phrase.match(scorePair) || phrase.match(homeFirst)
  const reversed = phrase.match(awayFirst)
  const square = phrase.match(numbered)
  const quarter = phrase.match(qNumber)
  if (/\b(?:ot|overtime)\b/.test(phrase) && /\b(result|winner|won|ruling|who)\b/.test(phrase))
    return {question:original,topic:'result',quarter:5}
  const params = {question:original,quarter:Number(quarter?.[1]) || undefined}
  if (match) return {...params,topic:'score',score:match.slice(1,3).map(Number)}
  if (reversed) return {...params,topic:'score',score:reversed.slice(1,3).reverse().map(Number)}
  if (square) return {...params,topic:'square',square:Number(square[1])}
  if (addressed && !phrase) return {...params,topic:addressed.topic}
  if (/^(hi|hey|hello|who are you|what can you do|thanks?|thank you|yo)\W*$/.test(phrase)) {
    return {...params,topic:guideFor(addressed?.id || id).topic,greeting:true}
  }
  if (/^(why|more|tell me more|and then|what else|example|show me|how|explain|what about that)\W*$/.test(phrase)) {
    const follow = {
      score:'target',learn:'score',next:'learn',picks:'fair',target:'score',result:'boardRules',
      boardRules:'empty',scout:'calls',calls:'xp',recap:'result',rewards:'stats',stats:'xp',art:'nft',
      split:'overtime',credits:'split',tiers:'rewards',host:'community',friends:'party',duel:'calls',support:'privacy',
    }
    return {...params,topic:Object.hasOwn(follow,lastTopic) ? follow[lastTopic] : 'learn'}
  }
  const topic = patterns.find(([,match])=>match.test(phrase))?.[0]
  return {...params,topic}
}

// No model, evaluators, dynamic imports or service calls. State is read at the
// moment of each answer. Returned text is always rendered as text, never HTML.
export function coachReply({state={},id,question='',event,lastTopic}={}) {
  const g = readGame(state)
  const parsed = parseQuestion(question,id,lastTopic)
  const source = guideFor(id)
  const cue = !parsed.question && !parsed.topic && coachCue(event)
  const selected = id ? source.topic : Object.hasOwn(pageTopics,state.view) ? pageTopics[state.view] : 'next'
  const topic = parsed.topic || cue?.topic || selected
  const entry = topics[topic]
  const guide = guideFor(entry.id)
  const unsure = parsed.question && !parsed.topic
  const intro = unsure ? 'I didn’t catch that. Try a question below or choose a guide.' :
    parsed.greeting || (!cue && !parsed.question && topic !== 'private') ? guide.greeting : ''
  const body = unsure ? intro : [intro,entry.body(g,parsed)].filter(Boolean).join(' ')
  let links = entry.links
  if (topic === 'duel' && state.duel && !g.group) links = ['board',g.final?'profile':'rules']
  if (topic === 'rooms' && state.roomsEnabled) links = ['room','host']
  if (g.room && ['room','host'].includes(state.view)) {
    links = links.map(view=>view==='board' || view==='verify' ? state.view : view)
  }
  const actions = [...new Set(links)].map(page=>({view:page,label:page===state.view ? 'Back to '+pages[page] : 'Open '+pages[page]}))
  const duelHint = state.view==='board' && state.duel && !g.group && !parsed.question && topic!=='private' && topic!=='duel'
    ? [g.final?'Who won the duel?':g.drawn?'What does the diamond mean?':'How do crew duels work?'] : []
  const questions = [...new Set([...duelHint,...(unsure ? guide.prompts : entry.questions),...guide.prompts,'What’s next?'])]
    .filter(p=>norm(p) !== norm(parsed.question)).slice(0,3)
  return {
    guide,topic,body,actions,questions,question:parsed.question,
    handoff:!unsure && !!id && !!parsed.question && source.id !== guide.id ? source.name : null,
  }
}
