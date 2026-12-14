import assert from 'node:assert/strict'
import test from 'node:test'

const key = 'football-squares.bank.v2'
let n = 0
const tab = () => import('../public/play/bank.mjs?quota-' + ++n)

function override(t, prop, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis,prop)
  Object.defineProperty(globalThis,prop,{value,configurable:true})
  t.after(()=>{
    if (original) Object.defineProperty(globalThis,prop,original)
    else delete globalThis[prop]
  })
}
function storage(t) {
  const values = new Map()
  const state = {
    full:false,denied:false,values,
    getItem(k) {
      if (this.denied) throw new Error('Storage disabled')
      return values.get(k) ?? null
    },
    setItem(k,v) {
      if (this.full) throw new Error('Storage full')
      values.set(k,v)
    },
  }
  override(t,'localStorage',state)
  return state
}

test('room grants retry from the latest saved balance after quota failure',async t=>{
  const disk = storage(t)
  const a = await tab(), b = await tab()
  await a.awardBonus('room:first',1500,'First')
  disk.full = true
  await assert.rejects(a.awardBonus('room:next',1500,'Next'),{code:'WALLET_UNAVAILABLE'})
  assert.equal(a.readBank().cents,501500)
  assert.equal(a.readBank().seen.includes('bonus:room:next'),false)
  disk.full = false
  await b.awardBonus('arcade:1',1000,'Game','Arcade bonus')
  const saved = await a.awardBonus('room:next',1500,'Next')
  assert.equal(saved.cents,1500)
  assert.equal((await a.awardBonus('room:next',1500,'Next')).repeated,true)
  const reloaded = (await tab()).readBank()
  assert.equal(reloaded.cents,504000)
  assert.equal(reloaded.entries.filter(e=>e.kind==='Huddle bonus').length,2)
  assert.equal(reloaded.seen.filter(id=>id==='bonus:room:next').length,1)
})

test('another tab can save the same pending room without a duplicate',async t=>{
  const disk = storage(t)
  const a = await tab(), b = await tab()
  disk.full = true
  await assert.rejects(a.awardBonus('room:one',1500,'First'),{code:'WALLET_UNAVAILABLE'})
  assert.equal(a.readBank().cents,500000)
  disk.full = false
  await b.awardBonus('room:one',1500,'First')
  assert.equal((await a.awardBonus('room:one',1500,'First')).repeated,true)
  assert.equal(a.readBank().cents,501500)
  assert.equal(a.readBank().seen.length,1)
})

test('a private or diverged session never replaces the saved journal on retry',async t=>{
  const disk = storage(t)
  const a = await tab(), b = await tab()
  await a.awardBonus('room:one',1500,'First')
  disk.full = true
  await a.awardBonus('arcade:1',1000,'Game','Arcade bonus')
  assert.equal(a.readBank().session,true)
  disk.full = false
  await b.awardBonus('room:second',1500,'Second')
  const latest = disk.values.get(key)
  await assert.rejects(a.awardBonus('room:next',500,'Next'),{code:'WALLET_CHANGED'})
  assert.equal(disk.values.get(key),latest)
  disk.denied = true
  await assert.rejects(b.awardBonus('room:next',500,'Next'),{code:'WALLET_UNAVAILABLE'})
  assert.equal(disk.values.get(key),latest)
  disk.denied = false
  const fresh = await tab()
  await fresh.awardBonus('room:next',500,'Next')
  assert.equal(fresh.readBank().cents,503500)
})

test('recovering a session-only solo journal retains its local entries without persisting the session flag',async t=>{
  const disk = storage(t)
  const a = await tab()
  disk.full = true
  await a.awardBonus('arcade:1',1000,'Game','Arcade bonus')
  assert.equal(a.readBank().session,true)
  disk.full = false
  await a.awardBonus('room:new',500,'New')
  assert.equal(JSON.parse(disk.values.get(key)).session,undefined)
  assert.equal((await tab()).readBank().cents,501500)
})

test('a queued bonus cannot resurrect an erased wallet or a forgotten seat',async t=>{
  const disk = storage(t)
  const a = await tab()
  await a.awardBonus('room:first',1500,'First')
  let release
  override(t,'navigator',{locks:{request:(_,fn)=>new Promise(resolve=>{release=resolve}).then(fn)}})
  const queued = a.awardBonus('room:pending',1500,'Pending')
  disk.values.clear()
  release()
  await assert.rejects(queued,{code:'WALLET_ERASED'})
  assert.equal(a.readBank().cents,500000)
  assert.equal(disk.values.has(key),false)
  const b = await tab()
  let active = true
  const waiting = b.awardBonus('room:absent',1500,'Pending','Huddle bonus',()=>active)
  active = false
  release()
  await assert.rejects(waiting,{code:'WALLET_ERASED'})
  assert.equal(disk.values.has(key),false)
})
