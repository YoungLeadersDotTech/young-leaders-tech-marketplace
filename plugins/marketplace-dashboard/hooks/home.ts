// The Dashboard's own folder and the status line it keeps when its pane cannot be placed. Plain logic, no engine.

// The Dashboard's folder: MARKETPLACE_DASHBOARD_HOME, else CLAUDE_CONFIG_DIR, else ~/.claude. Snapshots, the pinned order, the
// decision files and the reload record live under it.
export function dashboardHome(env: { override?: string; configDir?: string; home?: string }): string {
  // A relative override would land under whatever folder the session runs in.
  if (env.override?.startsWith('/')) return env.override
  if (env.configDir) return `${env.configDir}/marketplace-dashboard`
  if (env.home) return `${env.home}/.claude/marketplace-dashboard`
  return ''
}

// The status line when the pane cannot be placed: the panel counts (eval MOD-005).
export function fallbackSummary(found: number, problems: number): string {
  return `Dashboard: ${found} panel${found === 1 ? '' : 's'} found, ${problems} with a problem`
}
