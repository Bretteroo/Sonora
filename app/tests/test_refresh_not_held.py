"""A refresh, the one at start-up included, is not held for a player that
has stopped answering: the rooms that answer are published, and the rest are
read behind it."""
import asyncio
import time

from backend import main
from backend.sonos.controller import SonosController, ZoneState


class _Answer(dict):
    def int_(self, key):
        return int(self[key])

    def bool_(self, key):
        return self[key] == "1"


class _Soap:
    """Answers at once, except for the hosts in ``stalled``, which answer
    nothing until ``release`` is set and then fail as a timeout does."""

    def __init__(self, stalled=(), silent=()):
        self.stalled, self.silent = set(stalled), set(silent)
        self.release = asyncio.Event()
        self.asked: list[tuple[str, str]] = []

    def is_silent(self, host):
        return host in self.silent

    async def call(self, host, service, action, args=None, **_):
        self.asked.append((host, action))
        if host in self.stalled:
            await self.release.wait()
            raise ConnectionError(f"{host} did not answer")
        return _Answer(CurrentVolume="17", CurrentMute="0", DisplaySoftwareVersion="11.1")


def _controller(soap, *hosts):
    controller = SonosController.__new__(SonosController)
    controller.soap = soap
    controller.zones = {
        host: ZoneState(uuid=host, name=host.title(), host=host, is_coordinator=False)
        for host in hosts}
    controller._late_seeds = set()
    controller._late_subs = set()
    controller.SEED_WAIT = controller.SUBSCRIBE_WAIT = 0.05
    controller.published = []

    async def publish(state):
        controller.published.append(state.uuid)
    controller._publish_zone = publish
    return controller


def test_the_seed_does_not_wait_out_a_player_that_stalls():
    async def run():
        soap = _Soap(stalled={"den"})
        controller = _controller(soap, "kitchen", "den")
        started = time.monotonic()
        await controller._seed_state()
        took = time.monotonic() - started
        assert took < 1.0
        assert controller.zones["kitchen"].volume == 17
        assert controller.published == []
        # The stalled room is still being read, and is published on its own.
        assert len(controller._late_seeds) == 1
        soap.release.set()
        await asyncio.gather(*controller._late_seeds)
        assert controller.published == ["den"]
        # It gave up at its first unanswered call, not after one timeout each.
        assert [action for host, action in soap.asked if host == "den"] == ["GetZoneInfo"]
    asyncio.run(run())


def test_a_player_already_silent_is_read_behind_the_refresh():
    async def run():
        soap = _Soap(stalled={"den"}, silent={"den"})
        controller = _controller(soap, "kitchen", "den")
        controller.SEED_WAIT = 30.0     # would be waited out were it waited on
        started = time.monotonic()
        await controller._seed_state()
        assert time.monotonic() - started < 1.0
        assert controller.zones["kitchen"].volume == 17
        for task in controller._late_seeds:
            task.cancel()
    asyncio.run(run())


def test_a_late_read_of_a_room_since_rebuilt_is_not_published():
    async def run():
        soap = _Soap(stalled={"den"})
        controller = _controller(soap, "den")
        await controller._seed_state()
        controller.zones["den"] = ZoneState(uuid="den", name="Den", host="den")
        soap.release.set()
        await asyncio.gather(*controller._late_seeds)
        assert controller.published == []
    asyncio.run(run())


def test_the_next_seed_drops_the_reads_still_out():
    async def run():
        soap = _Soap(stalled={"den"})
        controller = _controller(soap, "den")
        await controller._seed_state()
        first = list(controller._late_seeds)
        await controller._seed_state()
        await asyncio.sleep(0)
        assert all(task.cancelled() or task.done() for task in first)
        for task in controller._late_seeds:
            task.cancel()
    asyncio.run(run())


def test_subscribing_does_not_wait_out_a_slow_player():
    class _Events:
        def __init__(self):
            self.release = asyncio.Event()
            self.finished = []

        def retain(self, hosts):
            self.kept = hosts

        async def subscribe_many(self, host, services):
            if host == "den":
                await self.release.wait()
            self.finished.append(host)

    class _Player:
        online, supports_line_in = True, False

        def __init__(self, host):
            self.host = host

    class _Zone:
        def __init__(self, host):
            self.primary = _Player(host)

    class _Household:
        visible_zones = [_Zone("kitchen"), _Zone("den")]

    async def run():
        controller = _controller(_Soap(), "kitchen", "den")
        controller.events = _Events()
        controller.any_host = lambda household: ""
        started = time.monotonic()
        await controller._subscribe_all({"h": _Household()})
        assert time.monotonic() - started < 1.0
        assert controller.events.finished == ["kitchen"]
        assert len(controller._late_subs) == 1
        controller.events.release.set()
        await asyncio.gather(*controller._late_subs)
        await asyncio.sleep(0)
        assert controller.events.finished == ["kitchen", "den"]
        assert not controller._late_subs
    asyncio.run(run())


    async def silent():
        controller = _controller(_Soap(silent={"den"}), "kitchen", "den")
        controller.SUBSCRIBE_WAIT = 30.0    # would be waited out were it waited on
        controller.events = _Events()
        controller.any_host = lambda household: ""
        started = time.monotonic()
        await controller._subscribe_all({"h": _Household()})
        assert time.monotonic() - started < 1.0
        assert controller.events.finished == ["kitchen"]
        for task in controller._late_subs:
            task.cancel()
    asyncio.run(silent())


def test_a_client_is_held_for_its_first_state_until_the_first_look_is_over(monkeypatch):
    class _Controller:
        def __init__(self):
            self.ready = asyncio.Event()
            self.rooms = []

        def snapshot(self):
            return {"zones": list(self.rooms)}

    async def run():
        controller = _Controller()
        monkeypatch.setitem(main.state, "controller", controller)
        asking = asyncio.ensure_future(main.get_state())
        await asyncio.sleep(0.05)
        assert not asking.done()        # not answered with an empty house
        controller.rooms = ["kitchen"]
        controller.ready.set()
        assert await asking == {"zones": ["kitchen"]}
        # Afterwards nothing is waited for.
        assert await asyncio.wait_for(main.get_state(), 0.5) == {"zones": ["kitchen"]}
    asyncio.run(run())
