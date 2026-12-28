"""The audio's own header says what it is (backend/sonos/audioheader.py)."""

import asyncio
import struct
from types import SimpleNamespace

from backend.sonos import audioheader
from backend.sonos import controller as module
from backend.sonos.models import TransportState
from backend.sonos.smapi import SmapiError


def flac(rate=44100, bits=16, seconds=200):
    packed = (rate << 44) | (1 << 41) | ((bits - 1) << 36) | (rate * seconds)
    return b"fLaC" + bytes([0, 0, 0, 34]) + bytes(10) + packed.to_bytes(8, "big") + bytes(16)


def mp3_frame(kbps_index=9, tag=b""):
    # MPEG-1 Layer III, 44.1 kHz: index 9 is 128 kbps, a 417-byte frame.
    length = 144 * (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320)[kbps_index] * 1000 // 44100
    return (bytes([0xFF, 0xFB, kbps_index << 4, 0x00]) + tag).ljust(length, b"\0")


def adts_frame(length=418, rate_index=4):
    head = bytes([0xFF, 0xF1, 0x40 | (rate_index << 2), 0x80 | (length >> 11),
                  (length >> 3) & 0xFF, ((length & 7) << 5) | 0x1F, 0xFC])
    return head.ljust(length, b"\0")


def box(kind, body):
    return struct.pack(">I", 8 + len(body)) + kind + body


def mp4(entry=b"mp4a", rate=44100, extra=b""):
    sample = bytes(6) + b"\0\1" + bytes(8) + b"\0\2" + b"\0\x10" + bytes(4) + struct.pack(">HH", rate, 0) + extra
    stsd = box(b"stsd", bytes(4) + struct.pack(">I", 1) + box(entry, sample))
    trak = box(b"trak", box(b"mdia", box(b"minf", box(b"stbl", stsd))))
    mvhd = box(b"mvhd", bytes(12) + struct.pack(">II", 1000, 240000) + bytes(80))
    return box(b"ftyp", b"M4A \0\0\0\0") + box(b"moov", mvhd + trak) + box(b"mdat", bytes(64))


def test_flac_states_its_rate_depth_and_length():
    facts = audioheader.read(flac(96000, 24, 100), total=30_000_000)
    assert (facts.codec, facts.sample_rate, facts.bit_depth, facts.lossless) == ("flac", 96000, 24, True)
    # 30 MB over the 100 s the header counts.
    assert facts.bitrate == 2400


def test_flac_behind_an_id3_tag_is_still_flac():
    tag = b"ID3\x04\x00\x00" + bytes([0, 0, 0, 20]) + bytes(20)
    assert audioheader.read(tag + flac()).codec == "flac"


def test_a_constant_mp3_states_its_bitrate_in_the_frame():
    facts = audioheader.read(mp3_frame() * 4)
    assert (facts.codec, facts.sample_rate, facts.bitrate, facts.lossless, facts.bit_depth) == ("mp3", 44100, 128, False, 0)


def test_a_variable_mp3_takes_its_bitrate_from_size_over_length():
    head = mp3_frame(tag=bytes(32) + b"Xing") + mp3_frame() * 3
    assert audioheader.read(head).bitrate == 0
    assert audioheader.read(head, total=6_000_000, duration=240).bitrate == 200


def test_bytes_that_only_look_like_a_frame_are_not_one():
    # One lone frame, as the second of silence some stations open with.
    assert not audioheader.read(mp3_frame()[:72])
    assert not audioheader.read(bytes(100) + b"\xff\xfb\x90\x00" + bytes(2000))


def test_aac_radio_is_measured_from_its_frames():
    # 418-byte frames of 1024 samples at 44.1 kHz come to 144 kbps.
    facts = audioheader.read(adts_frame() * 40)
    assert (facts.codec, facts.sample_rate, facts.lossless) == ("aac", 44100, False)
    assert 140 <= facts.bitrate <= 148
    # HE-AAC states half its rate, so a low one is left unsaid.
    assert audioheader.read(adts_frame(186, rate_index=7) * 40).sample_rate == 0


def test_a_measured_rate_reads_as_the_figure_a_station_states():
    assert audioheader._nominal(127.6) == 128
    assert audioheader._nominal(129.9) == 128
    assert audioheader._nominal(141.0) == 141


