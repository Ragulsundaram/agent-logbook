// Rewind: the year's numbers as a short run of slides, then a card to share.
// Everything shown comes from the host's figures; chat titles appear on one
// private slide only and are always escaped. The share card is drawn on a canvas
// so the picture carries numbers only.
const vs = acquireVsCodeApi()
const send = m => vs.postMessage(m)
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const app = document.getElementById('app')
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches

const W = 1232, H = 713          // the stage every slide is laid out on
const fmt = n => Math.round(n).toLocaleString('en-US')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAYS_LONG = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']
// day keys are dates (YYYY-MM-DD), read as dates rather than moments
const ymd = d => { const [y, m, dd] = String(d).split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)) }
const shortDate = d => { const t = ymd(d); return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}` }
const longDate = d => { const t = ymd(d); return `${WEEKDAYS[t.getUTCDay()]} ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}` }
const hourWord = h => (h % 12 === 0 ? 12 : h % 12)
const ampm = h => (h < 12 ? 'am' : 'pm')
const hourShort = h => (h === 0 ? '12a' : h < 12 ? h + 'a' : h === 12 ? '12p' : (h - 12) + 'p')

/** A large count as a number and a word: 15.2 billion, 320 million, 4,210. */
function bigCount (n) {
  // from 999.95 million up it would round to "1,000.0 million"
  if (n >= 999.95e6) return [n / 1e9, 1, 'billion']
  if (n >= 1e6) return [n / 1e6, 1, 'million']
  return [n, 0, '']
}

// ---------- Logos (official marks, paths in marks.js) ----------
const claude = (s = 22, col = '#D97757') => `<svg width="${s}" height="${s}" viewBox="0 0 100 100" fill="${col}" aria-hidden="true"><path d="${CLAUDE_PATH}"/></svg>`
const openai = (s = 22, col = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="${col}" fill-rule="evenodd" aria-hidden="true"><path d="${OPENAI_PATH}"/></svg>`
const markFor = (claudeModel, s, col) => (claudeModel ? claude(s) : openai(s, col))

// ---------- Icons: 2px stroke, shown inside a solid clay chip ----------
const ic = (p, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`
const I = {
  chat: s => ic('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>', s),
  clock: s => ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', s),
  agents: s => ic('<rect x="9" y="2.5" width="6" height="5" rx="1.2"/><rect x="2.5" y="16.5" width="6" height="5" rx="1.2"/><rect x="15.5" y="16.5" width="6" height="5" rx="1.2"/><path d="M12 7.5v4.5M5.5 16.5V12h13v4.5"/>', s),
  text: s => ic('<path d="M4 7V5h16v2M9 19h6M12 5v14"/>', s),
  sun: s => ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', s),
  moon: s => ic('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>', s),
  flame: s => ic('<path d="M12 22c-4.4 0-7-2.8-7-6.5 0-4 3.5-6 4-10 2.6 1.6 4.2 3.8 4.2 6 1.1-1 1.6-2.3 1.6-3.7C17.3 9.5 19 12.3 19 15.5c0 3.7-2.6 6.5-7 6.5z"/>', s),
  edit: s => ic('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', s),
  msg: s => ic('<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>', s),
  cal: s => ic('<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 10h18M8 2.5v4M16 2.5v4"/>', s),
  cpu: s => ic('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>', s),
  split: s => ic('<path d="M12 3v18"/><rect x="3" y="7" width="6" height="10" rx="1.5"/><rect x="15" y="4" width="6" height="16" rx="1.5"/>', s),
  lock: s => ic('<rect x="4.5" y="11" width="15" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>', s),
  book: s => ic('<path d="M4 19.5V5a2.5 2.5 0 0 1 2.5-2.5H20v17H6.5A2.5 2.5 0 0 0 4 22"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>', s),
  coin: s => ic('<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.5-.6-3-1.6M12 6v2M12 16.5v1.5"/>', s),
  memory: s => ic('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>', s),
  copy: s => ic('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>', s),
  down: s => ic('<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>', s),
  replay: s => ic('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>', s),
  check: s => ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>', s),
  shield: s => ic('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>', s),
  laptop: s => ic('<rect x="4" y="4" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>', s),
  x: s => ic('<path d="M6 6l12 12M18 6L6 18"/>', s),
  pause: s => ic('<path d="M9 5v14M15 5v14"/>', s),
  play: s => ic('<path d="M7 4.5l12 7.5-12 7.5z" fill="currentColor"/>', s),
  skip: s => ic('<path d="M6 5l9 7-9 7zM18 5v14"/>', s),
  baton: s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 20L18 5"/><circle cx="5.5" cy="19.5" r="1.7" fill="currentColor"/><path d="M15 3.5c1.5.3 2.6.9 3.5 2M19.5 8c.4 1.2.3 2.4-.2 3.5" opacity=".6"/></svg>`,
}
const chip = (icon, s = 22) => `<span class="chip">${icon(s)}</span>`

// What each kind of coder is called, the glyph on its slide, and how it reads on the card
const TYPES = {
  conductor: ['The Conductor', I.baton],
  owl: ['The Night Owl', I.moon],
  lark: ['The Early Bird', I.sun],
  marathoner: ['The Marathoner', I.flame],
  diver: ['The Deep Diver', I.book],
  steady: ['The Steady Hand', I.check],
}
const typeOf = d => (Object.hasOwn(TYPES, d.type) ? TYPES[d.type] : TYPES.steady)

