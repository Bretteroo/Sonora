"""Sonora told to stop while a page still has a song or a station through it."""

from __future__ import annotations

import asyncio
import socket
import time
import urllib.request

import pytest
import uvicorn
from fastapi import FastAPI
from fastapi.responses import StreamingResponse

from backend import __main__ as run
from backend import haoptions


def _app(ended: list[str]) -> FastAPI:
    app = FastAPI()

    @app.middleware("http")
    async def through(request, call_next):
        return await call_next(request)

    @app.get("/api/stream/audio/{key}")
    async def sound(key: str):
        async def body():
            try:
                while True:
                    yield b"\0" * 65536
                    await asyncio.sleep(0)
            finally:
                ended.append(key)
        return StreamingResponse(body(), media_type="audio/mpeg")

    @app.get("/api/save")
    async def save():
        await asyncio.sleep(0.6)
        return {"saved": True}

    return app


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _page(port: int, key: str) -> socket.socket:
    """A page whose song is paused: it has taken the start of it, takes no more, and holds the connection."""
    line = socket.create_connection(("127.0.0.1", port), timeout=5)
    line.sendall(f"GET /api/stream/audio/{key} HTTP/1.1\r\nHost: sonora\r\n\r\n".encode())
    assert line.recv(1024).startswith(b"HTTP/1.1 200")
    return line


def test_a_stop_ends_the_songs_and_lets_the_rest_finish():
    ended: list[str] = []
    app, ports = _app(ended), (_free_port(), _free_port())
    web = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=ports[0], log_level="warning", http=run._Line))
    side = run._Alongside(uvicorn.Config(app, host="127.0.0.1", port=ports[1], log_level="warning", http=run._Line, lifespan="off"))

    async def go():
        serving = asyncio.create_task(run._serve(web, [side]))
        while not (web.started and side.started):
            await asyncio.sleep(0.02)
        # One page on the web port, and one in Home Assistant's sidebar.
        pages = [await asyncio.to_thread(_page, port, name) for port, name in zip(ports, ("web", "sidebar"))]
        saving = asyncio.create_task(asyncio.to_thread(
            lambda: urllib.request.urlopen(f"http://127.0.0.1:{ports[0]}/api/save", timeout=5).read()))
        await asyncio.sleep(0.2)
        asked = time.monotonic()
        web.should_exit = True
        stopped, _ = await asyncio.wait({serving}, timeout=5)
        took = time.monotonic() - asked
        # Whatever is still held up is let go of here, for the test to end.
        web.force_exit = side.force_exit = True
        for page in pages:
            page.close()
        await serving
        return bool(stopped), took, await saving

    stopped, took, saved = asyncio.run(go())
    assert stopped and took < 3
    assert saved == b'{"saved":true}'
    assert sorted(ended) == ["sidebar", "web"]


@pytest.mark.parametrize("sidebar", [None, 50999])
def test_sonora_is_served_that_way(monkeypatch, sidebar):
    lines = []
    monkeypatch.setattr(run, "name_process", lambda: None)
    monkeypatch.setattr(haoptions, "apply", dict)
    monkeypatch.setattr(haoptions, "ingress_port", lambda: sidebar)
    monkeypatch.setattr(uvicorn, "run", lambda _app, **said: lines.append(said["http"]))

    async def serve(main, extra):
        lines.extend(server.config.http for server in (main, *extra))

    monkeypatch.setattr(run, "_serve", serve)
    run.main()
    assert lines == [run._Line] * (2 if sidebar else 1)
