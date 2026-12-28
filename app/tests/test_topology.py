"""Collapsing players into rooms, including the moments a pair is forming."""

from backend.sonos.models import Player
from backend.sonos.models import zones_from_players


def _player(uuid, name, **kw):
    return Player(uuid=uuid, name=name, host=f"192.168.1.{uuid[-2:]}", **kw)


def test_settled_pair_is_one_room():
    left = _player("RINCON_A1", "Workshop", channel_map="RINCON_A1:LF,LF;RINCON_B2:RF,RF")
    right = _player("RINCON_B2", "Workshop", invisible=True,
                    channel_map="RINCON_A1:LF,LF;RINCON_B2:RF,RF")
    zones = zones_from_players([left, right])
    assert list(zones) == ["RINCON_A1"]
    assert [p.uuid for p in zones["RINCON_A1"].players] == ["RINCON_A1", "RINCON_B2"]


def test_pair_whose_visible_unit_is_the_right_channel_keeps_it_visible():
    # Both units carry the full channel map. The hidden one must not claim
    # the visible one back, or both end up hidden and the left channel wins
    # the tie, putting the room's commands on a unit that refuses them.
    left = _player("RINCON_A1", "Office", invisible=True,
                   channel_map="RINCON_B2:RF,RF;RINCON_A1:LF,LF")
    right = _player("RINCON_B2", "Office",
                    channel_map="RINCON_B2:RF,RF;RINCON_A1:LF,LF")
    zones = zones_from_players([left, right])
    assert list(zones) == ["RINCON_B2"]
    assert zones["RINCON_B2"].primary.uuid == "RINCON_B2"


def test_forming_pair_hides_the_claimed_unit_at_once():
    # Right after "Create stereo pair": the coordinator already names both
    # units in its channel map, the other still has its old room name and is
    # not yet flagged invisible.
    left = _player("RINCON_A1", "Workshop", channel_map="RINCON_A1:LF,LF;RINCON_B2:RF,RF")
    right = _player("RINCON_B2", "Workshop 2")
    zones = zones_from_players([left, right])
    assert list(zones) == ["RINCON_A1"], "Workshop 2 must not appear as its own room"
    zone = zones["RINCON_A1"]
    assert zone.name == "Workshop"
    assert right.invisible is True
    assert [p.uuid for p in zone.players] == ["RINCON_A1", "RINCON_B2"]


def test_unrelated_rooms_stay_separate():
    a = _player("RINCON_A1", "Pantry")
    b = _player("RINCON_B2", "Terrace")
    assert sorted(zones_from_players([a, b])) == ["RINCON_A1", "RINCON_B2"]


def test_two_rooms_with_one_name_stay_two_rooms():
    """Two rooms renamed "Den" were folded into one, so both rooms' cards
    drew the same room and both showed as the one selected."""
    a = _player("RINCON_A1", "Den")
    b = _player("RINCON_B2", "Den")
    zones = zones_from_players([a, b])
    assert sorted(zones) == ["RINCON_A1", "RINCON_B2"]
    assert [p.uuid for p in zones["RINCON_A1"].players] == ["RINCON_A1"]
    assert [p.uuid for p in zones["RINCON_B2"].players] == ["RINCON_B2"]


def test_a_pair_beside_a_room_of_the_same_name():
    left = _player("RINCON_A1", "Den", channel_map="RINCON_A1:LF,LF;RINCON_B2:RF,RF")
    right = _player("RINCON_B2", "Den", invisible=True, channel_map="RINCON_A1:LF,LF;RINCON_B2:RF,RF")
    other = _player("RINCON_C3", "Den")
    zones = zones_from_players([left, right, other])
    assert sorted(zones) == ["RINCON_A1", "RINCON_C3"]
    assert [p.uuid for p in zones["RINCON_A1"].players] == ["RINCON_A1", "RINCON_B2"]
    assert [p.uuid for p in zones["RINCON_C3"].players] == ["RINCON_C3"]


