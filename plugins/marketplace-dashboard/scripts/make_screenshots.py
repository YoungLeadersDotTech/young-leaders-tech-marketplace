#!/usr/bin/env python3
"""Draw illustrated (not captured) full-screen Dashboard views as SVG, with made-up content.
Usage: python3 make_screenshots.py <out dir>   (the README's docs/screenshots folder)
Writes dashboard-feed.svg, config.svg and dashboard-narrow.svg. Every name drawn is made up."""
import sys
from pathlib import Path
from xml.sax.saxutils import escape

BG, FG, DIM, ACC, OK, WARN, ORG = "#1e1f29", "#e6e6ee", "#8a8fa8", "#8be9fd", "#50fa7b", "#f1c40f", "#ffb86c"
BAR = "#2b2d3f"
CW, LH = 8.4, 19
CHAT_W = 96
MIN_ROWS = 38

def L(*runs):
    return [(r, FG) if isinstance(r, str) else r for r in runs]

def rule(title, width, tail=""):
    t = f"── {title} "
    fill = width - len(t) - (len(tail) + 1 if tail else 0)
    runs = [(t + "─" * fill, ACC)]
    if tail:
        runs.append((" " + tail, ACC))
    return runs

def row(name, folder, ident, state, where, hot=False):
    col = OK if state in ("busy", "command") else FG
    return L(("  ", FG), (f"{name:<22}", FG), (f"{folder:<24}", OK if hot else FG),
             (f"{ident:<10}", DIM), (f"{state:<9}", col), (where, FG))

def header():
    return L(("  " + f"{'Session':<22}{'Folder':<24}{'Id':<10}{'State':<9}Where", DIM))

CHAT = [
    L(("● ", FG), "The Dashboard update is installed. Run /reload-plugins and the pane picks it up."),
    L(),
    L("  - ", ("Dashboard 0.55.8:", FG), " installed. Session control, Next steps and Config are built in."),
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
    L(("12 tasks (9 done, 1 in progress, 2 open)", DIM)),
    L(("■ ", ORG), ("Update the Dashboard", FG)),
    L(("■ ", ORG), ("Reload plugins", FG)),
    L(("□ ", FG), ("Tick the planner marketplace  › blocked by #3", DIM)),
    L(("□ ", FG), ("Re-check the inbox panel  › blocked by #4", DIM)),
    L(("  … +8 completed", DIM)),
]

TABS = ["home", "diy-shed", "garden", "mod-builder", "dashboard", "inbox", "planner", "talk-coach", "readme", "terminal"]
ACTIVE = "dashboard"

FEED_W = 80
SESSIONS = [
    ("dashboard-update", "~/projects/dashboard", "a41c09de", "idle", "bg (you)", True),
    ("diy-shed-build", "~/projects/shed", "7be2d315", "busy", "tab", False),
    ("garden-beds", "~/projects/garden", "c93f1a70", "idle", "tab", False),
    ("mod-builder-pane", "~/projects/mods", "1d58e6b4", "busy", "tab", False),
    ("inbox-triage", "~/projects/inbox", "e0a7732c", "idle", "tmux", False),
    ("weekly-planner", "~/projects/planner", "5f2c8b19", "idle", "tab", False),
    ("talk-coach", "~/projects/talk", "3a90d6e4", "idle", "tab", False),
    ("readme-refresh", "~/projects/readme", "b7164c02", "idle", "tmux", False),
    ("terminal-setup", "~/projects/terminal", "f2e8109a", "idle", "tab", False),
    ("prompt-audit", "~/projects/audit", "68c3a7d1", "idle", "tmux", False),
    ("sketchup-bench", "~/projects/bench", "0d4b95fe", "command", "tab", False),
    ("skills-authoring", "~/projects/skills", "94a1e37b", "idle", "tmux", False),
    ("opencode-sync", "~/projects/opencode", "d8f50c63", "idle", "tab", False),
    ("html-handout", "~/projects/handout", "2c76b8a5", "idle", "tmux", False),
    ("birthday-emails", "~/projects/emails", "e91d3f08", "idle", "tab", False),
    ("scratch", "/tmp/scratch", "7a05c4b2", "idle", "tab", False),
]

