"""Next and Previous on a source that will not take them.

A room played Sonos Radio's "Rare Grooves" station: its
``CurrentTransportActions`` read "Set, Stop, Pause, Play, Next", Next answered
UPnP 800 four presses in a row, and Previous, which it never offered, 701.
The S1 Android app reads 800 on Next or Previous as a skip
limit reached and says so each time, leaving the key live; Sonora does the
same, and keeps the 800 out of the error log.
"""

from __future__ import annotations

import asyncio
from collections import Counter
from types import SimpleNamespace

import pytest

from backend.sonos import controller as module
from backend.sonos.models import TransportState
from backend.sonos.soap import SoapFault

STATION = "x-sonosapi-radio:sonos%3A3009?sid=303&flags=8300&sn=16"


def _commands(lead):
    calls = []

    class Soap:
        async def call(self, host, service, action, args, quiet_codes=frozenset()):
            calls.append((action, set(quiet_codes)))
            raise SoapFault("800", "", "AVTransport", action)

    ctl = SimpleNamespace(coordinator_of=lambda uuid: lead, soap=Soap())
    cmd = module.Commands.__new__(module.Commands)
    cmd._c = ctl
    return cmd, calls


def test_a_skip_limit_is_asked_every_time_and_not_logged_as_a_fault():
    lead = SimpleNamespace(uuid="OFFICE", host="192.168.1.144",
                           transport=TransportState(media_uri=STATION))
    cmd, calls = _commands(lead)
    for _ in range(2):
        with pytest.raises(SoapFault) as fault:
            asyncio.run(cmd.next_track("OFFICE"))
        assert fault.value.code == "800"
    assert calls == [("Next", {"800"}), ("Next", {"800"})]


def test_previous_is_not_put_to_a_source_that_offers_none():
    lead = SimpleNamespace(uuid="OFFICE", host="192.168.1.144",
                           transport=TransportState(media_uri=STATION, can_previous=False, can_seek=False))
    cmd, calls = _commands(lead)
    with pytest.raises(SoapFault):
        asyncio.run(cmd.previous_track("OFFICE"))
    assert calls == []


def test_a_track_number_jump_is_not_a_seek():
    """Pandora: "Set, Stop, Pause, Play, Next, X_DLNA_SeekTrackNr".
    The letters "seek" in the track-number jump read as a time seek, offered a
    seek bar, and the speaker refused the drag with 701."""
    def actions_of(text):
        class Soap:
            async def call(self, host, service, action, args):
                return {"Actions": text}
        ctl = module.SonosController.__new__(module.SonosController)
        ctl.soap = Soap()
        return asyncio.run(ctl._transport_actions("10.0.0.1"))
    assert actions_of("Set, Stop, Pause, Play, Next, X_DLNA_SeekTrackNr") == (True, False, True, False, True)
    assert actions_of("Set, Stop, Pause, Play, X_DLNA_SeekTime, Previous, X_DLNA_SeekTrackNr") == (True, True, False, True, True)
    assert actions_of("Set, Stop, Play") == (False, False, False, False, True)
    # An S2 soundbar on its TV input: neither pause nor stop.
    assert actions_of("Set, Play") == (False, False, False, False, False)


def _two_events(first, second):
    """Run two transport events for one room through the real handler, with
    every other read stubbed, and return the seek/next/previous after each
    and the actions the speaker was asked for."""
    from backend.sonos.controller import ZoneState
    asked = []

    class Soap:
        async def call(self, host, service, action, args=None, **kw):
            asked.append(action)
            return {"Actions": "Set, Stop, Play"}

    ctl = module.SonosController.__new__(module.SonosController)
    ctl.soap = Soap()
    ctl._service_names = {}
    room = ZoneState(uuid="RINCON_A01400", name="Den", host="192.168.0.10")
    room.transport.state = "PLAYING"
    ctl.zones = {room.uuid: room}
    ctl._zone_for_host = lambda host: room

    async def nothing(*a, **kw):
        return None
    for name in ("_note_playback_error", "_broadcast", "_publish_zone", "_note_recently_played",
                 "_follow_sleep_timer"):
        setattr(ctl, name, nothing)
    ctl._settle_position = nothing
    ctl._track_changed = lambda state: None
    ctl._audio_tasks, ctl._asking, ctl._told, ctl._presses = {}, {}, Counter(), {}
    seen = []

    async def go():
        for n, props in enumerate((first, second)):
            await ctl._on_transport(SimpleNamespace(host=room.host, seq=n + 5, properties=props))
            await asyncio.gather(*ctl._asking.values())
            t = room.transport
            seen.append((t.can_seek, t.can_next, t.can_previous))
    asyncio.run(go())
    return seen, asked


def test_the_actions_follow_the_events():
    """A Spotify Connect track change: its event lists "Set, Stop, Pause,
    Play" while the track opens, and the next event, a fraction of a second
    later, the full list. Each is taken as it comes, with no ask."""
    seen, asked = _two_events(
        {"CurrentTrackURI": "x-sonos-vli:two", "CurrentTransportActions": "Set, Stop, Pause, Play"},
        {"CurrentTransportActions": "Set, Stop, Pause, Play, X_DLNA_SeekTime, Next, Previous"})
    assert seen == [(False, False, False), (True, True, True)]
    assert "GetCurrentTransportActions" not in asked


def test_a_change_without_the_list_is_asked_about():
    seen, asked = _two_events({"CurrentTrackURI": "x-sonos-vli:two"}, {"CurrentPlayMode": "NORMAL"})
    assert asked.count("GetCurrentTransportActions") == 1
    assert seen == [(False, False, False), (False, False, False)]
