"""A browser-playable URL for a Sonos URI, where one exists.

Sonora can play to the browser itself -- the "This browser" room -- but a
browser is not a speaker: it cannot join a household, and it cannot fetch what
a speaker fetches. A speaker is handed a Sonos-scheme URI and calls the
service's ``getMediaURI`` with the household's own token; the page has neither
the token nor the scheme handlers.

What is left is what a browser can already play: a plain HTTP stream. That
covers internet radio, which is most of what anyone would want out of a
laptop's speakers -- SomaFM, 80s80s, TuneIn stations, anything added through
Add Radio Station -- and it covers it exactly, because a Sonos radio URI is a
plain URL behind a scheme prefix.

Everything else says so rather than half-working: a service track
(``x-sonos-http:``), a service station (``x-sonosapi-stream:``), a queue
(``x-rincon-queue:``) and a library file (``x-file-cifs:``) all need either a
service token or an SMB client, and neither belongs in the page. The server
has both, and answers for what it can fetch before this does (main.py).
"""

from __future__ import annotations

import re
from urllib.parse import urljoin
import urllib.parse

#: Scheme prefixes that are a plain URL underneath, with the scheme to assume
#: when the remainder carries none.
_PLAIN = {
    "x-rincon-mp3radio://": "http",
    "aac://": "http",
    "mms://": "http",
    "hls-radio://": "https",
    "x-rincon-mp3radio:": "http",
}

#: Schemes a speaker resolves with a token or a mount, which the page cannot.
#: Some of these do resolve, one call further on: the service ones are handed
#: to the provider's own getMediaURI in main.py before this answer stands.
_NEEDS_SPEAKER = (
    "x-sonos-http:", "x-sonosapi-stream:", "x-sonosapi-radio:", "x-sonosapi-hls:",
    "x-sonosapi-hls-static:", "x-sonos-spotify:", "x-sonosprog-http:",
    "x-file-cifs:", "x-rincon:", "x-rincon-stream:",
    "x-sonos-vli:", "x-sonos-htastream:",
)

#: A whole album, playlist or queue: not one stream but an ordered list. A
#: service's own is read there and played a track at a time (main.py) before
#: this answer stands; what is left is a list only a speaker can open.
_NEEDS_QUEUE = ("x-rincon-cpcontainer:", "x-rincon-queue:")


def browser_url(uri: str) -> dict:
    """``{"url", "reason"}``: the URL to play, or why there is not one.

    ``reason`` is a key the interface turns into a sentence, so the wording
    stays with the rest of the strings: ``needs-speaker`` for a source only a
    speaker can fetch, ``needs-queue`` for an album or playlist, which is a
    list rather than a stream, ``unknown`` for a scheme this does not
    recognize, and ``""`` when there is a URL.
    """
    raw = (uri or "").strip()
    if not raw:
        return {"url": "", "reason": "unknown"}
    lowered = raw.lower()
    if lowered.startswith(("http://", "https://")):
        return {"url": raw, "reason": ""}
    for prefix, scheme in _PLAIN.items():
        if lowered.startswith(prefix):
            rest = raw[len(prefix):].lstrip("/")
            if not rest:
                break
            if "://" in rest:
                return {"url": rest, "reason": ""}
            return {"url": f"{scheme}://{rest}", "reason": ""}
    if lowered.startswith(_NEEDS_QUEUE):
        return {"url": "", "reason": "needs-queue"}
    if lowered.startswith(_NEEDS_SPEAKER):
        return {"url": "", "reason": "needs-speaker"}
    return {"url": "", "reason": "unknown"}


def stream_host(url: str) -> str:
    """The host a stream comes from, for a message about it."""
    try:
        return urllib.parse.urlsplit(url).hostname or ""
    except ValueError:
        return ""


#: Content types that name a list of streams rather than audio. A speaker
#: follows these itself; a browser's <audio> element will not.
_PLAYLIST_TYPES = (
    "audio/x-mpegurl", "audio/mpegurl", "application/x-mpegurl",
    "audio/x-scpls", "audio/scpls", "application/pls+xml",
    "text/uri-list", "application/xspf+xml",
    # An HLS manifest wears the same clothes; reading it is how the two are
    # told apart, since only one of them lists whole streams.
    "application/vnd.apple.mpegurl",
)


def looks_like_playlist(content_type: str, url: str) -> bool:
    """Whether what came back is a list of streams to pick from.

    TuneIn answers getMediaURI with ``Tune.ashx``, which serves an M3U of the
    station's stream URLs (measured 2026-09-10, ``audio/x-mpegurl``), and
    plenty of stations are published as .pls to begin with.
    """
    kind = (content_type or "").split(";")[0].strip().lower()
    if kind in _PLAYLIST_TYPES:
        return True
    path = urllib.parse.urlsplit(url or "").path.lower()
    return path.endswith((".m3u", ".m3u8", ".pls", ".xspf", ".asx"))


