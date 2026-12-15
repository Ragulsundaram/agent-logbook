const { test } = require('node:test')
const assert = require('node:assert/strict')
const { newChatTarget } = require('../chat-target.js')

test('chatting here and a trusted folder start the new chat in the logbook', () => {
  assert.equal(newChatTarget({ chatHere: true, trusted: true, resumeTarget: 'logbook' }), 'logbook')
  assert.equal(newChatTarget({ chatHere: true, trusted: true, resumeTarget: 'auto' }), 'logbook')
})

test('chatting here off, or an untrusted folder, sends it to a terminal', () => {
  assert.equal(newChatTarget({ chatHere: false, trusted: true, resumeTarget: 'logbook' }), 'terminal')
  assert.equal(newChatTarget({ chatHere: true, trusted: false, resumeTarget: 'logbook' }), 'terminal')
  assert.equal(newChatTarget({ chatHere: false, trusted: false, resumeTarget: 'logbook' }), 'terminal')
})

test('Resume set to terminal wins even when the logbook could chat here', () => {
  assert.equal(newChatTarget({ chatHere: true, trusted: true, resumeTarget: 'terminal' }), 'terminal')
})

test('the Claude and Desktop targets still open where the logbook can, a terminal otherwise', () => {
  // a new chat has no session to hand to the extension or the app, so it only
  // ever lands in the logbook or a terminal
  assert.equal(newChatTarget({ chatHere: true, trusted: true, resumeTarget: 'claude' }), 'logbook')
  assert.equal(newChatTarget({ chatHere: true, trusted: true, resumeTarget: 'desktop' }), 'logbook')
  assert.equal(newChatTarget({ chatHere: false, trusted: true, resumeTarget: 'claude' }), 'terminal')
})
