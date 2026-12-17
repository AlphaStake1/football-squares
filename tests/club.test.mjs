import {beforeEach, afterEach, test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame, lock, advance, quickPick, toggle} from '../public/play/engine.mjs'
import {periodResults, scoringPeriods} from '../public/play/scoring.mjs'
import {fixturesForWeek, simulate} from '../public/play/season-fixtures.mjs'
import {settle, terms} from '../public/play/pool.mjs'
let loadClub, saveClub, recordGame, recordRoomFinish, recordArcade, shareGame, readChallenge
let version = 0
const now = Date.now

async function init() {
  const mod = await import(`../public/play/club.mjs?test=${++version}`)
  ;({loadClub, saveClub, recordGame, recordRoomFinish, recordArcade, shareGame, readChallenge} = mod)
}

beforeEach(async () => {
  let raw
  globalThis.localStorage = {setItem(_,val) {raw = val}, getItem() {return raw ?? null}}
  globalThis.location = new URL('https://example.org/f/play/?hidden=1#old')
  await init()
})
afterEach(() => {
  delete globalThis.localStorage
  delete globalThis.location
  Date.now = now
})

function play(seed) {
  let game = lock(quickPick(createGame(seed)))
  for (let i=0; i<4; i++) game = advance(game)
  return game
}

test('quarter wins, daily bonuses, history and replay limits survive reload', async () => {
  const c = loadClub()
  const g = play(123)
  assert.equal(recordGame(c, createGame(123)), 0)
  assert.equal(recordGame(c, g), 55 + 40*scoringPeriods(g.quarters).filter(q=>g.picks.includes(q.index)).length)
  assert.equal(c.streak, 1)
  assert.equal(c.boards, 1)
  assert.equal(recordGame(c, g), 0)
  await init()
  assert.deepEqual(loadClub(), c)
  assert.deepEqual(c.history[0].picks, g.picks)
  for(let i=0; i<14; i++) recordGame(c,play(i))
  assert.equal(c.history.length, 12)
  assert.equal(recordGame(c, g), 0)
  assert.equal(c.level, 1+Math.floor(c.xp/100))
})

test('UTC streak rolls across midnight, resets after a day off and pays goals once', () => {
  let time = Date.UTC(2026, 1, 10, 23, 59)
  Date.now = () => time
  const c = loadClub()
  assert.equal(recordArcade(c,'kick',10), 11)
  assert.equal(recordArcade(c,'rush',100), 35)
  assert.equal(recordArcade(c,'rush',30), 13)
  assert.deepEqual(c.best,{kick:10,rush:100})
  time += 120000
  assert.equal(recordArcade(c,'kick',200), 25)
  assert.equal(c.streak, 2)
  assert.equal(c.daily.runs, 1)
  time += 2*86400000
  assert.equal(loadClub().streak, 0)
  recordArcade(c,'rush',0)
  assert.equal(c.streak, 1)
  assert.equal(c.longest, 2)
  assert.equal(recordArcade(c,'__proto__',123), 0)
  assert.equal(recordArcade(c,'rush',-1), 0)
})

test('invalid storage and storage failures leave a safe playable session', async () => {
  localStorage.setItem('x','{')
  assert.equal(loadClub().name,'Rookie')
  localStorage.setItem('x',JSON.stringify({name:'<img>',level:99,history:[{},null],xp:-20,best:{kick:'foo'}}))
  const c = loadClub()
  assert.equal(c.name,'Rookie')
  assert.equal(c.level,1)
  assert.equal(c.history.length,0)
  delete globalThis.localStorage
  c.name = 'Gameday'
  assert.equal(saveClub(c),false)
  assert.equal(loadClub().name,'Gameday')
})

test('portable challenge with Unicode nickname and no unrelated URL state', async () => {
  const c = loadClub()
  c.name = 'Max 你好'
  const g = play(4294967295)
  const link = await shareGame(g,c)
  assert.ok(!link.includes('hidden'))
  location.href = link
  assert.deepEqual(readChallenge(),{seed:g.seed,match:g.match,name:c.name,picks:g.picks})
  const rival = {...readChallenge(),picks:[g.quarters[0].index]}
  recordGame(c,g,rival)
  assert.equal(c.duel.host,scoringPeriods(g.quarters).filter(q=>q.index===rival.picks[0]).length)
  assert.equal(c.duel.guest,c.hits)
})

