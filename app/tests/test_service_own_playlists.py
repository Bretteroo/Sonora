"""A song, an album, or a playlist put into one of the account's own playlists
on its service, or into a new one made for it."""

from __future__ import annotations

import asyncio
from types import SimpleNamespace

import pytest

from backend import main
from backend.sonos.smapi import SmapiClient

ALBUM = "spotify:album:one"


@pytest.fixture
def asked(monkeypatch):
    """What the service is asked for, by name and by what is sent with it."""
    sent = []
    client = SmapiClient.__new__(SmapiClient)

    async def call(endpoint, service_name, action, body, **_login):
        sent.append((action, body))
        return "<ns2:id>spotify:playlist:new</ns2:id>" if action == "createContainer" else ""

    async def login(sid, zone, account, exact=False):
        assert exact, "a write goes out as the account it names"
        ctl = SimpleNamespace(smapi=client, device_serial=serial)
        return ctl, SimpleNamespace(id="HH"), SimpleNamespace(endpoint="https://s.example", name="Spotify"), {}

    async def serial(_household):
        return "SERIAL"

    client._call = call
    monkeypatch.setattr(main, "_service_login", login)
    return sent


def _add(**body):
    return asyncio.run(main.service_user_playlist_add(12, main.UserPlaylistBody(zone="Z", account="43", **body)))


def test_a_new_playlist_says_which_list_it_goes_into(asked):
    """With no parent named, Spotify answers "Action not found" and makes nothing."""
    assert _add(item=ALBUM, title=" Mix & Match ") == {"ok": True, "playlist": "spotify:playlist:new", "created": True}
    assert asked == [("createContainer", "<containerType>playlist</containerType><title>Mix &amp; Match</title>"
                                         f"<parentId>playlists</parentId><seedId>{ALBUM}</seedId>")]


def test_an_album_goes_whole_to_the_end_of_a_playlist(asked):
    assert _add(item=ALBUM, playlist="spotify:playlist:mine")["ok"]
    assert asked == [("addToContainer", f"<id>{ALBUM}</id><parentId>spotify:playlist:mine</parentId>"
                                        "<index>-1</index><updateId></updateId>")]
