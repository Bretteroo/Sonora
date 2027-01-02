"""Sonora lists the accounts the speakers have, and an account linked here goes on the speakers."""

import asyncio
import time
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from backend import main
from backend.sonos.accounts import Account
from backend.sonos.controller import SonosController
from backend.sonos.smapi import SmapiError

HH = "Sonos_test"
SID = 6


def _account(serial, nickname=""):
    return Account(udn=f"SA_{serial}", service_type=SID * 256 + 7, username=f"u{serial}",
                   nickname=nickname, serial=serial)


class _Commands:
    def __init__(self, refuses=False):
        self.calls, self.refuses = [], refuses

    def __getattr__(self, name):
        async def call(*args):
            self.calls.append((name, *args[1:3]))
            if self.refuses:
                raise RuntimeError("UPnPError 809")
        return call


@pytest.fixture
def house(monkeypatch):
    """A household of made-up accounts, with the controller's own record keeping."""
    ctl = SonosController.__new__(SonosController)
    ctl.service_tokens, ctl.linked_services, ctl.removed_services = {}, {}, {}
    ctl._turned_away = set()
    ctl._persist_tokens = ctl._persist_linked = lambda: None
    ctl.accounts = []
    ctl.household_accounts = lambda hid: list(ctl.accounts)
    ctl.forget_service_directory = ctl.clear_removed_service = lambda *a: None
    ctl.remember_removed_service = lambda *a: None
    ctl.services = SimpleNamespace(forget_anonymous=lambda: None)
    ctl.cloud = SimpleNamespace(signed_in=False, last_registrations=lambda hid: [],
                                forget_registrations=lambda hid: None)
    household = SimpleNamespace(id=HH, cloud_id="c", generation="S1")
    service = SimpleNamespace(id=SID, name="ServiceX", auth="DeviceLink", endpoint="e", initials="S", in_use=False, ended=False)
    ctl.login = {"token": "new", "key": "k", "nickname": ""}

    async def device_serial(_):
        return "device"

    async def token(**_):
        return ctl.login

    ctl.device_serial, ctl.smapi = device_serial, SimpleNamespace(get_device_auth_token=token)

    async def service_for(sid, zone):
        return ctl, household, service

    async def quiet(_):
        return None

    ctl.commands, ctl.service = _Commands(), service
    monkeypatch.setattr(main, "_service_for", service_for)
    monkeypatch.setattr(main, "_fan_out", quiet)
    monkeypatch.setattr(main, "commands", lambda: ctl.commands)
    monkeypatch.setattr(main, "_LINKED_CODES", {})
    return ctl


def _complete(**kw):
    return asyncio.run(main.complete_link(SID, main.LinkBody(zone="Z", link_code="code", **kw)))


def test_a_first_account_goes_on_the_speakers(house):
    assert _complete()["registered"] is True
    assert house.commands.calls == [("add_oauth_account", SID, "new")]
    assert house.service_tokens[(HH, SID, "")]["token"] == "new"


def test_a_second_account_goes_on_the_speakers_too(house):
    house.accounts = [_account("1", "Sam")]
    house.login["nickname"] = "Alex"
    assert _complete()["linked"] is True
    assert house.commands.calls == [("add_oauth_account", SID, "new")]
    # Its number is not known yet; the account already there is noted, so the new one can be told from it.
    assert house.service_tokens[(HH, SID, "")]["seen_accounts"] == ["1"]
    house.accounts.append(_account("2", "Alex"))
    assert house._own_login(HH, SID, "2")["token"] == "new"
    assert (HH, SID, "2") in house.service_tokens


@pytest.mark.parametrize("named", [{"account_id": "1"}, {}])
def test_signing_in_to_an_account_already_there_adds_nothing(house, named):
    house.accounts = [_account("1", "Sam")]
    house.login["nickname"] = "Sam"
    assert _complete(**named)["registered"] is True
    assert house.commands.calls == []
    assert house.service_tokens[(HH, SID, "1")]["token"] == "new"


@pytest.mark.parametrize("already", [[], ["1"]])
def test_an_account_the_speakers_refuse_is_said_and_not_kept(house, already):
    house.accounts = [_account(serial) for serial in already]
    house.commands = _Commands(refuses=True)
    with pytest.raises(HTTPException) as refused:
        _complete()
    assert refused.value.detail["error"] == "speakers_refused"
    assert house.service_tokens == {} and not house.linked_services.get(HH)


def test_an_anonymous_service_the_speakers_refuse_is_not_kept(house):
    house.service.auth = "Anonymous"
    house.commands = _Commands(refuses=True)
    with pytest.raises(HTTPException) as refused:
        asyncio.run(main.link_service(SID, main.LinkBody(zone="Z")))
    assert refused.value.detail["error"] == "speakers_refused" and not house.linked_services.get(HH)


def test_reauthorizing_the_only_account_renews_it_in_place(house):
    house.accounts = [_account("1")]
    assert _complete(reauthorize=True)["replaced"] is True
    assert house.commands.calls == [("replace_oauth_account", "SA_1", "new")]
    assert house.service_tokens[(HH, SID, "1")]["system_udn"] == "SA_1"


