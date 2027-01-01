"""What a speaker says is shown before it is asked anything more.

An event leaves some things open: where the track is, what a new source is
called, what it will take. The speaker used to be asked for them before the
room was shown, with its later events waiting behind. On a weak wireless link
each answer took seconds, and a room that had been paused went on playing on
the screen for up to half a minute. The questions are now asked beside the
events, and one answered too late to be true any more is left unused.
"""

import asyncio
from collections import Counter
from types import SimpleNamespace

from backend.sonos import controller as module
from backend.sonos.controller import SonosController, ZoneState
from backend.sonos.events import Event, EventListener

ONE, TWO = "x-sonos-http:one.mp3?sid=1", "x-sonos-http:two.mp3?sid=1"
STATION = "x-sonosapi-stream:kexp?sid=254&sn=1"
ACTIONS = "Set, Stop, Pause, Play, X_DLNA_SeekTime, Next, Previous"


def didl(title, uri="x"):
    return ('<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" '
            'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"><item id="-1" parentID="-1" restricted="true">'
            f'<dc:title>{title}</dc:title><upnp:class>object.item.audioItem.musicTrack</upnp:class><res>{uri}</res></item></DIDL-Lite>')


class Speaker:
    """Answers each action with what ``says`` holds for it, once ``slow``
    no longer names it."""

    def __init__(self, **says):
        self.says, self.asked, self.slow = says, [], {}

    def hold(self, *actions):
        self.slow.update({action: asyncio.Event() for action in actions})

    def answer(self, action, **says):
        self.says[action] = says
        self.slow.pop(action).set()

    async def call(self, host, service, action, args=None, **kw):
        self.asked.append(action)
        said = self.says.get(action, {})
        if action in self.slow:
            await self.slow[action].wait()
            said = self.says.get(action, {})
        return _Answer(said)


class _Answer(dict):
    def int_(self, key, default=0):
        return int(self.get(key, default))


def house(monkeypatch, speaker, clock=None, **transport):
    """One room on ``speaker``, with what the pages are sent kept in ``shown``."""
    clock = clock or [1000.0]
    monkeypatch.setattr(module, "monotonic", lambda: clock[0])
    ctl = SonosController.__new__(SonosController)
    room = ZoneState(uuid="RINCON_A01400", name="Den", host="192.168.0.10", is_coordinator=True)
    room.transport.media_uri = "x-rincon-queue:RINCON_A01400#0"
    room.transport.position_read_at = clock[0]
    for key, value in transport.items():
        setattr(room.transport, key, value)
    ctl.zones, ctl._host_to_zone, ctl.soap = {room.uuid: room}, {room.host: room.uuid}, speaker
    ctl._asking, ctl._told, ctl._presses, ctl._last_sent, ctl._service_names, ctl.shown = {}, Counter(), {}, {}, {}, []

    async def nothing(*args, **kwargs):
        return None

    async def show(message):
        if message["type"] == "zone":
            sent = message["data"]["transport"]
            ctl.shown.append({"state": sent["state"], "at": sent["rel_time"], "track": sent["track_uri"],
                              "title": sent["title"], "waiting": sent["position_waiting"], "room": message["data"]})
    ctl._broadcast = show
    ctl._zone_payload = lambda state: state.as_dict()
    ctl._note_playback_error = ctl._note_recently_played = ctl._settle_position = nothing
    ctl._track_changed = ctl._audio_changed = ctl._use_station_art = lambda state: None
    ctl.dropouts = SimpleNamespace(transport=nothing, forget=lambda uuid: None)
    ctl.prefetch_art = lambda url: None
    ctl._speaker_url = lambda state, path: ""
    return ctl, room, clock


def event(seq=5, **properties):
    return Event("192.168.0.10", "AVTransport", properties, seq=seq)


