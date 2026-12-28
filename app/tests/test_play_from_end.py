"""Play Now from the end of the queue.

A song reserved from the Karaoke Machine's songbook while nothing plays
joins the end of the queue, as Add to End of Queue puts it, and the queue
plays from it. Plain Play Now still puts an item after the track playing.
"""

import asyncio
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from backend import main
from backend.sonos.controller import Commands, SonosController, ZoneState


class _Soap:
    def __init__(self, first, added=None):
        self.first = first
        self.added = added
        self.calls = []

    async def call(self, host, service, action, args=None, **kw):
        self.calls.append((action, dict(args or {})))
        if action == "AddURIToQueue":
            args = {"FirstTrackNumberEnqueued": str(self.first)}
            if self.added is not None:
                args["NumTracksAdded"] = str(self.added)
            return SimpleNamespace(args=args)
        return SimpleNamespace(args={})


def _commands(first):
    ctl = SonosController.__new__(SonosController)
    room = ZoneState(uuid="RINCON_A01400", name="Den", host="192.168.0.10")
    room.group_members = [room.uuid]
    ctl.zones = {room.uuid: room}
    ctl._presses, ctl._asking = {}, {}
    ctl.soap = _Soap(first)
    ctl.coordinator_of = lambda uuid: room
    cmd = Commands(ctl)
    return cmd, ctl.soap


def _run(at_end, first):
    cmd, soap = _commands(first)
    asyncio.run(cmd.play_now("RINCON_A01400", "x-file-cifs://song.mp3", "<DIDL/>", at_end=at_end))
    return soap.calls


def test_play_now_from_the_end_joins_the_end_and_plays_from_it():
    calls = _run(True, 12)
    add = next(args for action, args in calls if action == "AddURIToQueue")
    assert add["EnqueueAsNext"] is False and add["DesiredFirstTrackNumberEnqueued"] == 0
    seek = next(args for action, args in calls if action == "Seek")
    assert seek["Unit"] == "TRACK_NR" and seek["Target"] == "12"
    assert [action for action, _ in calls][-1] == "Play"


def test_plain_play_now_still_goes_after_the_track_playing():
    calls = _run(False, 4)
    add = next(args for action, args in calls if action == "AddURIToQueue")
    assert add["EnqueueAsNext"] is True


def test_a_saved_queue_loaded_quietly_does_not_start():
    cmd, soap = _commands(1)
    asyncio.run(cmd.replace_queue("RINCON_A01400", "file:///jffs/settings/savedqueues.rsq#3", "<DIDL/>", play=False))
    actions = [action for action, _ in soap.calls]
    assert "AddURIToQueue" in actions and "Seek" in actions and "Play" not in actions


def test_replace_queue_still_plays_by_default():
    cmd, soap = _commands(1)
    asyncio.run(cmd.replace_queue("RINCON_A01400", "file:///jffs/settings/savedqueues.rsq#3", "<DIDL/>"))
    assert [action for action, _ in soap.calls][-1] == "Play"


def test_album_row_loads_the_album_and_seeks_before_playing(monkeypatch):
    cmd, soap = _commands(1)
    monkeypatch.setattr(main, "commands", lambda: cmd)
    album = "x-rincon-cpcontainer:album"
    body = main.SourceBody(uri=album, metadata="<DIDL/>", replace=True, start_track=4)
    asyncio.run(main.set_source("RINCON_A01400", body))
    assert [action for action, _ in soap.calls] == [
        "RemoveAllTracksFromQueue", "AddURIToQueue", "SetAVTransportURI", "Seek", "Play"]
    assert soap.calls[1][1]["EnqueuedURI"] == album
    assert soap.calls[3][1] == {"InstanceID": 0, "Unit": "TRACK_NR", "Target": "4"}