def test_removing_from_sonos_drops_sonoras_login_whatever_was_asked(house):
    house.accounts = [_account("1")]
    house.remember_service_token(HH, SID, "t", "k", "1")
    answer = asyncio.run(main.remove_service(SID, main.RemoveBody(
        zone="Z", account_id="1", from_sonora=False, from_system=True)))
    assert answer["household_removed"] and answer["from_sonora"]
    assert house.service_tokens == {}


def test_a_service_with_no_sign_in_is_removed_by_its_type(house):
    """An S2 system gives it a serial number, and it still has no logon string to name it by."""
    house.service.auth = "Anonymous"
    house.cloud.last_registrations = lambda hid: [SimpleNamespace(
        account_id="51", username="", service_type=SID * 256 + 7, service_id=SID)]
    answer = asyncio.run(main.remove_service(SID, main.RemoveBody(
        zone="Z", account_id="51", from_sonora=True, from_system=True)))
    assert answer["household_removed"]
    assert house.commands.calls == [("remove_account", SID, "")]


def test_an_account_whose_logon_is_not_known_is_left_alone(house):
    """By its type alone the speakers would take off another account of the service."""
    house.cloud.last_registrations = lambda hid: [SimpleNamespace(
        account_id="51", username="", service_type=SID * 256 + 7, service_id=SID)]
    with pytest.raises(HTTPException) as refused:
        asyncio.run(main.remove_service(SID, main.RemoveBody(zone="Z", account_id="51", from_system=True)))
    assert refused.value.status_code == 409
    assert house.commands.calls == []


def test_a_login_that_is_no_listed_accounts_is_not_used_for_one(house):
    house.accounts = [_account("1")]
    house.remember_service_token(HH, SID, "extra", "k", "", standalone=True, seen_accounts=["1"])
    assert house._own_login(HH, SID) is None
    house.service_tokens[(HH, SID, "1")] = {"token": "theirs", "key": "k"}
    assert house._own_login(HH, SID)["token"] == "theirs"


@pytest.fixture
def listing(house, monkeypatch):
    """The services list of a household whose speakers have one ServiceX account."""
    row = {"id": SID, "name": "ServiceX", "auth": "DeviceLink", "initials": "S"}
    listed = SimpleNamespace(id=SID, name="ServiceX", auth="DeviceLink", manifest_uri="", in_use=True, ended=False,
                             as_dict=lambda: dict(row))
    directory = SimpleNamespace(services=[listed], in_use=[listed], by_id=lambda sid: listed if sid == SID else None)
    household = SimpleNamespace(id=HH, cloud_id="c", generation="S1")

    async def given(*_, **__):
        return directory

    async def works(*_):
        return True

    house.accounts = [_account("1", "Sam")]
    house.ordered_households = lambda: [household]
    house.service_directory, house.system_login_works = given, works
    house.recently_removed, house.tunein_listed = lambda hid: set(), works
    monkeypatch.setattr(main, "controller", lambda: house)

    def rows():
        households = asyncio.run(main.services())["households"]
        return [(e["id"], e.get("nickname"), e["on_system"]) for e in households[0]["in_use"]]

    return rows


def test_the_list_is_the_speakers_accounts_and_no_others(house, listing):
    house.remember_service_token(HH, SID, "extra", "k", "", standalone=True, seen_accounts=["1"])
    old = time.time() - 9999
    house.linked_services[HH] = {
        77: {"id": 77, "name": "Only Sonora's", "sonora_only": True, "added_at": old},
        78: {"id": 78, "name": "Gone from the speakers", "sonora_only": False, "added_at": old}}
    assert listing() == [(SID, "Sam", True)]
    # What it leaves out is not thrown away.
    assert (HH, SID, "") in house.service_tokens and 77 in house.linked_services[HH]


@pytest.mark.parametrize("auth", ["DeviceLink", "AppLink"])
@pytest.mark.parametrize("refusal", [SmapiError("ServiceX", "HTTP 403", ""), {}])
def test_a_service_is_asked_for_a_sign_in_only_once_it_is_picked(house, listing, auth, refusal):
    """One that will not begin one (SoundCloud), or gives nowhere to sign in at (Apple Music), is
    then said to need the Sonos app. The list itself asks no service anything."""
    asked = []

    async def begin(**kw):
        asked.append(kw["service_name"])
        if isinstance(refusal, Exception):
            raise refusal
        return refusal

    house.service.auth = auth
    house.smapi = SimpleNamespace(get_device_link_code=begin, get_app_link=begin, get_metadata=begin)
    listing()
    assert asked == []
    answer = asyncio.run(main.link_service(SID, main.LinkBody(zone="Z")))
    assert asked == ["ServiceX"]
    assert (answer["linked"], answer["method"], answer["service"]) == (False, "app", "ServiceX")


def test_a_service_added_a_moment_ago_shows_before_the_speakers_list_it(house, listing):
    house.remember_linked_service(HH, 79, {"id": 79, "name": "Just added", "nickname": "", "sonora_only": False})
    assert (79, "", True) in listing()
