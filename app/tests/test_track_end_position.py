"""A playing track that has run past its end is asked where it is: with
Repeat One on, the track starts over and nothing else says so."""
import asyncio
from time import monotonic
from types import SimpleNamespace

from backend.sonos import controller as module


def _room(rel: str, age: float, length: str = "0:03:00", state: str = "PLAYING"):
    transport = SimpleNamespace(state=state, rel_time=rel, track_duration=length,
                                position_read_at=monotonic() - age)
    return SimpleNamespace(uuid="RINCON_1", name="room", online=True, is_coordinator=True, transport=transport)


def _watch(room, rounds: int = 3) -> list[str]:
    asked: list[str] = []

    async def repost(uuid):
        asked.append(uuid)

    me = SimpleNamespace(zones={room.uuid: room}, repost_position=repost,
                         TRACK_END_GRACE=module.SonosController.TRACK_END_GRACE,
                         TRACK_END_AGAIN=module.SonosController.TRACK_END_AGAIN)

    async def run():
        task = asyncio.ensure_future(module.SonosController._watch_track_ends(me, every=0.01))
        await asyncio.sleep(0.01 * rounds + 0.05)
        task.cancel()

    asyncio.run(run())
    return asked


def test_a_track_counted_past_its_end_is_read_again_once():
    assert _watch(_room("0:00:10", age=175.0)) == ["RINCON_1"]


def test_a_track_still_inside_its_length_is_left_alone():
    assert _watch(_room("0:00:10", age=60.0)) == []


def test_a_paused_room_and_a_stream_with_no_length_are_left_alone():
    assert _watch(_room("0:00:10", age=500.0, state="PAUSED_PLAYBACK")) == []
    assert _watch(_room("0:00:10", age=500.0, length="")) == []
