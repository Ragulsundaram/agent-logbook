const { test } = require('node:test')
const assert = require('node:assert/strict')
const rw = require('../rewind.js')

// A made-up chat summary in the scanner's shape: one day bucket per entry.
const chat = (id, days, extra = {}) => ({
  id, title: 'Sample ' + id, cwd: '/home/me/demo', provider: 'claude', messages: 0,
  firstTs: Date.parse(Object.keys(days)[0] + 'T09:00:00Z'),
  days: Object.fromEntries(Object.entries(days).map(([d, v]) => [d, {
    messages: 0, tokens: 0, cost: 0, activeMs: 0, edits: 0, hours: {}, models: {}, ...v,
  }])),
  ...extra,
})
const stats = (sessions, year = 2026) => rw.rewindStats({ sessions, days: rw.dayTotals(sessions), year })

test('the card is offered from 1 December to 15 January, for the year that is ending', () => {
  assert.equal(rw.rewindSeason(new Date(2026, 10, 30, 23, 59)), 0)
  assert.equal(rw.rewindSeason(new Date(2026, 11, 1, 0, 0)), 2026)
  assert.equal(rw.rewindSeason(new Date(2026, 11, 31, 23, 59)), 2026)
  assert.equal(rw.rewindSeason(new Date(2027, 0, 1)), 2026)
  assert.equal(rw.rewindSeason(new Date(2027, 0, 15, 23, 59)), 2026)
  assert.equal(rw.rewindSeason(new Date(2027, 0, 16)), 0)
  assert.equal(rw.rewindSeason(new Date(2026, 6, 4)), 0)
})

test('asked for outside the season, Rewind plays this year so far', () => {
  assert.equal(rw.rewindYear(new Date(2026, 6, 4)), 2026)
  assert.equal(rw.rewindYear(new Date(2027, 0, 10)), 2026)
  assert.equal(rw.rewindYear(new Date(2027, 1, 1)), 2027)
})

test('a button plays the year it names, once the season has turned too, and nothing else', () => {
  const after = new Date(2027, 0, 16)
  assert.equal(rw.playYear(2026, after), 2026)           // named before the season ended
  assert.equal(rw.playYear('2026', after), 2026)
  assert.equal(rw.playYear(2028, after), 2027)           // a year still to come
  for (const bad of [undefined, null, 0, 1999, 2026.5, 'x', '__proto__', {}]) assert.equal(rw.playYear(bad, after), 2027, String(bad))
})

test('the longest streak is the longest run of days in a row, wherever it sits', () => {
  assert.deepEqual(rw.longestStreak([]), { days: 0, from: '', to: '' })
  assert.deepEqual(rw.longestStreak(['2026-03-01']), { days: 1, from: '2026-03-01', to: '2026-03-01' })
  const days = ['2026-03-05', '2026-03-01', '2026-03-02', '2026-03-03', '2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09']
  assert.deepEqual(rw.longestStreak(days), { days: 5, from: '2026-03-05', to: '2026-03-09' })
  // across a month end and a leap day
  assert.equal(rw.longestStreak(['2028-02-28', '2028-02-29', '2028-03-01']).days, 3)
  assert.equal(rw.longestStreak(['2026-02-28', '2026-03-01']).days, 2)
})

test('the busiest hour is the one with most messages, the earlier on a tie, none without messages', () => {
  const h = Array(24).fill(0)
  assert.equal(rw.peakHour(h), -1)
  h[9] = 5; h[13] = 8; h[22] = 8
  assert.equal(rw.peakHour(h), 13)
})

test('hours and the busiest weekday add up across chats and days', () => {
  const st = stats([
    chat('a', { '2026-05-05': { messages: 10, hours: { 13: 6, 9: 4 } } }),        // a Tuesday
    chat('b', { '2026-05-06': { messages: 3, hours: { 13: 1, 22: 2 } } }),
  ])
  assert.equal(st.peakHour, 13)
  assert.equal(st.hours24[13], 7)
  assert.equal(st.peakWeekday, 2)
})

