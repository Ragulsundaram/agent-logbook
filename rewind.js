// Rewind: a once-a-year look back over the chats on this machine. Everything here
// is worked out from the summaries the scanner already keeps (and, if the user
// turned it on, the daily totals ledger), so it can be tested with made-up
// summaries. The ledger file is the only thing it reads or writes itself.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { writePrivate, mkdirPrivate, prettyModel } = require('./scan')

const DAY_MS = 864e5

/**
 * The year whose Rewind the sidebar card offers on a date, or 0 when the card is
 * not shown. The season runs from 1 December to 15 January, local time: December
 * offers the year that is ending, early January the one that just ended.
 */
function rewindSeason (now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate()
  if (m === 11) return y
  if (m === 0 && d <= 15) return y - 1
  return 0
}

/** The year Rewind plays when asked for outright: the season's, otherwise this year so far. */
const rewindYear = (now = new Date()) => rewindSeason(now) || now.getFullYear()

/**
 * The year a button asks for, when it is one Rewind can play: a button plays the
 * year it names, even once the season has turned while it sat open. A year still
 * to come, or anything that is not a year, plays the usual one.
 */
function playYear (year, now = new Date()) {
  const y = Number(year)
  return Number.isInteger(y) && y >= 2000 && y <= now.getFullYear() ? y : rewindYear(now)
}

const emptyDay = () => ({ messages: 0, tokens: 0, cost: 0, activeMs: 0, edits: 0,
  chats: 0, claudeChats: 0, codexChats: 0, agents: 0, hours: {}, models: {} })
// every count a chat's day has, read off the record itself so a count added later is never left out
const COUNTS = Object.entries(emptyDay()).filter(([, v]) => typeof v === 'number').map(([k]) => k)
// The UTC date of a moment, or '' for one that is not a valid time
const dayOf = ts => { const t = new Date(ts); return Number.isFinite(t.getTime()) ? t.toISOString().slice(0, 10) : '' }
// Every count here is added up from summaries or a file on disk, so each one is
// read as a number or as 0, and only real dates, hours and plain model names are
// used as keys: a damaged entry cannot put text where a count is added up, and a
// model called __proto__ cannot reach an object's prototype.
const num = v => (Number.isFinite(v) && v > 0 ? v : 0)
const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && dayOf(Date.parse(d)) === d
const isHour = h => /^([01]?\d|2[0-3])$/.test(h)
const isName = m => typeof m === 'string' && m.length < 100 && m !== '__proto__'

// A chat is kept under a short one-way key made from its id: enough to tell one
// chat's days from another's, and never its title, folder or text.
const chatKey = s => crypto.createHash('sha256').update(`${s.provider === 'codex' ? 'codex' : 'claude'}:${s.id}`).digest('hex').slice(0, 16)
const isKey = k => /^[0-9a-f]{16}$/.test(k)

// The edits still waiting for their result, by day. The scanner counts an edit
// when Claude asks for it and takes it off again if the result is an error, so
// one still waiting can yet go: Rewind counts an edit only once it went through,
// which keeps every count in a chat's day one that never goes down while the
// chat is there (the scanner's list also holds the chat's agents' waiting edits).
function waiting (s) {
  const by = {}
  const pend = s._pend && typeof s._pend === 'object' ? s._pend : {}
  for (const v of Object.values(pend)) if (Array.isArray(v) && isDay(v[2])) by[v[2]] = (Object.hasOwn(by, v[2]) ? by[v[2]] : 0) + 1
  return by
}

/**
 * Each chat's own totals, by day and then by chat key. The day keys are the
 * scanner's own (UTC dates), so the numbers agree with the dashboard; the hours
 * inside a day are the scanner's too, which are local, so the busiest hour reads
 * in the user's own time. A chat is counted on the day it started; its agents on
 * the day each one started. Every summary the scanner keeps has an id; one
 * without cannot be told apart from another, so it is left out.
 */
