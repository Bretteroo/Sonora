"""Sonora looks only at stations it has been told of, never at an address a
page made up: that would be a way out for a page kept from other servers."""

from __future__ import annotations

import asyncio
from types import SimpleNamespace

import pytest

from backend import main, stations

SAVED = "x-rincon-mp3radio://radio.example/live.mp3"
MADE_UP = "x-rincon-mp3radio://elsewhere.example/?told=secret"


@pytest.fixture(autouse=True)
def house(tmp_path, monkeypatch):
    monkeypatch.setattr(stations, "_known", None)
    monkeypatch.setattr(stations, "_path", lambda: tmp_path / "stations.json")
    monkeypatch.setattr(main, "_HANDED", {})
    fetched = []

    async def followed(url, depth=2, headers=None, unlock=None):
        fetched.append(url)
        return {"url": url, "reason": ""}

    async def nothing(_host):
        return []

    async def saved(_host):
        return [SimpleNamespace(uri=SAVED)]

    playing = SimpleNamespace(transport=SimpleNamespace(media_uri="aac://room.example/on", track_uri=""))
    controller = SimpleNamespace(
        zones={"a": playing}, ordered_households=lambda: [object()], any_host=lambda _h: "10.0.0.1",
        content=SimpleNamespace(radio_favorites=saved, favorites=nothing))
    monkeypatch.setattr(main, "_followed", followed)
    monkeypatch.setattr(main, "controller", lambda: controller)
    return fetched


def _play(uri):
    return asyncio.run(main.stream_for_browser(uri))


def test_an_address_nothing_named_is_not_looked_at(house):
    assert _play(MADE_UP)["url"] == ""
    assert _play("https://elsewhere.example/?told=secret")["url"] == ""
    assert house == []


@pytest.mark.parametrize("uri, address", [
    (SAVED, "http://radio.example/live.mp3"), ("aac://room.example/on", "http://room.example/on")])
def test_a_saved_station_and_one_a_room_is_playing_are(house, uri, address):
    assert _play(uri)["url"] == address
    assert house == [address]


def test_a_station_named_in_an_answer_is_known_and_stays_so(monkeypatch):
    stations.hear(b'{"items":[{"title":"A","uri":"x-rincon-mp3radio://heard.example/a?x=1&y=2"},{"uri":"x-sonos-http:1"}]}')
    assert stations.known("x-rincon-mp3radio://heard.example/a?x=1&y=2")
    monkeypatch.setattr(stations, "_known", None)   # a restart
    assert stations.known("http://heard.example/a?x=1&y=2")


def test_the_format_is_read_only_of_an_address_sonora_gave(monkeypatch):
    asked = []

    async def header(url, _headers, _duration):
        asked.append(url)
        return {"codec": "mp3"}

    monkeypatch.setattr(main, "controller", lambda: SimpleNamespace(audio_header=header))
    monkeypatch.setattr(main, "_STREAM_FORMATS", {})
    assert asyncio.run(main.stream_format("https://elsewhere.example/?told=secret")) == {}
    assert asked == []
    main._through_sonora_if_titled({"url": "https://radio.example/b", "reason": ""})
    assert asyncio.run(main.stream_format("https://radio.example/b")) == {"codec": "mp3"}
