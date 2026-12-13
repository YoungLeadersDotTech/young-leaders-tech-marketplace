export type DashboardLevel = 'ok' | 'warn' | 'fail' | 'info'

export type DashboardRow = {
  builtin?: true
  id: string
  title: string
  plugin: string | undefined
  state: 'pass' | 'fail' | 'declared-not-registered'
  reason?: string
  paneId?: string
  // From a plugin's panels/<id>.json rather than its panel.json (panel contract 4): its pin and consent key add the panel id.
  extra?: true
  // Panel contract 5: for a newer contract than this Dashboard draws; and the plugin's request to be pinned by default.
  needsNewerDashboard?: true
  suggestPinned?: true
  view?: {
    title: string
    status?: { level: DashboardLevel; text: string }
    sections: { heading?: string; rows: { label: string; value?: string; status?: DashboardLevel }[] }[]
    commands?: { label: string; command: string }[]
  }
}

export type DashboardStatus = {
  checking: boolean
  kitMissing: string
  checkedAt: number
  scanned?: { plugins: number; withPath: number; panelFiles: number; readErrors: string[] }
  versions?: { host: string; kit: string; plugins: Record<string, string>; updates?: string[] }
  // T-12-37: the home marketplaces, whose panels never ask (the install record's, then the marketplaces setting's).
  homes?: string[]
  // T-12-44: the marketplaces unticked in "Show panels from these marketplaces"; their panels are not shown.
  off?: string[]
  // The list above could not be read (a broken settings file), so every marketplace is held back until it can be: said under Not shown.
  offUnreadable?: boolean
}

export type FullChecks = Record<string, { status: 'pass' | 'fail' | 'not-checked'; reasons: string[]; info?: string[] }>

export type Consents = Record<string, 'show' | 'hide'>

// Whether the Dashboard pane is open and placed (T-06-02, D-07). Guests read it:
// a guest cannot list another plugin's panes.
export type PaneState = { open: boolean }
// The Decision panel (0.13.0): the parsed decision file for this session, or null when there is none to show.
export type DecisionState = {
  current: { toolUseId: string; writtenAt: number; content: string; questions: { header: string; question: string; options: { label: string; description: string }[]; multiSelect: boolean }[] } | null
}

// What a guest's tree has open and which node is selected (panel contract 5): ids the guest sent, kept by the host.
export type GuestTreeState = { expanded: string[]; selected: string }

// What the pane shows (2026-11-28): a feed of the squares switched on, or one thing at a time.
export type NavMode = 'feed' | 'single'
// feed 'installed' (0.47.0, the first run): every square but Config; 'all': every square, Config too (the All button).
export type Nav = { mode: NavMode; single: string; feed: string[] | 'all' | 'installed' }
// What the last Open press on a session came to (0.11.0).
export type OpenStates = Record<string, { text: string; level: 'ok' | 'warn' | 'info'; at: number }>
// Reload all (T-12-20): the confirm's rows (who gets /reload-plugins, who is skipped and why) and, once typed, what each came to.
// `via` (0.46.0): the app a tab found by its terminal id is in, named in the confirm.
export type ReloadAllRow = { sessionId: string; label: string; send: boolean; why: string; suggestion?: boolean; via?: string; result?: { ok: boolean; text: string } }
export type ReloadAllState = { stage: '' | 'checking' | 'ready' | 'running' | 'done'; rows: ReloadAllRow[] }
export type ConfigListRow = { key: string; label: string; kind: 'boolean' | 'choice' | 'multichoice' | 'text' | 'number'; value: boolean | string; options?: string[]; ordered?: boolean; plugin: string; isLocked: boolean; description?: string; details?: string; takesEffect?: string }
export type ConfigListState = { rows: ConfigListRow[]; failed: boolean }
export type QbSession = { pid: number; sessionId: string; name: string; cwd: string; kind: string; status: string; startedAt: number; updatedAt: number; short: string; label: string; isThis: boolean; folder: string; repo: string; reload: string; behind?: string[]; jobId: string; tty?: string; where?: string; tmux?: string; app?: string }
// The message button and replies (T-12-04), and the rename suggestion (T-12-05).
export type QbReply = { short: string; from: string; status: string; doing: string; needs: string; reload: string; at: number }
export type MessagesState = { sent: Record<string, { at: number; to: string }>; replies: Record<string, QbReply> }
export type RenameState = { recommended: string; others: string[]; at: string } | null
// The live sessions on this machine, for Session control (0.12.0), and the reason when they cannot be listed.
export type SessionListState = {
  // Whether the sessions have been read at least once.
  loaded: boolean
  sessions: QbSession[]
  sessionsNote: string
  loadedAt: number
}

declare module 'claude-code' {
  interface PluginState {
    'marketplace-dashboard': {
      rows: Shaped<DashboardRow[]>
      status: DashboardStatus
      fullChecks: Shaped<FullChecks>
      marketplaces: Shaped<Record<string, string | null>>
      consents: Shaped<Consents>
      // Which nodes of each guest's tree are open and selected, by panel key (panel contract 5, T-12-26b).
      guestTrees: Shaped<Record<string, GuestTreeState>>
      pane: Shaped<PaneState>
      decision: Shaped<DecisionState>
      nav: Shaped<Nav>
      sessionList: Shaped<SessionListState>
      messages: Shaped<MessagesState>
      rename: Shaped<RenameState>
      sessionsAll: Shaped<boolean>
      sessionPick: Shaped<string>
      configOpen: Shaped<boolean>
      // Whether the "Panel notes (N)" line shows its detail (T-12-16 c).
      notesOpen: Shaped<boolean>
      // Whether the Not shown list is folded to its heading and count (T-12-51).
      notShownMinimised: Shaped<boolean>
      // Whether a pane under 67 columns shows its panel picks behind the Choose button (T-12-32).
      picksOpen: Shaped<boolean>
      configRows: Shaped<ConfigListState>
      // A changed or refused value per Config field bumps its counter, so the field is drawn afresh.
      configNonce: Shaped<Record<string, number>>
      // The setting whose info block is open in the Config panel, by key ('' when none).
      configInfo: Shaped<string>
      openState: Shaped<OpenStates>
      // The session whose Reload plugins press waits for Type it or Cancel (0.12.0); '' for none.
      reloadAsk: Shaped<string>
      // The Reload all press: the screens read, the confirm and the results (T-12-20).
      reloadAll: Shaped<ReloadAllState>
      // Tool calls this session, by agentId, the main loop as "main" (T-04-06).
      calls: Shaped<Record<string, number>>
      // Plugins used most recently, newest first (T-05b-01, D-13): moves their panels up.
      used: Shaped<string[]>
      // Pins and preferred order in effect (T-05b-04): the project
      // override, then the Config panel.
      // sharedSticky: the Config panel list a pin "everywhere" edits; override: the project
      // file as read; asking: the panel waiting on the first pin's question (T-05b-05).
      orderSettings: Shaped<{
        sticky: string[]
        order: string[]
        from: { sticky: 'shared' | 'project'; order: 'shared' | 'project' }
        locked: { sticky: boolean; order: boolean }
        warning: string
        projectDir: string
        // projectReal: the folder's real path, which keys the per-project pin answer;
        // scope: the saved answer for this project ('' until asked).
        projectReal: string
        scope: 'everywhere' | 'project' | ''
        sharedSticky: string[]
        override?: { ok: true; sticky?: string[]; order?: string[] } | { ok: false; reason: string }
        asking: string
        // askingPinned: whether the press waiting on the question pins or unpins.
        askingPinned: boolean
      }>
    }
  }
}
