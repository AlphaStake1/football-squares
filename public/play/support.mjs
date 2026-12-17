import { fixturesForWeek, nflTeams, teamFor } from './season-fixtures.mjs'

// No automatic network requests, contact lookup or storage. Exports are created
// on demand from the published fixture list or a user-reviewed text draft.
const leagueSchedule = 'https://www.nfl.com/schedules'
const leagueNews = 'https://www.nfl.com/news'
const official = [
  ['ESPN Fantasy','Scoring formats','Compare standard and point-per-reception settings.',
    'https://support.espn.com/hc/en-us/articles/360003914032-Scoring-Formats'],
  ['NFL Fantasy','League migration','Returning manager? Read the NFL’s guide to moving eligible leagues to ESPN Fantasy.',
    'https://support.nfl.com/hc/en-us/articles/51432184474516-NFL-Fantasy-Football-League-Migration-to-ESPN-Fantasy-Football-Frequently-Asked-Questions'],
  ['Yahoo Fantasy','First season','Understand the manager and commissioner roles before joining a league.',
    'https://help.yahoo.com/kb/fantasy-football/sign-join-league-create-sln24156.html'],
  ['Sleeper','League settings','Explore draft formats, custom scoring and league communication.',
    'https://sleeper.com/fantasy-football'],
  ['CBS Sports Fantasy','Player coverage','Find fantasy football analysis, rankings and player updates.',
    'https://www.cbssports.com/fantasy/football/'],
  ['Draft Sharks','Draft research','Compare projections and draft preparation tools. Some features are paid.',
    'https://www.draftsharks.com/'],
]
const externalNotice = 'Outside links open a new tab. The other site sets its own privacy rules, fees and eligibility. Football Squares is independent. No account or roster is linked here.'
const esc = value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const external = (href,title)=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer external" referrerpolicy="no-referrer">${esc(title)} <span aria-hidden="true">↗</span><span class="sp-sr"> (external, new tab)</span></a>`
const action = (key,label,cls='',arg='')=>`<button type="button" class="sp-btn ${cls}" data-sp="${key}" data-val="${esc(arg)}">${esc(label)}</button>`
const goTo = (page,label)=>action('go',label,'',page)
const option = (value,title,current)=>`<option value="${esc(value)}"${value===current?' selected':''}>${esc(title)}</option>`
const longDate = new Intl.DateTimeFormat('en-US',{
  weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',
})
const slot = f => longDate.format(new Date(f.kickoff))
const titleFor = f => `${f.away.city} (${f.away.abbr}) at ${f.home.city} (${f.home.abbr})`
const reminder = 'Times can change. Check the official schedule before kickoff. Scores in Football Squares are simulated.'
const training = [
  'Name the home column and away row for a 24–17 score, then try the daily Score Snap.',
  'Host a halftime huddle. Compare one last-digit prediction each and review the result together.',
  'Try one fresh board with a single pick. Make a quarter call before every simulated result.',
  'Build a two-color marker in Studio. Check whether you can recognize it at board size.',
  'Play Route Rush. Say each direction out loud, then try the sequence from memory.',
  'Read a 21–14 score in both directions. Which pair wins the direct award? Which earns reverse Green?',
  'Try Field goal. Track the wind before every kick and compare your fifth attempt with the first.',
]

export function gameDay(now=Date.now(),abbr='') {
  if(!Number.isFinite(now) || now<0 || !Number.isFinite(new Date(now).getTime())) throw new RangeError('Invalid date')
  if(abbr && !teamFor(abbr)) throw new RangeError('Unknown team')
  const games = Array.from({length:18},(_,i)=>fixturesForWeek(i+1)).flat().filter(
    f=>!abbr || f.home.abbr===abbr || f.away.abbr===abbr)
  const upcoming = games.filter(f=>Date.parse(f.kickoff)>=now).sort(
    (a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff) || a.id.localeCompare(b.id))
  const team = teamFor(abbr)
  return {
    heading:team ? `${team.city} · ${team.abbr}` : 'All teams',
    asOf:new Date(now).toISOString().slice(0,10),now,
    games:upcoming.slice(0,6),unassigned:games.filter(f=>!f.kickoff),
    tip:training[Math.floor(now/86400000)%training.length],
  }
}

