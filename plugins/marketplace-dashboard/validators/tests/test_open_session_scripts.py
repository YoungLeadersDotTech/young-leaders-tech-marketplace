"""The sessions sidebar's Open button drives the terminal with AppleScript (hooks/open-session.ts) and a
launcher script (scripts/open-in-tab.sh). A script that does not compile only shows when a person presses
the button, so each one is compiled here (macOS only), and the launcher is run with stand-in commands.
Seen live 2026-11-14: `named` and `titled` are words AppleScript will not take as variable names."""
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SOURCE = (ROOT / "hooks" / "open-session.ts").read_text()
# The five scripts live in the terminal table (hooks/terminals.ts); open-session.ts builds every call.
SCRIPT_SOURCE = (ROOT / "hooks" / "terminals.ts").read_text()
LAUNCHER = ROOT / "scripts" / "open-in-tab.sh"
SCRIPTS = ["GHOSTTY_FOCUS", "TERMINAL_FOCUS", "TERMINAL_READ", "GHOSTTY_NEW_TAB", "TERMINAL_NEW", "GHOSTTY_TITLES", "GHOSTTY_FIND", "GHOSTTY_READ", "GHOSTTY_TYPE"]

OSACOMPILE = shutil.which("osacompile")
BASH = shutil.which("bash") or "/bin/bash"

def array_body(name):
    body = re.search(r"const %s = \[(.*?)\]\n" % name, SCRIPT_SOURCE, re.S)
    assert body, name
    return body.group(1)

def script_lines(name):
    return re.findall(r"'((?:[^'\\]|\\.)*)'", array_body(name))

@pytest.mark.parametrize("name", SCRIPTS)
def test_each_applescript_is_fixed_text_with_a_run_handler(name):
    lines = script_lines(name)
    assert lines[0] == "on run argv" and lines[-1] == "end run"
    assert not any("${" in line for line in lines), "a value spliced into the script"
    # Every item is one single-quoted string: no template literal, no concatenation, nothing left over.
    rest = re.sub(r"'((?:[^'\\]|\\.)*)'", "", array_body(name))
    assert set(rest) <= set(", \n"), "an item that is not a plain single-quoted line: %r" % rest.strip()

@pytest.mark.skipif(OSACOMPILE is None, reason="AppleScript is macOS only")
@pytest.mark.parametrize("name", SCRIPTS)
def test_each_applescript_compiles(name, tmp_path):
    # Ghostty's own words only compile where Ghostty is installed.
    if name.startswith("GHOSTTY") and not Path("/Applications/Ghostty.app").exists():
        pytest.skip("Ghostty is not installed")
    args = [OSACOMPILE, "-o", str(tmp_path / "x.scpt")]
    for line in script_lines(name):
        args += ["-e", line]
    done = subprocess.run(args, capture_output=True, text=True)
    assert done.returncode == 0, done.stderr

def run_launcher(tmp_path, *argv):
    """Stand-ins for the login shell, claude and tmux record what they were asked to run."""
    log = tmp_path / "log"
    # Named zsh: the launcher runs its commands through zsh when the login shell is not a POSIX one.
    shell = tmp_path / "zsh"
    shell.write_text('#!/bin/bash\nif [ "$1" = "-lic" ]; then echo "run: $2 | $4 | CLAUDE_VARS=$(env | grep ^CLAUDE | grep -vc ^CLAUDE_CONFIG_DIR=) | CFG=${CLAUDE_CONFIG_DIR:-}" >> "%s"; else echo "login shell" >> "%s"; fi\n' % (log, log))
    shell.chmod(0o755)
    env = dict(os.environ, SHELL=str(shell), CLAUDE_CODE_CHILD_SESSION="1", CLAUDE_X="y", CLAUDE_CONFIG_DIR="/cfg")
    done = subprocess.run([BASH, str(LAUNCHER), *argv], capture_output=True, text=True, env=env)
    return done, (log.read_text() if log.exists() else "")

