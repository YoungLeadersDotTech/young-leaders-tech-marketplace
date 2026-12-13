"""The pieces every illustration is made from: colours, the made-up sessions, and the lines the pane draws the same way on every screen.
Used by make_screenshots.py and screen_panes.py. Every name here is made up."""
import textwrap

VERSION = "0.55.16"
BG, FG, DIM, ACC, OK, WARN, ORG, PINK = "#1e1f29", "#e6e6ee", "#8a8fa8", "#8be9fd", "#50fa7b", "#f1c40f", "#ffb86c", "#ff79c6"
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

PANELS = ["Session control", "Next steps", "Decision", "Plan", "Config"]
PANELS_2 = ["DIY build", "Garden notes", "Inbox triage", "Weekly planner"]

def L(*runs):
    return [(r, FG) if isinstance(r, str) else r for r in runs]

def rule(title, width, tail=""):
    t = f"── {title} "
    fill = width - len(t) - (len(tail) + 1 if tail else 0)
    runs = [(t + "─" * fill, ACC)]
    if tail:
        runs.append((" " + tail, ACC))
    return runs

def para(text, color=FG, first=2, rest=None, width=FEED_W):
    """One paragraph wrapped at a space, the way the pane wraps it: first line at one indent, the rest hanging at another."""
    rest = first if rest is None else rest
    lines = textwrap.wrap(text, width=width, initial_indent=" " * first, subsequent_indent=" " * rest,
                          break_long_words=False, break_on_hyphens=False)
    return [L((ln, color)) for ln in lines]

def row(name, folder, ident, state, where, hot=False, mark=""):
    col = OK if state in ("busy", "command") else FG
    return L((mark.rjust(3) + " ", WARN if mark.endswith("!") else FG), (f"{name:<22}", FG), (f"{folder:<24}", OK if hot else FG),
             (f"{ident:<10}", DIM), (f"{state:<9}", col), (where, FG))

def header():
    return L(("    " + f"{'Session':<22}{'Folder':<24}{'Id':<10}{'State':<9}Where", DIM))

def squares(names, on):
    runs = ["  "]
    for i, n in enumerate(names):
        runs += [("■", OK) if n in on else ("□", FG), f" {n}" + ("  " if i < len(names) - 1 else "")]
    return L(*runs)

def head(on):
    """The top of the pane: title, the two top buttons, the view, one square a panel and Turn all on."""
    return [
        L(("Marketplace Dashboard ", FG), (VERSION, DIM)),
        L(("[ Refresh (f) ]", ACC), " ", ("[ Reload plugins (u) ]", ACC)),
        L(("  View: ( ) Feed (•) One at a time", FG)),
        L(("  Feed shows every panel in one list. One at a time shows one panel.", DIM)),
        squares(PANELS, on),
        squares(PANELS_2, on),
        L(("  [ Turn all on ]", ACC)),
        L(),
    ]

def session_top():
    help_text = ("Press a session to message it, open its tab or reload its plugins. Id is the start of the session id. "
                 "Where is the tab or tmux session it runs in. ↻N: N plugins updated since it loaded (+ 10 or more, ! Dashboard or mod-kit)")
    return [rule("Session control (16, pinned): 2 busy", FEED_W, "[ Unpin ]")] + para(help_text, DIM, first=2, rest=4)

def table(count, marks=None, after=None):
    """The session table: a mark column, then the columns, with any lines that belong under a named session."""
    marks, after = marks or {}, after or {}
    out = [header()]
    for s in SESSIONS[:count]:
        out.append(row(*s[:5], hot=s[5], mark=marks.get(s[0], "")))
        out += after.get(s[0], [])
    return out

def not_shown(count_text, button):
    return L((count_text + " ", DIM), (button, DIM))
