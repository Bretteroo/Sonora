"""A station's last cover stays with the room while the station is loaded.

A paused Pandora station is stopped by the speaker after a while, which then
reports no track and no art; the room kept its station's name but lost its
cover. The cover is kept by room and station, on disk, and given back.
"""
import json
from types import SimpleNamespace

from backend.sonos.controller import SonosController, ZoneState

STATION = "x-sonosapi-radio:ST%3a91902681555159579?sid=236&flags=0&sn=2"


def _ctl(tmp_path):
    ctl = SonosController.__new__(SonosController)
    ctl._covers_path = tmp_path / "station_covers.json"
    ctl._covers = ctl._read_covers()
    return ctl


def _room(media_uri=STATION, art="", provider=""):
    state = ZoneState(uuid="RINCON_K", name="Kitchen", host="10.0.0.9")
    t = state.transport
    t.media_uri, t.album_art_uri, t.provider_art_uri = media_uri, art, provider
    return state


def test_a_stopped_station_gets_its_last_cover_back(tmp_path):
    ctl = _ctl(tmp_path)
    ctl._hold_cover(_room(art="/getaa?s=1&u=track1", provider="https://cdn.example/a.jpg"))
    stopped = _room()
    assert stopped.transport.source == "service_radio"
    ctl._hold_cover(stopped)
    assert stopped.transport.album_art_uri == "/getaa?s=1&u=track1"
    assert stopped.transport.provider_art_uri == "https://cdn.example/a.jpg"


def test_the_cover_survives_a_restart(tmp_path):
    _ctl(tmp_path)._hold_cover(_room(art="/getaa?s=1&u=track1"))
    stopped = _room()
    _ctl(tmp_path)._hold_cover(stopped)
    assert stopped.transport.album_art_uri == "/getaa?s=1&u=track1"
    assert json.loads((tmp_path / "station_covers.json").read_text())["RINCON_K"][0] == STATION


def test_another_station_or_a_queue_gets_none(tmp_path):
    ctl = _ctl(tmp_path)
    ctl._hold_cover(_room(art="/getaa?s=1&u=track1"))
    other = _room(media_uri="x-sonosapi-radio:ST%3aother?sid=236&flags=0&sn=2")
    ctl._hold_cover(other)
    assert other.transport.album_art_uri == ""
    queue = _room(media_uri="x-rincon-queue:RINCON_K#0")
    assert queue.transport.source == "queue"
    ctl._hold_cover(queue)
    assert queue.transport.album_art_uri == ""


def test_a_bare_controller_does_nothing():
    ctl = SonosController.__new__(SonosController)
    room = _room()
    ctl._hold_cover(room)
    assert room.transport.album_art_uri == ""


# --- a stopped station wears its own picture -------------------------------------------------

import asyncio
from types import SimpleNamespace as NS

PANDORA = NS(endpoint="https://pandora.example/smapi", name="Pandora", auth="AppLink")
PICTURE = "https://content-images.example/station_90W_90H.jpg"


def _pictured(tmp_path):
    ctl = _ctl(tmp_path)
    ctl._pictures_path = tmp_path / "station_pictures.json"
    ctl._pictures = ctl._read_pictures()
    ctl._picture_hunts = {}
    ctl._catalog_entry = lambda state, sid: PANDORA
    return ctl


def _stopped_pandora():
    room = _room()
    room.transport.service_id = 236
    return room


def test_a_browsed_station_picture_is_kept_and_found(tmp_path):
    ctl = _pictured(tmp_path)
    ctl._note_pictures(PANDORA.endpoint, [NS(id="ST:91902681555159579", art=PICTURE), NS(id="ST:2", art="")])
    assert ctl._known_picture(_stopped_pandora()) == PICTURE
    assert _pictured(tmp_path)._known_picture(_stopped_pandora()) == PICTURE   # after a restart


def test_a_stopped_station_wears_its_picture_over_the_last_song(tmp_path):
    ctl = _pictured(tmp_path)
    playing = _room(art="/getaa?s=1&u=track1", provider="https://cdn.example/song.jpg")
    playing.transport.track_uri = "x-sonos-http:track1"
    ctl._hold_cover(playing)
    ctl._note_pictures(PANDORA.endpoint, [NS(id="ST:91902681555159579", art=PICTURE)])
    stopped = _stopped_pandora()
    ctl._hold_cover(stopped)
    assert (stopped.transport.album_art_uri, stopped.transport.provider_art_uri) == ("", PICTURE)


def test_a_playing_track_keeps_its_own_cover(tmp_path):
    ctl = _pictured(tmp_path)
    ctl._note_pictures(PANDORA.endpoint, [NS(id="ST:91902681555159579", art=PICTURE)])
    playing = _room(art="/getaa?s=1&u=track1")
    playing.transport.service_id = 236
    playing.transport.track_uri = "x-sonos-http:track1"
    ctl._hold_cover(playing)
    assert playing.transport.album_art_uri == "/getaa?s=1&u=track1"


def test_a_station_is_looked_for_in_the_lists_once(tmp_path):
    ctl = _pictured(tmp_path)
    asked = []

    async def get_metadata(item_id, **_):
        asked.append(item_id)
        pages = {"root": [NS(id="myStations", art="", is_container=True)],
                 "myStations": [NS(id="ST:91902681555159579", art=PICTURE, is_container=False)]}
        items = pages[item_id]
        ctl._note_pictures(PANDORA.endpoint, items)
        return NS(items=items)

    async def device_serial(_):
        return "serial"

    ctl.smapi = NS(get_metadata=get_metadata)
    ctl.device_serial = device_serial
    household = NS(id="Sonos_1")
    found = asyncio.run(ctl._hunt_picture(PANDORA, "ST:91902681555159579", household, {"token": "t"}))
    assert found == PICTURE and asked == ["root", "myStations"]
    again = asyncio.run(ctl._hunt_picture(PANDORA, "ST:91902681555159579", household, {"token": "t"}))
    assert again == PICTURE and asked == ["root", "myStations"]   # not asked twice
