export type ModCheckStatus = 'pass' | 'fail'

export type ModCheckRow = { status: ModCheckStatus; label: string }

export type SubagentCalls = { count: number; last: string }

// The kit's panel registry. Only plain data crosses a plugin noun, and a
// noun event carries only the method's first argument, so each call takes one
// object. Guests guard for a missing kit with a try around the call.
// A guest names itself (its $.plugin.name and $.plugin.root) so the host can
// read its panel.json: installed_plugins.json misses --plugin-dir guests, and
// plugin.register is not seen by another plugin's hooks (T-03-03b, live).
export type ModKitGuest = { plugin?: string; root?: string }

export type ModKitPanelEntry = ModKitGuest & { id: string; view?: unknown; paneId?: string }

export type ModKitInstalledPlugin = {
  name: string
  marketplace: string | undefined
  root: string | undefined
  version: string | undefined
}

export type ModKit = {
  /** The panel contract this kit implements; a panel.json (or an extra panels/<id>.json, from contract 4; `suggestPinned` and a view `tree`, from contract 5; `settings`, from contract 6) names the one it needs. */
  contractVersion(): Promise<number>
  /** Set (or replace) a guest's view, plain data per mod-view.schema.json. Answers how many panels are registered. */
  setPanel(panel: ModKitGuest & { id: string; view: unknown }): Promise<number>
  /** Register a guest that draws its own pane. Answers how many panels are registered. */
  registerPane(panel: ModKitGuest & { id: string; paneId: string }): Promise<number>
  /** Every registered panel. */
  listPanels(): Promise<ModKitPanelEntry[]>
  /** Installed plugins with their install paths (installed_plugins.json plus $.command.list()). */
  installedPlugins(): Promise<ModKitInstalledPlugin[]>
  /** This kit's version from its plugin.json ('' when unreadable), for screens that show what loaded. */
  version(): Promise<string>
  /** Opens the Mod check pane and runs its checks (what the Dashboard's Open button presses). Answers 0. */
  openCheck(): Promise<number>
  /** "This plugin was just used" (panel contract 2): moves its Dashboard panel up. For hooks and anything Claude Code does not report; answers 0. */
  touch(guest: ModKitGuest & { plugin: string }): Promise<number>
  /** "The host's plan state is read" (panel contract 3): sent by the Dashboard after a session start or --resume. A guest with plan-dependent content hooks on('modKit.planLoaded') and refreshes; answers 0. */
  planLoaded(plan: { slug?: string }): Promise<number>
  /** A guest's own settings as the Dashboard keeps them (panel contract 6): plain values by key, only those stored, so lay them over the defaults panel.json declares. {} with no Dashboard or file. */
  settings(guest: { plugin: string }): Promise<Record<string, string | boolean | string[]>>
}

declare module 'claude-code' {
  interface EngineInterface {
    modKit: ModKit
  }

  interface PluginState {
    'mod-kit': {
      checks: Shaped<ModCheckRow[]>
      loads: number
      version: string
      running: number
      subagents: SubagentCalls
      // Whether the Details lines (the counters) are shown: a person asks for them (1.15.0).
      detailsOpen: boolean
      panels: Shaped<Record<string, ModKitPanelEntry>>
    }
  }
}
