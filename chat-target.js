// Where a brand-new chat opens. Kept pure and apart from the editor so it can be
// tested on its own. Used by "New chat" in Find a chat.

/**
 * The logbook's own chat when it can chat here (chatting on, folder trusted),
 * a terminal otherwise. Resume set to "terminal" always wins, the way it does
 * for an existing chat, so a new one lands with the rest of the terminals.
 */
function newChatTarget ({ chatHere, trusted, resumeTarget }) {
  if (resumeTarget === 'terminal') return 'terminal'
  return chatHere && trusted ? 'logbook' : 'terminal'
}

module.exports = { newChatTarget }
