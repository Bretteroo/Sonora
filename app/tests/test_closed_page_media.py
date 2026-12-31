"""A page running a theme's own code may reach no server but Sonora, which
passes on the sound and the pictures such a page would have fetched itself."""

from __future__ import annotations

import asyncio
import contextvars
from types import SimpleNamespace

import pytest
from fastapi import HTTPException, Response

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


@pytest.mark.parametrize("hls", [False, True])
def test_a_page_that_puts_hls_together_by_script_has_the_pieces_fetched_here(hls):
    """The browser would tell the service with each of them where the page is open. What it plays by itself still goes straight to it."""
    async def ask(_request):
        return Response(main._through_sonora_if_titled({"url": "https://radio.example/a", "reason": "", "hls": hls})["url"])

    for says, through in (({"x-sonora-pieces": "1"}, hls), ({}, False)):
        request = SimpleNamespace(headers=says, url=SimpleNamespace(path="/api/stream"))
        async def answered():
            return (await main.inert_headers(request, ask)).body.decode()
        assert contextvars.copy_context().run(asyncio.run, answered()).startswith("/api/stream/audio/") is through


def test_a_broadcast_left_on_does_not_run_out(monkeypatch):
    """Its list of pieces is asked for every few seconds, at the address the page was given when it began."""
    now = [1000.0]
    monkeypatch.setattr(main.time, "time", lambda: now[0])
    monkeypatch.setattr(main.fetchguard, "safe_to_fetch", lambda _url: True)
    monkeypatch.setitem(main.state, "outward", SimpleNamespace(get=_gone))
    monkeypatch.setattr(main, "_STREAM_TICKETS", {})
    key = main._issue_stream_ticket("https://radio.example/live.m3u8", {})
    main._STREAM_TICKETS[key]["hls"] = True
    for _hours in range(12):
        now[0] += 3600
        with pytest.raises(HTTPException) as refused:
            asyncio.run(main.stream_audio(key, SimpleNamespace(headers={})))
        assert refused.value.status_code == 502              # the radio's answer, and not "no such stream"
    main._issue_stream_ticket("https://radio.example/other", {})
    assert key in main._STREAM_TICKETS
    now[0] += main._STREAM_TICKET_LIFE + 1
    with pytest.raises(HTTPException) as refused:
        asyncio.run(main.stream_audio(key, SimpleNamespace(headers={})))
    assert refused.value.status_code == 404


async def _gone(_url, **_kw):
    return SimpleNamespace(status=404, release=lambda: None)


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
