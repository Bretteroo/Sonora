"""What a piece of audio is, read from its first bytes.

A speaker says only the type of what it plays, and only an S2 player says
anything more. So Sonora reads the opening of the same file or stream itself
and works the rest out: the encoding, the sample rate, the bit depth of a
lossless file, and the bitrate. That is the same on S1 and S2.

Nothing is decoded. Each format states these in its header:

- FLAC: the STREAMINFO block (rate, depth, and the count of samples);
- MP3: the first frame's header, and whether a Xing or VBRI tag follows;
- AAC in ADTS (most radio): the frame headers, whose lengths give the rate;
- MP4: the sample entry in ``moov`` ("mp4a" is AAC, "alac" Apple Lossless),
  and for AAC the average and peak rates its encoder wrote beside it;
- WAV and AIFF: the format chunk; Ogg: the Vorbis or Opus header;
- Windows Media: the stream's properties, in the header every ASF opens with;
- an HLS master playlist: the first variant's BANDWIDTH and CODECS.

A file's average bitrate is its size over its length, where both are known;
a constant-rate MP3 and a live stream state theirs frame by frame. Whatever
a header does not state stays out of the answer.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

#: How much of a file is asked for. A FLAC or MP3 header is in the first few
#: hundred bytes after any ID3 tag; an MP4 written for streaming has its
#: ``moov`` up front, usually within this.
HEAD_BYTES = 64 * 1024


@dataclass
class AudioFacts:
    codec: str = ""              # "flac", "mp3", "aac", "alac", "vorbis", "opus", "wav", "aiff", "wma"
    sample_rate: int = 0         # Hz
    bit_depth: int = 0           # of a lossless file; a lossy one has none
    bitrate: int = 0             # kbps
    lossless: bool | None = None
    #: Whether a lossy file's rate varies, where its header says: True for
    #: an MP3 with a Xing tag or an AAC file whose stated peak is above its
    #: average, False for one that holds a rate, None where nothing says. A
    #: lossless file always varies, so it is not said of one.
    variable: bool | None = None
    duration: float = 0.0        # seconds, where the header states it
    #: Copy-protected, so that only the player it was sold to can play it.
    locked: bool = False

    def __bool__(self) -> bool:
        return bool(self.codec or self.bitrate or self.sample_rate)


_LOSSLESS = {"flac", "alac", "wav", "aiff", "wmalossless"}


def read(head: bytes, total: int = 0, duration: float = 0.0) -> AudioFacts:
    """The facts in ``head``, the first bytes of a file of ``total`` bytes
    that plays for ``duration`` seconds (0 where either is unknown, as for a
    live stream)."""
    facts = _read(head or b"")
    if facts.codec:
        facts.lossless = facts.codec in _LOSSLESS
    if not facts.lossless:
        facts.bit_depth = 0
    else:
        facts.variable = None
    length = facts.duration or duration
    if not facts.bitrate and total > 0 and length > 1:
        facts.bitrate = round(total * 8 / length / 1000)
    if not 0 < facts.bitrate < 20000:
        facts.bitrate = 0
    return facts


def _read(head: bytes) -> AudioFacts:
    body = head[_id3_length(head):]
    if body[:4] == b"fLaC":
        return _flac(body)
    if head[4:8] == b"ftyp":
        return _mp4(head)
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return _wav(head)
    if head[:4] == b"FORM" and head[8:12] in (b"AIFF", b"AIFC"):
        return _aiff(head)
    if head[:4] == b"OggS":
        return _ogg(head)
    if head[:16] == ASF:
        return _asf(head)
    if head.lstrip()[:7] == b"#EXTM3U":
        return _hls(head)
    if _is_ts(head):
        return _ts(head)
    return _frames(body)


def tag_length(head: bytes) -> int:
    """How many bytes of tag stand ahead of the audio. A podcast's can run to
    a megabyte or more of cover art and chapter marks, well past the first
    read, and the audio's own frames only start after it."""
    return _id3_length(head)


