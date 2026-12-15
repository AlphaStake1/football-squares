// Only these six stores have a read path. Room credentials, invite links,
// prompts, profile text and uploaded art have no output path from this model.
export const keys = Object.freeze({
  boards: 'football-squares.board.v1',
  journal: 'football-squares.bank.v2',
  club: 'football-squares.club.v1',
  studio: 'football-squares.studio.v1',
  season: 'football-squares.season.2026.v1',
  host: 'football-squares.community.v1.totals'
})
export const eventTypes = ['Starter pack', 'Entry', 'Prize', 'Huddle bonus', 'Arcade bonus', 'Practice refill', 'Weekly set']
const unit = n => Number.isSafeInteger(n) && n >= 0 && n < 1e13 ? n : null
const amount = n => Number.isSafeInteger(n) && Math.abs(n) < 1e13
const array = v => Array.isArray(v) ? v : []
const record = v => !!v && typeof v === 'object' && !Array.isArray(v)
const pickCounts = (s, names) => Object.fromEntries(names.map(key => [key, unit(s?.[key])]))

export function counters(data, now) {
  const values = pickCounts(data, ['rooms', 'requests', 'failed', 'upSince'])
  if (Object.values(values).includes(null) || values.upSince > now || values.failed > values.requests) return null
  return values
}

function inspectStore(read, name, issues) {
  let input
  try { input = read(keys[name]) }
  catch {
    issues.push([name, 'Storage unavailable. Check this browser’s site storage settings.'])
    return { status: 'Unavailable', size: null }
  }
  if (input == null) return { status: 'No save', size: 0 }
  const size = input.length
  if (size <= 3_000_000) {
    try {
      const raw = JSON.parse(input)
      if (record(raw)) return { status: 'Read', size, raw }
    } catch { /* Preserve the stored value for the user to review. */ }
  }
  issues.push([name, 'Record cannot be read or exceeds the diagnostic size limit.'])
  return { status: 'Check', size }
}

function inspectJournal(bank, issues) {
  if (!bank) return null
  const entries = [], totals = {}
  let incoming = 0, outgoing = 0, balance = unit(bank.cents)
  let expected = balance
  const raw = array(bank.entries)
  const tickets = record(bank.tickets) ? Object.keys(bank.tickets) : []
  const seen = array(bank.seen)
  if (balance == null || !Array.isArray(bank.entries) || !Array.isArray(bank.seen) || !record(bank.tickets))
    issues.push(['journal', 'Practice account fields are missing or out of range.'])
  if (raw.length > 120) issues.push(['journal', 'History exceeds the 120-entry limit. Showing the most recent 120.'])
  if (new Set(seen).size !== seen.length) issues.push(['journal', 'Duplicate practice event identifiers. Review repeat awards.'])
  let malformed = 0, broken = 0
  for (const entry of raw.slice(0, 120)) {
    if (!eventTypes.includes(entry?.kind) || !amount(entry.cents) || unit(entry.balance) == null ||
        (entry.kind === 'Entry' ? entry.cents > 0 : entry.cents < 0)) {
      malformed++
      expected = null
      continue
    }
    if (expected != null && expected !== entry.balance) broken++
    expected = entry.balance - entry.cents
    if (expected < 0 || (entry.kind === 'Starter pack' && expected !== 0)) broken++
    if (entry.cents >= 0) incoming += entry.cents
    else outgoing -= entry.cents
    entries.push({ kind: entry.kind, cents: entry.cents, balance: entry.balance })
    const row = totals[entry.kind] ??= { count: 0, cents: 0 }
    row.count++
    row.cents += entry.cents
  }
  if (malformed) issues.push(['journal', `${malformed} invalid practice entries were excluded.`])
  if (broken) issues.push(['journal', `${broken} running balance discrepancies in retained history.`])
  return { balance, tickets: tickets.length, entries, incoming, outgoing, totals, retained: raw.length, broken, malformed }
}