test('the biggest day is the day with most messages across every chat, in the year asked for', () => {
  const st = stats([
    chat('a', { '2026-04-01': { messages: 50 }, '2026-04-02': { messages: 40 } }),
    chat('b', { '2026-04-02': { messages: 30 } }),
    chat('c', { '2025-12-31': { messages: 500 } }),
  ])
  assert.deepEqual(st.biggest, { day: '2026-04-02', messages: 70 })
  assert.equal(st.since, '2026-04-01')
  assert.equal(st.activeDays, 2)
  assert.equal(st.chats, 2)
})

test('Claude and Codex get a slide of their own only when each has more than a tenth of the chats', () => {
  assert.equal(rw.bothTools(90, 10), false)            // exactly 10% is not over it
  assert.equal(rw.bothTools(89, 11), true)
  assert.equal(rw.bothTools(352, 2), false)
  assert.equal(rw.bothTools(0, 5), false)
  assert.equal(rw.bothTools(0, 0), false)
  const sessions = []
  for (let i = 0; i < 8; i++) sessions.push(chat('c' + i, { '2026-06-01': { messages: 1 } }))
  for (let i = 0; i < 2; i++) sessions.push(chat('x' + i, { '2026-06-01': { messages: 1 } }, { provider: 'codex' }))
  const st = stats(sessions)
  assert.equal(st.claudeChats, 8)
  assert.equal(st.codexChats, 2)
  assert.equal(st.bothTools, true)
})

test('agents are counted on the day each started, and a chat on the day it started', () => {
  const st = stats([
    chat('a', { '2026-07-01': { messages: 4 } }, { agentDays: { '2026-07-01': 3, '2025-12-30': 9 } }),
    chat('b', { '2026-07-02': { messages: 2 } }, { agentDays: { '2026-07-02': 1 } }),
  ])
  assert.equal(st.agents, 4)
  assert.equal(st.type, 'conductor')                   // two agents a chat
})

test('models are shared out by tokens, with the Claude ones marked', () => {
  const st = stats([chat('a', { '2026-01-10': { messages: 1, tokens: 400,
    models: { 'claude-opus-5-5': { tokens: 300, cost: 3 }, 'gpt-5.1-codex': { tokens: 100, cost: 0 } } } })])
  assert.deepEqual(st.models.map(m => [m.name, m.share, m.claude]), [['Opus 5.5', 0.75, true], ['Gpt-5.1-codex', 0.25, false]])
  assert.equal(st.cost, 0)                             // cost comes from the day totals, which this sample leaves at 0
})

test('the first and longest chats come from the year asked for', () => {
  const st = stats([
    chat('old', { '2025-11-01': { messages: 9 } }, { messages: 900 }),
    chat('first', { '2026-02-01': { messages: 5 } }, { messages: 5 }),
    chat('long', { '2026-03-01': { messages: 80 } }, { messages: 80 }),
  ])
  assert.equal(st.first.id, 'first')
  assert.equal(st.longest.id, 'long')
})

test('a chat from last year that ran on can be the longest on its messages alone', () => {
  // a Codex chat can report messages on a day without any tokens
  const st = stats([
    chat('ranon', { '2025-12-30': { messages: 3 }, '2026-01-04': { messages: 50 } }, { provider: 'codex' }),
    chat('new', { '2026-02-01': { messages: 2, tokens: 10 } }),
  ])
  assert.equal(st.longest.id, 'ranon')
  assert.equal(st.longest.messages, 50)
  assert.equal(st.first.id, 'new')                      // it did not start this year
})

test('a year without chats has nothing to show, not zeros dressed as findings', () => {
  const st = stats([chat('a', { '2025-05-01': { messages: 4 } })])
  assert.equal(st.chats, 0)
  assert.equal(st.messages, 0)
  assert.equal(st.peakHour, -1)
  assert.equal(st.peakWeekday, -1)
  assert.equal(st.first, null)
  assert.equal(st.since, '')
})

// the key a chat's days are kept under: never the id itself
const keyOf = (id, provider = 'claude') => Object.keys(rw.chatDays([chat(id, { '2026-01-01': { messages: 1 } }, { provider })])['2026-01-01'])[0]