def _id3_length(head: bytes) -> int:
    """How long the ID3v2 tag at the front is; 0 where there is none."""
    if head[:3] != b"ID3" or len(head) < 10:
        return 0
    size = (head[6] & 127) << 21 | (head[7] & 127) << 14 | (head[8] & 127) << 7 | (head[9] & 127)
    return 10 + size + (10 if head[5] & 0x10 else 0)


def _flac(body: bytes) -> AudioFacts:
    if len(body) < 26:
        return AudioFacts(codec="flac")
    packed = int.from_bytes(body[18:26], "big")
    rate = packed >> 44
    samples = packed & ((1 << 36) - 1)
    return AudioFacts(codec="flac", sample_rate=rate, bit_depth=((packed >> 36) & 31) + 1,
                      duration=samples / rate if rate and samples else 0.0)


_MP3_RATES = {3: (44100, 48000, 32000), 2: (22050, 24000, 16000), 0: (11025, 12000, 8000)}
_MP3_V1 = (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320)
_MP3_V2 = (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160)
_ADTS_RATES = (96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350)


def _mp3_frame(body: bytes, at: int) -> tuple[int, int, int] | None:
    """(length, kbps, sample rate) of the Layer III frame at ``at``."""
    if at + 4 > len(body) or body[at] != 0xFF or (body[at + 1] & 0xE0) != 0xE0:
        return None
    version, layer = (body[at + 1] >> 3) & 3, (body[at + 1] >> 1) & 3
    rate_index, sample_index = (body[at + 2] >> 4) & 15, (body[at + 2] >> 2) & 3
    if version == 1 or layer != 1 or rate_index in (0, 15) or sample_index == 3:
        return None
    kbps = (_MP3_V1 if version == 3 else _MP3_V2)[rate_index]
    rate = _MP3_RATES[version][sample_index]
    padding = (body[at + 2] >> 1) & 1
    length = (144 if version == 3 else 72) * kbps * 1000 // rate + padding
    return length, kbps, rate


def _adts_frame(body: bytes, at: int) -> tuple[int, int] | None:
    """(length, sample rate) of the ADTS frame at ``at``."""
    if at + 7 > len(body) or body[at] != 0xFF or (body[at + 1] & 0xF6) != 0xF0:
        return None
    index = (body[at + 2] >> 2) & 15
    length = (body[at + 3] & 3) << 11 | body[at + 4] << 3 | body[at + 5] >> 5
    if index >= len(_ADTS_RATES) or length < 7:
        return None
    return length, _ADTS_RATES[index]


def _frames(body: bytes) -> AudioFacts:
    """MP3 or ADTS AAC, found by a frame that is followed by another: a
    stream is joined mid-frame, and two bytes that look like a frame's start
    turn up inside the audio often enough to need the second."""
    for at in range(0, max(0, min(len(body), 16384) - 8)):
        if body[at] != 0xFF:
            continue
        mp3 = _mp3_frame(body, at)
        if mp3 and _mp3_frame(body, at + mp3[0]):
            length, kbps, rate = mp3
            variable = any(tag in body[at:at + length] for tag in (b"Xing", b"VBRI"))
            return AudioFacts(codec="mp3", sample_rate=rate, bitrate=0 if variable else kbps, variable=variable)
        adts = _adts_frame(body, at)
        if adts and _adts_frame(body, at + adts[0]):
            return _adts(body, at)
    return AudioFacts()


def _adts(body: bytes, at: int) -> AudioFacts:
    """AAC in ADTS. The frames' lengths over the time they cover is the
    bitrate. The rate a frame states is the core's, which for HE-AAC (most
    AAC radio) is half the rate that plays, with nothing in the header to
    tell the two apart, so a low one is not reported."""
    count = size = 0
    rate = 0
    while count < 400:
        frame = _adts_frame(body, at)
        if frame is None:
            break
        length, rate = frame
        size += length
        count += 1
        at += length
    facts = AudioFacts(codec="aac", sample_rate=rate if rate > 24000 else 0)
    if count >= 8 and rate:
        seconds = count * 1024 / rate
        facts.bitrate = _nominal(size * 8 / seconds / 1000)
    return facts


