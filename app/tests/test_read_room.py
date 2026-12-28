"""One room, read from its speakers when a client asks for it.

A client whose machine has slept holds each room as it was before. Nothing is
sent where nothing has changed, so it could not tell a room that had been read
again from one that had not, and a volume worked out from the old one could be
far too loud. It asks for the room it is about to use, and the answer is that
room as its speakers now have it.
"""

import asyncio
from collections import Counter
from types import SimpleNamespace

import pytest

from backend import main
from backend.sonos.controller import SonosController
from backend.sonos.events import EventListener
from backend.sonos.models import Household
from backend.sonos.soap import SoapFault, SoapResult
from backend.sonos.topology import parse_zone_group_state, rebuild_zones, remap_groups
from tests.test_topology_news import DEN, LOFT, state as grouping

HOSTS = {"192.168.0.10": DEN, "192.168.0.11": LOFT}
ONE, TWO = "x-sonos-http:one.mp3?sid=1", "x-sonos-http:two.mp3?sid=1"
STATION = "x-sonosapi-stream:kexp?sid=254&sn=1"
NEVER = object()


def didl(title):
    return ('<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" '
            'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"><item id="-1" parentID="-1" restricted="true">'
            f'<dc:title>{title}</dc:title><upnp:class>object.item.audioItem.musicTrack</upnp:class></item></DIDL-Lite>')


class House:
    """Two rooms as Sonora holds them, and what their speakers would say."""

    def __init__(self):
        self.ctl = ctl = SonosController.__new__(SonosController)
        self.asked, self.sent, self.looks = [], [], 0
        self.says = {host: {
            "GetZoneGroupState": {"ZoneGroupState": grouping()},
            "GetVolume": {"CurrentVolume": "20"}, "GetMute": {"CurrentMute": "0"},
            "GetGroupVolume": {"CurrentVolume": "20"}, "GetGroupMute": {"CurrentMute": "0"},
            "GetTransportInfo": {"CurrentTransportState": "PLAYING"},
            "GetPositionInfo": {"Track": "1", "TrackURI": ONE, "RelTime": "0:00:07", "TrackMetaData": didl("One")},
            "GetTransportSettings": {"PlayMode": "NORMAL"},
            "GetMediaInfo": {"CurrentURI": f"x-rincon-queue:{uuid}#0"},
            "GetCurrentTransportActions": {"Actions": "Set, Stop, Pause, Play, Next, Previous"},
        } for host, uuid in HOSTS.items()}
        ctl.soap = SimpleNamespace(call=self.call, is_silent=lambda host: False)
        ctl.registry, ctl.events = SimpleNamespace(households={}, _down=set()), EventListener(session=None)
        ctl.zones, ctl._host_to_zone, ctl._muse_status, ctl._service_names = {}, {}, {}, {}
        ctl._asking, ctl._told, ctl._presses, ctl._last_sent = {}, Counter(), {}, {}
        ctl._retopology, ctl._retopology_again, ctl._last_evented_topology = None, False, None
        ctl._debounced_retopology, ctl._broadcast, ctl.snapshot = self.look, self.send, dict
        ctl._track_changed = ctl._audio_changed = ctl._want_podcast_show = ctl._hold_cover = lambda room: None
        ctl._settle_position = ctl._ask_doing = ctl._read_tv_input = self.nothing
        self.take_in(grouping())

    def take_in(self, xml):
        players, groups, _ = parse_zone_group_state(xml)
        zones = rebuild_zones(players)
        self.ctl.registry.households["HH"] = Household(
            id="HH", players=players, zones=zones, groups=remap_groups(groups, zones, players))
        self.ctl._rebuild_zones(self.ctl.registry.households)

    async def look(self):
        self.looks += 1
        await asyncio.sleep(0.01)
        self.take_in(self.says["192.168.0.10"]["GetZoneGroupState"]["ZoneGroupState"])

    async def call(self, host, service, action, args=None, **how):
        assert how == {"retries": 0, "steer": False}, "asked once, and no answer counts against the speaker"
        self.asked.append((HOSTS[host], action))
        said = self.says[host][action]
        if said is NEVER:
            await asyncio.Event().wait()
        if callable(said):
            said = await said()
        if isinstance(said, Exception):
            raise said
        return SoapResult(action, said)

    async def send(self, message):
        self.sent.append(message)

    async def nothing(self, *args, **kwargs):
        return None

    def told(self):
        """The rooms the pages have been sent since the last time."""
        rooms = [message["data"] for message in self.sent if message["type"] == "zone"]
        self.sent.clear()
        return rooms


async def test_the_answer_is_the_room_as_its_speaker_now_has_it(monkeypatch):
    house = House()
    await house.ctl.read_room(DEN)
    house.told()
    house.says["192.168.0.10"] |= {
        "GetVolume": {"CurrentVolume": "55"}, "GetMute": {"CurrentMute": "1"}, "GetGroupVolume": {"CurrentVolume": "55"},
        "GetTransportInfo": {"CurrentTransportState": "PAUSED_PLAYBACK"},
        "GetPositionInfo": {"Track": "2", "TrackURI": TWO, "RelTime": "0:01:00", "TrackMetaData": didl("Two")}}
    monkeypatch.setitem(main.state, "controller", house.ctl)
    room = await main.refresh_zone(DEN)
    assert (room["volume"], room["muted"], room["group_volume"]) == (55, True, 55)
    playing = room["transport"]
    assert (playing["state"], playing["title"], playing["rel_time"]) == ("PAUSED_PLAYBACK", "Two", "0:01:00")
    # The pages have it too, before the answer and in the same form.
    assert [told["uuid"] for told in house.told()] == [DEN]
    assert house.ctl._last_sent[DEN].keys() == room.keys()


