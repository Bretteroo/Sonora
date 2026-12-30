"""Save Queue over a playlist from This browser.

A speaker writes its own queue over a playlist in one action. This browser's list is on no
speaker, so its songs go in one at a time, and what the playlist held comes out once they are
all there: a save cut short leaves the playlist as it was.
"""

import asyncio
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from backend import main
from backend.sonos.controller import Commands


class _Speaker:
    """One that keeps a playlist and takes the two actions that edit it, refusing ``refuses``."""

    def __init__(self, *held, refuses=()):
        self.held, self.refuses, self.changes = list(held), refuses, 7

    async def browse(self, host, object_id, count=0, **_):
        assert object_id == "SQ:12"
        return SimpleNamespace(total=len(self.held), update_id=str(self.changes))

    async def call(self, host, service, action, args):
        assert args["ObjectID"] == "SQ:12"
        assert args["UpdateID"] == str(self.changes), "the players refuse a stale one (UPnP 1028)"
        if action == "AddURIToSavedQueue":
            if args["EnqueuedURI"] in self.refuses:
                raise RuntimeError("UPnP 800")
            self.held.insert(args["AddAtIndex"], args["EnqueuedURI"])
        else:
            assert action == "ReorderTracksInSavedQueue" and args["NewPositionList"] == ""
            for place in sorted((int(n) for n in args["TrackList"].split(",")), reverse=True):
                del self.held[place]
        self.changes += 1
        return {"NumTracksAdded": "1"}


def _replace(speaker, *uris):
    zone = SimpleNamespace(uuid="RINCON_1", host="192.0.2.10")
    commands = Commands(SimpleNamespace(soap=speaker, content=speaker, coordinator_of=lambda uuid: zone))
    return asyncio.run(commands.replace_playlist("RINCON_1", "SQ:12", [(uri, "<DIDL-Lite/>") for uri in uris]))


def test_the_songs_take_the_place_of_the_ones_it_held():
    speaker = _Speaker("a", "b", "c")
    assert _replace(speaker, "x", "y") == 2
    assert speaker.held == ["x", "y"]


def test_an_empty_playlist_is_filled():
    speaker = _Speaker()
    assert _replace(speaker, "x", "y") == 2 and speaker.held == ["x", "y"]


def test_a_save_cut_short_leaves_the_playlist_as_it_was():
    speaker = _Speaker("a", "b", refuses=("y",))
    with pytest.raises(RuntimeError):
        _replace(speaker, "x", "y", "z")
    assert speaker.held == ["a", "b"]


# --- what the page asks for -------------------------------------------------------------------------

@pytest.fixture
def house(monkeypatch):
    """Two systems, and a list of one song browsed in the first; what is written, by the room asked."""
    home = SimpleNamespace(id="HH1", zones=["RINCON_1", "RINCON_2"])
    other = SimpleNamespace(id="HH2", zones=["RINCON_9"])
    rooms = {uuid: SimpleNamespace(online=True) for uuid in ("RINCON_1", "RINCON_2", "RINCON_9")}
    written = []

    async def serials(_zone):
        return {212: "26"}

    async def replace(zone, object_id, entries):
        written.append(("over", zone, object_id, [uri for uri, _ in entries]))
        return len(entries)

    async def create(zone, title):
        written.append(("new", zone, title))
        return "SQ:18"

    async def add(zone, object_id, uri, metadata):
        return 1

    monkeypatch.setattr(main, "_household_serials", serials)
    monkeypatch.setattr(main, "playable", lambda t, sid, sn, udn="": (f"x-sonos-http:{t.id}?sid={sid}&sn={sn}", "<DIDL-Lite/>"))
    monkeypatch.setattr(main, "commands", lambda: SimpleNamespace(replace_playlist=replace, create_playlist=create, add_to_playlist=add))
    monkeypatch.setattr(main, "controller", lambda: SimpleNamespace(
        households={"HH1": home, "HH2": other}, zones=rooms, account_udn=lambda *_: "",
        household_of=lambda zone: home if zone in home.zones else other if zone in other.zones else None))
    main._RADIO_SESSIONS["s"] = {"tracks": [SimpleNamespace(id="track:1")], "pos": 0, "household": "HH1", "sids": {"track:1": 212},
                                 "uri": "x-rincon-cpcontainer:album?sid=212", "at": 0}
    yield SimpleNamespace(written=written, rooms=rooms)
    main._RADIO_SESSIONS.pop("s", None)


def _save(**body):
    return asyncio.run(main.stream_queue_save("s", main.BrowserQueueSave(**{"title": "Morning", **body})))


def test_a_playlist_named_is_written_over(house):
    assert _save(object_id="SQ:12", zone="RINCON_1") == {"id": "SQ:12", "title": "Morning", "added": 1}
    assert house.written == [("over", "RINCON_1", "SQ:12", ["x-sonos-http:track:1?sid=212&sn=26"])]


def test_none_named_makes_a_new_one(house):
    assert _save(zone="RINCON_1")["id"] == "SQ:18"
    assert house.written == [("new", "RINCON_1", "Morning")]


@pytest.mark.parametrize("body, status", [
    ({"object_id": "SQ:12", "zone": "RINCON_9"}, 409),      # the other system's, where that id is another playlist
    ({"object_id": "SQ:12"}, 409),                          # no telling whose
    ({"object_id": "A:ALBUM/x", "zone": "RINCON_1"}, 400)])
def test_a_playlist_that_is_not_this_systems_is_left_alone(house, body, status):
    with pytest.raises(HTTPException) as caught:
        _save(**body)
    assert caught.value.status_code == status and house.written == []


def test_a_speaker_that_is_gone_is_not_waited_for(house):
    house.rooms["RINCON_1"].online = False
    _save(object_id="SQ:12", zone="RINCON_1")
    assert house.written[0][1] == "RINCON_2"
