"""A cover whose askers have all gone by its turn is not fetched."""

import asyncio
from time import monotonic

from backend.sonos.artcache import ArtCache, Picture


def _cache(order, release):
    cache = ArtCache(session=None)

    async def fetch_now(url):
        order.append(url)
        await release.wait()
        return Picture(body=b"x" + url.encode(), content_type="image/jpeg", fetched_at=monotonic())

    cache._fetch_now = fetch_now
    return cache


def test_a_dropped_cover_is_skipped_and_not_held_as_failed():
    async def run():
        order, release = [], asyncio.Event()
        cache = _cache(order, release)
        here = {"gone": True, "stays": True}

        def wanted(name):
            async def ask():
                return here[name]
            return ask

        first = [asyncio.create_task(cache.get(f"http://10.0.0.1:1400/row{n}")) for n in range(4)]
        gone = asyncio.create_task(cache.get("http://10.0.0.1:1400/gone", wanted=wanted("gone")))
        stays = asyncio.create_task(cache.get("http://10.0.0.1:1400/stays", wanted=wanted("stays")))
        await asyncio.sleep(0)
        await asyncio.sleep(0)
        here["gone"] = False                      # its row scrolled away while it stood in line
        release.set()
        await asyncio.gather(*first)
        assert await gone is None and await stays is not None
        assert "http://10.0.0.1:1400/gone" not in order
        # Not a failure of the picture's: asked for again, it is fetched at once.
        assert await cache.get("http://10.0.0.1:1400/gone") is not None
    asyncio.run(run())


def test_one_asker_still_there_is_enough():
    async def run():
        order, release = [], asyncio.Event()
        cache = _cache(order, release)

        async def gone():
            return False

        first = [asyncio.create_task(cache.get(f"http://10.0.0.1:1400/row{n}")) for n in range(4)]
        left = asyncio.create_task(cache.get("http://10.0.0.1:1400/both", wanted=gone))
        await asyncio.sleep(0)
        kept = asyncio.create_task(cache.get("http://10.0.0.1:1400/both"))    # no word: taken as waiting
        await asyncio.sleep(0)
        release.set()
        await asyncio.gather(*first)
        assert await left is not None and await kept is not None
        assert order.count("http://10.0.0.1:1400/both") == 1
    asyncio.run(run())


def test_the_newest_ask_is_served_first():
    async def run():
        order, release = [], asyncio.Event()
        cache = _cache(order, release)
        tasks = []
        for n in range(8):
            tasks.append(asyncio.create_task(cache.get(f"http://10.0.0.1:1400/row{n}")))
            await asyncio.sleep(0)
        await asyncio.sleep(0)
        release.set()
        await asyncio.gather(*tasks)
        # Four at once, then the rows asked for last (the ones on screen) before the earlier ones.
        assert [u[-4:] for u in order] == ["row0", "row1", "row2", "row3", "row7", "row6", "row5", "row4"]
    asyncio.run(run())
