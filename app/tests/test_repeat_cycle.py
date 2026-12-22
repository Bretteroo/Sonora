"""Repeat goes off, all, one, and skips one where the speaker can't repeat a single track."""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

APP = Path(__file__).resolve().parents[1]
SOURCES = [*sorted((APP / "themes").glob("*/*.js*")), *sorted((APP / "frontend/src/parts").glob("*.js*"))]


def cycle(transport):
    """Every mode's next mode, from the shared helper itself."""
    if not shutil.which("node"):
        pytest.skip("needs Node")
    text = (APP / "frontend/src/lib/keys.js").read_text()
    table = re.search(r"const REPEAT_CYCLE = \{.*?\n\}", text, re.S).group(0)
    helper = re.search(r"export (function repeatCycled.*?\n\})", text, re.S).group(1)
    script = f"""{table}\n{helper}
      const t = {json.dumps(transport)}
      console.log(JSON.stringify(Object.fromEntries(Object.keys(REPEAT_CYCLE).map((m) => [m, repeatCycled(m, t)]))))"""
    return json.loads(subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True).stdout)


FULL = {
    "NORMAL": "REPEAT_ALL", "REPEAT_ALL": "REPEAT_ONE", "REPEAT_ONE": "NORMAL",
    "SHUFFLE_NOREPEAT": "SHUFFLE", "SHUFFLE": "SHUFFLE_REPEAT_ONE", "SHUFFLE_REPEAT_ONE": "SHUFFLE_NOREPEAT",
}


@pytest.mark.parametrize("transport", [None, {}, {"can_repeat_one": None}, {"can_repeat_one": True}])
def test_the_full_cycle_stands_unless_the_speaker_refuses_one(transport):
    assert cycle(transport) == FULL


def test_all_goes_back_to_off_where_one_is_refused():
    assert cycle({"can_repeat_one": False}) == {**FULL, "REPEAT_ALL": "NORMAL", "SHUFFLE": "SHUFFLE_NOREPEAT"}


def test_every_theme_uses_the_shared_cycle_and_hands_it_the_transport():
    callers = 0
    for path in SOURCES:
        text = path.read_text()
        assert not re.search(r"repeat === 'all' \? 'REPEAT_ONE'", text), f"{path} keeps its own cycle"
        for call in re.findall(r"repeatCycled\((?:[^()]|\([^()]*\))*\)", text):
            callers += 1
            assert re.search(r", [\w.]*(transport|tr)\)$", call), f"{path}: {call}"
    assert callers


def test_the_page_acts_on_a_sleep_push():
    store = (APP / "frontend/src/lib/store.jsx").read_text()
    handler = store[store.index("socket.onmessage"):store.index("socket.onclose")]
    assert "message.type === 'sleep'" in handler