_TS = 188
#: What a transport stream's program map calls its audio.
_TS_CODECS = {0x03: "mp3", 0x04: "mp3", 0x0F: "aac", 0x11: "aac", 0x81: "ac3", 0x87: "eac3"}


def _is_ts(head: bytes) -> bool:
    return len(head) >= 3 * _TS and head[0] == head[_TS] == head[2 * _TS] == 0x47


def _ts(head: bytes) -> AudioFacts:
    """An MPEG transport stream, which is what a piece of an HLS stream
    usually is (a transcoding media server sends a track this way). Its
    program map names the audio's encoding; the audio's own frames, taken out
    of their packets, say the rest."""
    codec, audio_pid, audio = "", -1, bytearray()
    for at in range(0, len(head) - _TS + 1, _TS):
        packet = head[at:at + _TS]
        if packet[0] != 0x47:
            break
        pid = (packet[1] & 0x1F) << 8 | packet[2]
        start = bool(packet[1] & 0x40)
        field = (packet[3] >> 4) & 3
        if not field & 1:
            continue
        body = 4 + (1 + packet[4] if field & 2 else 0)
        if body >= _TS:
            continue
        if pid == audio_pid:
            if start and packet[body:body + 3] == b"\x00\x00\x01" and body + 9 <= _TS:
                body += 9 + packet[body + 8]
            audio += packet[body:]
        elif audio_pid < 0 and start and pid != 0:
            # A table opens with a pointer to its first byte; 2 is the
            # program map.
            table = body + 1 + packet[body]
            if table + 12 > _TS or packet[table] != 2:
                continue
            end = min(_TS, table + 3 + ((packet[table + 1] & 0x0F) << 8 | packet[table + 2]) - 4)
            entry = table + 12 + ((packet[table + 10] & 0x0F) << 8 | packet[table + 11])
            while entry + 5 <= end:
                kind = _TS_CODECS.get(packet[entry])
                if kind:
                    codec, audio_pid = kind, (packet[entry + 1] & 0x1F) << 8 | packet[entry + 2]
                    break
                entry += 5 + ((packet[entry + 3] & 0x0F) << 8 | packet[entry + 4])
    if not codec:
        return AudioFacts()
    facts = _frames(bytes(audio)) if codec in ("mp3", "aac") else AudioFacts()
    if facts.codec != codec:
        facts = AudioFacts(codec=codec)
    return facts


def _nominal(kbps: float) -> int:
    """A measured rate as the figure a station would state: the frames of a
    128 kbps stream come to 127.6 or 129.2 over a short stretch."""
    for step in (24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320):
        if abs(kbps - step) <= step * 0.04:
            return step
    return round(kbps)


def _boxes(data: bytes, start: int, end: int):
    """The boxes of an MP4 between two offsets: (type, body start, body end)."""
    at = start
    while at + 8 <= end:
        size = int.from_bytes(data[at:at + 4], "big")
        kind = data[at + 4:at + 8]
        head = 8
        if size == 1:
            size = int.from_bytes(data[at + 8:at + 16], "big")
            head = 16
        elif size == 0:
            size = end - at
        if size < head:
            return
        yield kind, at + head, min(at + size, end)
        at += size


def _find(data: bytes, start: int, end: int, *path: bytes):
    for kind, begin, stop in _boxes(data, start, end):
        if kind == path[0]:
            if len(path) == 1:
                return begin, stop
            found = _find(data, begin, stop, *path[1:])
            if found:
                return found
    return None


