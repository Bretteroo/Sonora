"""The cover of what a room just started playing does not wait in line."""

import asyncio
from time import monotonic

from backend.sonos.artcache import ArtCache, Picture


def _cache(order, release):
    cache = ArtCache(session=None)

    async def fetch_now(url):
        order.append(url)
        if not url.endswith("/now"):
            await release.wait()
        return Picture(body=b"x" + url.encode(), content_type="image/jpeg", fetched_at=monotonic())

    cache._fetch_now = fetch_now
    return cache


def test_the_playing_cover_passes_a_full_line():
    async def run():
        order, release = [], asyncio.Event()
        cache = _cache(order, release)
        rows = [asyncio.create_task(cache.get(f"http://10.0.0.1:1400/row{n}")) for n in range(8)]
        await asyncio.sleep(0)
        await asyncio.sleep(0)
        assert len(order) == 4                      # four at a time per speaker
        picture = await asyncio.wait_for(cache.get("http://10.0.0.1:1400/now", first=True), 1)
        assert picture is not None and order[-1].endswith("/now")
        release.set()
        assert all(p is not None for p in await asyncio.gather(*rows))
    asyncio.run(run())


def test_a_cover_already_in_line_is_fetched_beside_it_and_only_once_more():
    async def run():
        order, release = [], asyncio.Event()
        cache = _cache(order, release)
        rows = [asyncio.create_task(cache.get(f"http://10.0.0.1:1400/row{n}")) for n in range(4)]
        waiting = asyncio.create_task(cache.get("http://10.0.0.1:1400/now"))
        await asyncio.sleep(0)
        await asyncio.sleep(0)
        assert "http://10.0.0.1:1400/now" not in order   # still in line
        picture = await asyncio.wait_for(cache.get("http://10.0.0.1:1400/now", first=True), 1)
        assert picture is not None
        release.set()
        await asyncio.gather(*rows)
        assert await waiting is not None
        assert order.count("http://10.0.0.1:1400/now") == 1   # the one in line found it held
    asyncio.run(run())
