---
name: run-mod-validator
description: Use this skill to check a Claude Code mod against the mod rules with one command and read the findings. It runs mod-kit's deterministic validator (stdlib Python, no other plugin needed) on a mod's plugin folder and relays every finding with its rule, file and line. Auto-invoke on "validate this mod", "run the mod validator", "check the mod against the gotchas", "does this mod pass the gate". Not for running a mod's own tests (use claude plugin test) or for validating a skill or agent.
when_to_use: Use before a mod change is merged (mod-builder Step 5 runs the same command), when a mod seems to break a rule from the gotchas list, or to see what the gate reports for a mod. Skip for a skill, an agent or a plugin that ships no hooks module.
allowed-tools:
  - Bash
  - Read
user-invocable: true
disable-model-invocation: false
---

# Run the mod validator

Checks one mod's files against the rules in `validators/rules/` and says what broke, where. It reads the mod's hooks, tests, data, plugin.json and state contract, writes nothing and needs nothing installed beyond Python 3.

## Run it

Name the mod's plugin folder (the one that holds `.claude-plugin/plugin.json`), as the only argument:

```
python3 "${CLAUDE_PLUGIN_ROOT}/validators/mod_validator.py" plugins/<mod name>
```

Run it as that one plain command. Add `--json` for one JSON object, or `--config <file.json>` to lay different values over `validators/data/` for this run.

## Read the answer

- `FAIL` is a rule a real session showed breaking a mod: fix it before the change merges.
- `WARN` is a rule a file can only hint at (a width constant over 62, a first open that may throw, a missing 62-column test, a `userConfig` key no hook reads, a skill that opens another plugin's panel): fix it, or say in the PR why it stays.
- `skip` lines say a rule did not run and why. A skipped rule is not a pass: the gate rules, for example, run only for the mods named in `validators/data/gate.json` under `applies_to`, and `MOD-PUBLIC-001` only for the mods named in `validators/data/public.json` under `public_mods`.
- Exit code 0: no `FAIL`. 1: at least one `FAIL`. 2: the folder is not a mod (no `.claude-plugin/plugin.json`). 3: a check crashed, so the run is incomplete: say so, it is not a pass.

Relay every finding as printed, with its rule id, file and line. Do not fix the mod unless the person asked for that: this skill reports.

## A new rule

When a session shows something new that files alone can decide, it becomes a rule in `mod-builder` Step 10: the failing test first in `validators/tests/`, then the rule in `validators/rules/` and its check in `validators/checks/`.
