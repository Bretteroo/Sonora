"""Play, Pause, and Stop show as they are pressed.

The speaker acts on a press at once, but its word for it comes in an event,
which it sends to every controller in the house in turn. On a weak wireless
link that took seconds, with the room silent and still playing on the screen.
A press is now shown before the speaker has answered. It is put back if the
speaker refuses, and an event the speaker had sent before the press does not
undo it.
"""

import asyncio
from collections import Counter
from contextlib import suppress
from types import SimpleNamespace

import pytest

from backend.sonos import controller as module
from backend.sonos.controller import Commands, SonosController, ZoneState
from backend.sonos.events import Event
from backend.sonos.soap import SoapFault

SONG = "x-sonos-http:one.mp3?sid=1"
QUEUE = "x-rincon-queue:RINCON_A01400#0"


class House:
    """One room, playing a song it was last read 60 s into, and a speaker
    that answers what the test tells it to."""

    def __init__(self, monkeypatch, state="PLAYING", **transport):
        self.clock = [1000.0]
        monkeypatch.setattr(module, "monotonic", lambda: self.clock[0])
        monkeypatch.setattr(module, "PRESS_ASKED", (0.01, 0.01, 0.01))
        self.ctl = ctl = SonosController.__new__(SonosController)
        self.room = room = ZoneState(uuid="RINCON_A01400", name="Den", host="192.168.0.10", is_coordinator=True)
        self.tr = tr = room.transport
        tr.state, tr.track_uri, tr.media_uri, tr.queue_length = state, SONG, QUEUE, 3
        tr.rel_time, tr.position_read_at, tr.position_exact = "0:01:00", 1000.0, True
        for key, value in transport.items():
            setattr(tr, key, value)
        ctl.zones, ctl._host_to_zone, ctl.soap = {room.uuid: room}, {room.host: room.uuid}, self
        ctl._asking, ctl._told, ctl._presses, ctl._last_sent, ctl._service_names = {}, Counter(), {}, {}, {}
        self.shown, self.asked, self.doing, self.at = [], [], state, "0:01:00"
        #: Set to hold the answer to a press, or to have it refused.
        self.answer, self.refusal, self.unheard = None, None, False
        #: Presses whose answer is lost on the way back, and ones that never
        #: arrive.
        self.lost, self.dropped = [], []
        #: Whether what it plays takes Pause.
        self.pauses = True

        async def nothing(*args, **kwargs):
            return None

        async def show(message):
            sent = message["data"]["transport"]
            self.shown.append((sent["state"], sent["rel_time"]))
        ctl._broadcast = show
        ctl._zone_payload = lambda state: state.as_dict()
        ctl._note_playback_error = ctl._note_recently_played = ctl._settle_position = nothing
        ctl.dropouts = SimpleNamespace(transport=nothing, forget=lambda uuid: None)
        self.press = Commands(ctl)

    async def call(self, host, service, action, args=None, **kw):
        self.asked.append(action)
        await asyncio.sleep(0)
        if action in ("Play", "Pause", "Stop"):
            if self.answer is not None:
                await self.answer.wait()
            if self.refusal is not None:
                raise self.refusal
            if action in self.dropped:
                self.dropped.remove(action)
                await asyncio.sleep(0.02)
                if kw["again"]():
                    return await self.call(host, service, action, args, **kw)
                raise ConnectionError("no answer")
            if action == "Pause" and (self.doing in ("PAUSED_PLAYBACK", "STOPPED") or not self.pauses):
                raise SoapFault("701", "", "AVTransport", "Pause")
            self.doing = {"Play": "PLAYING", "Pause": "PAUSED_PLAYBACK", "Stop": "STOPPED"}[action]
            if action in self.lost:
                # As the SOAP client does it: sent again for as long as it is wanted.
                await asyncio.sleep(0.02)
                if kw["again"]():
                    self.lost.remove(action)
                    return await self.call(host, service, action, args, **kw)
                raise ConnectionError("no answer")
        if action == "GetTransportInfo":
            if self.unheard:
                raise ConnectionError("no answer")
            return {"CurrentTransportState": self.doing}
        return {"RelTime": self.at, "Actions": "Set, Stop, Pause, Play"}

    async def says(self, state):
        await self.ctl._on_transport(Event("192.168.0.10", "AVTransport", {"TransportState": state, "CurrentTrackURI": SONG}, seq=5))

    async def settle(self):
        while out := [task for task in self.ctl._asking.values() if not task.done()]:
            await asyncio.wait(out)


