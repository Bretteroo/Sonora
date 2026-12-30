"""A service's heart: looked up item by item, and written for the item and account it is of."""

import asyncio
import re
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock
from xml.etree import ElementTree

import pytest

from backend import main
from backend.sonos.smapi import SmapiClient, SmapiItem

APP = Path(__file__).resolve().parents[1]
SONG = "spotify:track:song"
EPISODE = "spotify:episode:episode"
HOUSE = SimpleNamespace(id="house", generation="S1")
SERVICE = SimpleNamespace(id=12, name="Spotify", auth="AppLink", endpoint="service", manifest_uri="map")
HEART = {"id": "7", "icon": "https://img.example/heart.png", "label": "Save", "message": "Liked"}


def item(ident, hearted=None):
    return SmapiItem(id=ident, title=ident, item_type="track", properties={} if hearted is None else {"isHearted": hearted})


@pytest.fixture
def ctl(monkeypatch):
    fake = SimpleNamespace(
        household_of=lambda _zone: HOUSE, device_serial=AsyncMock(return_value="serial"),
        presentation=SimpleNamespace(ratings=AsyncMock(return_value={"propname": "isHearted", "matches": {"0": [HEART]}})),
        smapi=SimpleNamespace(get_media_metadata=AsyncMock(side_effect=lambda **k: item(k["item_id"])),
                              get_extended_metadata_item=AsyncMock()),
        remember_picture=lambda _url: None, art_cache=SimpleNamespace(get=AsyncMock()))
    monkeypatch.setattr(main, "_reading_creds", lambda *_a, **_k: ({"token": "own"}, False))
    monkeypatch.setattr(main, "service_extended", AsyncMock(return_value={}))
    monkeypatch.setattr(main, "_RATING_NOT_EXTENDED", set())
    return fake


def hearts(ctl, ident):
    return asyncio.run(main._provider_item(ctl, HOUSE, SERVICE, 12, ident, "43", 0, "room"))["ratings"]


@pytest.mark.parametrize("first", [TimeoutError(), item(EPISODE), None])
def test_an_item_with_no_heart_does_not_take_the_next_songs(ctl, first):
    ctl.smapi.get_extended_metadata_item.side_effect = [first, item(SONG, "0")]
    assert hearts(ctl, EPISODE) == []
    assert [b["id"] for b in hearts(ctl, SONG)] == ["7"]


def test_a_failed_lookup_is_tried_again_for_the_same_song(ctl):
    ctl.smapi.get_extended_metadata_item.side_effect = [TimeoutError(), item(SONG, "0")]
    assert hearts(ctl, SONG) == []
    assert len(hearts(ctl, SONG)) == 1


def test_an_item_answered_without_a_heart_is_asked_about_once(ctl):
    ctl.smapi.get_extended_metadata_item.side_effect = [item(EPISODE)]
    hearts(ctl, EPISODE)
    hearts(ctl, EPISODE)
    assert ctl.smapi.get_extended_metadata_item.await_count == 1


@pytest.mark.parametrize("borrowed", [True, False])
def test_an_item_says_whether_it_was_read_with_another_accounts_login(ctl, monkeypatch, borrowed):
    monkeypatch.setattr(main, "controller", lambda: ctl)
    monkeypatch.setattr(main, "_described_item", AsyncMock(return_value=item(SONG, "1")))
    monkeypatch.setattr(main, "_reading_creds", lambda *_a, **_k: ({"token": "t"}, borrowed))
    monkeypatch.setattr(main, "_cached_service", AsyncMock(return_value=None))
    ctl.cloud = SimpleNamespace(signed_in=False)
    ctl.registrations = []
    ctl.account_udn = lambda *_a: ""
    assert asyncio.run(main.service_item(12, SONG, zone="room", account="32"))["borrowed"] is borrowed


def test_every_info_page_saves_the_services_own_id_for_the_items_account():
    sources = [p for p in [*(APP / "themes").glob("*/*.jsx"), APP / "frontend/src/parts/Browse.jsx"]
               if "actions.serviceFavorite(" in p.read_text()]
    assert len(sources) >= 16
    for path in sources:
        text = path.read_text()
        call = text[text.index("actions.serviceFavorite("):][:200]
        assert "item: target" in call and "account: extAccount" in call, path
        assert "const target = providerId || extended.item_id" in text, path
        assert "!meta.borrowed && meta.can_add_to_favorites" in text, path


def test_every_info_page_offers_sonos_favorites_beside_the_services_own():
    """The Windows and Mac apps both have Add Song to Sonos Favorites on a Spotify song, under Save to Your Music."""
    pages = [p for p in [*(APP / "themes").glob("*/*.jsx"), APP / "frontend/src/parts/Browse.jsx"]
             if "const favoriteRow = already" in p.read_text()]
    assert len(pages) >= 17
    for page in pages:
        # Once in a station's rows, and once in everything else's, whatever the service keeps of its own.
        assert len(re.findall(r"^    favoriteRow,$", page.read_text(), re.M)) == 2, page


ALBUM = ('<mediaCollection xmlns="http://www.sonos.com/Services/1.1"><id>spotify:album:one</id><itemType>album</itemType>'
         '<title>One</title>%s<canPlay>true</canPlay>%s</mediaCollection>')
HEARTED = "<dynamic><property><name>isHearted</name><value>%s</value></property></dynamic>"


@pytest.mark.parametrize("schema, own, said", [
    ("<isFavorite>false</isFavorite>", "", "0"), ("<isFavorite>true</isFavorite>", "", "1"),   # a Spotify album
    ("<isFavorite>false</isFavorite>", HEARTED % "1", "1"), ("", HEARTED % "0", "0"),            # its own word first
    ("", "", None)])                                                                             # a Mixcloud show
def test_an_item_says_whether_the_service_has_it_as_a_favorite_either_way(ctl, monkeypatch, schema, own, said):
    found = SmapiClient._item(ElementTree.fromstring(ALBUM % (schema, own)), "mediaCollection", "https://service.example/")
    monkeypatch.setattr(main, "controller", lambda: ctl)
    monkeypatch.setattr(main, "_described_item", AsyncMock(return_value=found))
    monkeypatch.setattr(main, "_cached_service", AsyncMock(return_value=None))
    ctl.cloud = SimpleNamespace(signed_in=False)
    ctl.account_udn = lambda *_a: ""
    assert asyncio.run(main.service_item(12, "spotify:album:one", zone="room", account="32"))["properties"].get("isHearted") == said


def test_a_playing_item_says_it_too(ctl):
    ctl.smapi.get_media_metadata.side_effect = lambda **k: SmapiItem(id=k["item_id"], title="One", item_type="track", is_favorite=True)
    ctl.smapi.get_extended_metadata_item.side_effect = [item(SONG)]
    assert asyncio.run(main._provider_item(ctl, HOUSE, SERVICE, 12, SONG, "43", 0, "room"))["properties"] == {"isHearted": "1"}