def test_a_hidden_unit_no_map_claims_joins_its_room_by_name():
    sat = _player("RINCON_B2", "Lounge", invisible=True)
    bar = _player("RINCON_A1", "Lounge")
    zones = zones_from_players([sat, bar])
    assert list(zones) == ["RINCON_A1"]
    assert [p.uuid for p in zones["RINCON_A1"].players] == ["RINCON_A1", "RINCON_B2"]


# --- a slow speaker is not an absent one -------------------------------------


def test_a_slow_description_does_not_mark_a_player_offline():
    """A Play:5 answered in 5.5s against a 6s timeout.

    Every refresh that caught it on the wrong side of that marked a speaker
    offline while it was audibly playing, which took its model, its software
    version, its place in diagnostics and its rooms in the group pickers.
    """
    import asyncio

    from backend.sonos import discovery
    from backend.sonos.models import Player

    asked: list[float] = []

    async def slow_then_fine(session, host, *, timeout=6.0):
        asked.append(timeout)
        if len(asked) == 1:
            raise TimeoutError("too slow on the first ask")
        return {"model": "Sonos Play:5", "display_version": "11.16.1"}

    reader = discovery.HouseholdRegistry.__new__(discovery.HouseholdRegistry)
    reader._session = None
    player = Player(uuid="RINCON_X", name="Terrace", host="192.168.0.107")

    original = discovery.fetch_device_description
    discovery.fetch_device_description = slow_then_fine
    try:
        asyncio.run(reader._enrich({player.uuid: player}))
    finally:
        discovery.fetch_device_description = original

    assert player.online is True
    assert player.model == "Sonos Play:5"
    assert asked == [6.0, discovery.SLOW_DESCRIPTION_TIMEOUT], asked


def test_a_listed_speaker_that_answers_neither_time_stays_online():
    """A wireless speaker on a weak link timed out its description while the
    household's topology still listed it and it played; the Sonos apps showed
    it online and Sonora called it offline."""
    import asyncio

    from backend.sonos import discovery
    from backend.sonos.models import Household, Player

    async def never(session, host, *, timeout=6.0):
        raise TimeoutError("gone")

    class Soap:
        silent: list[str] = []

        def mark_silent(self, host):
            self.silent.append(host)

    reader = discovery.HouseholdRegistry.__new__(discovery.HouseholdRegistry)
    reader._session = None
    reader._soap = Soap()
    last = Player(uuid="RINCON_Y", name="Shed", host="192.168.0.110",
                  model="Sonos Play:1", serial="00-0E-58-AA-BB-CC:1", display_version="11.16.1")
    reader.households = {"HH": Household(id="HH", players={last.uuid: last}, zones={}, groups={},
                                         control_id="", vanished=[])}
    player = Player(uuid="RINCON_Y", name="Shed", host="192.168.0.110", software_version="57.23-74170")

    original = discovery.fetch_device_description
    discovery.fetch_device_description = never
    try:
        asyncio.run(reader._enrich({player.uuid: player}))
    finally:
        discovery.fetch_device_description = original

    assert player.online is True
    assert (player.model, player.serial, player.display_version) == (
        "Sonos Play:1", "00-0E-58-AA-BB-CC:1", "11.16.1")
    assert player.software_version == "57.23-74170"
    assert reader._soap.silent == ["192.168.0.110"]


# --- a stale speaker is outvoted ---------------------------------------------


def _registry_with_views(views):
    """A registry whose players each describe the household their own way."""
    from backend.sonos.discovery import HouseholdRegistry
    from backend.sonos.models import Household

    class Soap:
        def is_silent(self, host):
            return False

    registry = HouseholdRegistry(Soap(), session=None)
    loaded: list[str] = []

    async def shape(host):
        return views[host]

    async def load_from(host):
        loaded.append(host)
        return Household(id="HH", players={}, zones={}, groups={}, control_id="", vanished=[])

    registry._shape = shape
    registry.load_from = load_from
    players = {h: _player(f"RINCON_{i:02d}", h) for i, h in enumerate(views)}
    for host, player in players.items():
        player.host = host
        player.online = True
    first = Household(id="HH", players={p.uuid: p for p in players.values()}, zones={}, groups={},
                      control_id="", vanished=[])
    return registry, first, loaded


