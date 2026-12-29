"""What a Sonos Favorite is saved as: its title and its second line.

The second lines are the ones the S2 Windows app wrote for the same rows. The
title is the item's own, even where the service's row is named for something
else: Plex lists an album held in several libraries as one row per library,
titled with the library.
"""

from __future__ import annotations

import asyncio
import json
import re
import shutil
import subprocess
from pathlib import Path
from types import SimpleNamespace

import pytest

from backend import main
from backend.sonos.smapi import SmapiItem

APP = Path(__file__).resolve().parent.parent
LOCAL = "x-rincon-playlist:RINCON_1#"
ROWS = [
    ({"item_type": "album", "artist": "Paul Simon", "is_container": True}, "Album by Paul Simon"),
    ({"item_type": "album", "is_container": True}, "From Plex"),
    ({"item_type": "track", "artist": "Paul Simon"}, "By Paul Simon"),
    ({"item_type": "track"}, "From Plex"),
    ({"item_type": "artist", "is_container": True}, "Artist"),
    ({"item_type": "playlist", "is_container": True}, "Plex Playlist"),
    ({"item_type": "albumList", "is_container": True}, "From Plex"),
    ({"item_type": "container", "is_container": True}, "From Plex"),
    ({"item_type": "program", "is_container": True}, "Plex Station"),
    ({"uri": "x-sonosapi-stream:s1?sid=254"}, "Plex Station"),
    ({"id": "SQ:1", "kind": "playlist", "is_container": True}, "Sonos Playlist"),
    ({"kind": "album", "artist": "ABC", "is_container": True, "uri": LOCAL + "A:ALBUM/x"}, "Album by ABC"),
    ({"kind": "artist", "is_container": True, "uri": LOCAL + "A:ARTIST/x"}, "Artist"),
    ({"kind": "genre", "is_container": True, "uri": LOCAL + "A:GENRE/x"}, "Genre"),
    ({"kind": "composer", "is_container": True, "uri": LOCAL + "A:COMPOSER/x"}, "Composer"),
    ({"kind": "container", "is_container": True, "uri": LOCAL + "S://nas/music"}, "From Music Library"),
    ({"kind": "playlist", "is_container": True, "uri": "x-file-cifs://nas/a.m3u"}, "Music Library Playlist"),
]


def _copies() -> dict[str, str]:
    """Every theme's own copy of the rule, as one function body each."""
    found = {}
    for root in (APP / "themes", APP / "frontend" / "src"):
        for path in [*root.rglob("*.js"), *root.rglob("*.jsx")]:
            match = re.search(r"^( *)(?:export function describeFavorite\(|const describeFavorite = \()"
                              r"[^\n]*\n(.*?)^\1\}$", path.read_text(), re.M | re.S)
            if match:
                found[str(path.relative_to(APP))] = "\n".join(
                    line.strip() for line in match.group(2).splitlines())
    return found


def test_every_theme_describes_a_favorite_the_same_way():
    copies = _copies()
    assert len(copies) >= 17
    assert len(set(copies.values())) == 1, sorted(copies)


def test_a_favorite_is_described_as_the_app_describes_it():
    node = shutil.which("node") or next(
        (str(p) for p in Path.home().glob(".local/opt/node-*/bin/node")), None)
    if node is None:
        pytest.skip("Node is not installed")
    body = next(iter(_copies().values()))
    script = (f"const d = (item, serviceName) => {{\n{body}\n}}\n"
              f"console.log(JSON.stringify({json.dumps([row for row, _ in ROWS])}.map((r) => d(r, 'Plex'))))")
    out = subprocess.run([node, "-e", script], capture_output=True, text=True, check=True).stdout
    assert json.loads(out) == [said for _, said in ROWS]


ALBUM = "x-rincon-cpcontainer:0004206cserver%3A3%3A23028%3Aalbum?sid=212&flags=8300&sn=2"
DIDL = "<DIDL-Lite><container><dc:title>Music</dc:title></container></DIDL-Lite>"


def _named(monkeypatch, found, description="From Plex", uri=ALBUM):
    asked = []

    async def described(ctl, household, sid, item, account):
        asked.append((sid, item, account))
        if isinstance(found, Exception):
            raise found
        return found

    monkeypatch.setattr(main, "_described_item", described)
    monkeypatch.setattr(main, "controller",
                        lambda: SimpleNamespace(household_of=lambda zone: SimpleNamespace(id="H")))
    body = main.FavoriteAddBody(zone="Z", uri=uri, metadata=DIDL, title="Music", description=description)
    return asyncio.run(main._favorite_named(body)), asked


def test_an_album_listed_under_its_library_is_saved_under_its_own_name(monkeypatch):
    found = SmapiItem(id="a", title="Rock & Roll", item_type="album", artist="Paul Simon")
    (title, metadata, description), asked = _named(monkeypatch, found)
    assert asked == [(212, "server:3:23028:album", "2")]
    assert (title, description) == ("Rock & Roll", "Album by Paul Simon")
    assert "<dc:title>Rock &amp; Roll</dc:title>" in metadata


@pytest.mark.parametrize("found", [
    None, TimeoutError(), SmapiItem(id="a", title="Folder", item_type="container"),
    SmapiItem(id="a", title="Album", item_type="album")])
def test_a_service_with_nothing_better_leaves_the_row_as_listed(monkeypatch, found):
    assert _named(monkeypatch, found)[0] == ("Music", DIDL, "From Plex")


@pytest.mark.parametrize("description, uri", [
    ("Album by Paul Simon", ALBUM), ("Plex Playlist", ALBUM),
    ("AccuRadio Station", "x-sonosapi-radio:c?sid=188&sn=8"),
    ("From Music Library", "x-rincon-playlist:RINCON_1#S://nas/music")])
def test_a_row_that_names_itself_is_not_looked_up(monkeypatch, description, uri):
    (title, _, said), asked = _named(monkeypatch, None, description, uri)
    assert (title, said, asked) == ("Music", description, [])


def test_an_artist_opened_from_a_song_is_saved_as_an_artist(monkeypatch):
    """A page opened by a link (Artist Info) has no row to be described by."""
    found = SmapiItem(id="a", title="Paul Simon", item_type="artist")
    assert _named(monkeypatch, found, description="")[0] == ("Music", DIDL, "Artist")
    assert _named(monkeypatch, found)[0] == ("Music", DIDL, "From Plex")
