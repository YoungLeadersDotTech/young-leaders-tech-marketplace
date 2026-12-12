// The view contract's limits, once (KTLO B-155, MOD5-02): the numbers in this plugin's
// schemas/mod-view.schema.json that the host's view check (host-logic.ts) holds a guest
// to, and that the Next steps panel keeps to so its own view would pass
// the same check. `validators/tests/test_view_limits.py` holds this object to the schema.
// Text limits are in characters; `sections`, `rows` and `commands` are item counts.
export const LIMITS = {
  title: 80,
  status: 200,
  sections: 20,
  heading: 80,
  rows: 200,
  label: 120,
  value: 400,
  commands: 10,
  commandLabel: 60,
  command: 400,
}

// Cut to `n` characters, ending in an ellipsis when it cut.
export const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)
