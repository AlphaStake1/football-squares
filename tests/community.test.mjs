import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { parseInvite, pollDelay, roomSummary } from '../public/play/community.mjs'
import {
  access, remember, forget, balance, countFinish, fromLink, guestLink, hostStats,
  maxFill, openSeats, preferences, preview, requestRoom, savePreferences, seatCap, roomPreset,
} from '../public/play/community-data.mjs'
import { fixturesForWeek } from '../public/play/season-fixtures.mjs'
import { coachRoom, roomStandings } from '../public/play/community-views.mjs'
import { announcements, roomPath, roomLifetime } from '../public/play/room-options.mjs'
import { hostStyles, hostTip, playExamples, roomStage } from '../public/play/community-coach.mjs'

const store = new Map()
Object.defineProperty(globalThis,'localStorage',{
  configurable:true, value:{
    get length() { return store.size },
    key:i=>[...store.keys()][i],
    getItem:key=>store.get(key) || null,
    setItem:(key,value)=>store.set(key,value),
    removeItem:key=>store.delete(key),
  },
})
beforeEach(()=>store.clear())
const origin = 'https://example.test'
const seat = {id:Date.now()+'-'+'a'.repeat(32), key:'b'.repeat(64), secret:'c'.repeat(64)}
const invite = 'd'.repeat(64)
const room = {
  title:'Game Night', invite, digest:'e'.repeat(64), me:0, count:2, match:1, cap:10,
  players:[{name:'Cloud',picks:[1,2],vip:true},{name:'Ridge',picks:[5],vip:false}],
  rules:{tier:1000}, turn:4, locked:true, real:3, crowd:94, bonus:1500,
  statement:{totals:[6500,4000],host:1455},
}

test('guest links contain only the public room locator and guest capabilities in the fragment',()=>{
  const link = guestLink(origin,seat,invite)
  const expected = {id:seat.id,key:seat.key,invite}
  assert.ok(!link.includes(seat.secret))
  assert.equal(new URL(link).search,'')
  assert.deepEqual(parseInvite(new URL(link).hash),expected)
  assert.deepEqual(fromLink(link,origin),expected)
  assert.equal(fromLink(link,'https://other.test'),null)
  assert.equal(fromLink(link.replace('#','?x=2#'),origin),null)
  for (const bad of [undefined, '', '#room=', link, link.split('#')[1],
    '#room='+seat.id+'.'+invite, new URL(link).hash+'x']) assert.equal(parseInvite(bad),null)
})

test('membership and summaries never retain invite, roster, or room service response',()=>{
  assert.equal(remember(seat,{...room,calls:true,callState:{mine:'away'}}),true)
  const record = access(seat.id)
  assert.equal(record.digest,room.digest)
  assert.equal(record.secret,seat.secret)
  assert.equal(record.axisDigest,'')
  const axisDigest='1'.repeat(64)
  assert.ok(remember(seat,{...room,axisDigest,draw:['private'],receipt:'hidden'}))
  assert.equal(access(seat.id).axisDigest,axisDigest)
  const saved = [...store.values()].join()
  for (const bad of [invite, 'Cloud', 'Ridge','players','statement','calls','callState','away','draw','receipt','private']) assert.ok(!saved.includes(bad))
  const expires = Number(seat.id.slice(0,13)) + roomLifetime
  assert.deepEqual(roomSummary(),[{id:seat.id,title:'Game Night',isHost:true,expires}])
  forget(seat.id)
  assert.deepEqual(roomSummary(),[])
  const expired = {...seat, id:(Date.now()-roomLifetime-1)+'-'+'a'.repeat(32)}
  remember(expired,room)
  assert.deepEqual(roomSummary(),[])
  assert.equal(access(expired.id),null)
})

test('coach context contains teams, score and picks without access material',()=>{
  const pair = {home:{name:'Cloud'},away:{name:'Meadow'}}
  const data = coachRoom({room:{...room,...seat,callState:{mine:'home'}},teams:[null,pair]})
  for (const key of ['secret','invite','key','callState']) assert.ok(!(key in data))
  assert.equal(data.game.phase,'final')
  assert.deepEqual(data.game.picks,room.players[0].picks)
  assert.deepEqual(data.match,pair)
})

test('host presets borrow a matchup only and never inherit picks, calls, seed or other player details',()=>{
  assert.deepEqual(roomPreset({kind:'daily',match:0,fixture:'',seed:42,picks:[1],calls:true,secret:seat.secret}),{
    kind:'daily',title:'Private Daily',match:0,week:0,fixture:'',seats:20,
  })
  const fixture = fixturesForWeek(3)[0]
  assert.deepEqual(roomPreset({kind:'friend',match:1,fixture:fixture.id}),{
    kind:'friend',title:'Friend Challenge',match:fixture.match,week:3,fixture:fixture.id,seats:2,
  })
  assert.equal(openSeats({seats:2,count:1,real:3}),1)
  assert.equal(openSeats({seats:2,count:2,real:3}),0)
  for (const bad of [null,{}, {kind:'daily',match:'2'},{kind:'friend',match:4},
    {kind:'friend',match:1,fixture:'unknown'},{kind:'other',match:0}]) assert.equal(roomPreset(bad),null)
})