def _mp4(head: bytes) -> AudioFacts:
    facts = AudioFacts()
    moov = _find(head, 0, len(head), b"moov")
    if not moov:
        # Written with the index at the end: the type of what is inside is
        # out of reach from here, and stays unsaid.
        return facts
    mvhd = _find(head, *moov, b"mvhd")
    if mvhd:
        begin = mvhd[0]
        if head[begin] == 1:
            scale = int.from_bytes(head[begin + 20:begin + 24], "big")
            length = int.from_bytes(head[begin + 24:begin + 32], "big")
        else:
            scale = int.from_bytes(head[begin + 12:begin + 16], "big")
            length = int.from_bytes(head[begin + 16:begin + 20], "big")
        if scale and length:
            facts.duration = length / scale
    for kind, begin, stop in _boxes(head, *moov):
        if kind != b"trak":
            continue
        stsd = _find(head, begin, stop, b"mdia", b"minf", b"stbl", b"stsd")
        if not stsd:
            continue
        for entry, e_begin, e_stop in _boxes(head, stsd[0] + 8, stsd[1]):
            facts.locked = facts.locked or entry == b"drms"
            if entry not in (b"mp4a", b"alac", b"fLaC", b"Opus", b"ac-3", b"ec-3") or e_stop - e_begin < 28:
                continue
            facts.sample_rate = int.from_bytes(head[e_begin + 24:e_begin + 26], "big")
            facts.codec = {b"mp4a": "aac", b"alac": "alac", b"fLaC": "flac", b"Opus": "opus",
                           b"ac-3": "ac3", b"ec-3": "eac3"}[entry]
            if entry == b"alac":
                config = _find(head, e_begin + 28, e_stop, b"alac")
                if config and config[1] - config[0] >= 28:
                    at = config[0] + 4
                    facts.bit_depth = head[at + 5]
                    facts.sample_rate = int.from_bytes(head[at + 20:at + 24], "big") or facts.sample_rate
            elif entry == b"fLaC":
                facts.bit_depth = int.from_bytes(head[e_begin + 18:e_begin + 20], "big")
            elif entry == b"mp4a":
                esds = _find(head, e_begin + 28, e_stop, b"esds")
                peak, average = _esds_rates(head[esds[0]:esds[1]]) if esds else (0, 0)
                if 8000 <= average <= 2_000_000:
                    # The encoder's own figure for the audio alone, where
                    # size over length would count the container as well.
                    facts.variable = peak > average * 1.02
                    facts.bitrate = round(average / 1000) if facts.variable else _nominal(average / 1000)
            return facts
    return facts


def _esds_rates(body: bytes) -> tuple[int, int]:
    """(peak, average) in bits per second from an ``esds`` box: the two
    figures an encoder writes in the decoder's configuration. (0, 0) where
    the box is not laid out as expected."""
    def descriptor(at: int, tag: int) -> int:
        """Where the body of the descriptor at ``at`` starts, if it is a ``tag``."""
        if at >= len(body) or body[at] != tag:
            return -1
        at += 1
        for _ in range(4):
            if at >= len(body):
                return -1
            more = body[at] & 0x80
            at += 1
            if not more:
                break
        return at
    at = descriptor(4, 0x03)              # past the version and flags
    if at < 0 or at + 3 > len(body):
        return 0, 0
    flags = body[at + 2]
    at += 3 + (2 if flags & 0x80 else 0) + (2 if flags & 0x20 else 0)
    if flags & 0x40 and at < len(body):
        at += 1 + body[at]
    at = descriptor(at, 0x04)
    if at < 0 or at + 13 > len(body):
        return 0, 0
    return int.from_bytes(body[at + 5:at + 9], "big"), int.from_bytes(body[at + 9:at + 13], "big")


def _wav(head: bytes) -> AudioFacts:
    at = 12
    while at + 8 <= len(head):
        kind, size = head[at:at + 4], int.from_bytes(head[at + 4:at + 8], "little")
        if kind == b"fmt " and at + 24 <= len(head):
            rate = int.from_bytes(head[at + 12:at + 16], "little")
            byte_rate = int.from_bytes(head[at + 16:at + 20], "little")
            bits = int.from_bytes(head[at + 22:at + 24], "little")
            return AudioFacts(codec="wav", sample_rate=rate, bit_depth=bits, bitrate=round(byte_rate * 8 / 1000))
        at += 8 + size + (size & 1)
    return AudioFacts(codec="wav")


