"""An alarm sounding in a room, and putting it off.

The speakers say an alarm is sounding with AVTransport's AlarmRunning, name
it with AlarmIDRunning, and say one is waiting out a snooze with
SnoozeRunning. A controller that shows a clock with Snooze and Stop Alarm on
it (the CR200 theme's) reads all three from the room's transport.
"""

import asyncio
from types import SimpleNamespace

from backend.sonos import const
from backend.sonos.controller import Commands, SonosController, ZoneState


def _event(properties):
    ctl = SonosController.__new__(SonosController)
    room = ZoneState(uuid="RINCON_A01400", name="Den", host="192.168.0.10")
    ctl.zones = {room.uuid: room}

    async def nothing(*a, **kw):
        return None

    ctl._zone_for_host = lambda host: room
    for name in ("_note_playback_error", "_broadcast", "_publish_zone", "_note_recently_played", "_follow_sleep_timer"):
        setattr(ctl, name, nothing)

    async def go():
        await ctl._on_transport(SimpleNamespace(host=room.host, seq=5, properties=properties))
        await asyncio.sleep(0)

    asyncio.run(go())
    return room


def test_an_alarm_sounding_is_on_the_rooms_transport():
    room = _event({"AlarmRunning": "1", "AlarmIDRunning": "12", "SnoozeRunning": "0"})
    sent = room.as_dict()["transport"]
    assert sent["alarm_running"] is True and sent["alarm_id"] == "12" and sent["snooze_running"] is False


def test_a_snoozed_alarm_reads_as_snoozed_and_not_sounding():
    room = _event({"AlarmRunning": "0", "SnoozeRunning": "1", "AlarmIDRunning": "12"})
    assert room.transport.snooze_running is True and room.transport.alarm_running is False


def test_an_event_that_says_nothing_of_alarms_leaves_them_as_they_were():
    room = _event({"CurrentPlayMode": "NORMAL"})
    assert room.transport.alarm_running is False and room.transport.alarm_id == ""


def test_snooze_asks_the_groups_coordinator_for_nine_minutes():
    calls = []

    class Soap:
        async def call(self, host, service, action, args=None, **kw):
            calls.append((host, service, action, dict(args or {})))
            return SimpleNamespace(args={})

    room = ZoneState(uuid="RINCON_A01400", name="Den", host="192.168.0.10")
    cmd = Commands.__new__(Commands)
    cmd._c = SimpleNamespace(coordinator_of=lambda uuid: room, soap=Soap())
    asyncio.run(cmd.snooze_alarm(room.uuid))
    assert calls == [("192.168.0.10", const.AV_TRANSPORT, "SnoozeAlarm", {"InstanceID": 0, "Duration": "0:09:00"})]
