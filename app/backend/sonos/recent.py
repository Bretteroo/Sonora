"""What each household has played lately, for the web theme's Recently Played.

The official web app leads its home with the household's listening history,
which Sonos keeps in its cloud. Nothing on the LAN holds such a list, so this
is Sonora's own: every time a room starts playing a container -- a station, an
album, a playlist -- the controller notes it here, most recent first, one
entry per source, twenty per household, saved beside the other state so it
survives a restart. Individual tracks are not history; the container they
came from is, which is also how the apps show it.
"""

from __future__ import annotations

import ipaddress
import json
import logging
from pathlib import Path
from time import time
import re
from urllib.parse import parse_qs, unquote, urlsplit

from .playback import is_recording

log = logging.getLogger(__name__)

LIMIT = 20


class RecentlyPlayed:
    def __init__(self, path: Path) -> None:
        self._path = path
        self._items: dict[str, list[dict]] = {}
        try:
            data = json.loads(path.read_text())
            if isinstance(data, dict):
                self._items = {k: _once_each([e for e in v if isinstance(e, dict) and e.get("uri")
                                              and not _misnamed(e) and not _stand_in(e)])
                               for k, v in data.items() if isinstance(v, list)}
        except (OSError, ValueError):
            pass

    def items(self, household_id: str) -> list[dict]:
        # Announcements noted before they were kept off the list are left out
        # of it too.
        return [e for e in self._items.get(household_id, []) if not is_announcement(e.get("uri", ""))]

    def note(self, household_id: str, entry: dict) -> bool:
        """Put ``entry`` at the front of the household's list. True if it moved."""
        uri = entry.get("uri", "")
        if not uri or not entry.get("title") or is_announcement(uri) or _stand_in(entry):
            return False
        current = self._items.setdefault(household_id, [])
        if current and _same(current[0], entry):
            return False
        rest = [e for e in current if not _same(e, entry)]
        self._items[household_id] = [{**entry, "at": time()}, *rest][:LIMIT]
        self._save()
        return True

    def knows(self, household_id: str, uri: str) -> bool:
        """Whether ``uri`` is on the household's list."""
        asked = {"uri": uri}
        return any(_same(e, asked) for e in self._items.get(household_id, []))

    def fill_art(self, household_id: str, uri: str, art: str) -> bool:
        """Give the entry for ``uri`` a picture if it has none. True if it got one.

        An entry is noted the moment its source starts, before the speaker has
        a picture for it; the next track to arrive with art supplies one.
        """
        if not art:
            return False
        for entry in self._items.get(household_id, []):
            if entry.get("uri") == uri and not entry.get("art"):
                entry["art"] = art
                self._save()
                return True
        return False

    def set_art(self, household_id: str, uri: str, art: str) -> None:
        """Give the entry for ``uri`` a better picture, and keep it."""
        changed = False
        for entry in self._items.get(household_id, []):
            if entry.get("uri") == uri and entry.get("art") != art:
                entry["art"] = art
                changed = True
        if changed:
            self._save()

    def _save(self) -> None:
        try:
            self._path.parent.mkdir(parents=True, exist_ok=True)
            self._path.write_text(json.dumps(self._items, ensure_ascii=False))
        except OSError as exc:
            log.warning("could not save the recently played list: %s", exc)


def _item(entry: dict) -> tuple[str, str] | None:
    """The service and the service's own id for what ``entry`` plays, where
    its URI names them. One item reaches a speaker under more than one URI:
    queued as a track (``x-sonos-http:<id>.mp3?sid=..``) and as a container
    (``x-rincon-cpcontainer:<8 hex digits><id>?sid=..``) it is the same
    thing to have played, and was listed twice."""
    uri = entry.get("uri", "")
    scheme, _, rest = uri.partition(":")
    if not scheme.startswith(("x-sonos", "x-rincon-cpcontainer")):
        return None
    rest, _, query = rest.partition("?")
    sid = (parse_qs(query).get("sid") or [""])[0]
    if not sid or not rest:
        return None
    if scheme == "x-rincon-cpcontainer":
        rest = re.sub(r"^[0-9a-fA-F]{8}", "", rest)
    rest = re.sub(r"\.(mp3|m4a|mp4|aac|flac|ogg|wma|wav)$", "", rest, flags=re.IGNORECASE)
    return (sid, unquote(rest)) if rest else None


def _same(a: dict, b: dict) -> bool:
    """Whether two entries are the same source."""
    if a.get("uri") == b.get("uri"):
        return True
    item = _item(a)
    return item is not None and item == _item(b)


def _once_each(entries: list[dict]) -> list[dict]:
    """``entries`` with each source kept where it first stands."""
    kept: list[dict] = []
    for entry in entries:
        if not any(_same(entry, k) for k in kept):
            kept.append(entry)
    return kept


def _misnamed(entry: dict) -> bool:
    """Whether ``entry`` is a queued item noted with no description of its
    own before such items were named after the track itself: it carries the
    name of whatever had been queued before it, and no picture."""
    return bool(entry.get("replace")) and not entry.get("metadata") and not entry.get("track")


def _stand_in(entry: dict) -> bool:
    """Whether ``entry`` is a recording a station sent in place of its
    broadcast, a notice that it is not available in the country, say. Kept
    under the station's name, it played the notice each time it was chosen,
    and never the station."""
    return is_recording(entry.get("uri", ""), entry.get("metadata") or "")


def is_announcement(uri: str) -> bool:
    """Whether ``uri`` is a sound played on a room rather than music to
    remember: a plain audio file fetched over HTTP from a machine on the
    household's own network -- a doorbell chime, a home-automation system's
    spoken announcement -- or Home Assistant's text-to-speech wherever it is
    served from (its ``/api/tts_proxy/`` path, which a Home Assistant reached
    through an outside address serves too). Music from a service, a radio
    station and the library all reach a speaker under schemes of their own,
    never as a plain local URL.
    """
    if not uri.lower().startswith(("http://", "https://")):
        return False
    parts = urlsplit(uri)
    if "/api/tts_proxy/" in parts.path:
        return True
    host = (parts.hostname or "").lower()
    if host == "localhost" or host.endswith(".local"):
        return True
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return False
    return address.is_private or address.is_loopback or address.is_link_local


def kind_of(upnp_class: str, uri: str) -> str:
    """The apps' word for a source: station, album, playlist, or other."""
    cls = upnp_class or ""
    if "audioBroadcast" in cls or uri.startswith(("x-sonosapi-stream", "x-sonosapi-hls",
                                                   "x-rincon-mp3radio", "x-sonosapi-radio")):
        return "station"
    if "musicAlbum" in cls:
        return "album"
    if "playlistContainer" in cls:
        return "playlist"
    return "other"