test('kept totals fill in a chat\'s day only when they saw more of it than its transcript still does', () => {
  const byChat = rw.chatDays([chat('a', { '2026-08-01': { messages: 5, tokens: 50 } })])
  const ledger = {
    '2026-08-01': { [keyOf('a')]: { messages: 3, tokens: 30 } },    // the transcript now sees more: it wins
    '2026-07-01': { [keyOf('z')]: { messages: 7, tokens: 70, chats: 1 } }, // a chat that was cleared
  }
  const merged = rw.mergeLedger(byChat, ledger)
  const days = rw.sumDays(merged)
  assert.equal(days['2026-08-01'].messages, 5)
  assert.equal(days['2026-07-01'].messages, 7)
  assert.equal(byChat['2026-07-01'], undefined)         // the input is left alone
  assert.equal(rw.rewindStats({ days, year: 2026 }).chats, 2)
})

test('a cleared chat stays counted while another chat on the same day goes on growing', () => {
  const both = rw.mergeLedger(rw.chatDays([
    chat('a', { '2026-08-01': { messages: 5, tokens: 50 } }),
    chat('b', { '2026-08-01': { messages: 5, tokens: 50 } }),
  ]), {})
  // a is cleared, and b grows past the two of them together
  const later = rw.sumDays(rw.mergeLedger(rw.chatDays([chat('b', { '2026-08-01': { messages: 11, tokens: 110 } })]), both))
  assert.equal(later['2026-08-01'].messages, 16)
  assert.equal(later['2026-08-01'].tokens, 160)
  assert.equal(later['2026-08-01'].chats, 2)
})

test('a count one copy of a chat\'s day saw is kept when the other has as many messages and tokens', () => {
  const k = keyOf('a')
  // the transcript has since gained an agent and an edit that went through, and one still
  // waiting for its result, but no messages or tokens
  const now = rw.chatDays([chat('a', { '2026-08-01': { messages: 5, tokens: 50, edits: 3, hours: { 9: 5 },
    models: { m: { tokens: 50, cost: 1 } } } }, { agentDays: { '2026-08-01': 1 }, _pend: { 't:x': ['f', 'edit', '2026-08-01'] } })])
  // the file saw more active time, another hour and another model's cost
  const kept = { '2026-08-01': { [k]: { messages: 5, tokens: 50, activeMs: 9000, edits: 1, chats: 1, claudeChats: 1,
    hours: { 9: 5, 10: 1 }, models: { m: { tokens: 40, cost: 3 }, n: { tokens: 0, cost: 2 } } } } }
  const d = rw.mergeLedger(now, kept)['2026-08-01'][k]
  assert.equal(d.agents, 1)
  assert.equal(d.edits, 2)                                // the waiting one is not counted yet
  assert.equal(d.activeMs, 9000)
  assert.deepEqual(d.hours, { 9: 5, 10: 1 })
  assert.deepEqual(d.models, { m: { tokens: 50, cost: 3 }, n: { tokens: 0, cost: 2 } })
  // the same whichever copy comes first, so windows merging in any order agree
  assert.deepEqual(rw.mergeLedger(rw.mergeLedger({}, kept), now), rw.mergeLedger(now, kept))
  assert.deepEqual(rw.mergeLedger(now, rw.mergeLedger(now, kept)), rw.mergeLedger(now, kept))
  assert.deepEqual(now['2026-08-01'][k].activeMs, 0)                    // the input is left alone
})

test('every count of a chat\'s day is kept at its larger value, including ones added later', () => {
  const k = keyOf('a')
  // a chat's day as Rewind reads it holds only counts that never go down while the chat
  // is there; its one count that could (an edit still waiting) is left out until it went through
  const now = rw.chatDays([chat('a', { '2026-08-01': { messages: 1, edits: 1 } }, { _pend: { 't:x': ['f', 'edit', '2026-08-01'] } })])
  assert.equal(now['2026-08-01'][k].edits, 0)
  // read off the record itself, so a count added to it later is checked too
  const counts = Object.keys(now['2026-08-01'][k]).filter(f => typeof now['2026-08-01'][k][f] === 'number')
  assert.ok(counts.length >= 9)
  const d = rw.mergeLedger(now, { '2026-08-01': { [k]: Object.fromEntries(counts.map(f => [f, 1e6])) } })['2026-08-01'][k]
  for (const f of counts) assert.equal(d[f], 1e6, f)
})