def feed_pane():
    p = [
        L(("Marketplace Dashboard ", FG), ("0.55.8", DIM)),
        L(("[ Refresh (f) ]", ACC), " ", ("[ Reload plugins (u) ]", ACC)),
        L(("  View: ( ) Feed (•) One at a time", FG)),
        L(("  Feed shows every panel in one list. One at a time shows one panel.", DIM)),
        L("  ", ("■", OK), " Session control  ", ("□", FG), " Next steps  ", ("□", FG), " Decision  ", ("□", FG), " Plan  ", ("□", FG), " Config"),
        L("  ", ("□", FG), " DIY build  ", ("□", FG), " Garden notes  ", ("□", FG), " Inbox triage  ", ("□", FG), " Weekly planner"),
        L(("[ Turn all on ]", ACC)),
        L(),
        rule("Session control (16, pinned): 2 busy", FEED_W, "[ Unpin ]"),
        L(("  Press a session to message it, open its tab or reload its plugins. Id is the", DIM)),
        L(("  start of the session id. Where is the tab or tmux session it runs in.", DIM)),
        header(),
    ]
    for i, s in enumerate(SESSIONS):
        p.append(row(*s[:5], hot=s[5]))
        if i == 8:
            p.append(L(("[ Message ]", ACC), " ", ("[ Go to tab ]", ACC)))
    p.append(L(("[ Show fewer ]", ACC)))
    return p

SCREENS = {
    "dashboard-feed": ("Dashboard: one panel at a time", FEED_W, ACTIVE, feed_pane()),
    "config": ("Config: ticks and picks, never free text", FEED_W, ACTIVE, [
        L(("Marketplace Dashboard ", FG), ("0.55.8", DIM)),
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
        rule("Not shown", FEED_W),
        L(("  example-marketplace: unticked in Config", DIM)),
        L(("[ Show ]", ACC)),
    ]),
    "dashboard-narrow": ("The same pane at 54 columns", 54, ACTIVE, [
        L(("Marketplace Dashboard ", FG), ("0.55.8", DIM)),
        L(("[ Refresh (f) ]", ACC), " ", ("[ Reload plugins (u) ]", ACC)),
        L(("  View: (•) Feed ( ) One at a time", FG)),
        L(),
        rule("Plan", 54),
        L("  ▸ Phase 3: Build the pane ", ("(done 2/2) ↗", ACC)),
        L("  ▸ Phase 4: Docs and ship ", ("(done 0/2) ↗", ACC)),
        L("      Write the README ", ("#12 ↗", ACC)),
        L(("[ Open in terminal ]", ACC)),
        L(),
        rule("Not shown", 54),
        L(("  Inbox triage: needs a newer Dashboard", DIM)),
    ]),
}

TOP = 30  # menu bar height

def text(x, y, col, s, size=14, anchor=None):
    extra = f' text-anchor="{anchor}"' if anchor else ""
    return (f'<text x="{x:.1f}" y="{y}" fill="{col}" font-family="Menlo,Consolas,monospace" '
            f'font-size="{size}" xml:space="preserve"{extra}>{escape(s)}</text>')

def draw(caption, pane_w, active, pane):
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
    o.append(text(20, div_y + 26, ACC, "❯ ") + text(20 + 2 * CW, div_y + 26, FG, "Which of my panels are greyed out, and why?"))
    o.append(text(20, div_y + 48, DIM, "  ⏵⏵ accept edits on (shift+tab to cycle)"))
    o.append(text(W - 12, H - 10, DIM, "illustration with made-up names, regenerated each release", 10, "end"))
    o.append("</svg>")
    return "\n".join(o)

if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name, (cap, width, active, pane) in SCREENS.items():
        p = out / f"{name}.svg"
        p.write_text(draw(cap, width, active, pane), encoding="utf-8")
        print(p)
