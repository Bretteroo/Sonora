"""A failure the speaker gets past is logged; one it does not is shown.

Pandora's audio ads could not load (the network's DNS blocks the
ad server) and the station played on, yet each raised a "cannot play" warning
on every open page. A failure is now reported to the pages only
when the group has stopped a moment later.
"""

import asyncio
from types import SimpleNamespace

from backend.sonos.controller import SonosController


def _controller(state_after: str):
    lead = SimpleNamespace(uuid="RINCON_P", name="Terrace", transport=SimpleNamespace(
        state="TRANSITIONING", media_uri="x-sonosapi-radio:ST%3a123?sid=236&flags=8300&sn=2"))
    sent = []
    ctl = SonosController.__new__(SonosController)
    ctl.PLAYBACK_RECOVERY = 0.01
    ctl.PLAYBACK_SETTLING = 0.02
    ctl._last_play_error = {}
    ctl.zones = {"RINCON_P": lead}
    group = SimpleNamespace(coordinator_uuid="RINCON_P", zone_uuids=["RINCON_P"])
    ctl.household_of = lambda uuid: SimpleNamespace(group_for_zone=lambda u: group)

    async def broadcast(message):
        sent.append(message)
    ctl._broadcast = broadcast
    noted = []

    async def failed(state, **kw):
        noted.append(kw["carried_on"])
    ctl.dropouts = SimpleNamespace(failed=failed)

    async def run():
        event = SimpleNamespace(properties={
            "TransportStatus": "ERROR_CANT_REACH_SERVER",
            "TransportErrorURI": "x-sonos-http:VC1::ST::AudioAd::1.mp3",
            "TransportErrorDescription": "8,0,,Pandora,,",
        })
        await ctl._note_playback_error(event, lead)
        lead.transport.state = state_after
        await asyncio.sleep(0.05)
    asyncio.run(run())
    # Every failure is a dropout, whether or not the pages are told.
    assert noted == [state_after == "PLAYING"]
    return sent


def test_a_failure_the_speaker_plays_past_is_not_shown():
    assert _controller("PLAYING") == []


def test_a_failure_that_leaves_the_room_stopped_is_shown():
    sent = _controller("STOPPED")
    assert len(sent) == 1
    assert sent[0]["type"] == "playbackError"
    assert sent[0]["room"] == "Terrace"
    assert sent[0]["status"] == "ERROR_CANT_REACH_SERVER"


def test_a_room_still_transitioning_has_not_recovered():
    assert len(_controller("TRANSITIONING")) == 1


def test_a_room_that_opens_the_next_item_while_still_transitioning_is_not_shown():
    # A station just started: the first item fails, the player sits in
    # TRANSITIONING past the first look while it fetches the next, then plays.
    lead = SimpleNamespace(uuid="RINCON_P", name="Terrace", transport=SimpleNamespace(
        state="TRANSITIONING", media_uri="x-sonosapi-radio:ST%3a123?sid=236&flags=8300&sn=2"))
    sent = []
    ctl = SonosController.__new__(SonosController)
    ctl.PLAYBACK_RECOVERY = 0.01
    ctl.PLAYBACK_SETTLING = 0.5
    ctl._last_play_error = {}
    ctl.zones = {"RINCON_P": lead}
    group = SimpleNamespace(coordinator_uuid="RINCON_P", zone_uuids=["RINCON_P"])
    ctl.household_of = lambda uuid: SimpleNamespace(group_for_zone=lambda u: group)

    async def broadcast(message):
        sent.append(message)
    ctl._broadcast = broadcast

    async def failed(state, **kw):
        pass
    ctl.dropouts = SimpleNamespace(failed=failed)

    async def run():
        event = SimpleNamespace(properties={
            "TransportStatus": "ERROR_CANT_REACH_SERVER",
            "TransportErrorURI": "x-sonos-http:VC1::ST::AudioAd::1.mp3",
            "TransportErrorDescription": "8,0,,Pandora,,",
        })
        await ctl._note_playback_error(event, lead)
        await asyncio.sleep(0.15)
        lead.transport.state = "PLAYING"
        await asyncio.sleep(0.6)
    asyncio.run(run())
    assert sent == []