test('chats are kept apart by provider and id, under a key that is not the id', () => {
  assert.match(keyOf('a'), /^[0-9a-f]{16}$/)
  assert.notEqual(keyOf('a'), keyOf('a', 'codex'))
  assert.notEqual(keyOf('a'), keyOf('b'))
  assert.equal(keyOf('a'), keyOf('a'))
  // a summary without an id cannot be told apart from another, and is left out
  assert.deepEqual(rw.chatDays([{ days: { '2026-01-01': { messages: 4 } }, firstTs: Date.parse('2026-01-01T09:00:00Z') }, null]), {})
})

test('kept totals from a damaged file are read as numbers or not at all', () => {
  const k = keyOf('a')
  const merged = rw.mergeLedger({}, {
    'not-a-date': { [k]: { messages: 5 } },
    // read from JSON, so __proto__ is an ordinary key here, as it would be from the file
    '2026-09-01': JSON.parse(`{"${k}": {"messages": "12", "tokens": -4, "hours": {"13": "x", "30": 5, "9": 2}, "models": {"__proto__": {"tokens": 1}, "m": {"tokens": 2}}},
      "__proto__": {"messages": 9}, "a": {"messages": 9}, "${keyOf('b')}": "junk"}`),
    '2026-09-02': 'junk',
    '2026-09-03': [{ messages: 9 }],
  })
  assert.deepEqual(Object.keys(merged), ['2026-09-01'])
  assert.deepEqual(Object.keys(merged['2026-09-01']), [k])
  const d = merged['2026-09-01'][k]
  assert.equal(d.messages, 0)
  assert.equal(d.tokens, 0)
  assert.deepEqual(d.hours, { 9: 2, 13: 0 })
  assert.equal(Object.getPrototypeOf(d.models), Object.prototype)
  assert.deepEqual(Object.keys(d.models), ['m'])
  const st = rw.rewindStats({ days: rw.sumDays(merged), year: 2026 })
  assert.equal(st.hours24[9], 2)
})

test('a coder type follows the most distinctive habit', () => {
  const base = { chats: 10, agents: 0, messages: 100, peakHour: 14, streak: { days: 3 } }
  assert.equal(rw.coderType({ ...base, agents: 10 }), 'conductor')
  assert.equal(rw.coderType({ ...base, peakHour: 23 }), 'owl')
  assert.equal(rw.coderType({ ...base, peakHour: 2 }), 'owl')
  assert.equal(rw.coderType({ ...base, peakHour: 6 }), 'lark')
  assert.equal(rw.coderType({ ...base, streak: { days: 14 } }), 'marathoner')
  assert.equal(rw.coderType({ ...base, messages: 2000 }), 'diver')
  assert.equal(rw.coderType(base), 'steady')
  assert.equal(rw.coderType({ ...base, chats: 0, messages: 0, peakHour: -1 }), 'steady')
})

test('a year of tokens printed stands at 0.75 words a token, 500 words a page, 0.1 mm a sheet', () => {
  assert.equal(Math.round(rw.paperMetres(15.2e9)), 2280)
  assert.equal(rw.paperMetres(0), 0)
})

test('day totals take real dates, hours and model names only, and read every count as a number', () => {
  const days = rw.dayTotals([
    chat('a', { '2026-03-01': { messages: 2, tokens: 'x', hours: { 9: 2, 25: 4 },
      models: JSON.parse('{"__proto__": {"tokens": 5}, "claude-opus-5-5": {"tokens": 7}}') } }),
    { id: 'b', days: { 'not-a-day': { messages: 9 }, '2026-02-30': { messages: 9 } }, firstTs: 8.64e15 + 1, agentDays: { junk: 3, '2026-03-01': 2 } },
  ])
  assert.deepEqual(Object.keys(days), ['2026-03-01'])
  const d = days['2026-03-01']
  assert.equal(d.messages, 2)
  assert.equal(d.tokens, 0)
  assert.deepEqual(d.hours, { 9: 2 })
  assert.deepEqual(Object.keys(d.models), ['claude-opus-5-5'])
  assert.equal(Object.getPrototypeOf(d.models), Object.prototype)
  assert.equal({}.tokens, undefined)
  assert.equal(d.chats, 1)                              // the chat whose start is not a real time is not counted
  assert.equal(d.agents, 2)
})