def test_a_pause_shows_at_once_where_the_clients_had_counted_to(monkeypatch):
    async def go():
        speaker = Speaker()
        speaker.hold("GetPositionInfo")
        ctl, room, clock = house(monkeypatch, speaker, state="PLAYING", track_uri=ONE, rel_time="0:01:00")
        clock[0] += 12.2
        await ctl._on_transport(event(TransportState="PAUSED_PLAYBACK", CurrentTrackURI=ONE))
        assert [(s["state"], s["at"]) for s in ctl.shown] == [("PAUSED_PLAYBACK", "0:01:12")]
        # The speaker's own figure follows when it comes.
        speaker.answer("GetPositionInfo", RelTime="0:01:11", TrackDuration="0:03:00")
        await asyncio.wait(ctl._asking.values())
        assert [(s["state"], s["at"]) for s in ctl.shown[1:]] == [("PAUSED_PLAYBACK", "0:01:11")]
    asyncio.run(go())


def test_a_song_that_stalls_stays_where_it_had_got_to(monkeypatch):
    """The clients count only while a room is PLAYING, and otherwise show the
    reading they were given: the one from the song's start."""
    async def go():
        ctl, room, clock = house(monkeypatch, Speaker(), state="PLAYING", track_uri=ONE, rel_time="0:00:07")
        clock[0] += 90.0
        await ctl._on_transport(event(TransportState="TRANSITIONING", CurrentTrackURI=ONE))
        assert [(s["state"], s["at"]) for s in ctl.shown] == [("TRANSITIONING", "0:01:37")]
    asyncio.run(go())


def test_a_pause_is_not_held_behind_the_questions_of_a_track_change(monkeypatch):
    async def go():
        speaker = Speaker()
        speaker.hold("GetPositionInfo", "GetCurrentTransportActions", "GetMediaInfo")
        ctl, room, clock = house(monkeypatch, speaker, state="PLAYING", track_uri=ONE)
        events = EventListener(session=None)
        events.on("AVTransport", ctl._on_transport)
        events._take_in(event(6, TransportState="PLAYING", CurrentTrackURI=TWO, CurrentTrackMetaData=didl("Two")))
        events._take_in(event(7, TransportState="PAUSED_PLAYBACK", CurrentTrackURI=TWO))
        await asyncio.sleep(0.01)
        assert [(s["state"], s["title"]) for s in ctl.shown] == [("PLAYING", "Two"), ("PAUSED_PLAYBACK", "Two")]
        assert events._draining == {}
        for task in ctl._asking.values():
            task.cancel()
    asyncio.run(go())


def test_an_answer_about_the_track_before_is_not_used(monkeypatch):
    async def go():
        speaker = Speaker(GetCurrentTransportActions={"Actions": ACTIONS})
        speaker.hold("GetPositionInfo")
        ctl, room, clock = house(monkeypatch, speaker, state="PLAYING", track_uri=ONE, rel_time="0:02:50")
        await ctl._on_transport(event(CurrentTrackURI=TWO, CurrentTransportActions=ACTIONS))
        await asyncio.sleep(0)
        # The room stops before the speaker has said how far that track is.
        clock[0] += 3.0
        await ctl._on_transport(event(TransportState="STOPPED", CurrentTrackURI=TWO))
        speaker.answer("GetPositionInfo", RelTime="0:00:03", TrackDuration="0:03:00")
        await asyncio.wait(ctl._asking.values())
        assert speaker.asked.count("GetPositionInfo") == 2
        assert ctl.shown[-1]["state"] == "STOPPED" and ctl.shown[-1]["at"] == "0:00:03"
    asyncio.run(go())


