"""Which login a page of a service opens with, when the service has two accounts.

Info & Options opens an album, an artist, and the service's own lists as the
account of the song it was on. Named no account, a service with two of them
answered "not linked in Sonora".
"""

import asyncio
from types import SimpleNamespace

import pytest

from backend import main
from backend.sonos.controller import SonosController
from backend.sonos.services import MusicService, ServiceDirectory
from backend.sonos.smapi import SmapiError, SmapiItem, SmapiPage

HH, SID = "HH", 12


class House:
    """A household with accounts 22 and 43 of one service. ``tokens`` are the logins Sonora holds, by account, and
    ``held`` the accounts whose login the speakers would lend."""

    def __init__(self, monkeypatch, tokens=(), held=(), refuses=()):
        self.asked = []
        household = SimpleNamespace(id=HH, cloud_id="c", generation="S1", zone_uuids=["Z"])
        directory = ServiceDirectory([MusicService(id=SID, name="Music", uri="https://music.example/", auth="AppLink", in_use=True)])

        async def get(value):
            return value

        async def get_metadata(**kw):
            self.asked.append((kw.get("item_id") or kw["term"], kw["token"]))
            if kw["token"] in refuses:
                raise SmapiError("Music", "Client.ItemNotFound", "")
            return SmapiPage(items=[SmapiItem(id="track:1", title="Song 1", item_type="track", can_play=True)], total=1)

        ctl = self.ctl = SonosController.__new__(SonosController)
        ctl._system_login_ok, ctl._renewed, ctl._turned_away = {}, {}, set()
        ctl.service_tokens = {(HH, SID, a): {"token": f"own{a}", "key": "", "standalone": False} for a in tokens}
        ctl.household_accounts = lambda hid: [
            SimpleNamespace(service_id=SID, serial=a, username=f"u{a}", service_type=(SID << 8) + 7,
                            token=f"lent{a}" if a in held else "", key="") for a in ("22", "43")]
        ctl.household_of, ctl.any_host = lambda zone: household, lambda hh: "h"
        ctl.service_directory, ctl.device_serial = lambda hh: get(directory), lambda hh: get("d")
        ctl.account_udn = lambda *a: ""
        ctl.cloud = SimpleNamespace(signed_in=False, last_registrations=lambda cid: [])
        ctl.smapi = SimpleNamespace(get_metadata=get_metadata, search=get_metadata, filters=lambda hid: None)
        ctl.presentation = SimpleNamespace(
            browse_endpoint=lambda uri: get(""), error_message=lambda *a, **k: get(""), display_types=lambda uri: get({}),
            public_home=lambda uri: get(False), search_categories=lambda uri: get([{"id": "tracks", "label": "Songs", "mapped_id": "tracks"}]))
        monkeypatch.setattr(main, "controller", lambda: ctl)
        monkeypatch.setattr(main, "_household_serials", lambda zone: get({}))
        monkeypatch.setattr(main, "_fan_out", lambda message: get(None))

    def page(self, item="album", account=""):
        return asyncio.run(main.browse_service(SID, zone="Z", item=item, index=0, count=100, account=account, art=0, plain=False))

    def open(self, item="album", account=""):
        return self.page(item, account).get("error")


def test_an_album_opens_as_the_account_it_is_named_for(monkeypatch):
    house = House(monkeypatch, tokens=("22", "43"))
    assert house.open(account="43") is None and house.open(account="22") is None
    assert house.asked == [("album", "own43"), ("album", "own22")]


def test_with_two_logins_and_none_named_there_is_no_telling(monkeypatch):
    # What the links came to before they named an account.
    house = House(monkeypatch, tokens=("22", "43"))
    assert house.open()["needs_auth"] and not house.asked


@pytest.mark.parametrize("logins", [{"tokens": ("43",)}, {"held": ("43",)}])
def test_an_album_of_an_account_with_no_login_opens_with_the_other(monkeypatch, logins):
    house = House(monkeypatch, **logins)
    assert house.open(account="22") is None
    assert [token[-2:] for _item, token in house.asked] == ["43"]


def test_the_front_page_of_an_account_with_no_login_says_so(monkeypatch):
    house = House(monkeypatch, tokens=("43",))
    assert house.open("root", account="22")["needs_auth"] and not house.asked


def test_what_the_lent_login_may_not_open_asks_for_the_accounts_own(monkeypatch):
    house = House(monkeypatch, tokens=("43",), refuses=("own43",))
    error = house.open("private", account="22")
    assert error["needs_auth"] and "not linked" in error["message"]
    # Its own login refused, it is what the service says of it.
    assert house.open("private", account="43")["missing"]


def test_nothing_held_is_not_linked(monkeypatch):
    house = House(monkeypatch)
    assert house.open(account="22")["needs_auth"] and not house.asked


@pytest.mark.parametrize("account", ["22", "43"])
def test_songs_are_addressed_to_the_account_they_were_opened_as(monkeypatch, account):
    """Without Sonos' list of the accounts they went out as whichever one a favorite had been saved under,
    which may have left the system since."""
    async def saved(_zone):
        return {SID: "9"}
    house = House(monkeypatch, tokens=("22", "43"))
    monkeypatch.setattr(main, "_household_serials", saved)
    found = asyncio.run(main.search_service(SID, "song", zone="Z", account=account, category="", count=10, index=0))
    for rows in (house.page(account=account)["items"], found["categories"][0]["items"]):
        assert [row["uri"].rsplit("sn=", 1)[1] for row in rows] == [account]
    # One the system does not have is no address, and none named is as it was.
    for other in ("51", ""):
        house.ctl.service_tokens = {(HH, SID, other): {"token": "own", "key": "", "standalone": False}}
        assert house.page(account=other)["items"][0]["uri"].endswith("sn=9")