// ---------- Visual builders ----------
// square cells 10px apart: with many rows they get smaller, so the grid stays 460px tall at most and
// clear of the footer under it
const squares = (n, cols, total) => {
  const rows = Math.max(1, Math.ceil(total / cols))
  const most = Math.floor((460 - (rows - 1) * 10) / rows * cols + (cols - 1) * 10)
  return `<div class="sq" style="grid-template-columns:repeat(${esc(cols)},1fr);max-width:${esc(most)}px">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? '' : 'e'}" style="--i:${i}"></i>`).join('')}</div>`
}
// Landmark icons, both drawn by hand for Agent Logbook with one shared line weight
const BURJ_H = 70, LINE = 1.6 * BURJ_H / 64 // Burj bars are 1.6 units in a 64-unit-tall box -> 1.75 px on screen
// Eiffel Tower: drawn in a 30 x 46 box at 1:1 pixels, so its stroke matches the Burj bars exactly
// Diagonals anti-alias lighter than the Burj's upright bars, so legs get a touch more width; platforms are solid slabs like the Burj podium
const eiffel = () => `<svg width="34" height="54" viewBox="0 0 34 54" fill="none" stroke="currentColor" stroke-width="${(LINE * 1.15).toFixed(2)}" stroke-linecap="butt" stroke-linejoin="round">
  <path d="M17 1v9"/>
  <path d="M15.6 10C15.2 22 12.5 36 3.5 52.5M18.4 10c.4 12 3.1 26 12.1 42.5"/>
  <path d="M16.6 10c-.2 9-1.2 16-3 23.5M17.4 10c.2 9 1.2 16 3 23.5"/>
  <path d="M9.5 52.5Q17 39 24.5 52.5"/>
  <g fill="currentColor" stroke="none"><rect x="14.2" y="8.4" width="5.6" height="2"/><rect x="12.2" y="23.4" width="9.6" height="2"/><rect x="7.6" y="33.6" width="18.8" height="2.2"/></g></svg>`
// Burj Khalifa: drawn for Agent Logbook (stepped setback bars, spire, podium)
const burj = h => `<svg width="${Math.round(h * 40 / 64)}" height="${h}" viewBox="0 0 40 64" fill="currentColor">
  <rect x="19.4" y="1" width="1.2" height="12" rx=".4"/>
  <rect x="19.2" y="12" width="1.6" height="46"/>
  <rect x="16.8" y="20" width="1.6" height="38"/><rect x="21.6" y="16" width="1.6" height="42"/>
  <rect x="14.4" y="30" width="1.6" height="28"/><rect x="24" y="26" width="1.6" height="32"/>
  <rect x="12" y="41" width="1.6" height="17"/><rect x="26.4" y="45" width="1.6" height="13"/>
  <rect x="9" y="56.4" width="3" height="1.6"/><rect x="28" y="56.4" width="3" height="1.6"/>
  <rect x="8" y="58.6" width="24" height="2"/><rect x="5" y="61.4" width="30" height="2.2"/></svg>`

/** A height in metres as words: 2.3 km, 640 m, 35 cm. */
function heightWords (m) {
  if (m >= 1000) return `${(m / 1000).toFixed(1)} km`
  if (m >= 1) return `${fmt(m)} m`
  return `${Math.max(1, Math.round(m * 100))} cm`
}
/** How the stack compares with the landmarks, for the chart's key. */
function landmarkWords (m) {
  const r = m / 828
  if (r >= 1) {
    const k = Math.floor(r)
    if (r - k >= 0.75) return `almost ${k + 1} Burj Khalifas`
    return k === 1 ? 'taller than the Burj Khalifa' : `over ${k} Burj Khalifas`
  }
  if (m >= 330) return 'taller than the Eiffel Tower'
  // just short of the tower is never rounded up to all of it
  const p = Math.min(99, Math.round(m / 330 * 100))
  return p >= 1 ? `${p}% of the Eiffel Tower` : 'not yet 1% of the Eiffel Tower'
}
function tall (m) {
  const items = [['Eiffel Tower', 330, eiffel()], ['Burj Khalifa', 828, burj(BURJ_H)], ['Your stack', m, claude(40)]]
  const top = Math.max(m, 828)
  return `<div class="tall">${items.map(([, h, icon]) => `<div><span class="lm" aria-hidden="true">${icon}</span><b>${esc(heightWords(h))}</b><i style="height:${esc(Math.max(0.5, h / top * 74))}%"></i></div>`).join('')}</div>
    <div class="tall-x">${items.map(([n]) => `<span>${n}</span>`).join('')}</div>`
}
function tree () {
  let out = '', i = 0; const cx = 290, cy = 220
  const ring = (r, n, off) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2 + off; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] })
  const r1 = ring(95, 6, 0), r2 = ring(200, 24, 0.1)
  r1.forEach(([x, y]) => { out += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="currentColor" stroke-opacity=".3" stroke-width="2" style="--i:${i++}"/>` })
  r2.forEach(([x, y], k) => { const [px, py] = r1[Math.floor(k / 24 * 6)]; out += `<line x1="${px}" y1="${py}" x2="${x}" y2="${y}" stroke="currentColor" stroke-opacity=".22" stroke-width="1.5" style="--i:${i++}"/>` })
  r2.forEach(([x, y]) => { out += `<circle class="n" cx="${x}" cy="${y}" r="8" fill="currentColor" style="--i:${i++}"/>` })
  r1.forEach(([x, y]) => { out += `<circle class="n" cx="${x}" cy="${y}" r="13" fill="currentColor" style="--i:${i++}"/>` })
  out += `<circle cx="${cx}" cy="${cy}" r="36" fill="#D97757"/><g transform="translate(${cx - 20} ${cy - 20})">${claude(40, '#141413')}</g>`
  return `<div class="tree"><svg width="580" height="440" viewBox="0 0 580 440" aria-hidden="true">${out}</svg></div>`
}
function hourBars (d) {
  const mx = Math.max(1, ...d.hours24)
  return `<div class="bars">${d.hours24.map((v, h) => `<i class="${h === d.peakHour ? 'pk' : ''}" data-l="${hourWord(h)} ${ampm(h)} &middot; ${esc(fmt(v))} msgs" style="--i:${h};height:${esc(Math.max(1, v / mx * 88))}%"></i>`).join('')}</div>
  <div class="bx">${d.hours24.map((_, h) => `<span>${h % 3 === 0 ? hourShort(h) : ''}</span>`).join('')}</div>`
}
/** Every day from the first active one to the last, week by week, brighter for more messages. */
function calendar (d) {
  const from = ymd(d.since), to = ymd(d.last)
  const start = new Date(from); start.setUTCDate(start.getUTCDate() - start.getUTCDay())   // back to Sunday
  const weeks = Math.max(1, Math.ceil(((to - start) / 864e5 + 1) / 7))
  const unit = Math.min(19, Math.floor(672 / weeks))
  const gap = unit >= 15 ? 4 : unit >= 9 ? 3 : 2
  const vals = Object.values(d.byDay).sort((a, b) => a - b)
  const q = p => vals[Math.min(vals.length - 1, Math.floor(vals.length * p))] || 0
  const t1 = q(1 / 3), t2 = q(2 / 3)
  const st = d.streak.days > 1 ? [d.streak.from, d.streak.to] : null
  let out = '', i = 0
  const mon = []
  for (let c = 0; c < weeks; c++) {
    let label = ''
    for (let r = 0; r < 7; r++) {
      const day = new Date(start.getTime() + (c * 7 + r) * 864e5)
      const key = day.toISOString().slice(0, 10)
      if (day >= from && day <= to && (day.getUTCDate() === 1 || (c === 0 && !label))) label = MONTHS[day.getUTCMonth()]
      if (day < from || day > to) { out += '<i class="x"></i>'; continue }
      const n = d.byDay[key] || 0
      let cls = !n ? '' : n <= t1 ? 'l1' : n <= t2 ? 'l2' : 'l3'
      if (st && key >= st[0] && key <= st[1]) cls = 'st'
      if (key === d.biggest.day) cls = 'top'
      out += `<i class="${cls}" style="--i:${i++}"></i>`
    }
    mon.push(label)
  }
  // the first column names its month only when the next month does not start right after it
  const labels = mon.map((m, c) => (c === 0 && mon[1] ? '' : m))
  const vars = `--cell:${unit - gap}px;--gap:${gap}px`
  return `<div class="mon" style="${vars}">${labels.map(m => `<span>${m}</span>`).join('')}</div><div class="cal" style="${vars}">${out}</div>`
}

