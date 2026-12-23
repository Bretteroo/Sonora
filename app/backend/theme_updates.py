"""Whether an installed theme has a newer version, looked up once a week.

A theme may name the public GitHub repository it comes from. Once a week
Sonora asks that repository for its newest version and remembers the answer;
the theme chooser then says "Update available" beside the theme's version,
with a link to the repository, and nothing else anywhere says so. Nothing is
downloaded: fetching the new file and installing it stay the person's to do.

The version is the tag of the repository's latest release, or, where it has
no releases, the ``version`` in the ``theme.json`` at its root. Like the check
for a newer Sonora (release.py), the answers live in memory, the first look is
soon after start-up, and a failure is only logged.
"""

from __future__ import annotations

import asyncio
import json
import logging

import aiohttp

from . import release, themes

log = logging.getLogger(__name__)

INTERVAL_S = 7 * 24 * 3600
FIRST_S = 120
#: More than a release's notes or a theme.json come to.
MOST_BYTES = 2 * 1024 * 1024

#: Repository -> the newest version it offered, as last read.
_latest: dict[str, str] = {}
_task: asyncio.Task | None = None


def key(version: str) -> tuple[int, int, int]:
    """1, 1.0 and 1.0.0 are one version, and 1.10 is above 1.9."""
    parts = [int(n) for n in version.split(".")]
    return tuple((parts + [0, 0])[:3])  # type: ignore[return-value]


def as_version(text: object) -> str:
    """A release's tag as a theme's version (v1.2 is 1.2), or ""."""
    found = str(text or "").strip().lstrip("vV")
    return found if themes.VERSION.match(found) else ""


def available(theme: dict) -> str:
    """The newer version of ``theme`` its repository offers, or ""."""
    latest = _latest.get(theme.get("repository") or "", "")
    return latest if latest and key(latest) > key(theme["version"]) else ""


async def _read(session: aiohttp.ClientSession, url: str) -> dict:
    async with session.get(url, timeout=aiohttp.ClientTimeout(total=15)) as resp:
        if resp.status != 200:
            return {}
        body = b""
        # A read gives what has arrived so far, not the whole answer.
        async for chunk in resp.content.iter_chunked(64 * 1024):
            body += chunk
            if len(body) > MOST_BYTES:
                return {}
        found = json.loads(body)
        return found if isinstance(found, dict) else {}


async def newest(session: aiohttp.ClientSession, theme: dict) -> str:
    """The newest version a theme's repository offers, or ""."""
    where = theme["repository"].removeprefix(themes.GITHUB)
    latest = await _read(session, f"https://api.github.com/repos/{where}/releases/latest")
    if version := as_version(latest.get("tag_name")):
        return version
    manifest = await _read(session, f"https://raw.githubusercontent.com/{where}/HEAD/{themes.MANIFEST}")
    # A repository of some other theme says nothing about this one.
    return as_version(manifest.get("version")) if manifest.get("id") == theme["id"] else ""


async def check_once() -> None:
    wanted = [theme for theme in themes.installed() if theme.get("repository")]
    if not wanted:
        return
    async with aiohttp.ClientSession(headers={"User-Agent": f"Sonora/{release.app_version()}"}) as session:
        for theme in wanted:
            try:
                version = await newest(session, theme)
            except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as exc:
                log.info("no word of a newer %s: %s", theme["id"], exc)
                continue
            if version:
                _latest[theme["repository"]] = version


async def _loop() -> None:
    await asyncio.sleep(FIRST_S)
    while True:
        try:
            await check_once()
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            log.info("theme update check failed: %s", exc)
        await asyncio.sleep(INTERVAL_S)


def start() -> None:
    global _task
    if _task is None or _task.done():
        _task = asyncio.create_task(_loop(), name="theme-updates")


async def stop() -> None:
    global _task
    if _task is not None:
        _task.cancel()
        try:
            await _task
        except (asyncio.CancelledError, Exception):
            pass
        _task = None
