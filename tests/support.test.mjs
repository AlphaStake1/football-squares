import test from 'node:test'
import assert from 'node:assert/strict'
import { bulletin, calendarFile, draftIssue, fantasyPoints, gameDay, rssSnapshot } from '../public/play/support.mjs'
import { nflTeams } from '../public/play/season-fixtures.mjs'

const now = Date.parse('2026-12-14T17:00:00Z')

test('edition lists only assigned, upcoming regular season events and respects the team filter',()=>{
  const report = gameDay(now)
  assert.equal(report.games.length,6)
  assert.deepEqual(report,gameDay(now))
  assert.ok(report.unassigned.length>0)
  assert.ok(report.unassigned.every(f=>!f.kickoff))
  for (const team of nflTeams) {
    const {games,unassigned}=gameDay(now,team.abbr)
    assert.ok([...games,...unassigned].every(f=>[f.away.abbr,f.home.abbr].includes(team.abbr)))
    assert.ok(games.every((f,i)=>Date.parse(f.kickoff)>=(i?Date.parse(games[i-1].kickoff):now)))
    assert.equal((calendarFile(games,now).match(/BEGIN:VEVENT/g) || []).length,games.length)
  }
  assert.throws(()=>gameDay(NaN))
  assert.throws(()=>gameDay(now,'FAKE'))
  const late=gameDay(Date.parse('2027-03-01T00:00:00Z'))
  assert.equal(late.games.length,0)
  assert.match(bulletin(late),/No later kickoffs/)
  assert.equal(calendarFile(late.unassigned,late.now),'')
})

test('calendar is UTC, deduplicated and folded at 75 UTF-8 octets without injected calendar properties',()=>{
  const {games,unassigned}=gameDay(now)
  const f=games[0]
  const modified = {...f,away:{...f.away,city:'City, one;\nSUMMARY:fake'+'é'.repeat(40)}}
  const ics = calendarFile([modified,...games,...unassigned],now)
  assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,6)
  assert.match(ics,/^BEGIN:VCALENDAR\r\nVERSION:2.0\r\n/)
  assert.match(ics,/END:VCALENDAR\r\n$/)
  for(const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line)<=75)
  assert.ok(!ics.includes('\nSUMMARY:fake'))
  assert.ok(ics.includes('City\\, one\\;\\nSUMMARY:fake'))
  for(const event of games){
    assert.ok(ics.includes('DTSTART:'+new Date(event.kickoff).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'))
    assert.ok(ics.includes('UID:football-squares-'+event.id))
  }
  assert.equal(calendarFile([f],Date.parse(f.kickoff)+1),'')
})

test('news files are local copies with no invite, origin credentials or profile data',()=>{
  const report=gameDay(now)
  const rss=rssSnapshot({...report,heading:'Local & <simple>'},'https://viewer:sample@local.invalid/football/play/index.html?invite=hidden#private')
  assert.match(rss,/Local &amp; &lt;simple&gt;/)
  assert.match(rss,/https:\/\/local.invalid\/football\/play\/#support/)
  assert.doesNotMatch(rss,/viewer|sample@|invite|private|hidden/)
  assert.equal((rss.match(/<item>/g)||[]).length,7)
  assert.throws(()=>rssSnapshot(report,'javascript:void(0)'))
  assert.ok(bulletin(report).includes(report.tip))
})

test('draft guards discourage credentials and personal identifiers without saving anything',()=>{
  for (const value of ['', '  ','A'.repeat(1801),'user@example.invalid','https://local.invalid/',
    '123 456 7890','seed phrase','secret wallet address','a\u202eb']) {
    assert.notEqual(draftIssue(value,'support'),'')
  }
  assert.equal(draftIssue('Board froze after Q2 at 14–17.','support'),'')
  assert.equal(draftIssue('Plain text <sample> only.','submission'),'')
})

test('standard, half and full PPR lab calculates each line, validates bounds and handles ties',()=>{
  const a={yards:105,td:1,catches:2}
  const b={yards:62,td:1,catches:8}
  assert.deepEqual([0,.5,1].map(w=>fantasyPoints(a,w)),[16.5,17.5,18.5])
  assert.deepEqual([0,.5,1].map(w=>fantasyPoints(b,w)),[12.2,16.2,20.2])
  assert.equal(fantasyPoints({yards:0,td:0,catches:0},0),0)
  for(const p of [null,{...a,yards:-1},{...a,td:11},{...b,catches:30.1},{...a,td:NaN}]){
    assert.equal(fantasyPoints(p,.5),null)
  }
  assert.equal(fantasyPoints(a,5),null)
})