// ---------- Slides ----------
let D = null, SLIDES = [], CUR = 0, STORY = 0
// markup around a figure: the figure itself is text, escaped like any other
const count = (n, dec = 0) => `<span data-to="${esc(Number(n) || 0)}" data-dec="${esc(dec)}">${esc(dec ? Number(n).toFixed(dec) : fmt(n))}</span>`
// a long figure steps down in size so it stays in its column ("$10,676" fits, "$120,400" would not)
const numStyle = shown => { const n = String(shown).length; return n <= 7 ? '' : ` style="font-size:${n === 8 ? 124 : 104}px"` }
const tb = (icon, title, num, ctx, def, shown = '') => `
  <div><div class="ttl rise">${chip(icon)}<h2>${title}</h2></div>
    <div class="num rise d1"${numStyle(shown)}>${num}</div>
    <div class="ctx rise d2">${ctx}</div>
    ${def ? `<div class="def rise d3">${def}</div>` : ''}</div>`
const lockNote = t => `<span class="lk">${I.lock(14)} ${t}</span>`

function frame (cls, body, foot = '', opts = {}) {
  const all = opts.final
  const prog = Array.from({ length: STORY }, (_, k) => `<i class="${all || k < CUR ? 'd' : k === CUR ? 'c' : ''}"></i>`).join('')
  const ctl = all ? `<button data-act="close" aria-label="Close Rewind">${I.x(16)}</button>`
    : `<button data-act="pause" aria-label="${paused ? 'Play' : 'Pause'}">${paused ? I.play(16) : I.pause(16)}</button><button data-act="skip" aria-label="Skip to the share card">${I.skip(16)}</button><button data-act="close" aria-label="Close Rewind">${I.x(16)}</button>`
  return `<div class="slide ${cls}">
    <div class="hdr"><span class="wm">${claude(14)} Rewind ${esc(D.year)}</span><div class="prog">${prog}</div><span class="ctl">${ctl}</span></div>
    ${body}
    <div class="ft"><span>${foot}</span>${CUR < SLIDES.length - 1 ? '<span class="nx">Click or <kbd>&rarr;</kbd> for next</span>' : '<span></span>'}</div>
  </div>`
}

/**
 * Which slides this year has: one with nothing to show is left out rather than
 * shown with a zero. Each keeps the background it was designed on, so two of
 * the same colour can meet when one between them is left out.
 */
function plan (d) {
  const list = []
  // a year with no day of messages has no start date, streak or busiest day to show
  const empty = !d.activeDays
  if (empty) { list.push({ kind: 'empty', cls: 's-ink', final: true }); return list }
  list.push({ kind: 'opener', cls: 's-ink' })
  list.push({ kind: 'chats', cls: 's-oat' })
  if (d.activeMs > 0) list.push({ kind: 'hours', cls: 's-ink' })
  if (d.tokens > 0) list.push({ kind: 'tokens', cls: 's-oat' })
  if (d.agents > 0) list.push({ kind: 'agents', cls: 's-ink' })
  if (d.peakHour >= 0) list.push({ kind: 'hour', cls: 's-oat' })
  if (d.activeDays > 0) list.push({ kind: 'streak', cls: 's-ink' })
  if (d.models.length) list.push({ kind: 'models', cls: 's-oat' })
  if (d.bothTools) list.push({ kind: 'tools', cls: 's-ink' })
  if (d.first || d.longest) list.push({ kind: 'memory', cls: 's-oat' })
  if (d.cost > 0) list.push({ kind: 'value', cls: 's-ink' })
  list.push({ kind: 'type', cls: 's-oat' })
  list.push({ kind: 'share', cls: 's-ink', final: true })
  if (!d.kept && !d.asked) list.push({ kind: 'keep', cls: 's-oat', final: true })
  return list
}

const shareWords = p => (p >= 0.995 ? 'all' : p >= 0.75 ? 'most' : p >= 0.5 ? 'more than half' : p >= 0.25 ? 'more than a quarter' : `${Math.max(1, Math.round(p * 100))}%`)
const pctText = p => (p >= 0.995 ? '100%' : p < 0.005 ? '<1%' : Math.round(p * 100) + '%')