def test_a_pause_shows_before_the_speaker_has_answered(monkeypatch):
    async def go():
        house = House(monkeypatch)
        house.answer, house.at = asyncio.Event(), "0:01:13"
        house.clock[0] += 12.4
        pressed = asyncio.create_task(house.press.pause("RINCON_A01400"))
        await asyncio.sleep(0)
        assert house.shown == [("PAUSED_PLAYBACK", "0:01:12")] and house.asked == ["Pause"]
        house.answer.set()
        await pressed
        # Its event says the same, and is what the position is read on.
        await house.says("PAUSED_PLAYBACK")
        await house.settle()
        assert house.asked == ["Pause", "GetPositionInfo"]
        assert {state for state, _ in house.shown} == {"PAUSED_PLAYBACK"} and house.shown[-1][1] == "0:01:13"
    asyncio.run(go())


@pytest.mark.parametrize("refusal", [SoapFault("701", "", "AVTransport", "Pause"), ConnectionError("no answer")])
def test_a_press_the_speaker_does_not_take_is_put_back(monkeypatch, refusal):
    async def go():
        house = House(monkeypatch)
        house.refusal = refusal
        with pytest.raises(type(refusal)):
            await house.press.pause("RINCON_A01400")
        # Still counting from the reading there was, as if never pressed.
        assert [state for state, _ in house.shown] == ["PAUSED_PLAYBACK", "PLAYING"]
        assert (house.tr.rel_time, house.tr.position_read_at, house.tr.position_exact) == ("0:01:00", 1000.0, True)
    asyncio.run(go())


def test_a_refusal_because_the_room_had_changed_already_shows_what_it_is_doing(monkeypatch):
    """Paused elsewhere, with the event for that lost: Pause is refused."""
    async def go():
        house = House(monkeypatch)
        house.refusal, house.doing = SoapFault("701", "", "AVTransport", "Pause"), "PAUSED_PLAYBACK"
        with pytest.raises(SoapFault):
            await house.press.pause("RINCON_A01400")
        await house.settle()
        assert house.tr.state == "PAUSED_PLAYBACK"
    asyncio.run(go())


def test_an_event_sent_before_the_press_does_not_undo_it(monkeypatch):
    async def go():
        house = House(monkeypatch)
        await house.press.pause("RINCON_A01400")
        await house.says("PLAYING")
        await house.settle()
        await house.says("PLAYING")
        await house.settle()
        await house.says("PAUSED_PLAYBACK")
        await house.settle()
        assert {state for state, _ in house.shown} == {"PAUSED_PLAYBACK"}
        assert house.ctl._presses == {}
    asyncio.run(go())


def test_a_room_started_again_by_someone_else_shows_playing(monkeypatch):
    async def go():
        house = House(monkeypatch)
        await house.press.pause("RINCON_A01400")
        house.doing, house.at = "PLAYING", "0:01:04"
        await house.says("PLAYING")
        await house.settle()
        assert house.tr.state == "PLAYING" and house.tr.rel_time == "0:01:04" and house.ctl._presses == {}
    asyncio.run(go())


def test_a_speaker_that_says_nothing_is_asked(monkeypatch):
    """Its subscription has lapsed, say, so no event will come."""
    async def go():
        house = House(monkeypatch, state="PAUSED_PLAYBACK")
        await house.press.play("RINCON_A01400")
        assert house.shown == [("TRANSITIONING", "0:01:00")]
        house.doing, house.at = "TRANSITIONING", "0:01:00"
        await asyncio.sleep(0.015)
        assert house.tr.state == "TRANSITIONING"
        house.doing, house.at = "PLAYING", "0:01:01"
        await house.settle()
        assert house.tr.state == "PLAYING" and house.tr.rel_time == "0:01:01"
        # The event, when it does come, changes nothing.
        before = len(house.shown)
        await house.says("PLAYING")
        await house.settle()
        assert {state for state, _ in house.shown[before:]} <= {"PLAYING"} and house.ctl._presses == {}
    asyncio.run(go())


