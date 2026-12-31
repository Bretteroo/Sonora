"""A failure the speaker gets past is logged; one it does not is shown.

Pandora's audio ads could not load (the network's DNS blocks the
ad server) and the station played on, yet each raised a "cannot play" warning
on every open page. A failure is now reported to the pages only
when the group has stopped a moment later.
"""

import asyncio
from types import SimpleNamespace

import pytest

from backend.sonos.controller import SonosController, error_parts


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


@pytest.mark.parametrize("said, parts", [
    # As speakers sent them.
    (r"2,0,A\, B \\ C;.mp3,192.0.2.1,http://192.0.2.1/A\,%20B%20%5C%20C%3B.mp3,",
     ["2", "0", r"A, B \ C;.mp3", "192.0.2.1", "http://192.0.2.1/A,%20B%20%5C%20C%3B.mp3", ""]),
    ("71,0,,,,", ["71", "0", "", "", "", ""]),
    ("", [""])])
def test_a_comma_in_a_title_is_part_of_it(said, parts):
    assert error_parts(said) == parts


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
            "TransportErrorDescription": r"8,0,Long\, Long Ago,A Service,https://example.test/a.aac,",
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
    assert (sent[0]["title"], sent[0]["service"], sent[0]["host"]) == ("Long, Long Ago", "A Service", "example.test")


BROADCAST = "x-sonosapi-hls:station?sid=336&flags=8224&sn=68"


def _failing_station(find, uri=BROADCAST, state="STOPPED", says=None, holds=None, goes_on=False):
    """A station fails and leaves the room in ``state``, or ``goes_on`` a
    moment after that. Asked itself, the speaker ``says`` what it is doing and
    ``holds`` what it was last given; without them, it bears out what Sonora
    knows."""
    lead = SimpleNamespace(uuid="RINCON_P", name="Terrace", host="10.0.0.9", transport=SimpleNamespace(
        state=state, media_uri=uri, track_uri="",
        title="", album_art_uri="https://example.test/art.png"))
    sent, calls = [], []
    ctl = SonosController.__new__(SonosController)
    ctl.PLAYBACK_RECOVERY = 0.05 if goes_on else 0.01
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
        if action == "GetTransportInfo":
            return {"CurrentTransportState": says or state}
        if action == "GetMediaInfo":
            return {"CurrentURI": holds or uri}
        calls.append((action, args))
        return {}
    ctl.soap = SimpleNamespace(call=call)

    async def run():
        await ctl._note_playback_error(SimpleNamespace(properties={
            "TransportStatus": "ERROR_CORRUPT_FILE",
            "TransportErrorURI": lead.transport.media_uri,
            "TransportErrorDescription": "8,0,A Station,A Service,https://example.test/live,",
        }), lead)
        if goes_on:
            await asyncio.sleep(0.02)
            lead.transport.state = "PLAYING"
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


def test_a_station_that_hands_out_songs_is_never_given_one_of_them():
    """Its next song is as short and whole a file as a notice. The room keeps
    its station, the service is not asked, and the failure is told."""
    asked = []

    async def find(uri, zone):
        asked.append(uri)
        return "https://example.test/artist_album_01_song.m4a"
    sent, calls = _failing_station(find, uri="x-sonosapi-radio:channel%3a1?sid=188&flags=8300&sn=48")
    assert (asked, calls) == ([], [])
    assert [m["status"] for m in sent] == ["ERROR_CORRUPT_FILE"]


def test_a_song_station_that_stops_between_two_songs_is_given_its_time():
    """Only a station that may have sent a recording is looked at the moment
    it stops. One that hands out songs gets the usual while to go on."""
    async def find(uri, zone):
        return None
    song_station = "x-sonosapi-radio:channel%3a1?sid=188&flags=8300&sn=48"
    assert _failing_station(find, uri=song_station, goes_on=True) == ([], [])


def test_a_room_that_was_paused_is_given_nothing_to_play():
    asked = []

    async def find(uri, zone):
        asked.append(uri)
        return "https://example.test/notice.mp3"
    # Paused, as far as Sonora knows: nothing is looked for.
    assert _failing_station(find, state="PAUSED_PLAYBACK")[1] == []
    assert asked == []
    # Paused, and only the speaker knows it yet.
    assert _failing_station(find, says="PAUSED_PLAYBACK")[1] == []
    assert asked == [BROADCAST]


def test_another_sonora_that_was_quicker_is_left_to_it():
    """Two in one house see the same failure. The later one finds the
    recording playing: it does not start it over, and tells no failure."""
    async def find(uri, zone):
        return "https://example.test/notice.mp3"
    assert _failing_station(find, says="PLAYING", holds="https://example.test/notice.mp3") == ([], [])


def test_a_room_given_something_else_meanwhile_keeps_it():
    async def find(uri, zone):
        return "https://example.test/notice.mp3"
    assert _failing_station(find, holds="x-sonosapi-stream:another?sid=254")[1] == []


