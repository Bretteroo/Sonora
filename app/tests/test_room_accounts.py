"""What a room plays is asked about as the account it belongs to.

A format badge and a missing cover come from the service, asked with the login of the account
the item's address names (``sn=``). With two accounts of one service on the system, asking for
no account in particular found no login at all, and the badge and the cover stayed empty.
"""

import asyncio
from types import SimpleNamespace

import pytest

from backend.sonos import controller as module
from backend.sonos.accounts import Account
from backend.sonos.models import TransportState

SID = 212
TRACK = "x-sonos-http:track%3a5.mp3?sid=212&flags=8224&sn={}"
STATION = "x-sonosapi-stream:s5?sid=212&flags=8224&sn={}"
# A station's song, as some services send it: only the station's address says whose it is.
SONG = "x-sonos-http:track%3a5.mp3?sid=212"
HOUSEHOLD = SimpleNamespace(id="H", generation="S1")

pytestmark = pytest.mark.parametrize("serial", ["22", "43"])


def _controller():
    """Two accounts of one service, both signed in on the speakers and neither in Sonora.
    ``asked`` collects the login of every question about an item."""
    ctl = module.SonosController.__new__(module.SonosController)
    ctl.service_tokens, ctl._system_login_ok, ctl._audio_refused, ctl._art_faults, ctl._renewed = {}, {}, {}, {}, {}
    ctl.accounts = {"H": {serial: Account(udn=f"udn-{serial}", service_type=SID * 256 + 7, username=f"u{serial}",
                                          nickname="", serial=serial, token=f"speakers-{serial}")
                          for serial in ("22", "43")}}
    ctl.asked = []

    async def root(**_kw):
        return SimpleNamespace(items=[], total=0)

    async def address(*, token, **_kw):
        ctl.asked.append(token)
        return {"url": "https://media.example/5.mp3", "headers": {}}

    async def facts(*, token, **_kw):
        ctl.asked.append(token)
        return SimpleNamespace(mime_type="audio/mpeg", bitrate=192, art="https://art.example/5.jpg", explicit=False)

    async def by_id(_household, sid):
        return SimpleNamespace(id=sid, auth="AppLink", endpoint="https://e", name="Tonewell")

    async def nothing(*_):
        return ""

    ctl.smapi = SimpleNamespace(get_metadata=root, get_media_uri=address, get_media_metadata=facts)
    ctl._service_by_id, ctl.device_serial, ctl._publish_zone = by_id, nothing, nothing
    ctl.household_of = lambda _uuid: HOUSEHOLD
    ctl._known_picture = lambda _state: ""
    return ctl


def _room(track, media="x-rincon-queue:R#0"):
    return SimpleNamespace(uuid="Z", name="Den", transport=TransportState(track_uri=track, media_uri=media, service_id=SID))


def test_a_tracks_audio(serial):
    ctl, uri = _controller(), TRACK.format(serial)
    assert asyncio.run(ctl._audio_address(_room(uri), HOUSEHOLD, uri)) == ("https://media.example/5.mp3", {})
    assert ctl.asked == [f"speakers-{serial}"]


def test_a_stations_type_and_bitrate(serial):
    ctl, uri = _controller(), STATION.format(serial)
    room = _room(uri, uri)
    assert asyncio.run(ctl._read_station_audio(room, HOUSEHOLD, uri)) is True
    assert room.transport.audio_bitrate == 192 and ctl.asked == [f"speakers-{serial}"]


def test_a_tracks_cover(serial):
    ctl, uri = _controller(), TRACK.format(serial)
    room = _room(uri)
    asyncio.run(ctl._resolve_provider_art(room, uri))
    assert room.transport.provider_art_uri == "https://art.example/5.jpg" and ctl.asked == [f"speakers-{serial}"]


def test_a_stations_own_picture_and_its_songs(serial):
    for item in ("s5", ""):
        ctl = _controller()
        room = _room(SONG, STATION.format(serial))
        asyncio.run(ctl._resolve_provider_art(room, SONG, item))
        assert room.transport.provider_art_uri == "https://art.example/5.jpg" and ctl.asked == [f"speakers-{serial}"]


def test_a_stations_song_audio(serial):
    ctl = _controller()
    asyncio.run(ctl._audio_address(_room(SONG, STATION.format(serial)), HOUSEHOLD, SONG))
    assert ctl.asked == [f"speakers-{serial}"]


def test_a_song_saved_under_an_account_since_removed(serial):
    # It stands for the one linked in Sonora, and with none linked for the first there is.
    ctl, uri = _controller(), TRACK.format("9")
    asyncio.run(ctl._audio_address(_room(uri), HOUSEHOLD, uri))
    ctl.service_tokens = {("H", SID, serial): {"token": f"sonora-{serial}", "key": "k"},
                          ("H", SID, "7"): {"token": "sonora-7", "key": "k"}}
    asyncio.run(ctl._audio_address(_room(uri), HOUSEHOLD, uri))
    assert ctl.asked == ["speakers-22", f"sonora-{serial}"]


def test_one_account_is_asked_about_as_it_always_was(serial):
    # Sonora's own login, from before logins were put to accounts, comes before the speakers'.
    ctl, uri = _controller(), TRACK.format(serial)
    ctl.accounts["H"] = {serial: ctl.accounts["H"][serial]}
    ctl.service_tokens = {("H", SID, ""): {"token": "sonora", "key": "k"}}
    asyncio.run(ctl._audio_address(_room(uri), HOUSEHOLD, uri))
    assert ctl.asked == ["sonora"]
