"""A service that has closed down: marked as such, never offered for sign-in or
for adding, and its page says what the service's stand-in says.

Sonos points such a service's address at one host and leaves its account on the
speakers (CBC Radio & Music on S1). Its page answers in the reader's language,
in two sentences: the service is no longer available, and please remove it from
your Sonos app. Sonora can remove it too, so its pages show the first sentence
and offer that in place of the second.
"""

import asyncio
from types import SimpleNamespace

import pytest

from backend import main
from backend.sonos.services import MusicService, ServiceDirectory
from backend.sonos.smapi import SmapiError

GONE = "https://reaper.ws.sonos.com/smapi"
SAID = "This service is no longer available. Please remove it from your Sonos app."


def service(sid, name, uri, auth):
    return MusicService(id=sid, name=name, uri=uri, secure_uri=uri, auth=auth, capabilities=513,
                        manifest_uri="m", in_use=True)


CLOSED = service(256, "Closed Radio", GONE, "Anonymous")
CLOSED_LOGIN = service(151, "Closed Music", GONE, "AppLink")
RUNNING = service(12, "Running Music", "https://music.example/smapi", "AppLink")


class House:
    """One household with those three, whose stand-in answers as the real one does."""

    def __init__(self, monkeypatch, said=SAID, fault="Server.ServiceUnknownError", registrations=None):
        self.asked, self.household = [], SimpleNamespace(
            id="HH", cloud_id="c", generation="S1", zone_uuids=["Z"])
        directory = ServiceDirectory([CLOSED, CLOSED_LOGIN, RUNNING])

        async def get(value):
            return value

        async def get_metadata(**kw):
            self.asked.append(kw["service_name"])
            raise SmapiError(kw["service_name"], fault, "This service is no longer available on Sonos")

        async def registered(_):
            return registrations
        self.ctl = SimpleNamespace(
            households={"HH": self.household}, services=SimpleNamespace(),
            household_of=lambda zone: self.household, any_host=lambda hh: "h",
            ordered_households=lambda: [self.household],
            service_directory=lambda hh: get(directory), device_serial=lambda hh: get("d"),
            cloud=SimpleNamespace(signed_in=registrations is not None, registrations=registered,
                                  service_catalog=lambda cid: get({})),
            credentials_for=lambda *a, **k: None, household_accounts=lambda hid: [],
            account_nickname=lambda *a: None, recently_removed=lambda hid: set(),
            tunein_listed=lambda hh: get(True),
            turned_away=lambda *a: False, note_turned_away=lambda *a: False,
            linked_services={}, service_tokens={},
            presentation=SimpleNamespace(browse_endpoint=lambda uri: get(""), public_home=lambda uri: get(False),
                                         error_message=lambda *a, **k: get(said)),
            smapi=SimpleNamespace(get_metadata=get_metadata, filters=lambda hid: None))
        monkeypatch.setattr(main, "controller", lambda: self.ctl)

    def browse(self, sid):
        return asyncio.run(main.browse_service(sid, zone="Z", item="root", index=0, count=100,
                                               account="", art=0, plain=False))

    def listed(self):
        return asyncio.run(main.services(zone=None))["households"][0]


def test_the_address_says_it_has_ended():
    assert CLOSED.ended and CLOSED.as_dict()["ended"]
    assert not RUNNING.ended and not RUNNING.as_dict()["ended"]


def test_its_page_gives_the_services_own_words(monkeypatch):
    page = House(monkeypatch).browse(256)
    assert page["service"]["ended"] and page["error"]["message"] == SAID
    assert page["error"]["ended"] == "This service is no longer available."
    assert not page["error"]["needs_auth"] and page["error"]["from_service"]


@pytest.mark.parametrize("said, first", [
    ("Dieser Dienst ist in Sonos nicht mehr verfügbar. Bitte entfernen Sie diesen Dienst von Ihrem Controller.",
     "Dieser Dienst ist in Sonos nicht mehr verfügbar."),
    ("このサービスは、Sonosで利用できなくなりました。コントローラーから、このサービスを削除してください。",
     "このサービスは、Sonosで利用できなくなりました。"),
    ("Sonos 不再提供此服务。请从您的控制器删除此服务。", "Sonos 不再提供此服务。"),
    ("Version 2.5 has ended! Remove it.", "Version 2.5 has ended!"),
    ("This service is no longer available on Sonos", "This service is no longer available on Sonos"),
])
def test_the_first_sentence_stands_alone_in_any_language(monkeypatch, said, first):
    error = House(monkeypatch, said=said).browse(256)["error"]
    assert (error["message"], error["ended"]) == (said, first)


def test_one_that_had_a_login_is_asked_instead_of_offering_a_sign_in(monkeypatch):
    house = House(monkeypatch)
    page = house.browse(151)
    assert house.asked == ["Closed Music"] and page["error"]["message"] == SAID
    assert not page["error"]["needs_auth"]


def test_its_words_missing_the_faults_own_are_shown_and_never_a_sign_in(monkeypatch):
    for fault in ("Server.ServiceUnknownError", "Client.LoginUnauthorized"):
        page = House(monkeypatch, said="", fault=fault).browse(151)
        assert page["error"]["message"] == page["error"]["ended"] == "This service is no longer available on Sonos"
        assert not page["error"]["needs_auth"]


def test_a_running_service_with_no_login_still_offers_one(monkeypatch):
    house = House(monkeypatch)
    assert house.browse(12)["error"]["needs_auth"] and not house.asked


def test_the_list_marks_it_and_does_not_offer_it_to_add(monkeypatch):
    listed = House(monkeypatch).listed()
    assert {e["id"]: e["ended"] for e in listed["in_use"]} == {256: True, 151: True, 12: False}
    assert [e["id"] for e in listed["available"]] == [12]


def test_it_is_not_offered_for_search(monkeypatch):
    listed = House(monkeypatch).listed()
    assert {e["id"]: e["capabilities"] for e in listed["in_use"]} == {256: 512, 151: 512, 12: 513}


def test_an_account_named_by_the_sign_in_is_marked_too(monkeypatch):
    class Registration(SimpleNamespace):
        def as_dict(self):
            return {"id": self.service_id, "service_id": self.service_id, "name": self.name,
                    "account_id": "3", "nickname": "", "icon": ""}
    regs = [Registration(service_id=151, name="Closed Music", username="u", service_type=1),
            Registration(service_id=12, name="Running Music", username="u", service_type=2)]
    listed = House(monkeypatch, registrations=regs).listed()
    assert {e["id"]: e["ended"] for e in listed["in_use"]} == {256: True, 151: True, 12: False}
