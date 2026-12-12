// The Session control message button (T-12-04): send a
// background message to another session on this machine, asking for a reply in
// a fixed shape, and read that reply back when it arrives. No engine here;
// register.tsx sends with $.session.send and reads replies in session.receive.

export const MESSAGE_COMMAND = 'message-session'

// `/message-session sid:abcd1234 the text`, or a session name in place of the sid.
export function parseMessageArgs(args: string): { target: string; text: string } | undefined {
  const m = /^\s*(\S+)\s+([\s\S]*\S)\s*$/.exec(args)
  if (!m) return undefined
  return { target: (m[1] ?? '').replace(/^sid:/i, ''), text: m[2] ?? '' }
}

// The session a target names: a unique session-id prefix (8 or more characters),
// else an exact name. Never this session.
export function resolveTarget<T extends { sessionId: string; label: string; name: string; isThis: boolean }>(target: string, sessions: T[]): { found?: T; problem?: string } {
  const others = sessions.filter(s => !s.isThis)
  const t = target.toLowerCase()
  if (/^[0-9a-f-]{8,}$/.test(t)) {
    const byId = others.filter(s => s.sessionId.toLowerCase().startsWith(t))
    if (byId.length === 1) return { found: byId[0] }
    if (byId.length > 1) return { problem: `more than one session starts with ${target}` }
  }
  const byName = others.filter(s => s.label.toLowerCase() === t || s.name.toLowerCase() === t)
  if (byName.length === 1) return { found: byName[0] }
  if (byName.length > 1) return { problem: `more than one session is named ${target}` }
  return { problem: sessions.some(s => s.isThis && ((t.length >= 8 && s.sessionId.toLowerCase().startsWith(t)) || s.label.toLowerCase() === t)) ? 'that is this session' : `no live session ${target}` }
}

export const MAX_MESSAGE = 4000

// The message as the receiver reads it: who it is from, the text, and the reply
// shape, so the reply can be read back. A receiver whose permission mode
// differs holds it for its person to accept; nothing here can skip that.
// One line, no control or bidi characters, capped (review 2026-12-07, security): a reply's fields and this session's
// own name are drawn in a pane and sent to another session, and neither may carry a terminal escape or a newline.
// Replies are not authenticated (a delivery carries no sender id), so a parsed reply is shown, never acted on.
// Code review (PR 704): also the line and paragraph separators (U+2028, U+2029), the Arabic letter mark (U+061C) and
// the zero-width space and joiners (U+200B to U+200D); the cap counts characters, so it never splits an emoji.
export function oneLine(text: string, max: number): string {
  const clean = text
    .replace(/[\r\n\t]+/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/ {2,}/g, ' ')
    .trim()
  return Array.from(clean).slice(0, max).join('')
}

// A field cut at a whole word, with an ellipsis that counts inside the cap: "...which copies the wo" is not a sentence
// (a live capture, 2026-12-08). Text that fits is returned as it was.
export function cutAtWord(text: string, max: number): string {
  const chars = Array.from(text)
  if (chars.length <= max) return text
  const room = chars.slice(0, max - 1).join('')
  const space = room.lastIndexOf(' ')
  // One long word with no space in reach is cut where it is: there is no whole word to stop at.
  const head = space > 0 ? room.slice(0, space) : room
  return `${head.replace(/[ ,;:.\-]+$/, '')}…`
}

export function framedMessage(text: string, from: { name: string; short: string }): string {
  return [
    `Message from the Dashboard in session "${oneLine(from.name, 80)}" (sid:${oneLine(from.short, 8)}):`,
    '',
    text.slice(0, MAX_MESSAGE),
    '',
    'Act on it if it fits your current task, then reply with SendMessage to the session this message came from (its from address), in exactly this shape, one line each:',
    'Reply from: <your session name> (sid:<first 8 characters of your session id>)',
    'Status: working | blocked | done',
    'Doing: <one line>',
    'Needs: <what you need from the sender, or nothing>',
    'Reload needed: yes | no',
  ].join('\n')
}

export type Reply = { short: string; from: string; status: string; doing: string; needs: string; reload: string }

// A reply in that shape, from anywhere in a delivery's text; undefined for anything else.
export function parseReply(text: string): Reply | undefined {
  // [ \t] not \s after the colon: an empty field must not take the next line as its value.
  // Markdown a model may add (a list dash, bold) and a longer id are allowed for.
  const field = (name: string) => (new RegExp(`^[ \\t>*-]*${name}:[ \\t*]*(\\S.*?)[ \\t]*$`, 'im').exec(text)?.[1] ?? '').replace(/\*+$/, '').trim()
  const head = /^[ \t>*-]*Reply from:[ \t*]*(.+?)[ \t]*\(sid:[ \t]*([0-9a-f]{8})[0-9a-f-]*\)[ \t*]*$/im.exec(text)
  if (!head) return undefined
  const status = field('Status').toLowerCase()
  return {
    short: (head[2] ?? '').toLowerCase(),
    from: oneLine(head[1] ?? '', 80),
    status: ['working', 'blocked', 'done'].includes(status) ? status : oneLine(status, 20) || 'unknown',
    doing: cutAtWord(oneLine(field('Doing'), 2000), 160),
    needs: cutAtWord(oneLine(field('Needs'), 2000), 160),
    reload: /^y/i.test(field('Reload needed')) ? 'yes' : /^n/i.test(field('Reload needed')) ? 'no' : '',
  }
}

// One line for the sidebar under the session that replied. A Needs that starts "nothing" or "none" is no need; anything
// after those words is the worker's own note and stands as its own sentence (not ", needs nothing. <the note>").
export function replyLine(r: Reply, at: string): { text: string; level: 'ok' | 'warn' | 'info' } {
  // Only "nothing" or "none" ended by a full stop, semicolon or colon (or alone), and a bare "no" or "-". "nothing but a review"
  // and "no response from X" are real needs and stay shown.
  const lead = /^(?:nothing|none)(?:\s*[.;:]\s*(.+))?\s*[.]?$/i.exec(r.needs.trim())
  const bare = /^(?:no|-)\.?$/i.test(r.needs.trim())
  const note = lead ? (lead[1] ?? '').trim() : ''
  const needs = r.needs && !lead && !bare ? `, needs ${r.needs}` : ''
  const reload = r.reload === 'yes' ? ', needs a reload' : ''
  const doing = r.doing || 'no detail'
  const tail = note ? `${doing.replace(/[.;:,]+$/, '')}. ${note}` : doing
  return { text: `${at} ${r.status}: ${tail}${needs}${reload}`, level: r.status === 'blocked' || needs || reload ? 'warn' : r.status === 'done' ? 'ok' : 'info' }
}