def test_a_stale_first_answer_is_outvoted():
    """A speaker back from half a minute off the network still had a
    grouped room missing; the other speakers had it grouped."""
    import asyncio

    grouped = (frozenset({("T", frozenset({"T", "O"}))}), 3)
    stale = (frozenset({("T", frozenset({"T"}))}), 2)
    registry, first, loaded = _registry_with_views({"mb": stale, "tr": grouped, "of": grouped})
    asyncio.run(registry._second_opinion(first, "mb"))
    assert loaded == ["tr"], "the picture must come from a speaker that agrees with another"


def test_two_views_that_agree_cost_no_reload():
    import asyncio

    same = (frozenset({("T", frozenset({"T", "O"}))}), 3)
    registry, first, loaded = _registry_with_views({"tr": same, "of": same, "po": same})
    assert asyncio.run(registry._second_opinion(first, "tr")) is first
    assert loaded == []


def test_topology_events_during_a_refresh_bring_another():
    """A coordinator hand-off whose events landed while a slow refresh was
    reading the topology left Sonora showing the old group."""
    import asyncio

    from backend.sonos.controller import SonosController
    from backend.sonos.events import Event

    ctl = SonosController.__new__(SonosController)
    ctl._retopology = None
    ctl._retopology_again = False
    ctl._topology_said = {}
    ctl._service_blob = {}
    ctl._service_list_said = {}
    calls: list[int] = []

    async def refresh():
        calls.append(1)
        if len(calls) == 1:
            # The rest of the burst arrives while this one is still reading.
            await ctl._on_topology_event(Event(host="h", service="ZoneGroupTopology", properties={"ZoneGroupID": "2"}, seq=0))
            await ctl._on_topology_event(Event(host="h", service="ZoneGroupTopology", properties={"ZoneGroupID": "3"}, seq=7))

    ctl.refresh = refresh

    async def run():
        await ctl._on_topology_event(Event(host="h", service="ZoneGroupTopology", properties={"ZoneGroupID": "1"}))
        await ctl._retopology

    asyncio.run(run())
    assert len(calls) == 2


def test_a_speaker_already_down_is_asked_once():
    """Twenty-six seconds a refresh for a speaker known to be gone held every
    grouping change back that long."""
    import asyncio

    from backend.sonos import discovery
    from backend.sonos.models import Player

    asked: list[float] = []

    async def never(session, host, *, timeout=6.0):
        asked.append(timeout)
        raise TimeoutError("gone")

    reader = discovery.HouseholdRegistry.__new__(discovery.HouseholdRegistry)
    reader._session = None
    player = Player(uuid="RINCON_Y", name="Main Bedroom", host="192.168.0.106")

    original = discovery.fetch_device_description
    discovery.fetch_device_description = never
    try:
        asyncio.run(reader._enrich({player.uuid: player}))
        assert asked == [6.0, discovery.SLOW_DESCRIPTION_TIMEOUT]
        asked.clear()
        asyncio.run(reader._enrich({player.uuid: player}))
    finally:
        discovery.fetch_device_description = original

    assert asked == [6.0]
    assert player.online is True


