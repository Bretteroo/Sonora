"""What is known about the audio a room plays: its encoding, its bitrate,
and its sample format.

Sonora reads these from the opening of the audio itself wherever it can
reach it (audioheader.py), which is the same for an S1 player and an S2 one.
The helpers here are for what stands in when it cannot, each a fact a
speaker, a music service, or a station states about itself:

- the encoding is the MIME type in the playing track's ``<res protocolInfo>``
  ("sonos.com-http:*:audio/flac:*"), which both generations report, or the
  ``mimeType`` a service gives for a station;
- a station's bitrate is the ``bitrate`` in its SMAPI ``streamMetadata``, or
  the ``icy-br`` header a plain radio stream answers with;
- the bit depth and sample rate are the ``quality`` block of an S2 player's
  ``playbackMetadata``. S1 players send no such block (2026-11-26).

A fact nobody states stays unknown and is not shown.
"""

from __future__ import annotations

import re
from urllib.parse import unquote


def mime_of(protocol_info: str) -> str:
    """The MIME type in a DIDL ``protocolInfo`` ("a:b:mime:d"), or ""."""
    parts = (protocol_info or "").split(":")
    mime = parts[2].strip().lower() if len(parts) >= 3 else ""
    return mime if "/" in mime else ""


def clean_mime(declared: str) -> str:
    """A Content-Type or mimeType reduced to a bare audio type, or ""."""
    mime = (declared or "").split(";", 1)[0].strip().lower()
    return mime if re.fullmatch(r"(audio|application)/[a-z0-9.+-]+", mime) else ""


def kbps(said: object) -> int | None:
    """A stated bitrate in kbps. Stations write "128", "128,128", or the
    figure in bits per second; anything else is no answer."""
    match = re.match(r"\s*(\d{1,7})", str(said if said is not None else ""))
    if not match:
        return None
    value = int(match.group(1))
    if value >= 8000:
        value = round(value / 1000)
    return value if 8 <= value <= 9999 else None


def quality_of(metadata: dict, track_uri: str) -> dict | None:
    """The quality block of a ``playbackMetadata`` answer, when the answer is
    about the track at ``track_uri``.

    The answer can trail a track change by a moment, so its item id is looked
    for in the URI the transport reports. None means the answer is about
    something else; an empty dict means it is this track and states nothing.
    """
    track = ((metadata or {}).get("currentItem") or {}).get("track") or {}
    object_id = str((track.get("id") or {}).get("objectId") or "")
    if object_id and not _same_item(object_id, track_uri or ""):
        return None
    quality = track.get("quality") or {}
    facts: dict = {}
    depth, rate = quality.get("bitDepth"), quality.get("sampleRate")
    if isinstance(depth, int) and 8 <= depth <= 64:
        facts["bit_depth"] = depth
    if isinstance(rate, int) and 8000 <= rate <= 768000:
        facts["sample_rate"] = rate
    if isinstance(quality.get("lossless"), bool):
        facts["lossless"] = quality["lossless"]
    # A player states 16 bits for an MP3 as well; a lossy encoding has no
    # bit depth to speak of.
    if facts.get("lossless") is False:
        facts.pop("bit_depth", None)
    return facts


def as_dict(facts) -> dict:
    """What an audio file's own header said (``audioheader.AudioFacts``), as a transport carries it."""
    return {"codec": facts.codec, "bitrate": facts.bitrate or None, "variable": facts.variable,
            "sample_rate": facts.sample_rate or None, "bit_depth": facts.bit_depth or None,
            "lossless": facts.lossless}


def _same_item(object_id: str, track_uri: str) -> bool:
    """Whether a player's item id and a transport's track URI name one item.

    A service track's id sits inside its URI, percent-encoded. A library
    file's is the same path under another scheme: the id reads
    ``S://host/share/a.mp3`` where the URI reads ``x-file-cifs://host/share/a.mp3``.
    """
    wanted, uri = unquote(object_id), unquote(track_uri)
    if wanted in uri or object_id in track_uri:
        return True
    path = wanted.split("//", 1)
    return len(path) == 2 and bool(path[1]) and uri.split("//", 1)[-1] == path[1]


def stream_url(track_uri: str) -> str:
    """The http(s) address behind a plain radio URI, or "" for anything a
    station does not serve directly (a service's stream, HLS, a file)."""
    scheme, _, rest = (track_uri or "").partition(":")
    scheme = scheme.lower()
    if scheme in ("http", "https"):
        return track_uri
    if scheme in ("x-rincon-mp3radio", "aac", "hls-radio"):
        rest = rest.lstrip("/")
        if re.match(r"https?://", rest, re.I):
            return rest
        return "http://" + rest if rest else ""
    return ""
