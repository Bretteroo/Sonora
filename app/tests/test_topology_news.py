"""What brings a rediscovery of the whole network, and what does not.

Every speaker sends a topology event when a room anywhere in its household
starts to play or goes idle, and each of those had every speaker of every
household found, described, read, and subscribed to again: some 150 times a
day in one house, each time just as a room was starting. An event that changes
nothing Sonora reads from it no longer does. What it says of a room being idle
is held against what is shown for that room instead, which gives away an event
of the room's own that was lost on the way.
"""

import asyncio
from collections import Counter
from types import SimpleNamespace

import pytest

from backend.sonos import controller as module
from backend.sonos.controller import Press, SonosController, ZoneState
from backend.sonos.events import Event
from backend.sonos.models import Household
from backend.sonos.topology import parse_zone_group_state, rebuild_zones, remap_groups

DEN, LOFT = "RINCON_A01400", "RINCON_B01400"


def state(*, den="", loft="", grouped=False, gone=False, den_group="7", den_idle="1", loft_idle="1"):
    def member(uuid, name, host, idle, more):
        attributes = {"BootSeq": "4", "Icon": "x-rincon-roomicon:den", "MoreInfo": "", "HdmiCecAvailable": "0"}
        attributes.update(pair.split("=") for pair in more.split() if pair)
        rest = " ".join(f'{key}="{value}"' for key, value in attributes.items())
        return (f'<ZoneGroupMember UUID="{uuid}" Location="http://{host}:1400/xml/device_description.xml" ZoneName="{name}" '
                f'SoftwareVersion="57.23-71060" WirelessMode="1" IdleState="{idle}" {rest}/>')
    one = member(DEN, "Den", "192.168.0.10", den_idle, den)
    two = "" if gone else member(LOFT, "Loft", "192.168.0.11", loft_idle, loft)
    groups = (f'<ZoneGroup Coordinator="{DEN}" ID="{DEN}:{den_group}">{one}{two if grouped else ""}</ZoneGroup>'
              + (f'<ZoneGroup Coordinator="{LOFT}" ID="{LOFT}:3">{two}</ZoneGroup>' if two and not grouped else ""))
    lost = f'<Device UUID="{LOFT}" ZoneName="Loft" Reason="powered off"/>' if gone else ""
    return f"<ZoneGroupState><ZoneGroups>{groups}</ZoneGroups><VanishedDevices>{lost}</VanishedDevices></ZoneGroupState>"


class House:
    """Two rooms, whose speakers have said how things are."""

    def picture(self, xml):
        players, groups, vanished = parse_zone_group_state(xml)
        zones = rebuild_zones(players)
        self.ctl.registry.households["HH"] = Household(
            id="HH", players=players, zones=zones, groups=remap_groups(groups, zones, players), vanished=vanished)
        return zones

    def __init__(self):
        self.ctl = ctl = SonosController.__new__(SonosController)
        ctl.registry, self.now = SimpleNamespace(households={}, _down=set()), state()
        ctl.zones = {uuid: ZoneState(uuid=uuid, name=zone.name, host=zone.primary.host, is_coordinator=True)
                     for uuid, zone in self.picture(self.now).items()}
        ctl._service_blob, ctl._service_list_said, ctl._update_seen, ctl._topology_said, ctl._idle = {}, {}, {}, {}, {}
        ctl._retopology, ctl._retopology_again, ctl._last_evented_topology = None, False, None
        ctl._asking, ctl._told, ctl._presses, ctl._last_sent, ctl._software_updates = {}, Counter(), {}, {}, {}
        self.looks, self.asked, self.read, self.playing = 0, [], [], {}

        async def look():
            self.looks += 1
            self.picture(self.now)

        async def call(host, service, action, args=None, **kw):
            self.asked.append((host, action))
            return {"CurrentTransportState": self.playing.get(host, "STOPPED")}

        async def read(room):
            self.read.append(room.uuid)
            room.transport.state = self.playing[room.host]

        async def nothing(*args, **kwargs):
            return None
        ctl._debounced_retopology, ctl._refresh_transport = look, read
        ctl.soap = SimpleNamespace(is_silent=lambda host: False, call=call)
        ctl._publish_zone = ctl._settle_position = ctl._broadcast = nothing
        ctl._rebuild_zones = lambda households: None
        ctl.snapshot = dict
        self.seq = {}

    async def says(self, xml=None, host="192.168.0.10", **properties):
        if xml is not None:
            properties["ZoneGroupState"] = self.now = xml
        self.seq[host] = self.seq.get(host, -1) + 1
        await self.ctl._on_topology_event(Event(host, "ZoneGroupTopology", properties, seq=self.seq[host]))
        if self.ctl._retopology is not None:
            await self.ctl._retopology
        while out := [task for task in self.ctl._asking.values() if not task.done()]:
            await asyncio.wait(out)


@pytest.mark.parametrize("then", [
    {"den_idle": "0"},                                          # a room has started
    {"loft": "MoreInfo=BattPct:87"},                            # a battery is a little lower
    {"den": "HdmiCecAvailable=1"},                              # a TV was turned on
    {},                                                         # the same again
])
async def test_what_sonora_does_not_read_brings_no_rediscovery(then):
    house = House()
    await house.says(state())
    await house.says(state(**then))
    assert house.looks == 0


