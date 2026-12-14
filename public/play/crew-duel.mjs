import { icon } from './art.mjs'
import { coachRoster } from './coach-playbook.mjs'
import { correctCalls } from './club.mjs'
import { scoringPeriods } from './scoring.mjs'

// Each pattern starts at one independently drawn square and wraps over the
// edges of the grid. Starting everywhere equally often gives every square
// the same chance to be picked, even for the more unusual formations.
const rivals = {
  b: {
    play: 'Power run', offsets: [[1,0],[2,0]],
    before: 'Three in a straight line. Sometimes a coach keeps it simple.',
    you: 'That’s a captain’s performance. You’ve got the whistle next time.',
    opponent: 'That one went my way. Let’s trade playbooks for the rematch.',
    tie: 'Dead even. Grab a seat on the bench with me.',
  },
  coach101: {
    play: 'Three across', offsets: [[0,1],[0,2]],
    before: 'I picked three side by side. Want to try something different?',
    you: 'You’ve got it! Next lesson, teach a friend.',
    opponent: 'I’ll take this one. Trace the winning digits with me in the log.',
    tie: 'Same grade for both of us. Let’s compare our calls.',
  },
  monae: {
    play: 'Quick slant', offsets: [[1,1],[2,2]],
    before: 'I’m running a slant. Eyes up when those digits drop.',
    you: 'Beautiful finish. You can call our next drive.',
    opponent: 'My drive this time. Line up with me again?',
    tie: 'Two quarterbacks, one score. That’s a good huddle.',
  },
  flags: {
    play: 'Corner route', offsets: [[1,0],[0,1]],
    before: 'My three turn a corner. If we share a square, we both get the hit.',
    you: 'The ruling stands. That’s your game.',
    opponent: 'I’ve checked the scorebook. This one goes to the stripes.',
    tie: 'After review, we’re level. No flag on the play.',
  },
  phil: {
    play: 'Spread set', offsets: [[0,3],[0,6]],
    before: 'My line’s spread wide. Bring your own formation to the huddle.',
    you: 'That’s one for the bulletin board. Nice work.',
    opponent: 'I get the chalk today. Want another go at the playbook?',
    tie: 'Even on the scoreboard. Now we need a bigger huddle.',
  },
  buzz: {
    play: 'Deep drive', offsets: [[3,0],[6,0]],
    before: 'Going deep down one sideline. You bring the noise!',
    you: 'Listen to those stands. They’re chanting your name!',
    opponent: 'I get the victory lap. You can lead the rematch.',
    tie: 'Double curtain call! We’re sharing the spotlight.',
  },
  dali: {
    play: 'Paint splash', offsets: [[2,3],[3,1]],
    before: 'Three little dots in a crooked triangle. What will you draw?',
    you: 'I’d frame that finish. Let’s give your marker a victory color.',
    opponent: 'That one’s going in my sketchbook. Same canvas, new pattern?',
    tie: 'I see a perfect pair. Leave a little room for both signatures.',
  },
  dave: {
    play: 'Wide diagonal', offsets: [[3,3],[6,6]],
    before: 'Three rows, three columns. A pattern gives us something to track.',
    you: 'I ran the totals twice. Your column comes out on top.',
    opponent: 'One for my side of the ledger. A single game is a tiny sample.',
    tie: 'Same totals. Our next round can be the deciding data point.',
  },
  vicky: {
    play: 'Halfway split', offsets: [[0,5],[5,0]],
    before: 'I’m spacing mine five apart. This one’s for bragging rights.',
    you: 'I’ve balanced the books. Put a win in your column.',
    opponent: 'My column edges yours today. I’ll save you a rematch.',
    tie: 'All square. Both columns balance perfectly.',
  },
  right: {
    play: 'Reverse slant', offsets: [[1,-1],[2,-2]],
    before: 'My diagonal goes the other way. Same hidden digits for us both.',
    you: 'Fair and square. I’m proud to shake your hand.',
    opponent: 'My round. Good game, and thanks for playing it clean.',
    tie: 'A level result on a level field. Good game.',
  },
  patch: {
    play: 'Quick stitch', offsets: [[1,2],[2,0]],
    before: 'Out two, back two. I’m stitching a little arrow on the grid.',
    you: 'No repairs needed. That win is yours.',
    opponent: 'My patch held up. Let’s try a different pattern next time.',
    tie: 'No fault found. We’re an exact match.',
  },
  reviva: {
    play: 'Shuttle run', offsets: [[2,1],[4,0]],
    before: 'Two steps at a time. Take a breath and pick at your own pace.',
    you: 'You crossed the line first. Enjoy that moment.',
    opponent: 'I got there first. Shake it out and come back when you’re ready.',
    tie: 'Side by side at the finish. Perfect pace.',
  },
}

