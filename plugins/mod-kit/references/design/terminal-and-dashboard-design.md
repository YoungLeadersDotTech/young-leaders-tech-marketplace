# Terminal and dashboard design reference

What the design evaluator looks for in a Claude Code mod (a pane, band, status line or Dashboard panel) and in any terminal layout: a TUI, a CLI's output, a status bar or a text dashboard. It applies the principles in [visual-design.md](visual-design.md) to a grid of character cells.

This marketplace's house rules for mod panes are in the pane design pattern, `skills/mod-builder/references/pane-design.md` in this plugin. Where it sets a rule (the three columns, the marks, the colour roles), score against it; this file explains why those rules exist and covers what it does not.

## 1. The grid is the character cell

- Every position is a whole column. There is no half step, so alignment is either exact or visibly wrong.
- Width is measured in terminal cells, not characters: a CJK character or most emoji take 2 cells, a combining mark none. A layout measured with string length breaks on the first wide character.
- Pick a few indent columns and keep to them (the pane pattern uses 0, 2 and 4). A line that starts at column 3 or 5 reads as an accident.
- Build for the narrowest real width first. For a pane beside the chat that is 62 columns, the width the pane pattern's wiring test checks; a status line shares its row with other segments.
- Nothing should wrap by accident. A line the terminal wraps for you lands at column 0 and breaks every column rule. Wrap on purpose at a space, and carry on under the line's own start.

Common faults: a table that fits at 120 columns and shreds at 62; a right-aligned value pushed onto the next line; a box border that misses its corner by one cell because an emoji sat inside it.

## 2. Hierarchy without type sizes

A terminal has one font size, so hierarchy comes from what is left:

- **Position and space**: headings at the left edge, content indented under them, a blank line between groups. Space is the strongest tool here, as on paper.
- **Weight and style**: bold for headings and labels, italic and the muted colour role for hints and empty or waiting lines, dim for quiet secondary buttons, finished rows and a kept last result, inverse for the active tab or selection.
- **Colour by role**: a small fixed set (the pane pattern's `ok`, `warn`, `fail`, `info`, `heading`, `command`, `muted`, `text`), taken from the theme, never a colour set per line.
- **Rules and box drawing**: one horizontal rule to start a panel is enough (the pane pattern's panel heading); a section inside a panel needs only a bold heading and a blank line before it. Full boxes round every panel cost two columns and four corners each, and nest badly.

Common faults: every line bold; colour used to make a pane look lively rather than to mean something; boxes inside boxes eating a fifth of the width.

## 3. Density and scanning

Dashboards are read at a glance, often in the corner of the eye.

- One line per item. A list row that wraps to two lines halves what fits and breaks scanning.
- Put the status where the eye checks it: a mark at the start (`✓ ! ✗`) or a badge at the end, the same place on every row.
- Line up values in columns so a change stands out (numbers right-aligned).
- Fold what is finished or fine into one line that opens, so what needs attention is what shows.
- A long list shows a window around the selection with "N more above" and "N more below", and says what it left out and why.
- Show change, not just state, when the person watches over time: a count that moved, a time since.

Common faults: a wall of green ticks hiding the one failure; counts with no unit or context; the same status said in two places.

## 4. Marks, glyphs and colour

- Few marks, each with one meaning. Status takes only `✓`, `!` and `✗`; the pane pattern's row glyphs (`·` for a leaf or a task not done, `▸` and `▾` to expand and fold, `›` for the selected row, `↗` to open) mark structure, not status. Any other bullet or emoji is noise.
- Glyphs must render in common terminal fonts. Box-drawing characters and simple arrows are safe; Nerd Font icons are not unless the artifact says it requires them.
- Colour must survive the person's theme. Every colour comes from a named role in the theme module (`theme.ts` in the kit), which maps it to the theme's colours, so a light theme, a dark theme and a theme the person picks in Claude Code all still read. A colour name or value written into a line, even an ANSI one like `yellow`, skips the theme. Muted text still needs 4.5:1 against the background.
- Never rely on colour alone: a `✗` and the word for what failed, not just red text.
- Yellow (warn) means "you need to act". Using it for notes trains people to ignore it.

## 5. Controls and focus

- Brackets mean an action: `[ Refresh ]`. A row you move through is plain and the focus highlight shows where you are.
- One main action per question; secondary controls (pin, copy, close) are dim until focused.
- A safe action's hotkey sits inside its button (`[ Refresh (f) ]`, `[ Copy (c) ]`); how to move around the pane goes in one muted line under the list, not on every row. A button that answers or approves something never gets a single-letter hotkey: the next letter typed would press it.
- The selected item's detail sits in one place, under a heading that names it, and nothing on screen repeats it.

## 6. States in a terminal

- Draw first. Something appears the moment the pane opens (a heading and a "Checking..." line), then fills in. A blank pane reads as broken.
- Keep the last result, dimmed, while a refresh runs, so the layout does not jump.
- Empty: what is missing and the one command that fixes it, with a Copy button.
- Failed: a mark and fixed words that say what failed and how to fix it, never a tool's raw output or a stack trace.
- Several panels waiting on the same thing fold into one line that names them.

## 7. Status lines and bands

- A status line is a single row shared with other segments: every character must earn its place. Short labels, no sentences.
- Order segments by how often the person checks them, most-checked first.
- Separators are consistent (one glyph or two spaces), and a segment's width should not jitter as its value changes (pad numbers).
- A value with a threshold (usage, context, cost) changes colour at the threshold, and only there.

## 8. How to judge without seeing it

The evaluator reads code, not pixels. To picture a pane:

- Find where lines are built (the layout helpers, `Text` and `Box` elements) and note each line's start column and what sets its width.
- Look for the width test (the pane pattern's 62-column wiring test) and what it checks.
- Read the empty, waiting and failed branches as carefully as the happy path: they are what people see first and most.
- When a screenshot, a recorded frame or a test snapshot exists, use it, and say which you used.
