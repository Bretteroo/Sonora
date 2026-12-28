"""What Sonora says about the audio a room plays is only what a speaker, a
service, or a station states (backend/sonos/audiofacts.py)."""

import asyncio
from types import SimpleNamespace

from backend.sonos import audiofacts
from backend.sonos import controller as module
from backend.sonos.models import TransportState
from backend.sonos.smapi import SmapiError


def test_the_type_is_read_from_protocol_info():
    assert audiofacts.mime_of("sonos.com-http:*:audio/flac:*") == "audio/flac"
    assert audiofacts.mime_of("x-file-cifs:*:audio/MPEG:*") == "audio/mpeg"
    # A station's track names no type, and a wildcard is not one.
    assert audiofacts.mime_of("x-rincon-mp3radio:*:*:*") == ""
    assert audiofacts.mime_of("") == ""


def test_a_stated_bitrate_is_read_in_kbps():
    assert audiofacts.kbps("128") == 128
    assert audiofacts.kbps("128,128") == 128
    assert audiofacts.kbps(320) == 320
    # Some stations state bits per second.
    assert audiofacts.kbps("128000") == 128
    assert audiofacts.kbps("") is None
    assert audiofacts.kbps(None) is None
    assert audiofacts.kbps("Quality 2") is None
    assert audiofacts.kbps("0") is None


def test_quality_is_taken_only_for_the_track_playing():
    answer = {"currentItem": {"track": {
        "id": {"objectId": "track:42"},
        "quality": {"bitDepth": 16, "sampleRate": 44100, "lossless": True, "immersive": False}}}}
    uri = "x-sonos-http:track%3a42.flac?sid=1&flags=8224&sn=3"
    assert audiofacts.quality_of(answer, uri) == {"bit_depth": 16, "sample_rate": 44100, "lossless": True}
    # The answer still names the last track: not this one's.
    assert audiofacts.quality_of(answer, "x-sonos-http:track%3a43.flac?sid=1") is None
    # This track, with a quality block that states nothing (seen stopped).
    empty = {"currentItem": {"track": {"id": {"objectId": "track:42"}, "quality": {}}}}
    assert audiofacts.quality_of(empty, uri) == {}
    assert audiofacts.quality_of({}, uri) == {}


def test_only_a_plain_radio_uri_names_a_stream_to_ask():
    assert audiofacts.stream_url("x-rincon-mp3radio://https://radio.example/live") == "https://radio.example/live"
    assert audiofacts.stream_url("x-rincon-mp3radio://radio.example/live") == "http://radio.example/live"
    assert audiofacts.stream_url("aac://radio.example/a") == "http://radio.example/a"
    assert audiofacts.stream_url("x-sonosapi-stream:s1?sid=254") == ""
    assert audiofacts.stream_url("x-file-cifs://nas/a.flac") == ""


def test_a_new_track_keeps_no_figure_from_the_last():
    transport = TransportState(track_uri="x-sonos-http:a.flac?sid=1", audio_bitrate=320,
                               audio_bit_depth=24, audio_sample_rate=96000, audio_lossless=True)
    ctl = module.SonosController.__new__(module.SonosController)
    ctl._audio_tasks = {}
    ctl._art_tasks = {}
    # Not a coordinator, so nothing is asked; the old figures still go.
    ctl._audio_changed(SimpleNamespace(uuid="Z", is_coordinator=False, transport=transport))
    assert (transport.audio_bitrate, transport.audio_bit_depth,
            transport.audio_sample_rate, transport.audio_lossless) == (None, None, None, None)


def test_the_speakers_type_is_kept_and_cleared_with_the_track():
    transport = TransportState(track_uri="x-sonos-http:a.flac?sid=1")
    didl = ('<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" '
            'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">'
            '<item id="-1" parentID="-1" restricted="true">'
            '<res protocolInfo="sonos.com-http:*:audio/flac:*" duration="0:03:00">x-sonos-http:a.flac?sid=1</res>'
            '<dc:title>A</dc:title><upnp:class>object.item.audioItem.musicTrack</upnp:class></item></DIDL-Lite>')
    module.SonosController._apply_track_metadata(transport, didl)
    assert transport.audio_mime == "audio/flac"
    module.SonosController._forget_track(transport)
    assert transport.audio_mime == ""


def _station_controller(answer):
    ctl = module.SonosController.__new__(module.SonosController)
    ctl._art_faults = {}
    ctl.credentials_for = lambda *a, **k: {}
    ctl.household_accounts = lambda _h: []
    ctl.smapi = SimpleNamespace(get_media_metadata=answer)

    async def by_id(_h, sid):
        return SimpleNamespace(id=sid, auth="Anonymous", endpoint="https://x", name="Radio")

    async def serial(_h):
        return "S"
    ctl._service_by_id = by_id
    ctl.device_serial = serial
    return ctl


def test_a_station_takes_its_type_and_bitrate_from_its_service():
    uri = "x-sonosapi-stream:s1?sid=254&flags=8224&sn=0"
    transport = TransportState(track_uri=uri, media_uri=uri, service_id=254)
    state = SimpleNamespace(uuid="Z", name="Den", transport=transport)

    async def answer(**_kw):
        return SimpleNamespace(mime_type="audio/mpeg; charset=x", bitrate=192)
    ctl = _station_controller(answer)
    assert asyncio.run(ctl._read_station_audio(state, SimpleNamespace(id="H"), uri)) is True
    assert (transport.audio_mime, transport.audio_bitrate) == ("audio/mpeg", 192)


def test_a_service_that_faults_on_a_station_is_left_alone_for_a_while():
    uri = "x-sonosapi-stream:s1?sid=254&flags=8224&sn=0"
    transport = TransportState(track_uri=uri, media_uri=uri, service_id=254)
    state = SimpleNamespace(uuid="Z", name="Den", transport=transport)
    asked = []

    async def answer(**_kw):
        asked.append(1)
        raise SmapiError("Radio", "Server.TypeError", "no")
    ctl = _station_controller(answer)
    assert asyncio.run(ctl._read_station_audio(state, SimpleNamespace(id="H"), uri)) is False
    assert asyncio.run(ctl._read_station_audio(state, SimpleNamespace(id="H"), uri)) is False
    assert len(asked) == 1
    assert (transport.audio_mime, transport.audio_bitrate) == ("", None)


def test_a_tracks_type_is_not_taken_from_its_service():
    transport = TransportState(track_uri="x-sonos-http:a.flac?sid=1", audio_mime="audio/flac")
    module.SonosController._note_service_audio(transport, SimpleNamespace(mime_type="audio/mpeg", bitrate=128))
    assert (transport.audio_mime, transport.audio_bitrate) == ("audio/flac", None)


def test_a_library_files_quality_is_matched_by_its_path():
    answer = {"currentItem": {"track": {
        "id": {"objectId": "S://nas/Music/Some%20Band/01%20Song.mp3"},
        "quality": {"bitDepth": 16, "sampleRate": 44100, "lossless": False}}}}
    uri = "x-file-cifs://nas/Music/Some%20Band/01%20Song.mp3"
    # This file, and a lossy one: its sample rate, and no bit depth.
    assert audiofacts.quality_of(answer, uri) == {"sample_rate": 44100, "lossless": False}
    assert audiofacts.quality_of(answer, "x-file-cifs://nas/Music/Some%20Band/02%20Other.mp3") is None