def test_a_position_read_since_by_a_seek_stands(monkeypatch):
    async def go():
        speaker = Speaker()
        speaker.hold("GetPositionInfo")
        ctl, room, clock = house(monkeypatch, speaker, state="TRANSITIONING", track_uri=ONE)
        clock[0] += 1.0
        await ctl._on_transport(event(TransportState="PLAYING", CurrentTransportActions=ACTIONS))
        await asyncio.sleep(0)
        clock[0] += 4.0
        room.transport.rel_time, room.transport.position_read_at = "0:02:00", clock[0]
        speaker.answer("GetPositionInfo", RelTime="0:00:01")
        await asyncio.wait(ctl._asking.values())
        assert room.transport.rel_time == "0:02:00"
    asyncio.run(go())


def test_a_refresh_does_not_put_back_what_an_event_has_changed(monkeypatch):
    async def go():
        speaker = Speaker(GetTransportInfo={"CurrentTransportState": "PLAYING"}, GetTransportSettings={}, GetMediaInfo={})
        speaker.hold("GetPositionInfo")
        ctl, room, clock = house(monkeypatch, speaker, state="PLAYING", track_uri=ONE)
        reading = asyncio.create_task(ctl._refresh_transport(room))
        await asyncio.sleep(0)
        await ctl._on_transport(event(TransportState="PAUSED_PLAYBACK", CurrentTrackURI=ONE))
        speaker.answer("GetPositionInfo", RelTime="0:00:09", Track="1", TrackURI=ONE)
        await reading
        assert room.transport.state == "PAUSED_PLAYBACK"
    asyncio.run(go())


def test_the_words_of_a_new_source_read_back_late_do_not_replace_newer_ones(monkeypatch):
    async def go():
        speaker = Speaker(GetMediaInfo={"CurrentURI": STATION, "CurrentURIMetaData": didl("KEXP")},
                          GetCurrentTransportActions={"Actions": "Set, Stop, Play"})
        speaker.hold("GetPositionInfo")
        ctl, room, clock = house(monkeypatch, speaker, state="STOPPED")
        await ctl._on_transport(event(TransportState="TRANSITIONING", AVTransportURI=STATION, CurrentTrackURI=STATION))
        await asyncio.sleep(0.01)
        assert room.transport.container_title == "KEXP"
        await ctl._on_transport(event(TransportState="PLAYING", CurrentTrackURI=STATION, CurrentTrackMetaData=didl("On air now")))
        speaker.answer("GetPositionInfo", TrackMetaData=didl("Connecting"), RelTime="0:00:00")
        await asyncio.wait(ctl._asking.values())
        assert room.transport.title == "On air now"
        # Where no event brings any, they are the ones to show.
        other = STATION.replace("kexp", "nts1")
        await ctl._on_transport(event(TransportState="TRANSITIONING", AVTransportURI=other, CurrentTrackURI=other))
        await ctl._on_transport(event(TransportState="PLAYING", CurrentTrackURI=other))
        await asyncio.wait(ctl._asking.values())
        assert room.transport.title == "Connecting"
    asyncio.run(go())


def test_what_a_source_takes_is_the_events_to_say_where_it_does(monkeypatch):
    async def go():
        speaker = Speaker()
        speaker.hold("GetCurrentTransportActions", "GetPositionInfo")
        ctl, room, clock = house(monkeypatch, speaker, state="PLAYING", track_uri=ONE)
        await ctl._on_transport(event(CurrentTrackURI=TWO))
        await asyncio.sleep(0)
        await ctl._on_transport(event(CurrentTransportActions=ACTIONS))
        speaker.answer("GetCurrentTransportActions", Actions="Set, Stop, Play")
        speaker.answer("GetPositionInfo", RelTime="0:00:01")
        await asyncio.wait(ctl._asking.values())
        assert room.transport.can_next and room.transport.can_pause
    asyncio.run(go())


