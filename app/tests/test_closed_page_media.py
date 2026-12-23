"""A page running a theme's own code may reach no server but Sonora, which
passes on the sound and the pictures such a page would have fetched itself."""

from __future__ import annotations

import asyncio
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from backend import main
from backend.sonos import localplay

MANIFEST = """#EXTM3U
#EXT-X-KEY:METHOD=AES-128,URI="/keys/1.bin"
#EXTINF:10,
part1.aac?x=1

#EXTINF:10,
https://cdn.example/part2.aac
"""


def test_every_address_in_a_manifest_is_replaced():
    named = []
    text = localplay.hls_through(MANIFEST, "https://radio.example/live/list.m3u8",
                                 lambda url: named.append(url) or f"<{len(named)}>")
    assert named == ["https://radio.example/keys/1.bin", "https://radio.example/live/part1.aac?x=1",
                     "https://cdn.example/part2.aac"]
    assert 'URI="<1>"' in text and "\n<2>\n" in text and "\n<3>\n" in text
    assert "example" not in text


@pytest.mark.parametrize("closed", [False, True])
@pytest.mark.parametrize("hls", [False, True])
def test_a_closed_page_is_handed_sonoras_own_address(closed, hls):
    token = main._closed_page.set(closed)
    try:
        answer = main._through_sonora_if_titled({"url": "https://radio.example/a", "reason": "", "hls": hls})
    finally:
        main._closed_page.reset(token)
    assert answer["url"].startswith("/api/stream/audio/") is closed
    assert answer["hls"] is hls


def test_only_an_address_sonora_signed_is_fetched():
    key = main._issue_stream_ticket("https://radio.example/list.m3u8", {})
    signed = main._piece_signature(key, "https://radio.example/part1.aac")
    with pytest.raises(HTTPException) as refused:
        asyncio.run(main.stream_piece(key, "https://elsewhere.example/?s=1", signed, SimpleNamespace(headers={})))
    assert refused.value.status_code == 404


def test_a_stream_already_playing_moves_over_only_if_sonora_named_it(monkeypatch):
    monkeypatch.setattr(main, "_HANDED", {})
    main._through_sonora_if_titled({"url": "https://radio.example/b", "reason": ""})
    answer = asyncio.run(main.stream_through("https://radio.example/b"))
    assert answer["url"].startswith("/api/stream/audio/")
    with pytest.raises(HTTPException):
        asyncio.run(main.stream_through("https://elsewhere.example/?s=1"))


def test_everything_in_a_stations_list_comes_through():
    token = main._closed_page.set(True)
    try:
        answer = main._through_sonora_if_titled({
            "url": "https://radio.example/intro.mp3", "reason": "",
            "urls": ["https://radio.example/intro.mp3", "https://radio.example/live"]})
    finally:
        main._closed_page.reset(token)
    assert answer["urls"][0] == answer["url"]
    assert [main._STREAM_TICKETS[u.rsplit("/", 1)[1]]["url"] for u in answer["urls"]] == [
        "https://radio.example/intro.mp3", "https://radio.example/live"]
