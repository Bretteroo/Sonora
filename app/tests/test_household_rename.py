"""An S2 system is renamed the way the web player renames it.

play.sonos.com sends ``households`` / ``setName`` over the cloud websocket
with the cloud's household id and ``{"name": ...}``, and the speakers' own
``museHHName`` follows at once (2026-09-28).
"""

import asyncio
import json

import aiohttp
import pytest

from backend.sonos import muse
from backend.sonos.cloud import CloudError


class _Msg:
    def __init__(self, frame):
        self.type = aiohttp.WSMsgType.TEXT
        self.data = json.dumps(frame)


class _Socket:
    """Answers each command with the reply the cloud sends, matched on corrId,
    after an unrelated frame the rename must skip."""

    def __init__(self, success=True):
        self.sent, self.closed, self.success = [], False, success

    async def send_str(self, text):
        self.sent.append(json.loads(text))

    def __aiter__(self):
        header = self.sent[-1][0]
        frames = [[{"type": "groups"}, {}],
                  [{"corrId": header["corrId"], "response": "setName", "success": self.success},
                   {} if self.success else {"errorCode": "ERROR_NOT_AUTHORIZED"}]]
        return self._gen(frames)

    async def _gen(self, frames):
        for f in frames:
            yield _Msg(f)

    async def close(self):
        self.closed = True


class _Cloud:
    def __init__(self, ws):
        self.ws, self.opened = ws, 0

    async def muse_connect(self):
        self.opened += 1
        return self.ws


def test_the_frame_is_the_web_players():
    ws = _Socket()
    cloud = _Cloud(ws)
    asyncio.run(muse.set_household_name(cloud, "Sonos_x.cloud", "Your Systemz"))
    header, body = ws.sent[0]
    assert header["namespace"] == "households"
    assert header["command"] == "setName"
    assert header["householdId"] == "Sonos_x.cloud"
    assert body == {"name": "Your Systemz"}


def test_one_connection_per_rename_closed_on_the_reply():
    ws = _Socket()
    cloud = _Cloud(ws)
    asyncio.run(muse.set_household_name(cloud, "Sonos_x.cloud", "Your Systemz"))
    assert (cloud.opened, len(ws.sent), ws.closed) == (1, 1, True)


def test_a_refusal_is_raised_and_the_socket_still_closed():
    ws = _Socket(success=False)
    with pytest.raises(CloudError, match="ERROR_NOT_AUTHORIZED"):
        asyncio.run(muse.set_household_name(_Cloud(ws), "Sonos_x.cloud", "Your Systemz"))
    assert ws.closed