def test_a_room_regrouped_while_its_speaker_was_asked_is_shown_as_it_is_now(monkeypatch):
    async def go():
        speaker = Speaker()
        speaker.hold("GetPositionInfo")
        ctl, room, clock = house(monkeypatch, speaker, state="PLAYING", track_uri=ONE)
        await ctl._on_transport(event(TransportState="PAUSED_PLAYBACK", CurrentTrackURI=ONE))
        await asyncio.sleep(0)
        now = ZoneState(uuid=room.uuid, name="Den", host=room.host, is_coordinator=True, volume=30,
                        group_members=[room.uuid, "RINCON_B01400"], transport=room.transport)
        ctl.zones[room.uuid] = now
        speaker.answer("GetPositionInfo", RelTime="0:00:09")
        await asyncio.wait(ctl._asking.values())
        assert ctl.shown[-1]["at"] == "0:00:09" and ctl.shown[-1]["room"]["volume"] == 30
        assert ctl.shown[-1]["room"]["group_members"] == [room.uuid, "RINCON_B01400"]
        # Bonded to another meanwhile, it is a room no longer.
        speaker.hold("GetPositionInfo")
        await ctl._on_transport(event(TransportState="PLAYING", CurrentTrackURI=ONE, CurrentTransportActions=ACTIONS))
        await asyncio.sleep(0)
        ctl.zones, shown = {}, len(ctl.shown)
        speaker.answer("GetPositionInfo", RelTime="0:00:10")
        await asyncio.wait(ctl._asking.values())
        assert len(ctl.shown) == shown
    asyncio.run(go())


def test_a_television_just_turned_on_does_not_wear_what_it_last_said(monkeypatch):
    TV = "x-sonos-htastream:RINCON_A01400:spdif"

    async def go():
        speaker = Speaker()
        speaker.hold("GetZoneInfo", "GetPositionInfo", "GetMediaInfo", "GetCurrentTransportActions")
        ctl, room, clock = house(monkeypatch, speaker, state="PAUSED_PLAYBACK", track_uri=ONE)
        room.ht_input, room.ht_signal, room.ht_audio_in = "HDMI", "No Signal", 0
        read = []

        async def tv_input(state):
            read.append(state.uuid)
        ctl._read_tv_input = tv_input
        await ctl._on_transport(event(TransportState="PLAYING", AVTransportURI=TV, CurrentTrackURI=TV))
        shown = ctl.shown[0]["room"]["transport"]
        assert (shown["source"], shown["tv_input"], shown["tv_signal_text"], shown["tv_format_code"]) == ("tv", "HDMI", "", None)
        speaker.answer("GetZoneInfo", HTAudioIn="33554434")
        await asyncio.sleep(0.01)
        assert read == [room.uuid] and ctl.shown[-1]["room"]["transport"]["tv_format_code"] == 33554434
        for task in ctl._asking.values():
            task.cancel()
    asyncio.run(go())


def test_a_station_goes_on_the_recent_list_once_its_name_is_in_hand(monkeypatch):
    async def go():
        speaker = Speaker(GetPositionInfo={"RelTime": "0:00:00"}, GetCurrentTransportActions={"Actions": "Set, Stop, Play"})
        speaker.hold("GetMediaInfo")
        ctl, room, clock = house(monkeypatch, speaker, state="STOPPED")
        noted = []

        async def note(state, catch_up=False):
            noted.append((state.transport.media_uri, state.transport.container_title, catch_up))
        ctl._note_recently_played = note
        await ctl._on_transport(event(TransportState="PLAYING", AVTransportURI=STATION, CurrentTrackURI=STATION))
        await asyncio.sleep(0.01)
        assert noted == []
        speaker.answer("GetMediaInfo", CurrentURI=STATION, CurrentURIMetaData=didl("KEXP"))
        await asyncio.wait(ctl._asking.values())
        assert noted == [(STATION, "KEXP", False)]
        # Named by the event itself, it has nothing to wait for.
        speaker.hold("GetMediaInfo")
        other = STATION.replace("kexp", "nts1")
        await ctl._on_transport(event(AVTransportURI=other, CurrentTrackURI=other, AVTransportURIMetaData=didl("NTS 1")))
        await asyncio.sleep(0.01)
        assert noted[1:] == [(other, "NTS 1", False)]
        for task in ctl._asking.values():
            task.cancel()
    asyncio.run(go())


