"""Asking a music service for something without saying which system is asking.

A speaker puts two ids in what it asks a service: a serial number, which is a
speaker's own network address, and its household's id. Neither ever changes, so
a service that wants no login can tell one listener from another by them all the
same, and TuneIn writes the serial into the address of every stream it gives.
Few services look at either. Of 47, all but AccuRadio answered alike without the
serial, and of five with a radio endpoint only Amazon Music wants the household's
id there (2026-12-30). So a service is asked without, and once more with them
where it refuses.

This is for what reads or plays something. A login still goes with the id of the
household it was made for, which Sonos' guide has services check it against, and
so do signing in and whatever changes something in an account.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from typing import TypeVar
from urllib.parse import urlsplit

log = logging.getLogger(__name__)

T = TypeVar("T")

#: Statuses of a server that is busy or down, whoever asks.
BUSY = (429, 502, 503, 504)


class Unnamed:
    """Asks without ids, and remembers which services will not have it."""

    def __init__(self) -> None:
        #: By service, each kind of request it has answered, and whether it did so without ids.
        self._known: dict[str, dict[str, bool]] = {}

    def found(self, service: str, kind: str) -> bool | None:
        """Whether a service answers a kind of request without them; None until it has shown."""
        return self._known.get(service, {}).get(kind)

    async def ask(self, service: str, kind: str, send: Callable[[bool], Awaitable[T]],
                  lacking: Callable[[Exception], bool]) -> T:
        """What ``send(named)`` answers, named only where the service insists.

        ``service`` is its address and ``kind`` the sort of request, for one may
        want what another does not. ``lacking(exc)`` says whether a refusal may
        be for want of the ids. Once a kind has been answered without them, none is.
        """
        known = self._known.setdefault(service, {})
        # One that wants them for something has them, and need not refuse each other kind first.
        if known.get(kind, not known or any(known.values())):
            try:
                answer = await send(False)
            except Exception as exc:
                if known.get(kind) or not lacking(exc):
                    raise
            else:
                known[kind] = True
                return answer
        answer = await send(True)
        if kind not in known:
            known[kind] = False
            log.info("%s answers %s only when told which system asks", urlsplit(service).hostname, kind)
        return answer
