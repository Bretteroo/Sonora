"""Programmed radio: stations whose songs a service serves outside SMAPI.

Most services hand a station's songs over through SMAPI: ``getMetadata`` on
the station, then ``getMediaURI`` on each song. A service may instead name an
endpoint of type ``radio`` in its manifest, and a speaker then asks there:
``<endpoint>/<station id>/itemWindow`` answers with the songs coming up and
``/context`` with the station's rules and what it wants reported of the
listening. Asked by way of SMAPI such a service has little to say:
JazzGroove.org and Sonos Radio answer empty, and Radio Paradise has no
``getMediaURI`` at all. Eighteen of the 114 services the two systems list
between them name such an endpoint (2026-12-30).

Sonos documents the exchange for the services that serve it:
https://docs.sonos.com/docs/add-programmed-radio, and the Cloud Queue API's
context, itemWindow, and timePlayed under https://docs.sonos.com/reference.

A speaker says who is asking with the account's token and two headers: the
household's id, which only Amazon Music insists on and only a service that does
is given (``unnamed.py``), and an id for this one listening, without which
Pandora refuses. A speaker makes that id of its own name and a number. Sonora's
is random, and names neither a speaker nor itself.
"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from dataclasses import dataclass, field
from urllib.parse import quote, urlencode

import aiohttp
from yarl import URL

from .. import locale as locales
from .unnamed import BUSY, Unnamed

log = logging.getLogger(__name__)

#: How many songs a window is asked for beyond the one it is centered on; the
#: guide has services answer with ten.
AHEAD = 10

#: The longest a service that is busy (503) is waited for, in seconds, before
#: it is taken at its word.
PATIENCE = 5.0


class RadioError(Exception):
    """A radio endpoint that would not answer, by its HTTP status (0 for none)."""

    def __init__(self, status: int, reason: str = ""):
        self.status = status
        #: Why, where the service says (``X-Rejected-Reason``).
        self.reason = reason
        super().__init__(f"HTTP {status}{f' ({reason})' if reason else ''}" if status else reason)

    @property
    def limited(self) -> bool:
        """Whether the account is playing in as many places as it may.

        A 403 is a refusal for any reason; the header says which.
        """
        return self.status == 403 and any(w in self.reason.upper() for w in ("LIMIT", "ANOTHER_STREAM"))


@dataclass(slots=True)
class Song:
    """One item of a station's window: a song, a piece of one, or an ad."""

    #: Its id in the service's queue, which every later request names it by.
    id: str
    #: Its id with the service. Where the window gives no address of its own,
    #: ``getMediaURI`` gives one for this.
    object_id: str = ""
    url: str = ""
    title: str = ""
    artist: str = ""
    album: str = ""
    art: str = ""
    duration: int = 0
    mime_type: str = ""
    explicit: bool = False
    #: What may be done with this one, where that differs from the station.
    rules: dict = field(default_factory=dict)

    def goes_on(self, before: Song) -> bool:
        """Whether this is a further piece of the song ``before`` is a piece of.

        Sonos Radio cuts a song in three, all by one name and none with a
        length, to be heard as one (2026-12-30).
        """
        return (bool(self.title) and not self.duration and not before.duration
                and (self.title, self.artist, self.album) == (before.title, before.artist, before.album))


@dataclass(slots=True)
class Window:
    """What an itemWindow request answered: the songs from the one asked about on."""

    songs: list[Song] = field(default_factory=list)
    #: The song to play from, where the service names one, and how far into it
    #: in seconds: a station that runs like a broadcast is joined partway
    #: through a song.
    start: str = ""
    position: float = 0.0
    #: The account has no skips left.
    skipped_out: bool = False

    def place(self, item: str) -> int:
        """Where ``item`` is among the songs; -1 where it is not."""
        return next((n for n, song in enumerate(self.songs) if song.id == item), -1)

    def around(self, item: str, before: Window | None = None) -> int:
        """Where ``item`` is, by whatever id it now goes; -1 where it is gone.

        Sonos Radio gives the opening of a song another id once a song has
        played ahead of it. ``before``, the window ``item`` came in, says what
        was to follow it, and what is just ahead of that here is the same.
        """
        at = self.place(item)
        if at < 0 and before is not None and before.place(item) >= 0:
            here = (self.place(song.id) for song in before.after(item))
            at = next((n for n in here if n >= 0), 0) - 1
        return at

    def after(self, item: str, before: Window | None = None) -> list[Song]:
        """The songs to come after ``item``: all of them, where the service has moved on from it."""
        return self.songs[self.around(item, before) + 1:]

    def opening(self) -> list[Song]:
        """The songs from where the service says to begin."""
        return self.songs[max(0, self.place(self.start)):]

    def catch_up(self) -> None:
        """Go on from a place past the end of its song to where the station has come since.

        Radio Paradise names the song this listener was last at and the time since that
        began, which runs on with nobody listening: 1,400 seconds into a song of 362
        (2026-12-30). The songs are gone through by their lengths, and one with no length
        is begun at its start, as is the last there is.
        """
        n, left = self.place(self.start), self.position
        while 0 <= n < len(self.songs) - 1 and 0 < self.songs[n].duration <= left:
            left -= self.songs[n].duration
            n += 1
            self.start, self.position = self.songs[n].id, left if left < self.songs[n].duration else 0.0