def test_a_speaker_slow_to_start_is_not_taken_for_one_that_will_not(monkeypatch):
    """It has taken Play, and still says paused when first asked."""
    async def go():
        house = House(monkeypatch, state="PAUSED_PLAYBACK")
        await house.press.play("RINCON_A01400")
        house.doing = "PAUSED_PLAYBACK"
        while house.asked.count("GetTransportInfo") < 1:
            await asyncio.sleep(0)
        await asyncio.sleep(0)
        assert house.tr.state == "TRANSITIONING"
        house.doing = "PLAYING"
        await house.settle()
        assert [state for state, _ in house.shown if state == "PAUSED_PLAYBACK"] == [] and house.tr.state == "PLAYING"
        # Said twice, it is so.
        await house.press.pause("RINCON_A01400")
        await house.press.play("RINCON_A01400")
        house.doing = "PAUSED_PLAYBACK"
        await house.settle()
        assert house.tr.state == "PAUSED_PLAYBACK"
    asyncio.run(go())


def test_pause_and_play_in_quick_succession_do_not_flick_back(monkeypatch):
    async def go():
        house = House(monkeypatch)
        await house.press.pause("RINCON_A01400")
        await house.press.play("RINCON_A01400")
        # The first press's event comes after the second was taken.
        await house.says("PAUSED_PLAYBACK")
        await house.settle()
        await house.says("PLAYING")
        await house.settle()
        states = [state for state, _ in house.shown]
        assert states[:2] == ["PAUSED_PLAYBACK", "TRANSITIONING"] and states[-1] == "PLAYING"
        assert "PAUSED_PLAYBACK" not in states[1:]
    asyncio.run(go())


def test_a_press_refused_after_another_leaves_the_later_one(monkeypatch):
    async def go():
        house = House(monkeypatch)
        first = await house.ctl.show_press(house.room, "PAUSED_PLAYBACK")
        second = await house.ctl.show_press(house.room, "TRANSITIONING")
        await house.ctl.press_refused(house.room, first)
        assert house.tr.state == "TRANSITIONING"
        # Neither was taken: the room is playing as it was before them.
        await house.ctl.press_refused(house.room, second)
        assert house.tr.state == "PLAYING" and house.tr.position_read_at == 1000.0
    asyncio.run(go())


@pytest.mark.parametrize("press, state, transport", [
    ("play", "PLAYING", {}),
    ("play", "TRANSITIONING", {}),
    ("play", "STOPPED", {"queue_length": 0}),                                          # an empty queue
    ("play", "STOPPED", {"media_uri": "", "track_uri": ""}),                            # nothing at all
    ("pause", "PAUSED_PLAYBACK", {}),
    ("pause", "PLAYING", {"can_pause": False}),                                        # a broadcast
    ("stop", "STOPPED", {}),
    ("stop", "PLAYING", {"can_stop": False}),                                          # a soundbar on its TV
])
def test_nothing_is_shown_for_a_press_that_will_change_nothing(monkeypatch, press, state, transport):
    async def go():
        house = House(monkeypatch, state=state, **transport)
        with suppress(SoapFault):
            await getattr(house.press, press)("RINCON_A01400")
        assert house.shown == [] and house.tr.state == state
    asyncio.run(go())


def test_something_new_is_not_shown_as_the_old_thing_starting(monkeypatch):
    async def go():
        house = House(monkeypatch, state="STOPPED")
        await house.press.play_now("RINCON_A01400", "x-sonosapi-stream:kexp?sid=254")
        assert house.asked == ["SetAVTransportURI", "Play"] and house.shown == []
    asyncio.run(go())


