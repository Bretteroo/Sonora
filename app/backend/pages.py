"""The open pages, and how news of the speakers reaches each of them.

A page holds a WebSocket and is sent every change as it happens. Each has a
line of its own here and is sent to by itself. Sending to one after another,
and waiting for each, left every page at the mercy of the slowest: one whose
network has gone without a word still counts as connected, and a send to it
waits until the system gives up on the connection, which takes about a quarter
of an hour. For as long as that lasted no other page heard anything, and the
speakers' own events, which end in a send, stood still behind it.
"""

from __future__ import annotations

import asyncio
from itertools import count

#: How long a page is given to take one message. One that has not by then is
#: let go: it connects again by itself once it can, and is sent the whole
#: picture afresh.
TAKES_S = 20.0

_numbers = count()


class Page:
    """One open page, and what is on its way to it."""

    def __init__(self, websocket) -> None:
        self._websocket = websocket
        #: What it has yet to be sent, oldest first. Each room is there once,
        #: as it is now, so a page that fell behind catches up with how things
        #: are rather than being taken through everything they have been.
        self._line: dict[tuple, dict] = {}
        self._news = asyncio.Event()

    def tell(self, message: dict) -> None:
        """Put a message in the page's line. Never waits."""
        kind = message.get("type")
        if kind == "snapshot":
            # It has every room in it.
            for key in [k for k in self._line if k[0] in ("zone", "snapshot")]:
                del self._line[key]
        key = (kind, message["data"]["uuid"]) if kind == "zone" else (kind, next(_numbers))
        self._line.pop(key, None)
        self._line[key] = message
        self._news.set()

    async def send(self) -> None:
        """Send the page what is in its line, for as long as it is open.

        Raises TimeoutError once it has stopped taking what it is sent.
        """
        while True:
            await self._news.wait()
            while self._line:
                message = self._line.pop(next(iter(self._line)))
                async with asyncio.timeout(TAKES_S):
                    await self._websocket.send_json(message)
            self._news.clear()