function slideHtml (s) {
  const d = D
  const hours = d.activeMs / 3.6e6
  switch (s.kind) {
    case 'empty':
      return frame(s.cls, `<div class="body1">
        <div class="ttl rise" style="gap:12px">${claude(30)}<h2 style="margin-left:6px">Claude Code &amp; Codex</h2></div>
        <div class="num rise d1" style="font-size:270px;margin:18px 0 8px">${esc(d.year)}</div>
        <div class="ctx rise d2" style="font-size:34px">Nothing to <em>rewind</em> yet.</div>
        <div class="def rise d3" style="font-size:15px">No Claude Code or Codex chats from ${esc(d.year)} are on this computer.</div></div>`,
      `<span class="lk">${I.laptop(14)} read on your computer, nothing uploaded</span>`, s)
    case 'opener':
      return frame(s.cls, `<div class="body1">
        <div class="ttl rise" style="gap:12px">${claude(30)}<span style="color:var(--mute);font:500 20px var(--sans)">+</span><span style="color:var(--paper);display:flex">${openai(28)}</span><h2 style="margin-left:6px">Claude Code &amp; Codex</h2></div>
        <div class="num rise d1" style="font-size:270px;margin:18px 0 8px">${esc(d.year)}</div>
        <div class="ctx rise d2" style="font-size:34px">Your year, <em>rewound.</em></div>
        <div class="def rise d3" style="font-size:15px">since ${esc(shortDate(d.since))} &middot; ${esc(fmt(d.activeDays))} active ${d.activeDays === 1 ? 'day' : 'days'} on this computer</div></div>`,
      `<span class="lk">${I.laptop(14)} read on your computer, nothing uploaded</span>`, s)
    case 'chats': {
      const perDay = d.activeDays ? d.chats / d.activeDays : 0
      // "one every 1 days" reads wrong: from there on it is so many a day
      const every = perDay ? Math.round(1 / perDay) : 0
      const pace = !d.chats ? 'All of it in older chats.'
        : `That is <em>${esc(every <= 1 ? perDay.toFixed(1) + ' a day' : `one every ${fmt(every)} days`)}.</em>`
      return frame(s.cls, `<div class="body2">
        ${tb(I.chat, 'Chats you started', count(d.chats), pace, `Chats you opened in Claude Code${d.codexChats ? ' or Codex' : ''}. Agent threads are counted separately.`, fmt(d.chats))}
        <div class="tiles">
          <div class="tile">${chip(I.msg)}<span class="l">Messages<small>sent and received</small></span><b>${count(d.messages)}</b></div>
          <div class="tile">${chip(I.edit)}<span class="l">File edits<small>made by your agents</small></span><b>${count(d.edits)}</b></div>
          <div class="tile">${chip(I.cal)}<span class="l">Active days<small>days with at least one chat</small></span><b>${count(d.activeDays)}</b></div>
        </div></div>`, '', s)
    }
    case 'hours': {
      // full workdays only: four hours is not one
      const workdays = Math.floor(hours / 8)
      // one square a workday, up to 100; a longer year gets bigger squares, and the key says so
      const per = Math.max(1, Math.ceil(workdays / 100))
      const n = Math.round(workdays / per)
      const num = hours >= 10 ? count(Math.round(hours)) : count(hours, 1)
      return frame(s.cls, `<div class="body2">
        ${tb(I.clock, 'Hours with agents', `${num}<small>hours</small>`, workdays >= 1 ? `That is <em>${esc(fmt(workdays))} full ${workdays === 1 ? 'workday' : 'workdays'}.</em>` : 'That is <em>under one workday.</em>', 'Time a chat was actively working. Idle gaps are not counted.')}
        <div class="vis"><div class="vcap"><span>Your hours, as 8-hour workdays</span></div>
          ${squares(n, 10, Math.max(n, 1))}
          <div class="vleg"><span><i class="sw2" style="background:var(--clay)"></i>1 square = ${per === 1 ? '1 workday (8 hours)' : esc(`${per} workdays (${per * 8} hours)`)}</span></div></div></div>`, '', s)
    }
    case 'tokens': {
      const [v, dec, word] = bigCount(d.tokens)
      return frame(s.cls, `<div class="body2">
        ${tb(I.text, 'Tokens read and written', `${count(v, dec)}${word ? `<small>${word}</small>` : ''}`, `Printed, a stack <em>${esc(heightWords(d.paperM))} tall.</em>`, 'Every word your agents read or wrote. Printed at 500 words a page, 0.1 mm per sheet.')}
        <div class="vis"><div class="vcap"><span>Your tokens as a stack of paper, by height</span></div>${tall(d.paperM)}
          <div class="vleg"><span><i class="sw2" style="background:var(--clay)"></i>${esc(landmarkWords(d.paperM))}</span></div></div></div>`, '', s)
    }
    case 'agents': {
      const per = d.chats ? d.agents / d.chats : 0
      const every = per ? Math.round(1 / per) : 0
      const ctx = !d.chats ? 'Started from older chats.'
        : per >= 1 || every <= 1 ? `<em>${esc(per.toFixed(1))} helpers</em> for every chat.` : `<em>One helper</em> for every ${esc(fmt(every))} chats.`
      return frame(s.cls, `<div class="body2">
        ${tb(I.agents, 'Agents your chats started', count(d.agents), ctx, 'Sub-agents a chat launched to research, test or build in parallel.', fmt(d.agents))}
        <div class="vis" style="align-items:center">${tree()}
          <div class="vleg"><span><i class="sw2" style="background:var(--clay);border-radius:50%"></i>one chat</span><span><i class="sw2" style="background:var(--paper);border-radius:50%"></i>the agents it started</span></div></div></div>`, '', s)
    }
    case 'hour':
      return frame(s.cls, `<div class="body2" style="grid-template-columns:380px 1fr">
        ${tb(I.sun, 'Your busiest hour', `${esc(hourWord(d.peakHour))}<small>${esc(ampm(d.peakHour))}</small>`, d.peakWeekday >= 0 ? `Mostly on <em>${esc(WEEKDAYS_LONG[d.peakWeekday])}.</em>` : '', 'When your chats were busiest, in your local time.')}
        <div class="vis"><div class="vcap"><span>Messages, by hour of day</span><span>all of ${esc(d.year)}</span></div>${hourBars(d)}</div></div>`, '', s)
    case 'streak': {
      const days = d.streak.days
      return frame(s.cls, `<div class="body2" style="grid-template-columns:400px 1fr">
        ${tb(I.flame, 'Longest streak', `${count(days)}<small>${days === 1 ? 'day' : 'days'}</small>`, `Biggest day: <em>${esc(longDate(d.biggest.day))}</em>`, `${esc(fmt(d.biggest.messages))} ${d.biggest.messages === 1 ? 'message' : 'messages'} that day.`)}
        <div class="vis"><div class="vcap"><span>Every day of your year</span><span>brighter = more messages</span></div>${calendar(d)}
          <div class="vleg">${days > 1 ? `<span><i class="sw2" style="background:var(--clay)"></i>${esc(fmt(days))}-day streak</span>` : ''}<span><i class="sw2" style="background:var(--clay);box-shadow:0 0 0 2px var(--ink),0 0 0 3px var(--clay)"></i>biggest day</span><span><i class="sw2" style="background:var(--soft)"></i>no chats</span></div></div></div>`, '', s)
    }
    case 'models': {
      const top = d.models[0]
      const rows = d.models.slice(0, 6)
      const size = top.name.length > 14 ? 56 : top.name.length > 9 ? 70 : 84
      return frame(s.cls, `<div class="body2">
        ${tb(I.cpu, 'Your top model', `<span style="display:inline-flex;gap:16px;align-items:center;font-size:${size}px;white-space:nowrap">${top.claude ? claude(76) : openai(70)}${esc(top.name)}</span>`, `Ran <em>${esc(shareWords(top.share))}</em> of your work.`, 'Share of all tokens, by model.')}
        <div class="vis"><div class="vcap"><span>Share of tokens, by model</span></div>
          ${rows.map((m, i) => `<div class="mrow ${i === 0 ? 'top' : ''}">${markFor(m.claude, 24)}<span class="nm" title="${esc(m.name)}">${esc(m.name)}</span><span class="tr"><i style="--i:${i};width:${esc(m.share / top.share * 100)}%"></i></span><span class="v">${esc(pctText(m.share))}</span></div>`).join('')}</div></div>`, '', s)
    }
    case 'tools':
      return frame(s.cls, `<div class="body1">
        <div class="ttl rise">${chip(I.split)}<h2>Claude Code or Codex?</h2></div>
        <div class="vs" style="margin-top:30px">
          <div>${claude(64)}<b>${count(d.claudeChats)}</b><span class="lb">Claude Code chats</span></div>
          <div><span style="color:var(--paper);display:flex">${openai(60)}</span><b>${count(d.codexChats)}</b><span class="lb">Codex chats</span></div></div>
        <div class="meter"><i style="flex:${esc(Number(d.claudeChats) || 0)};background:var(--clay)"></i><i style="flex:${esc(Number(d.codexChats) || 0)};background:var(--paper)"></i></div>
        <div class="def">Split of the chats you started in each tool.</div></div>`, '', s)
    case 'memory': {
      const card = (k, sub, c) => `<div><span class="k">${k}</span><span class="d">${esc(sub)}</span><span class="t">${esc(c.title)}</span><button class="o" data-open="${esc(c.id)}">Open chat</button></div>`
      // the same UTC date the year's days are counted by, so a first chat is never dated the year before
      const firstDay = c => longDate(new Date(c.firstTs).toISOString().slice(0, 10))
      return frame(s.cls, `<div class="body1">
        <div class="ttl rise">${chip(I.memory)}<h2>${d.first && d.longest ? 'Two chats from your year' : 'A chat from your year'}</h2></div>
        <div class="mem" style="margin-top:30px">
          ${d.first ? card('Your first chat', firstDay(d.first), d.first) : ''}
          ${d.longest ? card('Your longest chat', `${fmt(d.longest.messages)} messages`, d.longest) : ''}
        </div></div>`, lockNote('only you see this, it never goes on the share card'), s)
    }
    case 'value': {
      const priced = d.models.filter(m => m.cost > 0).sort((a, b) => b.cost - a.cost)
      const rows = priced.slice(0, 4).map(m => [m.name, m.cost, m.claude])
      const rest = priced.slice(4).reduce((n, m) => n + m.cost, 0)
      if (rest > 0) rows.push(['Others', rest, true])
      const mx = Math.max(1, ...rows.map(r => r[1]))
      const def = d.codexChats ? 'Claude chats only. Codex does not report prices.' : 'Claude chats, at Anthropic\'s list prices.'
      return frame(s.cls, `<div class="body2">
        ${tb(I.coin, 'What your year was worth', `$${count(d.cost)}`, d.plan ? 'At API prices. <em>Your plan covered it.</em>' : 'At API <em>list prices.</em>', def, '$' + fmt(d.cost))}
        <div class="vis"><div class="vcap"><span>Value at API prices, by model</span></div>
          ${rows.map(([m, v, c], i) => `<div class="mrow ${i === 0 ? 'top' : ''}" style="grid-template-columns:28px 130px 1fr 80px">${markFor(c, 24)}<span class="nm" title="${esc(m)}">${esc(m)}</span><span class="tr"><i style="--i:${i};width:${esc(v / mx * 100)}%"></i></span><span class="v">$${esc(fmt(v))}</span></div>`).join('')}</div></div>`,
      lockNote('off the share card unless you turn it on'), s)
    }
    case 'type': {
      const [name, glyph] = typeOf(d)
      const per = d.chats ? d.agents / d.chats : 0
      const why = []
      if (d.agents) why.push([I.agents, per >= 1 ? `You start <b>${esc(per.toFixed(1))} agents</b> per chat` : `Your chats started <b>${esc(fmt(d.agents))} ${d.agents === 1 ? 'agent' : 'agents'}</b>`])
      if (d.streak.days > 1) why.push([I.flame, `You kept a <b>${esc(fmt(d.streak.days))}-day</b> streak`])
      if (d.peakHour >= 0) why.push([I.sun, `You peak at <b>${esc(hourWord(d.peakHour))} ${esc(ampm(d.peakHour))}</b>, ${d.peakWeekday === 0 || d.peakWeekday === 6 ? 'at weekends' : 'on weekdays'}`])
      if (why.length < 3) why.push([I.chat, `You started <b>${esc(fmt(d.chats))} ${d.chats === 1 ? 'chat' : 'chats'}</b>`])
      return frame(s.cls, `<div class="typ">
        <div class="glyph rise">${glyph(150)}</div>
        <div><div class="ttl rise d1"><h2 style="font-size:24px;color:var(--mute)">Your ${esc(d.year)} type</h2></div>
          <div class="tn rise d1">${name}</div>
          <div class="why">${why.slice(0, 3).map(([icon, t]) => `<div>${chip(icon, 20)}<span>${t}</span></div>`).join('')}</div></div></div>`, '', s)
    }
    case 'share':
      return frame(s.cls, `<div class="body1"><div class="shw">
        <div class="pv"><img id="cardimg" alt="Your Rewind card"></div>
        <div class="shs"><h2>Share your year</h2><p>never titles or prompts &middot; you pick the rest</p>
          <div class="seg" role="group" aria-label="Card shape"><button data-shape="post" aria-pressed="${OPTS.shape === 'post'}">Post</button><button data-shape="story" aria-pressed="${OPTS.shape === 'story'}">Story</button></div>
          <div class="sb"><button data-act="copy">${I.copy(16)} Copy image</button><button data-act="save">${I.down(16)} Save PNG</button><button data-act="replay">${I.replay(16)} Replay</button></div>
          <div class="tg">
            <button role="switch" data-opt="value" aria-checked="${OPTS.value}"${d.cost > 0 ? '' : ' disabled'}><span class="sw"></span>Value at API prices</button>
            <button role="switch" data-opt="model" aria-checked="${OPTS.model}"${d.models.length ? '' : ' disabled'}><span class="sw"></span>Top model</button>
            <button role="switch" data-opt="project" aria-checked="${OPTS.project}"${d.topProject ? '' : ' disabled'}><span class="sw"></span>Top project</button>
          </div></div>
      </div></div>`, 'nothing is posted for you', s)
    case 'keep': {
      const short = d.since > `${d.year}-01-07`
      return frame(s.cls, `<div class="body1 opt"><div style="max-width:780px">
        <div class="ttl rise">${chip(I.cal)}<h2>Want the whole of ${esc(d.year + 1)}?</h2></div>
        <div class="ctx rise d1" style="margin-top:16px">${short ? `Your history only went back to <em>${esc(shortDate(d.since))}</em>, because Claude Code clears old chats.` : 'Claude Code clears chats <em>after 30 days</em> unless you change its settings.'}</div>
        <div class="list">
          <div>${chip(I.check, 20)}<span>Keep daily totals: tokens, chats, hours, models</span></div>
          <div>${chip(I.lock, 20)}<span>Never prompts, titles, files or projects</span></div>
          <div>${chip(I.shield, 20)}<span>Stays on this computer. Clear it any time.</span></div>
        </div>
        <div class="ch rise d3" id="keepch" aria-live="polite">${keptWords(d.choice) ? `<span class="done">${esc(keptWords(d.choice))}</span>` : '<button data-act="keep">Keep yearly totals</button><button data-act="nokeep">No thanks</button>'}</div>
      </div></div>`, 'turn it off any time in Settings', s)
    }
  }
  return ''
}

