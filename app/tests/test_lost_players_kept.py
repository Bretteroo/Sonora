"""A player missing from its household stays listed as not connected until
three months after it was last seen, as the Sonos apps keep one
(support.sonos.com, "Products missing from the Sonos app"). The household and
the day it was last seen are kept with each player's other facts."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from backend.sonos.controller import SonosController


def _controller(tmp_path, known, households):
    ctl = SonosController.__new__(SonosController)
    ctl.registry = SimpleNamespace(households=households, known_hosts=[])
    ctl._known = known
    ctl._known_path = tmp_path / "known_players.json"
    return ctl


def _household(hid, generation, *uuids):
    players = {u: SimpleNamespace(uuid=u, software_version="97.1-80312") for u in uuids}
    return SimpleNamespace(id=hid, generation=generation, players=players, vanished=[])


def _ago(days):
    return (datetime.now(timezone.utc).date() - timedelta(days=days)).isoformat()


def test_a_missing_player_is_listed_for_ninety_days(tmp_path):
    s2 = _household("H2", "S2", "RINCON_HERE")
    known = {
        "RINCON_HERE": {"name": "Den", "household": "H2", "last_seen": _ago(0)},
        "RINCON_ROAM": {"name": "Roam 2", "model_number": "S54", "household": "H2",
                        "last_seen": _ago(90)},
        "RINCON_OLD": {"name": "Attic", "model_number": "S18", "household": "H2",
                       "last_seen": _ago(91)},
    }
    ctl = _controller(tmp_path, known, {"H2": s2})
    lost = ctl._remembered_lost(s2)
    assert [v["uuid"] for v in lost] == ["RINCON_ROAM"]
    assert lost[0]["model"] == "Roam 2"


def test_a_player_belongs_only_to_its_own_household(tmp_path):
    s1, s2 = _household("H1", "S1"), _household("H2", "S2")
    known = {"RINCON_ONE": {"name": "Office", "model_number": "S1", "household": "H1",
                            "last_seen": _ago(3)}}
    ctl = _controller(tmp_path, known, {"H1": s1, "H2": s2})
    assert [v["uuid"] for v in ctl._remembered_lost(s1)] == ["RINCON_ONE"]
    assert ctl._remembered_lost(s2) == []


def test_an_old_record_joins_the_one_household_it_can_belong_to(tmp_path):
    """Kept before households were stored: an S2-only model can only be the
    S2 household's, and its clock starts on the day it is noticed."""
    s1, s2 = _household("H1", "S1"), _household("H2", "S2")
    known = {"RINCON_ROAM": {"name": "Roam 2", "model_number": "S54"},
             "RINCON_PLAY": {"name": "Kitchen", "model_number": "S1"}}
    ctl = _controller(tmp_path, known, {"H1": s1, "H2": s2})
    assert [v["uuid"] for v in ctl._remembered_lost(s2)] == ["RINCON_ROAM"]
    assert known["RINCON_ROAM"]["household"] == "H2"
    assert known["RINCON_ROAM"]["last_seen"] == datetime.now(timezone.utc).date().isoformat()
    # A Play:1 runs either; with two households it is not clear whose it was.
    assert "household" not in known["RINCON_PLAY"]
    assert ctl._remembered_lost(s1) == []