def test_a_room_with_nothing_to_play_raises_no_notice():
    # A room just out of its group, standing with no source: the speaker
    # says ERROR_NO_CONTENT and names no URI.
    lead = SimpleNamespace(uuid="RINCON_P", name="Terrace", transport=SimpleNamespace(state="STOPPED"))
    sent = []
    ctl = SonosController.__new__(SonosController)
    ctl.PLAYBACK_RECOVERY = 0.01
    ctl.PLAYBACK_SETTLING = 0.02
    ctl._last_play_error = {}
    ctl.zones = {"RINCON_P": lead}
    group = SimpleNamespace(coordinator_uuid="RINCON_P", zone_uuids=["RINCON_P"])
    ctl.household_of = lambda uuid: SimpleNamespace(group_for_zone=lambda u: group)

    async def broadcast(message):
        sent.append(message)
    ctl._broadcast = broadcast
    ctl.dropouts = SimpleNamespace(failed=None)

    async def run():
        event = SimpleNamespace(properties={"TransportStatus": "ERROR_NO_CONTENT", "TransportErrorURI": "",
                                            "TransportErrorDescription": "8,0,Pandora,,,"})
        await ctl._note_playback_error(event, lead)
        await asyncio.sleep(0.1)
    asyncio.run(run())
    assert sent == []


def test_an_old_failure_sent_again_with_later_events_is_told_once():
    """A speaker repeats its last failure with every later event. Told once,
    it is not told again for a seek or a change of play mode on another song,
    nor from a subscription's opening message; trying the same source again
    is a fresh failure."""
    lead = SimpleNamespace(uuid="RINCON_P", name="Terrace", transport=SimpleNamespace(
        state="STOPPED", media_uri="x-rincon-queue:RINCON_P#0", track_uri="x-file-cifs://a/b.mp3"))
    ctl = SonosController.__new__(SonosController)
    ctl._last_play_error = {}
    ctl.household_of = lambda uuid: None
    told = []

    async def report(lead, message, item):
        told.append(item)
    ctl._report_playback_error = report
    gone = {"TransportStatus": "ERROR_RESOURCE_NO_LONGER_AVAILABLE",
            "TransportErrorURI": "x-rincon-cpcontainer:gone",
            "TransportErrorDescription": "8,0,Gone,Service,,"}

    async def run():
        import backend.sonos.controller as module
        clock = [100.0]
        real, module.monotonic = module.monotonic, lambda: clock[0]
        try:
            await ctl._note_playback_error(SimpleNamespace(properties=dict(gone), seq=4), lead)
            clock[0] += 60
            await ctl._note_playback_error(
                SimpleNamespace(properties={**gone, "CurrentPlayMode": "SHUFFLE"}, seq=5), lead)
            clock[0] += 60
            await ctl._note_playback_error(
                SimpleNamespace(properties={**gone, "AVTransportURI": "x-rincon-cpcontainer:gone"},
                                seq=6), lead)
            other = SonosController.__new__(SonosController)
            other._last_play_error = {}
            other._report_playback_error = report
            await other._note_playback_error(SimpleNamespace(properties=dict(gone), seq=0), lead)
            await asyncio.sleep(0)
        finally:
            module.monotonic = real
    asyncio.run(run())
    assert told == ["Gone", "Gone"]


def test_the_empty_report_after_a_failure_is_not_told_in_its_place():
    """A failure is echoed at once by a report naming no source; only the
    failure is told."""
    lead = SimpleNamespace(uuid="RINCON_P", name="Terrace", transport=SimpleNamespace(
        state="STOPPED", media_uri="x-sonosapi-stream:s1?sid=336", track_uri=""))
    sent = []
    ctl = SonosController.__new__(SonosController)
    ctl.PLAYBACK_RECOVERY = 0.01
    ctl.PLAYBACK_SETTLING = 0.02
    ctl._last_play_error = {}
    ctl.zones = {"RINCON_P": lead}
    group = SimpleNamespace(coordinator_uuid="RINCON_P", zone_uuids=["RINCON_P"])
    ctl.household_of = lambda uuid: SimpleNamespace(group_for_zone=lambda u: group)

    async def broadcast(message):
        sent.append(message)
    ctl._broadcast = broadcast

    async def failed(state, **kw):
        return None
    ctl.dropouts = SimpleNamespace(failed=failed)

    async def run():
        failure = SimpleNamespace(properties={
            "TransportStatus": "ERROR_CORRUPT_FILE",
            "TransportErrorURI": "x-sonosapi-stream:s1?sid=336",
            "TransportErrorDescription": "8,0,A Station,A Service,https://example.test/a.aac,",
        })
        echo = SimpleNamespace(properties={
            "TransportStatus": "ERROR_NO_PLAYABLE_CONTENT", "TransportErrorURI": "",
            "TransportErrorDescription": "8,0,,,,",
        })
        await ctl._note_playback_error(failure, lead)
        await ctl._note_playback_error(echo, lead)
        await asyncio.sleep(0.1)
    asyncio.run(run())
    assert [m["status"] for m in sent] == ["ERROR_CORRUPT_FILE"]
    assert sent[0]["title"] == "A Station"