def test_a_refresh_under_way_does_not_undo_a_press(monkeypatch):
    async def go():
        house = House(monkeypatch)
        reading = asyncio.create_task(house.ctl._refresh_transport(house.room))
        await asyncio.sleep(0)
        await house.ctl.show_press(house.room, "PAUSED_PLAYBACK")
        await reading
        assert house.tr.state == "PAUSED_PLAYBACK"
        # Nor does one begun after it, for as long as it is unconfirmed.
        await house.ctl._refresh_transport(house.room)
        assert house.tr.state == "PAUSED_PLAYBACK"
    asyncio.run(go())


def test_a_press_is_over_once_an_event_can_no_longer_be_from_before_it(monkeypatch):
    async def go():
        house = House(monkeypatch)
        house.unheard = True
        await house.press.pause("RINCON_A01400")
        await house.settle()
        house.clock[0] += module.PRESS_STANDS + 1
        await house.says("PLAYING")
        assert house.tr.state == "PLAYING" and house.ctl._presses == {}
        await house.settle()
    asyncio.run(go())


# -- one after another ---------------------------------------------------------

def _presses(house, *what):
    return [asyncio.create_task(getattr(house.press, press)("RINCON_A01400")) for press in what]


def test_presses_reach_the_speaker_in_the_order_they_were_made(monkeypatch):
    """Each has a connection of its own, and could overtake the one before."""
    async def go():
        house = House(monkeypatch)
        house.answer = asyncio.Event()
        pressed = _presses(house, "pause", "play")
        await asyncio.sleep(0.01)
        # Both are shown, and only the first is on its way.
        assert [state for state, _ in house.shown] == ["PAUSED_PLAYBACK", "TRANSITIONING"] and house.asked == ["Pause"]
        house.answer.set()
        await asyncio.gather(*pressed)
        assert house.asked[:2] == ["Pause", "Play"] and house.doing == "PLAYING"
        await house.settle()
        assert house.tr.state == "PLAYING"
    asyncio.run(go())


def test_a_press_replaced_while_it_waited_is_not_sent(monkeypatch):
    async def go():
        house = House(monkeypatch)
        house.answer = asyncio.Event()
        pressed = _presses(house, "pause", "play", "pause")
        await asyncio.sleep(0.01)
        house.answer.set()
        house.clock[0] += 2.0
        await asyncio.gather(*pressed)
        # Nor is the last, which asks for what the first has done: the speaker
        # would refuse it. Where the room came to rest is still read.
        house.at = "0:01:02"
        await house.says("PAUSED_PLAYBACK")
        await house.settle()
        assert [act for act in house.asked if act in ("Play", "Pause", "Stop")] == ["Pause"]
        assert house.tr.state == "PAUSED_PLAYBACK" and house.tr.rel_time == "0:01:02"
    asyncio.run(go())


def test_a_stop_after_a_pause_is_still_sent(monkeypatch):
    async def go():
        house = House(monkeypatch)
        house.answer = asyncio.Event()
        pressed = _presses(house, "pause", "play", "stop")
        await asyncio.sleep(0.01)
        house.answer.set()
        await asyncio.gather(*pressed)
        assert [act for act in house.asked if act in ("Play", "Pause", "Stop")] == ["Pause", "Stop"]
        await house.settle()
    asyncio.run(go())


def test_a_press_without_an_answer_is_not_repeated_over_a_later_one(monkeypatch):
    """The Pause had arrived; sent again, it would have stopped the music
    the Play after it had started."""
    async def go():
        house = House(monkeypatch)
        house.lost = ["Pause"]
        pressed = _presses(house, "pause", "play")
        await asyncio.gather(*pressed)          # and the first one's failure is no news
        assert [act for act in house.asked if act in ("Play", "Pause", "Stop")] == ["Pause", "Play"]
        await house.settle()
        assert house.doing == house.tr.state == "PLAYING"
    asyncio.run(go())


def test_a_press_that_never_arrived_does_not_stand_for_a_later_one(monkeypatch):
    """Pause, Play, and Pause again, and the first is lost: the last is sent."""
    async def go():
        house = House(monkeypatch)
        house.dropped = ["Pause"]
        pressed = _presses(house, "pause", "play", "pause")
        await asyncio.gather(*pressed)
        await house.settle()
        assert [act for act in house.asked if act in ("Play", "Pause", "Stop")] == ["Pause", "Pause"]
        assert house.doing == house.tr.state == "PAUSED_PLAYBACK"
    asyncio.run(go())


