"""The same track beginning again is read as a new start.

A track on repeat, or a song queued twice in a row, starts over with the same
URI while the room stays PLAYING. The speaker sends an event as it does, and
nothing in it differs from the last but the track number, if that. The
position is read then, and a reading well behind where the clients have
counted to is taken as the track begun again; without it the clients counted
on past the end and the lyrics stayed on the last line.
"""

import asyncio
from collections import Counter
from types import SimpleNamespace

from backend.sonos import controller as ctl_mod
from backend.sonos.controller import SonosController, ZoneState

URI = "x-file-cifs://song.mp3"


def _event(monkeypatch, *, counted_from, read_at, now, speaker_says, props=None, state="PLAYING"):
    clock = [now]
    monkeypatch.setattr(ctl_mod, "monotonic", lambda: clock[0])
    ctl = SonosController.__new__(SonosController)
    room = ZoneState(uuid="RINCON_A01400", name="Den", host="192.168.0.10")
    room.transport.track_uri = URI
    room.transport.state = state
    room.transport.rel_time = counted_from
    room.transport.position_read_at = read_at
    ctl.zones = {room.uuid: room}
    calls, settled = [], []

    class Soap:
        async def call(self, host, service, action, args=None, **kw):
            calls.append(action)
            return SimpleNamespace(get=lambda k, d="": {"RelTime": speaker_says, "TrackDuration": "0:03:00"}.get(k, d))

    async def nothing(*a, **kw):
        return None

    async def settle(state, uri):
        settled.append(state.uuid)

    ctl.soap = Soap()
    ctl._asking, ctl._told, ctl._presses = {}, Counter(), {}
    ctl._zone_for_host = lambda host: room
    ctl._settle_position = settle
    for name in ("_note_playback_error", "_broadcast", "_publish_zone", "_note_recently_played", "_follow_sleep_timer"):
        setattr(ctl, name, nothing)
    properties = {"TransportState": state, "CurrentTrackURI": URI, "CurrentTrack": "1",
                  "CurrentTrackDuration": "0:03:00", "CurrentTransportActions": "Play, Pause, Seek, Next"}
    properties.update(props or {})
    async def go():
        await ctl._on_transport(SimpleNamespace(host=room.host, seq=5, properties=properties))
        while asking := [task for task in ctl._asking.values() if not task.done()]:
            await asyncio.wait(asking)

    asyncio.run(go())
    return room, calls, settled


def test_a_track_on_repeat_starts_again_at_its_start(monkeypatch):
    # Read at 2:55 ten seconds ago: the clients count 3:05 of a three-minute song.
    room, calls, settled = _event(monkeypatch, counted_from="0:02:55", read_at=90.0, now=100.0, speaker_says="0:00:00")
    assert calls == ["GetPositionInfo"]
    assert room.transport.rel_time == "0:00:00" and room.transport.position_read_at == 100.0
    assert settled == [room.uuid]


def test_the_same_song_next_in_the_queue_starts_again(monkeypatch):
    room, calls, settled = _event(monkeypatch, counted_from="0:02:58", read_at=90.0, now=100.0,
                                  speaker_says="0:00:01", props={"CurrentTrack": "2"})
    assert room.transport.rel_time == "0:00:01" and settled == [room.uuid]


def test_an_event_part_way_through_leaves_the_count_alone(monkeypatch):
    # A play mode changed at 1:10; the speaker agrees with the count.
    room, calls, settled = _event(monkeypatch, counted_from="0:01:00", read_at=90.0, now=100.0,
                                  speaker_says="0:01:09", props={"CurrentPlayMode": "REPEAT_ONE"})
    assert calls == ["GetPositionInfo"]
    assert room.transport.rel_time == "0:01:00" and room.transport.position_read_at == 90.0
    assert settled == []


def test_a_paused_room_is_not_asked(monkeypatch):
    room, calls, settled = _event(monkeypatch, counted_from="0:02:55", read_at=90.0, now=100.0,
                                  speaker_says="0:00:00", state="PAUSED_PLAYBACK")
    assert calls == [] and settled == []
