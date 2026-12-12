// Reading a plugin's panel declarations from its folder (T-13-21, plan decision D-22, panel contract 4). Plain logic over
// a tiny file-system shape, so `claude plugin test` can drive it with a fake and register.tsx hands it `$.fs`.
//
// A plugin declares its first panel in `panel.json`, as it always has. It may declare more in `panels/<id>.json`, each
// shaped exactly like it. A Dashboard older than contract 4 never opens `panels/`, so it keeps drawing the first panel.
//
// Rules this file keeps:
// - A missing or empty `panels/` folder is normal and says nothing.
// - A file is read only when its name is a safe panel id plus `.json` (no dot, no path character, no upper case) and it
//   is a plain file, never a link: a name from the listing can therefore never lead out of the plugin's folder.
// - A malformed extra file fails only its own panel. It never hides panel.json or another extra.
// - At most MAX_EXTRA_PANELS extra panels are read, in file-name order; the rest fail by name.
// - An extra panel may not reuse the id panel.json declares.

import { MAX_EXTRA_PANELS, PANEL_FILE, checkPanelJson } from './host-logic'
import type { Check, PanelDecl } from './host-logic'

export type FsLike = {
  read: (path: string) => Promise<unknown>
  list: (path: string) => Promise<readonly { name: string; kind: string; isLink?: boolean }[]>
  // Optional so a test can leave it out; the host always gives it.
  stat?: (path: string) => Promise<{ kind: string; isLink?: boolean }>
}

// One declaration file: `file` is its path from the plugin root, `panel` the id of an extra panel (undefined for panel.json).
export type PanelFile = { file: string; panel?: string; path: string; text: string; result: Check<PanelDecl> }
// `readErrors`: a file (or the panels/ folder) that exists but could not be read, with the reason; `skipped`: a name in
// panels/ that looks like a declaration but is not a safe panel file name, so it was not opened.
export type PanelFiles = { files: PanelFile[]; readErrors: { file: string; why: string }[]; skipped: string[] }

const MISSING = /ENOENT|no such file|not found/i
const REFUSED = /EACCES|EPERM|permission denied|operation not permitted/i

// A read failure said in fixed words with the fix, never the engine's own text ("HooksError: no implementation for fs.read" is not
// something a reader can act on, and it names an internal): a refused read says what to allow, a link is already plain, anything
// else says to refresh and what to check (final polish D5).
export const READ_REFUSED = 'it was refused: allow read access to the plugin folder, then press Refresh'
export const READ_FAILED = 'it could not be read: press Refresh, and if it stays, check the file is plain text in the plugin folder'
export function plainReadWhy(why: string): string {
  if (REFUSED.test(why)) return READ_REFUSED
  return /^is a link or not a folder/.test(why) ? why : READ_FAILED
}

function parse(text: string, file: string, extra?: string): Check<PanelDecl> {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, reason: `${file} is not valid JSON` }
  }
  return checkPanelJson(raw, extra)
}

export async function readPanelFiles(fs: FsLike, root: string): Promise<PanelFiles> {
  const out: PanelFiles = { files: [], readErrors: [], skipped: [] }

  // The first panel: exactly the read the host always made. Nothing about it depends on panels/.
  const first = `${root}/panel.json`
  let firstId: string | undefined
  try {
    const text = String(await fs.read(first))
    const result = parse(text, 'panel.json')
    if (result.ok) firstId = result.panel.id
    out.files.push({ file: 'panel.json', path: first, text, result })
  } catch (err) {
    // Usually no panel.json (not a guest); anything else is worth seeing.
    const why = String(err)
    if (!MISSING.test(why)) out.readErrors.push({ file: 'panel.json', why: why.slice(0, 80) })
  }

  // `panels` must itself be a plain folder: a link there would list, and then read, files from outside the plugin's own
  // folder. A missing folder (nearly every plugin) is silent.
  if (fs.stat) {
    try {
      const st = await fs.stat(`${root}/panels`)
      if (st.isLink || st.kind !== 'dir') {
        out.readErrors.push({ file: 'panels/', why: 'is a link or not a folder, so it is not read' })
        return out
      }
    } catch (err) {
      if (REFUSED.test(String(err))) out.readErrors.push({ file: 'panels/', why: String(err).slice(0, 80) })
      return out
    }
  }

  let entries: readonly { name: string; kind: string; isLink?: boolean }[]
  try {
    entries = await fs.list(`${root}/panels`)
  } catch (err) {
    // Nearly every plugin has no panels/ folder, so a listing that fails is silent unless the OS refused it (a folder that
    // is there and cannot be opened): the engine's wording for a missing folder is not seen live, and a false warning on
    // every plugin would be worse than a rare one missed.
    const why = String(err)
    if (REFUSED.test(why)) out.readErrors.push({ file: 'panels/', why: why.slice(0, 80) })
    return out
  }

  const names: string[] = []
  for (const e of entries) {
    if (typeof e?.name !== 'string') continue
    if (e.kind === 'file' && !e.isLink && PANEL_FILE.test(e.name)) names.push(e.name)
    // Anything else that looks like a declaration is named, never opened; a README or a note beside them is not.
    else if (e.name.endsWith('.json')) out.skipped.push(e.name)
  }
  names.sort()

  for (const [i, name] of names.entries()) {
    const stem = (PANEL_FILE.exec(name) as RegExpExecArray)[1] as string
    const file = `panels/${name}`
    const path = `${root}/${file}`
    if (i >= MAX_EXTRA_PANELS) {
      // One row for all of them, so a folder of thousands of files is never thousands of rows.
      if (i === MAX_EXTRA_PANELS) {
        const more = names.length - MAX_EXTRA_PANELS - 1
        const reason = `${file}${more > 0 ? ` and ${more} more` : ''} not read: over the limit of ${MAX_EXTRA_PANELS} extra panels`
        out.files.push({ file, panel: stem, path, text: '', result: { ok: false, reason } })
      }
      continue
    }
    let text: string
    try {
      text = String(await fs.read(path))
    } catch (err) {
      out.readErrors.push({ file, why: String(err).slice(0, 80) })
      continue
    }
    let result = parse(text, file, stem)
    if (result.ok && firstId === stem) {
      result = { ok: false, reason: `${file} reuses the panel id ${stem}, which panel.json already declares` }
    }
    out.files.push({ file, panel: stem, path, text, result })
  }
  return out
}