def test_a_source_that_cannot_be_paused_says_so_however_often_it_was_asked(monkeypatch):
    """A scene stops one that refuses Pause, and has to be told."""
    async def go():
        for can_pause in (False, True):
            house = House(monkeypatch, can_pause=can_pause)
            house.pauses, house.dropped = False, ["Pause"]
            with pytest.raises(SoapFault):
                await house.press.pause("RINCON_A01400")
            await house.settle()
            assert house.asked.count("Pause") == 2 and house.tr.state == "PLAYING"
    asyncio.run(go())


def test_something_new_that_does_not_start_leaves_no_press_behind(monkeypatch):
    """A press still waiting its turn when something else was chosen is never
    sent. Where that does not start either, the room is as it was."""
    async def go():
        house = House(monkeypatch)
        house.refusal, house.answer, house.unheard = ConnectionError("no answer"), asyncio.Event(), True
        pressed = _presses(house, "pause", "play")
        await asyncio.sleep(0.01)
        chosen = asyncio.create_task(house.press.start("RINCON_A01400"))
        await asyncio.sleep(0.01)
        assert house.tr.state == "TRANSITIONING"
        house.answer.set()
        await asyncio.gather(*pressed)
        with pytest.raises(ConnectionError):
            await chosen
        await house.settle()
        assert house.tr.state == "PLAYING" and house.tr.position_read_at == 1000.0
        # One the speaker had taken stands, whatever became of the rest.
        house = House(monkeypatch)
        house.unheard = True
        await house.press.pause("RINCON_A01400")
        house.refusal = ConnectionError("no answer")
        with pytest.raises(ConnectionError):
            await house.press.start("RINCON_A01400")
        await house.settle()
        assert house.tr.state == "PAUSED_PLAYBACK"
    asyncio.run(go())


def test_a_pause_is_not_undone_by_repeating_the_play_before_it(monkeypatch):
    async def go():
        house = House(monkeypatch, state="STOPPED")
        house.lost = ["Play"]
        chosen = asyncio.create_task(house.press.start("RINCON_A01400"))
        await asyncio.sleep(0.01)
        await house.says("PLAYING")
        await house.press.pause("RINCON_A01400")
        await chosen
        await house.settle()
        assert [act for act in house.asked if act in ("Play", "Pause", "Stop")] == ["Play", "Pause"]
        assert house.doing == house.tr.state == "PAUSED_PLAYBACK"
    asyncio.run(go())


def test_an_event_that_says_nothing_of_the_state_does_not_end_the_asking(monkeypatch):
    async def go():
        house = House(monkeypatch, state="PAUSED_PLAYBACK")
        await house.press.play("RINCON_A01400")
        await asyncio.sleep(0)
        await house.ctl._on_transport(Event("192.168.0.10", "AVTransport", {"CurrentTrackURI": SONG}, seq=5))
        await house.settle()
        assert house.tr.state == "PLAYING"
    asyncio.run(go())


def test_a_press_without_an_answer_whose_event_has_come_is_done(monkeypatch):
    async def go():
        house = House(monkeypatch)
        house.lost = ["Pause"]
        pressed = _presses(house, "pause")
        await asyncio.sleep(0.01)
        await house.says("PAUSED_PLAYBACK")
        await asyncio.gather(*pressed)
        await house.settle()
        assert house.asked.count("Pause") == 1 and house.tr.state == "PAUSED_PLAYBACK"
    asyncio.run(go())


def test_a_refusal_after_an_earlier_press_goes_back_to_what_that_one_did(monkeypatch):
    async def go():
        house = House(monkeypatch)
        first = await house.ctl.show_press(house.room, "PAUSED_PLAYBACK")
        house.clock[0] += 5.0
        second = await house.ctl.show_press(house.room, "TRANSITIONING")
        house.ctl.press_taken(house.room, first)
        await house.ctl.press_refused(house.room, second)
        assert (house.tr.state, house.tr.rel_time) == ("PAUSED_PLAYBACK", "0:01:05")
    asyncio.run(go())