def test_the_first_look_does_not_wait_out_a_slow_speaker():
    """At start-up the long second ask is left to the look that follows, so
    the rooms that answered are not held twenty seconds for one that did not."""
    import asyncio

    from backend.sonos import discovery
    from backend.sonos.models import Player

    asked: list[float] = []

    async def never(session, host, *, timeout=6.0):
        asked.append(timeout)
        raise TimeoutError("gone")

    reader = discovery.HouseholdRegistry.__new__(discovery.HouseholdRegistry)
    reader._session = None
    reader.patient = False
    player = Player(uuid="RINCON_Y", name="Main Bedroom", host="192.168.0.106")

    original = discovery.fetch_device_description
    discovery.fetch_device_description = never
    try:
        asyncio.run(reader._enrich({player.uuid: player}))
        assert asked == [6.0]
        assert reader.hurried == {player.host}
        assert player.online is True
        # Not noted as down, so the next look gives it the patient retry.
        asked.clear()
        reader.patient = True
        asyncio.run(reader._enrich({player.uuid: player}))
    finally:
        discovery.fetch_device_description = original

    assert asked == [6.0, discovery.SLOW_DESCRIPTION_TIMEOUT]


def test_a_fresh_subscription_during_a_refresh_brings_none():
    """Each refresh subscribes again, and each new subscription opens with
    the state as it stands (SEQ 0). Taking those for changes kept Sonora
    refreshing without end."""
    import asyncio

    from backend.sonos.controller import SonosController
    from backend.sonos.events import Event

    ctl = SonosController.__new__(SonosController)
    ctl._retopology = None
    ctl._retopology_again = False
    ctl._topology_said = {}
    ctl._service_blob = {}
    ctl._service_list_said = {}
    calls: list[int] = []

    async def refresh():
        calls.append(1)
        await ctl._on_topology_event(Event(host="h", service="ZoneGroupTopology", properties={"ZoneGroupID": "2"}, seq=0))

    ctl.refresh = refresh

    async def run():
        await ctl._on_topology_event(Event(host="h", service="ZoneGroupTopology", properties={"ZoneGroupID": "1"}, seq=3))
        await ctl._retopology

    asyncio.run(run())
    assert len(calls) == 1


def _zgs(groups):
    """A ZoneGroupState document: groups as (coordinator, [(uuid, name)])."""
    body = "".join(
        f'<ZoneGroup Coordinator="{c}" ID="{c}:1">'
        + "".join(f'<ZoneGroupMember UUID="{u}" Location="http://192.168.1.{u[-2:]}:1400/xml/device_description.xml" ZoneName="{n}"/>'
                  for u, n in members)
        + "</ZoneGroup>"
        for c, members in groups)
    return f"<ZoneGroupState><ZoneGroups>{body}</ZoneGroups></ZoneGroupState>"


def _controller_with(households):
    import asyncio  # noqa: F401

    from backend.sonos.controller import SonosController

    ctl = SonosController.__new__(SonosController)
    registry = type("R", (), {"households": households})()
    ctl.registry = registry
    ctl._last_sent = {}
    ctl._last_evented_topology = None
    sent: list[dict] = []
    ctl._rebuild_zones = lambda hh: None
    ctl.snapshot = lambda: {}

    async def broadcast(message):
        sent.append(message)

    ctl._broadcast = broadcast
    return ctl, sent


def test_an_evented_regroup_applies_at_once():
    """The Windows app shows one room joining another as the speakers
    announce it; Sonora waited on a ten-second rediscovery."""
    import asyncio

    from backend.sonos.models import Household, zones_from_players
    from backend.sonos.topology import parse_zone_group_state, remap_groups

    apart = _zgs([("RINCON_A1", [("RINCON_A1", "Lab")]), ("RINCON_B2", [("RINCON_B2", "Workshop")])])
    players, groups, _ = parse_zone_group_state(apart)
    zones = zones_from_players(players.values())
    household = Household(id="HH", players=players, zones=zones, groups=remap_groups(groups, zones, players))
    ctl, sent = _controller_with({"HH": household})

    together = _zgs([("RINCON_A1", [("RINCON_A1", "Lab"), ("RINCON_B2", "Workshop")])])
    assert asyncio.run(ctl._apply_topology("192.168.1.A1", together)) is True
    assert [sorted(g.zone_uuids) for g in household.groups.values()] == [["RINCON_A1", "RINCON_B2"]]
    assert sent and sent[0]["type"] == "snapshot"