// Keep ticket values private to this pass. A lost board can be recovered
// from an open weekly ticket, so an absent board is not itself an error.
async function inspectTickets(bank, api, issues) {
  if (!bank) return null
  const seen = new Set(array(bank.seen)), open = new Map()
  const tickets = record(bank.tickets) ? bank.tickets : {}
  let conflict = false, invalid = false
  for (const key of seen) {
    if (typeof key !== 'string') continue
    const fields = /^(entry|prize):(\d{1,10}):([0-3])$/.exec(key)
    if (!fields) continue
    const [, kind, seed, match] = fields
    const [id, other] = api.boardAliases({ seed:Number(seed), match:Number(match) })
    if (!other) continue
    if (seen.has('entry:' + other) || seen.has('prize:' + other)) conflict = true
    if (kind === 'prize' && !seen.has('entry:' + id)) invalid = true
    if (kind === 'entry' && !seen.has('prize:' + id) && !Object.hasOwn(tickets, key)) invalid = true
  }
  for (const [key, mark] of Object.entries(tickets)) {
    const fields = /^entry:(\d{1,10}):([0-3])$/.exec(key)
    if (!fields || !seen.has(key) || seen.has('prize:' + key.slice(6))) { invalid = true; continue }
    const ticket = api.decodeTicket(key, mark)
    if (!ticket) {
      // Older non-scheduled practice entries have no fixture to compare.
      const aliases = api.boardAliases({ seed:Number(fields[1]), match:Number(fields[2]) })
      if (aliases.length > 1 || typeof mark !== 'string' || !/^\d+:\d+:[01]:\d{1,2}(,\d{1,2}){0,9}$/.test(mark)) invalid = true
      continue
    }
    if (ticket.version === 3) {
      const { version, seed, match, limit, opening, salt, digest } = ticket
      try {
        if (await api.drawCommitment({ version, seed, match, limit, draw:[opening] }, salt) !== digest) {
          invalid = true
          continue
        }
      } catch { invalid = true; continue }
    }
    open.set(key, ticket)
  }
  if (conflict) issues.push(['journal', 'A weekly matchup has entries under both the legacy and V3 identifiers.'])
  if (invalid) issues.push(['journal', 'A practice ticket, opening fingerprint or award does not match its entry.'])
  return { seen, open }
}

function matchesEntry(game, config, ledger) {
  if (!ledger || !config.tier || game.phase === 'picking') return true
  const id = game.seed + ':' + game.match
  const key = 'entry:' + id
  if (!ledger.seen.has(key)) return false
  if (ledger.seen.has('prize:' + id)) return game.phase === 'final'
  const entry = ledger.open.get(key)
  return !!entry && entry.fixture === config.fixture && entry.tier === config.tier &&
    entry.fill === config.fill && entry.vip === config.vip && String(entry.picks) === String(game.picks) &&
    (game.version !== 3 || (entry.version === 3 && entry.limit === game.limit &&
      entry.opening === game.draw[0] && entry.salt === config.salt && entry.digest === config.digest))
}

async function receiptState(game, config, api) {
  const { salt, digest, receipt } = config
  const fresh = game.version === 3
  if (fresh && game.phase === 'picking') return 'Before lock'
  if (!fresh && !digest) return 'No receipt'
  try {
    if (game.phase === 'final') {
      const proof = { ...game, salt, digest, ...(fresh ? { receipt } : {}) }
      return await api.verifyDraw(proof) ? 'Verified' : 'Check'
    }
    if (!fresh) return 'In progress'
    if (!digest) return 'Pending opening'
    return await api.drawCommitment(game, salt) === digest ? 'Opening matched' : 'Check'
  } catch { return 'Check' }
}

async function inspectBoards(book, api, issues, ledger) {
  if (!book) return null
  const list = [book, ...array(book.other).slice(0, 350)]
  if (array(book.other).length > 350) issues.push(['boards', 'Only the first 350 additional board slots were checked.'])
  const seen = new Set()
  const rows = await Promise.all(list.map(async (session, index) => {
    let game
    try { game = api.restoreGame(session?.game) } catch { /* Count invalid slots below. */ }
    if (!game) return { index, phase: 'Invalid', issue: 'Replay mismatch' }
    const config = session.config || {}
    const fixture = typeof config.fixture === 'string' && config.fixture && api.getFixture(config.fixture)
    const tier = config.tier ?? 0
    const replay = config.replay === true && !tier && !session.party
    const state = game.phase === 'final' ? 'Final' : game.phase === 'playing' ? 'Playing' : 'Picking'
    const row = {
      index, phase: state, engine: game.version === 3 ? 'V3' : 'Legacy',
      picks: game.picks.length, tier: [0, ...api.tiers].includes(tier) ? tier : null,
      mode: replay ? 'Replay' : session.party ? 'Pass & play' : session.rival ? 'Challenge' : session.duel ? 'Crew duel' : fixture ? 'Scheduled' : game.quickFive ? 'Quick Five' : 'Quick',
      periods: game.quarters.length, sealed: 'No receipt', issue: ''
    }
    if (row.tier == null || (tier && (!fixture || session.party || session.rival))) row.issue = 'Tier mismatch'
    else if (tier && game.phase !== 'picking' && api.terms(tier).vipOnly && config.vip !== true) row.issue = 'VIP tier mismatch'
    const scheduled = !game.quickFive && (game.limit === 5 || game.limit === 10)
    if (!!fixture !== scheduled || (config.fixture && !fixture) ||
        (fixture && !api.matchesFixture(game, fixture))) row.issue = 'Fixture mismatch'
    if (!row.issue && game.version === 3) {
      // The same recovery code as the game checks draw lengths, receipt
      // timing, canonical weekly fill, free rematches and friendly slots.
      try {
        if (!api.recover(session)) row.issue = 'Invalid V3 save'
      } catch { row.issue = 'Invalid V3 save' }
    } else if (!row.issue && (config.receipt || config.replayDraw)) row.issue = 'Mixed draw versions'
    if (!row.issue) {
      // Never coerce a damaged fixture field into a key or let its slot
      // shadow another valid save.
      const unique = api.keyOf({
        game, rival:!!session.rival, config:{ fixture:fixture?.id || '', replay, friendly:config.friendly === true },
      })
      if (seen.has(unique)) row.issue = 'Repeated board'
      seen.add(unique)
    }
    if (!row.issue && !matchesEntry(game, config, ledger)) row.issue = 'Practice entry mismatch'
    if (game.phase === 'final') {
      const periods = api.periodResults(game)
      row.periods = periods.length
      row.direct = periods.filter(q => game.picks.includes(q.hits[0].index)).length
    }
    row.sealed = row.issue ? 'Check' : await receiptState(game, config, api)
    if (row.sealed === 'Check' && !row.issue) row.issue = 'Receipt not verified'
    return row
  }))
  const broken = rows.filter(r => r.issue).length
  if (broken) issues.push(['boards', `${broken} board slots need a replay or configuration check.`])
  const valid = rows.filter(r => r.phase !== 'Invalid')
  return {
    rows, broken, active: valid.filter(r => r.phase === 'Playing' || (r.phase === 'Picking' && r.picks)).length,
    finals: valid.filter(r => r.phase === 'Final').length,
    verified: valid.filter(r => r.sealed === 'Verified').length,
    picking: valid.filter(r => r.phase === 'Picking').length,
    playing: valid.filter(r => r.phase === 'Playing').length
  }
}

