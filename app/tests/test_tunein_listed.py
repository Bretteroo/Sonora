"""TuneIn comes with a system, on no account list, and a setting hides it.

The Sonos apps go by the household's R_HideTuneIn, which nobody can set in
them: they set it themselves when they register a system. Sonora listed this
TuneIn on every S1 system and on no S2 one, whatever that said. "TuneIn (New)",
which S2 systems add with an account, is a service like any other.
"""

import asyncio
from types import SimpleNamespace

import pytest

from backend import main
from backend.sonos.controller import SonosController
from backend.sonos.events import Event
from backend.sonos.services import MusicService, ServiceDirectory
from backend.sonos.soap import SoapFault


class _Soap:
    def __init__(self, said):
        self.said, self.asked = said, 0

    async def call(self, host, service, action, args=None, **kw):
        assert action == "GetString" and args == {"VariableName": "R_HideTuneIn"}
        self.asked += 1
        if isinstance(self.said, Exception):
            raise self.said
        return {"StringValue": self.said}


def _controller(said, generation="S1"):
    ctl = SonosController.__new__(SonosController)
    ctl.soap = _Soap(said)
    ctl._tunein_hidden, ctl._settings_told = {}, {}
    ctl._host_to_zone = {"10.0.0.1": "RINCON_A"}
    household = SimpleNamespace(id="HH", generation=generation)
    ctl.household_of = lambda zone: household
    ctl.any_host = lambda _household: "10.0.0.1"
    ctl.told = []

    async def tell(message):
        ctl.told.append(message["type"])
    ctl._broadcast = tell
    return ctl, household


NEVER_SET = SoapFault("800", "", "SystemProperties", "GetString")


@pytest.mark.parametrize("said, generation, listed", [
    ("true", "S1", False), ("false", "S1", True), (NEVER_SET, "S1", True),
    ("true", "S2", False), ("false", "S2", True), (NEVER_SET, "S2", False),
])
def test_the_system_says_whether_tunein_is_listed(said, generation, listed):
    ctl, household = _controller(said, generation)
    assert asyncio.run(ctl.tunein_listed(household)) is listed


def test_it_is_asked_once_and_again_after_a_change():
    ctl, household = _controller("false")

    async def go():
        async def announce(n):
            await ctl._on_system_properties(Event("10.0.0.1", "SystemProperties", {"UpdateID": n}))
            await asyncio.sleep(0.01)
        await announce("7")                                 # a subscription's first word
        assert await ctl.tunein_listed(household) and await ctl.tunein_listed(household)
        await announce("7")
        assert ctl.soap.asked == 1
        ctl.soap.said = "true"                              # hidden by another app
        await announce("8")
        assert ctl.soap.asked == 2 and ctl.told == ["services"]
        assert not await ctl.tunein_listed(household)
        await announce("9")                                 # some other setting
        assert ctl.soap.asked == 3 and ctl.told == ["services"]
    asyncio.run(go())


def test_a_system_that_does_not_answer_is_asked_again():
    ctl, household = _controller(TimeoutError())
    assert asyncio.run(ctl.tunein_listed(household)) is True
    ctl.soap.said = "true"
    assert asyncio.run(ctl.tunein_listed(household)) is False


@pytest.mark.parametrize("generation, listed", [("S1", True), ("S1", False), ("S2", True), ("S2", False)])
def test_a_hidden_tunein_is_in_none_of_the_lists(monkeypatch, generation, listed):
    """A theme made before this adds TuneIn on S1 by itself, from the services
    on offer; it is not among them either. "TuneIn (New)" stays where it is."""
    new = [MusicService(id=333, name="TuneIn (New)", auth="AppLink", in_use=True)] if generation == "S2" else []
    services = [MusicService(id=254, name="TuneIn", auth="Anonymous"), *new,
                MusicService(id=516, name="SomaFM Radio", auth="Anonymous", in_use=True)]
    household = SimpleNamespace(id="HH", generation=generation, cloud_id="")

    async def get(value):
        return value
    ctl = SimpleNamespace(
        household_of=lambda zone: household, service_directory=lambda hh: get(ServiceDirectory(services)),
        tunein_listed=lambda hh: get(listed), cloud=SimpleNamespace(signed_in=False),
        credentials_for=lambda *a, **k: None, household_accounts=lambda hid: [],
        recently_removed=lambda hid: set(), turned_away=lambda *a: False,
        linked_services={}, service_tokens={}, presentation=SimpleNamespace(public_home=lambda uri: get(False)))
    monkeypatch.setattr(main, "controller", lambda: ctl)
    monkeypatch.setattr(main, "state", {})
    answer = asyncio.run(main.services(zone="Z"))["households"][0]
    assert answer["tunein"] is listed
    assert {s["name"] for s in answer["in_use"]} == {"SomaFM Radio", *(s.name for s in new)}
    assert ("TuneIn" in [s["name"] for s in answer["available"]]) is listed
    assert ("TuneIn (New)" in [s["name"] for s in answer["available"]]) is bool(new)
