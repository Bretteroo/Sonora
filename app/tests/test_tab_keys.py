"""Command or Ctrl with a number is the browser's: it goes to a tab.

Four themes had it switch their own sections, so with Sonora in the first tab
there was no reaching the second from the keyboard. A theme that wants the
numbers takes them alone, as Severed does.
"""

import pathlib
import re

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCES = sorted(path for top in (ROOT / "themes", ROOT / "frontend" / "src")
                 for path in top.rglob("*.js*") if path.suffix in (".js", ".jsx"))
#: A condition that asks for the modifier, from there to the end of the test.
HELD = re.compile(r"(?<![!\w.])(?:cmd|isCommand\(event\)|event\.(?:metaKey|ctrlKey))\s*&&(?P<rest>[^;{\n]*)")
A_NUMBER = re.compile(r"\[\d-\d\]|Digit\d|key === '\d'|\\d")
#: With Shift or Option as well it is another key, which no browser goes to a tab by.
ANOTHER_KEY = re.compile(r"(?<!!)event\.(?:shiftKey|altKey)")


def takes_a_tab_key(source: str) -> list[str]:
    return [found.group(0).strip() for found in HELD.finditer(source)
            if A_NUMBER.search(found["rest"]) and not ANOTHER_KEY.search(found["rest"])]


@pytest.mark.parametrize("line", [
    "if (cmd && /^[1-6]$/.test(key)) { event.preventDefault() }",
    "if (event.metaKey && event.code === 'Digit2') { go() }",
    "else if (isCommand(event) && !event.altKey && event.key === '3') { go() }",
])
def test_a_tab_key_taken_is_caught(line):
    assert takes_a_tab_key(line)


@pytest.mark.parametrize("line", [
    "if (!cmd && !event.altKey && /^[1-6]$/.test(key)) { event.preventDefault() }",
    "if (cmd && (key === '*' || (event.shiftKey && key === '8'))) { favorites() }",
    "if (cmd && event.altKey && (event.code === 'Digit1' || event.code === 'Digit2')) { go() }",
    "if (cmd && key === 'k') { palette() }",
])
def test_other_keys_are_left_alone(line):
    assert not takes_a_tab_key(line)


def test_every_theme_leaves_the_browser_its_tab_keys():
    taken = {str(path.relative_to(ROOT)): found for path in SOURCES
             if (found := takes_a_tab_key(path.read_text(encoding="utf-8")))}
    assert not taken, taken
