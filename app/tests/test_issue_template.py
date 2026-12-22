"""The bug report form offers every theme Sonora comes with, by the name the theme chooser shows."""

import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]


def test_the_bug_report_lists_every_theme():
    form = (REPO / ".github/ISSUE_TEMPLATE/bug_report.yml").read_text()
    listed = re.search(r"id: theme\n.*?options:\n(.*?)\n    validations:", form, re.S).group(1)
    offered = {line.strip()[2:] for line in listed.splitlines()} - {"An installed theme (name it below)"}
    named = set()
    for folder in (REPO / "app/themes").iterdir():
        manifests = [text for path in sorted(folder.glob("*.js*"))
                     if (text := path.read_text()) and re.search(r"^\s*name: '", text, re.M) and re.search(r"^\s*id: '" + folder.name + "'", text, re.M)]
        if folder.is_dir() and any(folder.glob("*.js*")):
            assert manifests, f"no manifest found for {folder.name}"
            named.add(re.search(r"^\s*name: '([^']+)'", manifests[0], re.M).group(1))
    assert offered == named