test('call rooms take ranks from the server while matching prizes to the original seat',()=>{
  const standings = [
    {seat:1,hits:0,correct:2,rank:1,tied:false,wins:[]},
    {seat:0,hits:0,correct:1,rank:2,tied:false,wins:[]},
  ]
  const r = {...room,calls:true,callState:{standings}}
  assert.deepEqual(roomStandings(r),[{...standings[0],prize:4000},{...standings[1],prize:6500}])
  assert.ok(roomStandings({...r,turn:3}).every(row=>row.prize===null))
  assert.ok(!standings.some(row=>Object.hasOwn(row,'prize')))
})

test('room and local wallet balances remain distinct at all caps',()=>{
  assert.equal(seatCap(room),10)
  assert.equal(seatCap({...room,me:1}),5)
  assert.equal(seatCap({...room,cap:3}),3)
  assert.deepEqual(balance(room),{
    start:1000000,entry:200000,winnings:6500,host:1455,remaining:807955,wallet:1500,
  })
  assert.deepEqual(balance({...room,me:1}),{
    start:1000000,entry:100000,winnings:4000,host:0,remaining:904000,wallet:1500,
  })
  assert.equal(balance({...room,rules:{tier:5}}).start,500000)
  assert.equal(balance({...room,cap:6}).start,600000)
})

test('standings count repeat hits and both regulation and overtime, with tied ranks',()=>{
  const r = {
    ...room,players:[...room.players,{picks:[7]},{picks:[28]}],
    quarters:[{index:1},{index:5},{index:1},{index:7,regulation:{index:5}}],
    statement:{totals:[2700,4100,2500,0],host:500,crowd:900},
  }
  assert.deepEqual(roomStandings(r),[
    {seat:0,rank:1,tied:true,hits:2,wins:['Q1','Q3'],prize:2700},
    {seat:1,rank:1,tied:true,hits:2,wins:['Q2','Q4'],prize:4100},
    {seat:2,rank:3,tied:false,hits:1,wins:['OT'],prize:2500},
    {seat:3,rank:4,tied:false,hits:0,wins:[],prize:0},
  ])
  // Final totals belong to each original seat even when the displayed order changes.
  const rows = roomStandings({...r,quarters:[{index:5},{index:5},{index:99},{index:5}]})
  assert.deepEqual(rows.map(x=>[x.seat,x.rank,x.hits,x.prize]),
    [[1,1,3,4100],[0,2,0,2700],[2,2,0,2500],[3,2,0,0]])
})

test('nothing from an unplayed period or unsettled prize appears in standings',()=>{
  const r = {...room,quarters:[{index:5},{index:99},{index:1},{regulation:{index:5},index:1}]}
  for (const state of [{locked:false},{turn:0}]) {
    for (const row of roomStandings({...r,...state})) {
      assert.equal(row.rank,null)
      assert.equal(row.prize,null)
      assert.equal(row.hits,0)
    }
  }
  const midway = roomStandings({...r,turn:2})
  assert.deepEqual(midway.map(row=>[row.seat,row.wins,row.rank,row.prize]),[[1,['Q1'],1,null],[0,[],2,null]])
})

test('practice calculator honors crowd, qualification, VIP capacity and group bonus',()=>{
  const setup = {tier:50,count:10,vipCount:3,cap:10,real:42,boost:'Standard',allCheered:true}
  assert.equal(maxFill(setup),65)
  assert.equal(maxFill({...setup,vipOnly:true}),100)
  assert.equal(maxFill({...setup,cap:2}),20)
  const split = preview(setup)
  assert.equal(split.fill,97)
  assert.equal(split.crowd,55)
  assert.equal(split.bonus,3000)
  assert.equal(split.house+split.host+split.playerPool+split.reserved,split.gross)
  assert.equal(preview({...setup,boost:'Full stands'}).fill,100)
  assert.equal(preview({...setup,boost:'Players only'}).ready,false)
})

