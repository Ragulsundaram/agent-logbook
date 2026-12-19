const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

test('Rovo CLI history stays local to the read-only view', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'logbook-rovo-'))
  t.after(() => fs.rmSync(home, { recursive: true, force: true }))
  const key = process.platform === 'win32' ? 'USERPROFILE' : 'HOME'
  const previous = process.env[key]
  process.env[key] = home
  t.after(() => {
    if (previous === undefined) delete process.env[key]
    else process.env[key] = previous
  })
  const scan = require('../scan')
  assert.equal(scan.HOME, home)
  scan.readOnlyCache()
  assert.deepEqual(scan.rovoSessions(), [])
  const uuid = '1720daf3-6cdc-4b86-a633-37df68ff8596'
  const id = 'rovo:' + uuid
  const root = path.join(home, '.rovo', 'sessions')
  const dir = path.join(root, uuid)
  const file = path.join(dir, 'session_context.json')
  const meta = path.join(dir, 'metadata.json')
  fs.mkdirSync(dir, { recursive: true })
  fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true })
  fs.writeFileSync(meta, JSON.stringify({ title: 'A <test>', workspace_path: path.join(home, 'garden') }))
  const request = { kind: 'request', timestamp: '2026-01-02T03:04:05Z', parts: [
    { part_kind: 'user-prompt', content: 'Injected context' },
    { part_kind: 'user-prompt', content: 'Which flower?' },
    { part_kind: 'tool-return', content: 'Hidden result' },
  ] }
  const response = { kind: 'response', timestamp: '2026-01-02T03:04:08Z', parts: [
    { part_kind: 'thinking', content: 'Hidden thoughts' },
    { part_kind: 'text', content: 'A violet.' },
  ] }
  const ctx = { id: uuid, prompts: ['Which flower?'], message_history: [request, response] }
  const save = data => fs.writeFileSync(file, JSON.stringify(data))
  save(ctx)
  const rows = scan.rovoSessions()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, id)
  assert.equal(rows[0].provider, 'rovo')
  assert.equal(rows[0].title, 'A <test>')
  assert.equal(rows[0].project, 'garden')
  assert.equal(rows[0].messages, 2)
  assert.equal(rows[0].lastTs, Date.parse(response.timestamp))
  assert.ok(!('turns' in rows[0]))
  assert.deepEqual(scan.rovoTranscript(id).turns.map(m => [m.role, m.text]), [
    ['user', 'Which flower?'], ['assistant', 'A violet.'],
  ])

  // The shared index and default search are also used by the MCP server.
  assert.deepEqual(scan.index(), [])
  assert.equal(scan.transcript(id), null)
  assert.equal(scan.search('violet').matches, 0)
  const find = q => scan.search(q, { includeRovo: true })
  assert.equal(find('flower').chats[0].hits[0].role, 'user')
  assert.equal(find('VIOLET').chats[0].id, id)
  assert.equal(find('injected').matches, 0)
  assert.equal(find('hidden').matches, 0)
  assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify(ctx))

  // Replacing the snapshot must replace, not append to, the search results.
  response.parts[1].content = 'A daisy.'
  save(ctx)
  assert.equal(find('violet').matches, 0)
  assert.equal(find('daisy').matches, 1)
  assert.equal(scan.rovoTranscript(uuid), null)
  assert.equal(scan.rovoTranscript('rovo:../' + uuid), null)
  save({ ...ctx, id: 'different' })
  assert.deepEqual(scan.rovoSessions(), [])
  save({ ...ctx, message_history: {} })
  assert.deepEqual(scan.rovoSessions(), [])
  fs.writeFileSync(file, '{')
  assert.equal(find('flower').matches, 0)
  save(ctx)

  // A newer Rovo hit must not take a place in Find a Chat or another source's page.
  const project = path.join(home, '.claude', 'projects', 'garden')
  const codex = path.join(home, '.codex', 'sessions', '2025', '01', '01')
  fs.mkdirSync(project, { recursive: true })
  fs.mkdirSync(codex, { recursive: true })
  const timestamp = '2025-01-01T00:00:00Z'
  fs.writeFileSync(path.join(project, uuid + '.jsonl'), JSON.stringify({
    type: 'user', timestamp, cwd: home, message: { role: 'user', content: 'Yellow flower' },
  }) + '\n')
  const other = '6b736362-441b-432c-8481-2e473b185605'
  fs.writeFileSync(path.join(codex, 'rollout-' + other + '.jsonl'), [
    { type: 'session_meta', timestamp, payload: { id: other, cwd: home } },
    { type: 'response_item', timestamp, payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Red flower' }] } },
  ].map(row => JSON.stringify(row)).join('\n') + '\n')
  assert.equal(scan.index(true).length, 2)
  assert.deepEqual(scan.search('flower').chats.map(c => c.provider).sort(), ['claude', 'codex'])
  fs.utimesSync(file, new Date(response.timestamp), new Date(response.timestamp))
  const first = scan.search('flower', { includeRovo: true, limit: 1 })
  assert.equal(first.chats[0].id, id)
  assert.equal(first.truncated, true)
  assert.equal(find('flower').matches, 3)
  for (const source of ['claude', 'codex', 'rovo']) {
    const streamed = []
    const page = scan.search('flower', {
      source, includeRovo: true, limit: 1,
      onChat: (chat, at) => streamed.push([chat.provider, at]),
    })
    assert.deepEqual(streamed, [[source, { scanned: 1, matches: 1, total: 1 }]])
    assert.deepEqual(page.chats.map(c => c.provider), [source])
    assert.equal(page.truncated, false)
  }

  fs.unlinkSync(meta)
  assert.equal(scan.rovoTranscript(id), null)
  if (process.platform !== 'win32') {
    fs.symlinkSync(file, meta)
    assert.deepEqual(scan.rovoSessions(), [])
  }
})