test('the top project is one where tokens were spent', () => {
  const st = stats([chat('a', { '2026-03-01': { messages: 2 } })])
  assert.equal(st.topProject, '')
})

// ---------------------------------------------------------------- the totals file
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const POSIX = process.platform !== 'win32'
function inTemp (fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rewind-'))
  try { return fn(dir, path.join(dir, 'kept', 'rewind-totals.json')) } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}
const leftovers = file => fs.readdirSync(path.dirname(file)).filter(n => n.endsWith('.tmp'))
const sample = () => rw.chatDays([chat('a', { '2026-08-01': { messages: 5, tokens: 50 } })])

test('a totals file is read when it is whole, and refused when it is not', () => inTemp((dir, file) => {
  assert.deepEqual(rw.readLedger(file), {})                       // none yet
  fs.mkdirSync(path.dirname(file))
  for (const bad of ['{"v":2,"days":', '{"v":1,"days":{}}', '{"v":3,"days":{}}', '{"v":2,"days":[]}', 'null', '"text"']) {
    fs.writeFileSync(file, bad)
    assert.equal(rw.readLedger(file), null, bad)
  }
  fs.writeFileSync(file, '{"v":2,"days":{"2026-07-01":{"0123456789abcdef":{"messages":3}}}}')
  assert.deepEqual(rw.readLedger(file), { '2026-07-01': { '0123456789abcdef': { messages: 3 } } })
  fs.rmSync(file); fs.mkdirSync(file)
  assert.equal(rw.readLedger(file), null)                         // a folder where the file should be
}))

test('keeping totals writes the merged days in one go, readable by this account only', () => inTemp((dir, file) => {
  const merged = rw.keepLedger(file, sample())
  assert.equal(merged['2026-08-01'].messages, 5)
  const text = fs.readFileSync(file, 'utf8')
  const raw = JSON.parse(text)
  assert.equal(raw.v, 2)
  assert.equal(raw.days['2026-08-01'][keyOf('a')].messages, 5)
  assert.ok(!text.includes('Sample') && !text.includes('/home/me'))   // counts only: no title or folder
  if (POSIX) assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  assert.deepEqual(leftovers(file), [])
  // a day only the file still has stays, and the file is not rewritten when nothing changed
  fs.writeFileSync(file, JSON.stringify({ v: 2, days: { ...raw.days, '2026-07-01': { [keyOf('z')]: { messages: 7 } } } }))
  const again = rw.keepLedger(file, sample())
  assert.equal(again['2026-07-01'].messages, 7)
  const stamp = fs.statSync(file).mtimeMs
  rw.keepLedger(file, sample())
  assert.equal(fs.statSync(file).mtimeMs, stamp)
}))

test('a totals file that cannot be read is left exactly as it is', () => inTemp((dir, file) => {
  fs.mkdirSync(path.dirname(file))
  for (const kept of ['{"v":2,"days":{"2026-07-01"', '{"v":1,"days":{"2026-07-01":{"messages":3}}}']) {
    fs.writeFileSync(file, kept)
    assert.equal(rw.keepLedger(file, sample()), null)
    assert.equal(fs.readFileSync(file, 'utf8'), kept)
  }
}))

test('a write that fails leaves no temporary file behind, and the old file as it was', () => inTemp((dir, file) => {
  fs.mkdirSync(path.dirname(file))
  fs.writeFileSync(file, '{"v":2,"days":{}}')
  const rename = fs.renameSync
  fs.renameSync = () => { throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }) }
  try {
    assert.equal(rw.keepLedger(file, sample())['2026-08-01'].messages, 5)   // the Rewind still gets its days
  } finally { fs.renameSync = rename }
  assert.deepEqual(leftovers(file), [])
  assert.equal(fs.readFileSync(file, 'utf8'), '{"v":2,"days":{}}')
}))

