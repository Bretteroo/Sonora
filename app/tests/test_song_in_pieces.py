"""A song that comes as several tracks is counted through all of them.

Sonos Radio hands a speaker each song in up to three tracks, one after
another: one name, no length, and each counted from 0:00 (S1, 2027-01-01).
The words of a song are timed from its start, so a page is told how much of
it went before the track that plays.
"""

import asyncio
from types import SimpleNamespace

import pytest

from tests.test_shown_before_asked import Speaker, didl, event, house

HEAD, MIDDLE, TAIL, NEXT, OTHER = (f"x-sonos-http:{name}.mp4?sid=303&sn=16" for name in
                                   ("a%3ahead", "a%3amiddle", "a%3atail", "b%3ahead", "z"))


def track(uri, title="Paper Lanterns", duration="0:00:00", **more):
    described = didl(title).replace("<upnp:class>", "<dc:creator>Ada Vale</dc:creator><upnp:class>") if title else ""
    return event(CurrentTrackURI=uri, CurrentTrackDuration=duration, CurrentTrackMetaData=described, **more)


def radio(monkeypatch, **transport):
    """A room on a station, in the middle of another song."""
    ctl, room, clock = house(monkeypatch, Speaker(), **{
        "state": "PLAYING", "media_uri": "x-sonosapi-radio:station?sid=303&sn=16", "track_uri": OTHER,
        "title": "Harbor Light", "artist": "Kit Moss", **transport})
    ctl._audio_read = {HEAD: SimpleNamespace(duration=30.0), MIDDLE: SimpleNamespace(duration=200.5)}
    return ctl, room.transport, clock


def reached(tr, clock):
    """How far into the song a page has counted."""
    h, m, s = (int(part) for part in tr.rel_time.split(":"))
    return round(tr.song_before + h * 3600 + m * 60 + s + clock[0] - tr.position_read_at, 2)


def test_the_count_runs_on_from_one_track_of_a_song_to_the_next(monkeypatch):
    async def go():
        ctl, tr, clock = radio(monkeypatch)
        await ctl._on_transport(track(HEAD))
        assert tr.song_before == 0
        tr.rel_time, tr.position_read_at, tr.position_exact = "0:00:07", clock[0] + 7, True
        # The news of the second comes 0.8 seconds after it began.
        clock[0] += 30.8
        await ctl._on_transport(track(MIDDLE))
        assert (tr.song_before, tr.rel_time, reached(tr, clock)) == (30.0, "0:00:00", 30.8)
        assert tr.position_exact and ctl.shown[-1]["room"]["transport"]["song_before"] == 30.0
        clock[0] += 200.1
        await ctl._on_transport(track(TAIL))
        assert (tr.song_before, reached(tr, clock)) == (230.5, 230.9)
        clock[0] += 12
        await ctl._on_transport(track(NEXT, "Harbor Light"))
        assert (tr.song_before, reached(tr, clock)) == (0, 0)
        # Only the songs' starts were asked after: the speaker never stopped for the others.
        assert ctl.soap.asked.count("GetPositionInfo") <= 2
    asyncio.run(go())


@pytest.mark.parametrize("before, first", [
    ({}, track(MIDDLE, seq=0)),
    ({}, track(MIDDLE, title="")),
    ({"track_uri": "x-rincon:RINCON_B01400"}, track(MIDDLE)),
], ids=["playing when Sonora came in", "not said what it is", "handed on by a group"])
def test_a_song_not_seen_to_begin_is_not_placed(monkeypatch, before, first):
    async def go():
        ctl, tr, clock = radio(monkeypatch, **before)
        await ctl._on_transport(first)
        assert tr.song_before is None
        tr.title, tr.artist = "Paper Lanterns", "Ada Vale"
        await ctl._on_transport(track(TAIL))
        assert tr.song_before is None
        await ctl._on_transport(track(NEXT, "Harbor Light"))
        assert tr.song_before == 0
    asyncio.run(go())


def test_a_track_with_a_length_or_no_file_to_measure_has_no_place_in_a_song(monkeypatch):
    async def go():
        ctl, tr, clock = radio(monkeypatch)
        await ctl._on_transport(track(HEAD, duration="0:03:20"))
        assert tr.song_before is None
        await ctl._on_transport(track(NEXT, "Harbor Light"))
        assert tr.song_before == 0
        await ctl._on_transport(track(TAIL, "Harbor Light"))
        assert (tr.song_before, tr.rel_time) == (None, "0:00:00")
    asyncio.run(go())


def test_a_track_come_to_early_or_after_a_stop_is_counted_from_its_own_start(monkeypatch):
    """Next within a song, and a stream that had to be waited for."""
    async def go():
        for state, gone in (("PLAYING", 12), ("TRANSITIONING", 31)):
            ctl, tr, clock = radio(monkeypatch)
            await ctl._on_transport(track(HEAD))
            clock[0] += gone
            await ctl._on_transport(track(MIDDLE, TransportState=state))
            assert (tr.song_before, tr.rel_time, tr.position_read_at, tr.position_exact) == (30.0, "0:00:00", clock[0], False)
    asyncio.run(go())
