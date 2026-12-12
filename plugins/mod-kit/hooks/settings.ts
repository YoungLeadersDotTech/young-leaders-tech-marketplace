// mod-kit's two settings, read from the Dashboard's settings file. Plain logic, no engine.
//
// mod-kit declares no userConfig: Claude Code lists every userConfig field on its own /config page and a mod cannot hide one, and
// the person changes settings in the Dashboard's Config panel only. The Dashboard (marketplace-dashboard) keeps settings.json in
// its home folder; this reads the two values that are mod-kit's (Pane colours is one value both read) and ignores the rest.
// Plugins cannot import one another, so the file's shape and the folder rule are copied from the Dashboard's hooks/settings.ts and
// hooks/home.ts. Without the Dashboard there is no file, and mod-kit runs on KIT_DEFAULTS.

export type KitSettings = { theme: 'claude-code' | 'dracula'; openOnStart: boolean }

export const KIT_DEFAULTS: KitSettings = { theme: 'claude-code', openOnStart: false }

const THEMES: readonly string[] = ['claude-code', 'dracula']

// The Dashboard's folder, the same rule as the Dashboard's dashboardHome: MARKETPLACE_DASHBOARD_HOME, else CLAUDE_CONFIG_DIR, else ~/.claude.
export function kitHome(env: { override?: string; configDir?: string; home?: string }): string {
  if (env.override?.startsWith('/')) return env.override
  if (env.configDir) return `${env.configDir}/marketplace-dashboard`
  if (env.home) return `${env.home}/.claude/marketplace-dashboard`
  return ''
}

export const kitSettingsPath = (home: string): string => (home ? `${home}/settings.json` : '')

// The settings from the file's text; the defaults for no file (undefined), a file that is not a version 1 settings file, and any value of the wrong kind.
export function kitSettings(text: string | undefined): KitSettings {
  let values: Record<string, unknown> = {}
  try {
    const raw = JSON.parse(text ?? '') as { version?: unknown; values?: unknown }
    if (raw?.version === 1 && typeof raw.values === 'object' && raw.values !== null && !Array.isArray(raw.values)) values = raw.values as Record<string, unknown>
  } catch {
    return { ...KIT_DEFAULTS }
  }
  const theme = typeof values.theme === 'string' && THEMES.includes(values.theme) ? (values.theme as KitSettings['theme']) : KIT_DEFAULTS.theme
  return { theme, openOnStart: values.openOnStart === true || values.openOnStart === 'true' }
}

// A guest's stored settings (panel contract 6): the Dashboard keeps one value per `<plugin>.<key>` in the same file. Only the plain
// kinds come back (text, number, on or off), keys of the plain shape, text that fits; the guest lays them over its declared defaults.
// No file, or a file that cannot be read, gives none, so a guest alone runs on its defaults.
const GUEST_KEY = /^[A-Za-z][A-Za-z0-9]{0,39}$/
const GUEST_PLUGIN = /^[a-z0-9][a-z0-9-]{0,62}$/
const GUEST_TEXT_MAX = 2000
const GUEST_LIST_MAX = 50

export type GuestValue = string | boolean | string[]

export function guestSettings(text: string | undefined, plugin: string): Record<string, GuestValue> {
  const out: Record<string, GuestValue> = {}
  if (!GUEST_PLUGIN.test(plugin)) return out
  try {
    const raw = JSON.parse(text ?? '') as { version?: unknown; values?: unknown }
    if (raw?.version !== 1 || typeof raw.values !== 'object' || raw.values === null || Array.isArray(raw.values)) return out
    for (const [name, value] of Object.entries(raw.values as Record<string, unknown>)) {
      if (!name.startsWith(`${plugin}.`)) continue
      const key = name.slice(plugin.length + 1)
      if (!GUEST_KEY.test(key)) continue
      const plainText = (x: unknown): x is string => typeof x === 'string' && x.length <= GUEST_TEXT_MAX
      if (typeof value === 'boolean' || plainText(value)) out[key] = value
      else if (Array.isArray(value) && value.length <= GUEST_LIST_MAX && value.every(plainText)) out[key] = [...value]
    }
  } catch {
    return {}
  }
  return out
}
