# Changelog

All notable changes to the no-notes-talk-coach plugin.

## [1.1.0] - 2026-11-18

### Changed
- **`--brand` pages get a skip link and 44px tap targets** (brand build only; the default build is unchanged). A `Skip to content` link is the first element in the page, styled by the site's `.sb-skip` rule in `/brand.css`; buttons and tick-box labels are at least 44px tall. Output still matches the gallery page byte for byte.
- **`--brand` pages no longer carry their own site bar rules.** The Young Leaders site bar (logo, nav, Subscribe) is one component in `/brand.css`, so the brand variant drops the template's `.sitebar` and `.sb-*` rules and the script line that set `--sb-brand`. The self-contained build keeps them. The template wraps them in `BRAND_OFF` blocks. A test checks the brand variant has none, and (with `NO_NOTES_GALLERY_TILE` set to the gallery tile folder) that the generator output equals the gallery page byte for byte.

### Added
- **`--brand` build option**: the page takes its colours and fonts from `/brand.css` and
  `/fonts/` on the site that serves it (the Young Leaders in Tech brand, with a maroon accent, League
  Spartan 700 on large headings, Inter for body text) instead of its built-in palette. The cue
  word and the big drill cue use League Spartan; small bold labels use Inter 600. Print uses the
  brand's white-paper block.
- Fourteen tests across the brand build changes (63 before, 77 now). The default build is unchanged and still self-contained, the brand build uses the
  site files and drops the built-in palette, the display font stays on large type only, both
  variants have balanced CSS and no leftover markers, Windows line endings in a template string
  still select one variant, talk text that looks like a template marker is left alone, and the CLI
  flag works.

### Notes
- **Off by default.** Without `--brand` the output is byte-for-byte what 1.0.0 produced, so a coach
  built for someone else is still one offline file. With `--brand` and no site files, the page has no
  colours or fonts, so use it only for a page deployed next to `/brand.css`.
- The template wraps each line the brand changes in `__BRAND_OFF__` and `__BRAND_ON__` marker
  lines; the build keeps one variant and removes the markers. The variant is chosen before the talk
  is inserted.

## [1.0.0] - 2026-10-31

### Added
- **`no-notes-talk-coach` skill**: five phases (intake, shape, rehearsal pack, HTML coach, optional
  in-chat drill) with per-phase task tracking chained by `addBlockedBy`.
- **`templates/no-notes-coach.html`**: one self-contained, offline page with seven tabs (Start
  here, Method, Map, Cue cards, Script, Drill, Your talk), light and dark themes, print styles, and
  a paste box that rebuilds the whole page from any script in the browser. Opens on Start here: one
  line on what the page is, a three-step stepper (paste your talk, learn the shape, practise out
  loud, with a count of steps done), then the plan with the next step highlighted and a button per
  step to the right tab. Only one step is ever marked Next: "Paste your talk" while the example is
  loaded, and an Example tag stays by the title. On a phone the tabs sit on one row you swipe
  sideways. The default plan counts back from talk
  day (two nights before, the day before, the morning of) and includes a stopwatch timing check, a
  timed run first thing the day before, the first and last lines word for word, and a final run in
  front of one person. Each Method technique names the tab that practises it. The drill runs at real, fast or
  slow pace, the quiz can shuffle and remembers misses between visits, and the cue cards warn when
  two cues start with the same word. The ADHD tag sits on the four ADHD-specific techniques only and is
  explained once, in the Method intro. A demo talk (`"example": true`) opens with a
  "This is an example" banner and a "Use my own talk" button. Keyboard shortcuts can be switched off, focus is kept on every
  re-render, and the slide is announced once in a single live region.
- **`scripts/build_coach.py`**: validates talk JSON and injects it into the template as strict JSON
  that is safe inside a script element. Optional `--site-bar` preset (off by default) and
  `--no-em-dashes`. Optional per-slide `seconds`, a `timeLimit` for free-paced talks, and
  `plan.days` for plans longer than two days. Optional per-slide `image` (`slides/<name>.webp`,
  `.jpg` or `.png` only), shown as Map thumbnails and on the back of each cue card. Optional `video`
  (a YouTube id) for example talks: click-to-load player on the Script tab (youtube-nocookie), with a
  "See the finished talk" button on Start here; hidden once you build your own talk. Building from a script whose slide has no usable cue word (e.g. "One.") now falls back to
  "Slide n" instead of failing silently. 63 tests in
  `scripts/tests/test_build_coach.py`.
- **`reference/method.md`**: the six techniques (the four that are tailored for ADHD carry the tag),
  the recall chain, the default plan and pacing guidance.
- **`reference/site-bar-youngleaders.json`**: opt-in Young Leaders in Tech site-bar preset.