export function bulletin(report) {
  const rows = report.games.map(f=>`Week ${f.week} • ${titleFor(f)} • ${slot(f)}`)
  return [
    'Football Squares • Game-day edition',`${report.heading} • ${report.asOf} UTC`,'',
    'Your practice drill',report.tip,'','Upcoming scheduled kickoffs',
    ...(rows.length ? rows : ['No later kickoffs with an assigned time in this schedule.']),
    '',reminder,leagueSchedule,
  ].join('\n')
}

// A snapshot for readers that can open a saved RSS file. Never encode private
// URL parameters, fragments, room IDs, alias text or player details.
export function rssSnapshot(report,base) {
  const origin = new URL(base)
  if(!['https:','http:'].includes(origin.protocol)) throw new RangeError('Invalid page')
  const page = origin.origin+new URL('.',origin).pathname
  const items = [{id:'drill-'+report.asOf,title:'Daily practice • '+report.asOf,body:report.tip,page:'arcade'},
    ...report.games.map(f=>({id:f.id,title:`Week ${f.week} • ${titleFor(f)}`,body:slot(f)+'. '+reminder,page:'schedule'}))]
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>Football Squares • ${esc(report.heading)}</title>
<link>${esc(page)}#support</link>
<description>Saved game-day edition for ${report.asOf} UTC. Simulated game. Times may change.</description>
${items.map(item=>`<item><guid isPermaLink="false">football-squares-${esc(item.id)}</guid><title>${esc(item.title)}</title><link>${esc(page)}#${item.page}</link><description>${esc(item.body)}</description></item>`).join('\n')}
</channel></rss>`
}

// RFC 5545 text escaping and folding by UTF-8 octets. No invented event duration
// or postseason kickoff. Use stable fixture IDs when a calendar is reimported.
const utcStamp = value=>new Date(value).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
const calendarEscape = text=>String(text).replace(/[\\,;]/g,'\\$&').replace(/\r\n?|\n/g,'\\n')
function foldLine(line) {
  const encoder = new TextEncoder()
  let result = '',count = 0
  for (const ch of line) {
    const bytes = encoder.encode(ch).length
    if (count+bytes>75) {result+='\r\n ';count=1}
    count+=bytes
    result+=ch
  }
  return result
}
export function calendarFile(games,now=Date.now()) {
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Football Squares//Game Day//EN','CALSCALE:GREGORIAN']
  const seen = new Set()
  for (const f of games) {
    if(!/^f26-\d{1,2}-[A-Z]{2,3}-[A-Z]{2,3}$/.test(f.id) || seen.has(f.id) || !(Date.parse(f.kickoff)>=now)) continue
    seen.add(f.id)
    lines.push('BEGIN:VEVENT','UID:football-squares-'+f.id,'DTSTAMP:'+utcStamp(now),
      'DTSTART:'+utcStamp(f.kickoff),'SUMMARY:'+calendarEscape('Kickoff • '+titleFor(f)),
      'DESCRIPTION:'+calendarEscape('Week '+f.week+'. '+reminder),
      'TRANSP:TRANSPARENT','URL:'+leagueSchedule,'END:VEVENT')
  }
  if(!seen.size) return ''
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n')+'\r\n'
}

const drafts = [
  ['support','Gameplay support','Trainer Reviva','Choose one issue. Use a general screen name such as Board or Locker.',
    ['Screen','Step I tried','What I expected','What happened','Device type or browser']],
  ['credit','Credits & scoring','Vicky Cash','Include the quarter and score. Use practice amounts only.',
    ['Board type','Quarter and game score','Expected practice result','Displayed result','Question']],
  ['host','Community board leader','OC Phil','Describe the session without player names, invitation links or room codes.',
    ['Type of gathering','Approximate group size','Board settings','Where we need help']],
  ['conduct','Fair play concern','Coach Right','Skip names and personal details. Leave a group if you feel uncomfortable.',
    ['Screen and stage of play','What happened','Impact on play','Requested follow-up']],
  ['business','Business intake','Partnerships','Start a collaboration brief. Leave out company names, budgets and confidential details.',
    ['Project idea','Audience','Proposed game or event','Broad timeline','Desired outcome']],
  ['media','Media inquiry','Max Buzz','Prepare public-facing questions. Keep outreach details in your own email app.',
    ['Topic','Type of coverage','Questions','Approximate deadline']],
  ['feedback','Feedback drill','Playtesting','Try one round. Rate how easy it was to pick, lock and read the result.',
    ['Mode tried','Clarity from 1 to 5','First confusing step','Favorite moment','One improvement','Would I play again?']],
  ['submission','Text submission','Idea desk','Use text you have the right to share. Keep artwork, attachments and private material on your device.',
    ['Title','Category','Original idea','How players would use it','Rights or source notes']],
  ['newsletter','Player newsletter request','Coach B','Prepare a preference request. You can read the game-day edition here at any time.',
    ['Preference (start, change or stop)','Topics (fixtures, challenges, artwork)','Frequency preference']],
  ['leader','Host newsletter request','OC Phil','Prepare a host update request. No delivery settings change here.',
    ['Preference (start, change or stop)','Topics (hosting, community, rules)','Frequency preference']],
]
const getDraft = id=>drafts.find(d=>d[0]===id) || drafts[0]
const seedDraft = id=>getDraft(id)[4].map(field=>field+' — ').join('\n\n')
const draftLimit = 1800
export function draftIssue(value,type) {
  if(typeof value!=='string' || !value.trim() || value.trim()===seedDraft(type).trim()) return 'Add your own notes before copying or saving.'
  if(value.length>draftLimit) return 'Shorten the draft to 1,800 characters.'
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value)) return 'Remove hidden control characters before continuing.'
  if(/@|(?:https?|mailto|tel):|www\.|(?:\d[ .()-]?){9,}|[A-Za-z0-9_-]{30,}|\b(?:passcode|password|recovery words?|seed phrase|private key|wallet address|login code|api key)\b/i.test(value))
    return 'Remove contact details, links, long identifiers or private credentials before copying or saving.'
  return ''
}

const faq = [
  ['My first square','Tap an open square, check its number in your picks, then lock in to reveal the digits. Home runs across the top and away down the left. The final digit of each team’s total identifies the direct square for each period.','coach101','Try 17–13','rules','Read the rules'],
  ['A score or award looks off','Check the game log and the selected period. A direct hit can earn practice credits on a credit board. Other patterns earn Green. Read the wallet entry and compare it with the board result.','patch','Check my replay','verify','Verify draw'],
  ['I want to play with friends','Use Game night to take turns on one device. A shared challenge lets friends play a copy. If invite rooms are available, send invitations privately.','phil','Help me host','lounge','Visit the lounge'],
  ['I can’t find my marker or progress','Check the original browser profile first. Browser data may disappear if you clear storage or close a private session. Keep personal originals separately.','reviva','How is my data saved?','locker','Open locker'],
  ['I need to report a problem','Leave an uncomfortable group. Prepare a short, anonymous description below. This local tool cannot submit a report, moderate a room or contact another player.','right','Report bad behavior','terms','See terms'],
]
const helpSections = [['help','Get help'],['draft','Contact drafts'],['news','Game-day news']]
const fantasySections = [['learn','First season'],['score','Scoring lab'],['platforms','Platform guide']]
const tip = (title,body)=>`<div class="sp-tip"><strong>${esc(title)}</strong><p>${esc(body)}</p></div>`
const heading = (label,title,copy='')=>`<span class="sp-key">${esc(label)}</span><h2>${esc(title)}</h2>${copy?`<p class="sp-lead">${esc(copy)}</p>`:''}`
const draftLink = (id,title)=>action('draft',title,'',id)
const tabLink = (id,title)=>action('panel',title,'',id)

function helpPage() {
  return `<div class="sp-columns">
    <section class="sp-card">
      ${heading('Quick answers','What happened?','Open a topic or ask the crew to walk you through it.')}
      <div class="sp-faq">${faq.map(([title,answer,coach,question,page,label],i)=>`<details${i===0?' open':''}><summary>${esc(title)}</summary>
        <p>${esc(answer)}</p><div class="sp-actions">${action('faq',question,'sp-primary',i)}${goTo(page,label)}</div></details>`).join('')}</div>
    </section>
    <aside class="sp-stack">
      <section class="sp-card sp-ice">
        ${heading('On your device','Write a support draft','Prepare a note to copy or download. This desk has no inbox. Nothing is sent to a support team.')}
        <div class="sp-links">${draftLink('support','Gameplay or credits')+draftLink('feedback','Feedback drill')+draftLink('conduct','Fair play concern')+draftLink('business','Business intake')+draftLink('submission','Text submission')}</div>
      </section>
      <section class="sp-card">
        ${heading('Newsstand','Get the game-day edition','Read the schedule and a daily drill. Save the newsletter, calendar or RSS file without sharing your email.')}
        <div class="sp-actions">${tabLink('news','Read the edition')+goTo('privacy','Privacy notice')}</div>
      </section>
    </aside>
  </div>`
}

function draftPage(type) {
  const [,title,desk,copy] = getDraft(type)
  return `<div class="sp-columns">
    <section class="sp-card">
      ${heading(desk,title,'Editing a draft creates no ticket or subscription. Save a copy before leaving Support.')}
      <label class="sp-control">Choose a draft
        <select data-sp-type>${drafts.map(([id,label])=>option(id,label,type)).join('')}</select>
      </label>
      <p id="sp-guide">${esc(copy)}</p>
      <div class="sp-actions sp-quick">${type==='feedback' ? action('sample','Show a sample rating') : type==='conduct' ? goTo('terms','Rules of conduct') : ''}</div>
      <label class="sp-control">Edit your notes
        <textarea data-sp-text rows="10" maxlength="${draftLimit}" spellcheck="false" autocorrect="off" autocomplete="off" aria-describedby="sp-guide sp-reminder"></textarea>
      </label>
      <div class="sp-line"><span data-sp-count></span>${action('reset','Reset draft','sp-soft')}</div>
      <div class="sp-actions">${action('download','Save text file','sp-primary')+action('copy','Copy draft')}</div>
      <p data-sp-result class="sp-result" role="status"></p>
    </section>
    <aside class="sp-stack">
      <section class="sp-card sp-cream" id="sp-reminder">
        ${heading('Private by design','Keep it anonymous')}
        <ul class="sp-list"><li>Leave out names, contact details and invitations.</li><li>Never add passwords, recovery words, wallet addresses or private files.</li>
        <li>Your text stays in this page until you copy or download it. Review the copy before sharing it yourself.</li></ul>
        <div class="sp-actions">${goTo('privacy','Privacy notice')+tabLink('help','Quick answers')}</div>
      </section>
      <section class="sp-card">
        ${heading('Updates','Newsletter preferences','You can draft a preference request for a future email channel. The current edition is ready to read without joining a list.')}
        <div class="sp-actions">${tabLink('news','Open newsstand')+draftLink('newsletter','Player request')+draftLink('leader','Host request')}</div>
      </section>
    </aside>
  </div>`
}

function newsPage(report,team) {
  const teams = [...nflTeams].sort((a,b)=>a.name.localeCompare(b.name))
  const games = report.games.map((f,index)=>`<li>
    <div><span class="sp-key">Week ${f.week}</span><h3>${esc(titleFor(f))}</h3>
    <time datetime="${esc(f.kickoff)}">${esc(slot(f))}</time></div>
    ${action('one','Save event','sp-soft',index)}</li>`).join('')
  const waiting = report.unassigned
  return `<div class="sp-columns">
    <section class="sp-card">
      ${heading('Game-day edition · '+report.asOf+' UTC','Upcoming kickoffs','The next six assigned times from the built-in 2026 schedule, shown in your device’s time zone. This is a local edition. Refreshing checks the clock without fetching live news.')}
      <div class="sp-filter"><label class="sp-control">Follow a team
        <select data-sp-team>${option('','All teams',team)+teams.map(t=>option(t.abbr,t.city+' · '+t.abbr,team)).join('')}</select>
      </label>${action('refresh','Refresh edition','sp-soft')}</div>
      <div class="sp-tip"><span class="sp-key">Today’s drill</span><p>${esc(report.tip)}</p></div>
      ${games?`<ol class="sp-events">${games}</ol>`:'<p class="sp-lead">No upcoming kickoff has an assigned time in this selection. Check the schedule for other matchups.</p>'}
      ${waiting.length?`<details class="sp-pending"><summary>Time to be announced (${waiting.length})</summary><ul>
         ${waiting.map(f=>`<li>Week ${f.week} · ${esc(titleFor(f))} ${esc(f.window)}</li>`).join('')}</ul></details>`:''}
      <p class="sp-footnote">${esc(reminder)} Unassigned start times are omitted from calendar files.</p>
      <div class="sp-actions">${goTo('schedule','Open schedule')+goTo('arcade','Play a drill')}</div>
    </section>
    <aside class="sp-stack">
      <section class="sp-card sp-ice">
        ${heading('Take a copy',report.heading,'Downloads are snapshots. They won’t email you, subscribe a reader or update a calendar automatically.')}
        <div class="sp-links">
          ${action('bulletin','Save newsletter · TXT')+action('rss','Save RSS snapshot · XML')}
          ${games ? action('calendar','Save '+report.games.length+(report.games.length===1 ? ' event' : ' events')+' · ICS') : ''}
        </div>
        <p class="sp-footnote">Import an ICS file in your calendar or open the XML in a reader that accepts saved RSS files. Avoid importing duplicate events.</p>
        <p data-sp-result class="sp-result" role="status"></p>
      </section>
      <section class="sp-card">
        ${heading('Outside sources','Follow football')}
        <div class="sp-links">${external(leagueNews,'NFL news')+external(leagueSchedule,'Official schedule')}</div>
        <p class="sp-footnote">${esc(externalNotice)}</p>
        <div class="sp-actions">${goTo('fantasy','Fantasy guide')+draftLink('newsletter','Newsletter request')}</div>
      </section>
    </aside>
  </div>`
}

const checklist = [
  ['Check the league rules','Confirm roster size, scoring, waivers and lineup deadlines. The commissioner manages the league settings.'],
  ['Draft for every position','Pick players for each starter slot, then add a bench. Watch bye weeks so replacements are available.'],
  ['Set your lineup','Check player availability before each lock time. Move an eligible backup into any open spot.'],
  ['Review the week','Compare the result and consider a waiver claim or a trade. Confirm the rules before proposing a move.'],
]
const glossary = [
  ['Flex','A starter spot open to more than one eligible position. Your league decides which positions qualify.'],
  ['PPR','Points per reception. A league can add zero, half a point or a full point for each catch.'],
  ['ADP','Average draft position. It describes past draft choices and cannot promise a future result.'],
  ['Waiver priority','The order the league uses to settle competing claims for an available player.'],
  ['FAB / FAAB','A free-agent budget. Managers spend a limited pool of league units to bid for players.'],
  ['Dynasty','A format in which managers keep most or all of their roster across seasons.'],
]

function learnPage(checked) {
  return `<div class="sp-columns">
    <section class="sp-card">
      ${heading('Your first week','Build a lineup','Fantasy managers choose players and earn points from their statistics. Football Squares uses team score digits. Here you can practice fantasy decisions with fictional examples.')}
      <div class="sp-line"><strong>Game-week checklist</strong><span data-sp-progress>${checked.size} of 4</span></div>
      <progress aria-label="Game-week checklist" value="${checked.size}" max="4"></progress>
      <div class="sp-checks">${checklist.map(([step,body],i)=>`<label>
        <input type="checkbox" data-sp-check="${i}"${checked.has(String(i))?' checked':''}><span><strong>${esc(step)}</strong>${esc(body)}</span></label>`).join('')}</div>
      <p class="sp-footnote">Check off steps as you go. The list clears when you leave the guide.</p>
      <div class="sp-actions">${action('panel','Try the scoring lab','sp-primary','score')+tabLink('platforms','Compare platforms')}</div>
    </section>
    <aside class="sp-stack">
      <section class="sp-card sp-cream">
        ${heading('Strategy','Try a mock draft','Pick an early running back in one practice draft, then start with receivers in the next. Compare the options left at each position. A deeper bench can matter when several players have the same bye week.')}
      </section>
      <section class="sp-card">
        ${heading('Glossary','Draft desk')}
        <div class="sp-faq">${glossary.map(([term,body])=>`<details><summary>${esc(term)}</summary><p>${esc(body)}</p></details>`).join('')}</div>
      </section>
    </aside>
  </div>`
}

const scoring = [[0,'Standard'],[0.5,'Half PPR'],[1,'PPR']]
const stats = [['catches','Catches',30],['yards','Yards',500],['td','TDs',10]]
const sample = ()=>[{catches:2,yards:105,td:1},{catches:8,yards:62,td:1}]
export function fantasyPoints(player,perCatch) {
  if(!scoring.some(([rate])=>rate===perCatch) ||
    stats.some(([name,,limit])=>!Number.isInteger(player?.[name]) || player[name]<0 || player[name]>limit)) return null
  return (player.yards+player.td*60+player.catches*10*perCatch)/10
}
function labPage(players,rate) {
  return `<div class="sp-columns">
    <section class="sp-card">
      ${heading('Two fictional players','Who leads?','Try the same stat lines with three scoring formats. Adjust the numbers and compare the totals.')}
      <fieldset class="sp-settings"><legend>Points for each catch</legend>
        <div>${scoring.map(([points,label])=>`<label><input type="radio" name="sp-rate" value="${points}"${rate===points?' checked':''}><span>${label} · ${points}</span></label>`).join('')}</div>
      </fieldset>
      <div class="sp-players">${players.map((player,i)=>`<fieldset class="sp-player"><legend>Player ${i?'B':'A'}</legend>
        <div>${stats.map(([name,label,max])=>`<label>${label}<input type="number" inputmode="numeric" min="0" step="1" max="${max}" required aria-label="Player ${i?'B':'A'} ${label}" data-sp-player="${i}" data-stat="${name}" value="${esc(player[name])}"></label>`).join('')}</div>
        <output data-sp-points="${i}" aria-label="Player ${i?'B':'A'} score"></output>
      </fieldset>`).join('')}</div>
      <div class="sp-tip" role="status" data-sp-leader></div>
      <div class="sp-actions">${action('examples','Reset examples')+tabLink('learn','View checklist')}</div>
    </section>
    <aside class="sp-stack">
      <section class="sp-card sp-ice">
        ${heading('Read the math','The practice formula')}
        <ul class="sp-list"><li>0.1 point per rushing or receiving yard</li><li>6 points per rushing or receiving touchdown</li><li>0, 0.5 or 1 point per catch</li></ul>
        <p>These are sample settings. Your league can use different values and additional categories.</p>
      </section>
      <section class="sp-card">${heading('Try it together','Call the winner','One player sets two stat lines. A friend predicts which format changes the leader. Compare both scores after the switch.')}
        <div class="sp-actions">${tabLink('platforms','Find a guide')}</div>
      </section>
    </aside>
  </div>`
}

function platformPage() {
  return `<section class="sp-card">
    ${heading('Reference shelf','Fantasy platforms','These six resources return from the original guide. Links point directly to provider pages, including the NFL’s current migration instructions.')}
    ${tip('Before you visit',externalNotice)}
    <div class="sp-shelf">${official.map(([name,tag,copy,url])=>`<article>
      <span class="sp-key">${esc(tag)}</span><h3>${esc(name)}</h3><p>${esc(copy)}</p>${external(url,'Visit '+name)}</article>`).join('')}</div>
    <div class="sp-actions">${tabLink('score','Scoring lab')+goTo('support','News & support')}</div>
  </section>`
}

export function mountSupport(root,{view,go,toast,ask}) {
  const fantasy = view==='fantasy'
  const sections = fantasy ? fantasySections : helpSections
  const session = new AbortController()
  const {signal} = session
  const bind = (event,fn)=>root.addEventListener(event,fn,{signal})
  const local = selector=>root.querySelector(selector)
  const notes = new Map(), backup = new Map(), checked = new Set()
  let selected = sections[0][0],type = 'support', team = '',report,players = sample(),rate = 0
  const nav = new Set(['rules','privacy','terms','support','fantasy','arcade','lounge','schedule','locker','verify'])
  root.innerHTML = `<div class="sp-shell">
    <div class="sp-head">
      <div><span class="sp-key">${fantasy?'Field guide':'Player services'}</span>
      <h1>${fantasy?'Fantasy football':'Support & updates'}</h1></div>
      <button type="button" class="sp-buddy" data-sp="coach">
        <img alt="" src="media/${fantasy?'b-varsity':'reviva'}.webp" width="46" height="46">${fantasy?'Ask Coach B':'Ask Reviva'}
      </button>
    </div>
    <div class="sp-tabs" role="group" aria-label="${fantasy?'Fantasy guide':'Support'} sections">
      ${sections.map(([key,title])=>action('panel',title,'sp-tab',key)).join('')}
    </div>
    <div class="sp-panel" tabindex="-1"></div>
  </div>`
  const panel = local('.sp-panel')
  function status(text) {
    if(signal.aborted) return
    const live = local('[data-sp-result]')
    if(live) live.textContent=text
    else toast?.(text)
  }
  function drawSection(focus=false) {
    for (const btn of root.querySelectorAll('.sp-tabs button')) {
      btn.setAttribute('aria-pressed',String(btn.dataset.val===selected))
    }
    if(selected==='learn') panel.innerHTML=learnPage(checked)
    if(selected==='score') {panel.innerHTML=labPage(players,rate); updateLab()}
    if(selected==='platforms') panel.innerHTML=platformPage()
    if(selected==='help') panel.innerHTML=helpPage()
    if(selected==='news') {report=gameDay(Date.now(),team);panel.innerHTML=newsPage(report,team)}
    if(selected==='draft'){
      panel.innerHTML=draftPage(type)
      const input = local('[data-sp-text]')
      input.value=notes.get(type)??seedDraft(type)
      local('[data-sp="reset"]').textContent=backup.has(type)?'Undo reset':'Reset draft'
      countText(input)
    }
    if(focus){
      const title = panel.querySelector('h2')
      title.tabIndex=-1
      title.focus({preventScroll:true})
      const tabs = local('.sp-tabs')
      if (tabs.getBoundingClientRect().top<64) tabs.scrollIntoView({block:'start',behavior:'instant'})
    }
  }
  function switchTo(id) {
    if(!sections.some(([key])=>id===key)) return
    selected=id
    drawSection(true)
  }
  function countText(field) {
    local('[data-sp-count]').textContent=`${field.value.length.toLocaleString('en-US')} / 1,800 characters`
  }
  function updateLab() {
    const scores = players.map((player,i)=>{
      const n = fantasyPoints(player,rate)
      local(`[data-sp-points="${i}"]`).textContent=n===null ? 'Check numbers' :
        `${n.toFixed(1)} total • Yards ${player.yards/10} + TDs ${player.td*6} + catches ${player.catches*rate}`
      return n
    })
    const [a,b]=scores
    const result = local('[data-sp-leader]')
    result.textContent = scores.includes(null)
      ? 'Use whole numbers. Catches range from 0 to 30, yards from 0 to 500 and touchdowns from 0 to 10.'
      : a===b ? `A tie at ${a.toFixed(1)} points each.`
      : `Player ${a>b?'A':'B'} leads by ${Math.abs(a-b).toFixed(1)} points. ${rate===0?'Standard scoring gives no extra points for catches.':'Each catch adds '+rate+(rate===1?' point.':' points.')}`
  }

  function save(text,mime,filename) {
    if(!text) {status('No upcoming assigned times. Refresh the edition to check the list.');return}
    let url
    try {
      url = URL.createObjectURL(new Blob([text],{type:mime+';charset=utf-8'}))
      const anchor = document.createElement('a')
      anchor.download = filename
      anchor.href = url
      document.body.append(anchor)
      try {anchor.click()} finally {anchor.remove()}
      status('Download requested. Check your browser for '+filename+'.')
    } catch {
      status('This browser could not start the download. Try copying the text instead.')
    } finally {
      if(url) setTimeout(()=>URL.revokeObjectURL(url),2000)
    }
  }

  async function exportDraft(kind) {
    const field = local('[data-sp-text]')
    if(!field) return
    const text = field.value.trim()
    const issue = draftIssue(text,type)
    if(issue){status(issue);field.focus();return}
    if(kind==='download') {
      save(text+'\n','text/plain',`football-squares-${type}-draft.txt`)
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      if(field.isConnected) status('Draft copied. Nothing was sent.')
    } catch {
      if(!field.isConnected) return
      field.focus()
      field.select()
      status('Text selected. Use your device’s Copy command.')
    }
  }

  function resetDraft() {
    const input = local('[data-sp-text]')
    if(!input) return
    const restoring=backup.has(type)
    if(restoring){
      input.value=backup.get(type)
      backup.delete(type)
    }else{
      backup.set(type,input.value)
      input.value=seedDraft(type)
    }
    notes.set(type,input.value)
    local('[data-sp="reset"]').textContent=restoring?'Reset draft':'Undo reset'
    status(restoring?'Draft restored.':'Draft reset. Undo is available until you start editing.')
    countText(input)
  }

  bind('input',event=>{
    const target=event.target
    if(target.matches('[data-sp-text]')){
      notes.set(type,target.value)
      backup.delete(type)
      local('[data-sp="reset"]').textContent='Reset draft'
      countText(target)
      status('')
    }
    if(target.matches('[data-sp-player]')){
      const player=players[Number(target.dataset.spPlayer)]
      const name=target.dataset.stat
      if(!player || !stats.some(([key])=>name===key)) return
      player[name]=target.value==='' ? '' : target.valueAsNumber
      target.setAttribute('aria-invalid',String(!target.validity.valid))
      updateLab()
    }
  })
  bind('change',event=>{
    const el=event.target
    if(el.matches('[data-sp-type]')){
      type=getDraft(el.value)[0]
      drawSection()
      local('[data-sp-type]').focus({preventScroll:true})
    } else if(el.matches('[data-sp-team]')){
      team=teamFor(el.value)?.abbr || ''
      drawSection()
      local('[data-sp-team]').focus({preventScroll:true})
    } else if(el.matches('[data-sp-check]')){
      if(el.checked) checked.add(el.dataset.spCheck)
      else checked.delete(el.dataset.spCheck)
      local('[data-sp-progress]').textContent=checked.size+' of 4'
      local('progress').value=checked.size
    } else if(el.matches('[name="sp-rate"]')){
      rate=Number(el.value)
      updateLab()
    }
  })
  bind('click',event=>{
    const btn=event.target.closest('button[data-sp]')
    if(!btn) return
    const {sp:key,val}=btn.dataset
    if(key==='go' && nav.has(val)) go(val)
    if(key==='coach') fantasy?ask('b','Explain fantasy football'):ask('reviva')
    if(key==='panel') switchTo(val)
    if(key==='draft') {type=getDraft(val)[0];switchTo('draft')}
    if(key==='faq' && faq[val]?.length===6) ask(faq[val][2],faq[val][3])
    if(key==='reset') resetDraft()
    if(key==='sample') status('Example • Clarity 4/5. Picking was easy. I needed a reminder to read Home first.')
    if(key==='copy' || key==='download') exportDraft(key)
    if(key==='examples'){
      players=sample();rate=0;drawSection()
      local('[name="sp-rate"]').focus()
    }
    if(key==='refresh' && selected==='news'){
      drawSection()
      local('[data-sp="refresh"]').focus({preventScroll:true})
      status('Snapshot refreshed from the built-in schedule.')
      toast?.('Edition refreshed from the local schedule')
    }
    if(!report || selected!=='news') return
    const prefix=`football-squares-${team || 'all'}-${report.asOf}`
    if(key==='bulletin') save(bulletin(report),'text/plain',prefix+'.txt')
    if(key==='rss') save(rssSnapshot(report,location.href),'application/rss+xml',prefix+'.xml')
    if(key==='calendar') save(calendarFile(report.games),'text/calendar',prefix+'.ics')
    if(key==='one' && Number.isInteger(Number(val)) && report.games[val]){
      const game=report.games[val]
      save(calendarFile([game]),'text/calendar',game.id+'.ics')
    }
  })
  drawSection()
  return ()=>{
    session.abort()
    notes.clear()
    backup.clear()
    checked.clear()
    panel.replaceChildren()
  }
}
