"""The workflow that closes issues made without the form knows the form's own headings."""

import re
from pathlib import Path

GITHUB = Path(__file__).resolve().parents[2] / ".github"


def test_the_headings_looked_for_are_required_fields_of_the_form():
    workflow = (GITHUB / "workflows/check-issue-form.yml").read_text(encoding="utf-8")
    form = (GITHUB / "ISSUE_TEMPLATE/bug_report.yml").read_text(encoding="utf-8")
    headings = re.findall(r"'([^']+)'", re.search(r"for heading in (.+); do", workflow).group(1))
    fields = [field for field in form.split("  - type: ") if "required: true" in field]
    labels = {re.search(r"^      label: (.+)$", field, re.M).group(1) for field in fields}
    assert headings
    assert set(headings) <= labels
