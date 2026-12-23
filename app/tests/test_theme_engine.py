"""A theme's own code relies on the theme engine's number and nothing else, so
what an engine offers has to stay as long as its major number does."""

from __future__ import annotations

import json
import re

import pytest

from backend import themes
from backend.sonos.controller import ZoneState
from tests import theme_engine_build as build


def test_everything_the_engine_offers_is_still_there():
    gone = {}
    held = build.record()
    for module, names in held["modules"].items():
        path = build.SOURCE / module
        missing = set(names) - build.exported(path) if path.is_file() else set(names)
        if missing:
            gone[module] = sorted(missing)
    for name, entries in held["objects"].items():
        if missing := set(entries) - build.members(name):
            gone[name] = sorted(missing)
    for name, entries in held["state"].items():
        if missing := set(entries) - set(build.fields(name)):
            gone[name] = sorted(missing)
    if missing := set(held["words"]) - build.words():
        gone["words"] = sorted(missing)
    assert not gone, (
        f"themes installed by other people use these, and engine {themes.ENGINE} promises them: {gone}. "
        "Keep the old name beside the new one, or this is a new major engine.")


def test_the_record_is_of_this_engine_and_covers_sonoras_own_themes():
    held = json.loads(build.RECORD.read_text(encoding="utf-8"))
    assert held["engine"] == themes.ENGINE, "raise ENGINE and run tests/theme_engine_build.py"
    for module, names in build.used(build.APP / "themes").items():
        extra = names - set(held["modules"].get(module, []))
        assert not extra, (f"a theme here now takes {sorted(extra)} from {module}, which engine {themes.ENGINE} "
                           "does not offer: raise the minor number and run tests/theme_engine_build.py")


GUIDE = build.APP.parent / "THEMES.md"


def test_the_guides_example_uses_only_what_the_engine_offers(tmp_path):
    shown = re.search(r"### A complete example\n.*?```jsx\n(.*?)```", GUIDE.read_text(encoding="utf-8"), re.S).group(1)
    (tmp_path / "index.jsx").write_text(shown, encoding="utf-8")
    held = build.record()
    for module, names in build.used(tmp_path).items():
        assert names <= set(held["modules"].get(module, [])), module
    assert set(re.findall(r"\bt\('([^']+)'", shown)) <= set(held["words"])
    assert set(re.findall(r"\bactions\.(\w+)", shown)) <= set(held["objects"]["actions"])


def test_the_guide_is_of_this_engine():
    guide = GUIDE.read_text(encoding="utf-8")
    assert f"This\nSonora has engine **{themes.ENGINE}**" in guide
    assert re.findall(r"^\| (\d+\.\d+) \| ", guide, re.M)[-1] == themes.ENGINE


def test_the_reference_says_what_the_source_says():
    assert build.REFERENCE.read_text(encoding="utf-8") == build.reference(), (
        "docs/THEME-ENGINE.md is out of date: run tests/theme_engine_build.py")


def test_the_page_is_really_sent_what_the_reference_lists():
    sent = ZoneState(uuid="a", name="A", host="10.0.0.1").as_dict()
    assert set(build.fields("room")) <= set(sent)
    assert set(build.fields("transport")) <= set(sent["transport"])


@pytest.mark.parametrize("engine, words", [("1.0", "theme engine 1.2 or later"), ("1.1", "theme engine 1.2 or later"),
                                           ("1.99", "newer Sonora"), ("2.0", "written for theme engine")])
def test_code_has_to_be_for_an_engine_this_sonora_has(engine, words):
    package = {"themeEngine": engine, "id": "coded", "version": "1", "code": "export default {}"}
    with pytest.raises(themes.ThemeError, match=words):
        themes._clean(package)
