"""A service that turns Sonora away is not offered for search.

Some services let in only the Sonos apps (YouTube Music's door answers a bare
403 whatever login is sent), and some refuse the login the speakers hold and
can't be linked in Sonora. Their pages say Sonora can neither browse nor search
them, so nothing beside that message should offer to. Every page goes by the
capability a service claims in the list of services.
"""

import asyncio
from types import SimpleNamespace

import pytest

from backend import main
from backend.sonos.controller import SonosController
from backend.sonos.services import CAN_SEARCH, MusicService, ServiceDirectory
from backend.sonos.smapi import SmapiError, SmapiPage

#: As YouTube Music claims them: search among a dozen others.
CLAIMS = 32473609
DOOR = SmapiError("Shut Music", "HTTP 403", "Method doesn't allow unregistered callers")
EXPIRED = SmapiError("Shut Music", "Client.AuthTokenExpired", "")
SHUT, OPEN = 284, 12


class House:
    """One household with a service that answers with ``answer`` and one that works."""

    def __init__(self, monkeypatch, answer=DOOR, auth="AppLink", from_system=True, said=""):
        self.answer, self.asked, self.told = answer, [], []
        household = SimpleNamespace(id="HH", cloud_id="c", generation="S1", zone_uuids=["Z"])
        directory = ServiceDirectory([
            MusicService(id=sid, name=name, uri="https://music.example/", auth=auth, capabilities=CLAIMS, in_use=True)
            for sid, name in ((SHUT, "Shut Music"), (OPEN, "Open Music"))])

        async def get(value):
            return value

        async def get_metadata(**kw):
            self.asked.append((kw["service_name"], kw["item_id"]))
            if kw["service_name"] == "Shut Music" and isinstance(self.answer, Exception):
                raise self.answer
            return SmapiPage()

        async def fan_out(message):
            self.told.append(message)

        ctl = self.ctl = SonosController.__new__(SonosController)
        ctl._system_login_ok, ctl._turned_away = {}, set()
        ctl.service_tokens, ctl.linked_services = {}, {}
        ctl.credentials_for = lambda hid, sid, *a, **k: {"token": f"t{sid}", "key": "", "from_system": from_system}
        ctl.household_accounts = lambda hid: []
        ctl.household_of, ctl.any_host = lambda zone: household, lambda hh: "h"
        ctl.ordered_households = lambda: [household]
        ctl.service_directory, ctl.device_serial = lambda hh: get(directory), lambda hh: get("d")
        ctl.unpairable_service_ids, ctl.recently_removed = lambda hh: get(set()), lambda hid: set()
        ctl.account_udn = lambda *a: ""
        ctl.cloud = SimpleNamespace(signed_in=False)
        ctl.smapi = SimpleNamespace(get_metadata=get_metadata, filters=lambda hid: None)
        ctl.presentation = SimpleNamespace(
            browse_endpoint=lambda uri: get(""), public_home=lambda uri: get(False),
            error_message=lambda *a, **k: get(said), display_types=lambda uri: get({}))
        monkeypatch.setattr(main, "controller", lambda: ctl)
        monkeypatch.setattr(main, "_fan_out", fan_out)
        monkeypatch.setattr(main, "_household_serials", lambda zone: get({}))

    def claims(self):
        listed = asyncio.run(main.services(zone=None))["households"][0]["in_use"]
        return {entry["id"]: entry["capabilities"] for entry in listed}

    def open(self, item="root"):
        return asyncio.run(main.browse_service(SHUT, zone="Z", item=item, index=0, count=100,
                                               account="", art=0, plain=False)).get("error")


def test_the_list_knows_before_any_page_is_opened(monkeypatch):
    house = House(monkeypatch)
    assert house.claims() == {SHUT: CLAIMS & ~CAN_SEARCH, OPEN: CLAIMS}
    # Learned from the one question each login is asked anyway, and only once.
    assert sorted(house.asked) == [("Open Music", "root"), ("Shut Music", "root")]
    assert house.claims()[SHUT] == CLAIMS & ~CAN_SEARCH and len(house.asked) == 2


def test_only_the_claim_to_be_searched_is_dropped():
    assert CLAIMS & CAN_SEARCH and (CLAIMS & ~CAN_SEARCH) | CAN_SEARCH == CLAIMS


def test_its_page_saying_so_is_enough_and_the_pages_are_told_once(monkeypatch):
    # A login of Sonora's own is not tried for the list, so its page is the first to hear.
    house = House(monkeypatch, from_system=False)
    assert house.claims()[SHUT] == CLAIMS and not house.asked
    assert house.open()["refuses_caller"]
    assert house.told == [{"type": "services"}]
    assert house.claims() == {SHUT: CLAIMS & ~CAN_SEARCH, OPEN: CLAIMS}
    house.open()
    assert len(house.told) == 1


def test_it_is_offered_again_once_it_answers(monkeypatch):
    house = House(monkeypatch, from_system=False)
    house.open()
    house.answer = None
    assert house.open() is None
    assert house.claims()[SHUT] == CLAIMS and house.told == [{"type": "services"}] * 2
    house.open()
    assert len(house.told) == 2


def test_a_refused_login_that_cannot_be_linked_here_counts(monkeypatch):
    house = House(monkeypatch, answer=EXPIRED)
    assert house.open()["system_login_refused"]
    assert house.claims()[SHUT] == CLAIMS & ~CAN_SEARCH


@pytest.mark.parametrize("why", [
    # Its page offers to link it, and says nothing of what can't be done.
    dict(answer=EXPIRED, auth="DeviceLink"),
    dict(answer=EXPIRED, from_system=False),
    # Its own words, such as a subscription to renew, are the service's answer.
    dict(answer=EXPIRED, said="Please renew your subscription."),
    # A fault that may pass.
    dict(answer=SmapiError("Shut Music", "Server.ServiceUnknownError", "")),
])
def test_other_answers_leave_it_as_it_is(monkeypatch, why):
    house = House(monkeypatch, **why)
    house.open()
    assert house.claims()[SHUT] == CLAIMS and not house.told


def test_one_refused_item_is_not_the_whole_service(monkeypatch):
    house = House(monkeypatch, from_system=False)
    assert house.open(item="playlist:1")["refuses_caller"]
    assert house.claims()[SHUT] == CLAIMS and not house.told