test('malformed challenges, HTML, invalid seeds and duplicate squares are rejected', () => {
  for (const obj of [[2,1,'<script>',[]],[2,1,'test',[2,2]],[2,0,'Hi',[0,1,2,3]],[2,0,'Hi',[100]],
    [0,4,'Hi',[]], [4294967296,1,'Hi',[]],[-1,1,'Hi',[]], [1,2,'A'.repeat(20),[]],{},null]) {
    location.hash = '#challenge='+encodeURIComponent(JSON.stringify(obj))
    assert.equal(readChallenge(),null)
  }
  location.hash = '#challenge=%'
  assert.equal(readChallenge(),null)
})

test('stale tab preserves previous results and cannot re-award an old board', async () => {
  const stale = loadClub()
  const other = loadClub()
  const board = play(5)
  recordGame(other,board)
  recordArcade(other,'kick',22)
  assert.equal(recordGame(stale,board),0)
  recordArcade(stale,'rush',19)
  assert.deepEqual(stale.best,{kick:22,rush:19})
  assert.equal(stale.boards,1)
  assert.equal(stale.xp,other.xp+26)
  // A limited visible history must not limit duplicate protection.
  stale.history = []
  stale.seen = [...Array.from({length:510}, (_,i)=>String(i+10)+':0'),...stale.seen]
  saveClub(stale)
  await init()
  assert.equal(recordGame(loadClub(),board),0)
})

test('quota failure keeps the latest results for this session', () => {
  const c = loadClub()
  recordArcade(c,'kick',12)
  localStorage.setItem = () => {throw Error('Quota')}
  recordArcade(c,'rush',7)
  assert.deepEqual(loadClub().best,{kick:12,rush:7})
  recordArcade(c,'kick',18)
  assert.deepEqual(loadClub().best,{kick:18,rush:7})
})

test('a history action always targets the displayed game if a second tab changes the shared club', async () => {
  const {mountClub} = await import(`../public/play/club.mjs?test=${version}`)
  const c = loadClub()
  const original = play(12)
  recordGame(c,original)
  const teams = [{home:{abbr:'SEA',city:'Seattle'},away:{abbr:'PHX',city:'Phoenix'}}]
  const listeners = {}
  const root = {innerHTML:'',addEventListener(k,fn){ listeners[k]=fn }}
  let result
  const unmount = mountClub(root,{club:c,game:()=>original,teams,view:'profile',
    onPlay:(seed,match,rival)=>{ result = {seed,match,rival} }})
  const button = root.innerHTML.match(/data-club="(replay-[^"]+)"/)[1]
  const second = loadClub()
  recordGame(second,play(13))
  Object.assign(c,loadClub())
  assert.equal(c.history[0].seed,13)
  await listeners.click({target:{closest:()=>({dataset:{club:button}})}})
  assert.equal(result.seed,12)
  assert.equal(result.match,original.match)
  assert.deepEqual(result.rival.picks,original.picks)
  result = null
  await listeners.click({target:{closest:()=>({dataset:{club:'replay-13:0'}})}})
  assert.equal(result,null)
  unmount()
})

test('lounge presents valid challenge actions and mirrors board tile numbers and home-first scores',async () => {
  const {mountClub} = await import(`../public/play/club.mjs?test=${version}`)
  const c = loadClub()
  const root = {innerHTML:'',addEventListener(){}}
  const teams = Array(4).fill({home:{abbr:'SEA',city:'Seattle'},away:{abbr:'PHX',city:'Phoenix'}})
  const show = game => mountClub(root,{club:c,game,teams,view:'lounge'})()
  const empty = createGame(2)
  show(empty)
  assert.ok(root.innerHTML.includes('Choose squares'))
  assert.ok(!root.innerHTML.includes('Share link'))
  await assert.rejects(shareGame(empty,c))
  location.hash = '#challenge='+encodeURIComponent(JSON.stringify([0,0,'Rookie',[]]))
  assert.equal(readChallenge(),null)
  const board = {...play(2),picks:[0,8,99]}
  recordGame(c,board)
  show(board)
  assert.match(root.innerHTML,/<b>01<\/b><b>09<\/b><b>100<\/b>/)
  assert.ok(root.innerHTML.includes(`SEA ${board.quarters[3].home} &nbsp;–&nbsp; ${board.quarters[3].away} PHX`))
  assert.ok(root.innerHTML.includes('Share link'))
})