class Program:
    """One listening to one station: whom it is asked as, and what was said."""

    def __init__(self, base: str, station: str, *, version: str = "", household_id: str = "", token: str = ""):
        self.base = base.rstrip("/")
        self.station = station
        self.version = version
        self.household_id = household_id
        self.token = token
        #: This listening's id, the same for as long as it lasts.
        self.listening = str(uuid.uuid4())
        self.context_version = ""
        self.queue_version = ""
        #: The station's ``playbackPolicies`` and ``reports``, as they came.
        self.policies: dict = {}
        self.reports: dict = {}

    def may(self, song: Song, what: str, default: bool) -> bool:
        """Whether the listener may ``what`` (canSkip, canSeek, canSkipBack) during ``song``."""
        for said in (song.rules.get(what), self.policies.get(what)):
            if isinstance(said, bool):
                return said
        return default

    def seconds(self, what: str) -> int:
        """One of the station's limits in seconds; 0 for none."""
        try:
            return max(0, int(self.policies.get(what) or 0))
        except (TypeError, ValueError):
            return 0

    def speaks(self, version: str) -> bool:
        """Whether the endpoint is of ``version`` of the interface or later."""
        def parts(said: str) -> list[int]:
            return [int(p) for p in said.split(".") if p.isdigit()]
        return parts(self.version) >= parts(version)


def _text(said: object) -> str:
    """A name, given by itself or as an object with a ``name``."""
    if isinstance(said, dict):
        said = said.get("name")
    return str(said).strip() if isinstance(said, (str, int)) else ""


def _number(said: object) -> float:
    try:
        return max(0.0, float(said or 0))
    except (TypeError, ValueError):
        return 0.0


def parse_song(item: dict) -> Song | None:
    """One entry of a window's ``items``; None for one that is gone or has no id."""
    if not isinstance(item, dict) or item.get("deleted") is True or not item.get("id"):
        return None
    track = item.get("track") if isinstance(item.get("track"), dict) else {}
    named = track.get("id")
    album = track.get("album")
    pictures = [track.get("imageUrl"), album.get("imageUrl") if isinstance(album, dict) else ""]
    rules = dict(item.get("policies") or {})
    # A song that says it is not to be skipped is not, whatever else is said.
    if track.get("canSkip") is False:
        rules["canSkip"] = False
    return Song(
        id=str(item["id"]),
        object_id=str((named.get("objectId") if isinstance(named, dict) else named) or ""),
        url=str(track.get("mediaUrl") or "").strip(),
        title=_text(track.get("name")), artist=_text(track.get("artist")), album=_text(album),
        art=next((p for p in pictures if isinstance(p, str) and p), ""),
        duration=round(_number(track.get("durationMillis")) / 1000),
        mime_type=str(track.get("contentType") or ""),
        explicit="TAG_EXPLICIT" in (track.get("tags") or []),
        rules=rules)


def parse_window(said: dict) -> Window:
    """An itemWindow answer."""
    head = said.get("windowPlayhead") if isinstance(said.get("windowPlayhead"), dict) else {}
    skips = said.get("limitedSkipsState") if isinstance(said.get("limitedSkipsState"), dict) else {}
    songs = [song for song in map(parse_song, said.get("items") or []) if song is not None]
    return Window(songs=songs, start=str(head.get("itemId") or ""),
                  position=_number(head.get("positionMillis")) / 1000,
                  skipped_out=skips.get("skipLimitReached") is True)


