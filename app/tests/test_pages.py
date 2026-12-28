"""Each open page is sent news by itself, so none waits for another.

They were sent to one after another. A page whose network had gone without a
word still counted as connected, and the send to it waited until the system
gave up on the connection, about a quarter of an hour: for that long no other
page heard anything, and the speakers' events stood still behind it.
"""

import asyncio
from types import SimpleNamespace

import pytest
from starlette.websockets import WebSocketDisconnect

from backend import main, pages


class Socket:
    """A page's WebSocket. ``gone`` is set for one that no longer takes
    anything, and ``close`` when the person closes the page."""

    def __init__(self, gone=False):
        self.query_params, self.headers = {"page": "p1"}, {}
        self.got, self.gone = [], gone
        self.close = asyncio.Event()

    async def accept(self):
        pass

    async def send_json(self, message):
        if self.gone:
            await asyncio.Event().wait()
        self.got.append(message)

    async def receive_text(self):
        await self.close.wait()
        raise WebSocketDisconnect(1001)


@pytest.fixture
def server(monkeypatch):
    ready = asyncio.Event()
    ready.set()
    monkeypatch.setitem(main.state, "controller", SimpleNamespace(ready=ready, snapshot=lambda: {"zones": []}))
    monkeypatch.setitem(main.state, "clients", set())
    monkeypatch.setattr(main.origin, "websocket_allowed", lambda websocket: True)
    monkeypatch.setattr(main, "_PAGES", {})
    monkeypatch.setattr(pages, "TAKES_S", 0.05)


def room(uuid, n):
    return {"type": "zone", "data": {"uuid": uuid, "n": n}}


async def test_a_page_that_has_gone_quiet_does_not_hold_up_the_others(server):
    quiet, fine = Socket(gone=True), Socket()
    open_ = [asyncio.create_task(main.websocket_endpoint(socket)) for socket in (quiet, fine)]
    await asyncio.sleep(0)
    for n in range(3):
        await asyncio.wait_for(main._fan_out(room("A", n)), 0.01)
        await asyncio.sleep(0.001)
    assert [m["data"].get("n") for m in fine.got] == [None, 0, 1, 2] and fine.got[0]["type"] == "snapshot"
    # It is let go, and connects again by itself when it can.
    await asyncio.wait_for(open_[0], 1)
    assert len(main.state["clients"]) == 1 and main._PAGES == {"p1": 1}
    await main._fan_out(room("A", 3))
    await asyncio.sleep(0.001)
    assert fine.got[-1] == room("A", 3)
    # A page that is closed is not sent to either.
    fine.close.set()
    await asyncio.wait_for(open_[1], 1)
    assert main.state["clients"] == set() and main._PAGES == {}


async def test_a_page_that_fell_behind_is_told_how_things_are_now():
    page = pages.Page(Socket())
    for message in (room("A", 1), {"type": "queue", "zone": "A"}, room("B", 1), room("A", 2), {"type": "queue", "zone": "A"}):
        page.tell(message)
    sending = asyncio.create_task(page.send())
    await asyncio.sleep(0.001)
    assert page._websocket.got == [{"type": "queue", "zone": "A"}, room("B", 1), room("A", 2), {"type": "queue", "zone": "A"}]
    # The whole picture has every room in it, and stands for what was waiting.
    whole = {"type": "snapshot", "data": {"zones": []}}
    page._websocket.got.clear()
    for message in (room("A", 3), whole, room("B", 2)):
        page.tell(message)
    await asyncio.sleep(0.001)
    assert page._websocket.got == [whole, room("B", 2)]
    sending.cancel()
