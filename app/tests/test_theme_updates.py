"""An installed theme that names its repository is looked up there once a week."""

from __future__ import annotations

import asyncio
import io
import json
import zipfile

import aiohttp
import pytest
from aiohttp import web
from fastapi import HTTPException

from backend import main, theme_updates, themes

PIXEL = bytes.fromhex("89504e470d0a1a0a0000000d49484452")
REPO = "https://github.com/someone/midnight"
LAYOUT = {"root": {"region": "column", "children": [{"part": "rooms"}]}}


def _zip(version: str = "1.2", **more) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr("theme.json", json.dumps({
            "themeEngine": "1.0", "id": "midnight", "name": "Midnight", "version": version, "layout": LAYOUT, **more}))
        archive.writestr("thumbnail.png", PIXEL)
    return out.getvalue()


@pytest.fixture(autouse=True)
def folder(tmp_path, monkeypatch):
    monkeypatch.setattr(themes, "directory", lambda: tmp_path)
    monkeypatch.setattr(theme_updates, "_latest", {})


def _answers(monkeypatch, **pages):
    asked = []

    async def read(_session, url):
        asked.append(url)
        return pages["release"] if url.startswith("https://api.github.com/") else pages["manifest"]

    monkeypatch.setattr(theme_updates, "_read", read)
    return asked


def _update() -> str:
    asyncio.run(theme_updates.check_once())
    return asyncio.run(main.list_themes())["items"][0]["update"]


@pytest.mark.parametrize("tag, offered", [
    ("v1.3", "1.3"), ("1.10", "1.10"), ("v1.2", ""), ("1.2.0", ""), ("1.1.9", "")])
def test_a_release_with_a_higher_version_is_an_update(monkeypatch, tag, offered):
    themes.install(_zip(repository=REPO))
    _answers(monkeypatch, release={"tag_name": tag}, manifest={})
    assert _update() == offered


def test_without_releases_the_repositorys_own_manifest_says(monkeypatch):
    themes.install(_zip(repository=REPO))
    _answers(monkeypatch, release={}, manifest={"id": "midnight", "version": "2"})
    assert _update() == "2"


def test_another_themes_manifest_says_nothing(monkeypatch):
    themes.install(_zip(repository=REPO))
    _answers(monkeypatch, release={"tag_name": "midnight-3"}, manifest={"id": "noon", "version": "2"})
    assert _update() == ""


def test_a_theme_without_a_repository_is_never_asked_about(monkeypatch):
    themes.install(_zip())
    asked = _answers(monkeypatch, release={"tag_name": "9"}, manifest={})
    assert _update() == "" and asked == []


def test_installing_the_newer_one_ends_the_notice(monkeypatch):
    themes.install(_zip(repository=REPO))
    _answers(monkeypatch, release={"tag_name": "1.3"}, manifest={})
    assert _update() == "1.3"
    themes.install(_zip("1.3", repository=REPO))
    assert asyncio.run(main.list_themes())["items"][0]["update"] == ""


@pytest.mark.parametrize("address", [
    "http://github.com/a/b", "https://github.com/a", "https://github.com/a/b/tree/main",
    "https://github.com.example.net/a/b", "https://github.com/a/b?x=1", "javascript:alert(1)"])
def test_only_a_github_repository_is_accepted(address):
    with pytest.raises(themes.ThemeError, match="repository"):
        themes.install(_zip(repository=address))


@pytest.mark.parametrize("address", [REPO, REPO + "/", REPO + ".git"])
def test_its_address_is_kept_plain(address):
    assert themes.install(_zip(repository=address))["repository"] == REPO


def test_an_answer_that_arrives_in_pieces_is_read_whole():
    async def serve(request):
        answer = web.StreamResponse()
        await answer.prepare(request)
        for piece in (b'{"notes": "', b"x" * 200_000, b'", "tag_name": "v4"}'):
            await answer.write(piece)
            await asyncio.sleep(0.02)
        return answer

    async def look():
        app = web.Application()
        app.router.add_get("/", serve)
        runner = web.AppRunner(app)
        await runner.setup()
        site = web.TCPSite(runner, "127.0.0.1", 0)
        await site.start()
        port = site._server.sockets[0].getsockname()[1]
        try:
            async with aiohttp.ClientSession() as session:
                return await theme_updates._read(session, f"http://127.0.0.1:{port}/")
        finally:
            await runner.cleanup()

    assert asyncio.run(look())["tag_name"] == "v4"


class _Upload:
    headers: dict = {}

    def __init__(self, raw):
        self.raw = raw

    async def stream(self):
        yield self.raw


def _post(raw, ask):
    return asyncio.run(main.install_theme(_Upload(raw), ask=ask))


@pytest.mark.parametrize("version, change", [("1.3", "newer"), ("1.2.0", "same"), ("1", "older")])
def test_a_theme_already_installed_is_offered_as_a_replacement(version, change):
    _post(_zip(), ask=True)
    with pytest.raises(HTTPException) as refused:
        _post(_zip(version), ask=True)
    assert refused.value.status_code == 409
    assert refused.value.detail == {"error": "theme_installed", "name": "Midnight",
                                    "installed": "1.2", "version": version, "change": change}
    assert themes.installed()[0]["version"] == "1.2"
    _post(_zip(version), ask=False)
    assert themes.installed()[0]["version"] == version