const KEPT_WORDS = {
  keep: 'Kept. Daily totals stay on this computer from now on; turn it off any time in Settings.',
  nokeep: 'No totals kept. You can turn this on later in Settings.',
}
const keptWords = c => (Object.hasOwn(KEPT_WORDS, c) ? KEPT_WORDS[c] : '')

// ---------- Player ----------
let timer = 0, left = 0, startedAt = 0, paused = false
const SLIDE_MS = 6000

function fit () {
  const k = Math.min(window.innerWidth / W, window.innerHeight / H, 1.5)
  app.style.setProperty('--k', String(Math.max(0.2, k)))
}

function countUp (root) {
  root.querySelectorAll('[data-to]').forEach(el => {
    const to = +el.dataset.to, dec = +el.dataset.dec, t0 = performance.now(), dur = 450
    const step = now => {
      // a frame's time can be a little before t0, which would count from below zero
      const p = Math.max(0, Math.min(1, (now - t0) / dur)), v = to * (1 - Math.pow(1 - p, 3))
      el.textContent = dec ? v.toFixed(dec) : fmt(v)
      if (p < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}

function arm (ms) {
  clearTimeout(timer)
  // a slide shown while paused starts with its full time when play resumes
  left = ms; startedAt = Date.now()
  // the last story slide stops on the share card; nothing moves on its own with reduced motion
  if (STILL || paused || CUR >= STORY) return
  timer = setTimeout(() => go(1), ms)
}

function show (i) {
  CUR = Math.max(0, Math.min(SLIDES.length - 1, i))
  const s = SLIDES[CUR]
  // a control that had keyboard focus keeps it on the new slide; one the new slide does not
  // have (Skip, on the share card) hands it to the slide's first action, or its first control
  const had = app.contains(document.activeElement)
  const focused = had ? document.activeElement.dataset.act : ''
  app.innerHTML = `<div class="stage${paused ? ' paused' : ''}">${slideHtml(s)}</div>`
  if (had) {
    const same = focused && app.querySelector(`[data-act="${CSS.escape(focused)}"]`)
    ;(same || app.querySelector('.slide > :not(.hdr) button:not(:disabled)') || app.querySelector('.hdr button'))?.focus()
  }
  document.body.classList.toggle('oat', s.cls === 's-oat')
  if (!STILL) countUp(app)
  if (s.kind === 'share') paintCard().catch(() => {})
  arm(SLIDE_MS)
}
const go = n => { if (CUR + n >= 0 && CUR + n < SLIDES.length) show(CUR + n) }
const toShare = () => show(SLIDES.findIndex(s => s.kind === 'share'))

function togglePause () {
  paused = !paused
  app.querySelector('.stage')?.classList.toggle('paused', paused)
  const b = app.querySelector('[data-act="pause"]')
  if (b) { b.innerHTML = paused ? I.play(16) : I.pause(16); b.setAttribute('aria-label', paused ? 'Play' : 'Pause') }
  if (paused) { clearTimeout(timer); left = Math.max(0, left - (Date.now() - startedAt)) } else arm(left || SLIDE_MS)
}

app.addEventListener('click', e => {
  const b = e.target.closest('button')
  if (!b) { go(1); return }
  const act = b.dataset.act
  if (act === 'close') send({ type: 'rewindClose' })
  else if (act === 'pause') togglePause()
  else if (act === 'skip') toShare()
  else if (act === 'replay') show(0)
  else if (act === 'copy') cardData().then(data => send({ type: 'copyImage', data })).catch(() => {})
  else if (act === 'save') cardData().then(data => send({ type: 'saveImage', data, name: `rewind-${D.year}.png`, rewind: true })).catch(() => {})
  else if (act === 'keep' || act === 'nokeep') {
    // the answer comes back from the editor once the choice is saved, and says what is now true
    b.parentElement.querySelectorAll('button').forEach(x => { x.disabled = true })
    send({ type: 'rewindTotals', on: act === 'keep' })
  } else if (b.dataset.open) send({ type: 'rewindOpenChat', id: b.dataset.open })
  else if (b.dataset.shape) { OPTS.shape = b.dataset.shape; refreshShare() } else if (b.dataset.opt) { OPTS[b.dataset.opt] = !OPTS[b.dataset.opt]; refreshShare() }
})
function refreshShare () {
  app.querySelectorAll('[data-shape]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.shape === OPTS.shape)))
  app.querySelectorAll('[data-opt]').forEach(b => b.setAttribute('aria-checked', String(!!OPTS[b.dataset.opt])))
  paintCard().catch(() => {})
}

addEventListener('keydown', e => {
  if (!D || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1) } else if (e.key === 'ArrowLeft') go(-1)
  else if (e.key === 'Escape') send({ type: 'rewindClose' })
})
addEventListener('resize', fit)
// a tab in the background does not move on by itself: the slide starts again when it is back
document.addEventListener('visibilitychange', () => {
  if (!D) return
  if (document.hidden) clearTimeout(timer); else if (!SLIDES[CUR]?.final) show(CUR)
})

// ---------- Share card, drawn on a canvas ----------
const OPTS = { shape: 'post', value: false, model: true, project: false }
const svgImage = (svg, color) => new Promise(resolve => {
  const img = new Image()
  img.onload = () => resolve(img)
  img.onerror = () => resolve(null)
  const src = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/currentColor/g, color)
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src)
})

/** The card's figures, in the order they are laid out. Numbers only, never a title or prompt. */
function cardStats (d, o) {
  const hours = d.activeMs / 3.6e6
  const [v, dec, word] = bigCount(d.tokens)
  const out = [
    [I.chat, fmt(d.chats), 'chats'],
    [I.clock, `${hours >= 10 ? fmt(hours) : hours.toFixed(1)} h`, 'with agents'],
  ]
  if (d.agents) out.push([I.agents, fmt(d.agents), 'agents started'])
  if (d.tokens) out.push([I.text, word ? `${v.toFixed(dec).replace(/\.0$/, '')}${word[0].toUpperCase()}` : fmt(v), 'tokens'])
  if (d.peakHour >= 0) out.push([I.sun, `${hourWord(d.peakHour)} ${ampm(d.peakHour)}`, 'busiest hour'])
  out.push([I.flame, `${d.streak.days} ${d.streak.days === 1 ? 'day' : 'days'}`, 'streak'])
  if (o.value && d.cost > 0) out.push([I.coin, '$' + fmt(d.cost), 'at API prices'])
  if (o.project && d.topProject) out.push([I.book, d.topProject, 'top project'])
  return out
}

let CARD_SEQ = 0
async function drawCard () {
  // the figures and the options as they are now: a toggle flipped while the
  // images and fonts load does not change a card already being drawn
  const d = D, o = { ...OPTS }
  const story = o.shape === 'story'
  // a feed post is 4:5 (1080 x 1350), a story 9:16 (1080 x 1920); both are laid out 440 wide
  const CW = 440, CH = story ? 782 : 550, R = 1080 / 440
  const c = document.createElement('canvas')
  c.width = Math.round(CW * R); c.height = Math.round(CH * R)
  const x = c.getContext('2d')
  x.scale(R, R)
  const SANS = 'ui-sans-serif, -apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif'
  const SERIF = 'ui-serif, "New York", "Iowan Old Style", Georgia, serif'
  const MONO = 'ui-monospace, "SF Mono", Menlo, monospace'
  const INK = '#141413', OAT = '#E2D9C8', PAPER = '#F0EEE6', CLAY = '#D97757'
  const rrect = (px, py, w, h, r) => { x.beginPath(); x.roundRect(px, py, w, h, r) }
  const text = (t, px, py, font, fill, align = 'left', spacing = 0) => {
    x.font = font; x.fillStyle = fill; x.textAlign = align
    x.letterSpacing = spacing + 'px'
    x.fillText(t, px, py)
    const w = x.measureText(t).width
    x.letterSpacing = '0px'; x.textAlign = 'left'
    return w
  }
  const clip = (t, font, max) => {
    x.font = font
    if (x.measureText(t).width <= max) return t
    let s = t
    while (s.length > 1 && x.measureText(s + '…').width > max) s = s.slice(0, -1)
    return s + '…'
  }

  const stats = cardStats(d, o)
  const [typeName, typeGlyph] = typeOf(d)
  const top = d.models[0]
  const imgs = await Promise.all([
    svgImage(typeGlyph(28), CLAY),
    top ? svgImage(top.claude ? claude(14) : openai(14, PAPER), PAPER) : null,
    ...stats.map(([icon]) => svgImage(icon(15), OAT)),
  ])
  // the card is text drawn once: wait for the fonts, or the first draw falls back
  if (document.fonts) await document.fonts.ready
  // a mark from marks.js filled as a path, so it stays sharp at the PNG's size;
  // box is the part of the path's drawing box [left, top, width, height] that fills w x h
  const mark = (path, px, py, w, h, box, fill, rule = 'nonzero') => {
    x.save(); x.translate(px, py); x.scale(w / box[2], h / box[3]); x.translate(-box[0], -box[1])
    x.fillStyle = fill; x.fill(new Path2D(path), rule); x.restore()
  }

  // the card itself: oat, rounded, on nothing - the PNG is the card alone
  x.fillStyle = OAT; rrect(0, 0, CW, CH, 18); x.fill()
  const P = 28

  const yearSize = story ? 96 : 76
  let y = story ? 132 : 88
  const yw = text(String(d.year), P - 2, y, `700 ${yearSize}px ${SANS}`, INK, 'left', -yearSize * 0.055)
  text('rewound', P + yw + 10, y, `italic 400 ${story ? 36 : 30}px ${SERIF}`, '#b4542f')
  y += 22
  x.globalAlpha = 0.6
  text(`my year with AI agents · since ${shortDate(d.since)}`, P, y, `12px ${MONO}`, INK)
  x.globalAlpha = 1

  // the figures, two across, a rule under each row; a post with four rows packs them closer
  const cols = 2
  const rowH = story ? 76 : stats.length > 6 ? 52 : 60
  const gx = (CW - P * 2) / cols
  y += story ? 44 : 20
  const rule = ry => { x.fillStyle = 'rgba(20,20,19,.16)'; x.fillRect(P, ry, CW - P * 2, 1) }
  rule(y)
  stats.forEach(([, val, label], i) => {
    const cx = P + (i % cols) * gx, cy = y + Math.floor(i / cols) * rowH
    if (i % cols === 0) rule(cy + rowH)
    const mid = cy + rowH / 2
    x.fillStyle = INK; x.beginPath(); x.arc(cx + 15, mid, 15, 0, Math.PI * 2); x.fill()
    const im = imgs[2 + i]
    if (im) x.drawImage(im, cx + 7.5, mid - 7.5, 15, 15)
    const tx = cx + 40
    const vf = `700 24px ${SANS}`
    text(clip(val, vf, gx - 52), tx, mid + 3, vf, INK, 'left', -0.5)
    x.globalAlpha = 0.6
    text(label.toUpperCase(), tx, mid + 18, `10.5px ${MONO}`, INK, 'left', 0.5)
    x.globalAlpha = 1
  })
  y += Math.ceil(stats.length / cols) * rowH

  // the footer says what made the card and where to get it: the name over a short line,
  // and the VS Code and Cursor marks centred on the two lines together
  const bs = story ? 21 : 18
  const storeY = CH - (story ? 30 : 24), brandY = storeY - (story ? 20 : 17)
  const brandFont = `700 ${bs}px ${SANS}`
  x.font = brandFont
  const capTop = brandY - x.measureText('A').actualBoundingBoxAscent
  const footTop = capTop - (story ? 20 : 16)
  rule(footTop)
  mark(CLAUDE_PATH, P, (capTop + brandY) / 2 - bs / 2, bs, bs, [0, 0, 100, 100], CLAY)
  text('Agent Logbook', P + bs + 8, brandY, brandFont, INK, 'left', -0.3)
  x.globalAlpha = 0.6
  text('Free & open source extension', P + bs + 8, storeY, `${story ? 11 : 10}px ${MONO}`, INK, 'left', 0.2)
  x.globalAlpha = 1
  // both marks are drawn from their visible edges, so the same height lines up their tops and bottoms
  const ms = story ? 28 : 24, mtop = (capTop + storeY) / 2 - ms / 2
  const VS_BOX = [0, 0, 100, 100], CUR_BOX = [0, 0, 466.73, 532.09]
  const cw = ms * CUR_BOX[2] / CUR_BOX[3], vw = ms * VS_BOX[2] / VS_BOX[3]
  mark(CURSOR_PATH, CW - P - cw, mtop, cw, ms, CUR_BOX, INK)
  mark(VSCODE_PATH, CW - P - cw - 14 - vw, mtop, vw, ms, VS_BOX, INK, 'evenodd')

  // messages by hour, peak in clay, in whatever room is left above the type bar
  const barTop = footTop - 16 - 54
  const sparkH = Math.min(story ? 140 : 48, barTop - 30 - y - 16)
  if (sparkH >= 20 && d.peakHour >= 0) {
    const sy = barTop - 30 - sparkH
    const mx = Math.max(1, ...d.hours24)
    const bw = (CW - P * 2 - 23 * 3) / 24
    d.hours24.forEach((v, h) => {
      const bh = Math.max(sparkH * 0.03, v / mx * sparkH)
      x.fillStyle = h === d.peakHour ? CLAY : 'rgba(20,20,19,.18)'
      rrect(P + h * (bw + 3), sy + sparkH - bh, bw, bh, [2, 2, 0, 0]); x.fill()
    })
    x.globalAlpha = 0.55
    text('12A', P, sy + sparkH + 13, `9.5px ${MONO}`, INK)
    text('messages by hour', CW / 2, sy + sparkH + 13, `9.5px ${MONO}`, INK, 'center')
    text('11P', CW - P, sy + sparkH + 13, `9.5px ${MONO}`, INK, 'right')
    x.globalAlpha = 1
  }

  // the type, and the top model if it is wanted
  x.fillStyle = INK; rrect(P, barTop, CW - P * 2, 54, 12); x.fill()
  if (imgs[0]) x.drawImage(imgs[0], P + 14, barTop + 13, 28, 28)
  text(typeName, P + 52, barTop + 34, `italic 400 22px ${SERIF}`, PAPER)
  if (o.model && top) {
    x.globalAlpha = 0.8
    const mw = text(clip(top.name, `11px ${MONO}`, 120), CW - P - 14, barTop + 31, `11px ${MONO}`, PAPER, 'right', 0.4)
    if (imgs[1]) x.drawImage(imgs[1], CW - P - 14 - mw - 20, barTop + 20, 14, 14)
    x.globalAlpha = 1
  }
  return c.toDataURL('image/png')
}

let LAST_CARD = null
const cardData = () => (LAST_CARD ? Promise.resolve(LAST_CARD) : drawCard())
async function paintCard () {
  const seq = ++CARD_SEQ
  LAST_CARD = null
  const data = await drawCard()
  // a newer toggle may have started another drawing meanwhile: only the newest shows
  if (seq !== CARD_SEQ) return
  LAST_CARD = data
  const img = document.getElementById('cardimg')
  if (!img) return
  img.src = data
  // both fill the preview's height: a post exactly, a story narrower
  img.style.width = (OPTS.shape === 'story' ? Math.round(550 * 440 / 782) : 440) + 'px'
  img.style.height = '550px'
}

// ---------- Bridge ----------
window.addEventListener('message', e => {
  const m = e.data
  if (!m || typeof m.type !== 'string') return
  if (m.type === 'rewind' && m.data) {
    D = m.data
    D.year = Number(D.year) || new Date().getFullYear()
    SLIDES = plan(D)
    STORY = SLIDES.filter(s => !s.final).length
    OPTS.value = false; OPTS.model = D.models.length > 0; OPTS.project = false
    // fresh figures play from the start: a pause, or a card still being drawn from the old ones, does not carry over
    paused = false
    CARD_SEQ++; LAST_CARD = null
    fit()
    show(m.at === 'card' ? Math.max(0, SLIDES.findIndex(s => s.kind === 'share')) : 0)
  } else if (m.type === 'rewindTotals' && D) {
    const ch = document.getElementById('keepch')
    // not saved: both answers stay, to try again
    if (!m.ok) { ch?.querySelectorAll('button').forEach(b => { b.disabled = false }); return }
    D.choice = m.on ? 'keep' : 'nokeep'
    if (!ch) return
    const done = document.createElement('span')
    done.className = 'done'
    done.textContent = keptWords(D.choice)
    ch.replaceChildren(done)
  }
})
send({ type: 'rewindReady' })
