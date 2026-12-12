// The rename suggestion in the sidebar (session views, T-12-05).
// A rename hook that asks with AskUserQuestion used to ask
// whenever a plan was touched. A session running this Dashboard writes
// <titles>/sidebar/<session id>, and the trigger then writes its suggestion to
// <titles>/suggested/<session id>.json instead of asking; the sidebar shows it
// with buttons. A press writes <titles>/pending/<session id>.json, which
// the hook that applies renames turns into the session name on the next prompt.

export type Suggestion = { recommended: string; others: string[]; at: string }

// A session id as the hooks write it into file names.
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/
export const titlesPaths = (titles: string, sid: string) =>
  titles && SESSION_ID.test(sid)
    ? { sidebar: `${titles}/sidebar/${sid}`, suggested: `${titles}/suggested/${sid}.json`, pending: `${titles}/pending/${sid}.json` }
    : undefined

// A label is a plan slug and a short id: one token of letters, digits, '.', '_' and '-'.
const LABEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/
export function parseSuggestion(text: string): Suggestion | undefined {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return undefined
  }
  const r = raw as { recommended?: unknown; others?: unknown; at?: unknown }
  if (typeof r?.recommended !== 'string' || !LABEL.test(r.recommended)) return undefined
  const others = Array.isArray(r.others) ? r.others.filter((o): o is string => typeof o === 'string' && LABEL.test(o) && o !== r.recommended).slice(0, 2) : []
  return { recommended: r.recommended, others, at: typeof r.at === 'string' ? r.at : '' }
}

// What the pending file holds: the name only; the apply hook adds the short id when it is missing.
export const pendingText = (label: string) => `${JSON.stringify({ name: label })}\n`
