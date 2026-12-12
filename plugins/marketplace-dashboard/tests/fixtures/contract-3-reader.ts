// A frozen copy of how a Dashboard older than panel contract 4 reads a plugin's panel declaration
// (T-13-21, decision D-22): exactly one `${plugin root}/panel.json`, and nothing else. It is a test
// fixture, not code the host runs: it stands in for "a machine with an older Dashboard", so the new
// reader can be held to the one promise the decision makes. A plugin folder that also has a
// `panels/` folder is read by this reader exactly as one without, and still gives its first panel.
//
// Copied from `readDeclared` and `checkPanelJson` as they were at marketplace-dashboard 0.29.2
// (panel contract 3). Do not "keep it up to date": its whole job is to stay old.

type Check = { ok: true; panel: Record<string, unknown> } | { ok: false; reason: string }

const ID = /^[a-z0-9][a-z0-9-]{0,62}$/
const STATE_KEY = /^[a-z0-9-]+\.[A-Za-z0-9_.-]+$/
const PANEL_REQUIRED = ['id', 'title', 'contractVersion', 'requiredState', 'sourceMarketplace'] as const
const PANEL_KEYS = new Set<string>([...PANEL_REQUIRED, 'paneId', 'description'])

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const isText = (x: unknown, max: number) => typeof x === 'string' && x.length > 0 && x.length <= max

export function checkPanelJsonV3(raw: unknown): Check {
  if (!isObject(raw)) return { ok: false, reason: 'panel.json is not a JSON object' }
  for (const key of PANEL_REQUIRED) {
    if (!(key in raw)) return { ok: false, reason: `panel.json is missing ${key}` }
  }
  const unknown = Object.keys(raw).find(k => !PANEL_KEYS.has(k))
  if (unknown) return { ok: false, reason: `panel.json has an unknown key: ${unknown}` }
  if (typeof raw.id !== 'string' || !ID.test(raw.id)) return { ok: false, reason: 'panel.json id must be lowercase letters, digits and hyphens' }
  if (!isText(raw.title, 40)) return { ok: false, reason: 'panel.json title must be 1 to 40 characters' }
  if (typeof raw.contractVersion !== 'number' || !Number.isInteger(raw.contractVersion) || raw.contractVersion < 1) {
    return { ok: false, reason: 'panel.json contractVersion must be a whole number of 1 or more' }
  }
  if (!Array.isArray(raw.requiredState) || !raw.requiredState.every(k => typeof k === 'string' && STATE_KEY.test(k))) {
    return { ok: false, reason: 'panel.json requiredState must list state as <plugin>.<key>' }
  }
  if (!isText(raw.sourceMarketplace, 200)) return { ok: false, reason: 'panel.json sourceMarketplace must be a marketplace name' }
  if (raw.paneId !== undefined && (typeof raw.paneId !== 'string' || !ID.test(raw.paneId))) {
    return { ok: false, reason: 'panel.json paneId must be lowercase letters, digits and hyphens' }
  }
  return { ok: true, panel: raw }
}

export type OldRead = { path: string; text: string; result: Check }

// The contract 3 reader for one plugin root: read panel.json, parse it, check it. A missing file is no
// declaration. It has no way to list a folder, so a `panels/` folder is never seen.
export async function readDeclaredV3(fs: { read: (path: string) => Promise<unknown> }, root: string): Promise<OldRead | undefined> {
  const path = `${root}/panel.json`
  let text: string
  try {
    text = String(await fs.read(path))
  } catch {
    return undefined
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { path, text, result: { ok: false, reason: 'panel.json is not valid JSON' } }
  }
  return { path, text, result: checkPanelJsonV3(raw) }
}
