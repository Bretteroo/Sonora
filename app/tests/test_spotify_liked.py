"""Spotify hearts belong to individual tracks and accounts."""

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from backend import main
from backend.sonos.smapi import SmapiClient, SmapiItem


TRACK = "spotify:track:example"
SONG = SmapiItem(id=TRACK, title="Song", item_type="track")
HOUSE = SimpleNamespace(id="house")
SERVICE = SimpleNamespace(id=12, name="Spotify", auth="AppLink", endpoint="service", manifest_uri="map")


def _setup(monkeypatch, *, borrowed=False):
    button = {"id": "7", "icon": "HEART_UNSELECTED.png", "label": "Save", "message": "Liked"}
    ratings = {"propname": "isHearted", "matches": {"0": [button]}}
    ctl = SimpleNamespace(
        household_of=lambda _: HOUSE, cloud=SimpleNamespace(signed_in=False),
        device_serial=AsyncMock(return_value="device"), account_udn=lambda *_: "",
        presentation=SimpleNamespace(ratings=AsyncMock(return_value=ratings)),
        smapi=SimpleNamespace(get_media_metadata=AsyncMock(return_value=SONG),
                              get_extended_metadata_item=AsyncMock(return_value=SONG),
                              set_favorite=AsyncMock()),
        remember_picture=lambda _: None, art_cache=SimpleNamespace(get=AsyncMock()),
        credentials_for=lambda hh, sid, account, single_account=False: {"token": "own"} if account == "15" else None,
    )
    monkeypatch.setattr(main, "controller", lambda: ctl)
    monkeypatch.setattr(main, "_cached_service", AsyncMock(return_value=SERVICE))
    monkeypatch.setattr(main, "_reading_creds", lambda *_: ({"token": "read"}, borrowed))
    monkeypatch.setattr(main, "_item_account", lambda *args: args[-1])
    monkeypatch.setattr(main, "service_extended", AsyncMock(return_value={}))
    monkeypatch.setattr(main, "_RATING_NOT_EXTENDED", set())
    return ctl


@pytest.mark.parametrize("first", [TimeoutError(), SmapiItem(id="spotify:episode:test", title="Episode")])
def test_missing_heart_does_not_disable_the_next_song(monkeypatch, first):
    ctl = _setup(monkeypatch)
    ctl.smapi.get_extended_metadata_item.side_effect = [
        first, SmapiItem(id=TRACK, title="Song", properties={"isHearted": "0"})]

    async def read(item):
        return await main._provider_item(ctl, HOUSE, SERVICE, 12, item, "15", 0, "room")

    assert not asyncio.run(read("spotify:episode:test"))["ratings"]
    song = asyncio.run(read(TRACK))
    assert song["properties"]["isHearted"] == "0"
    assert [b["id"] for b in song["ratings"]] == ["7"]


def test_borrowed_item_cannot_save_into_another_library(monkeypatch):
    ctl = _setup(monkeypatch, borrowed=True)
    item = asyncio.run(main.service_item(12, TRACK, zone="room", account="32"))
    assert item["borrowed"]
    with pytest.raises(HTTPException) as exc:
        asyncio.run(main.service_favorite(12, main.ServiceFavoriteBody(item=TRACK, zone="room", account="32")))
    assert exc.value.status_code == 409
    ctl.smapi.set_favorite.assert_not_awaited()


def test_song_menu_saves_the_selected_track_for_its_account(monkeypatch):
    ctl = _setup(monkeypatch)
    body = main.ServiceFavoriteBody(item=TRACK, zone="room", account="15", favorite=True)
    assert asyncio.run(main.service_favorite(12, body))["ok"]
    sent = ctl.smapi.set_favorite.await_args.kwargs
    assert sent["item_id"] == TRACK and sent["favorite"] is True and sent["token"] == "own"


def test_player_sends_the_providers_heart_for_the_account_at_press_time(monkeypatch):
    ctl = _setup(monkeypatch)
    ctl.any_host = lambda _: "speaker"
    ctl.service_directory = AsyncMock(return_value=SimpleNamespace(by_id=lambda _: SERVICE))
    ctl.smapi = SmapiClient(None)
    ctl.smapi._call = AsyncMock(return_value="<rateItemResponse/>")
    monkeypatch.setattr(main, "_rating_texts", AsyncMock(return_value={7: "Liked"}))
    body = main.RateBody(zone="room", item_id=TRACK, rating="7", account="15")
    answer = asyncio.run(main.rate_item(12, body))
    assert answer["ok"] and not answer["skipped"]
    ctl.smapi._call.assert_awaited_once_with(
        "service", "Spotify", "rateItem", f"<id>{TRACK}</id><rating>7</rating>",
        household_id="house", token="own", key="", device_id="device")