def test_an_evented_state_naming_a_new_player_waits_for_discovery():
    import asyncio

    from backend.sonos.models import Household, zones_from_players
    from backend.sonos.topology import parse_zone_group_state, remap_groups

    one = _zgs([("RINCON_A1", [("RINCON_A1", "Lab")])])
    players, groups, _ = parse_zone_group_state(one)
    zones = zones_from_players(players.values())
    household = Household(id="HH", players=players, zones=zones, groups=remap_groups(groups, zones, players))
    ctl, sent = _controller_with({"HH": household})

    more = _zgs([("RINCON_A1", [("RINCON_A1", "Lab"), ("RINCON_C3", "Den")])])
    assert asyncio.run(ctl._apply_topology("192.168.1.A1", more)) is False
    assert sent == []


def test_an_evented_new_room_icon_waits_for_the_refresh():
    """A room given a new icon kept its old one in the 2018 Windows theme
    until the page was reloaded: the event was taken for a regroup that
    changed nothing, so the refresh that reads the icon never ran."""
    import asyncio

    from backend.sonos.models import Household, zones_from_players
    from backend.sonos.topology import parse_zone_group_state, remap_groups

    before = _zgs([("RINCON_A1", [("RINCON_A1", "Lab")])])
    players, groups, _ = parse_zone_group_state(before)
    zones = zones_from_players(players.values())
    household = Household(id="HH", players=players, zones=zones, groups=remap_groups(groups, zones, players))
    ctl, sent = _controller_with({"HH": household})

    after = before.replace('ZoneName="Lab"', 'ZoneName="Lab" Icon="x-rincon-roomicon:office"')
    assert asyncio.run(ctl._apply_topology("192.168.1.A1", after)) is False
    assert sent == []


def test_a_rebuild_keeps_the_television_input_the_cloud_named():
    """The cloud names a soundbar's input only when it changes; a rebuild
    that dropped it left a soundbar on HDMI showing a bare
    "TV"."""
    from backend.sonos.controller import SonosController
    from backend.sonos.models import Household, zones_from_players
    from backend.sonos.topology import parse_zone_group_state, remap_groups

    players, groups, _ = parse_zone_group_state(_zgs([("RINCON_A1", [("RINCON_A1", "Sunroom")])]))
    zones = zones_from_players(players.values())
    household = Household(id="HH", players=players, zones=zones, groups=remap_groups(groups, zones, players))
    ctl = SonosController.__new__(SonosController)
    ctl.zones = {}
    ctl._muse_status = {}
    ctl._rebuild_zones({"HH": household})
    first = ctl.zones["RINCON_A1"]
    first.ht_input, first.ht_signal, first.ht_audio_in = "HDMI", "Dolby MAT", 84934718
    ctl._rebuild_zones({"HH": household})
    again = ctl.zones["RINCON_A1"]
    assert again is not first
    assert (again.ht_input, again.ht_signal, again.ht_audio_in) == ("HDMI", "Dolby MAT", 84934718)


def test_a_soundbar_on_tv_reports_its_format_code():
    """HTAudioIn travels with the transport so every theme can name the
    format (lib/tvFormat.js); off the TV input it is not sent."""
    from backend.sonos.controller import ZoneState

    state = ZoneState(uuid="RINCON_A1", name="Sunroom", host="192.168.1.57")
    state.ht_audio_in = 84934718
    state.transport.track_uri = "x-sonos-htastream:RINCON_A1:spdif"
    assert state.as_dict()["transport"]["tv_format_code"] == 84934718
    state.transport.track_uri = "x-sonos-spotify:spotify:track:1"
    assert state.as_dict()["transport"]["tv_format_code"] is None


def test_every_tv_format_code_has_a_name():
    import pathlib
    import re

    root = pathlib.Path(__file__).resolve().parent.parent / "frontend" / "src"
    table = (root / "lib" / "tvFormat.js").read_text()
    codes = re.findall(r"\d+", table[table.index("TV_FORMAT_CODES = ["):table.index("]")])
    english = (root / "i18n" / "en-US.js").read_text()
    assert len(codes) == 24
    for code in codes:
        assert f"'tvFormat.{code}':" in english, code


