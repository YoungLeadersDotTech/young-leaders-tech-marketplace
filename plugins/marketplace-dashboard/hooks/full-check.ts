// The background full check of a guest's panel.json: the mod-panel schema plus the AIQA rules in
// validators/rules/panel/, run by validators/panel_check.py. The load-time
// check in host-logic.ts stays in TypeScript and never waits for this.
//
// Cached in $.store by panel.json hash and runner version, so a session start
// only starts Python for a panel.json that changed.

// 2 (T-06-SEE): PNL-002 allows the Dashboard values guests may read (plan, pane).
// 3 (T-B154-02): PNL-003 names a guest from another marketplace that reads them (--host-marketplace).
// 5 (T-13-21): panel_check.py --extra holds a panels/<id>.json to its file name and to panel contract 4.
export const RUNNER_VERSION = 5

// sha256 (first 12) of schemas/mod-panel.schema.json (without its $id line, which a prefixed copy rewrites) and validators/rules/panel/*.yaml.
// A pytest holds it to the files, so a rule or schema edit changes the cache key.
export const RULES_FINGERPRINT = '3aa77a3f4ba4'

export type FullCheckStatus = 'pass' | 'fail' | 'not-checked'
// `info` says something that is neither a warning nor a failure (PNL-003).
export type FullCheckResult = { status: FullCheckStatus; reasons: string[]; info?: string[] }
export type CachedCheck = { hash: string; runnerVersion: number; result: FullCheckResult }

// FNV-1a, 32-bit: the module has no crypto, and this only tells versions apart.
export function fnv1a(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

// What a cached result depends on: the panel.json text, the marketplace it was
// installed from (PNL-001), the Dashboard's own marketplace (PNL-003) and the rules
// (review finding 2). `extra` marks a panels/<id>.json, which is also held to its file name and to contract 4 (T-13-21),
// so the same text read as panel.json never shares an answer with it; for panel.json the hash is what it always was.
export const checkHash = (text: string, marketplace: string | undefined, hostMarketplace?: string, extra = false) =>
  `${RULES_FINGERPRINT}:${fnv1a(`${marketplace ?? ''}\n${hostMarketplace === undefined ? '' : `host:${hostMarketplace}\n`}${extra ? 'extra\n' : ''}${text}`)}`

export const cacheKey = (plugin: string, id: string) => `full-check:${plugin}:${id}`

export function needsRun(cached: CachedCheck | undefined, hash: string): boolean {
  return !cached || cached.hash !== hash || cached.runnerVersion !== RUNNER_VERSION
}

const STATUSES = new Set<FullCheckStatus>(['pass', 'fail', 'not-checked'])

export function readCheckOutput(exitCode: number, stdout: string): FullCheckResult {
  // 127 is the shell's "command not found"; the engine reports a missing
  // binary the same way.
  if (exitCode === 127) return { status: 'not-checked', reasons: ['Python 3 is not installed'] }
  if (exitCode === 124) return { status: 'not-checked', reasons: ['the full check timed out'] }
  try {
    const out = JSON.parse(stdout.trim().split('\n').pop() ?? '') as Partial<FullCheckResult>
    if (out && STATUSES.has(out.status as FullCheckStatus) && Array.isArray(out.reasons)) {
      const info = Array.isArray(out.info) ? out.info.map(String) : []
      return { status: out.status as FullCheckStatus, reasons: out.reasons.map(String), ...(info.length ? { info } : {}) }
    }
  } catch {
    // fall through
  }
  return { status: 'not-checked', reasons: [`the full check did not run (exit ${exitCode})`] }
}
