"""Which stations at plain addresses Sonora has been told of.

A station can be a bare web address (``x-rincon-mp3radio://...``), and the
"This browser" room plays one by having Sonora look at it first. Any page could
name an address there, which would make Sonora a way to reach a server the page
itself may not: a theme's own code is held to that (frontend/src/lib/
themeCode.js), and what it put in the address would go out with the request.
So Sonora looks only at addresses it has itself named in an answer: a saved
station, a favorite, what a room is playing. They are kept across a restart,
since a browser takes up what it last played.
"""

from __future__ import annotations

import json
import logging
import re

from .config import settings
from .sonos import localplay

log = logging.getLogger(__name__)

MOST = 500
_NAMED = re.compile(rb'"(?:[a-z]+_)?uri":\s*"((?:[^"\\]|\\.)+)"')
_known: dict[str, None] | None = None


def _path():
    return settings.data_dir / "stations.json"


def _all() -> dict[str, None]:
    global _known
    if _known is None:
        try:
            kept = json.loads(_path().read_text(encoding="utf-8"))
            _known = dict.fromkeys(u for u in kept if isinstance(u, str))
        except (OSError, ValueError, TypeError):
            _known = {}
    return _known


def plain(uri: str) -> str:
    """The web address a station's URI is, or "" for one a service or a
    speaker has to resolve."""
    return localplay.browser_url(uri)["url"]


def remember(uri: str) -> None:
    address = plain(uri)
    known = _all()
    if not address or address in known:
        return
    known[address] = None
    while len(known) > MOST:
        del known[next(iter(known))]
    try:
        _path().parent.mkdir(parents=True, exist_ok=True)
        _path().write_text(json.dumps(list(known)), encoding="utf-8")
    except OSError as exc:
        log.info("could not keep the list of stations: %s", exc)


def hear(answer: bytes) -> None:
    """Remember every plain station an answer names."""
    for found in _NAMED.findall(answer):
        try:
            uri = json.loads(b'"' + found + b'"')
        except ValueError:
            continue
        if plain(uri):
            remember(uri)


def known(uri: str) -> bool:
    return plain(uri) in _all()
