# Changelog

All notable changes to the diy-build-companion plugin.

Releases up to and including 1.0.1 were published as the `standalone-skills` plugin; the
rename is recorded in 2.0.0 below.

## [2.1.2] - 2026-12-24

### Added
- **`skills/diy-continue/reference/sketchup-mcp-tips.md`**: span a horizontal piece between the
  inner faces of two uprights, not their centre lines; five checks a collision check does not
  cover (coordinates against the drawings, normals, duplicate groups, garbage bounds, every design
  document); what to do when `open_file` opens a second read-only tab; and when to erase a hidden
  placeholder.

## [2.1.1] - 2026-09-29

### Changed
- **`skills/diy-continue/SKILL.md`**: the SketchUp paragraph now checks whether the SketchUp MCP
  tools are available first and, if not, tells the user to install the new `diy-sketchup-mcp`
  plugin (never installs anything itself). States it only works in local Claude Code on the same
  machine as SketchUp desktop, not Cowork.
- **`reference/sketchup-mcp-tips.md`**: Setup section now recommends the `diy-sketchup-mcp`
  plugin first, keeps the manual `uv tool install` as a labelled fallback, adds the migration step
  for hand-registered servers, explains the first-call `-32601` and the connection-lifetime root
  cause of the flakiness (with which failures are safe to retry), adds a one-session rule, and
  links a general Gmail plus-addressing post for managing test/trial accounts on any tool.

## [2.1.0] - 2026-09-25

### Added
- **`reference/sketchup-mcp-tips.md`**: patterns for any build whose 3D design work goes through
  SketchUp via MCP (`eval_ruby` / `export_scene`). Covers setup/pinning, the actual
  connection-flakiness triage order (quantified from a real build's audited session log:
  42.2% of `eval_ruby` calls failed with a routine "Connection closed" error, none compounding
  thanks to a verify-before-retry discipline), the `export_scene` file-identity gotcha, camera and
  screenshot pitfalls, a working `add_3d_text` piece-code labelling recipe, rebuild-in-place and
  affine-transform helper patterns, and known geometry bugs (pushpull direction,
  shared-ComponentDefinition renames, outliner-audit coverage). `SKILL.md`'s "What carries over
  from past builds" section now points to it whenever a project's design work uses SketchUp MCP.

## [2.0.1] - 2026-09-17

### Fixed
- **Domain 1 (child safety) rebuilt on EN 71-8:2011, replacing uncited US figures.** The previous
  content used CPSC/ASTM-derived numbers (89mm/230mm entrapment thresholds, imperial-rooted
  values, four age bands with per-band height limits) that do not apply to a domestic build in
  Ireland/EU and were never cited to any standard. Domain 1 now cites every figure to its EN 71-8
  clause: a universal 2500mm height cap with no age banding (4.1.3), platform barrier and ladder
  figures (4.2.1, 4.2.2 b/c/e/f/g/h), slide run-out and handrail bands (4.5.3 c/e), entrapment
  limits scoped to 600mm-and-above (4.3.1 b/c, 4.3.3, 4.3.4, 4.6.7 d), and placement clearance
  (5.2). The file states plainly that EN 71-8 has no fall-zone-radius formula rather than
  inventing one.
- **Domain 2 (structural integrity) now states honestly that the 4x safety factor is convention,
  not a cited regulation**, and requires the calculated factor to be shown explicitly before a
  verdict is recorded - "roughly fine" is not a calculation, and the FAIL condition is now a
  load-bearing element with no credible path to 4x, not a vague "far below" threshold.
- **Domain 3's eye-protection citation corrected from ANSI Z87.1 (US) to EN ISO 16321**, the
  current EU/Irish standard, after research surfaced that the obvious replacement (EN 166) has
  itself been withdrawn and superseded.
- **Domain 4 rebuilt on BS EN 335 (timber durability use classes) and BS 8417**, the EU/Irish
  equivalent of the American treatment codes the previous content cited. The CCA-treated lumber
  line is corrected from self-contradictory "prohibited and heavily restricted" phrasing to one
  consistent claim: prohibited for anything a child will be near.
- **`SKILL.md`'s Mode 5 dispatch corrected to match**: the "age-specific fall height" summary line
  contradicted Domain 1's rebuilt "no age banding" rule one file away, a cross-file inconsistency
  an adversarial review flagged as the most damaging fault in the rebuild - a future contributor
  reading only `SKILL.md` could otherwise reintroduce banded figures. Also added a mandatory
  question, asked before the safety gate runs, on whether the equipment will ever be used by
  children outside the builder's own household - the domestic/public-use boundary was previously
  stated correctly in `reference/safety-standards.md`'s header but never actually elicited from
  the builder.