def test_a_listed_speaker_unread_since_start_up_keeps_its_remembered_model():
    from backend.sonos.controller import SonosController
    from backend.sonos.models import Household, Player

    ctl = SonosController.__new__(SonosController)
    ctl._known = {"RINCON_Y": {"model": "Sonos Play:1", "model_number": "S1", "serial": "00-0E-58-AA-BB-CC:1"}}
    player = Player(uuid="RINCON_Y", name="Shed", host="192.168.0.110")
    ctl._fill_from_known({"HH": Household(id="HH", players={player.uuid: player}, zones={}, groups={},
                                          control_id="", vanished=[])})
    assert (player.model, player.model_number, player.serial) == ("Sonos Play:1", "S1", "00-0E-58-AA-BB-CC:1")


# --- one missed household-id answer does not make a second system --------------


def _registry_for_discovery(answers):
    """A registry whose SSDP round finds the hosts in ``answers`` and whose
    topology asks return those households."""
    from backend.sonos import discovery
    from backend.sonos.discovery import HouseholdRegistry

    registry = HouseholdRegistry(soap=None, session=None)

    async def load_from(host):
        return answers[host]()

    async def second_opinion(household, host):
        return household

    registry.load_from = load_from
    registry._second_opinion = second_opinion
    return registry, discovery


def _household(hid, *uuids):
    from backend.sonos.models import Household

    players = {u: _player(u, u) for u in uuids}
    return Household(id=hid, players=players, zones={}, groups={}, control_id="", vanished=[])


def test_a_stand_in_household_is_dropped_once_its_players_are_claimed(monkeypatch):
    import asyncio

    registry, discovery = _registry_for_discovery({"192.168.1.11": lambda: _household("Sonos_A", "RINCON_11", "RINCON_12")})
    registry.households = {
        "Sonos_A": _household("Sonos_A", "RINCON_11", "RINCON_12"),
        "unknown-192.168.1.12": _household("unknown-192.168.1.12", "RINCON_11", "RINCON_12"),
    }

    async def ssdp(timeout):
        return ["192.168.1.11"]

    monkeypatch.setattr(discovery, "ssdp_search", ssdp)
    assert list(asyncio.run(registry.discover())) == ["Sonos_A"]


def test_a_missed_household_id_keeps_the_known_one():
    from backend.sonos.discovery import HouseholdRegistry

    registry = HouseholdRegistry(soap=None, session=None)
    registry.households = {"Sonos_A": _household("Sonos_A", "RINCON_11", "RINCON_12"),
                           "Sonos_B": _household("Sonos_B", "RINCON_21")}
    assert registry._known_household({"RINCON_12": None}) == "Sonos_A"
    assert registry._known_household({"RINCON_99": None}) == ""


def test_a_new_room_icon_shows_with_the_new_name():
    """Renamed with a new icon, a room showed its new name at once and its
    new icon several seconds later: the icon waited on the topology refresh,
    though the speaker's DeviceProperties event carries it beside the name."""
    import asyncio
    from types import SimpleNamespace

    from backend.sonos.models import Household, zones_from_players
    from backend.sonos.topology import parse_zone_group_state, remap_groups

    before = _zgs([("RINCON_A1", [("RINCON_A1", "Lab")])])
    players, groups, _ = parse_zone_group_state(before)
    zones = zones_from_players(players.values())
    household = Household(id="HH", players=players, zones=zones, groups=remap_groups(groups, zones, players))
    ctl, sent = _controller_with({"HH": household})
    state = SimpleNamespace(uuid="RINCON_A1", host="192.168.1.A1", name="Lab", room_icon="")
    ctl._zone_for_host = lambda host: state
    published = []

    async def publish(zone):
        published.append((zone.name, zone.room_icon))

    ctl._publish_zone = publish
    event = SimpleNamespace(host="192.168.1.A1", properties={
        "ZoneName": "Den", "Icon": "x-rincon-roomicon:den"})
    asyncio.run(ctl._on_device_properties(event))
    assert published == [("Den", "x-rincon-roomicon:den")]

    # The topology event that follows has nothing left to bring.
    after = before.replace('ZoneName="Lab"', 'ZoneName="Lab" Icon="x-rincon-roomicon:den"')
    assert asyncio.run(ctl._apply_topology("192.168.1.A1", after)) is True