test('quarter calls use incremental points and reward only a fresh board', async () => {
  const {correctCalls}=await import('../public/play/club.mjs')
  const c=loadClub()
  const game=play(222)
  const scores=[[14,0],[14,7],[17,10],[24,10]]
  const quarters=game.quarters.map((q,i)=>({...q,home:scores[i][0],away:scores[i][1]}))
  const calls=['home','away','tie','home']
  assert.equal(correctCalls(quarters,calls),4)
  assert.equal(correctCalls(quarters,['tie','home','away',null]),0)
  assert.equal(correctCalls(quarters),0)
  const hits=scoringPeriods(quarters).filter(q=>game.picks.includes(q.index)).length
  const result={...game,quarters}
  assert.equal(recordGame(c,result,null,calls),25+hits*40+30+40)
  assert.equal(recordGame(c,result,null,calls),0)
})

test('a Q4 tie counts separately from OT in awards, progression, challenges and replays', async () => {
  const c = loadClub()
  let game = lock(toggle(createGame(22),74))
  for (let n=0; n<4; n++) game = advance(game)
  assert.deepEqual(scoringPeriods(game.quarters).map(q=>q.index),[65,68,45,74,14])
  const account = settle(game,terms(5),[{picks:game.picks,vip:false}],100)
  assert.equal(account.totals[0],10688)
  assert.equal(recordGame(c,game,{seed:22,match:0,name:'Visitors',picks:[74,14]}),25+40+15)
  assert.equal(c.periods,5)
  assert.equal(c.hits,1)
  assert.equal(c.history[0].periods,5)
  assert.equal(c.history[0].hits,1)
  assert.deepEqual(c.duel,{name:'Visitors',guest:1,host:2,periods:5})
  await init()
  assert.deepEqual(loadClub(),c)
  const replay = {...game,picks:[14,74]}
  assert.equal(recordGame(c,replay),0)
  assert.equal(c.duel.guest,2)
  assert.equal(c.duel.host,1)
  assert.equal(c.periods,5)
  assert.equal(c.hits,1)
})

test('five-hit weekly history and duels survive reload, with only four predictions', async () => {
  const {correctCalls} = await import('../public/play/club.mjs')
  const c = loadClub()
  const f = Array.from({length:18},(_,n)=>fixturesForWeek(n+1)).flat().find(f=>{
    const periods = periodResults(simulate(f))
    return new Set(periods.map(q=>q.hits[0].index)).size===5
  })
  assert.ok(f)
  const picks = periodResults(simulate(f)).map(q=>q.hits[0].index)
  let game = lock(picks.reduce(toggle,createGame(f.seed,f.match,5)))
  for(let i=0; i<4; i++) game = advance(game)
  const calls = game.quarters.map(({home,away},i,q)=>{
    const lead = home-away-(q[i-1]?.home || 0)+(q[i-1]?.away || 0)
    return lead>0 ? 'home' : lead<0 ? 'away' : 'tie'
  })
  assert.equal(correctCalls(game.quarters,[...calls,'home']),4)
  game = {...game,fixture:f.id}
  const rival = {seed:f.seed,match:f.match,fixture:f.id,picks,limit:5,name:'Five'}
  assert.equal(recordGame(c,game,rival,calls),295)
  await init()
  const saved = loadClub()
  assert.equal(saved.history[0].hits,5)
  assert.equal(saved.history[0].periods,5)
  assert.equal(saved.duel.guest,5)
  assert.equal(saved.duel.host,5)
  assert.equal(saved.periods,5)
  assert.equal(recordGame(saved,game,rival,calls),0)
  assert.equal(saved.xp,295)
})

test('older four-quarter records preserve XP and history, and count only new overtime periods', async () => {
  const legacy = {boards:7,hits:4,xp:833,seen:['22:0'],history:[
    {seed:22,match:0,picks:[74],home:19,away:16,hits:0,day:15},
  ],duel:{name:'Old team',host:4,guest:0}}
  localStorage.setItem('x',JSON.stringify(legacy))
  const c = loadClub()
  assert.equal(c.periods,28)
  assert.equal(c.history[0].periods,4)
  assert.equal(c.duel.periods,4)
  assert.equal(recordGame(c,play(22)),0)
  assert.equal(c.xp,833)
  assert.equal(c.duel.host,1)
  assert.equal(c.history[0].hits,0)
  assert.equal(c.duel.periods,5)
  const game = play(17)
  recordGame(c,game)
  await init()
  assert.equal(loadClub().periods,28+periodResults(game).length)
  assert.equal(loadClub().history[1].periods,4)
})

