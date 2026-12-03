"""A sign-in to an account already on the system is that account's, never a
second row for the same person."""
from types import SimpleNamespace

from backend import main
from backend.sonos.accounts import Account

HOUSEHOLD = "Sonos_test"


def _ctl(registrations=(), accounts=()):
    cloud = SimpleNamespace(last_registrations=lambda hid: list(registrations))
    return SimpleNamespace(cloud=cloud, household_accounts=lambda hid: list(accounts))


def _household():
    return SimpleNamespace(id=HOUSEHOLD, cloud_id="cloud")


def _reg(serial, nickname, sid=12):
    return SimpleNamespace(service_id=sid, account_id=serial, nickname=nickname)


def _acct(serial, nickname, sid=12):
    return Account(udn=f"SA_RINCON{sid}_{serial}", service_type=sid * 256 + 7,
                   username=serial, nickname=nickname, serial=serial)


def test_a_sign_in_named_as_an_account_on_the_system_is_that_account():
    ctl = _ctl([_reg("22", "Someone's Spotify"), _reg("43", "listener")])
    assert main._account_named(ctl, _household(), 12, " Listener ") == "43"


def test_the_speakers_own_list_names_it_when_the_cloud_has_none():
    ctl = _ctl(accounts=[_acct("22", "Someone's Spotify"), _acct("43", "listener")])
    assert main._account_named(ctl, _household(), 12, "listener") == "43"


def test_a_name_no_account_has_is_a_new_account():
    ctl = _ctl([_reg("22", "Someone's Spotify")])
    assert main._account_named(ctl, _household(), 12, "listener") == ""


def test_a_name_two_accounts_share_is_not_guessed():
    ctl = _ctl([_reg("22", "listener"), _reg("43", "listener")])
    assert main._account_named(ctl, _household(), 12, "listener") == ""


def test_another_services_account_of_that_name_does_not_count():
    ctl = _ctl([_reg("5", "listener", sid=160)])
    assert main._account_named(ctl, _household(), 12, "listener") == ""


def test_no_name_finds_nothing():
    ctl = _ctl([_reg("43", "")])
    assert main._account_named(ctl, _household(), 12, "") == ""