def test_a_speaker_in_no_household_is_not_shown(monkeypatch):
    """A Play:1 factory-reset to move it to S2 answered SSDP and topology
    but had no household id while the app set it up, and was shown as a
    second S2 system until a refresh after the move."""
    import asyncio
    from backend.sonos.discovery import NoHousehold

    def unplaced():
        raise NoHousehold("192.168.1.45")

    registry, discovery = _registry_for_discovery({"192.168.1.11": lambda: _household("Sonos_A", "RINCON_11"),
                                                   "192.168.1.45": unplaced})

    async def ssdp(timeout):
        return ["192.168.1.45", "192.168.1.11"]

    monkeypatch.setattr(discovery, "ssdp_search", ssdp)
    assert list(asyncio.run(registry.discover())) == ["Sonos_A"]


def test_a_stand_in_household_that_answers_nothing_is_dropped(monkeypatch):
    """A real household that misses a round keeps its last picture; a
    stand-in, filed for a speaker that could not say its household, does
    not: the speaker is restarting into one."""
    import asyncio

    def down():
        raise OSError("no route")

    registry, discovery = _registry_for_discovery({"192.168.1.11": lambda: _household("Sonos_A", "RINCON_11"),
                                                   "192.168.1.45": down})
    registry.households = {"Sonos_A": _household("Sonos_A", "RINCON_11"),
                           "unknown-192.168.1.45": _household("unknown-192.168.1.45", "RINCON_45"),
                           "Sonos_B": _household("Sonos_B", "RINCON_21")}
    registry.households["unknown-192.168.1.45"].players["RINCON_45"].host = "192.168.1.45"
    registry.households["Sonos_B"].players["RINCON_21"].host = "192.168.1.21"
    registry.households["Sonos_A"].players["RINCON_11"].host = "192.168.1.11"

    async def ssdp(timeout):
        return ["192.168.1.11"]

    monkeypatch.setattr(discovery, "ssdp_search", ssdp)
    found = asyncio.run(registry.discover())
    assert sorted(found) == ["Sonos_A", "Sonos_B"]       # B kept, the stand-in gone


def test_an_empty_household_id_means_no_household():
    import asyncio
    from types import SimpleNamespace
    from backend.sonos.discovery import HouseholdRegistry

    registry = HouseholdRegistry(soap=None, session=None)

    async def call(host, service, action, args=None, **kw):
        return {"CurrentHouseholdID": ""}

    registry._soap = SimpleNamespace(call=call)
    assert asyncio.run(registry._household_id("192.168.1.45")) == ""


# --- a round nothing answers ----------------------------------------------------------------

def _quiet_network(monkeypatch, discovery, answering):
    """SSDP and DNS-SD find nothing; of the addresses asked directly, those
    in ``answering`` answer as players."""
    import asyncio as _asyncio
    asked = []

    async def ssdp(timeout):
        return {}

    async def probe(session, hosts):
        asked.extend(hosts)
        return [h for h in hosts if h in answering]

    async def no_hosts(*a, **k):
        return []

    monkeypatch.setattr(discovery, "ssdp_search", ssdp)
    monkeypatch.setattr(discovery, "probe_players", probe)
    monkeypatch.setattr(discovery.dnssd, "sonos_hosts", no_hosts)
    return asked