def test_mp4_says_which_encoding_is_inside():
    facts = audioheader.read(mp4(), total=3_840_000)
    assert (facts.codec, facts.sample_rate, facts.lossless, facts.bit_depth) == ("aac", 44100, False, 0)
    # 3.84 MB over the 240 s in the movie header.
    assert facts.bitrate == 128
    config = box(b"alac", bytes(4) + bytes(4) + b"\0" + bytes([24]) + bytes(14) + struct.pack(">I", 96000))
    lossless = audioheader.read(mp4(b"alac", extra=config))
    assert (lossless.codec, lossless.bit_depth, lossless.sample_rate, lossless.lossless) == ("alac", 24, 96000, True)


def test_an_mp4_with_its_index_at_the_end_names_no_encoding():
    head = box(b"ftyp", b"M4A \0\0\0\0") + box(b"mdat", bytes(4000))
    facts = audioheader.read(head, total=3_840_000, duration=240)
    assert facts.codec == "" and facts.bitrate == 128


def test_wav_states_everything_in_its_format_chunk():
    fmt = struct.pack("<HHIIHH", 1, 2, 44100, 176400, 4, 16)
    head = b"RIFF" + bytes(4) + b"WAVE" + b"fmt " + struct.pack("<I", 16) + fmt
    facts = audioheader.read(head)
    assert (facts.codec, facts.sample_rate, facts.bit_depth, facts.bitrate, facts.lossless) == ("wav", 44100, 16, 1411, True)


def test_an_hls_master_states_its_first_variant():
    text = (b'#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=264000,AVERAGE-BANDWIDTH=256000,CODECS="mp4a.40.2"\nhi.m3u8\n'
            b'#EXT-X-STREAM-INF:BANDWIDTH=64000,CODECS="mp4a.40.5"\nlo.m3u8\n')
    facts = audioheader.read(text)
    assert (facts.codec, facts.bitrate) == ("aac", 256)
    # A media playlist states neither.
    assert not audioheader.read(b"#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\na.aac\n")


def test_a_plain_playlist_names_its_streams_and_hls_is_not_one():
    assert audioheader.playlist_targets(b"#EXTM3U\n#EXTINF:-1,A\nhttp://a.example/pre.mp3\nhttps://a.example/live\n") == [
        "http://a.example/pre.mp3", "https://a.example/live"]
    assert audioheader.playlist_targets(b"[playlist]\nNumberOfEntries=1\nFile1=http://a.example/s\n") == ["http://a.example/s"]
    assert audioheader.playlist_targets(b"#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nx.m3u8\n") == []
    assert audioheader.playlist_targets(flac()) == []


def test_nothing_recognized_is_nothing_said():
    assert not audioheader.read(b"")
    assert not audioheader.read(bytes(4096))


# -- the controller's use of it ------------------------------------------

def _controller(answer):
    ctl = module.SonosController.__new__(module.SonosController)
    ctl._audio_read = {}
    ctl._audio_refused = {}
    ctl.credentials_for = lambda *a, **k: {}
    ctl.household_accounts = lambda _h: []
    ctl.smapi = SimpleNamespace(get_media_uri=answer)

    async def by_id(_h, sid):
        return SimpleNamespace(id=sid, auth="Anonymous", endpoint="https://x", name="Service")

    async def serial(_h):
        return "S"
    ctl._service_by_id = by_id
    ctl.device_serial = serial
    return ctl


def _room(uri, **more):
    transport = TransportState(track_uri=uri, media_uri="x-rincon-queue:R#0", service_id=9,
                               track_duration="0:03:20", audio_mime="audio/mp4", **more)
    return SimpleNamespace(uuid="Z", name="Den", transport=transport)


def test_a_track_is_read_once_and_its_facts_kept():
    uri = "x-sonos-http:track%3a1.mp4?sid=9&flags=8224&sn=1"
    asked = []

    async def answer(*, item_id, **_kw):
        asked.append(item_id)
        return {"url": "https://cdn.example/a", "headers": {"Authorization": "x"}}
    ctl = _controller(answer)
    reads = []

    async def read_header(url, headers, duration, depth=0):
        reads.append((url, headers, duration))
        return audioheader.AudioFacts(codec="alac", sample_rate=48000, bit_depth=24, bitrate=1500, lossless=True)
    ctl._read_header = read_header
    household = SimpleNamespace(id="H", generation="S1")
    state = _room(uri)
    assert asyncio.run(ctl._measure_audio(state, household, uri)) is True
    t = state.transport
    assert (t.audio_codec, t.audio_bitrate, t.audio_sample_rate, t.audio_bit_depth, t.audio_lossless) == (
        "alac", 1500, 48000, 24, True)
    assert asked == ["track:1"] and reads == [("https://cdn.example/a", {"Authorization": "x"}, 200.0)]
    # The same track in another room, or again later: nothing is asked.
    again = _room(uri)
    assert asyncio.run(ctl._measure_audio(again, household, uri)) is True
    assert again.transport.audio_codec == "alac" and len(asked) == 1 and len(reads) == 1


