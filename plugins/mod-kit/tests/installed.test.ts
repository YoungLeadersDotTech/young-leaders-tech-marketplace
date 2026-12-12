import { expect, test } from 'claude-code/testing'

import { installedPluginsFrom } from '../hooks/installed'

// T-03-02a: installedPlugins() lists installed plugins with their install
// paths. The engine has no plugin-list call: installed_plugins.json (version 2,
// "<name>@<marketplace>" keys) holds the paths, found from the kit's own
// install path; $.command.list() adds any plugin it names that the file lacks
// (a --plugin-dir copy), with no known path.

const CONFIG = '/home/u/.claude'
const KIT_ROOT = `${CONFIG}/plugins/cache/acme-work/mod-kit/0.2.2`

const FILE = JSON.stringify({
  version: 2,
  plugins: {
    'mod-kit@acme-work': [{ scope: 'user', installPath: KIT_ROOT, version: '0.2.2' }],
    'flow-tools@acme-work': [
      { scope: 'user', installPath: `${CONFIG}/plugins/cache/acme-work/flow-tools/2.1.2`, version: '2.1.2' },
    ],
    'context7@claude-plugins-official': [
      { scope: 'project', installPath: `${CONFIG}/plugins/cache/x/context7/1`, version: '1' },
      { scope: 'user', installPath: `${CONFIG}/plugins/cache/x/context7/2`, version: '2' },
    ],
  },
})

// Plain fakes for the outside world; the core never sees an engine.
function sources({ root = KIT_ROOT, file = FILE as string | null, home = '/home/u', commands = [] as string[] } = {}) {
  const read: string[] = []
  return {
    read,
    src: {
      root,
      readText: async (path: string) => {
        read.push(path)
        if (file === null || path !== `${CONFIG}/plugins/installed_plugins.json`) throw new Error('ENOENT')
        return file
      },
      env: async (name: string) => (name === 'HOME' ? home : ''),
      commandPlugins: async () => commands,
    },
  }
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: lists installed plugins with their paths, user scope first`, async () => {
    const list = await installedPluginsFrom(sources().src)
    const byName = Object.fromEntries(list.map(p => [p.name, p]))
    expect(byName['flow-tools']).toEqual({
      name: 'flow-tools',
      marketplace: 'acme-work',
      root: `${CONFIG}/plugins/cache/acme-work/flow-tools/2.1.2`,
      version: '2.1.2',
    })
    expect(byName['context7']?.root).toBe(`${CONFIG}/plugins/cache/x/context7/2`)
    expect(list.map(p => p.name).sort()).toEqual(['context7', 'mod-kit', 'flow-tools'].sort())
  })

  test(`${surface}: a plugin known only from its commands is listed with no path`, async () => {
    const list = await installedPluginsFrom(sources({ commands: ['guest', 'flow-tools', 'guest'] }).src)
    expect(list.find(p => p.name === 'guest')).toEqual({ name: 'guest', marketplace: undefined, root: undefined, version: undefined })
    expect(list.filter(p => p.name === 'flow-tools').length).toBe(1)
  })

  test(`${surface}: a kit run from --plugin-dir finds the config folder through HOME`, async () => {
    const seen = sources({ root: '/work/plugins/mod-kit' })
    const list = await installedPluginsFrom(seen.src)
    expect(seen.read).toContain(`${CONFIG}/plugins/installed_plugins.json`)
    expect(list.length).toBe(3)
  })

  test(`${surface}: no file and no commands gives an empty list, not an error`, async () => {
    expect(await installedPluginsFrom(sources({ file: null }).src)).toEqual([])
  })

  test(`${surface}: a file that is not JSON gives an empty list`, async () => {
    expect(await installedPluginsFrom(sources({ file: '{not json' }).src)).toEqual([])
  })
}

