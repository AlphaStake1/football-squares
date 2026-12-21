import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, toggle, lock, quickPick, advance, restoreGame } from '../public/play/engine.mjs';
import { bonusPoolContribution, groupBonus, portions, tiers, settle, estimate, terms, seating } from '../public/play/pool.mjs';
import { periodResults } from '../public/play/scoring.mjs';
import { readBank, enter, pay, awardBonus, refill } from '../public/play/bank.mjs';

function game(seed) {
  let g = lock(quickPick(createGame(seed,0,5)));
  for (let n=0;n<4;n++) g = advance(g);
  return g;
}
test('five-square opt-in caps, OT replay and v1 storage migration preserve the Q4 tie', () => {
  const g = game(22);
  assert.equal(g.picks.length,5);
  const full = quickPick(createGame(22,0,5));
  assert.equal(toggle(full,8),full);
  assert.deepEqual(restoreGame(JSON.parse(JSON.stringify(g))),g);
  const old = structuredClone(g);
  delete old.quarters[3].regulation;
  assert.deepEqual(restoreGame(old),g);
  const bad = structuredClone(g);
  bad.quarters[3].regulation.home++;
  assert.equal(restoreGame(bad),null);
  const plain = periodResults(g);
  assert.deepEqual(plain.map(p=>p.period),['Q1','Q2','Q3','Q4','OT']);
  assert.equal(plain[3].home,plain[3].away);
  for (const [round,factor] of Object.entries({'':1, WC:1.5,DIV:2,CONF:3.5,SB:5})) {
    const results = periodResults(g,round);
    for (const [n,{home,away,hits}] of results.entries()) {
      const x = home%10, y = away%10;
      const digits = hits.map(h=>[g.homeDigits[h.index%10],g.awayDigits[Math.floor(h.index/10)]]);
      assert.deepEqual(digits,[[x,y],[y,x],[(x+5)%10,(y+5)%10],[(y+5)%10,(x+5)%10]]);
      assert.deepEqual(hits.map(h=>h.green),[45,30,15,10].map(w=>[200,250,200,250,200][n]*factor*w/100));
    }
  }
});
test('all eight tiers, host margins, VIP entry and fill boundaries',()=>{
  for (const t of tiers) {
    const h=terms(t), mixed=terms(t,true), only=terms(t,true,true);
    const hp=t>=100, cp=t>=50;
    assert.deepEqual([h.min,h.house,h.vip,h.vipOnly],[hp?97:95,hp?8:5,5,hp]);
    assert.deepEqual([mixed.min,mixed.host,mixed.house,mixed.vip],[t===10?98:97,cp?5:3,cp?3:2,cp?3:0]);
    assert.deepEqual([only.min,only.host,only.house,only.reserved],[t===10?98:97,cp?5:3,2,cp?3:0]);
    assert(!estimate(h,h.min-1).ready);
    assert.equal(estimate(h,h.min).gross,t*10000);
    assert.equal(estimate(mixed,97).gross,t*9700);
    assert.throws(()=>settle(game(1),h,[],h.min-1));
  }
  assert.throws(()=>terms(25));
  assert.throws(()=>seating(1,[{picks:[5,5]}],98));
  assert.throws(()=>seating(1,[{picks:[0]},{picks:[0]}],98));
  assert.throws(()=>seating(1,[{picks:[2]}],98,true));
  assert.deepEqual(portions(10,[1,1,1]),[4,3,3]);
  assert.deepEqual([groupBonus(1),groupBonus(2),groupBonus(4,4),groupBonus(20,20)],[0,500,2500,3000]);
});
test('ten-credit community guarantee never relies on a winning House position',()=>{
  const rules=terms(10,true);
  for(const fill of [0,1,95,97]){
    assert.equal(estimate(rules,fill).ready,false);
    assert.throws(()=>settle(game(1),rules,[],fill),/below/);
  }
  for(const fill of [98,99,100]){
    const split=estimate(rules,fill);
    assert.deepEqual([split.playerPool,split.host,split.gross],[95000,3000,100000]);
    assert.equal(split.guarantee,(100-fill)*1000);
    assert.equal(split.houseAfterCover,(fill-98)*1000);
    assert.equal(split.paid,split.playerPool+split.host+split.houseAfterCover);
  }
  let held=0;
  for(let n=1;n<=100;n++){
    const outcome=settle(game(n),rules,[],98);
    held+=outcome.carry;
    assert.equal(outcome.carry,outcome.dead);
    assert.equal(outcome.crowd+outcome.carry,95000);
    assert.equal(outcome.houseAfterCover,0);
    assert.equal(outcome.host,3000);
  }
  assert.ok(held>0);
});
test('covered hits fund occasional bonuses in full, including repeated periods and overtime',()=>{
  const rules=terms(10,true);
  const digits=Array.from({length:10},(_,i)=>i);
  const g={phase:'final',seed:2216,homeDigits:digits,awayDigits:digits,quarters:[
    {home:3,away:0},{home:13,away:0},{home:17,away:0},
    {home:23,away:20,regulation:{home:20,away:20}},
  ]};
  const players=[{picks:[7],vip:true}];
  // The House covers indices 0 and 3. The player wins Q3 only.
  assert.deepEqual(seating(g.seed,players,98).flatMap((s,i)=>s?[]:[i]),[0,3]);
  const result=settle(g,rules,players,98);
  assert.equal(bonusPoolContribution(rules,result),14250+23750+21375+21375);
  assert.deepEqual(result.totals,[14250]);
  assert.equal(result.host,3000);
  assert.equal(result.houseAfterCover,0);
  assert.ok(result.lines.every(line=>line.shared===0));
  assert.equal(bonusPoolContribution(rules,settle(g,rules,players,100)),0);
  assert.equal(bonusPoolContribution(terms(5,true),{carry:1234}),0);
});
test('practice journal prevents duplicate debits, duplicate grants and overdrafts',async()=>{
  const g=game(22), config={tier:1000,vip:true,fill:98};
  const paid=await Promise.all([enter(g,config,'Demo'),enter(g,config,'Demo')]);
  assert.equal(paid.filter(p=>p.repeated).length,1);
  assert.equal(readBank().cents,0);
  await assert.rejects(async()=>enter(game(42),config,'No funds'),/more practice/);
  const outcome=settle(g,terms(config.tier),[{picks:g.picks,vip:true}],config.fill);
  await assert.rejects(async()=>pay(g,{...config,fill:100},outcome,'Bad receipt'),/matching/);
  await pay(g,config,outcome,'OT');
  assert.equal((await pay(g,config,outcome,'OT')).repeated,true);
  assert.equal(readBank().cents,outcome.totals[0]);
  await awardBonus('game1',1500,'Team');
  await awardBonus('game1',1500,'Team');
  assert.equal(readBank().cents,outcome.totals[0]+1500);
  await refill();
  assert(readBank().cents>=500000);
  assert.equal((await refill()).cents,0);
});
test('rounding, dead shares and VIP awards balance for 12,000 final statements',()=>{
  let dead=0, shared=0, overtime=0;
  for(let seed=0;seed<500;seed++) {
    const g=game(seed);
    for (const tier of tiers) for(const type of [0,1,2]){
      const rules=terms(tier,type!==0,type===2);
      const fill=rules.min+(seed%(101-rules.min));
      const players=[{picks:g.picks,vip:true}];
      const r=settle(g,rules,players,fill);
      assert.equal(r.gross,r.paid+r.guarantee);
      assert.equal(r.gross,r.totals[0]+r.house+r.host+r.crowd+r.carry);
      assert.equal(bonusPoolContribution(rules,r),rules.coverage?r.dead:0);
      assert.equal(r.lines.reduce((n,l)=>n+l.base,0),r.playerPool);
      assert(r.house>=0 && r.host>=0 && r.carry>=0);
      if (r.dead) dead++;
      if (r.lines.some(l=>l.shared)) shared++;
      if (r.lines.length===5) overtime++;
    }
  }
  assert(dead>0&&shared>0&&overtime>0);
});