def test_a_room_first_heard_from_while_it_plays_goes_on_the_recent_list(monkeypatch):
    """Read before its first event, it shows no change in it."""
    async def go():
        ctl, room, clock = house(monkeypatch, Speaker(), state="PLAYING", track_uri=ONE)
        noted = []

        async def note(state, catch_up=False):
            noted.append(catch_up)
        ctl._note_recently_played = note
        for seq, after in ((5, []), (0, [True])):
            await ctl._on_transport(event(seq=seq, TransportState="PLAYING", CurrentTrackURI=ONE))
            await asyncio.sleep(0.01)
            assert noted == after
        for task in ctl._asking.values():
            task.cancel()
    asyncio.run(go())


def test_a_track_held_at_its_start_is_not_let_go_by_the_next_watch_on_it(monkeypatch):
    """A stream buffers through TRANSITIONING and on into PLAYING, its count
    at 0:00. The second event takes up the watch from the first, and the first
    ending used to start the clients' clocks."""
    monkeypatch.setattr(module, "SETTLE_AFTER", ())

    async def go():
        speaker = Speaker(GetPositionInfo={"RelTime": "0:00:00", "TrackDuration": "0:00:00"},
                          GetCurrentTransportActions={"Actions": "Set, Stop, Play"})
        ctl, room, clock = house(monkeypatch, speaker, state="STOPPED", track_uri=STATION)
        ctl._settle_position = lambda state, uri: SonosController._settle_position(ctl, state, uri)
        await ctl._on_transport(event(TransportState="TRANSITIONING", CurrentTrackURI=TWO))
        await asyncio.sleep(0.05)
        assert room.transport.position_waiting
        await ctl._on_transport(event(TransportState="PLAYING", CurrentTrackURI=TWO))
        await asyncio.sleep(0.05)
        playing = [s["waiting"] for s in ctl.shown if s["state"] == "PLAYING"]
        assert playing and all(playing)
        speaker.says["GetPositionInfo"] = {"RelTime": "0:00:01"}
        await asyncio.wait(ctl._asking.values())
        assert not room.transport.position_waiting and ctl.shown[-1]["at"] == "0:00:01"
    asyncio.run(go())


PORTRAIT = "x-sonosapi-radio:sonos%3A159547?sid=303&flags=8300&sn=16"
SONG = "x-sonosapi-hls-static:song?sid=303&flags=8&sn=16"


def paused_station(monkeypatch, picture):
    """A Sonos Radio station as its speaker reports it once it is paused: no
    track at all, and the station's own description, with a picture or none."""
    described = didl("Portrait Mode")
    if picture:
        described = described.replace("<upnp:class>", f"<upnp:albumArtURI>{picture}</upnp:albumArtURI><upnp:class>")
    speaker = Speaker(GetTransportInfo={"CurrentTransportState": "STOPPED"}, GetTransportSettings={},
                      GetPositionInfo={"Track": "0", "TrackDuration": "0:00:00", "TrackMetaData": "", "TrackURI": "", "RelTime": "0:00:00"},
                      GetMediaInfo={"CurrentURI": PORTRAIT, "CurrentURIMetaData": described},
                      GetCurrentTransportActions={"Actions": "Set, Stop, Play"})
    ctl, room, clock = house(monkeypatch, speaker, state="PLAYING", media_uri=PORTRAIT, track_uri=SONG, title="The Song",
                             artist="The Singer", container_title="Portrait Mode", service_id=303, provider_art_uri="https://art.example/song.jpg")
    room.media_metadata, room.media_metadata_uri = described, PORTRAIT
    del ctl._track_changed, ctl._use_station_art
    ctl._art_tasks, ctl.services_asked = {}, []
    ctl.prefetch_art = lambda url, first=False: None

    async def service(state, track_uri, item_id=""):
        ctl.services_asked.append(item_id)
        state.transport.provider_art_uri = "https://art.example/from-the-service.jpg"
    ctl._resolve_provider_art = service
    full = {"TransportState": "STOPPED", "CurrentTrackURI": "", "CurrentTrackMetaData": "", "AVTransportURI": PORTRAIT,
            "AVTransportURIMetaData": described, "EnqueuedTransportURIMetaData": described}
    looks = lambda: (room.transport.title, room.transport.artist, room.transport.provider_art_uri)
    return ctl, room, full, looks