def test_something_new_calls_off_a_press_still_without_an_answer(monkeypatch):
    """Sent again, the Pause would stop what was chosen after it."""
    async def go():
        house = House(monkeypatch)
        house.lost = ["Pause"]
        pressed = _presses(house, "pause")
        await asyncio.sleep(0.01)
        await house.press.play_now("RINCON_A01400", "x-sonosapi-stream:kexp?sid=254")
        await asyncio.gather(*pressed)
        await house.settle()
        assert [act for act in house.asked if act in ("Play", "Pause", "Stop")] == ["Pause", "Play"] and house.doing == "PLAYING"
        # Nor is what the speaker says of it weighed against that press.
        house = House(monkeypatch)
        house.lost = ["Pause"]
        pressed = _presses(house, "pause")
        await asyncio.sleep(0.01)
        await house.press.play_now("RINCON_A01400", "x-sonosapi-stream:kexp?sid=254")
        await house.says("PLAYING")
        assert house.tr.state == "PLAYING"
        await asyncio.gather(*pressed)
        await house.settle()
    asyncio.run(go())


def test_an_earlier_presss_event_does_not_confirm_a_later_one(monkeypatch):
    """Pause, Play, and Pause again: the first one's event comes once the
    last is on its way, and the second one's after it."""
    async def go():
        house = House(monkeypatch)
        await house.press.pause("RINCON_A01400")
        await house.press.play("RINCON_A01400")
        house.answer = asyncio.Event()
        pressed = _presses(house, "pause")
        await asyncio.sleep(0.01)
        before = len(house.shown)
        await house.says("PAUSED_PLAYBACK")
        await house.says("PLAYING")
        house.answer.set()
        await asyncio.gather(*pressed)
        await house.settle()
        await house.says("PAUSED_PLAYBACK")
        await house.settle()
        assert {state for state, _ in house.shown[before - 1:]} == {"PAUSED_PLAYBACK"} and house.ctl._presses == {}
    asyncio.run(go())


def test_an_event_from_before_the_last_answer_is_not_shown(monkeypatch):
    """Asked, the speaker was playing; its event for starting to comes after."""
    async def go():
        house = House(monkeypatch, state="PAUSED_PLAYBACK")
        await house.press.play("RINCON_A01400")
        await house.settle()
        assert house.tr.state == "PLAYING"
        before = len(house.shown)
        await house.says("TRANSITIONING")
        await house.settle()
        await house.says("PLAYING")
        await house.settle()
        assert {state for state, _ in house.shown[before:]} <= {"PLAYING"} and house.ctl._presses == {}
    asyncio.run(go())


def test_a_repeat_refused_because_the_first_was_taken_is_no_refusal(monkeypatch):
    async def go():
        house = House(monkeypatch)
        house.lost = ["Pause"]
        await house.press.pause("RINCON_A01400")
        assert house.asked.count("Pause") == 2
        await house.settle()
        assert house.tr.state == "PAUSED_PLAYBACK" and {state for state, _ in house.shown} == {"PAUSED_PLAYBACK"}
    asyncio.run(go())


async def test_a_request_with_something_newer_in_its_place_is_not_repeated():
    import aiohttp

    from backend.sonos import const
    from backend.sonos.soap import SoapClient

    sent = []

    class Session:
        def post(self, url, **kw):
            sent.append(url)
            raise aiohttp.ServerDisconnectedError()

    client = SoapClient(Session(), timeout=1.0)
    with pytest.raises(ConnectionError):
        await client.call("192.168.0.10", const.AV_TRANSPORT, "Pause", {"InstanceID": 0}, again=lambda: False)
    # Called off after one try is no sign of a speaker that does not answer.
    assert len(sent) == 1 and not client.is_silent("192.168.0.10")
    with pytest.raises(ConnectionError):
        await client.call("192.168.0.10", const.AV_TRANSPORT, "Pause", {"InstanceID": 0}, again=lambda: True)
    assert len(sent) == 4 and client.is_silent("192.168.0.10")