function chatDays (sessions) {
  const days = {}
  for (const s of sessions || []) {
    if (!s || typeof s.id !== 'string' || !s.id) continue
    const key = chatKey(s)
    const pending = waiting(s)
    const at = d => {
      const day = Object.hasOwn(days, d) ? days[d] : (days[d] = {})
      return Object.hasOwn(day, key) ? day[key] : (day[key] = emptyDay())
    }
    for (const [d, b] of Object.entries(s.days || {})) {
      if (!isDay(d) || !b) continue
      const t = at(d)
      t.messages += num(b.messages)
      t.tokens += num(b.tokens)
      t.cost += num(b.cost)
      t.activeMs += num(b.activeMs)
      t.edits += num(num(b.edits) - (Object.hasOwn(pending, d) ? pending[d] : 0))
      for (const [h, n] of Object.entries(b.hours || {})) if (isHour(h)) t.hours[Number(h)] = (t.hours[Number(h)] || 0) + num(n)
      for (const [m, v] of Object.entries(b.models || {})) {
        if (!isName(m) || !v) continue
        const acc = Object.hasOwn(t.models, m) ? t.models[m] : (t.models[m] = { tokens: 0, cost: 0 })
        acc.tokens += num(v.tokens); acc.cost += num(v.cost)
      }
    }
    const started = dayOf(s.firstTs)
    if (s.firstTs && started) {
      const t = at(started)
      t.chats = 1
      if (s.provider === 'codex') t.codexChats = 1; else t.claudeChats = 1
    }
    for (const [d, n] of Object.entries(s.agentDays || {})) if (isDay(d)) at(d).agents += num(n)
  }
  return days
}

/** Every day's totals across all chats, keyed by date, from each chat's own (chatDays). */
function sumDays (byChat) {
  const days = {}
  for (const [d, chats] of Object.entries(byChat || {})) {
    const t = days[d] = emptyDay()
    for (const c of Object.values(chats)) {
      for (const k of COUNTS) t[k] += c[k]
      for (const [h, n] of Object.entries(c.hours)) t.hours[h] = (t.hours[h] || 0) + n
      for (const [m, v] of Object.entries(c.models)) {
        const acc = Object.hasOwn(t.models, m) ? t.models[m] : (t.models[m] = { tokens: 0, cost: 0 })
        acc.tokens += v.tokens; acc.cost += v.cost
      }
    }
  }
  return days
}

/** Every day's totals across all chats, keyed by date. */
const dayTotals = sessions => sumDays(chatDays(sessions))

// A chat's day kept in the ledger stands in for the transcript's own once that
// has been cleared or cut short. Every count in a chat's day only ever grows while
// the chat is there (an edit is counted once it went through, see waiting), so
// each copy is a lower bound and the larger of the two is kept count by count, at
// every depth (each hour, each model's tokens and cost): an agent, edit or minute
// one copy saw is never dropped because the other has as many messages, and the
// result does not depend on which copy comes first, so windows merging the same
// file in any order agree. Kept chat by chat, so a cleared chat stays counted
// while the others go on growing. Hours are local, so a day seen from two time
// zones can show in both hours; that only shapes the hours chart, never a total.
const record = v => (v && typeof v === 'object' ? v : {})
function larger (a, b) {
  const out = {}
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === '__proto__') continue
    const x = Object.hasOwn(a, k) ? a[k] : undefined, y = Object.hasOwn(b, k) ? b[k] : undefined
    out[k] = typeof x === 'number' || typeof y === 'number' ? Math.max(num(x), num(y)) : larger(record(x), record(y))
  }
  return out
}

// The ledger is a file on disk, so each kept chat's day is rebuilt from numbers only
function cleanDay (v) {
  const out = emptyDay()
  for (const k of COUNTS) out[k] = num(v[k])
  for (const [h, n] of Object.entries(v.hours || {})) if (isHour(h)) out.hours[Number(h)] = num(n)
  for (const [m, u] of Object.entries(v.models || {})) {
    if (u && typeof u === 'object' && isName(m)) out.models[m] = { tokens: num(u.tokens), cost: num(u.cost) }
  }
  return out
}

// in date and key order, so the same days always write the same file
const sorted = o => Object.fromEntries(Object.entries(o).sort((a, b) => (a[0] < b[0] ? -1 : 1)))