def look_over_the_house(ctl, room):
    """A room is built anew with each look over the house: what plays is
    carried over, and the station's description is not."""
    room.media_metadata = room.media_metadata_uri = ""
    return ctl._refresh_transport(room)


def test_a_paused_station_goes_by_its_name_however_it_is_read(monkeypatch):
    """Office's Portrait Mode, paused: an event named it, each reading of the
    room took the name away, and the next event brought it back."""
    async def go():
        picture = "https://art.example/portrait-mode.png"
        ctl, room, full, looks = paused_station(monkeypatch, picture)
        await ctl._on_transport(event(**full))
        seen = [looks()]
        for _ in range(2):
            await look_over_the_house(ctl, room)
            await asyncio.sleep(0)
            seen.append(looks())
            await ctl._on_transport(event(seq=0, **full))
            await asyncio.sleep(0)
            seen.append(looks())
        assert set(seen) == {("Portrait Mode", "", picture)}
        assert ctl.services_asked == []
        assert {shown["title"] for shown in ctl.shown} == {"Portrait Mode"}
    asyncio.run(go())


def test_a_pause_that_names_no_station_shows_the_one_it_was(monkeypatch):
    async def go():
        ctl, room, full, looks = paused_station(monkeypatch, "")
        await ctl._on_transport(event(TransportState="STOPPED", CurrentTrackURI="", CurrentTrackMetaData=""))
        assert looks()[:2] == ("Portrait Mode", "")
    asyncio.run(go())


def test_a_paused_stations_picture_is_asked_for_once(monkeypatch):
    """One whose description names no picture: its service is asked, and the
    answer stands through the events and readings that follow."""
    async def go():
        ctl, room, full, looks = paused_station(monkeypatch, "")
        await ctl._on_transport(event(**full))
        await asyncio.sleep(0)
        for _ in range(3):
            await look_over_the_house(ctl, room)
            await asyncio.sleep(0)
            await ctl._on_transport(event(seq=0, **full))
            await asyncio.sleep(0)
            assert looks() == ("Portrait Mode", "", "https://art.example/from-the-service.jpg")
        assert len(ctl.services_asked) == 1
        # Another station, loaded and not playing, has its own.
        other = {**full, "AVTransportURI": PORTRAIT.replace("159547", "1"), "AVTransportURIMetaData": didl("Nighttime"),
                 "EnqueuedTransportURIMetaData": didl("Nighttime")}
        await ctl._on_transport(event(**other))
        assert looks()[0] == "Nighttime" and "from-the-service" not in looks()[2]
    asyncio.run(go())


def test_an_emptied_queue_is_called_nothing(monkeypatch):
    async def go():
        speaker = Speaker(GetTransportInfo={"CurrentTransportState": "STOPPED"}, GetTransportSettings={}, GetPositionInfo={"TrackURI": "", "TrackMetaData": ""},
                          GetMediaInfo={"CurrentURI": "x-rincon-queue:RINCON_A01400#0", "CurrentURIMetaData": ""})
        ctl, room, clock = house(monkeypatch, speaker, state="PLAYING", track_uri=ONE, title="The Song", container_title="Summer Playlist")
        await ctl._refresh_transport(room)
        assert (room.transport.title, room.transport.container_title) == ("", "")
    asyncio.run(go())
