# Visual design reference

What the design evaluator looks for in any visual artifact: a web page, an HTML tool, a slide, a diagram or a document layout. Terminal panes, dashboards and status lines have their own reference, [terminal-and-dashboard-design.md](terminal-and-dashboard-design.md), which builds on this one.

Each section gives the principle, what good looks like, and the faults that show up most often. Judge what the artifact is for first: a dense operations dashboard and a one-message landing page are held to different densities, not different standards.

## 1. Hierarchy

The eye should land on the most important thing first, then the next, in the order the reader needs them.

- One focal point per screen or section. If everything is bold, nothing is.
- Hierarchy comes from size, weight, position and space before it comes from colour.
- One primary action per view. Secondary actions are quieter (outline, muted, smaller), not just placed further away.
- Headings say what the section holds, so a reader can scan headings alone and know the page.

Common faults: three things competing for first look; a heading weaker than the body under it; a destructive action styled as the primary one; a page that only makes sense read top to bottom.

## 2. Layout, grid and space

- Things that line up look related. Pick a small set of alignment lines and keep to them.
- Use a spacing scale (for example 4, 8, 16, 24, 32) and nothing in between. Odd one-off gaps read as mistakes.
- Space shows grouping: less space inside a group than between groups (proximity). A border is the second choice, not the first.
- Line length for prose: about 45 to 75 characters.
- Leave room. Crowding is the most common way a competent layout looks cheap.

Common faults: two near-identical gaps (14 and 16) on one screen; a label closer to the field above than its own; cards with mismatched inner padding; centred body text.

## 3. Type

- Two typefaces at most, usually one. Hierarchy comes from a short type scale (three to five sizes) and two or three weights.
- Body text at a comfortable size (16px on the web) with line height around 1.4 to 1.6.
- Sentence case for headings and buttons. Upper case only for short labels, with a little letter spacing.
- Numbers that are compared sit in tabular figures and right-aligned.

Common faults: six sizes on one page; bold used for emphasis inside every paragraph; light grey thin text on white.

## 4. Colour

- Colour by role, not by taste: a neutral base, one accent for action and focus, and status colours (ok, warn, fail) used only for status.
- Text contrast at least 4.5:1 (3:1 for large text and for the edges of controls). Check both light and dark themes when the artifact has both.
- Colour never carries meaning alone: pair it with a mark, a word or a shape.
- Fewer colours read as more designed. A palette needs one hue doing most of the work.

Common faults: the accent colour on decoration so it no longer means "act here"; a warning colour on a plain note; a dark theme that is the light theme inverted, with pure black and glaring white.

## 5. Consistency and restraint

- The same thing looks the same everywhere: one button style per role, one way to show a link, one icon set, one corner radius.
- Every element earns its place. Decoration that does no job (a gradient, a shadow, an icon beside every heading) is noise.
- Reuse the system the artifact belongs to (a design system, a theme, a pane pattern) before inventing a style.

Common faults: two styles of card on one page; an emoji as an icon next to a proper icon set; a one-off colour that matches nothing.

## 6. States and edges

A design is not finished at the happy path.

- Empty: says what is missing and the one thing to do next.
- Loading or waiting: shows something at once, keeps the layout from jumping when content arrives.
- Error: says what failed and how to fix it, in plain words, near where it happened.
- Overflow: long names, big numbers, many items and narrow widths all have a planned answer (wrap, cut with an ellipsis, scroll a window).
- Interactive states: hover, focus (visible), pressed and disabled are all designed, and focus is never removed.

Common faults: a blank area while data loads; an error shown as raw tool output; a long name pushing a button off screen; a missing focus ring.

## 7. Words are design

- Labels are short and say what happens: "Save draft", not "Submit".
- One word for one thing across the whole artifact.
- Microcopy (empty states, errors, hints) is written, not left as defaults.

## Further reading

- Refactoring UI (Wathan and Schoger): hierarchy, spacing and colour, practically.
- Butterick's Practical Typography: type sizes, line length, spacing.
- WCAG 2.2 success criteria 1.4.3 (contrast), 1.4.11 (non-text contrast) and 2.4.7 (focus visible).
