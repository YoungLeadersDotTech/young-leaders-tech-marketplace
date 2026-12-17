#!/usr/bin/env python3
"""Draw illustrated (not captured) full-screen Dashboard views as SVG, with made-up content.
Usage: python3 -I make_screenshots.py <out dir>   (the README's docs/screenshots folder)
Writes dashboard-feed.svg, message-a-session.svg, reload-all-confirm.svg, reload-all-result.svg, next-steps.svg,
not-shown.svg, config.svg and dashboard-narrow.svg. Every name drawn is made up, and every fixed sentence is one the pane says.
The pieces are in screen_parts.py and the panes in screen_panes.py, beside this file."""
import sys
from pathlib import Path
from xml.sax.saxutils import escape

sys.path.insert(0, str(Path(__file__).resolve().parent))

from screen_panes import feed_pane, message_pane, next_steps_pane, not_shown_pane, reload_confirm_pane, reload_result_pane
from screen_parts import ACC, DIM, FEED_W, FG, OK, ORG, WARN, VERSION, L, not_shown, rule

BAR = "#2b2d3f"
BG = "#1e1f29"
CW, LH = 8.4, 19
CHAT_W = 96
MIN_ROWS = 38

# The chat's task list. The header, the "+N completed" line and each blocker are worked out from these rows, so they cannot disagree
# (the drawing once said "9 done, 1 in progress, 2 open" over eight completed, two in progress and two open). Task numbers run on from
# the completed ones: with DONE completed, the first row drawn is task DONE + 1 and an open row waits on the row above it.
DONE = 8
TASKS = [("■", "Update the Dashboard"), ("■", "Reload plugins"), ("□", "Tick the planner marketplace"), ("□", "Re-check the inbox panel")]
assert [m for m, _ in TASKS] == sorted((m for m, _ in TASKS), key=lambda m: m != "■"), "in-progress rows come before open rows"
TASK_ROWS = [
    L((m + " ", ORG if m == "■" else FG), (t if m == "■" else t + "  › blocked by #" + str(DONE + i), FG if m == "■" else DIM))
    for i, (m, t) in enumerate(TASKS)
]
TASK_HEAD = "%d tasks (%d done, %d in progress, %d open)" % (
    DONE + len(TASKS), DONE, sum(m == "■" for m, _ in TASKS), sum(m == "□" for m, _ in TASKS))

CHAT = [
    L(("● ", FG), "The Dashboard update is installed. Run /reload-plugins and the pane picks it up."),
    L(),
    L("  - ", ("Dashboard " + VERSION + ":", FG), " installed. Session control, Next steps and Config are built in."),
    L("  - ", ("mod-kit 1.19.1:", FG), " installed with it. It carries the mod-builder skill and the validator."),
    L("  - ", ("Weekly planner panel:", FG), " listed under Not shown until you tick its marketplace in"),
    L("    Config."),
    L(),
    L("  Two things are still open:"),
    L("    - The inbox triage panel needs a newer Dashboard, so it is greyed out with the reason."),
    L("    - The DIY build panel has not been reloaded since you installed it."),
    L(),
    L("  Want me to reload plugins now?"),
    L(),
    L(("✱ Worked for 4m 12s · done 21:49", DIM)),
    L(),
    L((TASK_HEAD, DIM)),
    *TASK_ROWS,
    L(("  … +%d completed" % DONE, DIM)),
]

TABS = ["home", "diy-shed", "garden", "mod-builder", "dashboard", "inbox", "planner", "talk-coach", "readme", "terminal"]
ACTIVE = "dashboard"

SCREENS = {
    "dashboard-feed": ("Dashboard: one panel at a time", FEED_W, ACTIVE, feed_pane()),
    "message-a-session": ("Message a session: press it, press Message, type after the prompt", FEED_W, ACTIVE, message_pane()),
    "reload-all-confirm": ("Reload all: who will be typed into and who is skipped", FEED_W, ACTIVE, reload_confirm_pane()),
    "reload-all-result": ("Reload all: what each session came to", FEED_W, ACTIVE, reload_result_pane()),
    "next-steps": ("Next steps: copy a command, then paste it in the chat", FEED_W, ACTIVE, next_steps_pane()),
    "not-shown": ("Not shown: what is held back and why, with a Minimise button", FEED_W, ACTIVE, not_shown_pane()),
    "config": ("Config: ticks and picks, never free text", FEED_W, ACTIVE, [
        L(("Marketplace Dashboard ", FG), (VERSION, DIM)),
        L(("[ Refresh (f) ]", ACC), " ", ("[ Reload plugins (u) ]", ACC)),
        L(),
        rule("Config", FEED_W, "[ Pin ]"),
        L(("  marketplace-dashboard", FG)),
        L("  Show panels from these marketplaces  ", ("i", ACC)),
        L("    ", ("■", OK), " home-marketplace"),
        L("    ", ("□", WARN), " example-marketplace"),
        L(),
        L("  Terminal for new tabs  ", ("i", ACC)),
        L("    (•) auto   ( ) ghostty   ( ) terminal"),
        L(),
        L("  Type into other sessions  ", ("i", ACC)),
        L("    (•) Off   ( ) On"),
        L(),
        L(("  mod-kit", FG)),
        L("  Open Mod check at session start  ", ("i", ACC)),
        L("    (•) Off   ( ) On"),
        L(),
        not_shown("Not shown (1)", "[ Minimise ]"),
        L(("  Example panel (example-plugin): its marketplace is unticked. Tick it under", DIM)),
        L(("    Show panels from these marketplaces in the Config panel to show it", DIM)),
    ]),
    "dashboard-narrow": ("The same pane at 54 columns, with Not shown minimised", 54, ACTIVE, [
        L(("Marketplace Dashboard ", FG), (VERSION, DIM)),
        L(("[ Refresh (f) ]", ACC), " ", ("[ Reload plugins (u) ]", ACC)),
        L(("  View: (•) Feed ( ) One at a time", FG)),
        L(),
        rule("Plan", 54),
        L("  ▸ Phase 3: Build the pane ", ("(done 2/2) ↗", ACC)),
        L("  ▸ Phase 4: Docs and ship ", ("(done 0/2) ↗", ACC)),
        L("      Write the README ", ("#12 ↗", ACC)),
        L(("[ Open in terminal ]", ACC)),
        L(),
        not_shown("Not shown (1)", "[ Expand ]"),
    ]),
}