def test_the_launcher_attaches_with_no_claude_variables_and_leaves_a_login_shell(tmp_path):
    done, log = run_launcher(tmp_path, "attach", "ab12cd34")
    assert done.returncode == 0
    # Every CLAUDE* variable is dropped except CLAUDE_CONFIG_DIR, which claude attach needs to find the job.
    assert 'claude attach "$1" | ab12cd34 | CLAUDE_VARS=0 | CFG=/cfg' in log and log.startswith("run: ")
    assert log.strip().endswith("login shell")

def test_the_launcher_attaches_to_the_exact_tmux_session(tmp_path):
    _, log = run_launcher(tmp_path, "tmux", "sat-d2")
    assert 'run: tmux attach -t "=$1" | sat-d2' in log

def test_the_launcher_opens_a_folder_in_a_login_shell_there_and_runs_no_command(tmp_path):
    """Panel contract 8, a tree node's Open in terminal: the tab changes to the folder and leaves a login shell, nothing else."""
    folder = tmp_path / "plan-a"
    folder.mkdir()
    shell = tmp_path / "zsh"
    shell.write_text('#!/bin/bash\necho "login shell in $(pwd -P) args: $*" >> "%s"\n' % (tmp_path / "log"))
    shell.chmod(0o755)
    env = dict(os.environ, SHELL=str(shell), CLAUDE_CODE_CHILD_SESSION="1", CLAUDE_X="y", CLAUDE_CONFIG_DIR="/cfg")
    done = subprocess.run([BASH, str(LAUNCHER), "folder", str(folder)], capture_output=True, text=True, env=env)
    assert done.returncode == 0
    log = (tmp_path / "log").read_text()
    assert f"login shell in {folder.resolve()} args: -l" in log
    assert log.count("\n") == 1

@pytest.mark.parametrize("bad", ["relative/dir", "/does/not/exist", "/tmp/a b", "/a/../b", "-x", "", "/tmp/$(id)"])
def test_the_launcher_does_not_change_to_a_folder_that_is_not_plain_and_real(tmp_path, bad):
    shell = tmp_path / "zsh"
    shell.write_text('#!/bin/bash\necho "login shell in $(pwd -P)" >> "%s"\n' % (tmp_path / "log"))
    shell.chmod(0o755)
    env = dict(os.environ, SHELL=str(shell))
    done = subprocess.run([BASH, str(LAUNCHER), "folder", bad], capture_output=True, text=True, env=env, cwd=tmp_path)
    assert "not a usable folder" in done.stderr
    # A shell is still left behind, where the tab started, not in the named folder.
    assert f"login shell in {tmp_path.resolve()}" in (tmp_path / "log").read_text()

@pytest.mark.parametrize("bad", ["a b", "x;rm", "$(id)", "", "--help", "-x"])
def test_the_launcher_runs_nothing_for_a_name_that_is_not_plain(tmp_path, bad):
    done, log = run_launcher(tmp_path, "attach", bad)
    assert "run:" not in log
    assert "not a usable name" in done.stderr
    # The shell left behind starts without the CLAUDE* variables too.
    assert "login shell" in log

def test_every_osascript_call_ends_its_options_before_the_values():
    # lines() adds '--' after the script, and every argv is built with lines().
    assert "const lines = (script: string[]) => [...script.flatMap(l => ['-e', l]), '--']" in SOURCE
    # Every use of OSA outside its own definition is an argv built with lines().
    uses = [m.start() for m in re.finditer(r"\bOSA\b", SOURCE)]
    built = [m.start() for m in re.finditer(r"\[OSA, \.\.\.lines\(", SOURCE)]
    # One for a new tab, two for a focus (found by tty or by title), one for Reload plugins in Terminal (0.12.0), one
    # for Reload all's read of a Terminal tab (0.29.0), and four for a terminal found by id (0.46.0: its titles, the
    # marker find, the screen read and the typing; the title-found reload is gone), and one for a tree node's Open in
    # terminal button (panel contract 8: a new tab in a folder).
    assert len(uses) == len(built) + 1 and len(built) == 10