def _aiff(head: bytes) -> AudioFacts:
    at = 12
    while at + 8 <= len(head):
        kind, size = head[at:at + 4], int.from_bytes(head[at + 4:at + 8], "big")
        if kind == b"COMM" and at + 26 <= len(head):
            channels = int.from_bytes(head[at + 8:at + 10], "big")
            bits = int.from_bytes(head[at + 14:at + 16], "big")
            # The rate is an 80-bit extended float: a 15-bit exponent and a
            # 64-bit mantissa.
            exponent = int.from_bytes(head[at + 16:at + 18], "big") & 0x7FFF
            mantissa = int.from_bytes(head[at + 18:at + 26], "big")
            rate = round(mantissa * 2.0 ** (exponent - 16383 - 63)) if mantissa else 0
            return AudioFacts(codec="aiff", sample_rate=rate, bit_depth=bits,
                              bitrate=round(rate * bits * channels / 1000))
        at += 8 + size + (size & 1)
    return AudioFacts(codec="aiff")


def _ogg(head: bytes) -> AudioFacts:
    at = head.find(b"\x01vorbis")
    if 0 <= at and at + 28 <= len(head):
        rate = int.from_bytes(head[at + 12:at + 16], "little")
        nominal = int.from_bytes(head[at + 20:at + 24], "little", signed=True)
        return AudioFacts(codec="vorbis", sample_rate=rate, bitrate=round(nominal / 1000) if nominal > 0 else 0)
    if b"OpusHead" in head[:256]:
        return AudioFacts(codec="opus", sample_rate=48000)
    at = head.find(b"\x7fFLAC")
    if 0 <= at and b"fLaC" in head[at:at + 16]:
        return _flac(head[head.index(b"fLaC", at):])
    return AudioFacts()


#: What an ASF file, which Windows Media is kept in, and the parts of its header open with.
ASF = bytes.fromhex("3026b2758e66cf11a6d900aa0062ce6c")
_ASF_FILE = bytes.fromhex("a1dcab8c47a9cf118ee400c00c205365")
_ASF_STREAM = bytes.fromhex("9107dcb7b7a9cf118ee600c00c205365")
_ASF_AUDIO = bytes.fromhex("409e69f84d5bcf11a8fd00805f5c442b")
_ASF_LOCKS = (bytes.fromhex("fbb3112223bdd211b4b700a0c955fc6e"), bytes.fromhex("14e68a292226174cb935dae07ee9289c"))
#: Windows Media Audio's first two versions are one family and the rest another each.
_WMA_CODECS = {0x0160: "wma", 0x0161: "wma", 0x0162: "wmapro", 0x0163: "wmalossless", 0x000A: "wmavoice"}


def asf_header_length(head: bytes) -> int:
    """How long an ASF's header is, which any picture is in; 0 for anything else."""
    return int.from_bytes(head[16:24], "little") if head[:16] == ASF and len(head) >= 24 else 0


def _asf(head: bytes) -> AudioFacts:
    facts, at = AudioFacts(), 30
    while at + 24 <= len(head):
        kind, size = head[at:at + 16], int.from_bytes(head[at + 16:at + 24], "little")
        body = head[at + 24:at + size]
        if kind in _ASF_LOCKS:
            facts.locked = True
        elif kind == _ASF_FILE and len(body) >= 64:
            long, lead = int.from_bytes(body[40:48], "little"), int.from_bytes(body[56:64], "little")
            facts.duration = max(0.0, long / 1e7 - lead / 1000)
        elif kind == _ASF_STREAM and body[:16] == _ASF_AUDIO and len(body) >= 70 and not facts.codec:
            said = body[54:]
            facts.codec = _WMA_CODECS.get(int.from_bytes(said[:2], "little"), "")
            facts.sample_rate = int.from_bytes(said[4:8], "little")
            facts.bitrate = _nominal(int.from_bytes(said[8:12], "little") * 8 / 1000)
            facts.bit_depth = int.from_bytes(said[14:16], "little")
        if size < 24:
            break
        at += size
    return facts