def test_a_service_that_keeps_its_audio_is_asked_once():
    uri = "x-sonos-spotify:spotify%3atrack%3a1?sid=9&flags=8224&sn=1"
    asked = []

    async def answer(**_kw):
        asked.append(1)
        return {"url": "x-spotify://spotify:track:1", "headers": {}}
    ctl = _controller(answer)
    household = SimpleNamespace(id="H", generation="S1")
    for _ in range(3):
        state = _room(uri)
        assert asyncio.run(ctl._measure_audio(state, household, uri)) is False
        assert state.transport.audio_codec == ""
    assert len(asked) == 1


def test_a_service_that_faults_is_left_alone_for_a_while():
    uri = "x-sonos-http:track%3a1.mp4?sid=9&flags=8224&sn=1"
    asked = []

    async def answer(**_kw):
        asked.append(1)
        raise SmapiError("Service", "Client.LoginUnsupported", "no")
    ctl = _controller(answer)
    household = SimpleNamespace(id="H", generation="S2")
    assert asyncio.run(ctl._measure_audio(_room(uri), household, uri)) is False
    assert asyncio.run(ctl._measure_audio(_room(uri), household, uri)) is False
    assert len(asked) == 1


def test_a_library_file_is_not_fetched():
    uri = "x-file-cifs://nas/Music/a.flac"
    asked = []

    async def answer(**_kw):
        asked.append(1)
        return {"url": "https://x", "headers": {}}
    ctl = _controller(answer)
    state = SimpleNamespace(uuid="Z", name="Den", transport=TransportState(
        track_uri=uri, media_uri="x-rincon-queue:R#0", audio_mime="audio/flac"))
    assert asyncio.run(ctl._measure_audio(state, SimpleNamespace(id="H", generation="S2"), uri)) is False
    assert asked == [] and state.transport.audio_mime == "audio/flac"


def test_a_plain_station_is_read_at_its_own_address_and_not_kept():
    uri = "x-rincon-mp3radio://https://radio.example/live"
    ctl = _controller(None)
    reads = []

    async def read_header(url, headers, duration, depth=0):
        reads.append(url)
        return audioheader.AudioFacts(codec="mp3", sample_rate=44100, bitrate=128, lossless=False)
    ctl._read_header = read_header
    state = SimpleNamespace(uuid="Z", name="Den", transport=TransportState(track_uri=uri, media_uri=uri))
    household = SimpleNamespace(id="H", generation="S1")
    assert asyncio.run(ctl._measure_audio(state, household, uri)) is True
    assert asyncio.run(ctl._measure_audio(state, household, uri)) is True
    assert reads == ["https://radio.example/live"] * 2
    assert (state.transport.audio_codec, state.transport.audio_bitrate) == ("mp3", 128)


def test_a_services_station_is_asked_about_by_its_own_id():
    uri = "x-sonosapi-stream:s1234?sid=9&flags=8224&sn=0"
    asked = []

    async def answer(*, item_id, **_kw):
        asked.append(item_id)
        return {"url": "https://radio.example/s1234", "headers": {}}
    ctl = _controller(answer)

    async def read_header(url, headers, duration, depth=0):
        return audioheader.AudioFacts(codec="aac", bitrate=128, lossless=False)
    ctl._read_header = read_header
    state = SimpleNamespace(uuid="Z", name="Den", transport=TransportState(track_uri=uri, media_uri=uri, service_id=9))
    assert asyncio.run(ctl._measure_audio(state, SimpleNamespace(id="H", generation="S1"), uri)) is True
    assert asked == ["s1234"] and state.transport.audio_bitrate == 128