@pytest.mark.parametrize("then", [
    {"grouped": True},
    {"den": "BootSeq=5"},                                       # it has restarted, and forgotten who listens
    {"den": "Icon=x-rincon-roomicon:office"},
    {"gone": True},
    {"den_group": "8"},
])
async def test_what_it_does_read_brings_one(then):
    house = House()
    await house.says(state())
    await house.says(state(**then))
    assert house.looks == 1
    # The other speakers say it too, each for the first time.
    await house.says(state(**then), host="192.168.0.11")
    before = house.looks
    await house.says(state(**then), host="192.168.0.11")
    assert house.looks == before


async def test_an_account_list_or_an_alarm_is_no_reason_to_look_for_speakers():
    house = House()
    await house.says(state(), ThirdPartyMediaServersX="", AlarmRunSequence="1", ZoneGroupID=DEN + ":7")
    await house.says(AlarmRunSequence="2")
    await house.says(ThirdPartyMediaServersX="", AvailableSoftwareUpdate="")
    assert house.looks == 0
    await house.says(ZoneGroupID=DEN + ":8")
    assert house.looks == 1


async def test_a_picture_that_is_not_the_speakers_is_corrected_all_the_same():
    house = House()
    await house.says(state())
    house.ctl.households["HH"].zones[DEN].name = "Study"
    await house.says(state())
    assert house.looks == 1


async def test_a_start_no_event_told_of_is_found_out():
    house = House()
    await house.says(state())
    house.playing["192.168.0.10"] = "PLAYING"
    # Another speaker of the household says so; the room's own event was lost.
    await house.says(state(), host="192.168.0.11")
    await house.says(state(den_idle="0"), host="192.168.0.11")
    assert house.asked == [("192.168.0.10", "GetTransportInfo")] and house.read == [DEN]
    # The rest of them saying the same is nothing more.
    await house.says(state(den_idle="0"))
    assert len(house.asked) == 1
    # And the end of it, the same way.
    house.playing["192.168.0.10"] = "STOPPED"
    await house.says(state(den_idle="1"))
    assert house.read == [DEN, DEN] and house.looks == 0


async def test_a_start_found_out_is_followed_until_it_plays(monkeypatch):
    monkeypatch.setattr(module, "PRESS_ASKED", (0.01, 0.01, 0.01))
    house = House()
    await house.says(state())
    house.playing["192.168.0.10"], told = "TRANSITIONING", []

    async def on_transport(event):
        told.append(event.properties["TransportState"])
    house.ctl._on_transport = on_transport
    asyncio.get_running_loop().call_later(0.015, house.playing.update, {"192.168.0.10": "PLAYING"})
    await house.says(state(den_idle="0"))
    assert house.read == [DEN] and told[-1] == "PLAYING"


async def test_a_room_already_shown_as_it_is_said_to_be_is_not_asked():
    house = House()
    await house.says(state())
    house.ctl.zones[DEN].transport.state = "PLAYING"
    await house.says(state(den_idle="0"))
    assert house.asked == []
    # A member of a group goes by its lead, and a press is followed up by itself.
    house.ctl.zones[LOFT].is_coordinator = False
    await house.says(state(den_idle="0", loft_idle="0"))
    assert house.asked == []
    room, house.playing["192.168.0.10"] = house.ctl.zones[DEN], "STOPPED"
    house.ctl._presses[DEN] = Press("PLAYING", "", "STOPPED", "0:00:00", 0.0, False, False)
    await house.says(state(den_idle="1", loft_idle="0"))
    assert house.read == [] and room.transport.state == "PLAYING"


async def test_the_whole_network_is_looked_at_now_and_then(monkeypatch):
    # By the time of day: the other clock stands still while a machine sleeps.
    now, looks = [10000.0], []
    monkeypatch.setattr(module, "time", lambda: now[0])
    monkeypatch.setattr(module, "monotonic", lambda: 1.0)
    ctl = SonosController.__new__(SonosController)
    ctl.registry, ctl._looked_at = SimpleNamespace(households={"HH": object()}, _down=set()), 10000.0

    async def refresh():
        looks.append(now[0])
        ctl._looked_at = now[0]
    ctl.refresh = refresh
    task = asyncio.create_task(ctl._look_now_and_then(every=0))
    for minutes in range(1, 131):
        now[0] = 10000.0 + minutes * 60
        for _ in range(4):
            await asyncio.sleep(0)
    assert looks == [13600.0, 17200.0]
    # Sooner where a speaker could not be described the last time.
    ctl.registry._down.add("192.168.0.11")
    now[0] = 17200.0 + ctl.LOOK_SOONER_S
    for _ in range(4):
        await asyncio.sleep(0)
    assert looks[2:] == [17200.0 + ctl.LOOK_SOONER_S]
    # A clock set back does not put the next one off.
    now[0] = 5000.0
    for _ in range(4):
        await asyncio.sleep(0)
    assert looks[3:] == [5000.0]
    task.cancel()
