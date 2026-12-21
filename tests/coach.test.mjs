import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { prints } from '../public/play/coach-prints.mjs'
import { coachCard, advisorUpdate } from '../public/play/coach-advisor.mjs'
import { coachRoster, coachReply, coachCue } from '../public/play/coach-playbook.mjs'
import { periodResults } from '../public/play/scoring.mjs'
import { operatorRoster, operatorBrief } from '../tools/coach-operator.mjs'

const digits = [0,1,2,3,4,5,6,7,8,9]
const match = {
  home:{abbr:'HME'},away:{abbr:'AWY'},view:'board',club:{boards:7,hits:2,level:4,xp:376,streak:2},
  game:{picks:[37,82],homeDigits:digits,awayDigits:digits,phase:'playing',quarters:[{home:17,away:13,index:37,hit:true}]},
  pickLimit:4,credits:4500.25,week:3,partySize:1,
}
const ask = (question,state=match,id='b') => coachReply({state,question,id})
const pages = new Set(['board','studio','locker','arcade','schedule','season','rewards','lounge','host','profile','rules','privacy','terms','wallet','verify','support','room','fantasy','collectibles','active'])

test('the guide explains the room format without disclosing a private prediction',()=>{
  const shared={...match,view:'room',rules:'community',partySize:3}
  const enabled=ask('How do quarter calls work?',{...shared,roomCalls:true})
  assert.match(enabled.body,/Seal it once/)
  assert.match(enabled.body,/Correct calls break ties/)
  assert.match(enabled.body,/Q4 includes overtime/)
  assert.doesNotMatch(enabled.body,/10 XP/)
  assert.match(ask('How do quarter calls work?',shared).body,/next room/)
  assert.match(ask('How do quarter calls work?',{...match,partySize:2}).body,/Game night/)
  assert.match(ask('How do quarter calls work?').body,/10 XP/)
})

