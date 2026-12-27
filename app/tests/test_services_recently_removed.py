"""A service removed through Sonora stays off the service list while the
household's own lists catch up."""

from backend.main import _drop_recently_removed


def row(sid, account=""):
    return {"id": sid, "account_id": account}


def test_the_removed_account_is_dropped():
    kept = _drop_recently_removed([row(204, "65"), row(12, "3")], {(204, "65")})
    assert kept == [row(12, "3")]


def test_a_row_left_without_its_account_is_dropped():
    # The speakers no longer hold the account, but the service probe still
    # lists the service, so its row carries no account.
    kept = _drop_recently_removed([row(204), row(12, "3")], {(204, "65")})
    assert kept == [row(12, "3")]


def test_another_account_of_the_same_service_stays():
    kept = _drop_recently_removed([row(204, "65"), row(204, "70")], {(204, "65")})
    assert kept == [row(204, "70")]


def test_a_removed_anonymous_service_is_dropped():
    assert _drop_recently_removed([row(254), row(12, "3")], {(254, "")}) == [row(12, "3")]


def test_nothing_removed_keeps_every_row():
    rows = [row(204), row(12, "3")]
    assert _drop_recently_removed(rows, set()) == rows


def test_a_service_removed_whole_takes_every_row_of_it():
    """A removal that named no account, while the cloud still lists the service with its serial."""
    assert _drop_recently_removed([row(336, "51"), row(12, "3")], {(336, "")}) == [row(12, "3")]
