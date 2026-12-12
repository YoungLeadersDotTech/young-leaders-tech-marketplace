import type { EngineInterface } from 'claude-code'

// Guest helpers: what every guest panel of the Dashboard needs and
// writes the same way (Last eval, Git status, Search). Copy this file, unchanged, into a guest as hooks/guest.ts:
// a guest must NOT import mod-kit or list it under dependencies (a plugin whose dependency is missing stays
// disabled, and one panel is not worth that), so each guest carries its own copy and mod-kit's own tests fail if a
// copy drifts (tests/test_guest_copies.py). Change this file, then copy it into every guest in the same change.
//
// Plain functions only. A state or env call takes a literal at its call site (a helper that takes the name fails the
// module load), so each guest keeps those calls, and its lock or plan references, in its own register.ts.
// The kit's type for the checker (hooks/kit.ts in a guest) is a separate file, because mod-kit itself declares the
// full noun and the two would clash here.

// A lock stamped further ahead than this is a clock that stepped back, not a task running.
export const FUTURE_SLACK_MS = 5_000

// A value the Dashboard keeps under a shape tag ({ shape, value }); any tag reads.
export function unshape(raw: unknown): unknown {
  const obj = raw as { shape?: unknown; value?: unknown } | null | undefined
  return obj && typeof obj === 'object' && typeof obj.shape === 'string' && 'value' in obj ? obj.value : raw
}

// Text from a thrown error, for a toast or a panel row: whole ANSI sequences (CSI, OSC with its terminator, and two-character
// escapes; an OSC with no terminator loses only its introducer, never the rest of the message), then
// control, separator, zero-width, invisible and bidi characters out, cut to max without splitting a surrogate pair.
export function cleanText(text: string, max = 160): string {
  const clean = text
    // Invisible characters first, so none can sit inside an escape sequence and hide its payload from the next pass.
    .replace(/[\u034f\u115f\u1160\u200b-\u200f\u202a-\u202e\u2060-\u2069\u3164\ufeff\uffa0]/g, '')
    .replace(/[\u{E0000}-\u{E007F}]/gu, '')
    .replace(/(?:\u001b\[|\u009b)[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/(?:\u001b\]|\u009d)[^\u0007\u001b\u009c]*(?:\u0007|\u001b\\|\u009c)/g, '')
    .replace(/\u001b[@-Z\\-_]/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u2028\u2029]/g, '')
  const cut = clean.slice(0, max)
  return /[\ud800-\udbff]$/.test(cut) ? cut.slice(0, -1) : cut
}

// Whether a lock is still held at `now`: stamped no further ahead than the clock slack and younger than staleMs
// (the task's time limit plus a margin; an older lock is a task that died).
export function lockHeld(lock: { at?: unknown } | undefined, now: number, staleMs: number): boolean {
  return typeof lock?.at === 'number' && lock.at <= now + FUTURE_SLACK_MS && now - lock.at < staleMs
}

// '' when the kit is usable. With no kit there is no Dashboard either (it needs mod-kit), so nothing is said: a guest is
// used far beyond the Dashboard. A kit too old for the panel's contract is said (once, by the caller). Checked on every
// tick, so installing or updating the kit is picked up.
export async function kitProblem($: EngineInterface, panel: { title: string; contract: number }): Promise<{ problem: string; say: boolean }> {
  let version: number
  try {
    version = await $.modKit.contractVersion()
  } catch {
    return { problem: 'mod-kit is not installed', say: false }
  }
  if (typeof version !== 'number') return { problem: 'mod-kit is not installed', say: false }
  return version >= panel.contract
    ? { problem: '', say: false }
    : { problem: `${$.plugin.name}: mod-kit is too old for the ${panel.title} panel (contract ${version}, needs ${panel.contract})`, say: true }
}