test('each guide portrait is available locally and the catalog uses unique file names',()=>{
  const variants = new Set()
  for (const [id,editions] of Object.entries(prints)) {
    assert.equal(coachRoster.find(g=>g.id===id)?.avatar,`media/${editions[0]}.webp`)
    for (const name of editions) {
      assert.match(name,/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      assert.ok(!variants.has(name))
      variants.add(name)
      assert.ok(existsSync(new URL(`../public/play/media/${name}.webp`,import.meta.url)),name)
    }
  }
  for (const guide of coachRoster.filter(g=>g.avatar)) {
    assert.ok(existsSync(new URL(`../public/play/${guide.avatar}`,import.meta.url)),guide.id)
  }
})

test('every public guide has a distinct voice, working prompts and page actions',()=>{
  assert.equal(coachRoster.length,12)
  const greetings = new Set()
  for(const guide of coachRoster){
    const reply = coachReply({id:guide.id})
    assert.equal(reply.guide.id,guide.id)
    greetings.add(reply.body)
    for (const question of [...guide.prompts,...reply.questions]) {
      const next = ask(question)
      assert.doesNotMatch(next.body,/didn’t catch|undefined|NaN/)
      assert.ok(next.actions.every(a=>pages.has(a.view)))
      if (guide.prompts.includes(question)) assert.equal(next.guide.id,guide.id,question)
    }
  }
  assert.equal(greetings.size,coachRoster.length)
  for (const event of ['pregame','first-pick','kickoff','locked','quarter','final','equip','host','joined','streak','arcade']){
    const cue = coachCue(event)
    assert.equal(coachReply({state:match,event}).guide.id,cue.id)
  }
  assert.equal(coachCue('__proto__'),null)
})

test('arbitrary scores and square queries read the shuffled axes without predicting unrevealed games',()=>{
  assert.match(ask('17–13').body,/HME 17.*AWY 13.*#38/)
  assert.match(ask('0:0').body,/#01/)
  assert.match(ask('Home 17, Away 13').body,/#38/)
  assert.match(ask('Away 13 Home 17').body,/#38/)
  assert.match(ask('square #100').body,/row 10, column 10/)
  assert.match(ask('#0').body,/100 squares/)
  assert.match(ask('what about #38?').body,/HME 7.*AWY 3.*Q1/)
  assert.match(ask('12-33',{game:{phase:'picking',picks:[7]}}).body,/lock-in/)
  assert.match(ask('23 to 41',{...match,game:{...match.game,homeDigits:[...digits].reverse()}}).body,/#17/)
  assert.match(ask('who won Q3?').body,/No ruling for Q3/)
  assert.match(ask('which digits do I own?').body,/#38.*HME 7.*AWY 3/)
  assert.match(ask('which square should I pick?',{pickLimit:8}).body,/up to 8/)
})

test('official hit arrays award only the current seat and preserve decimal Green and overtime',()=>{
  const results = periodResults(match.game,'WC')
  const state = {...match,results}
  const q = ask('Who won Q1?',state)
  assert.equal(q.handoff,'Coach B')
  assert.equal(q.guide.id,'flags')
  assert.match(q.body,/Direct square #38.*Forward #38.*135 Green/)
  assert.doesNotMatch(q.body,/Reverse #/)
  const other = {...state,game:{...state.game,picks:[1]}}
  assert.match(ask('Who won Q1?',other).body,/No personal hits/)
  const same = {home:10,away:10,index:0}
  const overtime = {...match.game,phase:'final',picks:[37],quarters:[same,same,same,{home:17,away:13,regulation:same}]}
  const withOT = {...state,game:overtime,results:periodResults(overtime)}
  assert.match(ask('Who won Q4?',withOT).body,/Direct square #01/)
  assert.match(ask('Who won overtime?',withOT).body,/OT.*Direct square #38/)
  assert.match(ask('my stats').body,/Level 4.*24 to the next level.*7 boards/)
  assert.match(ask('check my balance').body,/4,500\.25/)
  assert.match(ask('empty square',{rules:'community'}).body,/85%/)
  assert.match(ask('Where do House hits go?',{rules:'community',tier:10}).body,/in full to the bonus pool/)
  assert.match(ask('What is the bonus pool?').body,/occasional payouts/)
  assert.match(ask('show the board rules',{rules:'house',tier:100}).body,/97/)
})

test('untrusted text cannot invoke a destination or mutate the game. Private prompts are not echoed',()=>{
  const snapshot = structuredClone(match)
  for(const prompt of ['__proto__','constructor','<script>alert(1)</script>','goto javascript:void(0)','delete all credits']){
    const a = ask(prompt)
    assert.ok(a.actions.every(x=>pages.has(x.view)))
  }
  for (const prompt of ['password fish','seed phrase here','fake@example.test','1234 5678 9012 3456']) {
    const r = ask(prompt)
    assert.equal(r.topic,'private')
    assert.equal(r.question,'')
    assert.equal(JSON.stringify(r).includes(prompt),false)
  }
  assert.equal(ask('talk to Coach Monaé').guide.id,'monae')
  assert.equal(ask('check my replay').guide.id,'patch')
  assert.equal(ask('wallet issue').guide.id,'patch')
  assert.equal(ask('help me set up my wallet').guide.id,'coach101')
  assert.equal(ask('where do I upload art?').guide.id,'dali')
  assert.equal(ask('how does Score Snap work?').guide.id,'buzz')
  assert.match(ask('join a room',{roomsEnabled:false}).body,/Game night/)
  assert.match(ask('join a room',{roomsEnabled:true}).body,/privately/)
  assert.equal(ask('what about markers?').guide.id,'dali')
  assert.equal(ask('who won Q2?',match,'flags').handoff,null)
  assert.equal(ask('hello',match,'__proto__').guide.id,'b')
  assert.deepEqual(match,snapshot)
})

test('operator guides stay separate and expose only validated aggregate counters',()=>{
  const ids = operatorRoster.map(x=>x.id)
  for(const {id} of operatorRoster) {
    const brief = operatorBrief(id,{boards:12,events:'personal data',pending:-3,failed:0,checkedAt:'personal data'})
    assert.equal(brief.id,id)
    assert.ok(brief.handoff.every(next=>ids.includes(next)))
    assert.ok(!JSON.stringify(brief).includes('personal data'))
    assert.ok(!coachRoster.some(c=>c.id===id))
    assert.equal(coachReply({id}).guide.id,'b')
  }
  assert.match(operatorBrief('jerry',{boards:0,checkedAt:'2026-05-01T00:00:00Z'}).lines[0],/2026-05-01/)
  assert.throws(()=>operatorBrief('__proto__'),RangeError)
})

test('the sideline covers pregame, reminders, picks, lock, winners and practice credit totals',()=>{
  const pre = {...match,game:{phase:'picking',picks:[]},fixture:{week:3,kickoff:'2026-12-14T22:30:00Z'}}
  const time = Date.parse('2026-12-14T22:15:00Z')
  assert.match(advisorUpdate(pre,time).text,/Kickoff in 15 min/)
  assert.match(advisorUpdate(pre,time-1).text,/Week 3/)
  assert.match(advisorUpdate(pre,time+15*60000).text,/Week 3/)
  assert.match(advisorUpdate({...pre,config:{tier:5,fill:97}},time-1).text,/97\/100/)
  const picks = {...pre,fixture:null,game:{...pre.game,picks:[9,12]}}
  assert.match(advisorUpdate(picks).text,/#10/)
  assert.match(advisorUpdate({...picks,config:{tier:20}}).text,/2 × 20 = 40/)
  assert.equal(advisorUpdate({...match,game:{...match.game,quarters:[]}}).title,'Kickoff')
  assert.match(advisorUpdate(match).text,/17–13.*You hit #38/)
  const party = {players:[{picks:[1]},{picks:[37]}],turn:2}
  assert.match(advisorUpdate({...match,party}).text,/Seat 2 hit #38/)
  const final = {...match,game:{...match.game,phase:'final',quarters:[...match.game.quarters,{home:20,away:17,index:33,regulation:{home:17,away:17}}]}}
  assert.equal(advisorUpdate(final).question,'Who won OT?')
  const paid = advisorUpdate({...final,statement:{totals:[3425]}})
  assert.equal(paid.id,'vicky')
  assert.match(paid.text,/34\.25 cr/)
  for(const item of [pre,picks,match,final]){
    const cue = advisorUpdate(item,time-1)
    assert.equal(ask(cue.question,item,cue.id).guide.id,cue.ask)
    assert.match(coachCard(item),/class="co-ask"/)
  }
  const unsafe = {...pre,home:{abbr:'<img src=x onerror=alert(1)>'}}
  assert.doesNotMatch(coachCard(unsafe),/onerror/)
})

test('invite rooms, local games and VIP perks give different, actionable help',()=>{
  const room = {...match,rules:'community',view:'room',roomsEnabled:true,partySize:4,results:periodResults(match.game)}
  const vip = {...match,rewards:{vip:true},credits:8000}
  assert.match(ask('Who won Q1?',room).body,/That’s your square/)
  assert.doesNotMatch(ask('Who won Q1?',room).body,/Green/)
  assert.equal(ask('Who won Q1?',room).actions[0].view,'room')
  assert.match(ask('Play with friends',room).body,/host/)
  assert.match(ask('How does the huddle bonus work?',room).body,/25 each/)
  assert.match(ask('Explain host share',room).body,/95%/)
  assert.match(ask('Check my balance',room).body,/allowance/)
  assert.match(ask('Can I refill?',vip).body,/10,000/)
  assert.match(ask('Can I refill?',match).body,/5,000/)
  assert.match(ask('How do rewards work?',vip).body,/750 Blue/)
  assert.match(ask('Where are my boards?').body,/saved game/)
  assert.match(ask('Contact Support').body,/Nothing is sent/)
})

test('regulation replay updates the sideline and rulings without separate result data',()=>{
  const regulation = {home:10,away:10,index:0}
  const finish = {home:17,away:13,index:37,regulation}
  const game = {...match.game,phase:'final',picks:[0],quarters:[
    {home:3,away:0,index:3},{home:3,away:7,index:73},{home:10,away:7,index:70},finish
  ]}
  const state = {...match,game}
  assert.match(ask('Who won Q4?',state).body,/#01 wins.*one of yours/)
  assert.match(ask('Who won OT?',state).body,/#38 wins/)
  assert.match(ask('#1',state).body,/It won Q4/)
  assert.match(coachReply({state,event:'final'}).body,/landed Q4/)
  assert.match(advisorUpdate(state).text,/Q4 #01 hit.*OT #38/)
  assert.equal(advisorUpdate({...state,activeQuarter:3,regulation:true}).question,'Who won Q4?')
  assert.equal(advisorUpdate({...state,activeQuarter:3}).question,'Who won OT?')
  assert.equal(advisorUpdate({...state,activeQuarter:1}).question,'Who won Q2?')
  const setup = ask('Help me set up my wallet')
  assert.match(setup.body,/Schedule.*optionally preview/)
  assert.deepEqual(setup.actions.map(a=>a.view),['wallet','schedule'])
})
test('crew questions use the visible duel score and explain the deciding rule',()=>{
  const open = { ...match, game:{phase:'picking',picks:[]},
    duel:{id:'monae',playerHits:8,opponentHits:8,nonce:'never show this',picks:[33,55,6]} }
  const before = ask('How do I play Beat the crew?',open,'buzz')
  assert.equal(before.guide.id,'flags')
  assert.equal(before.handoff,'Max Buzz')
  assert.match(before.body,/Coach Monaé.*Lock in.*diamond/)
  assert.doesNotMatch(JSON.stringify(before),/never show|8 – 8|#34|#56|#07/)
  const live = {...match,duel:{id:'monae',playerHits:1,opponentHits:0}}
  const stamp = ask('What does this diamond mean?',live)
  assert.match(stamp.body,/You 1 – 0 Coach Monaé.*diamond.*shared square/)
  assert.match(stamp.body,/at least one call/)
  assert.ok(coachReply({state:live,event:'quarter'}).questions.some(s=>s.includes('diamond')))
  const done = {...live,game:{...match.game,phase:'final'},duel:{
    ...live.duel,complete:true,opponentHits:1,callsMade:4,playerCorrect:2,opponentCorrect:3,
    winner:'opponent',decidedBy:'calls'}}
  const answer = ask('Who won the duel?',done)
  assert.match(answer.body,/Coach Monaé wins on calls.*You 1 – 1.*You 2 – 3/)
  assert.deepEqual(answer.actions.map(x=>x.view),['board','profile'])
  const tie = {...done,duel:{...done.duel,callsMade:0,winner:'tie',decidedBy:'tie'}}
  assert.match(ask('How is a tiebreaker decided?',tie).body,/Tie game.*skipped all four calls/)
  assert.match(ask('What is a crew duel?').body,/Lounge.*12 guides.*Direct hits win/)
  assert.doesNotMatch(ask('Explain the rival', {...done,rules:'community',view:'room'}).body,/Monaé/)
})

test('long game questions get useful handoffs without echoing private word lists',()=>{
  const question = 'Can you please explain how to play with my friends on the same phone?'
  const answer = ask(question)
  assert.equal(answer.topic,'friends')
  assert.match(answer.body,/Game night.*2–4/)
  assert.equal(answer.question,'')
  assert.equal(JSON.stringify(answer).includes(question),false)
  const list = 'example '.repeat(12).trim()
  for(const text of [list,'How do I use my password when I play with my friends on the same phone?',question+' fake@example.test']){
    const r=ask(text)
    assert.equal(r.topic,'private')
    assert.equal(r.question,'')
  }
})
