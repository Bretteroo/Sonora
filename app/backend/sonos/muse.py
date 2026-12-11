"""Sonos' "Muse" API: the television input's status, and a system rename.

When a soundbar plays its television input, a player's ``playbackMetadata``
reports ``metadata.container.type`` as ``linein.homeTheater.<input>``
(``spdif`` or ``hdmi``) and an ``htInputFormat.streamDescription`` such as
"No Signal" or a codec name. The speaker's own transport URI ends ``:spdif``
regardless of the input in use. The speaker answers this on the LAN with
Sonora's own key (controller._read_tv_input); home_theater_status reads it.

Renaming an S2 system is the one thing that goes to the cloud. The web app
sends ``households`` / ``setName`` over ``wss://api.ws.sonos.com/websocket``,
authorized by a short-lived ticket from ``/api/mfe`` on its signed-in session.
Frames are JSON pairs, ``[header, body]``: a request carries ``namespace``,
``command`` and a ``corrId`` in the header, and the reply echoes the
``corrId`` with ``response`` and ``success``. Sonora opens that socket for the
rename alone and closes it on the reply, the way the S2 app makes one cloud
request per command rather than holding a connection open.
"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from dataclasses import dataclass

import aiohttp

from .cloud import CloudError, SonosCloud

log = logging.getLogger(__name__)

REPLY_TIMEOUT = 20.0

HOME_THEATER_PREFIX = "linein.homeTheater"


@dataclass(slots=True, frozen=True)
class HomeTheaterStatus:
    """What a coordinator's television input is doing, as the speaker reports it."""

    #: "SPDIF", "HDMI", or "" when the group is not on its television input.
    input: str
    #: ``streamDescription``: "No Signal", a codec name, or None when unknown.
    signal: str | None


CLEARED = HomeTheaterStatus("", None)


def home_theater_status(body: dict) -> HomeTheaterStatus:
    """Read the television input out of a ``playbackMetadata`` answer."""
    container = ((body.get("metadata") or {}).get("container") or {})
    kind = container.get("type") or ""
    if not kind.startswith(HOME_THEATER_PREFIX):
        return CLEARED
    rest = kind[len(HOME_THEATER_PREFIX):]
    name = rest[1:] if rest.startswith(".") else ""
    fmt = container.get("htInputFormat") or {}
    signal = fmt.get("streamDescription")
    return HomeTheaterStatus(name.upper(), signal if isinstance(signal, str) else None)


async def set_household_name(cloud: SonosCloud, household_id: str, name: str) -> None:
    """Rename a household, as the web player's System Name does.

    ``households`` / ``setName`` with the cloud's household id and
    ``{"name": ...}``, read off play.sonos.com's websocket on 2026-09-28.
    The speakers take the new name at once: their own ``museHHName``
    read "Your System 2" straight after. One connection, opened for this
    command and closed on its reply. Raises CloudError when the socket
    cannot be opened or the cloud refuses, and NotSignedIn when signed out.
    """
    ws = await cloud.muse_connect()
    try:
        await _request(ws, {"namespace": "households", "command": "setName",
                            "householdId": household_id}, {"name": name})
    finally:
        await ws.close()


async def _request(ws: aiohttp.ClientWebSocketResponse, header: dict, body: dict) -> tuple[dict, dict]:
    """Send one command and wait for the frame that answers it."""
    corr = str(uuid.uuid4())
    await ws.send_str(json.dumps([{**header, "corrId": corr}, body]))

    async def reply() -> tuple[dict, dict]:
        async for msg in ws:
            if msg.type in (aiohttp.WSMsgType.CLOSED, aiohttp.WSMsgType.ERROR):
                break
            if msg.type != aiohttp.WSMsgType.TEXT:
                continue
            try:
                got, answer = json.loads(msg.data)
            except (ValueError, TypeError):
                continue
            if not (isinstance(got, dict) and got.get("corrId") == corr and "response" in got):
                continue
            answer = answer if isinstance(answer, dict) else {}
            if not got.get("success", True):
                raise CloudError(answer.get("errorCode") or got.get("response") or "refused")
            return got, answer
        raise CloudError("Sonos closed the websocket")

    try:
        return await asyncio.wait_for(reply(), REPLY_TIMEOUT)
    except asyncio.TimeoutError as exc:
        raise CloudError(f"no reply to {header.get('command')}") from exc