const u32 = 0x100000000
const validNonce = n => Number.isInteger(n) && n>=0 && n<u32 ||
  typeof n==='string' && /^[a-f0-9]{32}$/.test(n)
const label = index => '#'+String(index+1).padStart(2,'0')
const callNames = {home:'Home',away:'Away',tie:'Tie'}
const validCall = c => typeof c==='string' && Object.hasOwn(callNames,c)
const square = n => Number.isInteger(n) && n>=0 && n<100
const periodOK = q => square(q?.index) && [q.home,q.away].every(n=>Number.isInteger(n) && n>=0 && n<=999)

// The supplied nonce belongs to this duel alone. Two independent domains
// separate the pick pattern from the four predictions. No game data enters
// this stream. Use rejection sampling so every bounded result is equally likely.
function drawFrom(id,nonce,domain) {
  let state = 0x811c9dc5
  const key = id + '/' + domain + (typeof nonce==='string' ? '/'+nonce.slice(0,24) : '')
  for (const c of key) state = Math.imul(state ^ c.charCodeAt(0),0x01000193)
  state ^= typeof nonce==='string' ? parseInt(nonce.slice(24),16) : nonce
  return size => {
    const limit = u32 - u32%size
    let word
    do {
      state = (state + 0x9e3779b9) >>> 0
      word = Math.imul(state ^ state>>>16,0x85ebca6b)
      word = Math.imul(word ^ word>>>13,0xc2b2ae35)
      word = (word ^ word>>>16) >>> 0
    } while (word >= limit)
    return word%size
  }
}

export function suggestedDuel(now=Date.now()) {
  const n = coachRoster.length
  const day = Number.isFinite(now) ? Math.floor(now/86400000) : 0
  return (day%n+n)%n
}

export function buildDuel(index,nonce) {
  if (!Number.isInteger(index) || index<0 || index>=coachRoster.length || !validNonce(nonce)) return null
  const {id,name,avatar} = coachRoster[index]
  const anchor = drawFrom(id,nonce,'picks')(100)
  const row = Math.floor(anchor/10), column = anchor%10
  const picks = [anchor,...rivals[id].offsets.map(([y,x])=>
    ((row+y+10)%10)*10 + (column+x+10)%10
  )]
  return {id,nonce,name,avatar,picks}
}

// Recreate from the two inputs. Never trust names, portraits, picks or
// predictions from an old saved board.
export function restoreDuel(raw) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) return null
  return buildDuel(coachRoster.findIndex(c=>c.id===raw.id),raw.nonce)
}

function predictions(duel) {
  const draw = drawFrom(duel.id,duel.nonce,'calls')
  return Array.from({length:4},()=>['home','tie','away'][draw(3)])
}

