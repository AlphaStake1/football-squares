import { hash, publicFill } from './season-fixtures.mjs'
import { terms, estimate, portions } from './pool.mjs'

// Keep overlapping bands at 20 and 100, as in the original Quick Pick flow.
export const ranges = [
  ['All credit tiers',5,1000],
  ['Casual · 5–20',5,20],
  ['Regular · 20–100',20,100],
  ['High roller · 100–1,000',100,1000],
]
export const approaches = ['Lower entries','Balanced','Larger pools']

export function tierPreview(fixture, tier, vip = false, style = 1) {
  const rules = terms(tier)
  const available = vip || !rules.vipOnly
  // This is a sample waiting room, never an assertion about real people.
  // At kickoff the crowd allocation must match createSession exactly.
  const key = fixture.id + '/' + tier
  const interest = Math.min(95, 50 + (tier<=20 ? 30 : tier>=100 ? 20 : 0) + hash(key) % 25)
  const before = Math.floor(interest * .85) + hash('wait/' + key) % 10
  const fill = publicFill(fixture, rules.min)
  const forecast = estimate(rules,fill)
  const normal = portions(forecast.playerPool,[30,50,30,90])
  const overtime = portions(forecast.playerPool,[30,50,30,45,45])
  const fit = style===0 && tier<=20 || style===2 && tier>=100 ? 20 :
    style===1 && tier>=20 && tier<=100 ? 15 : 0
  return {
    tier, rules, available, interest, before, fill, forecast, normal, overtime, fit,
    recommendation: interest + fit, limit:available ? vip ? 10 : 5 : 0,
  }
}

export function recommendedTiers(fixture, choices, range, style, vip) {
  const [,min,max] = ranges[range] || ranges[0]
  return choices.filter(tier=>tier>=min && tier<=max)
    .map(tier=>tierPreview(fixture,tier,vip,style))
    .sort((a,b) => Number(b.available) - Number(a.available) ||
      b.recommendation - a.recommendation || a.tier - b.tier)
}

const pad = n => String(n).padStart(2,'0')
function remaining(ms) {
  const minutes = Math.ceil(ms / 60000)
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor(minutes / 60) % 24
  return (days ? days + 'd ' : '') + (days || hours ? hours + 'h ' : '') + pad(minutes % 60) + 'm'
}
export function kickoffStatus(fixture, now = Date.now()) {
  if (!fixture.kickoff) return fixture.round ? 'Simulated bracket' : 'Kickoff pending'
  const distance = Date.parse(fixture.kickoff) - now
  if (distance <= 0) return 'Scheduled kickoff passed'
  const cutoff = distance - 3600000
  return 'Kickoff in ' + remaining(distance) + (cutoff > 0 ?
    ' · Cutoff in ' + remaining(cutoff) : ' · Cutoff passed')
}
