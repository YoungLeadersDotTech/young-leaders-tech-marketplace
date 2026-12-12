import { isBusy } from './sessions'
// The top line and the footer of the Dashboard (T-12-18): what needs a look first, the version and the
// key hint last. Plain text only; the caller cleans anything that came from outside.

type Sess = { status: string; reload: string }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function attentionLine(plan: string | undefined, sessions: readonly Sess[]): string {
  const waiting = sessions.filter(s => s.status === 'waiting').length
  const reload = sessions.filter(s => s.reload !== '').length
  const parts = [
    ...(plan ? [`Plan ${plan}`] : []),
    ...(sessions.length ? [plural(sessions.length, 'session')] : []),
    ...(waiting ? [`${waiting} waiting on you`] : []),
    ...(reload ? [reload === 1 ? '1 needs a reload' : `${reload} need a reload`] : []),
  ]
  return parts.join(' · ')
}

// `loaded`: the session list has been read, so an empty one says (0) rather than nothing. The count in brackets is
// every live session, not only the rows shown under it (review 2026-12-07), and the counts after it are of all of
// them too. `short` is the form a narrow heading falls back to ('1 waiting', not '1 waiting on you').
export function sessionsHeading(sessions: readonly Sess[], loaded = false, short = false): string {
  const waiting = sessions.filter(s => s.status === 'waiting').length
  const busy = sessions.filter(s => isBusy(s.status)).length
  const total = sessions.length || loaded ? `Session control (${sessions.length})` : 'Session control'
  if (waiting || busy) return `${total}: ${[waiting ? `${waiting} waiting${short ? '' : ' on you'}` : '', busy ? `${busy} busy` : ''].filter(Boolean).join(', ')}`
  return total
}

export const KEY_HINT = 'ctrl+x Tab to focus; Tab or arrows move, Enter expands or folds'

export const footerLine = (versions: string): string => (versions ? `${versions} · ${KEY_HINT}` : KEY_HINT)