- Two dropped scope conditions restored: entrapment rules apply only 600mm and above ground, and
  the platform barrier requirement applies only to platforms 1000mm and above.
- All twelve clause citations rewritten from fabricated three-level decimal sub-numbers (e.g.
  `4.2.2.5`, which does not exist in the real standard) to EN 71-8's actual lettered-sub-item
  format (e.g. `4.2.2 e)`). Caught by an independent citation-verification pass, not by the
  original drafting - all cited figures were numerically correct, only the clause addresses were
  invented.

## [2.0.0] - 2026-09-13

### Changed
- **BREAKING - the plugin is renamed from `standalone-skills` to `diy-build-companion`.** The
  container held exactly one skill, so the bundle name hid what it actually did and would have
  forced anyone wanting this skill to take every future unrelated skill with it. The plugin
  directory moves from `plugins/standalone-skills/` to `plugins/diy-build-companion/`, and the
  marketplace entry is renamed and re-sourced. Existing installs must remove `standalone-skills`
  and install `diy-build-companion`; the skill itself is unchanged by the rename.
- **BREAKING - the skill no longer uses Google Drive.** The single source of truth is
  now the project folder in the build repo, read from and written to disk directly. The previous
  model declared Drive authoritative and instructed the skill not to trust local files, which was
  wrong in practice: the Drive `DIY/` folder was empty while live project state sat committed in
  the repo. Anyone who genuinely kept state in Drive must move those files into `projects/active/`
  before upgrading.
- `## Drive layout` is now `## Project layout`, describing `projects/active/<slug>/` and
  `projects/completed/<slug>/` with the real file set, and noting the top-level `PROJECTS.md`
  index. Completed builds move rather than being deleted.
- The read/write asymmetry rule is replaced by "sync before you read, commit after you write".
  The honest-handback rule is kept for sessions with no file-write ability, and the prohibition on
  claiming a write that did not happen is unchanged.
- Triage now runs at session start and on external-change signals, not at the top of every turn.
  State written earlier in the same session is trusted, which removes a per-turn re-read.

### Added
- **The skill is renamed from `diy-build-companion` to `diy-continue`**, so it is invoked as
  `/diy-build-companion:diy-continue`. The plugin keeps its name. The skill now scans the project
  set and works out where you are rather than inferring a mode from phrasing, so "continue" is
  what it actually does. A command wrapper was considered and rejected: command wrappers are
  deprecated and fail validation (`C14-COMMAND-WRAPPER`), and skills are directly invokable as
  `/plugin:skill-name`, so renaming the skill is the supported way to get the trigger.
- **Domain 3 rebuilt in `reference/safety-standards.md`.** It was seven lines of judgement prose.
  It now carries tool risk tiers (very high, high, medium, low) with named tools and per-tier
  protocol, builder capability levels with the alternative to offer when a design outruns them, and
  a required safety equipment checklist: ANSI Z87.1 eye protection, hearing protection above 85dB,
  dust mask for sanding and for cutting treated lumber, gloves for handling but **not** for power
  tools, a stable work surface, and a first aid kit on site. Stated physical limitations now come
  with accommodations to offer rather than only an instruction to take them into account.
- Domain 5 gains the practices and red flags behind the tolerances: measure twice from a consistent
  reference point, 3-4-5 for square, account for material thickness explicitly, test-fit before
  assembly. Red flags: a safety-critical dimension measured once, imprecision in the stated
  dimension itself, accumulating error across a multi-step build, and no written cut list.
- A short record-keeping section: receipts for structural timber, fixings and finishes as the only
  durable proof that what went in is what was approved at the gate, and photographs of connections
  that end up hidden.
- **`reference/field-notes.md` gains the craft content**: the cutting checklist (blade depth set to
  material thickness plus about 3mm, roughly 3 seconds to full speed before contact, midpoint
  on-line check, wait for the blade to stop before moving, 20-25 minutes per large panel); the
  wrong-cut decision table (under 3mm carry on if non-structural, 3-6mm stop and evaluate, over 6mm
  re-cut) plus reject warped stock and stop on a wrong delivery rather than substituting at the
  bench; nominal versus actual timber and sheet sizes; the plywood grade time trade-off (roughly 3
  extra hours for construction grade against about 30 minutes for pre-sanded); a tiered kit list;
  break mechanics (warn at 40 minutes, stop at 45, never past 60, 15-minute break, 5-minute
  micro-break every 20-30); task sizing with never more than 90 minutes continuous and ending on a
  completion rather than mid-task; re-asking energy after each break with named low-energy work and
  ending the day early as a legitimate outcome; and a pre-break workspace safety check.