class ProgramRadio:
    """Asks services' radio endpoints for what a station plays."""

    def __init__(self, session: aiohttp.ClientSession, *, timeout: float = 12.0):
        self._session = session
        self._timeout = aiohttp.ClientTimeout(total=timeout)
        #: How an endpoint takes a token, once it has: by itself, as Sonos'
        #: guide shows a player sending it and as Radio Paradise insists;
        #: ``Bearer <token>``, the only form JazzGroove.org takes; or not at
        #: all, Sonos Radio turning a login down where it answers anybody
        #: without one (2026-12-30).
        self._shown: dict[tuple[str, str], str] = {}
        self._unnamed = Unnamed()

    async def window(self, program: Program, reason: str, item: str = "", explicit: bool = False) -> Window:
        """The songs from ``item`` on, or from wherever the station is.

        ``reason`` is why a player asks: ``load``, ``refresh`` around the song
        playing, ``queueCompleted`` at the window's end, ``skipNext``, and
        ``resume``. ``explicit`` says the listener pressed something.
        """
        status, said = await self._ask(program, "itemWindow", {
            "reason": reason, "itemId": item, "previousWindowSize": 0, "upcomingWindowSize": AHEAD,
            "queueVersion": program.queue_version, "contextVersion": program.context_version,
            "isExplicit": "true" if explicit else "false"})
        # The guide's answer to a skip asked for once more after the last.
        if status == 304:
            return Window(skipped_out=True)
        self._versions(program, said)
        return parse_window(said)

    async def context(self, program: Program) -> None:
        """Read the station's rules and what it wants reported into ``program``.

        Asked after the first window: Sonos Radio will not say without the
        version a window names.
        """
        _status, said = await self._ask(program, "context", {
            "contextVersion": program.context_version, "queueVersion": program.queue_version})
        self._versions(program, said)
        for name, key in (("policies", "playbackPolicies"), ("reports", "reports")):
            if isinstance(said.get(key), dict):
                setattr(program, name, said[key])

    async def report(self, program: Program, row: dict) -> None:
        """Tell the service how long a song was played (``timePlayed``)."""
        await self._ask(program, "timePlayed", report={"items": [row]})

    @staticmethod
    def _versions(program: Program, said: dict) -> None:
        program.context_version = str(said.get("contextVersion") or program.context_version)
        program.queue_version = str(said.get("queueVersion") or program.queue_version)

    async def _ask(self, program: Program, what: str, params: dict | None = None,
                   report: dict | None = None) -> tuple[int, dict]:
        return await self._unnamed.ask(
            program.base, what, lambda named: self._shown_to(program, what, params, report, named),
            lambda exc: isinstance(exc, RadioError) and exc.status not in (0, *BUSY) and not exc.limited)

    async def _shown_to(self, program: Program, what: str, params: dict | None,
                        report: dict | None, named: bool) -> tuple[int, dict]:
        """One request, with the login in whichever form the endpoint takes it."""
        # Percent-encoded once, here: a station's id has colons and slashes of its own.
        url = URL(f"{program.base}/{quote(program.station, safe='')}/{what}"
                  + (f"?{urlencode(params)}" if params else ""), encoded=True)
        login = (program.base, program.token)
        forms = [self._shown[login]] if login in self._shown else ["{}", "Bearer {}", ""] if program.token else [""]
        waited = False
        while True:
            headers = {"Accept": "application/json", "Accept-Language": locales.current(),
                       "X-Sonos-Playback-Id": program.listening}
            if named:
                headers["X-Sonos-Device-Id"] = program.household_id
            if forms[0]:
                headers["Authorization"] = forms[0].format(program.token)
            status, said, answered = await self._send(url, headers, report)
            if status == 401 and len(forms) > 1:
                forms.pop(0)
                continue
            if status == 503 and not waited and 0 < _number(answered.get("retry-after")) <= PATIENCE:
                waited = True
                await asyncio.sleep(_number(answered.get("retry-after")))
                continue
            break
        if status == 304:
            return status, {}
        if not 200 <= status < 300:
            raise RadioError(status, answered.get("x-rejected-reason", ""))
        self._shown[login] = forms[0]
        while len(self._shown) > 200:
            del self._shown[next(iter(self._shown))]
        try:
            found = json.loads(said) if said.strip() else {}
        except ValueError:
            found = None
        if not isinstance(found, dict):
            # What a report is answered with is nobody's concern.
            if report is None:
                raise RadioError(status, "an answer that is not the interface's")
            found = {}
        return status, found

    async def _send(self, url: URL, headers: dict, report: dict | None) -> tuple[int, str, dict]:
        for attempt in (1, 2):
            try:
                async with self._session.request(
                        "GET" if report is None else "POST", url, headers=headers, json=report,
                        timeout=self._timeout) as resp:
                    return resp.status, await resp.text(), {k.lower(): v for k, v in resp.headers.items()}
            except (aiohttp.ServerDisconnectedError, aiohttp.ClientOSError) as exc:
                # A kept-alive connection the service had already closed.
                if attempt == 2:
                    raise RadioError(0, str(exc) or type(exc).__name__) from exc
            except (aiohttp.ClientError, TimeoutError) as exc:
                raise RadioError(0, str(exc) or type(exc).__name__) from exc
        raise RadioError(0, "no answer")
