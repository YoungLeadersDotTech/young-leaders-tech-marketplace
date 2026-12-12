"""The runner: stdlib only, runs alone, one JSON answer, exit 1 only on a fail finding."""
import json
import re
import subprocess
import sys
from pathlib import Path

import mod_validator_support as support
from mod_validator_support import make_mod

VALIDATORS = Path(__file__).resolve().parent.parent
RUNNER = VALIDATORS / "mod_validator.py"
PLUGIN = VALIDATORS.parent
PY_FILES = [p for p in VALIDATORS.rglob("*.py") if "tests" not in p.parts]

def cli(*args, cwd=None):
    """Helper for the tests in this file."""
    return subprocess.run([sys.executable, "-I", str(RUNNER), *args], capture_output=True, text=True, cwd=cwd)

def test_it_runs_alone_with_the_mod_folder_as_its_only_argument(tmp_path):
    """It runs alone with the mod folder as its only argument."""
    m = make_mod(tmp_path, {"hooks/a.ts": "const a = 1\n"})
    done = cli(str(m), "--json")
    assert done.returncode == 0, done.stderr
    out = json.loads(done.stdout)
    assert out["status"] == "pass" and out["mod"] == "demo"

def test_a_fail_finding_exits_1_and_warnings_do_not(tmp_path):
    """A fail finding exits 1 and warnings do not."""
    failing = make_mod(tmp_path / "f", {"hooks/a.ts": "const k = st.kind === 'directory'\n"})
    done = cli(str(failing), "--json")
    assert done.returncode == 1
    out = json.loads(done.stdout)
    assert out["status"] == "fail" and out["findings"][0]["rule"] == "MOD-FS-001"
    warning = make_mod(tmp_path / "w", {"hooks/a.ts": "const PANE_WIDTH = 90\n"})
    done = cli(str(warning), "--json")
    assert done.returncode == 0
    assert json.loads(done.stdout)["findings"][0]["severity"] == "warn"

def test_the_text_answer_names_rule_file_and_line(tmp_path):
    """The text answer names rule file and line."""
    m = make_mod(tmp_path, {"hooks/a.ts": "\nconst k = st.kind === 'directory'\n"})
    done = cli(str(m))
    assert done.returncode == 1
    assert re.search(r"MOD-FS-001.*hooks/a\.ts:2", done.stdout)

def test_it_exits_2_when_the_folder_is_not_a_mod(tmp_path):
    """It exits 2 when the folder is not a mod."""
    done = cli(str(tmp_path / "nowhere"))
    assert done.returncode == 2
    assert "not a mod folder" in done.stderr

def test_a_config_file_replaces_a_section_key_by_key(tmp_path):
    """A config file replaces a section key by key."""
    m = make_mod(tmp_path, {"hooks/a.ts": "const s = 'search:x'\n"}, siblings=("search",))
    config = tmp_path / "config.json"
    config.write_text(json.dumps({"gate": {"applies_to": ["demo"]}}))
    done = cli(str(m), "--json", "--config", str(config))
    assert any(f["rule"] == "MOD-GATE-001" for f in json.loads(done.stdout)["findings"])

def test_the_runner_and_its_checks_import_only_the_standard_library():
    """The runner and its checks import only the standard library."""
    allowed = {"argparse", "json", "re", "sys", "pathlib", "bisect", "importlib", "typing", "os", "dataclasses", "__future__", "checks", "mod_validator"}
    for path in PY_FILES:
        for line in path.read_text(encoding="utf-8").splitlines():
            match = re.match(r"\s*(?:from|import)\s+([A-Za-z_][\w]*)", line)
            if match:
                assert match.group(1) in allowed, f"{path.name}: {line.strip()}"

def test_nothing_in_the_validator_refers_to_the_suite_or_yaml():
    """Nothing in the validator refers to validation suite or yaml."""
    for path in list(VALIDATORS.rglob("*")):
        if path.is_file() and "tests" not in path.parts and path.suffix in {".py", ".json", ".md"}:
            text = path.read_text(encoding="utf-8").lower()
            assert not any(sep.join(("validation", "suite")) in text for sep in "-_"), path
            assert "import yaml" not in text, path

def test_nothing_in_the_validator_uses_an_em_dash():
    """Nothing in the validator uses an em dash."""
    for path in VALIDATORS.rglob("*"):
        if path.is_file() and path.suffix in {".py", ".json", ".md"}:
            assert chr(0x2014) not in path.read_text(encoding="utf-8"), path

def test_hostile_input_does_not_crash_the_run(tmp_path):
    """Hostile input does not crash the run."""
    files = {
        "hooks/a.ts": "const s = `${${${\n'unterminated\n/* open comment\n",
        "hooks/b.tsx": "}}}}}{{{{ on('session.start', ",
        "hooks/c.ts": "\x00\x01 binary",
    }
    m = make_mod(tmp_path, files)
    (m / "hooks" / "d.ts").write_bytes(b"\xff\xfe\x00 not utf-8")
    result = support.run(m)
    assert result["status"] in {"pass", "fail"}

def test_a_link_inside_the_mod_is_not_followed(tmp_path):
    """A link inside the mod is not followed."""
    outside = tmp_path / "outside.ts"
    outside.write_text("const k = st.kind === 'directory'\n")
    m = make_mod(tmp_path / "t", {"hooks/a.ts": "const a = 1\n"})
    (m / "hooks" / "link.ts").symlink_to(outside)
    result = support.run(m)
    assert all(f["file"] != "hooks/link.ts" for f in result["findings"])
