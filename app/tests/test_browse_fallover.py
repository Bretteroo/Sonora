"""A household-wide browse asks the household's next player when the first
does not answer in time, rather than failing on a speaker whose web server
has hung; a queue is only ever asked of its own player. A player that is
only slow is not hung up on, and a list that is slow to page is read whole
once and its pages served from that."""

import asyncio
from types import SimpleNamespace

import pytest

from backend import main
from backend.sonos.content import BrowseResult


def house_of(monkeypatch, hosts, browse):
    silent = []
    fake = SimpleNamespace(
        zones={"Z": object()},
        household_hosts=lambda uuid: list(hosts),
        household_host=lambda uuid: hosts[0],
        household_of=lambda uuid: SimpleNamespace(id="H"),
        content=SimpleNamespace(browse=browse),
        soap=SimpleNamespace(mark_silent=silent.append),
    )
    monkeypatch.setattr(main, "controller", lambda: fake)
    monkeypatch.setattr(main, "_slow_lists", {})
    return silent


@pytest.fixture
def house(monkeypatch):
    asked = []

    async def browse(host, object_id, **kwargs):
        asked.append((host, kwargs.get("timeout"), kwargs.get("retries")))
        if host == "hung":
            raise ConnectionError(f"{host} did not answer ContentDirectory#Browse: ")
        return BrowseResult(object_id, [], 0, 0, 0)

    house_of(monkeypatch, ["hung", "fine"], browse)
    return asked


def test_a_hung_player_hands_over_to_the_next(house):
    result, host = asyncio.run(main._browse_household("Z", "FV:2"))
    assert host == "fine" and result.object_id == "FV:2"
    assert [h for h, _, _ in house] == ["hung", "fine"]


def test_a_queue_is_asked_of_its_own_player_only(house):
    with pytest.raises(ConnectionError):
        asyncio.run(main._browse_household("Z", "Q:0"))
    assert [h for h, _, _ in house] == ["hung"]


def test_a_slow_player_is_not_hung_up_on(monkeypatch):
    """Both players need longer than a step. The first is left working while
    the second is asked beside it, its answer is the one taken, and neither
    is marked as having gone silent."""
    monkeypatch.setattr(main, "_BROWSE_STEP_S", 0.05)
    monkeypatch.setattr(main, "_SLOW_LIST_S", 99)
    cancelled = []

    async def browse(host, object_id, **kwargs):
        try:
            await asyncio.sleep(0.12 if host == "a" else 0.5)
        except asyncio.CancelledError:
            cancelled.append(host)
            raise
        return BrowseResult(object_id, ["row"], 1, 1, 0)

    silent = house_of(monkeypatch, ["a", "b"], browse)
    result, host = asyncio.run(main._browse_household("Z", "S://share/list.m3u"))
    assert host == "a" and result.items == ["row"]
    assert cancelled == ["b"] and silent == []


def test_a_hung_player_beside_a_quick_one_is_steered_around(monkeypatch):
    monkeypatch.setattr(main, "_BROWSE_STEP_S", 0.05)

    async def browse(host, object_id, **kwargs):
        if host == "hung":
            await asyncio.sleep(5)
        return BrowseResult(object_id, [], 0, 0, 0)

    silent = house_of(monkeypatch, ["hung", "quick"], browse)
    _result, host = asyncio.run(main._browse_household("Z", "FV:2"))
    assert host == "quick" and silent == ["hung"]


def test_a_slow_list_is_read_whole_once_and_paged_from_that(monkeypatch):
    """Every request costs the same however few rows it asks for, so after the
    first slow page the list is read in the largest pages and the pages asked
    for afterwards cost the speaker nothing."""
    monkeypatch.setattr(main, "_SLOW_LIST_S", 0.02)
    rows = [f"row{i}" for i in range(1200)]
    asked = []

    async def browse(host, object_id, start=0, count=100, **kwargs):
        asked.append((start, count))
        await asyncio.sleep(0.03)
        page = rows[start:start + count]
        return BrowseResult(object_id, page, len(page), len(rows), start)

    house_of(monkeypatch, ["only"], browse)

    async def run():
        first, _ = await main._browse_household("Z", "S://share/list.m3u", start=0, count=100)
        pages = await asyncio.gather(*(
            main._browse_household("Z", "S://share/list.m3u", start=at, count=100)
            for at in range(100, 1200, 100)))
        return first, [p for p, _host in pages]

    first, pages = asyncio.run(run())
    assert first.items == rows[:100] and first.total == 1200
    assert [p.items for p in pages] == [rows[at:at + 100] for at in range(100, 1200, 100)]
    assert not pages[-1].has_more and pages[0].has_more
    # One page of a hundred, then the rest in three requests of five hundred.
    assert asked == [(0, 100), (100, 500), (600, 500), (1100, 500)]


def test_a_quick_list_is_never_kept(monkeypatch):
    calls = []

    async def browse(host, object_id, start=0, count=100, **kwargs):
        calls.append(start)
        return BrowseResult(object_id, ["x"] * 100, 100, 3000, start)

    house_of(monkeypatch, ["only"], browse)

    async def run():
        await main._browse_household("Z", "SQ:3", start=0, count=100)
        await main._browse_household("Z", "SQ:3", start=0, count=100)

    asyncio.run(run())
    assert calls == [0, 0] and main._slow_lists == {}