- **The build repo's own `reference/` folder is now a documented layer.** A build repo commonly
  carries a tool inventory, supplier and pricing notes, accumulated tips and personal working
  patterns. The skill reads these when present and relevant, in particular
  `reference/tool-inventory.md` for the Domain 3 tools check, and never requires or creates them.
  The two reference layers are kept explicitly distinct: this plugin's `reference/` is generic and
  public and ships with the skill, while the build repo's `reference/` is the builder's own and
  stays in their repo. Personal data (what they own, where they shop, what they paid, how they
  work) belongs to the second and must never be copied into the first.
- **`reference/field-notes.md` gains the workshop craft** harvested from a live build repo's own
  tips glossary rather than from the retired suite: clamping when you are short of clamps (gravity
  clamping with a 40kg sleeper, ratchet straps, drilling pilot holes while flat), trestle stability,
  wood filler technique (push deep, overfill 2-3mm because it shrinks, one swipe at 45 degrees,
  then leave it), painting and finishing (end grain first while the brush is loaded, prime in the
  morning and topcoat in the afternoon, never prime late outdoors, a damp cotton t-shirt instead of
  a tack cloth), the story stick for repeated measurements, shadow boards, sawdust as a slip
  hazard, battery rotation, pre-flight gathering, photographing before moving anything, flip-stack
  sanding, board butter for leftover filler, and seized-clamp recovery. Personal framing was
  stripped on the way in: nothing about a specific injury or diagnosis carries into the public
  skill.
- **Scan-first triage.** Triage now opens by scanning every project in `projects/active/` rather
  than starting from a project the request happened to name: read each `state.md`'s header line
  and `READ FIRST` band only (not whole files, not `progress-log.md`), then select - zero active
  goes to the start flow, exactly one resumes it, two or more asks once with at most four options
  ordered by most recently updated. This is the "continue my build" entry point: one request that
  works out where you are, instead of five modes inferred from phrasing.
- A safety-gate check at triage time, separate from the gate itself. One read of `safety.md` on
  every pass, and if the project is safety-critical with no recorded PASS, every cut, drill,
  fixing and assembly is treated as blocked. **Fail closed**: a missing or unreadable `safety.md`
  blocks, and is never read as a PASS or as silence. The full five-domain evaluation still runs
  inline and is never handed to a separate agent. Cheap check every time, expensive evaluation
  only when it fails.
- Two robustness rules the scan needs because real repos contain both cases: the `**Updated**`
  header is not at a fixed line number, so scan the top of the file for the marker rather than
  indexing a line; and a project folder with no `state.md` pre-dates the schema and is reported as
  archived rather than treated as an error.
- A not-found branch in triage (step 2). After a failed lookup the skill lists both project
  directories, checks for a near-miss slug, and pulls, and only then asks an open question. It is
  explicitly barred from offering to start fresh over state it has not found. This was the
  proximate cause of the observed failure: five empty searches led to a closed three-option
  question that offered "start fresh" while the real `state.md` was committed in the repo.

### Fixed
- The project layout section told the model to hand-update a top-level `PROJECTS.md` index when a
  project was created or moved. That instruction produced the drift it was meant to prevent: in
  the reference build repo the index listed three completed projects as active with dead links,
  and omitted both live projects. `PROJECTS.md` is now documented as derived output that is never
  a source of truth, to be regenerated by the repo's own script if it ships one and otherwise left
  alone.
- Mode 3 read the whole of the append-only `progress-log.md` while Mode 2 correctly read only the
  tail. Mode 3 now reads the last ~10 entries, and the layout section gains a rotation rule
  (archive to `progress-log-<year>.md` past roughly 50 entries).

## [1.0.1] - 2026-07-25

### Added
- diy-build-companion: `## First: triage the request` section, inserted between the Drive
  layout section and `## Modes`. Mode selection, the safety-critical determination, and the
  Drive write-capability check were previously implicit or buried inside individual modes;
  this lifts all four decisions into one explicit classify-first step so scope and safety are
  settled before any mode body runs. No behaviour change.

### Fixed
- Version metadata for the change above, which merged without the five-file update. Recorded
  here rather than backdated into 1.0.0 so the release history stays honest.

## [1.0.0] - 2026-06-14

### Added
- Initial release of the standalone-skills plugin.
- diy-build-companion skill: plan and run DIY builds with energy-aware work blocks, enforced
  breaks, cross-device project state in Google Drive, and an inline child-safety veto gate.
- Self-check rule in diy-build-companion: never present a design visual that is not to scale;
  lead with a to-scale prototype (elevation plus plan), then to-scale finish swatches.