def _failing_station(find):
    lead = SimpleNamespace(uuid="RINCON_P", name="Terrace", host="10.0.0.9", transport=SimpleNamespace(
        state="STOPPED", media_uri="x-sonosapi-hls:station?sid=336&flags=8224&sn=68", track_uri="",
        title="", album_art_uri="https://example.test/art.png"))
    sent, calls = [], []
    ctl = SonosController.__new__(SonosController)
    ctl.PLAYBACK_RECOVERY = 0.01
    ctl.PLAYBACK_SETTLING = 0.02
    ctl._last_play_error = {}
    ctl.zones = {"RINCON_P": lead}
    group = SimpleNamespace(coordinator_uuid="RINCON_P", zone_uuids=["RINCON_P"])
    ctl.household_of = lambda uuid: SimpleNamespace(group_for_zone=lambda u: group)
    ctl.recording_for = find

    async def broadcast(message):
        sent.append(message)
    ctl._broadcast = broadcast

    async def failed(state, **kw):
        return None
    ctl.dropouts = SimpleNamespace(failed=failed)

    async def call(host, service, action, args=None):
        calls.append((action, args))
        return {}
    ctl.soap = SimpleNamespace(call=call)

    async def run():
        await ctl._note_playback_error(SimpleNamespace(properties={
            "TransportStatus": "ERROR_CORRUPT_FILE",
            "TransportErrorURI": lead.transport.media_uri,
            "TransportErrorDescription": "8,0,A Station,A Service,https://example.test/live,",
        }), lead)
        await asyncio.sleep(0.1)
    asyncio.run(run())
    return sent, calls


def test_a_recording_sent_in_place_of_a_station_is_played_on_the_speaker():
    """A station that answers with a short recording (a region notice) has the
    speaker play that file, under the station's name, and no failure is told."""
    async def find(uri, zone):
        assert uri.startswith("x-sonosapi-hls:") and zone == "RINCON_P"
        return "https://example.test/notice.mp3"
    sent, calls = _failing_station(find)
    assert sent == []
    assert [a for a, _ in calls] == ["SetAVTransportURI", "Play"]
    given = calls[0][1]
    assert given["CurrentURI"] == "https://example.test/notice.mp3"
    assert "<dc:title>A Station</dc:title>" in given["CurrentURIMetaData"]


def test_a_station_that_sent_no_recording_is_told_as_a_failure():
    async def find(uri, zone):
        return None
    sent, calls = _failing_station(find)
    assert calls == []
    assert [m["status"] for m in sent] == ["ERROR_CORRUPT_FILE"]


def test_the_recording_keeps_the_stations_name_and_picture():
    """The speaker titles a plain file after its file name; the room shows the
    station it stands in for."""
    from backend.sonos import controller as c
    url = "https://example.test/notice.mp3"
    c._RECORDING_NAMES[url] = ("A Station", "/getaa?s=1&u=x")
    try:
        transport = c.TransportState(track_uri=url)
        meta = ('<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" '
                'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"><item id="-1" parentID="-1" restricted="true">'
                '<dc:title>notice</dc:title><upnp:class>object.item.audioItem.musicTrack</upnp:class></item></DIDL-Lite>')
        SonosController._apply_track_metadata(transport, meta)
        assert transport.title == "A Station"
        assert transport.album_art_uri == "/getaa?s=1&u=x"
    finally:
        c._RECORDING_NAMES.pop(url, None)