/** Each chat's days (chatDays) with the ledger's filled in, count by count, where it saw more. Neither input is changed. */
function mergeLedger (byChat, ledger) {
  const out = {}
  for (const [d, chats] of Object.entries(byChat || {})) out[d] = { ...chats }
  for (const [d, chats] of Object.entries(ledger || {})) {
    if (!isDay(d) || !chats || typeof chats !== 'object' || Array.isArray(chats)) continue
    for (const [k, v] of Object.entries(chats)) {
      if (!isKey(k) || !v || typeof v !== 'object') continue
      const day = Object.hasOwn(out, d) ? out[d] : (out[d] = {})
      const kept = cleanDay(v)
      day[k] = Object.hasOwn(day, k) ? larger(day[k], kept) : kept
    }
  }
  for (const d of Object.keys(out)) out[d] = sorted(out[d])
  return sorted(out)
}

/** The chats' days kept in a totals file: {} when there is no file yet, null when it is there but cannot be read. */
function readLedger (file) {
  let text
  try { text = fs.readFileSync(file, 'utf8') } catch (err) { return err.code === 'ENOENT' ? {} : null }
  try {
    const raw = JSON.parse(text)
    return raw && raw.v === 2 && raw.days && typeof raw.days === 'object' && !Array.isArray(raw.days) ? raw.days : null
  } catch { return null }
}

// Each editor window folds its chats into the same file, so a window reads, merges
// and writes it only while holding a lock file beside it, made only where there is
// none: a window that read the file before another wrote it never writes over that.
// Taking the lock, writing and letting go is one synchronous step of a few
// milliseconds, so a lock older than this (or dated ahead of the clock) was left by
// a window that stopped while it held it.
const LOCK_STALE_MS = 60e3
// only a plain file is a lock a window made; anything else there is not ours to clear
const stale = f => { const st = fs.lstatSync(f); return st.isFile() && Math.abs(Date.now() - st.mtimeMs) >= LOCK_STALE_MS }

/**
 * Move a lock left behind out of the way; true when it did. It is moved aside
 * before it is deleted, and checked again once moved: if another window took a
 * fresh lock in between, that one is what moved, and it is put back.
 */
function breakStale (lock) {
  const aside = `${lock}.${process.pid}.tmp`
  try {
    if (!stale(lock)) return false
    fs.renameSync(lock, aside)
    if (stale(aside)) return true
    // put back where it was; if yet another lock is there by now, the one moved is
    // deleted below, and its window, finding it gone, does not write
    try { fs.linkSync(aside, lock) } catch {}
    return false
  } catch { return false } finally { try { fs.rmSync(aside, { force: true }) } catch {} }
}

/** Take the lock, or '' when another window holds it. It holds a token only this taker knows. */
function takeLock (lock) {
  const token = `${process.pid}-${crypto.randomBytes(8).toString('hex')}`
  for (let tries = 0; tries < 2; tries++) {
    let fd
    try { fd = fs.openSync(lock, 'wx', 0o600) } catch (err) {
      if (err.code === 'EEXIST' && !tries && breakStale(lock)) continue
      return ''
    }
    try {
      fs.writeSync(fd, token)
      return token
    } catch {
      try { fs.rmSync(lock, { force: true }) } catch {}
      return ''
    } finally { try { fs.closeSync(fd) } catch {} }
  }
  return ''
}

// Whether the lock is still this window's: one broken as stale, or taken away with
// the file when the setting was turned off, is not written under.
const holds = (lock, token) => { try { return fs.readFileSync(lock, 'utf8') === token } catch { return false } }
const letGo = (lock, token) => { if (holds(lock, token)) try { fs.rmSync(lock, { force: true }) } catch {} }

/**
 * Fold each chat's days (chatDays) into the totals file and return the day
 * totals of the two merged, or null when the file is there but cannot be read:
 * it is then left as it is, since writing over it would lose the days only it
 * still has. The file is read again and merged again under the lock, so what
 * another window wrote meanwhile is kept; when another window holds the lock,
 * nothing is written and the next run catches up. A file deleted meanwhile (the
 * setting turned off in another window) is not written back. The write goes
 * through a temporary file renamed into place, so a reader never sees half a
 * file, and a write that fails takes its temporary file with it. A symbolic link
 * at the path is replaced, never written through.
 */
