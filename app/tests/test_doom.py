"""Doom: the data file out of the archive, and what the server says of it."""

import asyncio
import hashlib
import io
import zipfile

import pytest

from backend import doom


def _archive(wad: bytes, name: str = "DOOM1.WAD") -> bytes:
    held = io.BytesIO()
    with zipfile.ZipFile(held, "w") as z:
        z.writestr("README.TXT", "the game")
        z.writestr(name, wad)
    return held.getvalue()


def test_the_data_file_is_taken_out_of_the_archive(monkeypatch):
    wad = b"IWAD" + bytes(64)
    monkeypatch.setattr(doom, "WAD_SHA1", hashlib.sha1(wad).hexdigest())
    assert doom.wad_from_archive(_archive(wad)) == wad
    # Whatever the letters' case or the folder it sits in.
    assert doom.wad_from_archive(_archive(wad, "doom/doom1.wad")) == wad


def test_a_file_that_is_not_the_one_expected_is_refused():
    with pytest.raises(ValueError):
        doom.wad_from_archive(_archive(b"IWAD" + bytes(64)))
    with pytest.raises(ValueError):
        doom.wad_from_archive(_archive(b"x", "OTHER.WAD"))


def test_fetching_keeps_the_file_and_says_so(tmp_path, monkeypatch):
    wad = b"IWAD" + bytes(64)
    monkeypatch.setattr(doom, "WAD_SHA1", hashlib.sha1(wad).hexdigest())
    data = doom.DoomData(tmp_path, None)

    async def download():
        return _archive(wad)

    monkeypatch.setattr(data, "_download", download)

    async def run():
        assert data.status()["wad"] is False
        assert data.fetch()["state"] == "fetching"
        await data._task
        return data.status()

    after = asyncio.run(run())
    assert after["wad"] is True and after["state"] == "idle"
    assert data.path.read_bytes() == wad
    assert data.path.parent == tmp_path / "doom"


def test_a_failed_fetch_keeps_nothing(tmp_path, monkeypatch):
    data = doom.DoomData(tmp_path, None)

    async def download():
        return _archive(b"not the game")

    monkeypatch.setattr(data, "_download", download)

    async def run():
        data.fetch()
        await data._task
        return data.status()

    after = asyncio.run(run())
    assert after == {**after, "wad": False, "state": "failed", "error": "content"}
    assert not data.path.exists()


def test_the_program_is_its_own_under_its_own_license():
    root = doom.PROGRAM_DIR.parent
    assert "GNU GENERAL PUBLIC LICENSE" in (root / "LICENSE").read_text()
    assert (root / "engine" / "doomgeneric" / "d_main.c").is_file()
    # None of the game's own data is carried.
    assert not [p for p in root.rglob("*") if p.suffix.lower() == ".wad"]


def test_the_data_file_is_kept_by_the_browser_when_asked_for_by_version(tmp_path, monkeypatch):
    from backend import main

    held = doom.DoomData(tmp_path, None)
    held.path.parent.mkdir(parents=True, exist_ok=True)
    held.path.write_bytes(b"IWAD")
    monkeypatch.setattr(main, "_doom_data", lambda: held)
    assert held.status()["version"] == doom.WAD_VERSION
    kept = asyncio.run(main.doom_wad(v=doom.WAD_VERSION))
    assert "immutable" in kept.headers["cache-control"]
    # Any other address is checked with the server every time.
    for other in ("", "an-older-file"):
        assert asyncio.run(main.doom_wad(v=other)).headers["cache-control"] == "no-cache"
