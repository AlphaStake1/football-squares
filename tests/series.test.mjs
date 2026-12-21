import test from 'node:test'
import assert from 'node:assert/strict'
import { accountFor, capFor, countFor, finished, restoreSeries, startSeries, stepSeries as step } from '../public/play/series.mjs'

const many = (s,n) => Array.from({length:n},(_,i)=>i).reduce((a,i)=>step(a,'pick',i),s)
const fill = (s,n=100) => step(step(s,'confirm'),'fill',n)
const advance = s=>step(s,'advance')

test('Standard and VIP limits apply to each board, and a lower host cap wins',()=>{
  let s=many(startSeries(2),6)
  assert.equal(capFor(s.boards[0]),5)
  assert.equal(s.boards[0].game.picks.length,5)
  assert.equal(countFor(s),0)
  assert.equal(step(s,'limit',10),s)
  assert.equal(step(s,'next'),s)
  s=fill(s)
  assert.equal(s.boards[0].state,'sold')
  assert.equal(countFor(s),5)
  assert.equal(s.boards[0].game.draw.length,1)
  assert.equal(step(s,'pick',0),s)
  s=step(s,'next')
  assert.deepEqual(s.boards[1].game.draw,[])
  assert.equal(countFor(s),5)
  s=fill(many(step(s,'limit',10),11))
  assert.equal(countFor(s),15)
  assert.equal(s.boards[1].game.picks.length,10)
  s=step(step(s,'next'),'cap',3)
  s=step(many(s,8),'confirm')
  assert.equal(countFor(s),18)
  assert.equal(capFor(s.boards[2]),3)
  assert.equal(step(s,'pick',1),s)
  assert.equal(step(s,'next'),s)
  assert.deepEqual(restoreSeries(s),s)
})

test('Quick pick keeps existing choices, respects the host limit and never rolls the axes',()=>{
  const draft=step(step(step(startSeries(),'limit',10),'cap',7),'pick',99)
  const s=step(draft,'quick')
  assert.equal(s.boards[0].game.picks[0],99)
  assert.equal(new Set(s.boards[0].game.picks).size,7)
  assert.deepEqual(s.boards[0].game.draw,[])
  assert.deepEqual(s.boards[0].game.homeDigits,[])
  assert.equal(step(s,'quick'),s)
  assert.equal(countFor(s),0)
  const waiting=step(s,'confirm')
  assert.equal(step(waiting,'quick'),waiting)
  assert.equal(countFor(waiting),7)
})

test('Cutoff cancels only the unfinished board, preserves sellouts and never draws for cancellations',()=>{
  const sold=fill(many(startSeries(),5))
  for(const draft of [step(sold,'next'),many(step(sold,'next'),1),fill(many(step(sold,'next'),3),97)]){
    const closed=step(draft,'cutoff')
    assert.equal(closed.boards[1].state,'cancelled')
    assert.equal(countFor(closed),5)
    assert.deepEqual(closed.boards[1].game.draw,[])
    assert.equal(accountFor(closed.boards[1]),null)
    assert.deepEqual(closed.boards[0],sold.boards[0])
    assert.equal(step(closed,'next'),closed)
    assert.deepEqual(restoreSeries(closed),closed)
    const final=advance(advance(advance(advance(closed))))
    assert.ok(finished(final))
    assert.deepEqual(restoreSeries(final),final)
  }
  const only=step(fill(many(startSeries(),3),97),'cutoff')
  assert.equal(countFor(only),0)
  assert.ok(finished(only))
  assert.equal(advance(only),only)
})

for(const total of [98,99,100])test('Shared score and separate receipts with '+total+' confirmed on the last board',()=>{
  let s=fill(many(step(fill(many(startSeries(1),4)),'next'),5),total)
  const last=s.boards[1]
  assert.equal(advance(s),s)
  if(total<100){
    assert.deepEqual(last.game.homeDigits,[])
    assert.deepEqual(last.game.awayDigits,[])
    assert.deepEqual(last.game.draw,[])
    assert.equal(last.state,'waiting')
    assert.equal(step(s,'next'),s)
  }else{
    assert.equal(last.state,'sold')
    assert.equal(last.game.homeDigits.length,10)
  }
  s=step(s,'cutoff')
  const b=s.boards[1]
  assert.equal(b.covered.length,100-total)
  assert.ok(b.covered.every(i=>!b.game.picks.includes(i)))
  assert.equal(accountFor(b).houseAfterCover,(total-98)*1000)
  assert.equal(s.boards[0].game.draw.length,1)
  assert.notEqual(s.boards[0].game.draw[0],b.game.draw[0])
  for(let i=0;i<4;i++){
    s=advance(s)
    const scores=board=>board.game.quarters.map(q=>[q.home,q.away])
    assert.deepEqual(scores(s.boards[0]),scores(s.boards[1]))
    assert.deepEqual(restoreSeries(s),s)
  }
  assert.ok(finished(s))
  assert.equal(advance(s),s)
  for(const board of s.boards){
    const r=accountFor(board)
    assert.equal(r.gross,100000)
    assert.equal(r.totals[0]+r.crowd+r.carry+r.host+r.houseAfterCover,r.paid)
  }
})

test('Local restore rejects altered draws, different score replays and invalid states',()=>{
  const s=advance(step(fill(many(step(fill(many(startSeries(),3)),'next'),2),98),'cutoff'))
  const corrupt=mutate=>{
    const copy=structuredClone(s)
    mutate(copy)
    assert.equal(restoreSeries(copy),null)
  }
  corrupt(x=>x.boards[1].covered.pop())
  corrupt(x=>x.boards[0].game.homeDigits.reverse())
  corrupt(x=>x.boards[0].game.quarters[0].home++)
  corrupt(x=>x.boards[0].cap=2)
  corrupt(x=>x.boards[1].state='sold')
  corrupt(x=>x.boards[1].game=advance(step(fill(many(startSeries(),2)),'cutoff')).boards[0].game)
  corrupt(x=>x.boards[0].game.match=4)
  corrupt(x=>x.closed=false)
  corrupt(x=>x.boards[1].fill=97)
  corrupt(x=>x.boards.push(null))
  assert.equal(restoreSeries(null),null)
  assert.equal(restoreSeries({boards:[]}),null)
  assert.throws(()=>startSeries(5))
})
