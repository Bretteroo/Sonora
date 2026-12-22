"""A player's event is answered before it is handled.

A player sends its events one at a time and waits for each subscriber to
answer before the next. While Sonora handled an event before answering it,
every event the player had for anyone waited behind that handling: a station
chosen on an S2 player reached Sonora 12 to 57 seconds after it was playing.
Events are now answered as soon as they are read, and handled afterwards, a
player's in the order it sent them.
"""

import asyncio
from types import SimpleNamespace

from backend.sonos.events import EventListener

BODY = ('<e:propertyset xmlns:e="urn:schemas-upnp-org:event-1-0"><e:property>'
        '<GroupMute>{n}</GroupMute></e:property></e:propertyset>')


def request(host, n, service="GroupRenderingControl"):
    async def text():
        return BODY.format(n=n)
    return SimpleNamespace(match_info={"host": host, "service": service},
                           headers={"SEQ": str(n)}, text=text)


def listener():
    return EventListener(session=None)


def test_the_player_is_answered_while_the_event_is_still_being_handled():
    async def go():
        events = listener()
        release = asyncio.Event()
        handled = []

        async def slow(event):
            await release.wait()
            handled.append(event.seq)
        events.on("GroupRenderingControl", slow)
        answer = await asyncio.wait_for(events._on_notify(request("10.0.0.5", 1)), 1)
        assert answer.status == 200 and handled == []
        release.set()
        await asyncio.sleep(0.01)
        assert handled == [1]
    asyncio.run(go())


def test_a_players_events_are_handled_in_order_one_at_a_time():
    async def go():
        events = listener()
        running, seen = [], []

        async def handler(event):
            running.append(event.seq)
            assert len(running) == 1, "two of one player's events handled at once"
            await asyncio.sleep(0.01)
            seen.append(event.seq)
            running.remove(event.seq)
        events.on("GroupRenderingControl", handler)
        for n in (1, 2, 3):
            await events._on_notify(request("10.0.0.5", n))
        await asyncio.sleep(0.1)
        assert seen == [1, 2, 3]
        assert events._draining == {} and events._inbox == {}
    asyncio.run(go())


def test_one_players_slow_event_does_not_hold_up_another_player():
    async def go():
        events = listener()
        release = asyncio.Event()
        seen = []

        async def handler(event):
            if event.host == "10.0.0.5":
                await release.wait()
            seen.append(event.host)
        events.on("GroupRenderingControl", handler)
        await events._on_notify(request("10.0.0.5", 1))
        await events._on_notify(request("10.0.0.6", 1))
        await asyncio.sleep(0.01)
        assert seen == ["10.0.0.6"]
        release.set()
        await asyncio.sleep(0.01)
        assert seen == ["10.0.0.6", "10.0.0.5"]
    asyncio.run(go())


def test_a_slow_change_of_track_does_not_hold_up_the_volume_or_the_mute():
    async def go():
        events = listener()
        release = asyncio.Event()
        seen = []

        async def slow(event):
            await release.wait()
            seen.append(event.service)

        async def quick(event):
            seen.append(event.service)
        events.on("AVTransport", slow)
        events.on("DeviceProperties", quick)
        events.on("RenderingControl", quick)
        events.on("GroupRenderingControl", quick)
        for n, service in enumerate(("AVTransport", "DeviceProperties", "RenderingControl", "GroupRenderingControl")):
            await events._on_notify(request("10.0.0.5", n, service))
        await asyncio.sleep(0.01)
        assert seen == ["RenderingControl", "GroupRenderingControl"]
        release.set()
        await asyncio.sleep(0.01)
        assert seen[2:] == ["AVTransport", "DeviceProperties"]
        assert events._draining == {} and events._inbox == {}
    asyncio.run(go())
