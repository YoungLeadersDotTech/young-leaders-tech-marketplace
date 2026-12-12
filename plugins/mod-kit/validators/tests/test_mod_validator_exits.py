"""How a run ends: a crash beside a failure, a config that is not an object."""
import json

import mod_validator_support as support
from mod_validator_support import make_mod

def crashing(monkeypatch):
    """Make the MOD-ENV-001 check raise."""
    registry = support.mod_validator.load_checks()

    def boom(mod, config):
        """A check that fails the way a bad manifest shape would."""
        raise AttributeError("manifest shape")

    registry["env_literal"] = boom
    monkeypatch.setattr(support.mod_validator, "load_checks", lambda: registry)

def test_a_crash_beside_a_failure_still_says_the_run_is_incomplete(tmp_path, monkeypatch):
    """A failure does not hide a crash: the result is flagged incomplete and the summary line says so."""
    crashing(monkeypatch)
    result = support.run(make_mod(tmp_path, {"hooks/a.ts": "const k = st.kind === 'directory'\n"}))
    assert result["status"] == "fail" and result["incomplete"] is True
    assert "1 check crashed" in support.mod_validator.render(result)

def test_a_clean_run_is_not_incomplete(tmp_path):
    """No crash, no incomplete flag."""
    result = support.run(make_mod(tmp_path, {"hooks/a.ts": "const a = 1\n"}))
    assert result["incomplete"] is False

def test_a_config_file_that_is_not_an_object_exits_2(tmp_path, capsys):
    """A --config holding a list is refused with exit 2, not a traceback."""
    config = tmp_path / "list.json"
    config.write_text(json.dumps([1, 2]))
    mod = make_mod(tmp_path / "m", {})
    assert support.mod_validator.main([str(mod), "--config", str(config)]) == 2
    assert "object" in capsys.readouterr().err