def test_an_empty_ssdp_round_asks_the_known_players_directly(monkeypatch):
    """Speakers idle on Wi-Fi miss multicast behind some access points
    (issue 24: no rooms until a stream woke them); asked at their own
    address they answer."""
    import asyncio
    registry, discovery = _registry_for_discovery({"192.168.1.11": lambda: _household("Sonos_A", "RINCON_11")})
    registry.households = {"Sonos_A": _household("Sonos_A", "RINCON_11")}
    registry.households["Sonos_A"].players["RINCON_11"].host = "192.168.1.11"
    asked = _quiet_network(monkeypatch, discovery, answering={"192.168.1.11"})
    assert list(asyncio.run(registry.discover())) == ["Sonos_A"]
    assert asked == ["192.168.1.11"]


def test_a_round_nothing_answers_keeps_the_rooms(monkeypatch):
    import asyncio
    registry, discovery = _registry_for_discovery({})
    held = _household("Sonos_A", "RINCON_11")
    held.players["RINCON_11"].host = "192.168.1.11"
    registry.households = {"Sonos_A": held}
    _quiet_network(monkeypatch, discovery, answering=set())
    found = asyncio.run(registry.discover())
    assert found is registry.households and list(found) == ["Sonos_A"]


def test_after_a_restart_the_remembered_addresses_are_asked(monkeypatch):
    import asyncio
    registry, discovery = _registry_for_discovery({"192.168.1.45": lambda: _household("Sonos_A", "RINCON_45")})
    registry.known_hosts = ["192.168.1.45", "192.168.1.46"]
    asked = _quiet_network(monkeypatch, discovery, answering={"192.168.1.45"})
    assert list(asyncio.run(registry.discover())) == ["Sonos_A"]
    assert asked == ["192.168.1.45", "192.168.1.46"]
    # With nothing held and nothing answering, there is nothing to keep.
    registry.households = {}
    _quiet_network(monkeypatch, discovery, answering=set())
    assert asyncio.run(registry.discover()) == {}


def test_a_room_listed_in_two_groups_during_a_handover_is_drawn_once():
    # An S1 player's document while the lead passes from the Office to the
    # Living Room: the Office still in the old group, and leading one of its own.
    from backend.sonos.topology import parse_zone_group_state
    xml = _zgs([("RINCON_LR", [("RINCON_LR", "Living Room"), ("RINCON_OF", "Office")]),
                ("RINCON_OF", [("RINCON_OF", "Office")])])
    _, groups, _ = parse_zone_group_state(xml)
    assert {g.coordinator_uuid: g.zone_uuids for g in groups.values()} == {"RINCON_LR": ["RINCON_LR"], "RINCON_OF": ["RINCON_OF"]}
    # A player leading nowhere stays in the last group that names it, and
    # a group left empty goes.
    xml = _zgs([("RINCON_A", [("RINCON_A", "Den"), ("RINCON_B", "Hall")]),
                ("RINCON_C", [("RINCON_C", "Loft"), ("RINCON_B", "Hall")])])
    _, groups, _ = parse_zone_group_state(xml)
    assert {g.coordinator_uuid: g.zone_uuids for g in groups.values()} == {"RINCON_A": ["RINCON_A"], "RINCON_C": ["RINCON_C", "RINCON_B"]}


def test_an_evented_new_address_waits_for_the_refresh():
    """A player the router gave a new address kept its old one here, so its
    room was subscribed at an address nothing answered and froze."""
    import asyncio

    from backend.sonos.models import Household, zones_from_players
    from backend.sonos.topology import parse_zone_group_state, remap_groups

    before = _zgs([("RINCON_A1", [("RINCON_A1", "Lab")])])
    players, groups, _ = parse_zone_group_state(before)
    zones = zones_from_players(players.values())
    household = Household(id="HH", players=players, zones=zones, groups=remap_groups(groups, zones, players))
    ctl, sent = _controller_with({"HH": household})

    after = before.replace("http://192.168.1.A1:1400", "http://192.168.1.77:1400")
    assert asyncio.run(ctl._apply_topology("192.168.1.77", after)) is False
    assert sent == []
