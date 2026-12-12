// Versions on screen: every pane
// and panel names its plugin's version, so a reload or a refresh shows.

export function manifestVersion(text: string): string {
  try {
    const parsed = JSON.parse(text) as { version?: unknown }
    // Drawn only when it looks like a version: no control text reaches the pane.
    const v = parsed.version
    return typeof v === 'string' && v.length <= 40 && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(v) ? v : ''
  } catch {
    return ''
  }
}

export const versionLine = (host: string, kit: string) =>
  `marketplace-dashboard ${host || 'version unknown'} · mod-kit ${kit || 'version unknown'}`

// When a newer copy is installed than the one this session runs, say so and
// how to load it: plugin code only changes at /reload-plugins (or a restart).
const parts = (v: string) => v.split(/[.-]/).slice(0, 3).map(n => Number.parseInt(n, 10) || 0)
function isNewer(installed: string, running: string) {
  const [a, b] = [parts(installed), parts(running)]
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0)
  return false
}
export function updateNotice(plugin: string, running: string, installed: string): string {
  if (!running || !installed || !isNewer(installed, running)) return ''
  return `${plugin} ${installed} is installed, this session runs ${running}: press Reload plugins (u), then Enter`
}
