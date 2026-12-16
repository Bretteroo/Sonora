"""Start-up that finds no speakers keeps looking.

A machine that boots before its network is up found nothing, and Sonora did
not look again until someone pressed "Search again" (found in review).
"""

import asyncio
from types import SimpleNamespace

from backend.sonos.controller import SonosController


def test_it_looks_again_until_a_household_appears():
    controller = SonosController.__new__(SonosController)
    controller.registry = SimpleNamespace(households={})
    looked = []

    async def refresh(**kwargs):
        looked.append(1)
        if len(looked) == 3:
            controller.registry.households = {"HH": SimpleNamespace()}

    controller.refresh = refresh
    controller._read_directories = lambda: looked.append("read")
    asyncio.run(controller._search_until_found(first=0.001, longest=0.004))
    assert looked == [1, 1, 1, "read"]


def test_a_failed_look_does_not_end_the_search():
    controller = SonosController.__new__(SonosController)
    controller.registry = SimpleNamespace(households={})
    tries = []

    async def refresh(**kwargs):
        tries.append(1)
        if len(tries) == 1:
            raise OSError("network is unreachable")
        controller.registry.households = {"HH": SimpleNamespace()}

    controller.refresh = refresh
    controller._read_directories = lambda: None
    asyncio.run(controller._search_until_found(first=0.001, longest=0.002))
    assert len(tries) == 2


def _controller(found_after=(), slow_player=True):
    """A controller whose looks find what ``found_after`` says, each in turn.

    With ``slow_player``, a hurried look that finds speakers passes one by.
    """
    controller = SonosController.__new__(SonosController)
    answers = list(found_after)
    patience = []

    async def discover():
        patience.append(controller.registry.patient)
        await asyncio.sleep(0)
        controller.registry.households = answers.pop(0) if answers else controller.registry.households
        if slow_player and controller.registry.households and not patience[-1]:
            controller.registry.hurried = {"10.0.0.9"}
        return controller.registry.households

    async def nothing(*args):
        return None

    controller.registry = SimpleNamespace(households={}, patient=True, hurried=set(), discover=discover)
    controller._topology_lock = asyncio.Lock()
    controller._last_evented_topology = None
    controller._patient_refresh = None
    controller._last_sent = {}
    controller.ready = asyncio.Event()
    controller._fill_from_known = controller._rebuild_zones = lambda households: None
    controller._seed_state = controller._read_content_filtering = nothing
    controller._subscribe_all = controller._broadcast = nothing
    controller.snapshot = dict
    return controller, patience


def test_a_look_that_waited_behind_one_that_found_the_speakers_does_not_look_again():
    controller, patience = _controller([{"HH": SimpleNamespace()}], slow_player=False)

    async def go():
        asked = asyncio.create_task(controller.refresh())
        await asyncio.sleep(0)
        await controller.refresh(unless_found=True)
        await asked

    asyncio.run(go())
    assert len(patience) == 1


def test_the_first_look_that_finds_speakers_is_hurried_even_after_an_empty_start():
    # Start-up before the network: nothing. Then the look that finds them does
    # not wait out a slow player, and one patient look follows behind it.
    controller, patience = _controller([{}, {"HH": SimpleNamespace()}])

    async def go():
        await controller.refresh()
        await controller.refresh()
        assert controller._patient_refresh is not None
        await controller._patient_refresh

    asyncio.run(go())
    assert patience == [False, False, True]
    assert controller.registry.patient is True


def test_a_look_with_speakers_already_shown_is_patient():
    controller, patience = _controller([{"HH": SimpleNamespace()}])
    controller.registry.households = {"HH": SimpleNamespace()}
    asyncio.run(controller.refresh())
    assert patience == [True]
    assert controller._patient_refresh is None