def test_a_start_past_the_queued_songs_plays_the_last_one():
    """A playlist page can list more songs than the service hands the player."""
    cmd, soap = _commands(1)
    soap.added = 92
    asyncio.run(cmd.replace_queue("RINCON_A01400", "x-rincon-cpcontainer:list", "<DIDL/>", start_track=145))
    seek = next(args for action, args in soap.calls if action == "Seek")
    assert seek["Target"] == "92"


def test_invalid_start_is_rejected_before_replacing_a_queue():
    assert main.SourceBody(uri="album", replace=True).start_track == 1
    with pytest.raises(ValidationError):
        main.SourceBody(uri="album", replace=True, start_track=0)


def test_play_now_leaves_a_transport_already_on_the_queue_where_it_is():
    """Pointed at its queue again, a speaker goes back to the first track until the seek lands."""
    cmd, soap = _commands(5)
    cmd._c.zones["RINCON_A01400"].transport.media_uri = "x-rincon-queue:RINCON_A01400#0"
    asyncio.run(cmd.play_now("RINCON_A01400", "x-file-cifs://song.mp3", "<DIDL/>"))
    actions = [action for action, _ in soap.calls]
    assert "SetAVTransportURI" not in actions
    assert actions[-2:] == ["Seek", "Play"]


def test_play_now_takes_a_room_off_a_station_and_onto_its_queue():
    cmd, soap = _commands(5)
    cmd._c.zones["RINCON_A01400"].transport.media_uri = "x-sonosapi-stream:s1?sid=254"
    asyncio.run(cmd.play_now("RINCON_A01400", "x-file-cifs://song.mp3", "<DIDL/>"))
    actions = [action for action, _ in soap.calls]
    assert actions.index("SetAVTransportURI") < actions.index("Seek")


def test_play_now_takes_a_room_off_a_spotify_connect_session():
    """A Connect session's address reads as a queue (``...#vli``) and is not the room's: left
    there, the speaker refused the seek to the new track with 701."""
    cmd, soap = _commands(5)
    cmd._c.zones["RINCON_A01400"].transport.media_uri = "x-rincon-queue:RINCON_A01400#vli"
    asyncio.run(cmd.play_now("RINCON_A01400", "x-file-cifs://song.mp3", "<DIDL/>"))
    actions = [action for action, _ in soap.calls]
    assert actions.index("SetAVTransportURI") < actions.index("Seek")
    moved = next(args for action, args in soap.calls if action == "SetAVTransportURI")
    assert moved["CurrentURI"] == "x-rincon-queue:RINCON_A01400#0"


def test_a_queue_row_takes_a_room_off_a_spotify_connect_session():
    cmd, soap = _commands(5)
    cmd._c.zones["RINCON_A01400"].transport.media_uri = "x-rincon-queue:RINCON_A01400#vli"

    async def reread(uuid):
        return None
    cmd._c.repost_position = reread
    cmd._c.refresh_position = reread
    try:
        asyncio.run(cmd.seek_track("RINCON_A01400", 3))
    except AttributeError:
        # What follows the seek re-reads the speaker, which this stand-in does not answer.
        pass
    actions = [action for action, _ in soap.calls]
    assert actions.index("SetAVTransportURI") < actions.index("Seek")


def test_a_refusal_names_the_room_for_the_page():
    """The page words a refusal for a person and needs the room's name to do it."""
    from backend import main
    from backend.sonos.soap import SoapFault

    fault = SoapFault("701", "", "AVTransport", "Seek")
    fault.host = "192.168.0.10"
    room = ZoneState(uuid="RINCON_A01400", name="Den", host="192.168.0.10")
    before = main.state.get("controller")
    main.state["controller"] = SimpleNamespace(zones={room.uuid: room})
    try:
        answer = asyncio.run(main._soap_fault(None, fault))
    finally:
        if before is None:
            main.state.pop("controller", None)
        else:
            main.state["controller"] = before
    import json
    body = json.loads(answer.body)
    assert answer.status_code == 409 and body["room"] == "Den" and body["code"] == "701"
