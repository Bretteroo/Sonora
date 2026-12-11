"""Doom: the game program's files, and the game's data, fetched on request.

Sonora carries a Doom engine as a separate program (``app/doom``, under the
GNU GPL) and none of the game itself. The shareware episode's data file,
``DOOM1.WAD``, is not Sonora's to include: when someone agrees to it, this
fetches the one archive that holds it from the Internet Archive, checks it
against the file's known digest, and keeps it in the data folder for good.
"""
from __future__ import annotations

import asyncio
import hashlib
import io
import logging
import zipfile
from pathlib import Path

import aiohttp

log = logging.getLogger(__name__)

#: The shareware release as the Internet Archive holds it (seen 2026-12-04):
#: one zip of the game as it was distributed, the data file among its files.
ARCHIVE_URL = "https://archive.org/download/DoomsharewareEpisode/doom.ZIP"
#: Version 1.9 of the shareware data file: 4,196,020 bytes.
WAD_NAME = "DOOM1.WAD"
WAD_SHA1 = "5b2e249b9c5133ec987b3ea77596381dc0d6bc1d"
#: The name the data file is asked for by. Only this one file is ever kept (it is checked
#: against the sum above), so what an address with this name serves never changes.
WAD_VERSION = WAD_SHA1[:12]
#: The archive is 2.4 MB; anything much larger is not it.
_ARCHIVE_LIMIT = 16 * 1024 * 1024
_WAD_LIMIT = 16 * 1024 * 1024

#: Where the game program's built files are: beside the backend in a
#: checkout and in the image alike.
PROGRAM_DIR = Path(__file__).resolve().parent.parent / "doom" / "dist"


def wad_from_archive(archive: bytes) -> bytes:
    """The data file out of the archive, checked against its digest."""
    with zipfile.ZipFile(io.BytesIO(archive)) as held:
        member = next((info for info in held.infolist()
                       if info.filename.rsplit("/", 1)[-1].upper() == WAD_NAME), None)
        if member is None or member.file_size > _WAD_LIMIT:
            raise ValueError("the archive has no DOOM1.WAD")
        wad = held.read(member)
    if hashlib.sha1(wad).hexdigest() != WAD_SHA1:
        raise ValueError("DOOM1.WAD is not the file expected")
    return wad


class DoomData:
    """The data file in the data folder, and the one fetch that puts it there."""

    def __init__(self, data_dir: Path, session: aiohttp.ClientSession | None):
        self.path = Path(data_dir) / "doom" / "doom1.wad"
        self._session = session
        self._task: asyncio.Task | None = None
        self._error = ""
        self._received = 0
        self._total = 0

    def status(self) -> dict:
        fetching = self._task is not None and not self._task.done()
        return {
            "program": (PROGRAM_DIR / "doom.wasm").is_file(),
            "wad": self.path.is_file(),
            # Which data file it is. It is one fixed file, so an address that carries this can
            # be kept by a browser for good (see the route that serves it).
            "version": WAD_VERSION,
            "state": "fetching" if fetching else "failed" if self._error else "idle",
            "error": self._error,
            "received": self._received,
            "total": self._total,
        }

    def fetch(self) -> dict:
        """Start fetching the data file, unless it is here or on its way."""
        if not self.path.is_file() and (self._task is None or self._task.done()):
            self._error = ""
            self._received = self._total = 0
            self._task = asyncio.create_task(self._fetch(), name="doom data")
        return self.status()

    async def _fetch(self) -> None:
        try:
            archive = await self._download()
            wad = await asyncio.to_thread(wad_from_archive, archive)
            await asyncio.to_thread(self._keep, wad)
        except (aiohttp.ClientError, asyncio.TimeoutError, OSError) as exc:
            log.warning("Doom's data could not be fetched: %s", exc)
            self._error = "network"
        except (ValueError, zipfile.BadZipFile) as exc:
            log.warning("Doom's data was not what was expected: %s", exc)
            self._error = "content"

    async def _download(self) -> bytes:
        if self._session is None:
            raise aiohttp.ClientError("no session")
        parts: list[bytes] = []
        async with self._session.get(ARCHIVE_URL, headers={"User-Agent": "Sonora"},
                                     timeout=aiohttp.ClientTimeout(total=180)) as answer:
            answer.raise_for_status()
            self._total = int(answer.headers.get("content-length") or 0)
            async for part in answer.content.iter_chunked(64 * 1024):
                parts.append(part)
                self._received += len(part)
                if self._received > _ARCHIVE_LIMIT:
                    raise ValueError("the archive is larger than expected")
        return b"".join(parts)

    def _keep(self, wad: bytes) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        partial = self.path.with_suffix(".part")
        partial.write_bytes(wad)
        partial.replace(self.path)
