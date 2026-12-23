"""The gallery of other people's themes (THEME-GALLERY.md) holds together as entries are added."""

import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
PAGE = REPO / "THEME-GALLERY.md"
PICTURES = REPO / "docs/theme-gallery"


def _entries() -> list[str]:
    page = re.sub(r"<!--.*?-->", "", PAGE.read_text(), flags=re.S)
    return re.split(r"^## ", page, flags=re.M)[1:]


def test_each_entry_links_its_repository_and_shows_its_picture():
    for entry in _entries():
        assert re.match(r"\[[^\]]+\]\(https://github\.com/[\w-]+/[\w.-]+\)\n", entry), entry[:80]
        picture = re.search(r'<img src="docs/theme-gallery/([a-z0-9-]+\.webp)"', entry)
        assert picture and (PICTURES / picture.group(1)).stat().st_size < 500_000, entry[:80]


def test_the_entries_are_in_alphabetical_order():
    names = [re.match(r"\[([^\]]+)", entry).group(1).casefold() for entry in _entries()]
    assert names == sorted(names)


def test_the_readme_and_the_guide_lead_to_the_page_and_the_form():
    guide = (REPO / "THEMES.md").read_text()
    assert "THEME-GALLERY.md" in (REPO / "README.md").read_text()
    assert "THEME-GALLERY.md" in guide and "\n## Publishing your theme\n" in guide
    form = re.search(r"template=([\w-]+\.md)", guide).group(1)
    assert (REPO / ".github/PULL_REQUEST_TEMPLATE" / form).is_file()