async def test_a_room_that_is_as_it_was_is_answered_for_all_the_same():
    house = House()
    first, again = await house.ctl.read_room(DEN), await house.ctl.read_room(DEN)
    # All that is new is when the position was read.
    for room in (first, again):
        assert room["transport"].pop("position_read_at")
        room.pop("position_age", None)
    assert first == again and house.looks == 0
    # And nobody was asked but that room's speaker.
    assert {uuid for uuid, _ in house.asked} == {DEN}


async def test_a_room_grouped_meanwhile_is_read_from_its_new_lead_as_well():
    house = House()
    for host in HOSTS:
        house.says[host]["GetZoneGroupState"] = {"ZoneGroupState": grouping(grouped=True)}
    house.says["192.168.0.11"]["GetVolume"] = {"CurrentVolume": "31"}
    house.says["192.168.0.10"] |= {"GetGroupVolume": {"CurrentVolume": "26"}, "GetGroupMute": {"CurrentMute": "1"}}
    room = await house.ctl.read_room(LOFT)
    assert not room["is_coordinator"] and set(room["group_members"]) == {DEN, LOFT} and room["volume"] == 31
    lead = next(told for told in house.told() if told["uuid"] == DEN)
    assert (lead["group_volume"], lead["group_muted"], lead["transport"]["title"]) == (26, True, "One")
    assert {action for uuid, action in house.asked if uuid == LOFT} == {"GetZoneGroupState", "GetVolume", "GetMute"}
    assert house.looks == 0


@pytest.mark.parametrize("silence", [NEVER, ConnectionError("192.168.0.10 did not answer")])
@pytest.mark.parametrize("action", ["GetZoneGroupState", "GetVolume", "GetGroupMute", "GetMediaInfo"])
async def test_no_answer_in_time_is_said_to_be_that(silence, action):
    house = House()
    house.ctl.ROOM_READ_S = 0.05
    house.says["192.168.0.10"][action] = silence
    with pytest.raises(ConnectionError):
        await house.ctl.read_room(DEN)
    assert house.told() == []
    house.says["192.168.0.10"][action] = House().says["192.168.0.10"][action]
    assert (await house.ctl.read_room(DEN))["volume"] == 20


async def test_a_refusal_leaves_what_was_known():
    house = House()
    house.ctl.zones[DEN].group_volume = 12
    house.says["192.168.0.10"]["GetGroupVolume"] = SoapFault("701", "", "GroupRenderingControl", "GetGroupVolume")
    room = await house.ctl.read_room(DEN)
    assert (room["volume"], room["group_volume"]) == (20, 12)


async def test_a_volume_heard_of_meanwhile_is_the_later_word():
    house = House()

    async def late():
        house.ctl.zones[DEN].volume = 9          # its event came first
        return {"CurrentVolume": "20"}
    house.says["192.168.0.10"]["GetVolume"] = late
    assert (await house.ctl.read_room(DEN))["volume"] == 9


async def test_more_than_a_regrouping_takes_one_look_for_all_who_ask():
    house = House()
    for host in HOSTS:
        house.says[host]["GetZoneGroupState"] = {"ZoneGroupState": grouping(den="Icon=x-rincon-roomicon:office")}
    rooms = await asyncio.gather(house.ctl.read_room(DEN), house.ctl.read_room(DEN), house.ctl.read_room(LOFT))
    assert house.looks == 1 and rooms[0]["room_icon"] == rooms[1]["room_icon"] == "x-rincon-roomicon:office"
    # A room that has gone altogether is not one to answer for.
    for host in HOSTS:
        house.says[host]["GetZoneGroupState"] = {"ZoneGroupState": grouping(gone=True)}
    with pytest.raises(KeyError):
        await house.ctl.read_room(LOFT)


async def test_the_last_source_takes_its_words_with_it():
    house = House()
    transport = house.ctl.zones[DEN].transport
    house.says["192.168.0.10"] |= {
        "GetMediaInfo": {"CurrentURI": STATION, "CurrentURIMetaData": didl("KEXP")},
        "GetPositionInfo": {"TrackURI": STATION, "RelTime": "0:00:00", "TrackMetaData": didl("On air")}}
    await house.ctl.read_room(DEN)
    transport.stream_content, transport.next_title = "The Morning Show", "Not this one"
    await house.ctl.read_room(DEN)
    assert (transport.container_title, transport.stream_content, transport.next_title) == ("KEXP", "The Morning Show", "Not this one")
    house.says["192.168.0.10"] |= {key: House().says["192.168.0.10"][key] for key in ("GetMediaInfo", "GetPositionInfo")}
    await house.ctl.read_room(DEN)
    assert transport.title == "One"
    assert (transport.container_title, transport.stream_content, transport.next_title) == ("", "", "")


async def test_the_answer_comes_before_a_round_of_subscriptions(monkeypatch):
    house, order = House(), []
    monkeypatch.setitem(main.state, "controller", house.ctl)
    house.ctl.events._wanted = {("192.168.0.10", "AVTransport"): None}
    monkeypatch.setattr(house.ctl.events, "subscribe_many", lambda host, services: asyncio.sleep(0, order.append("round")))

    async def late():
        await asyncio.sleep(0.05)
        order.append("room")
        return {"CurrentVolume": "20"}
    house.says["192.168.0.10"]["GetVolume"] = late
    await asyncio.gather(main.refresh_zone(DEN), house.ctl.events._restore_missing())
    assert order == ["room", "round"]
    # A room that cannot be read holds nothing up afterwards.
    house.says["192.168.0.10"]["GetVolume"] = ConnectionError("192.168.0.10 did not answer")
    with pytest.raises(ConnectionError):
        await main.refresh_zone(DEN)
    await asyncio.wait_for(house.ctl.events._restore_missing(), 1)