function keepLedger (file, byChat) {
  const before = readLedger(file)
  if (!before) return null
  const merged = mergeLedger(byChat, before)
  if (JSON.stringify(merged) === JSON.stringify(before)) return sumDays(merged)
  const lock = `${file}.lock`
  let token = ''
  try { mkdirPrivate(path.dirname(file)); token = takeLock(lock) } catch {}
  if (!token) return sumDays(merged)
  try {
    // read again: another window may have written, or deleted it, since
    const now = readLedger(file)
    if (!now) return null
    if (Object.keys(before).length && !Object.keys(now).length) return sumDays(merged)
    const latest = mergeLedger(byChat, now)
    const text = JSON.stringify({ v: 2, days: latest })
    if (text !== JSON.stringify({ v: 2, days: now })) {
      const tmp = `${file}.${process.pid}.tmp`
      try {
        writePrivate(tmp, text)
        if (!holds(lock, token)) throw new Error('lock lost')
        fs.renameSync(tmp, file)
      } catch {
        try { fs.rmSync(tmp, { force: true }) } catch {}
      }
    }
    return sumDays(latest)
  } finally { letGo(lock, token) }
}

/**
 * Delete the totals file, its lock, and any temporary copy a write cut short left
 * beside it. A directory there is left alone. A window writing at that moment
 * finds its lock gone and does not write.
 */
function dropLedger (file) {
  const dir = path.dirname(file), base = path.basename(file)
  let names = []
  try { names = fs.readdirSync(dir).filter(n => n === `${base}.lock` || (n.startsWith(base + '.') && n.endsWith('.tmp'))) } catch {}
  for (const n of [base, ...names]) { try { fs.rmSync(path.join(dir, n), { force: true }) } catch {} }
}

/** The longest run of consecutive days with at least one message. */
function longestStreak (dayKeys) {
  const sorted = [...dayKeys].sort()
  let best = { days: 0, from: '', to: '' }, from = '', run = 0, prev = ''
  for (const d of sorted) {
    run = prev && Date.parse(d) - Date.parse(prev) === DAY_MS ? run + 1 : 1
    if (run === 1) from = d
    if (run > best.days) best = { days: run, from, to: d }
    prev = d
  }
  return best
}

/** The hour with the most messages, 0-23, or -1 with none. Ties go to the earlier hour. */
function peakHour (hours24) {
  let at = -1, top = 0
  hours24.forEach((n, h) => { if (n > top) { top = n; at = h } })
  return at
}

/** Both tools only get a slide of their own when each has more than a tenth of the chats. */
function bothTools (claude, codex) {
  const all = claude + codex
  return all > 0 && claude / all > 0.1 && codex / all > 0.1
}

const isClaudeModel = m => /^claude-|^(opus|sonnet|haiku)/i.test(m)

/**
 * A label for the way someone worked, with the rule that earned it. Checked in
 * order, so the most distinctive habit wins.
 */
function coderType (st) {
  const perChat = st.chats ? st.agents / st.chats : 0
  if (perChat >= 1) return 'conductor'
  if (st.peakHour >= 22 || (st.peakHour >= 0 && st.peakHour < 4)) return 'owl'
  if (st.peakHour >= 5 && st.peakHour < 9) return 'lark'
  if (st.streak.days >= 14) return 'marathoner'
  if (st.chats && st.messages / st.chats >= 200) return 'diver'
  return 'steady'
}

/**
 * Everything the Rewind shows for one year. `days` are the day totals (from
 * dayTotals, merged with the ledger if it is on); `sessions` are the scanner's
 * summaries, used only for what needs a chat: the first and longest ones, and
 * the top project.
 */
