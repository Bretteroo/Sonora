"""A household's account list is news when it says something new, not when its text is.

A player seals the list afresh for each event it sends, so the same accounts
arrive as different text every time. Compared as text, every rescan had every
player reporting a change, and each round cost a read of both households'
service lists from the cloud.
"""

import asyncio
from types import SimpleNamespace

from backend.sonos.controller import SonosController

HOUSEHOLD = SimpleNamespace(id="HH")


def _controller(says):
    """Just what the method reads; ``says`` maps a sealed text to what it opens to."""
    ctl = SimpleNamespace()
    ctl._service_blob = {}
    ctl._service_list_said = {}
    ctl._host_to_zone = {"10.0.0.1": "RINCON_A"}
    ctl.household_of = lambda zone: HOUSEHOLD if zone == "RINCON_A" else None
    ctl._directories = {}
    ctl._directory_reads = {}
    ctl._directory_basis = {}
    ctl._services_refresh = None
    ctl._note_accounts = lambda host, blob: says.get(blob)
    ctl.refreshes = 0

    async def refresh():
        ctl.refreshes += 1
    ctl._debounced_services_refresh = refresh
    return ctl


def _events(ctl, *texts):
    async def go():
        for text in texts:
            await SonosController._note_service_change(ctl, SimpleNamespace(
                host="10.0.0.1", properties={"ThirdPartyMediaServersX": text}))
            await asyncio.sleep(0)
    asyncio.run(go())


ONE = (("SA_RINCON3079_a", "Home", "1"),)
TWO = ONE + (("SA_RINCON51463_b", "", "2"),)


def test_the_same_accounts_in_new_text_are_not_a_change():
    ctl = _controller({"sealed": ONE, "sealed again": ONE, "and again": ONE})
    _events(ctl, "sealed", "sealed again", "and again")
    assert ctl.refreshes == 0
    assert ctl._service_blob["10.0.0.1"] == "and again"


def test_an_account_added_is_a_change():
    ctl = _controller({"sealed": ONE, "sealed again": ONE, "with another": TWO})
    _events(ctl, "sealed", "sealed again", "with another")
    assert ctl.refreshes == 1


def test_an_account_renamed_is_a_change():
    renamed = (("SA_RINCON3079_a", "Away", "1"),)
    ctl = _controller({"sealed": ONE, "renamed": renamed})
    _events(ctl, "sealed", "renamed")
    assert ctl.refreshes == 1


def test_a_list_that_cannot_be_opened_is_judged_by_its_text():
    ctl = _controller({})
    _events(ctl, "sealed", "sealed again")
    assert ctl.refreshes == 1


def test_what_a_list_says_leaves_the_logins_out():
    """A provider rotates a login without the list changing."""
    from backend.sonos import accounts, controller as module

    def account(token):
        return accounts.Account(udn="SA_RINCON3079_a", service_type=3079, username="a",
                                nickname="Home", serial="1", token=token, key="k")

    ctl = SonosController.__new__(SonosController)
    ctl._host_to_zone, ctl.accounts, ctl._accounts_awaited = {"10.0.0.1": "RINCON_A"}, {}, {}
    ctl.household_of = lambda zone: HOUSEHOLD
    held = {"before": [account("one")], "after": [account("two")]}
    real = module.accounts.parse
    module.accounts.parse = lambda blob, household_id: held[blob]
    try:
        before = ctl._note_accounts("10.0.0.1", "before")
        after = ctl._note_accounts("10.0.0.1", "after")
    finally:
        module.accounts.parse = real
    assert before == after == ONE
    assert ctl.accounts["HH"]["SA_RINCON3079_a"].token == "two"