def esds(peak, average):
    config = bytes([0x40, 0x15]) + bytes(3) + struct.pack(">II", peak, average)
    decoder = bytes([0x04, 0x80, 0x80, 0x80, len(config)]) + config
    es = bytes(2) + b"\0" + decoder
    return box(b"esds", bytes(4) + bytes([0x03, 0x80, 0x80, 0x80, len(es)]) + es)


def test_aac_whose_peak_is_above_its_average_is_variable():
    # As a service's file stated it: 124,656 on average, 136,432 at its peak.
    facts = audioheader.read(mp4(extra=esds(136432, 124656)), total=3_840_000)
    assert (facts.codec, facts.bitrate, facts.variable) == ("aac", 125, True)


def test_aac_that_holds_its_rate_reads_as_the_round_figure():
    facts = audioheader.read(mp4(extra=esds(128000, 127600)), total=3_900_000)
    assert (facts.bitrate, facts.variable) == (128, False)
    # No rates written: size over length, and nothing said about varying.
    plain = audioheader.read(mp4(), total=3_840_000)
    assert (plain.bitrate, plain.variable) == (128, None)


def test_an_mp3_says_whether_its_rate_varies():
    assert audioheader.read(mp3_frame() * 4).variable is False
    head = mp3_frame(tag=bytes(32) + b"Xing") + mp3_frame() * 3
    assert audioheader.read(head, total=6_000_000, duration=240).variable is True


def test_a_lossless_file_is_not_called_variable():
    assert audioheader.read(flac(), total=20_000_000).variable is None


def test_an_hls_playlist_names_where_to_look_next():
    master = b'#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=96000\nlow/playlist.m3u8\n'
    assert audioheader.hls_first_entry(master) == "low/playlist.m3u8"
    media = b"#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\nhttps://a.example/seg1.aac\n#EXTINF:6,\nseg2.aac\n"
    assert audioheader.hls_first_entry(media) == "https://a.example/seg1.aac"
    assert audioheader.hls_first_entry(flac()) == ""
    assert audioheader.hls_first_entry(b"[playlist]\nFile1=http://a.example/s\n") == ""


def test_the_page_is_told_while_a_track_is_being_read_and_when_it_is_done():
    uri = "x-sonos-http:track%3a1.mp4?sid=9&flags=8224&sn=1"
    ctl = _controller(None)
    ctl._audio_tasks = {}
    ctl._art_tasks = {}
    published = []

    async def publish(state):
        published.append(state.transport.audio_pending)
    ctl._publish_zone = publish
    ctl.household_of = lambda _uuid: SimpleNamespace(id="H", generation="S1")

    async def nothing(*_a, **_k):
        return False
    ctl._measure_audio = nothing
    state = _room(uri)
    state.is_coordinator = True

    async def run():
        ctl._audio_changed(state)
        assert state.transport.audio_pending is True
        await ctl._audio_tasks["Z"]
    asyncio.run(run())
    # Nothing could be read, and the page still hears that the wait is over.
    assert state.transport.audio_pending is False and published == [False]


def test_a_room_with_nothing_to_read_is_never_pending():
    ctl = _controller(None)
    ctl._audio_tasks = {}
    ctl._art_tasks = {}
    state = SimpleNamespace(uuid="Z", name="Den", is_coordinator=True, transport=TransportState(
        track_uri="x-sonos-htastream:RINCON_1:spdif", media_uri="x-sonos-htastream:RINCON_1:spdif"))
    ctl._audio_changed(state)
    assert state.transport.audio_pending is False and ctl._audio_tasks == {}


def _ts_packet(pid: int, payload: bytes, start: bool) -> bytes:
    head = bytes([0x47, (0x40 if start else 0) | pid >> 8, pid & 0xFF, 0x10])
    assert len(payload) <= 184
    if len(payload) < 184:
        # Short packets are padded in an adaptation field ahead of the payload.
        fill = 184 - len(payload) - 1
        head = head[:3] + bytes([0x30, fill]) + (bytes([0]) + b"\xff" * (fill - 1) if fill else b"")
    return head + payload


def _ts_stream(stream_type: int, audio: bytes) -> bytes:
    pmt_body = bytes([0x02, 0xB0, 18, 0, 1, 0xC1, 0, 0, 0xE1, 0x00, 0xF0, 0, stream_type, 0xE1, 0x00, 0xF0, 0, 0, 0, 0, 0])
    out = _ts_packet(0, bytes([0, 0x00, 0xB0, 13, 0, 1, 0xC1, 0, 0, 0, 1, 0xF0, 0x00, 0, 0, 0, 0]), True)
    out += _ts_packet(0x1000, bytes([0]) + pmt_body, True)
    pes = b"\x00\x00\x01\xc0\x00\x00\x80\x80\x05" + b"\x21\x00\x01\x00\x01" + audio
    first = True
    while pes:
        out += _ts_packet(0x100, pes[:184], first)
        pes, first = pes[184:], False
    return out


