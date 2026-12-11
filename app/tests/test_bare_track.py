"""A service track the speaker holds with no description, described by the service.

A controller that queues only a track's URI leaves the speaker holding item -1
titled with the URI, no artist, album or length (a Plex track at the end of a
queue, 2026-12-05). The service is asked once for the whole of it, and the room
then shows what it said in the fields the speaker left empty.
"""

import asyncio
from types import SimpleNamespace

from backend.sonos import controller as module
from backend.sonos.controller import SonosController, _fill_bare_track
from backend.sonos.models import TransportState

URI = "x-sonos-http:abc%3a3%3a30727%3atrack.flac?sid=212&flags=24608&sn=26"
DESCRIBED = {"title": "Night Drive", "artist": "Michael Cassette", "album": "Sunset Tapes", "duration": 245, "art": ""}


def test_the_service_fills_what_the_speaker_left_empty():
    tr = {"title": "", "artist": "", "album": "", "track_duration": "0:00:00", "album_art_uri": "", "provider_art_uri": ""}
    _fill_bare_track(tr, DESCRIBED)
    assert (tr["title"], tr["artist"], tr["album"], tr["track_duration"]) == ("Night Drive", "Michael Cassette", "Sunset Tapes", "0:04:05")


def test_what_the_speaker_says_stands():
    tr = {"title": "Its Own Title", "artist": "Its Artist", "album": "", "track_duration": "0:03:00"}
    _fill_bare_track(tr, DESCRIBED)
    assert (tr["title"], tr["artist"], tr["album"], tr["track_duration"]) == ("Its Own Title", "Its Artist", "Sunset Tapes", "0:03:00")


def test_an_untitled_track_is_asked_about_once_and_kept(monkeypatch):
    monkeypatch.setattr(module, "PODCAST_SHOWS", {})
    monkeypatch.setattr(module, "BARE_TRACKS", {})
    asked = []

    async def details(uuid):
        asked.append(uuid)
        return dict(DESCRIBED)

    async def show(uuid):
        raise AssertionError("the whole description is asked for instead")

    async def run():
        ctl = SonosController.__new__(SonosController)
        ctl.podcast_show, ctl.track_details = show, details
        ctl._podcast_asked = set()
        published = []

        async def publish(state):
            published.append(state.transport.artist)
        ctl._publish_zone = publish
        tr = TransportState(track_uri=URI, service_id=212, media_uri="x-rincon-queue:RINCON_A#0")
        state = SimpleNamespace(uuid="RINCON_A", transport=tr)
        ctl._want_podcast_show(state)
        ctl._want_podcast_show(state)
        await asyncio.sleep(0.01)
        ctl._want_podcast_show(state)
        return state, published

    state, published = asyncio.run(run())
    assert asked == ["RINCON_A"]
    assert state.transport.artist == "Michael Cassette"
    assert published == ["Michael Cassette"]
    assert module.BARE_TRACKS[URI]["title"] == "Night Drive"