test('a link at the totals path is replaced, never written through', { skip: !POSIX }, () => inTemp((dir, file) => {
  fs.mkdirSync(path.dirname(file))
  const target = path.join(dir, 'elsewhere.json')
  fs.writeFileSync(target, '{"v":2,"days":{}}')
  fs.symlinkSync(target, file)
  rw.keepLedger(file, sample())
  assert.equal(fs.readFileSync(target, 'utf8'), '{"v":2,"days":{}}')
  assert.ok(!fs.lstatSync(file).isSymbolicLink())
}))

test('dropping the totals takes the file and any half-written copy, and nothing else', () => inTemp((dir, file) => {
  const kept = path.dirname(file)
  fs.mkdirSync(kept)
  fs.writeFileSync(file, '{}')
  fs.writeFileSync(file + '.123.tmp', '{}')
  fs.writeFileSync(path.join(kept, 'cutoff.json'), '{}')
  rw.dropLedger(file)
  assert.deepEqual(fs.readdirSync(kept), ['cutoff.json'])
  rw.dropLedger(file)                                            // nothing there: no error
  fs.mkdirSync(file)
  rw.dropLedger(file)
  assert.ok(fs.statSync(file).isDirectory())                    // a folder there is not ours to delete
}))

// A second editor window, played inside this one: `during` runs once at the named
// fs call this window makes on `match`, the way another window's step could land there
function meanwhile (name, match, during) {
  const real = fs[name]
  let done = false
  fs[name] = function (p, ...rest) {
    if (!done && String(p).endsWith(match)) { done = true; fs[name] = real; during() }
    return real.call(fs, p, ...rest)
  }
  return () => { fs[name] = real }
}
const lockOf = file => file + '.lock'
const keptKeys = file => Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')).days['2026-08-01'] || {}).sort()
const other = () => rw.chatDays([chat('b', { '2026-08-01': { messages: 3, tokens: 30 } })])

test('two windows writing at once both keep their chats', () => inTemp((dir, file) => {
  // this window read the file and is about to lock it when the other writes its chat
  const undo = meanwhile('openSync', '.lock', () => rw.keepLedger(file, other()))
  try { rw.keepLedger(file, sample()) } finally { undo() }
  assert.deepEqual(keptKeys(file), [keyOf('a'), keyOf('b')].sort())
  assert.ok(!fs.existsSync(lockOf(file)))
  assert.deepEqual(leftovers(file), [])
}))

test('while another window holds the lock, nothing is written and the totals still come back', () => inTemp((dir, file) => {
  fs.mkdirSync(path.dirname(file))
  fs.writeFileSync(lockOf(file), 'theirs')
  assert.equal(rw.keepLedger(file, sample())['2026-08-01'].messages, 5)
  assert.ok(!fs.existsSync(file))
  assert.equal(fs.readFileSync(lockOf(file), 'utf8'), 'theirs')   // their lock is left alone
  fs.rmSync(lockOf(file))
  rw.keepLedger(file, sample())                                     // the next run catches up
  assert.deepEqual(keptKeys(file), [keyOf('a')])
}))

test('a lock left by a window that stopped, or dated ahead of the clock, is cleared', () => inTemp((dir, file) => {
  fs.mkdirSync(path.dirname(file))
  for (const at of [Date.now() / 1000 - 3600, Date.now() / 1000 + 3600]) {
    fs.rmSync(file, { force: true })
    fs.writeFileSync(lockOf(file), '')                              // stopped before it wrote its token
    fs.utimesSync(lockOf(file), at, at)
    rw.keepLedger(file, sample())
    assert.deepEqual(keptKeys(file), [keyOf('a')])
    assert.ok(!fs.existsSync(lockOf(file)))
    assert.deepEqual(leftovers(file), [])
  }
}))