test('player limits reserve one square for every other seat before the crowd fills',()=>{
  // Nine full VIP seats and one with seven picks leave three squares.
  const players = Array.from({length:10},(_,i)=>({
    vip:true,picks:Array.from({length:i===9?7:10},(_,n)=>i*10+n),
  }))
  players.push({picks:[],vip:true},{picks:[],vip:false})
  const r = {cap:10,players,count:12,me:10,real:97,fill:100}
  assert.equal(openSeats(r),1)
  assert.equal(seatCap(r),2)
  assert.equal(seatCap({...r,pickLimit:1}),1)
  assert.equal(openSeats({count:13,real:97,openSeats:0}),0)
  players.push({picks:[],vip:false})
  assert.equal(openSeats({...r,count:13}),0)
  assert.equal(seatCap(r),1)
  assert.equal(seatCap({...r,me:0}),10)
  assert.equal(openSeats({...r,locked:true}),0)
  assert.equal(openSeats({count:20,real:0}),0)
  assert.equal(openSeats({count:2,real:0,fill:100}),18)
})

test('larger groups poll less frequently and rate limits need no JSON body',async t=>{
  assert.ok(pollDelay({count:20}) > pollDelay({count:2}))
  assert.ok(pollDelay({count:20,turn:4}) > pollDelay({count:20}))
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:429}))
  await assert.rejects(requestRoom({action:'read',...seat},new AbortController().signal),
    error=>error.status===429 && error.message.includes('Wait one minute'))
})

test('settings are allowlisted, anonymous analytics count a host final once',()=>{
  savePreferences({...preferences(),trained:true,cap:8,tier:250,invite})
  assert.equal(preferences().trained,true)
  assert.equal(preferences().cap,8)
  assert.equal(preferences().tier,250)
  assert.ok(![...store.values()].join().includes(invite))
  assert.equal(countFinish({...room,id:seat.id,me:1}),false)
  assert.equal(countFinish({...room,id:seat.id}),true)
  assert.equal(countFinish({...room,id:seat.id}),false)
  assert.deepEqual(hostStats(),{finished:1,players:2,squares:3,crowd:94,host:1455,group:1500,bonusPool:0})
})

test('the host record adds each room contribution once and keeps wallet bonuses separate',()=>{
  const final={...room,id:seat.id,rules:{tier:10,coverage:'full-pool-v1'},
    statement:{totals:[0,0],host:3000,carry:14250}}
  assert.equal(countFinish({...final,me:1}),false)
  assert.equal(countFinish(final),true)
  assert.equal(countFinish(final),false)
  assert.equal(countFinish({...final,id:Date.now()+'-'+'f'.repeat(32)}),true)
  assert.equal(hostStats().bonusPool,28500)
  assert.equal(hostStats().host,6000)
  assert.equal(hostStats().group,3000)
  assert.equal(balance(final).wallet,room.bonus)
})

test('five optional coaching styles stay local and suggest only preset announcements',()=>{
  const styles = hostStyles.filter(([id])=>id!=='off')
  assert.deepEqual(styles.map(([,name])=>name),[
    'OC Phil','Professional Advisor','Community Friend','Hype Master','Zen Mentor',
  ])
  assert.equal(preferences().tone,'oc_phil')
  for (const [stage] of playExamples) {
    const tips = styles.map(([id])=>hostTip(id,stage))
    assert.equal(new Set(tips.map(t=>t.text)).size,5)
    assert.ok(tips.every(t=>t.text && (stage==='final' ? t.notice===null : announcements.includes(t.notice))))
    assert.equal(hostTip('off',stage),null)
  }
  savePreferences({...preferences(),tone:'zen_mentor'})
  assert.equal(preferences().tone,'zen_mentor')
  savePreferences({...preferences(),tone:'custom text'})
  assert.equal(preferences().tone,'oc_phil')
  assert.ok(![...store.values()].join().includes('custom text'))
})

test('host guidance tracks the guest roster, capacity and quarter',()=>{
  const r = {count:1,players:[{picks:[1],ready:true}],fill:97,rules:{min:97}}
  assert.equal(roomStage(r),'welcome')
  r.count++
  r.players.push({picks:[],ready:false})
  assert.equal(roomStage(r),'picks')
  r.players[1].picks=[7]
  assert.equal(roomStage({...r,fill:2}),'fill')
  assert.equal(roomStage(r),'ready')
  r.players[1].ready=true
  assert.equal(roomStage(r),'kickoff')
  assert.deepEqual([0,1,2,3,4].map(turn=>roomStage({locked:true,turn})),['play','play','half','stretch','final'])
})

test('room traffic is a same-origin POST with only the site as referrer and no ambient credentials, redirect or query',async t=>{
  let request
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    request={url,...options}
    return Response.json({unchanged:true})
  })
  const result = await requestRoom({action:'read',...seat},new AbortController().signal)
  assert.equal(result.unchanged,true)
  assert.equal(request.url,roomPath)
  assert.ok(!request.url.includes('?'))
  assert.equal(request.method,'POST')
  assert.equal(request.headers['Content-Type'],'application/json')
  assert.equal(request.mode,'same-origin')
  assert.equal(request.credentials,'omit')
  assert.equal(request.referrerPolicy,'strict-origin')
  assert.equal(request.cache,'no-store')
  assert.equal(request.redirect,'error')
})
