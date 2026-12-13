"""The panes of the illustrations that show Session control, Next steps and Not shown, drawn from the pane's own wording.
Used by make_screenshots.py. Every name here is made up, except the public plugins Next steps lists."""
import textwrap

from screen_parts import ACC, DIM, FG, FEED_W, OK, PINK, WARN, L, head, not_shown, para, rule, session_top, table

def feed_pane():
    pressed = L(("    ", FG), ("[ Message ]", ACC), " ", ("[ Go to its tab ]", ACC))
    return head({"Session control"}) + session_top() + table(9, after={"terminal-setup": [pressed]}) + [
        L(("  [ Show all 16 ]", ACC)),
    ]

def message_pane():
    buttons = L(("    ", FG), ("[ Message ]", ACC), " ", ("[ Go to its tab ]", ACC), " ", ("[ Reload plugins ]", DIM))
    behind = para("Updated since it loaded: garden-notes, shed-planner", DIM, first=4, rest=6)
    return head({"Session control"}) + session_top() + table(9, marks={"garden-beds": "↻2", "weekly-planner": "↻2"},
                                                             after={"garden-beds": [buttons] + behind}) + [
        L(("  [ Show all 16 ]", ACC)),
        L(("  [ Reload all ]", ACC)),
    ]

BEHIND = {"diy-shed-build": "↻2", "garden-beds": "↻2", "inbox-triage": "↻2", "weekly-planner": "↻2",
          "talk-coach": "↻2", "readme-refresh": "↻2", "terminal-setup": "↻2"}

def target(name, ident, via="", suggestion=False):
    return L(("    ", FG), (f"{name} ({ident})" + (f" in {via}" if via else "") + (": will type (its box holds only a suggestion)" if suggestion else ""), FG))

def reload_confirm_pane():
    ask = ("Type /reload-plugins and Enter into 5 sessions? Each prompt box was read just now and is empty or holds only a suggestion. "
           "Nothing is typed until you press Type it")
    return head({"Session control"}) + session_top() + table(9, marks=BEHIND) + [
        L(("  [ Show all 16 ]", ACC)),
    ] + para(ask, WARN, first=2) + [
        L(("  Will type into (5)", DIM)),
        target("garden-beds", "c93f1a70", "Ghostty"),
        target("weekly-planner", "5f2c8b19", "Ghostty"),
        target("talk-coach", "3a90d6e4", "Terminal"),
        target("readme-refresh", "b7164c02", suggestion=True),
        target("terminal-setup", "f2e8109a", "Ghostty"),
        L(("  Skipped (3)", DIM)),
        L(("    diy-shed-build (7be2d315): it is busy. Press again when it is idle", DIM)),
        L(("    inbox-triage (e0a7732c): its prompt box could not be confirmed empty", DIM)),
        L(("    scratch (7a05c4b2): it is not in a Ghostty or Terminal tab", DIM)),
        L(("  ", FG), ("[ Cancel ]", ACC), " ", ("[ Type it into 5 ]", ACC)),
    ]

def result(ok, text):
    return L(("    ", FG), (("✓ " if ok else "! ") + text, OK if ok else WARN))

def reload_result_pane():
    return head({"Session control"}) + session_top() + table(9, marks={"diy-shed-build": "↻2", "inbox-triage": "↻2"}) + [
        L(("  [ Show all 16 ]", ACC)),
        L(("  Reload all: 5 reloaded, 3 skipped", DIM)),
        result(False, "Not typed into diy-shed-build: it is busy. Press again when it is idle"),
        result(True, "Typed /reload-plugins into garden-beds"),
        result(False, "Not typed into inbox-triage: its prompt box could not be confirmed empty"),
        result(True, "Typed /reload-plugins into weekly-planner"),
        result(True, "Typed /reload-plugins into talk-coach"),
        result(True, "Typed /reload-plugins into readme-refresh"),
        result(True, "Typed /reload-plugins into terminal-setup"),
        result(False, "Not typed into scratch: it is not in a Ghostty or Terminal tab"),
        L(("  [ Close ]", ACC)),
    ]

def step(label, command, ready=True):
    """One Next steps row: its title and command with a Copy button, or the command under the title when they do not fit."""
    mark = ("✓ ", OK) if ready else ("  ", FG)
    one = f"  {mark[0]}{label}: {command}"
    if len(one) + 1 + len("[ Copy ]") <= FEED_W:
        return [L(("  ", FG), mark, (label, FG), (f": {command}", PINK), " ", ("[ Copy ]", DIM))]
    return [L(("  ", FG), mark, (label, FG), " ", ("[ Copy ]", DIM)), L(("      " + command, DIM))]

def group(heading):
    return [L(), L(("  " + heading, ACC))]

def next_steps_pane():
    # The steps are the public marketplace's own file (.claude-plugin/next-steps.public.json), less the Dashboard's own step, which is never drawn;
    # a test holds the titles, commands and groups to that file.
    said = "8 of 9 steps ready; 1 not installed. Copy a command, then paste it in the chat."
    return head({"Next steps"}) + [rule("Next steps", FEED_W, "[ Pin ]")] + para(said) \
        + group("Everyday tools") \
        + step("Set up your macOS terminal", "/terminal-setup-macos:terminal-setup-install") \
        + step("Refresh a README", "/update-readme:update-readme") \
        + step("Turn notes into an HTML guide", "/enablement-html-renderer:enablement-html-renderer") \
        + step("Learn a talk without notes", "/plugin install no-notes-talk-coach@young-leaders-tech-marketplace", ready=False) \
        + step("Plan or resume a DIY build", "/diy-build-companion:diy-continue") \
        + group("Authors: tools for building plugins") \
        + step("Build or change a mod", "/mod-kit:mod-builder") \
        + step("Build or check a skill", "/skills-toolkit:skills-toolkit") \
        + step("Audit skills, agents and prompts", "/prompt-auditor:audit") \
        + step("Keep agents portable to OpenCode", "/opencode-sync:opencode-sync")

def not_shown_pane():
    problem = "  ✗ Inbox triage (inbox-triage): needs a newer Dashboard: this panel is for panel contract 9, this Dashboard draws up to 8"
    unticked = "its marketplace is unticked. Tick it under Show panels from these marketplaces in the Config panel to show it"
    lines = [L((ln, DIM)) for ln in textwrap.wrap(problem, width=FEED_W, subsequent_indent="  ", break_long_words=False, break_on_hyphens=False)]
    for name in ("Weekly planner (weekly-planner)", "DIY build (diy-build)"):
        lines += para(f"{name}: {unticked}", DIM, first=2, rest=4)
    return head({"Session control"}) + session_top() + table(4) + [
        L(("  [ Show all 16 ]", ACC)),
        L(),
        not_shown("Not shown (4)", "[ Minimise ]"),
    ] + lines + [
        L(("  Garden notes (garden-notes): hidden, as you chose  ", DIM), ("[ Show ]", ACC)),
    ]