test('a fresh lock another window took while an old one was being cleared is put back', () => inTemp((dir, file) => {
  fs.mkdirSync(path.dirname(file))
  fs.writeFileSync(lockOf(file), 'old')
  const past = Date.now() / 1000 - 3600
  fs.utimesSync(lockOf(file), past, past)
  // between this window finding the lock old and moving it, another clears it and takes its own
  const undo = meanwhile('renameSync', '.lock', () => { fs.rmSync(lockOf(file)); fs.writeFileSync(lockOf(file), 'theirs') })
  try { assert.equal(rw.keepLedger(file, sample())['2026-08-01'].messages, 5) } finally { undo() }
  assert.equal(fs.readFileSync(lockOf(file), 'utf8'), 'theirs')
  assert.ok(!fs.existsSync(file))
  assert.deepEqual(leftovers(file), [])
}))

test('a window whose lock was taken from it while it wrote does not write', () => inTemp((dir, file) => {
  // another window found the lock old (this one was asleep) and took it while this one wrote
  const undo = meanwhile('writeFileSync', '.tmp', () => fs.writeFileSync(lockOf(file), 'theirs'))
  try { rw.keepLedger(file, sample()) } finally { undo() }
  assert.ok(!fs.existsSync(file))
  assert.equal(fs.readFileSync(lockOf(file), 'utf8'), 'theirs')     // and does not let go of theirs
  assert.deepEqual(leftovers(file), [])
}))

test('totals turned off in another window are not written back', () => inTemp((dir, file) => {
  rw.keepLedger(file, sample())
  // turned off after this window read the file, before it locked it
  let undo = meanwhile('openSync', '.lock', () => rw.dropLedger(file))
  try { rw.keepLedger(file, other()) } finally { undo() }
  assert.ok(!fs.existsSync(file))
  // turned off while this window was writing: its lock goes with the file
  rw.keepLedger(file, sample())
  undo = meanwhile('writeFileSync', '.tmp', () => rw.dropLedger(file))
  try { rw.keepLedger(file, other()) } finally { undo() }
  assert.ok(!fs.existsSync(file))
  assert.deepEqual(fs.readdirSync(path.dirname(file)), [])
}))

test('a lock that cannot be taken or written leaves the file as it was', () => inTemp((dir, file) => {
  fs.mkdirSync(path.dirname(file))
  fs.writeFileSync(file, '{"v":2,"days":{}}')
  fs.mkdirSync(lockOf(file))                                         // a folder where the lock goes, however old
  const past = Date.now() / 1000 - 3600
  fs.utimesSync(lockOf(file), past, past)
  assert.equal(rw.keepLedger(file, sample())['2026-08-01'].messages, 5)
  assert.equal(fs.readFileSync(file, 'utf8'), '{"v":2,"days":{}}')
  assert.ok(fs.statSync(lockOf(file)).isDirectory())
  fs.rmdirSync(lockOf(file))
  const write = fs.writeSync
  fs.writeSync = () => { throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }) }
  try { rw.keepLedger(file, sample()) } finally { fs.writeSync = write }
  assert.equal(fs.readFileSync(file, 'utf8'), '{"v":2,"days":{}}')
  assert.ok(!fs.existsSync(lockOf(file)))                           // the lock it could not finish goes too
}))

// ---------------------------------------------------------------- edits waiting for their result
// A made-up transcript, written the way Claude Code writes one: an edit asked for, then its result
const scan = require('../scan.js')
const L = o => JSON.stringify(o) + '\n'
const ask = (id, ts, extra = {}) => L({ type: 'assistant', timestamp: ts, ...extra,
  message: { id: 'm-' + id, role: 'assistant', model: 'claude-sonnet-5', usage: { input_tokens: 10, output_tokens: 5 },
    content: [{ type: 'tool_use', id, name: 'Edit', input: { file_path: '/tmp/demo/a.txt' } }] } })
const answer = (id, ts, isError, extra = {}) => L({ type: 'user', timestamp: ts, ...extra,
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content: isError ? 'refused' : 'ok' }] } })
const kept = (file, day) => Object.values(JSON.parse(fs.readFileSync(file, 'utf8')).days[day] || {})
const T = '2026-08-01T10:00:00Z'

