"""A picture handed out small is fetched larger where its source offers it.

Pandora's station list names each station's picture at 90px
(``..._90W_90H.jpg``) and its size map offers ``_500W_500H.jpg``; a tile
drawn at 156px drew the 90px copy soft. Any page drawing a picture larger
than the URL gives it gets the larger copy, found the ways the service itself
publishes, whether or not the page names the service.
"""

from __future__ import annotations

import asyncio
import io
from types import SimpleNamespace

import pytest
from PIL import Image

from backend import main
from backend.sonos.artcache import Picture
from backend.sonos.presentation import Presentation

SMALL = "https://img.example/station/_90W_90H.jpg"
LARGE = "https://img.example/station/_500W_500H.jpg"


def jpeg(side: int, color=(200, 30, 30)) -> Picture:
    out = io.BytesIO()
    Image.new("RGB", (side, side), color).save(out, "JPEG")
    return Picture(body=out.getvalue(), content_type="image/jpeg", fetched_at=0.0)


class Cache:
    def __init__(self, pictures):
        self.pictures = pictures
        self.fetched = []

    async def get(self, url, **_):
        self.fetched.append(url)
        return self.pictures.get(url)

    async def sized(self, url, size, **_):
        picture = await self.get(url)
        return picture


def controller(pictures, sizes):
    maps = Presentation.__new__(Presentation)
    maps._cache = {"pandora|en-US": (0.0, {"art_sizes": sizes, "icon_sizes": []})}
    return SimpleNamespace(art_cache=Cache(pictures), presentation=maps, zones={}, household_of=lambda zone: None,
                           speaker_art_url=lambda room: room.speaker_url,
                           ordered_households=lambda: [], picture_endpoint=lambda url: "")


@pytest.fixture(autouse=True)
def fresh():
    main._LARGER.clear()


def test_a_small_picture_comes_from_the_larger_copy_the_size_map_names():
    ctl = controller({SMALL: jpeg(90), LARGE: jpeg(500)},
                     [(0, "_90W_90H.jpg"), (500, "_500W_500H.jpg")])
    small = jpeg(90)
    got = asyncio.run(main._larger_copy(ctl, SMALL, small, 256, 0, ""))
    assert got is ctl.art_cache.pictures[LARGE]
    # Looked into once: the next ask goes straight to the larger copy.
    ctl.art_cache.fetched.clear()
    asyncio.run(main._larger_copy(ctl, SMALL, small, 256, 0, ""))
    assert ctl.art_cache.fetched == [LARGE]


def test_a_picture_big_enough_for_its_place_is_not_looked_into():
    ctl = controller({SMALL: jpeg(90), LARGE: jpeg(500)},
                     [(0, "_90W_90H.jpg"), (500, "_500W_500H.jpg")])
    assert asyncio.run(main._larger_copy(ctl, SMALL, jpeg(90), 128, 0, "", drawn=80)) is None
    assert asyncio.run(main._larger_copy(ctl, SMALL, jpeg(90), 128, 0, "", drawn=90)) is None
    assert ctl.art_cache.fetched == []


def test_a_picture_only_a_little_smaller_than_its_place_is_fetched_larger():
    ctl = controller({SMALL: jpeg(90), LARGE: jpeg(500)},
                     [(0, "_90W_90H.jpg"), (500, "_500W_500H.jpg")])
    got = asyncio.run(main._larger_copy(ctl, SMALL, jpeg(90), 128, 0, "", drawn=96))
    assert got is ctl.art_cache.pictures[LARGE]


def test_no_larger_copy_leaves_the_picture_as_it_is_and_is_not_asked_again():
    ctl = controller({}, [])
    url = "https://img.example/cover.jpg?w=90"
    assert asyncio.run(main._larger_copy(ctl, url, jpeg(90), 512, 0, "")) is None
    assert ctl.art_cache.fetched == ["https://img.example/cover.jpg?w=512"]
    ctl.art_cache.fetched.clear()
    assert asyncio.run(main._larger_copy(ctl, url, jpeg(90), 512, 0, "")) is None
    assert ctl.art_cache.fetched == []


def test_a_larger_address_that_gives_no_more_is_not_used():
    url = "https://img.example/cover.jpg?w=90"
    ctl = controller({"https://img.example/cover.jpg?w=512": jpeg(90)}, [])
    assert asyncio.run(main._larger_copy(ctl, url, jpeg(90), 512, 0, "")) is None


def test_a_picture_kept_from_a_services_list_is_sized_by_that_services_map(monkeypatch):
    """After a restart no size map has been read yet; the picture was kept
    from Pandora's station list, which names the service to ask."""
    ctl = controller({SMALL: jpeg(90), LARGE: jpeg(500)}, [])
    ctl.presentation._cache = {}
    household = SimpleNamespace(id="H")
    ctl.ordered_households = lambda: [household]
    ctl.picture_endpoint = lambda url: "https://pandora.example/smapi" if url == SMALL else ""
    pandora = SimpleNamespace(id=236, name="Pandora", endpoint="https://pandora.example/smapi", manifest_uri="https://pandora.example/manifest")

    async def directory(_household):
        return SimpleNamespace(services=[pandora])

    async def cached_service(_ctl, _household, sid):
        return pandora if sid == 236 else None

    async def sized(manifest_uri, url, want):
        assert manifest_uri == pandora.manifest_uri
        return url.replace("_90W_90H.jpg", "_500W_500H.jpg")

    ctl.service_directory = directory
    ctl.presentation.sized = sized
    monkeypatch.setattr(main, "_cached_service", cached_service)
    got = asyncio.run(main._larger_copy(ctl, SMALL, jpeg(90), 256, 0, ""))
    assert got is ctl.art_cache.pictures[LARGE]


TUNEIN_SIZES = [(150, "q."), (200, "d."), (800, "g.")]
SPEAKER = "http://192.168.0.10:1400/getaa?s=1&u=x-sonosapi-stream%3as35148%3fsid%3d254"
LOGO_Q = "https://cdn-profiles.tunein.com/s35148/images/logoq.jpg?t=5"
LOGO_G = "https://cdn-profiles.tunein.com/s35148/images/logog.jpg?t=5"


def tunein_room(ctl):
    ctl.zones = {"RINCON_A": SimpleNamespace(
        uuid="RINCON_A", speaker_url=SPEAKER,
        transport=SimpleNamespace(provider_art_uri=LOGO_Q, service_id=None))}


def test_the_speakers_small_copy_comes_from_the_providers_larger_picture():
    """The speakers hand out a TuneIn station's logo at 145px, and TuneIn
    has it at 600px under its size map's other suffix."""
    ctl = controller({LOGO_G: jpeg(600)}, TUNEIN_SIZES)
    tunein_room(ctl)
    got = asyncio.run(main._larger_copy(ctl, SPEAKER, jpeg(145), 512, 0, ""))
    assert got is ctl.art_cache.pictures[LOGO_G]


def test_a_different_picture_from_the_provider_is_not_used():
    """A stream can carry a song's cover where the provider's picture is the
    station's logo: a larger picture that is not the same one is passed over."""
    ctl = controller({LOGO_G: jpeg(600, color=(20, 20, 220))}, TUNEIN_SIZES)
    tunein_room(ctl)
    assert asyncio.run(main._larger_copy(ctl, SPEAKER, jpeg(145), 512, 0, "")) is None
