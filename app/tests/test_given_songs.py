"""A song its station gave is asked about only for what its service shows with one.

Some services serve their stations' songs from an address of their own, with
all there is to say of each. Such a song need not be in the service's catalog:
Sonos Radio and Radio Paradise failed on being asked about theirs, and Pandora
about one from a listening that was over, for every song on the page
(2027-01-01).
"""

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from backend import main
from backend.sonos import controller as kept
from backend.sonos.controller import SonosController, ZoneState
from backend.sonos.smapi import SmapiItem

SONG, TRACK = "sonos:a1:middle:7", "x-sonos-http:sonos%3aa1%3amiddle%3a7.mp4?sid=303&flags=0&sn=16"
SERVICE = SimpleNamespace(id=303, name="Radio", auth="Anonymous", endpoint="https://x.example", manifest_uri="m")
UP, DOWN = ({"id": n, "icon": f"https://x.example/{n}.png", "label": n, "message": ""} for n in ("up", "down"))
THUMBS = {"propname": "rating", "kinds": {"NONE": "0", "THUMBSUP": "1"}, "matches": {"0": [UP], "1": [DOWN]}}
HEART = {"propname": "hearted", "kinds": {}, "matches": {"0": [UP]}}


@pytest.fixture(autouse=True)
def songs(monkeypatch):
    monkeypatch.setattr(kept, "GIVEN_SONGS", {})
    monkeypatch.setattr(main, "_RATING_NOT_EXTENDED", set())


def service(monkeypatch, ratings=None, menu=()):
    """A service that publishes this much; what it is asked is counted."""
    theirs = SmapiItem(id=SONG, title="Theirs", item_type="track", properties={"hearted": "0"})
    smapi = SimpleNamespace(get_media_metadata=AsyncMock(return_value=theirs), get_extended_metadata=AsyncMock(return_value={}),
                            get_extended_metadata_item=AsyncMock(return_value=None))
    ctl = SimpleNamespace(smapi=smapi, household_of=lambda _zone: SimpleNamespace(id="H", generation="S1"), remember_picture=lambda _url: None,
                          device_serial=AsyncMock(return_value="S"), art_cache=SimpleNamespace(get=AsyncMock()),
                          presentation=SimpleNamespace(ratings=AsyncMock(return_value=ratings or {}), info_view=AsyncMock(
                              return_value={"ratings_propname": (ratings or {}).get("propname", ""), "menu": list(menu), "strings": {}})))
    monkeypatch.setattr(main, "controller", lambda: ctl)
    monkeypatch.setattr(main, "_cached_service", AsyncMock(return_value=SERVICE))
    monkeypatch.setattr(main, "_reading_creds", lambda *_a, **_k: ({}, False))
    ctl.asked = lambda: sum(question.await_count for question in vars(smapi).values())
    return ctl


def item(ctl, reported=0):
    return asyncio.run(main._provider_item(ctl, SimpleNamespace(id="H"), SERVICE, 303, SONG, "16", reported, "room"))


def test_a_service_that_shows_nothing_more_is_asked_nothing(monkeypatch):
    ctl = service(monkeypatch)
    kept.keep_given_song(303, SmapiItem(id=SONG, title="Given"))
    assert item(ctl)["title"] == ""
    assert asyncio.run(main.service_extended(303, SONG, zone="room"))["related"] == []
    assert asyncio.run(main.service_item(303, SONG, zone="room")) == {}
    assert ctl.asked() == 0


def test_thumbs_that_go_by_the_speakers_word_need_no_question(monkeypatch):
    ctl = service(monkeypatch, THUMBS, ["RelatedPlay"])
    kept.keep_given_song(303, SmapiItem(id=SONG, title="Given", artist="Ada Vale"))
    found = item(ctl)
    assert (found["title"], found["artist"], [b["id"] for b in found["ratings"]]) == ("Given", "Ada Vale", ["up"])
    assert [b["id"] for b in item(ctl, reported=1)["ratings"]] == ["down"]
    # The page asks for the rows by themselves, and these would take their place.
    assert not {"menu", "related", "text"} & set(found) and ctl.asked() == 0


def test_a_heart_the_service_keeps_is_asked_for(monkeypatch):
    ctl = service(monkeypatch, HEART)
    kept.keep_given_song(303, SmapiItem(id=SONG, title="Given"))
    assert [b["id"] for b in item(ctl)["ratings"]] == ["up"] and ctl.smapi.get_media_metadata.await_count == 1


def test_any_other_song_is_asked_about_whatever_its_service_shows(monkeypatch):
    ctl = service(monkeypatch)
    assert item(ctl)["title"] == "Theirs"
    kept.keep_given_song(188, SmapiItem(id=SONG, title="Of another service"))
    assert item(ctl)["title"] == "Theirs"


def on_a_speaker(tiid="", art="https://x.example/cover.jpg", tags=""):
    """A room whose station has gone on to a song, after one marked explicit."""
    room = ZoneState(uuid="RINCON_A01400", name="Den", host="192.168.0.10")
    tr = room.transport
    tr.media_uri, tr.track_uri, tr.service_id, tr.explicit = "x-sonosapi-radio:sonos%3a7?sid=303&sn=16", TRACK, 303, True
    SonosController._apply_track_metadata(tr, (
        '<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" '
        'xmlns:r="urn:schemas-rinconnetworks-com:metadata-1-0/" xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/">'
        f'<item id="-1" parentID="-1" restricted="true"><dc:title>Paper Lanterns</dc:title><upnp:class>object.item.audioItem.musicTrack</upnp:class>'
        f'<upnp:albumArtURI>{art}</upnp:albumArtURI>{f"<r:tiid>{tiid}</r:tiid>" if tiid else ""}{f"<r:tags>{tags}</r:tags>" if tags else ""}</item></DIDL-Lite>'))
    return room


@pytest.mark.parametrize("room, questions", [
    ({"tiid": "a1:6"}, 0), ({"tiid": "a1:6", "art": "/getaa?s=1"}, 0), ({}, 1),
], ids=["its picture came with it", "its picture is the speaker's to show", "not a station's own"])
def test_a_speakers_song_is_asked_about_by_the_same_rule(monkeypatch, room, questions):
    async def go():
        room_ = on_a_speaker(**room)
        ctl = service(monkeypatch)
        ctl_ = SonosController.__new__(SonosController)
        ctl_._art_tasks, ctl_._art_faults, ctl_.smapi, ctl_.presentation = {}, {}, ctl.smapi, ctl.presentation
        ctl_.prefetch_art, ctl_.household_of, ctl_.device_serial = lambda *_a, **_k: None, ctl.household_of, ctl.device_serial
        ctl_._service_by_id, ctl_.item_login, ctl_._publish_zone = AsyncMock(return_value=SERVICE), AsyncMock(return_value={}), AsyncMock()
        ctl_._track_changed(room_)
        await asyncio.gather(*ctl_._art_tasks.values())
        assert ctl.asked() == questions
        assert ((303, SONG) in kept.GIVEN_SONGS) is bool(room)
    asyncio.run(go())


def test_a_stations_own_song_is_marked_explicit_by_what_came_with_it():
    assert [on_a_speaker(**said).transport.explicit for said in ({"tiid": "a1:6", "tags": "1"}, {"tiid": "a1:6"}, {})] == [True, None, True]
