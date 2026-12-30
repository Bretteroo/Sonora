"""An artist's own Info & Options: what it leads to, and in whose words."""

import asyncio
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from backend import main
from backend.sonos.smapi import SmapiClient, SmapiItem

APP = Path(__file__).resolve().parents[1]
ANSWER = """<Envelope xmlns="http://schemas.xmlsoap.org/soap/envelope/"><Body>
<getExtendedMetadataResponse xmlns="http://www.sonos.com/Services/1.1"><getExtendedMetadataResult>
<mediaCollection><id>%(id)s</id><itemType>%(kind)s</itemType><title>Lin &amp;amp; Co</title><canEnumerate>%(opens)s</canEnumerate></mediaCollection>
%(related)s</getExtendedMetadataResult></getExtendedMetadataResponse></Body></Envelope>"""
RELATED = "<relatedBrowse><id>spotify:relatedArtists:one</id><type>RELATED_ARTISTS</type></relatedBrowse>"


def extended(monkeypatch, strings=None, **said):
    client = SmapiClient.__new__(SmapiClient)
    client._call = AsyncMock(return_value=ANSWER % {"id": "spotify:artist:one", "kind": "artist", "opens": "true", "related": RELATED, **said})
    ctl = SimpleNamespace(household_of=lambda _zone: SimpleNamespace(id="house"), device_serial=AsyncMock(return_value="serial"), smapi=client,
                          presentation=SimpleNamespace(info_view=AsyncMock(return_value={"menu": [], "strings": strings or {}})))
    monkeypatch.setattr(main, "controller", lambda: ctl)
    monkeypatch.setattr(main, "_cached_service", AsyncMock(return_value=SimpleNamespace(id=12, name="Spotify", auth="AppLink", endpoint="service", manifest_uri="map")))
    monkeypatch.setattr(main, "_reading_creds", lambda *_a, **_k: ({"token": "own"}, False))
    return asyncio.run(main.service_extended(12, "spotify:artist:one", zone="room"))


def test_an_artist_leads_to_its_music_and_then_to_related_artists(monkeypatch):
    found = extended(monkeypatch)
    assert [(r["type"], r["id"], r["label"]) for r in found["related"]] == [
        ("BROWSE_ARTIST", "spotify:artist:one", ""), ("RELATED_ARTISTS", "spotify:relatedArtists:one", "")]
    assert found["related"][0]["title"] == "Lin & Co"          # the page it opens is headed by the artist
    assert not {"kind", "title", "opens"} & set(found)


@pytest.mark.parametrize("said", [{"kind": "album"}, {"kind": "track"}, {"opens": "false"}])
def test_nothing_else_offers_an_artists_music(monkeypatch, said):
    assert [r["type"] for r in extended(monkeypatch, **said)["related"]] == ["RELATED_ARTISTS"]


def test_a_services_own_name_for_a_related_list_stands(monkeypatch):
    found = extended(monkeypatch, strings={"RELATED_ARTISTS": "Fans also like"})
    assert found["related"][1]["label"] == "Fans also like"


def test_every_info_page_uses_those_words():
    pages = [p for p in [*(APP / "themes").glob("*/*.jsx"), APP / "frontend/src/parts/Browse.jsx"] if "const favoriteRow = already" in p.read_text()]
    assert len(pages) >= 17
    for page in pages:
        text = page.read_text()
        assert "meta.favorite_label || t(" in text, page
        if "(extended.related || [])" in text:                  # Karaoke Machine leads nowhere from there
            assert "title: r.title || r.label, item: r.id" in text, page


@pytest.mark.parametrize("generation, kept", [("S1", True), ("S2", False)])
def test_an_albums_page_opened_from_a_song_has_playlist_rows_on_s1_alone(monkeypatch, generation, kept):
    """Album Info in the S2 app leaves both off, where the album's page opened from a list has them."""
    album = SmapiItem(id="spotify:album:one", title="One", item_type="album")
    ctl = SimpleNamespace(household_of=lambda _zone: SimpleNamespace(id="house", generation=generation),
                          cloud=SimpleNamespace(signed_in=False), account_udn=lambda *_a: "")
    monkeypatch.setattr(main, "controller", lambda: ctl)
    monkeypatch.setattr(main, "_described_item", AsyncMock(return_value=album))
    monkeypatch.setattr(main, "_reading_creds", lambda *_a, **_k: ({"token": "own"}, False))
    monkeypatch.setattr(main, "_cached_service", AsyncMock(return_value=None))
    assert asyncio.run(main.service_item(12, "spotify:album:one", zone="room", account="32"))["playlists_from_link"] is kept


PAGES = [p for p in [*(APP / "themes").glob("*/Info.jsx"), *(APP / "themes").glob("*/Browse.jsx"), APP / "frontend/src/parts/Browse.jsx"]
         if "desk.info.addAlbumPlaylist" in p.read_text(encoding="utf-8")]


@pytest.mark.parametrize("page", PAGES, ids=lambda p: p.parent.name)
def test_every_theme_leaves_them_off_together(page):
    text = page.read_text(encoding="utf-8")
    assert "meta.playlist_label && held.uri && !linked" in text, "the service's playlist row"
    assert "|| linked || (folder && !held.uri) ? []" in text, "the Sonos playlist row"


def test_those_are_all_the_pages_there_are():
    assert len(PAGES) == 17


def test_an_account_is_named_only_where_its_own_system_has_two():
    """Handed every system's services, a page named S2's one Spotify account because S1 had two."""
    for shell in (APP / "themes").glob("*/*.jsx"):
        text = shell.read_text(encoding="utf-8")
        assert "services={Object.values(services.byHousehold || {}).flat()}" not in text, shell.parent.name