function rewindStats ({ sessions = [], days = {}, year, projectName = p => p || '~' }) {
  const prefix = String(year) + '-'
  const keys = Object.keys(days).filter(d => d.startsWith(prefix)).sort()
  const st = {
    year, chats: 0, claudeChats: 0, codexChats: 0, messages: 0, tokens: 0, cost: 0,
    activeMs: 0, edits: 0, agents: 0, activeDays: 0, since: '', last: '',
    hours24: Array(24).fill(0), weekdays: Array(7).fill(0), byDay: {},
  }
  const models = new Map()
  let biggest = { day: '', messages: 0 }
  for (const d of keys) {
    const v = days[d]
    st.chats += v.chats || 0
    st.claudeChats += v.claudeChats || 0
    st.codexChats += v.codexChats || 0
    st.messages += v.messages || 0
    st.tokens += v.tokens || 0
    st.cost += v.cost || 0
    st.activeMs += v.activeMs || 0
    st.edits += v.edits || 0
    st.agents += v.agents || 0
    for (const [h, n] of Object.entries(v.hours || {})) {
      const i = Number(h)
      if (Number.isInteger(i) && i >= 0 && i < 24) st.hours24[i] += num(n)
    }
    for (const [m, u] of Object.entries(v.models || {})) {
      const acc = models.get(m) || { tokens: 0, cost: 0 }
      acc.tokens += num(u?.tokens); acc.cost += num(u?.cost)
      models.set(m, acc)
    }
    if (!v.messages) continue
    st.activeDays++
    st.byDay[d] = v.messages
    st.weekdays[new Date(d + 'T12:00:00Z').getUTCDay()] += v.messages
    if (!st.since) st.since = d
    st.last = d
    if (v.messages > biggest.messages) biggest = { day: d, messages: v.messages }
  }
  st.biggest = biggest
  st.streak = longestStreak(Object.keys(st.byDay))
  st.peakHour = peakHour(st.hours24)
  st.peakWeekday = st.messages ? st.weekdays.indexOf(Math.max(...st.weekdays)) : -1

  const totalTok = [...models.values()].reduce((n, m) => n + m.tokens, 0)
  st.models = [...models.entries()]
    .map(([id, v]) => ({ id, name: prettyModel(id), claude: isClaudeModel(id), tokens: v.tokens, cost: v.cost,
      share: totalTok ? v.tokens / totalTok : 0 }))
    .filter(m => m.tokens > 0)
    .sort((a, b) => b.tokens - a.tokens)
  st.bothTools = bothTools(st.claudeChats, st.codexChats)

  // the chats themselves: the first one this year, the longest, and where the work was
  let first = null, longest = null
  const projects = new Map()
  for (const s of sessions) {
    // tokens and messages from this year only: a chat that ran on from last year is not ranked on last year's
    let tokens = 0, messages = 0
    for (const [d, b] of Object.entries(s.days || {})) {
      if (b && d.startsWith(prefix)) { tokens += num(b.tokens); messages += num(b.messages) }
    }
    const started = !!s.firstTs && dayOf(s.firstTs).startsWith(prefix)
    // a chat that ran on from last year counts on this year's messages, also when none of them carried tokens
    if (!tokens && !messages && !started) continue
    const name = projectName(s.cwd)
    projects.set(name, (projects.get(name) || 0) + tokens)
    const pick = { id: s.id, title: s.title || '(untitled)', firstTs: s.firstTs || 0, messages }
    if (started && (!first || s.firstTs < first.firstTs)) first = pick
    if (!longest || pick.messages > longest.messages) longest = pick
  }
  st.first = first
  st.longest = longest && longest.messages > 0 ? longest : null
  st.topProject = [...projects.entries()].filter(p => p[1] > 0).sort((a, b) => b[1] - a[1])[0]?.[0] || ''
  st.type = coderType(st)
  return st
}

/** How tall the year's tokens would stand printed: ~0.75 words a token, 500 words a page, 0.1 mm a sheet. */
const paperMetres = tokens => tokens * 0.75 / 500 * 1e-4

module.exports = { rewindSeason, rewindYear, playYear, chatDays, sumDays, dayTotals, mergeLedger, readLedger, keepLedger, dropLedger,
  longestStreak, peakHour, bothTools, coderType, rewindStats, paperMetres }