def test_the_id_scripts_do_only_their_one_job():
    # The titles and find scripts only read; the screen read never types and never uses paste or open (paste would type
    # the path into the session); the typing script types the fixed text or Enter and nothing else.
    for name in ("GHOSTTY_TITLES", "GHOSTTY_FIND"):
        script = "\n".join(script_lines(name))
        for word in ("input text", "send key", "perform action", "focus", "activate", "clipboard"):
            assert word not in script, (name, word)
    # Inside `tell application "Ghostty"` the bare word `tab` is Ghostty's tab class, not a tab character (seen live
    # 8 Dec 2026: the titles came back with no separator, so no title was ever put back).
    titles = script_lines("GHOSTTY_TITLES")
    assert not any(re.search(r"(?<![A-Za-z])tab(?![A-Za-z])", line) for line in titles), "bare tab in GHOSTTY_TITLES"
    assert any("character id 9" in line for line in titles)
    read = "\n".join(script_lines("GHOSTTY_READ"))
    assert 'perform action "write_screen_file:copy,vt"' in read
    for word in ("input text", "send key", "focus", "activate", ":paste", ":open"):
        assert word not in read, word
    typed = "\n".join(script_lines("GHOSTTY_TYPE"))
    assert re.findall(r'input text "([^"]*)"', typed) == ["/reload-plugins"]
    assert re.findall(r'send key "([^"]*)"', typed) == ["enter"]
    assert "perform action" not in typed and "clipboard" not in typed
    # The title-found focus script never types since 0.46.0.
    focus = "\n".join(script_lines("GHOSTTY_FOCUS"))
    assert "input text" not in focus and "send key" not in focus

def test_the_screen_read_never_keeps_a_screen_path_and_restores_a_late_one():
    # Review of PR 708 (important 1 and 3): a clipboard already holding a screen.txt path (another read's) is never saved,
    # so it is never put back; and a path that lands after the poll still gets the person's text put back and is
    # returned, so the file is deleted.
    lines = script_lines("GHOSTTY_READ")
    read = "\n".join(lines)
    save = lines.index('if hadText then set saved to (the clipboard as text)')
    assert lines[save + 1] == 'if saved ends with "/screen.txt" then set saved to ""'
    loop_end = lines.index("end repeat", save)
    late = lines[loop_end + 1:loop_end + 8]
    assert late == [
        'if p is "" then',
        "delay 1",
        "try",
        "set p to (the clipboard as text)",
        "end try",
        'if not ((p ends with "/screen.txt") and (p is not saved)) then set p to ""',
        "end if",
    ]
    assert read.index("delay 1") < read.index('if (p is not "") and (now is p) then set the clipboard to saved')

def test_the_terminal_read_script_only_reads():
    # Reload all decides from this text, so the script must never act on the tab: no typing, no focus, no activate.
    lines = script_lines("TERMINAL_READ")
    script = "\n".join(lines)
    assert "contents of tab j of window i" in script
    for word in ("do script", "keystroke", "send key", "input text", "set selected", "set index", "activate"):
        assert word not in script, word

@pytest.mark.skipif(not Path("/usr/bin/osascript").exists(), reason="AppleScript is macOS only")
@pytest.mark.parametrize("value", ["-x", "-ereturn 5", "--", "a\"b", "line\nbreak", "$(id)"])
def test_osascript_hands_a_hostile_value_back_byte_for_byte_after_the_end_of_options(value):
    done = subprocess.run(["/usr/bin/osascript", "-e", "on run argv", "-e", "return item 1 of argv", "-e", "end run", "--", value], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    assert done.stdout[:-1] == value