def test_a_song_a_station_would_hand_out_is_not_a_recording(monkeypatch):
    """Looked for by its address, a station that is walked instead answers
    with a session and its next song."""
    from backend import main
    fetched = []

    class Outward:
        def get(self, url, **_):
            fetched.append(url)
            raise OSError("not to be fetched")

    async def walked(uri, zone, listening=True):
        # Nobody is listening here: a service asked for a station's songs would count one who is.
        assert listening is False
        return {"url": "https://example.test/artist_album_01_song.m4a", "reason": "", "session": "k"}
    monkeypatch.setattr(main, "_service_stream", walked)
    monkeypatch.setattr(main.fetchguard, "safe_to_fetch", lambda url: True)
    monkeypatch.setitem(main.state, "outward", Outward())
    assert asyncio.run(main._recording_instead(BROADCAST, "RINCON_P")) is None
    assert fetched == []


def _described(title, art=""):
    from backend.sonos.playback import recording_didl
    return recording_didl("https://example.test/notice.mp3", title, art)


TITLED_AFTER_ITS_FILE = (
    '<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" '
    'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"><item id="-1" parentID="-1" restricted="true">'
    '<dc:title>notice.mp3</dc:title><upnp:class>object.item.audioItem.musicTrack</upnp:class></item></DIDL-Lite>')


def test_a_recording_goes_by_the_name_it_was_given_with():
    """The speaker titles a plain file after its file name. Its description
    names the station, for every Sonora in the house, whichever of the two is
    read first."""
    from backend.sonos.controller import TransportState
    url = "https://example.test/notice.mp3"
    for described_first in (True, False):
        transport = TransportState(track_uri=url, media_uri=url)
        steps = [lambda: SonosController._apply_media_metadata(transport, _described("A Station")),
                 lambda: SonosController._apply_track_metadata(transport, TITLED_AFTER_ITS_FILE)]
        for step in steps if described_first else reversed(steps):
            step()
        assert transport.title == "A Station"


def test_a_plain_file_given_without_a_name_keeps_its_own():
    from backend.sonos.controller import TransportState
    url = "https://example.test/notice.mp3"
    transport = TransportState(track_uri=url, media_uri=url)
    SonosController._apply_track_metadata(transport, TITLED_AFTER_ITS_FILE)
    assert transport.title == "notice"


def test_a_recording_wears_the_stations_picture():
    from backend.sonos.controller import TransportState
    url = "https://example.test/notice.mp3"
    state = SimpleNamespace(transport=TransportState(track_uri=url, media_uri=url), media_metadata_uri=url,
                            media_metadata=_described("A Station", "https://example.test/logo.png?a=1&b=2"))
    assert SonosController._use_station_art(state)
    assert state.transport.provider_art_uri == "https://example.test/logo.png?a=1&b=2"


def _room_that_hears_its_speaker():
    from backend.sonos.controller import ZoneState
    ctl = SonosController.__new__(SonosController)
    room = ZoneState(uuid="RINCON_P", name="Terrace", host="10.0.0.9")
    ctl.zones, ctl._asking = {room.uuid: room}, {}

    async def nothing(*a, **kw):
        return None
    ctl._zone_for_host = lambda host: room
    for name in ("_note_playback_error", "_broadcast", "_publish_zone", "_note_recently_played", "_follow_sleep_timer"):
        setattr(ctl, name, nothing)
    for name in ("_track_changed", "_audio_changed", "_name_service", "prefetch_art"):
        setattr(ctl, name, lambda *a, **kw: None)
    ctl._ask_soon = lambda state, what, question: question.close()
    return ctl, room


def test_every_sonora_in_the_house_shows_the_station_for_its_recording():
    """One hands the file over; the others only hear of it from the speaker,
    whose message titles the track after the file and brings the station's
    name and picture beside it."""
    url = "https://example.test/notice.mp3"
    ctl, room = _room_that_hears_its_speaker()
    described = _described("A Station", "https://example.test/logo.png")
    asyncio.run(ctl._on_transport(SimpleNamespace(host=room.host, seq=5, properties={
        "AVTransportURI": url, "AVTransportURIMetaData": described, "EnqueuedTransportURI": url,
        "EnqueuedTransportURIMetaData": described, "CurrentTrackURI": url, "CurrentTrackMetaData": TITLED_AFTER_ITS_FILE})))
    assert room.transport.title == "A Station"
    assert room.transport.provider_art_uri == "https://example.test/logo.png"


@pytest.mark.parametrize("messages", [1, 2], ids=["in one message", "the cover a moment later"])
def test_a_songs_own_cover_is_not_hidden_by_the_stations_picture(messages):
    """JazzGroove.org sends each song as a file of its own, with its cover. A
    Sonora just started showed the station's logo in its place, until the next
    song began."""
    ctl, room = _room_that_hears_its_speaker()
    song, cover = "https://example.test/song.mp3", "https://example.test/cover.jpg"
    station = {"AVTransportURI": "x-sonosapi-radio:dreams?sid=1&flags=8224&sn=1", "CurrentTrackURI": song,
               "AVTransportURIMetaData": _described("Dreams", "https://example.test/logo.png")}
    playing = {"CurrentTrackURI": song, "CurrentTrackMetaData": _described("Miss D.D.", cover)}
    for seq, said in enumerate([{**station, **playing}] if messages == 1 else [station, playing]):
        asyncio.run(ctl._on_transport(SimpleNamespace(host=room.host, seq=seq + 5, properties=said)))
    assert room.transport.source == "http_stream"
    assert (room.transport.album_art_uri, room.transport.provider_art_uri) == (cover, "")
