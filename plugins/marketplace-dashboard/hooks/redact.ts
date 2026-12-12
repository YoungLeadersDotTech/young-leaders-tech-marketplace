// Redact mode (T-12-31, decision 2A): a setting, off by default, that hides the names the Dashboard draws, so a
// screenshot is safe to share. It acts on the copy of the session list that is drawn; presses still act on the real
// sessions, so nothing about opening, messaging or reloading changes. Ids and states stay: two sessions need telling apart.
import { replyLine, type Reply } from './messages'
import { findable } from './open-session'

export const REDACT_OFF = false

// The setting as /config holds it: only true (or the text "true") turns it on.
export const redactOn = (v: unknown): boolean => v === true || v === 'true'

// The setting read from the /config rows, and it fails closed: a list that could not be read (undefined) keeps redact ON, since
// a read that fails must never be the reason a name reaches the screen. A list that was read and holds no row is the default, off.
export const redactFrom = (rows: { key: string; value: unknown }[] | undefined): boolean =>
  rows === undefined ? true : redactOn(rows.find(r => r.key === 'marketplace-dashboard.redact')?.value)

// The name a session is drawn under: this one says so, the others are numbered by their place in the list.
export const redactLabel = (index: number, isThis: boolean): string => (isThis ? 'This session' : `Session ${index + 1}`)

// sessionId and `as` are for knownNames: `as` is the drawn name when it is not the place in this list.
type Nameable = { name: string; label: string; cwd: string; folder: string; tmux?: string; isThis: boolean; sessionId?: string; as?: string }

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// The list a line is read against: the table's own list (its place gives each name its number) plus the fresh read the press just
// made. A session in both keeps the table's number and gains any name it was renamed to. One only the fresh read has is "a session", never
// a number: the table may give it another place when it next draws, and a toast that said Session 3 for what the table calls Session 4
// would be wrong (final polish F8). This session is always This session.
export function knownNames<T extends Nameable>(table: T[], fresh: T[]): T[] {
  const drawn = table.map((s, i) => ({ ...s, as: redactLabel(i, s.isThis) }))
  const numbers = new Map(drawn.flatMap(s => (s.sessionId ? [[s.sessionId, s.as] as const] : [])))
  const added = fresh.map(s => ({ ...s, as: (s.sessionId ? numbers.get(s.sessionId) : undefined) ?? (s.isThis ? 'This session' : 'a session') }))
  return [...drawn, ...added]
}

// A key is swapped only when it is a name a person could mean: not under 3 characters, not all digits (tmux's 0 and 1), and not one of
// the plain words the Dashboard's own lines are made of (a folder called `tab` would turn "the tab of" into nonsense).
const OWN_WORDS = new Set(['tab', 'tabs', 'tmux', 'session', 'sessions', 'folder', 'terminal', 'window', 'pane', 'plugin', 'plugins', 'name', 'home', 'app'])
const swappable = (key: string) => findable(key) && !OWN_WORDS.has(key.toLowerCase())

// What a line says about a session in a fixed shape, for a name no list knows (a session started a moment ago, a short name that is not
// swapped, an unreadable list): the name after these words is masked. A drawn name is left as it is.
const NAMED_AFTER = /\b(Sent to|Not sent to|Cannot open|Opened|found for|Not typed into|Typed \/reload-plugins into|paste it into|Type your message to|tmux session|the tab of|\w+ tab in) (?!(?:tmux session )?(?:Session \d+|This session|a session)(?!\w))(.+?)(?= \(sid:|: |\. | and press| in a new|,|$)/g
const A_PATH = /(?<![\w:./-])\/[\w.@+-]+(?:\/[\w.@+-]+)+/g
const maskByShape = (text: string): string => text.replace(NAMED_AFTER, '$1 a session').replace(A_PATH, 'a folder')

// Every line the Dashboard says about a session (a toast, a result under a row, an answer to Message, a rename line) goes through
// here when redact is on: each real label, name, folder, working folder and tmux name is swapped for the name drawn in the table.
// Whole names only: a name is swapped when no letter, digit, underscore, dot or hyphen touches it on either side, so a short label
// such as `dev` never cuts `device`, `development` or `dev-server` (a full stop that ends a sentence does not count); the longest name goes first so one name inside another is not
// left half swapped. `sessions` is the list the table draws, or knownNames of it (its order gives each name its number). Give it the
// RAW text, before any cleaning, so a name with a control character in it still matches; what no list knows is masked by its shape.
export function redactText(on: boolean, sessions: Nameable[], text: string): string {
  if (!on || !text) return text
  const swaps = new Map<string, string>()
  sessions.forEach((s, i) => {
    for (const real of [s.label, s.name, s.folder, s.cwd, s.tmux ?? '']) {
      const key = real.trim()
      if (key && swappable(key) && !swaps.has(key)) swaps.set(key, s.as ?? redactLabel(i, s.isThis))
    }
  })
  const names = [...swaps.keys()].sort((a, b) => b.length - a.length)
  if (!names.length) return maskByShape(text)
  const one = new RegExp(`(?<![A-Za-z0-9_.-])(?:${names.map(escapeRegExp).join('|')})(?![A-Za-z0-9_-])(?!\\.[A-Za-z0-9])`, 'g')
  return maskByShape(text.replace(one, found => swaps.get(found) ?? found))
}

// A reply's Doing and Needs are free text another session wrote, so the swap of known names cannot be trusted with them: with redact on
// the reply keeps its status and says only that there are details, and whether there is a real need (a reload need is its own fixed words).
export function redactReply(on: boolean, r: Reply): Reply {
  if (!on) return r
  const needsShown = r.needs !== '' && replyLine(r, '').text.includes(`, needs ${r.needs}`)
  return { ...r, from: 'a session', doing: r.doing ? 'details hidden' : '', needs: needsShown ? 'details hidden' : '' }
}

// "Not sent: <problem>" repeats the name or id the person typed. With redact on the problem is said without it.
export const notSentProblem = (on: boolean, problem: string): string =>
  !on || problem === 'that is this session' ? problem : /^more than one/.test(problem) ? 'more than one session matches what you typed' : 'no live session matches what you typed'

// The two toasts of the rename flow. With redact on the suggested name is not said: it can carry what the session is about.
export const renameSuggestedToast = (on: boolean, recommended: string): string => (on ? 'Rename suggested. Answer it in the Dashboard' : `Rename suggested: ${recommended}. Answer it in the Dashboard`)
export const renamedToast = (on: boolean, label: string): string => (on ? 'This session is renamed when you next send a prompt' : `This session is renamed ${label} when you next send a prompt`)
// A rename choice's button: its name, or Option N with redact on (n counts from 0).
export const renameChoiceLabel = (on: boolean, n: number, name: string): string => (on ? `Option ${n + 1}` : name)

type Maskable = {name: string; label: string; cwd: string; folder: string; repo: string; isThis: boolean }

// The list as drawn: name, label, folder, repo and working folder blanked or replaced. A new list; the original is untouched.
export function maskSessions<T extends Maskable>(list: T[]): T[] {
  return list.map((s, i) => ({ ...s, name: redactLabel(i, s.isThis), label: redactLabel(i, s.isThis), cwd: '', folder: '', repo: '' }))
}