function readMatch(raw,game,calls) {
  const duel = restoreDuel(raw)
  if (!duel) return null
  const {id,name,avatar} = duel
  const revealed = game?.phase==='playing' || game?.phase==='final'
  const quarters = []
  if (revealed && Array.isArray(game.quarters)) {
    for (const q of game.quarters.slice(0,4)) {
      if (!periodOK(q) || q.regulation && (quarters.length!==3 || !periodOK(q.regulation))) break
      quarters.push(q)
    }
  }
  const completed = scoringPeriods(quarters)
  const own = completed.length && Array.isArray(game.picks) ? game.picks.filter(square) : []
  const hits = picks=>completed.filter(q=>picks.includes(q.index)).length
  const playerHits = hits(own), opponentHits = hits(duel.picks)
  const playerCalls = quarters.map((_,i)=>Array.isArray(calls) && validCall(calls[i]) ? calls[i] : null)
  const rivalCalls = predictions(duel).slice(0,quarters.length)
  const callsMade = playerCalls.filter(Boolean).length
  const playerCorrect = correctCalls(quarters,playerCalls)
  const opponentCorrect = correctCalls(quarters,rivalCalls)
  const complete = game?.phase==='final' && quarters.length===4
  const margin = playerHits-opponentHits
  const breaker = callsMade>0 ? playerCorrect-opponentCorrect : 0
  const difference = margin || breaker
  const winner = !complete ? null : difference>0 ? 'you' : difference<0 ? 'opponent' : 'tie'
  const decidedBy = !complete ? null : margin ? 'hits' : breaker ? 'calls' : 'tie'
  const result = {id,name,avatar,playerHits,opponentHits,periods:completed.length,
    playerCorrect,opponentCorrect,callsMade,complete,winner,decidedBy}
  return {duel,result,revealed,completed,quarters,playerCalls,rivalCalls}
}

export function duelResult(duel,game,calls=[]) {
  return readMatch(duel,game,calls)?.result || null
}

const portrait = guide=>`<span class="cd-face cd-${guide.id}"><img src="${guide.avatar}" width="64" height="64" alt=""></span>`
const goal = 'Direct hits win. Make a call each quarter to break a tie.'

export function duelCard(now=Date.now()) {
  const pick = coachRoster[suggestedDuel(now)]
  return `<section class="cd-feature club-span" aria-label="Beat the crew">
    <div class="cd-copy">
      <span class="cd-kicker">Solo · Head to head</span>
      <h2>Beat the crew</h2>
      <p>Play a free board against one of 12 scripted rivals. ${goal}</p>
      <button type="button" class="cd-open" data-action="duels" aria-haspopup="dialog">Choose a rival ${icon('next',19)}</button>
    </div>
    <div class="cd-poster">
      <div class="cd-star">${icon('bolt',18)}</div>
      <img src="${pick.avatar}" alt="" height="170" width="170">
      <div class="cd-day"><small>Today’s pick</small><b>${pick.name}</b></div>
    </div>
  </section>`
}

export function duelChoices(now=Date.now()) {
  const today = suggestedDuel(now)
  return `<div class="cd-chooser">
    <p>Start a free game against a scripted rival. Pick up to three squares. Your rival’s three are hidden until lock-in. A shared hit counts for both of you.</p>
    <div class="cd-brief">${icon('flag',19)}<span><b>More direct hits win.</b> If you make at least one quarter call, correct calls break a tie. Your rival calls all four. Regular board XP applies. No extra prize.</span></div>
    <div class="cd-grid" role="group" aria-label="Choose a rival">
      ${coachRoster.map((g,i)=>`<button type="button" class="cd-choice${i===today?' cd-today':''}" data-action="duel" data-id="${i}"
          aria-label="Play ${g.name} · ${rivals[g.id].play}${i===today?' · Today’s pick':''}" title="${rivals[g.id].before}">
          ${portrait(g)}
          <span class="cd-label"><b>${g.name}</b><small>${rivals[g.id].play}</small></span>
          ${i===today?`<span class="cd-pin" aria-hidden="true">${icon('bolt',12)}</span>`:''}
        </button>`).join('')}
    </div>
    <small class="cd-footnote">${icon('bolt',14)} Today’s pick is ${coachRoster[today].name}. Each rival chooses a pattern before the digits and scores are known.</small>
  </div>`
}