def test_a_transport_stream_names_its_audio():
    """A transcoding media server sends a track as HLS pieces in a transport
    stream: the program map says AAC, and the frames inside say the rest."""
    frame = bytes([0xFF, 0xF1, 0x50, 0x80, 0x2E, 0x7F, 0xFC]) + bytes(364)
    facts = audioheader.read(_ts_stream(0x0F, frame * 40))
    assert facts.codec == "aac"
    assert facts.sample_rate == 44100
    assert facts.lossless is False


def test_a_transport_stream_of_something_else_is_named_too():
    facts = audioheader.read(_ts_stream(0x81, bytes(2000)))
    assert facts.codec == "ac3"


class _Answer:
    def __init__(self, data: bytes, asked: dict):
        first, _, last = asked["Range"].removeprefix("bytes=").partition("-")
        self._piece = data[int(first):int(last) + 1]
        self.status = 206
        self.headers = {"Content-Range": f"bytes {first}-{last}/{len(data)}"}
        self.url = "https://cdn.example/episode.mp3"
        self.content = self

    async def read(self, n=-1):
        piece, self._piece = self._piece[:n], self._piece[n:]
        return piece

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_exc):
        return False


def test_a_tag_longer_than_the_read_is_stepped_over(monkeypatch):
    """A podcast's cover art and chapter marks can fill a megabyte ahead of
    the audio: the frames are read from where the tag ends, and the tag is
    not counted as audio."""
    size = 300_000
    tag = b"ID3\x04\x00\x00" + bytes([size >> 21 & 127, size >> 14 & 127, size >> 7 & 127, size & 127]) + bytes(size)
    data = tag + mp3_frame() * 600
    ranges = []

    def get(url, headers, timeout):
        ranges.append(headers["Range"])
        return _Answer(data, headers)
    monkeypatch.setattr(module.fetchguard, "safe_to_fetch", lambda url: True)
    me = SimpleNamespace(_outward=SimpleNamespace(get=get), HEADER_WAIT=5)
    facts = asyncio.run(module.SonosController._read_header(me, "https://cdn.example/episode.mp3", {}, 0.0))
    assert ranges == ["bytes=0-65535", f"bytes={len(tag)}-{len(tag) + 65535}"]
    assert facts.codec == "mp3"
    assert facts.bitrate == 128
    assert facts.variable is False


def test_a_service_track_that_is_a_bare_web_address_is_read_as_it_stands():
    """Some services hand the players a plain https address for each track,
    with nothing to ask the service: that address is the audio."""
    uri = "https://audio.example/blocks/123.flac"

    async def answer(**_kw):
        raise AssertionError("the service is not asked")
    ctl = _controller(answer)
    state = _room(uri)
    assert asyncio.run(ctl._audio_address(state, SimpleNamespace(id="H", generation="S1"), uri)) == (uri, {})


def test_a_media_playlist_names_its_opening_piece_and_its_first_piece_of_audio():
    """Audio sent as MP4 fragments is described by the piece EXT-X-MAP names;
    the first fragment and its length give a rate where nothing states one."""
    text = (b"#EXTM3U\n#EXT-X-VERSION:6\n#EXT-X-TARGETDURATION:10\n#EXT-X-MAP:URI=\"init.mp4\"\n"
            b"#EXTINF:9.984,\n#EXT-X-PROGRAM-DATE-TIME:2026-01-01T00:00:00Z\nseg1.m4s\n#EXTINF:9.984,\nseg2.m4s\n")
    assert audioheader.hls_pieces(text) == ("init.mp4", "seg1.m4s", 9.984)
    assert audioheader.hls_pieces(b"#EXTM3U\n#EXTINF:1, nodesc\na.ts\n") == ("", "a.ts", 1.0)
    assert audioheader.hls_pieces(b"#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=256000\nv.m3u8\n") == ("", "", 0.0)
    assert audioheader.hls_pieces(b"ID3") == ("", "", 0.0)