test('an edit kept while it waited for its result, then refused, is not left in the kept totals', () => inTemp((dir, file) => {
  const chatFile = path.join(dir, 'chat.jsonl')
  fs.writeFileSync(chatFile, L({ type: 'user', timestamp: T, message: { role: 'user', content: 'go' } }) + ask('t1', T))
  let s = scan.summariseForTest(chatFile)
  assert.equal(s.days['2026-08-01'].edits, 1)            // the scanner counts it while it waits
  rw.keepLedger(file, rw.chatDays([s]))
  assert.equal(kept(file, '2026-08-01')[0].edits, 0)     // the kept totals do not, yet
  fs.appendFileSync(chatFile, answer('t1', T, true))
  s = scan.summariseForTest(chatFile, s)
  assert.equal(s.days['2026-08-01'].edits, 0)
  assert.equal(rw.keepLedger(file, rw.chatDays([s]))['2026-08-01'].edits, 0)
  assert.equal(kept(file, '2026-08-01')[0].edits, 0)
}))

test('an edit that went through is kept, and stays kept once the chat is cleared', () => inTemp((dir, file) => {
  const chatFile = path.join(dir, 'chat.jsonl')
  fs.writeFileSync(chatFile, L({ type: 'user', timestamp: T, message: { role: 'user', content: 'go' } }) + ask('t1', T))
  let s = scan.summariseForTest(chatFile)
  rw.keepLedger(file, rw.chatDays([s]))
  fs.appendFileSync(chatFile, answer('t1', T, false))
  s = scan.summariseForTest(chatFile, s)
  rw.keepLedger(file, rw.chatDays([s]))
  assert.equal(kept(file, '2026-08-01')[0].edits, 1)
  // the chat is cleared: its kept day stands in for it, edits and all
  const days = rw.keepLedger(file, rw.chatDays([]))
  assert.equal(days['2026-08-01'].edits, 1)
  assert.equal(days['2026-08-01'].chats, 1)
  assert.equal(kept(file, '2026-08-01')[0].edits, 1)
}))

test('an agent\'s edit waiting for its result is left out of its chat\'s kept totals too', () => inTemp((dir, file) => {
  const chatFile = path.join(dir, 'chat.jsonl')
  fs.writeFileSync(chatFile, L({ type: 'user', timestamp: T, message: { role: 'user', content: 'go' } }))
  const sub = path.join(dir, 'chat', 'subagents')
  fs.mkdirSync(sub, { recursive: true })
  const agentFile = path.join(sub, 'agent-a.jsonl')
  fs.writeFileSync(agentFile, ask('t2', T, { isSidechain: true }))
  fs.writeFileSync(path.join(sub, 'agent-a.meta.json'), '{}')
  const base = scan.summariseForTest(chatFile)
  let s = scan.withAgentsForTest(base, {}, {})
  assert.equal(s.days['2026-08-01'].edits, 1)
  rw.keepLedger(file, rw.chatDays([s]))
  assert.equal(kept(file, '2026-08-01')[0].edits, 0)
  assert.equal(base._pend, undefined)                    // the chat's own summary is left as it was
  // refused: gone from the agent's own count, and never in the kept one
  fs.appendFileSync(agentFile, answer('t2', T, true, { isSidechain: true }))
  s = scan.withAgentsForTest(base, {}, {})
  assert.equal(s.days['2026-08-01'].edits, 0)
  rw.keepLedger(file, rw.chatDays([s]))
  assert.equal(kept(file, '2026-08-01')[0].edits, 0)
}))

test('waiting edits from a damaged summary are read as dates or not at all', () => {
  const days = rw.dayTotals([chat('a', { '2026-08-01': { messages: 1, edits: 2 } },
    { _pend: JSON.parse('{"__proto__": ["f", "edit", "2026-08-01"], "t:a": ["f", "edit", "junk"], "t:b": "x", "t:c": ["f", "edit", "2026-08-01"], "t:d": ["f", "edit", "2026-08-01"], "t:e": ["f", "edit", "2026-08-01"]}') })])
  assert.equal(days['2026-08-01'].edits, 0)               // never below none
  assert.equal(rw.dayTotals([chat('b', { '2026-08-01': { edits: 2 } }, { _pend: 'junk' })])['2026-08-01'].edits, 2)
})