// The three number chips and the completed prediction rows only exist in
// the DOM after their reveal. Raw saved strings are never interpolated.
function pickStrip({duel,revealed,completed}) {
  const chips = !revealed ? Array.from({length:3},()=>`<span class="cd-chip" aria-hidden="true">${icon('lock',15)}</span>`) :
    duel.picks.map(i=>{
      const count = completed.filter(q=>q.index===i).length
      return `<span class="cd-chip${count?' cd-hit':''}" role="img" aria-label="Square ${i+1}, ${count} direct ${count===1?'hit':'hits'}">${label(i)}${count>1?`<small> ×${count}</small>`:count?icon('check',14):''}</span>`
    })
  return `<div class="cd-picks"><span class="cd-rival-label"><i class="cd-diamond"></i>${revealed?'Rival picks':'Hidden picks'}</span>${chips.join('')}</div>`
}

function callSheet({quarters,playerCalls,rivalCalls,result}) {
  if (!quarters.length) return '<p class="cd-tip">Call Q1 before you play. Your rival’s call appears after the quarter.</p>'
  const total = result.playerCorrect + ' – ' + result.opponentCorrect
  const comparison = result.complete && !result.callsMade ? 'No calls made' : 'Correct calls'
  return `<details class="cd-calls"${result.complete?' open':''}>
    <summary><span>${comparison}</span><b>${result.complete && !result.callsMade?'View calls':total}</b>${icon('down',14)}</summary>
    <table>
      <thead><tr><th scope="col">Play</th><th scope="col">You</th><th scope="col">Rival</th><th scope="col">Result</th></tr></thead>
      <tbody>${quarters.map((q,i)=>{
        const before = quarters[i-1]
        const difference = (q.home-(before?.home||0)) - (q.away-(before?.away||0))
        const answer = difference>0 ? 'home' : difference<0 ? 'away' : 'tie'
        const cell = call=>`<td${call===answer?' class="cd-correct"':''}>${!call?'<span aria-label="Skipped">—</span>':callNames[call]}${call===answer?icon('check',13):''}</td>`
        return `<tr><th scope="row">Q${i+1}${q.regulation?'+OT':''}</th>${cell(playerCalls[i])}${cell(rivalCalls[i])}<td>${callNames[answer]}</td></tr>`
      }).join('')}</tbody>
    </table>
    <small>A call predicts who scores more in that quarter. Overtime counts with Q4.</small>
  </details>`
}

export function duelPanel(raw,game,calls=[]) {
  const match = readMatch(raw,game,calls)
  if (!match) return ''
  const {duel,result:r,revealed,quarters} = match
  const plan = rivals[duel.id]
  const headline = r.winner==='you' ? 'You win' : r.winner==='opponent' ? duel.name+' wins' : 'Tie game'
  const resultLine = r.decidedBy==='calls' ? ' on calls' : r.decidedBy==='hits' ? ' on hits' : ''
  const speech = r.complete ? plan[r.winner] : plan.before
  const score = `<div class="cd-points" role="status" aria-label="Direct hits" title="Direct hits" aria-live="polite" aria-atomic="true">
      <span><small>You</small><b>${r.playerHits}</b></span><span class="cd-separator">–</span>
      <span><small>Rival</small><b>${r.opponentHits}</b></span>
    </div>`
  const note = !revealed ? 'Lock in to see all three. Shared squares count for both players.' :
    r.complete ? !r.callsMade && r.playerHits===r.opponentHits ? 'No tiebreak. You skipped all four calls.' : '' :
    quarters.length ? `Call Q${quarters.length+1} before playing. Correct calls can break a tie.` : ''
  return `<section class="cd-panel" aria-label="Beat the crew with ${duel.name}">
    <div class="cd-top">
      ${portrait(duel)}
      <div class="cd-name"><small>Scripted rival</small><h3>${duel.name}</h3><span>${plan.play}</span></div>
      ${revealed?score:''}
    </div>
    ${r.complete?`<h3 class="cd-result">${headline}${resultLine}</h3>`:''}
    ${!revealed||r.complete?`<p class="cd-quote">“${speech}”</p>`:''}
    ${pickStrip(match)}
    ${revealed?callSheet(match):''}
    ${note?`<p class="cd-tip">${note}</p>`:''}
    ${r.complete?`<button class="cd-next" type="button" data-action="duels" aria-haspopup="dialog">Choose another rival ${icon('next',16)}</button>`:''}
  </section>`
}