_KEY_TAGS = ("#EXT-X-KEY", "#EXT-X-SESSION-KEY")


def _key_lock(line: str) -> str | None:
    """What a manifest's key line is locked with, for ``hls_lock``."""
    if not line.startswith(_KEY_TAGS) or "METHOD=NONE" in line:
        return None
    keyformat = re.search(r'KEYFORMAT="([^"]*)"', line)
    match = re.search(r'URI="([^"]*)"', line)
    if match is None or (keyformat and keyformat.group(1) != "identity"):
        return ""
    uri = match.group(1)
    scheme = re.match(r"([a-z][a-z0-9+.-]*):", uri, re.IGNORECASE)
    if scheme is None or scheme.group(1).lower() in ("http", "https"):
        return None         # one with no scheme is beside the manifest
    if scheme.group(1).lower() == "data":
        payload = uri.split(",", 1)[1] if "," in uri else ""
        if len(payload.encode("utf-8", "replace")) == 16:
            return None
    elif scheme.group(1).lower() == "skd":
        return ""
    return uri if "METHOD=AES-128" in line else ""


def hls_lock(body: str) -> str | None:
    """What an HLS manifest is locked with that a browser cannot open by
    itself; None where there is no such lock.

    A manifest may name an AES-128 key by URL, which any player can fetch and
    use. Mixcloud instead writes ``URI="data:text/plain,/secure/hls_aes128/…"``
    -- a path where the sixteen key bytes should be (measured 2026-09-10). A
    speaker that meets such an address shows it to the service, which gives
    it the key (SMAPI's ``getContentKey``), so the address is what is handed
    back here, for the service to be asked with.

    "" is a lock no asking opens. A DRM system's key is only for its own
    players: Apple Music's live radio names a FairPlay key
    (``METHOD=SAMPLE-AES``, ``URI="skd://…"``,
    ``KEYFORMAT="com.apple.streamingkeydelivery"``, measured 2026-11-02), and
    Widevine and PlayReady name theirs alike, by a key format other than the
    plain "identity" one.
    """
    locks = [lock for lock in map(_key_lock, (body or "").splitlines()) if lock is not None]
    return ("" if "" in locks else locks[0]) if locks else None


def hls_is_protected(body: str) -> bool:
    """Whether an HLS manifest is locked with a key a browser cannot fetch."""
    return hls_lock(body) is not None


def hls_through(body: str, base: str, address) -> str:
    """An HLS manifest with every address in it replaced by ``address(url)``:
    the variants and pieces, a line each, and the keys, maps and alternate
    tracks that tags name as ``URI="..."``. A key the browser could not fetch
    (``hls_lock``) goes by what the manifest calls it, which is no address."""
    def line(text: str) -> str:
        bare = text.strip()
        if not bare:
            return text
        if not bare.startswith("#"):
            return address(urljoin(base, bare))
        if _key_lock(bare):
            return re.sub(r'URI="([^"]+)"', lambda m: f'URI="{address(m.group(1))}"', text)
        return re.sub(r'URI="(?!data:)([^"]+)"', lambda m: f'URI="{address(urljoin(base, m.group(1)))}"', text)
    return "\n".join(line(text) for text in body.splitlines()) + "\n"


def hls_first_variant(body: str, base: str) -> str:
    """The first stream a master manifest offers, as a full URL, or "".

    A master manifest names only its variants; the keys are in each variant's
    own playlist (Apple Music's live radio, 2026-11-02), so whether a stream
    is locked is read from there.
    """
    lines = (body or "").splitlines()
    for index, line in enumerate(lines):
        if not line.startswith("#EXT-X-STREAM-INF"):
            continue
        for following in lines[index + 1:]:
            following = following.strip()
            if following and not following.startswith("#"):
                return urljoin(base, following)
    return ""


def playlist_streams(body: str) -> dict:
    """Every stream a playlist names, in order.

    ``{"urls", "hls"}``. Order matters: a station's list often opens with a
    pre-roll and puts the live stream after it (iHeartRadio, measured
    2026-09-10), and a speaker plays them in turn, so the page is given the
    same list rather than only its head.

    An HLS manifest is not a list of streams but one stream chopped into
    segments, so it is reported as itself and played with a library.
    """
    text = body or ""
    if "#EXT-X-" in text:
        return {"urls": [], "hls": True}
    found = []
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        # PLS: File1=http://... ; XSPF and ASX carry theirs in attributes.
        if "=" in line and line.split("=", 1)[0].strip().lower().startswith("file"):
            line = line.split("=", 1)[1].strip()
        elif "<location>" in line.lower():
            line = re.sub(r"(?is).*<location>(.*?)</location>.*", r"\1", line).strip()
        elif line.lower().startswith("<ref "):
            match = re.search(r'(?i)href\s*=\s*"([^"]+)"', line)
            line = match.group(1).strip() if match else ""
        if line.lower().startswith(("http://", "https://")) and line not in found:
            found.append(line)
    return {"urls": found, "hls": False}