# What is typed at the prompt under the pane; a screen not named here asks the default question.
PROMPT = "Which of my panels are greyed out, and why?"
PROMPTS = {"message-a-session": "/message-session sid:c93f1a70 Can you check the bed layout before I order the soil"}

TOP = 30  # menu bar height

def text(x, y, col, s, size=14, anchor=None):
    extra = f' text-anchor="{anchor}"' if anchor else ""
    return (f'<text x="{x:.1f}" y="{y}" fill="{col}" font-family="Menlo,Consolas,monospace" '
            f'font-size="{size}" xml:space="preserve"{extra}>{escape(s)}</text>')

def draw(caption, pane_w, active, pane, prompt=PROMPT):
    for r in pane:
        assert sum(len(t) for t, _ in r) <= pane_w, (pane_w, r)
    for r in CHAT:
        assert sum(len(t) for t, _ in r) <= CHAT_W, r
    cols = CHAT_W + 3 + pane_w
    W = int(cols * CW + 40)
    rows = max(len(pane), len(CHAT), MIN_ROWS)
    top = TOP + 96
    div_y = top + rows * LH + 6
    H = div_y + 92
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="{escape(caption)} (illustration)">',
         f'<rect width="{W}" height="{H}" rx="10" fill="{BG}"/>',
         f'<rect width="{W}" height="{TOP}" rx="10" fill="{BAR}"/><rect y="10" width="{W}" height="{TOP - 10}" fill="{BAR}"/>',
         text(16, 20, FG, "Ghostty   File   Edit   View   Window   Help", 13),
         text(W - 16, 20, DIM, "Sat 12 Dec", 13, "end"),
         f'<circle cx="20" cy="{TOP + 18}" r="6" fill="#ff5f56"/><circle cx="40" cy="{TOP + 18}" r="6" fill="#ffbd2e"/><circle cx="60" cy="{TOP + 18}" r="6" fill="#27c93f"/>',
         text(W / 2, TOP + 23, DIM, caption, 12, "middle")]
    x = 20.0
    for t in TABS:
        label = f" {t} "
        w = len(label) * CW + 14
        if t == active:
            o.append(f'<rect x="{x:.1f}" y="{TOP + 36}" width="{w:.1f}" height="24" rx="12" fill="#3a3c52"/>')
        o.append(text(x + 7, TOP + 53, FG if t == active else DIM, label, 13))
        x += w + 4
    sep_x = 20 + (CHAT_W + 1) * CW
    o.append(f'<line x1="{sep_x:.1f}" y1="{top - 16}" x2="{sep_x:.1f}" y2="{div_y - 6}" stroke="{DIM}" stroke-opacity="0.5"/>')

    def emit(lines, x0):
        for i, runs in enumerate(lines):
            xx = x0
            y = top + i * LH
            for s, col in runs:
                if s:
                    o.append(text(xx, y, col, s))
                xx += len(s) * CW

    emit(CHAT, 20)
    emit(pane, 20 + (CHAT_W + 3) * CW)
    label = " dashboard-update-3c7a91e2 "
    o.append(f'<line x1="20" y1="{div_y}" x2="{W - 20}" y2="{div_y}" stroke="{DIM}" stroke-opacity="0.5"/>')
    o.append(f'<rect x="{W - 40 - len(label) * CW:.1f}" y="{div_y - 10}" width="{len(label) * CW + 8:.1f}" height="20" fill="{BG}"/>')
    o.append(text(W - 36, div_y + 5, DIM, label, 13, "end"))
    o.append(text(20, div_y + 26, ACC, "❯ ") + text(20 + 2 * CW, div_y + 26, FG, prompt))
    o.append(text(20, div_y + 48, DIM, "  ⏵⏵ accept edits on (shift+tab to cycle)"))
    o.append(text(W - 12, H - 10, DIM, "illustration with made-up names, regenerated each release", 10, "end"))
    o.append("</svg>")
    return "\n".join(o)

if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name, (cap, width, active, pane) in SCREENS.items():
        p = out / f"{name}.svg"
        p.write_text(draw(cap, width, active, pane, PROMPTS.get(name, PROMPT)), encoding="utf-8")
        print(p)