_HLS_CODECS = (("mp4a", "aac"), ("flac", "flac"), ("alac", "alac"), ("ec-3", "eac3"), ("ac-3", "ac3"),
               ("opus", "opus"), ("mp3", "mp3"))


def _hls(head: bytes) -> AudioFacts:
    """An HLS master playlist states each variant's rate and codec; the
    first is the one a player starts on. A media playlist states neither."""
    text = head.decode("utf-8", "replace")
    line = re.search(r"#EXT-X-STREAM-INF:([^\r\n]*)", text)
    if not line:
        return AudioFacts()
    facts = AudioFacts()
    rate = re.search(r"(?:AVERAGE-)?BANDWIDTH=(\d+)", line.group(1))
    average = re.search(r"AVERAGE-BANDWIDTH=(\d+)", line.group(1))
    said = average or rate
    if said:
        facts.bitrate = _nominal(int(said.group(1)) / 1000)
    codecs = re.search(r'CODECS="([^"]*)"', line.group(1))
    if codecs:
        named = codecs.group(1).lower()
        facts.codec = next((name for mark, name in _HLS_CODECS if mark in named), "")
    return facts


def hls_first_entry(head: bytes) -> str:
    """The first address an HLS playlist lists (a variant's playlist in a
    master, a piece of audio in a media playlist), as written: it may be
    relative. "" for anything that is not HLS."""
    text = (head or b"")[:16384].decode("utf-8", "replace")
    if not text.lstrip().startswith("#EXTM3U") or "#EXT-X-" not in text and "#EXTINF" not in text:
        return ""
    found = re.search(r"(?m)^\s*([^#\s][^\r\n]*?)\s*$", text)
    return found.group(1) if found else ""


def hls_pieces(head: bytes) -> tuple[str, str, float]:
    """What an HLS media playlist says of its audio: the address of the
    opening piece that describes it (EXT-X-MAP, where the audio is in MP4
    fragments), the address of the first piece of audio, and how many seconds
    that piece plays for. Each as written, "" or 0 where the playlist has
    none; all empty for anything that is not a media playlist."""
    text = (head or b"")[:16384].decode("utf-8", "replace")
    if not text.lstrip().startswith("#EXTM3U") or "#EXTINF" not in text:
        return "", "", 0.0
    opening = re.search(r'#EXT-X-MAP:[^\r\n]*?URI="([^"]+)"', text)
    piece = re.search(r"#EXTINF:\s*([\d.]+)[^\r\n]*\r?\n(?:#[^\r\n]*\r?\n)*\s*([^#\s][^\r\n]*?)\s*(?:\r?\n|$)", text)
    try:
        seconds = float(piece.group(1)) if piece else 0.0
    except ValueError:
        seconds = 0.0
    return (opening.group(1) if opening else ""), (piece.group(2) if piece else ""), seconds


def nominal(kbps: float) -> int:
    return _nominal(kbps)


def playlist_targets(head: bytes) -> list[str]:
    """The streams a plain playlist (M3U or PLS) points at, in its order;
    empty for anything else. A station's address is often one of these and
    not the audio itself, and its first entry may be a second of silence
    ahead of the stream."""
    text = (head or b"")[:8192].decode("utf-8", "replace")
    if "#EXT-X-" in text:
        return []
    if text.lstrip().lower().startswith("[playlist]"):
        return re.findall(r"(?im)^\s*File\d*\s*=\s*(https?://\S+)", text)[:4]
    if text.lstrip().startswith("#EXTM3U") or re.match(r"\s*https?://\S+\s*(\r?\n|$)", text):
        return re.findall(r"(?m)^\s*(https?://\S+)\s*$", text)[:4]
    return []
