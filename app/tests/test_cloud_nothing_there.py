"""An answer of "nothing there" from Sonos is kept, so the same question is not asked over and over.

A service with no badge was asked about again on every page opened, two
requests each time. A household the cloud answers 410 for was asked for its
pins every five minutes for as long as a page was open on it.
"""

import asyncio
from time import monotonic

import pytest

from backend.sonos import cloud as module
from backend.sonos.cloud import CloudError, SonosCloud, _Cached


class _Answer:
    def __init__(self, status, body=b"", content_type="image/png", data=None):
        self.status, self._body, self._data = status, body, data
        self.headers = {"Content-Type": content_type}

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    async def read(self):
        return self._body

    async def json(self, content_type=None):
        return self._data


class _Session:
    def __init__(self, answers):
        self.answers = list(answers)
        self.asked = []

    def get(self, url, headers=None):
        self.asked.append(url)
        return self.answers.pop(0)


def _cloud(session):
    cloud = SonosCloud.__new__(SonosCloud)
    cloud._icons, cloud._no_brand = {}, {}
    cloud._pinned, cloud._pinned_gone = {}, {}

    async def ready():
        return session
    cloud._ready = ready
    cloud._headers = lambda: {}

    async def account_number():
        return "1"
    cloud.account_number = account_number
    return cloud


def test_a_badge_that_is_not_there_is_asked_for_once():
    session = _Session([_Answer(404), _Answer(404)])
    cloud = _cloud(session)

    async def twice():
        for _ in range(2):
            with pytest.raises(CloudError):
                await cloud.badge("integration", "config", 40)

    asyncio.run(twice())
    assert len(session.asked) == 2  # the two forms of the one question


def test_it_is_asked_for_again_a_day_later():
    session = _Session([_Answer(404), _Answer(404), _Answer(200, b"png")])
    cloud = _cloud(session)

    async def go():
        with pytest.raises(CloudError):
            await cloud.badge("integration", "config", 40)
        key = next(iter(cloud._no_brand))
        cloud._no_brand[key] = monotonic() - module.BRAND_MISSING_TTL - 1
        return await cloud.badge("integration", "config", 40)

    assert asyncio.run(go()) == (b"png", "image/png")
    assert cloud._no_brand == {}


def test_a_fault_is_not_taken_for_a_missing_badge():
    session = _Session([_Answer(503), _Answer(503), _Answer(200, b"png")])
    cloud = _cloud(session)

    async def go():
        with pytest.raises(CloudError):
            await cloud.badge("integration", "config", 40)
        return await cloud.badge("integration", "config", 40)

    assert asyncio.run(go()) == (b"png", "image/png")


def test_each_410_in_a_row_doubles_the_wait_for_pins():
    cloud = _cloud(_Session([]))
    waits = []
    for gone in range(0, 12):
        cloud._pinned_gone["H"] = gone
        waits.append(cloud._pinned_ttl("H"))
    assert waits[:4] == [module.PINNED_TTL, module.PINNED_TTL, 2 * module.PINNED_TTL, 4 * module.PINNED_TTL]
    assert waits[-1] == module.PINNED_GONE_MOST
    assert waits == sorted(waits)


def test_a_household_answered_410_is_left_longer_each_time():
    session = _Session([_Answer(410), _Answer(410), _Answer(410)])
    cloud = _cloud(session)

    async def go():
        assert await cloud.pinned("H") == []
        # Five minutes on, it is asked again, and answered the same.
        cloud._pinned["H"] = _Cached([], at=monotonic() - module.PINNED_TTL - 1)
        assert await cloud.pinned("H") == []
        # Five minutes after that, it is left alone.
        cloud._pinned["H"] = _Cached([], at=monotonic() - module.PINNED_TTL - 1)
        assert await cloud.pinned("H") == []

    asyncio.run(go())
    assert len(session.asked) == 2


def test_an_answer_with_pins_puts_the_wait_back():
    session = _Session([_Answer(410), _Answer(200, data={"CONTAINERS": {"resources": []}})])
    cloud = _cloud(session)

    async def go():
        await cloud.pinned("H")
        cloud._pinned["H"] = _Cached([], at=monotonic() - module.PINNED_TTL - 1)
        await cloud.pinned("H")

    asyncio.run(go())
    assert cloud._pinned_gone == {}
    assert cloud._pinned_ttl("H") == module.PINNED_TTL