export async function snapshot({ read, health, api, now = Date.now() }) {
  const issues = []
  const stores = {}, input = {}
  for (const name of Object.keys(keys)) {
    const { status, size, raw } = inspectStore(read, name, issues)
    stores[name] = { status, size }
    input[name] = raw
  }
  const server = counters(health, now)
  const journal = inspectJournal(input.journal, issues)
  const ledger = await inspectTickets(input.journal, api, issues)
  const boards = await inspectBoards(input.boards, api, issues, ledger)
  const club = pickCounts(input.club, ['boards', 'hits', 'xp', 'kick', 'rush', 'longest', 'level'])
  const host = pickCounts(input.host, ['finished', 'players', 'squares', 'crowd', 'host', 'group'])
  if (input.club && [club.boards, club.hits, club.xp].includes(null)) issues.push(['club', 'A profile counter is missing or outside its expected range.'])
  if (input.host && Object.values(host).includes(null)) issues.push(['host', 'A hosting total is missing or outside its expected range.'])
  const markers = input.studio && {
    personal: array(input.studio.custom).length, collected: array(input.studio.collected).length,
    featured: array(input.studio.featured).length
  }
  if (markers && (markers.featured > 3 || markers.personal > 48)) issues.push(['studio', 'The marker count exceeds the collection limit.'])
  const season = input.season && {
    games: array(input.season.games).length,
    groups: array(input.season.games).filter(g => g?.group === true).length,
    activities: array(input.season.activities).length
  }
  const checkedAt = new Date(now).toISOString()
  return { checkedAt, server, stores, boards, journal, club, host, markers, season, issues }
}

export function aggregate(data) {
  // This intentionally has no board rows, journal lines, issue text or IDs.
  return {
    version: 1, checkedAt: data.checkedAt, scope: 'Local game diagnostics',
    server: data.server && pickCounts(data.server, ['rooms', 'requests', 'failed', 'upSince']),
    reviewItems: data.issues.length,
    boards: data.boards && pickCounts(data.boards, ['active', 'finals', 'verified', 'broken']),
    club: pickCounts(data.club, ['boards', 'hits', 'xp', 'kick', 'rush', 'longest', 'level']),
    host: pickCounts(data.host, ['finished', 'players', 'squares', 'crowd', 'host', 'group']),
    studio: data.markers && pickCounts(data.markers, ['personal', 'collected', 'featured']),
    season: data.season && pickCounts(data.season, ['games', 'groups', 'activities']),
    practice: data.journal && pickCounts(data.journal, ['balance', 'tickets', 'retained', 'incoming', 'outgoing', 'broken', 'malformed'])
  }
}

export const stages = ['morgan', 'count', 'jerry']
export function moveCase(drill, action, held) {
  if (!drill || drill.status !== 'Open' || !stages.includes(drill.owner) || held.has(drill.owner)) return false
  const target = {
    morgan: { review: 'count', reject: 'Declined' },
    count: { approve: 'Accepted', reject: 'Declined', refer: 'jerry' },
    jerry: { approve: 'Accepted', reject: 'Declined' }
  }[drill.owner][action]
  if (typeof target !== 'string') return false
  if (stages.includes(target)) drill.owner = target
  else drill.status = target
  return true
}