test('malformed overtime data does not inflate a record', () => {
  const c = loadClub()
  const game = play(22)
  game.quarters[3].regulation.index = 100
  assert.equal(recordGame(c,game),0)
  game.quarters[3].regulation.index = 74
  game.quarters[0].regulation = game.quarters[3].regulation
  assert.equal(recordGame(c,game),0)
  assert.equal(c.boards,0)
})

function roomFinal(seed = 22) {
  const g = play(seed)
  return {
    seed, match:g.match, turn:4, locked:true, me:1, cap:10,
    id:'private-room', title:'Private board', invite:'private-invite',
    players:[{name:'Home guest',picks:[65]}, {name:'Away guest',picks:[68,74,14]}],
    quarters:g.quarters.map(({hit, ...q})=>q)
  }
}

test('a verified room awards only this seat’s progress and keeps no room history or private data', async () => {
  const c = loadClub(), stale = loadClub(), room = roomFinal()
  // Guest wins Q2, regulation and OT. First board and three-pick goals each award 15.
  assert.equal(recordRoomFinish(c,room),25+3*40+30)
  assert.equal(c.xp,175)
  assert.equal(c.level,2)
  assert.equal(c.boards,1)
  assert.equal(c.hits,3)
  assert.equal(c.periods,5)
  assert.equal(c.streak,1)
  assert.equal(c.daily.boards,1)
  assert.equal(c.daily.full,1)
  assert.deepEqual(c.seen,['22:0'])
  assert.deepEqual(c.history,[])
  assert.deepEqual(c.crewRecord,{})
  assert.equal(c.duel,null)
  const raw = localStorage.getItem('football-squares.club.v1')
  assert.doesNotMatch(raw,/private|guest|picks|quarters|players|invite|room/i)
  assert.equal(recordRoomFinish(stale,{...room,id:'another-id',me:0}),0)
  assert.deepEqual(stale,c)
  await init()
  const reloaded = loadClub()
  assert.equal(recordRoomFinish(reloaded,room),0)
  assert.equal(recordGame(reloaded,play(22)),0)
  assert.deepEqual(reloaded,c)
})

test('room and solo boards share streaks, duplicate protection and daily goals', () => {
  let time = Date.UTC(2026,11,14,23,59)
  Date.now = () => time
  const c = loadClub()
  const room = {...roomFinal(),me:0}
  assert.equal(recordRoomFinish(c,room),25+40+15)
  assert.equal(c.daily.full,0)
  const solo = play(17)
  const extra = scoringPeriods(solo.quarters).filter(q=>solo.picks.includes(q.index)).length
  assert.equal(recordGame(c,solo),25+40*extra+15)
  assert.equal(recordRoomFinish(c,roomFinal(17)),0)
  const history = structuredClone(c.history)
  time += 120000
  const second = roomFinal(18)
  second.players[1] = {vip:true,picks:[0,1,2,3,4,5,6,7,8,9]}
  const periods = scoringPeriods(second.quarters)
  assert.equal(recordRoomFinish(c,second),25+40*periods.filter(q=>q.index < 10).length+30)
  assert.equal(c.streak,2)
  assert.equal(c.boards,3)
  assert.equal(c.daily.boards,1)
  assert.equal(c.daily.full,1)
  assert.deepEqual(c.history,history)
})

test('incomplete rooms, malformed outcomes, invalid seats and overlapping picks earn nothing', () => {
  const c = loadClub(), room = roomFinal()
  const q = room.quarters, other = room.players[0]
  for (const patch of [
    {turn:3}, {locked:false}, {seed:-1}, {seed:2**32}, {match:4}, {me:-1}, {me:2},
    {quarters:q.slice(0,3)}, {quarters:Array(4)}, {quarters:[...q.slice(0,3),{...q[3],regulation:{...q[3].regulation,index:100}}]},
    {players:[other]}, {players:[other,null]}, {players:[other,{left:true,picks:[3]}]},
    {players:[other,{picks:[]}]}, {players:[other,{picks:[65]}]}, {players:[other,{picks:[1,1]}]},
    {players:[other,{picks:[100]}]}, {players:[other,{vip:false,picks:[0,1,2,3,4,5]}]}, {cap:2}
  ]) assert.equal(recordRoomFinish(c,{...room,...patch}),0)
  assert.equal(recordRoomFinish(c,null),0)
  assert.deepEqual(c,loadClub())
  assert.equal(c.xp,0)
  assert.deepEqual(c.seen,[])
})
