"""An album or playlist played to This browser has a queue.

The session reads the container whole, answers with its tracks as queue items,
says which one plays, and can be moved to any of them; a station keeps no list.
"""

import asyncio
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from backend import main
from backend.sonos.smapi import SmapiError


@pytest.fixture(autouse=True)
def _nothing_fetched(monkeypatch):
    """Every address is the audio itself, as a song's nearly always is; nothing is asked of the network."""
    async def followed(url, depth=2, headers=None, unlock=None):
        return {"url": url, "reason": ""}
    monkeypatch.setattr(main, "_followed", followed)


def _item(n, duration=203):
    return SimpleNamespace(id=f"track:{n}", title=f"Song {n}", artist="TWRP", album="Guardians of the Zone",
                           art="", duration=duration, is_container=False)


def test_a_queue_entry_looks_like_a_speakers_queue_item():
    entry = main._queue_entry(_item(3), 3)
    assert entry["title"] == "Song 3" and entry["kind"] == "track" and entry["is_container"] is False
    assert entry["duration"] == "0:03:23"
    assert entry["track_number"] == 3


def test_next_goes_on_past_a_track_with_nothing_to_play(monkeypatch):
    served = []

    async def media_uri(*, item_id, **_):
        served.append(item_id)
        return {"url": "" if item_id == "track:2" else f"https://media.example/{item_id}.mp3", "headers": {}}

    fake = SimpleNamespace(smapi=SimpleNamespace(get_media_uri=media_uri), remember_picture=lambda *_: None)
    monkeypatch.setattr(main, "controller", lambda: fake)
    session = {"tracks": [_item(n) for n in range(1, 6)], "pos": -1, "smapi": {}, "at": 0}

    first = asyncio.run(main._album_track(session))
    assert first["index"] == 0 and first["track"]["title"] == "Song 1"
    second = asyncio.run(main._album_track(session))
    assert second["index"] == 2       # Song 2 had no URL and was passed over
    assert [song["title"] for song in second["passed"]] == ["Song 2"]
    session["pos"] = 4
    assert asyncio.run(main._album_track(session)) == {"url": "", "reason": "ended"}
    assert served == ["track:1", "track:2", "track:3"]


def test_a_jump_needs_an_album_session():
    main._RADIO_SESSIONS["station"] = {"station": "s", "queue": [], "at": 0}
    try:
        with pytest.raises(HTTPException) as caught:
            asyncio.run(main.stream_jump("station", 0))
        assert caught.value.status_code == 404
    finally:
        main._RADIO_SESSIONS.pop("station", None)


def _session(n=5, pos=2):
    return {"tracks": [_item(i) for i in range(1, n + 1)], "pos": pos, "playing": True, "smapi": {}, "at": 0}


def _edit(session, **body):
    main._RADIO_SESSIONS["s"] = session
    try:
        return asyncio.run(main.stream_queue_edit("s", main.BrowserQueueEdit(**body)))
    finally:
        main._RADIO_SESSIONS.pop("s", None)


def test_removing_a_track_before_the_playing_one_keeps_the_place():
    session = _session()
    answer = _edit(session, action="remove", index=0)
    assert [t["title"] for t in answer["queue"]] == ["Song 2", "Song 3", "Song 4", "Song 5"]
    assert answer["index"] == 1 and answer["playing"] is True     # still Song 3


def test_removing_the_playing_track_plays_on_and_next_goes_to_what_followed():
    session = _session()
    answer = _edit(session, action="remove", index=2)
    assert answer["playing"] is False and answer["index"] == 1
    assert session["tracks"][session["pos"] + 1].title == "Song 4"


def test_moving_tracks_follows_the_playing_one():
    session = _session()
    answer = _edit(session, action="move", start=4, count=1, insert_before=0)
    assert [t["title"] for t in answer["queue"]] == ["Song 5", "Song 1", "Song 2", "Song 3", "Song 4"]
    assert answer["queue"][answer["index"]]["title"] == "Song 3"
    answer = _edit(session, action="move", start=0, count=2, insert_before=5)
    assert [t["title"] for t in answer["queue"]] == ["Song 2", "Song 3", "Song 4", "Song 5", "Song 1"]
    assert answer["queue"][answer["index"]]["title"] == "Song 3"


def test_clearing_empties_the_list():
    answer = _edit(_session(), action="clear")
    assert answer["queue"] == [] and answer["playing"] is False


def test_an_album_can_start_at_a_named_track(monkeypatch):
    """A reload resumes the track the album was on, named by its service id."""
    async def media_uri(*, item_id, **_):
        return {"url": f"https://media.example/{item_id}.mp3", "headers": {}}

    async def listing(session):
        return [_item(n) for n in range(1, 6)]

    fake = SimpleNamespace(smapi=SimpleNamespace(get_media_uri=media_uri), remember_picture=lambda *_: None)
    monkeypatch.setattr(main, "controller", lambda: fake)
    monkeypatch.setattr(main, "_album_tracks", listing)
    answer = asyncio.run(main._radio_session("x-rincon-cpcontainer:album", SimpleNamespace(id="HH"),
                                             SimpleNamespace(name="Plex"), {}, "album",
                                             container=True, start="track:4"))
    try:
        assert answer["index"] == 3 and answer["track"]["title"] == "Song 4"
        assert len(answer["queue"]) == 5
    finally:
        main._RADIO_SESSIONS.pop(answer["session"], None)


# --- Add to Queue ---------------------------------------------------------------------------

def _resolving(monkeypatch, refuse=()):
    """``_browser_track`` as the service would answer it: a track per URI, a
    context of its own, refused for the URIs named."""
    async def browser_track(uri, zone):
        n = uri.rsplit(":", 1)[-1]
        if uri in refuse:
            return {"reason": "needs-link", "service": "Plex"}
        return {"item": _item(n), "context": {"endpoint": f"ctx:{n}"}, "sid": 212,
                "service": SimpleNamespace(name="Plex"), "household": SimpleNamespace(id="HH"), "zone": zone}
    monkeypatch.setattr(main, "_browser_track", browser_track)


def test_add_to_queue_goes_to_the_end_and_play_next_after_the_playing_track(monkeypatch):
    _resolving(monkeypatch)
    session = _session(3, pos=1)
    listing = _edit(session, action="add", uri="x-sonos-http:track:8", zone="Z")
    assert [t["title"] for t in listing["queue"]] == ["Song 1", "Song 2", "Song 3", "Song 8"]
    assert listing["index"] == 1 and listing.get("reason", "") == ""
    listing = _edit(session, action="add", uri="x-sonos-http:track:9", zone="Z", next=True)
    assert [t["title"] for t in listing["queue"]] == ["Song 1", "Song 2", "Song 9", "Song 3", "Song 8"]
    assert session["pos"] == 1
    # The added track is fetched with its own context, the album's own with the list's.
    assert main._track_context(session, session["tracks"][2]) == {"endpoint": "ctx:9"}
    assert main._track_context(session, session["tracks"][0]) == {}
    assert session["sids"]["track:9"] == 212


def test_an_add_the_service_refuses_says_why_and_leaves_the_list(monkeypatch):
    _resolving(monkeypatch, refuse=("x-sonos-http:track:8",))
    session = _session(2, pos=0)
    listing = _edit(session, action="add", uri="x-sonos-http:track:8", zone="Z")
    assert listing["reason"] == "needs-link" and listing["service"] == "Plex"
    assert len(listing["queue"]) == 2


def test_a_room_with_no_list_starts_one_from_what_plays_and_what_was_added(monkeypatch):
    _resolving(monkeypatch)
    started = asyncio.run(main.stream_queue_start(main.BrowserQueueStart(
        uri="x-sonos-http:track:8", zone="Z", now_uri="x-sonos-http:track:1", now_zone="Z")))
    try:
        assert [t["title"] for t in started["queue"]] == ["Song 1", "Song 8"]
        assert started["index"] == 0 and started["playing"] is True and started["reason"] == ""
        held = main._RADIO_SESSIONS[started["session"]]
        assert held["pos"] == 0 and held["tracks"][1].id == "track:8"
    finally:
        main._RADIO_SESSIONS.pop(started["session"], None)


def test_a_room_playing_nothing_starts_a_list_that_waits_for_play(monkeypatch):
    _resolving(monkeypatch)
    started = asyncio.run(main.stream_queue_start(main.BrowserQueueStart(uri="x-sonos-http:track:8", zone="Z")))
    try:
        assert [t["title"] for t in started["queue"]] == ["Song 8"]
        assert started["index"] == -1 and started["playing"] is False
    finally:
        main._RADIO_SESSIONS.pop(started["session"], None)
    refused = asyncio.run(main.stream_queue_start(main.BrowserQueueStart(uri="x-sonos-http:track:8", zone="Z")))
    assert refused["reason"] == "" or "session" in refused
    _resolving(monkeypatch, refuse=("x-sonos-http:track:8",))
    refused = asyncio.run(main.stream_queue_start(main.BrowserQueueStart(uri="x-sonos-http:track:8", zone="Z")))
    assert refused == {"reason": "needs-link", "service": "Plex"}


def _row(uri, title, art="/getaa?s=1&u=x", duration="0:03:23"):
    return SimpleNamespace(id=f"SQ:17/{uri}:A{title}", uri=uri, title=title, artist="TWRP", creator="", album="Guardians of the Zone",
                           art_uri=art, duration=duration)


def _playlist_household(monkeypatch, rows, token="t"):
    """The speakers and the service as a Sonos playlist is read through them."""
    served = []

    async def browse_all(host, object_id, limit=0):
        assert object_id == "SQ:17"
        return rows

    async def media_uri(*, item_id, **_):
        served.append(item_id)
        return {"url": f"https://media.example/{item_id}.mp3", "headers": {}}

    async def login(household, service, account=""):
        return {"token": token} if token else {}

    fake = SimpleNamespace(content=SimpleNamespace(browse_all=browse_all),
                           smapi=SimpleNamespace(get_media_uri=media_uri),
                           cloud=SimpleNamespace(last_registrations=lambda *_: []),
                           household_of=lambda zone: SimpleNamespace(id="HH", cloud_id="HH"),
                           household_accounts=lambda *_: [], item_login=login,
                           remember_picture=lambda *_: None)
    monkeypatch.setattr(main, "controller", lambda: fake)
    monkeypatch.setattr(main, "_host_for", lambda zone: "10.0.0.5")

    async def cached(ctl, household, sid):
        return SimpleNamespace(name="Plex", id=sid, auth="DeviceLink", endpoint="e")

    async def context(household, service, ctl, creds):
        return {"endpoint": "ctx"}

    monkeypatch.setattr(main, "_cached_service", cached)
    monkeypatch.setattr(main, "_service_context", context)
    return served


def test_a_sonos_playlist_plays_here_from_its_service_tracks(monkeypatch):
    rows = [_row("x-sonos-http:track%3a1.flac?sid=212", "Song 1"),
            _row("x-file-cifs://nas/music/a.flac", "On the share"),
            _row("x-sonos-http:track%3a2.flac?sid=212", "Song 2", art="https://art.example/2.jpg")]
    served = _playlist_household(monkeypatch, rows)
    answer = asyncio.run(main._speaker_list_stream("file:///jffs/settings/savedqueues.rsq#17", "RINCON_X"))
    # The library file only a speaker can fetch is left out; the rest is the list.
    assert [t["title"] for t in answer["queue"]] == ["Song 1", "Song 2"]
    assert answer["url"] == "https://media.example/track:1.mp3" and answer["index"] == 0
    assert answer["queue"][0]["duration"] == "0:03:23"
    held = main._RADIO_SESSIONS.pop(answer["session"])
    assert main._track_context(held, held["tracks"][1]) == {"endpoint": "ctx"}
    assert held["sids"]["track:2"] == 212
    # Speaker-relative art is named by the speaker that served it; a provider's own is kept.
    assert held["tracks"][0].art == "http://10.0.0.5:1400/getaa?s=1&u=x"
    assert held["tracks"][1].art == "https://art.example/2.jpg"
    assert served == ["track:1"]


def test_a_sonos_playlist_can_start_at_a_named_track(monkeypatch):
    rows = [_row(f"x-sonos-http:track%3a{n}.flac?sid=212", f"Song {n}") for n in range(1, 4)]
    _playlist_household(monkeypatch, rows)
    answer = asyncio.run(main._speaker_list_stream("file:///jffs/settings/savedqueues.rsq#17", "RINCON_X", start="track:3"))
    main._RADIO_SESSIONS.pop(answer["session"])
    assert answer["index"] == 2 and answer["url"].endswith("track:3.mp3")


def test_a_sonos_playlist_can_start_at_a_row_picked_on_its_page(monkeypatch):
    # The library file ahead of it is left out of the list, so a row's place on the page is not its place here.
    rows = [_row("x-file-cifs://nas/music/a.flac", "On the share"),
            *(_row(f"x-sonos-http:track%3a{n}.flac?sid=212", f"Song {n}") for n in range(1, 4))]
    _playlist_household(monkeypatch, rows)
    source = "file:///jffs/settings/savedqueues.rsq#17"
    for picked, index in ((rows[2].id, 1), (rows[3].id, 2), ("gone", 0)):
        answer = asyncio.run(main._speaker_list_stream(source, "RINCON_X", start=picked))
        main._RADIO_SESSIONS.pop(answer["session"])
        assert answer["index"] == index


def test_a_row_picked_that_this_room_cannot_fetch_says_why(monkeypatch):
    """It is no place in the list to start at, and the playlist's first song played in its stead."""
    rows = [_row("x-sonos-http:track%3a1.flac?sid=212", "Song 1"),
            _row("x-file-cifs://nas/music/a.flac", "On the share"),
            _row("x-sonos-spotify:spotify%3atrack%3aabc?sid=212&sn=1", "In the service's own scheme")]
    served = _playlist_household(monkeypatch, rows)
    source, held = "file:///jffs/settings/savedqueues.rsq#17", len(main._RADIO_SESSIONS)
    picked = lambda row: asyncio.run(main._speaker_list_stream(source, "RINCON_X", start=row.id))  # noqa: E731
    assert picked(rows[1]) == {"url": "", "reason": "needs-speaker"}
    assert picked(rows[2]) == {"url": "", "reason": "service-refused", "service": "Plex"}
    # Nothing was asked for in its place, and no list was begun.
    assert served == [] and len(main._RADIO_SESSIONS) == held
    _playlist_household(monkeypatch, rows, token="")
    assert picked(rows[0]) == {"url": "", "reason": "needs-link", "service": "Plex"}


def test_a_sonos_playlist_of_library_files_or_an_unlinked_service_says_why(monkeypatch):
    _playlist_household(monkeypatch, [_row("x-file-cifs://nas/music/a.flac", "On the share")])
    answer = asyncio.run(main._speaker_list_stream("file:///jffs/settings/savedqueues.rsq#17", "RINCON_X"))
    assert answer == {"url": "", "reason": "needs-speaker"}
    _playlist_household(monkeypatch, [_row("x-sonos-http:track%3a1.flac?sid=212", "Song 1")], token="")
    answer = asyncio.run(main._speaker_list_stream("file:///jffs/settings/savedqueues.rsq#17", "RINCON_X"))
    assert answer == {"url": "", "reason": "needs-link", "service": "Plex"}
    # Anything else is not a Sonos playlist and is left to the other routes.
    assert asyncio.run(main._speaker_list_stream("x-rincon-cpcontainer:1004206calbum?sid=212", "RINCON_X")) is None
    assert main._didl_seconds("1:02:03") == 3723 and main._didl_seconds("") == 0


# --- A whole playlist or album added ------------------------------------------------------------

def test_a_sonos_playlist_added_to_the_list_adds_each_of_its_tracks(monkeypatch):
    rows = [_row(f"x-sonos-http:track%3a{n}.flac?sid=212", f"Song {n}") for n in (7, 8)]
    _playlist_household(monkeypatch, rows)
    session = _session(3, pos=1)
    listing = _edit(session, action="add", uri="file:///jffs/settings/savedqueues.rsq#17", zone="RINCON_X")
    assert [t["title"] for t in listing["queue"]] == ["Song 1", "Song 2", "Song 3", "Song 7", "Song 8"]
    assert listing["index"] == 1 and listing.get("reason", "") == ""
    assert main._track_context(session, session["tracks"][4]) == {"endpoint": "ctx"}
    # Play Next puts them after the playing track, in the playlist's order.
    listing = _edit(session, action="add", uri="file:///jffs/settings/savedqueues.rsq#17", zone="RINCON_X", next=True)
    assert [t["title"] for t in listing["queue"]][2:4] == ["Song 7", "Song 8"]


def test_a_sonos_playlist_with_nothing_this_room_can_fetch_says_why(monkeypatch):
    _playlist_household(monkeypatch, [_row("x-file-cifs://nas/music/a.flac", "On the share")])
    listing = _edit(_session(2, pos=0), action="add", uri="file:///jffs/settings/savedqueues.rsq#17", zone="RINCON_X")
    assert listing["reason"] == "needs-speaker" and len(listing["queue"]) == 2


def test_a_service_album_added_to_the_list_adds_each_of_its_tracks(monkeypatch):
    _playlist_household(monkeypatch, [])

    async def listing(session):
        assert session["station"] == "album:5" and session["smapi"] == {"endpoint": "ctx"}
        return [_item(n) for n in (5, 6)]

    monkeypatch.setattr(main, "_album_tracks", listing)
    started = asyncio.run(main.stream_queue_start(main.BrowserQueueStart(
        uri="x-rincon-cpcontainer:1004206calbum%3a5?sid=212", zone="RINCON_X")))
    try:
        assert [t["title"] for t in started["queue"]] == ["Song 5", "Song 6"] and started["playing"] is False
    finally:
        main._RADIO_SESSIONS.pop(started["session"], None)


# --- The page's list given back after a reload ---------------------------------------------------

def test_a_list_restored_with_the_page_is_rebuilt_from_its_rows(monkeypatch):
    rows = [_row(f"x-sonos-http:track%3a{n}.flac?sid=212", f"Song {n}") for n in (1, 2)]
    _playlist_household(monkeypatch, rows)
    playlist = "file:///jffs/settings/savedqueues.rsq#17"
    page = [main.BrowserQueueRow(uri="track:1", title="Song 1", art="/api/art?u=https%3A%2F%2Fart.example%2F1.jpg",
                                 duration="0:03:23"),                       # saved before rows named a sid
            main.BrowserQueueRow(uri="track:2", sid=212, title="Song 2"),
            main.BrowserQueueRow(uri="x-sonos-http:track%3a9.flac?sid=212", title="Song 9"),   # added on the page
            main.BrowserQueueRow(uri=playlist, title="Screenshots")]       # a playlist left as one row
    answer = asyncio.run(main.stream_queue_rebuild(main.BrowserQueueRebuild(
        rows=page, zone="RINCON_X", source=playlist, index=1)))
    held = main._RADIO_SESSIONS.pop(answer["session"])
    assert [t["title"] for t in answer["queue"]] == ["Song 1", "Song 2", "Song 9", "Song 1", "Song 2"]
    assert answer["index"] == 1 and answer["playing"] is False and answer["reason"] == ""
    assert all(t["sid"] == 212 for t in answer["queue"])
    assert held["tracks"][0].art == "https://art.example/1.jpg" and held["tracks"][0].duration == 203
    assert held["tracks"][2].id == "track:9"
    assert main._track_context(held, held["tracks"][2]) == {"endpoint": "ctx"}


def test_a_row_with_no_service_to_fetch_it_leaves_the_page_its_copy(monkeypatch):
    _playlist_household(monkeypatch, [])
    answer = asyncio.run(main.stream_queue_rebuild(main.BrowserQueueRebuild(
        rows=[main.BrowserQueueRow(uri="track:1")], zone="RINCON_X")))
    assert answer == {"reason": "needs-speaker"}
    _playlist_household(monkeypatch, [], token="")
    answer = asyncio.run(main.stream_queue_rebuild(main.BrowserQueueRebuild(
        rows=[main.BrowserQueueRow(uri="track:1", sid=212)], zone="RINCON_X")))
    assert answer == {"reason": "needs-link", "service": "Plex"}


@pytest.mark.parametrize("ask", [
    lambda: main.stream_for_browser("x-sonos-http:track%3a1.flac?sid=212", "RINCON_X"),
    lambda: main.stream_queue_rebuild(main.BrowserQueueRebuild(rows=[main.BrowserQueueRow(uri="track:1", sid=212)], zone="RINCON_X"))])
def test_a_song_asked_for_before_the_speakers_are_found_waits_for_them(monkeypatch, ask):
    """A page that was playing when Sonora restarted asks again as soon as Sonora answers."""
    _playlist_household(monkeypatch, [])

    async def followed(url, depth=2, headers=None, unlock=None):
        return {"url": url, "reason": ""}

    monkeypatch.setattr(main, "_followed", followed)
    ctl = main.controller()
    ctl.ready, known = asyncio.Event(), ctl.household_of
    ctl.household_of, ctl.ordered_households = (lambda _zone: None), (lambda: [])

    async def start():
        asked = asyncio.create_task(ask())
        await asyncio.sleep(0.05)
        early = asked.done()
        ctl.household_of = known
        ctl.ready.set()
        return early, await asked

    early, answer = asyncio.run(start())
    main._RADIO_SESSIONS.pop(answer.get("session", ""), None)
    assert not early and answer["reason"] == ""


# --- The speaker a song was browsed through ------------------------------------------------------

def _homes(answer):
    return [t.get("from_zone") for t in answer["queue"]]


def test_each_song_names_the_speaker_it_was_browsed_through(monkeypatch):
    """The room is in no household, so what a song's service is asked, and the favorites it goes in, are that one's."""
    rows = [_row(f"x-sonos-http:track%3a{n}.flac?sid=212", f"Song {n}") for n in (1, 2)]
    _playlist_household(monkeypatch, rows)
    playlist = "file:///jffs/settings/savedqueues.rsq#17"
    opened = asyncio.run(main._speaker_list_stream(playlist, "RINCON_X"))
    try:
        assert _homes(opened) == ["RINCON_X", "RINCON_X"]
        # A song added from another system keeps its own, whatever the list was opened from.
        _resolving(monkeypatch)
        added = asyncio.run(main.stream_queue_edit(opened["session"], main.BrowserQueueEdit(
            action="add", uri="x-sonos-http:track:8", zone="RINCON_Y")))
        assert _homes(added) == ["RINCON_X", "RINCON_X", "RINCON_Y"]
    finally:
        main._RADIO_SESSIONS.pop(opened["session"], None)
    # Given back after a reload, each row is still where it was from; one that never said is the list's.
    page = [main.BrowserQueueRow(uri="track:1", sid=212, from_zone="RINCON_Y"), main.BrowserQueueRow(uri="track:2", sid=212)]
    back = asyncio.run(main.stream_queue_rebuild(main.BrowserQueueRebuild(rows=page, zone="RINCON_X")))
    main._RADIO_SESSIONS.pop(back["session"], None)
    assert _homes(back) == ["RINCON_Y", "RINCON_X"]


def test_an_albums_songs_name_the_speaker_the_album_was_browsed_through(monkeypatch):
    _playlist_household(monkeypatch, [])

    async def listing(session):
        return [_item(n) for n in (5, 6)]

    monkeypatch.setattr(main, "_album_tracks", listing)
    opened = asyncio.run(main._service_stream("x-rincon-cpcontainer:1004206calbum%3a5?sid=212", "RINCON_X"))
    main._RADIO_SESSIONS.pop(opened["session"], None)
    assert _homes(opened) == ["RINCON_X", "RINCON_X"]


# --- Songs of several services in one list -------------------------------------------------------

SERVICES = {212: "Plex", 188: "Tonewell"}


def _mixed(monkeypatch, refuses=()):
    """Two services that serve their own tracks, but for the ids in ``refuses``."""
    async def media_uri(*, item_id, service_name, **_):
        if item_id in refuses:
            raise SmapiError(service_name, "Server.NotAllowed", "")
        return {"url": f"https://{service_name.lower()}.example/{item_id}.mp3", "headers": {}}
    monkeypatch.setattr(main, "controller", lambda: SimpleNamespace(
        smapi=SimpleNamespace(get_media_uri=media_uri), remember_picture=lambda *_: None))


def _of(answer):
    return answer["service"], answer["sid"]


def test_each_song_of_a_mixed_list_says_which_service_it_is_from(monkeypatch):
    """A song playing and one added from another service make a list of both. The page named every
    song after the one added, so its logo and its rating buttons were the other service's."""
    async def browser_track(uri, zone):
        sid = int(uri.rsplit("sid=", 1)[1])
        return {"item": _item(uri.split(":")[1].split("?")[0]), "context": {"service_name": SERVICES[sid]}, "sid": sid,
                "service": SimpleNamespace(name=SERVICES[sid]), "household": SimpleNamespace(id="HH")}
    _mixed(monkeypatch)
    monkeypatch.setattr(main, "_browser_track", browser_track)
    started = asyncio.run(main.stream_queue_start(main.BrowserQueueStart(
        uri="x-sonos-http:2?sid=188", zone="Z", now_uri="x-sonos-http:1?sid=212", now_zone="Z")))
    session = started["session"]
    try:
        assert _of(asyncio.run(main.stream_jump(session, 0))) == ("Plex", 212)
        assert _of(asyncio.run(main.stream_next(session))) == ("Tonewell", 188)
        assert _of(asyncio.run(main.stream_jump(session, 0))) == ("Plex", 212)
    finally:
        main._RADIO_SESSIONS.pop(session, None)


def _mixed_playlist(monkeypatch, refuses=()):
    rows = [_row("x-sonos-http:track%3a1.mp3?sid=212", "Song 1"), _row("x-sonos-http:track%3a2.mp3?sid=188", "Song 2")]
    _playlist_household(monkeypatch, rows)
    ctl = main.controller()
    _mixed(monkeypatch, refuses)
    ctl.smapi = main.controller().smapi
    monkeypatch.setattr(main, "controller", lambda: ctl)

    async def cached(_ctl, _household, sid):
        return SimpleNamespace(name=SERVICES[sid], id=sid, auth="DeviceLink", endpoint="e")

    async def context(_household, service, _ctl, _creds):
        return {"service_name": service.name}
    monkeypatch.setattr(main, "_cached_service", cached)
    monkeypatch.setattr(main, "_service_context", context)


def test_a_sonos_playlist_begun_at_another_services_song_says_so(monkeypatch):
    _mixed_playlist(monkeypatch)
    source = "file:///jffs/settings/savedqueues.rsq#17"
    for start, service in (("", ("Plex", 212)), ("track:2", ("Tonewell", 188))):
        answer = asyncio.run(main._speaker_list_stream(source, "RINCON_X", start=start))
        main._RADIO_SESSIONS.pop(answer["session"])
        assert _of(answer) == service and [t["sid"] for t in answer["queue"]] == [212, 188]


def test_the_service_that_refuses_a_playlists_song_is_the_one_named(monkeypatch):
    _mixed_playlist(monkeypatch, refuses=("track:2",))
    held = len(main._RADIO_SESSIONS)
    answer = asyncio.run(main._speaker_list_stream("file:///jffs/settings/savedqueues.rsq#17", "RINCON_X", start="track:2"))
    assert (answer["url"], answer["reason"], answer["service"]) == ("", "service-refused", "Tonewell")
    assert len(main._RADIO_SESSIONS) == held      # and no list was begun


# --- Songs this room cannot play, in a list with others ---------------------------------------

class Listed:
    """A list held for the page. ``songs`` is a letter to a song, its service (A, B, or C), and ``ways`` what comes of
    asking for the song at each place: refused, gone, protected, or no address; anything else plays."""

    def __init__(self, monkeypatch, songs, ways=None, pos=0):
        self.ways, self.asked, self.followed = ways or {}, [], []
        tracks = [_item(n) for n in range(len(songs))]
        self.session = {"tracks": tracks, "pos": pos, "smapi": {}, "at": 0, "playing": True,
                        "contexts": {t.id: {"service_name": songs[n]} for n, t in enumerate(tracks)},
                        "sids": {t.id: ord(songs[n]) for n, t in enumerate(tracks)}}

        async def media_uri(*, item_id, service_name):
            at = int(item_id.rsplit(":", 1)[1])
            self.asked.append(at)
            await asyncio.sleep(0)
            way = self.ways.get(at, "")
            if way == "refused":
                raise SmapiError(service_name, "Server.VelocityExceeded", "")
            if way == "gone":
                raise SmapiError(service_name, "Client.ItemNotFound", "")
            if way == "limited":
                raise SmapiError(service_name, "soap:Client.DeviceLimit", "SonosError 4", 4)
            if way == "lost":
                raise TimeoutError
            return {"url": "x-spotify://no" if way == "nothing" else f"https://a.example/{at}.mp3", "headers": {}}

        async def followed(url, depth=2, headers=None, unlock=None):
            at = int(url.rsplit("/", 1)[1].split(".")[0])
            self.followed.append(at)
            return {"url": "", "reason": "protected"} if self.ways.get(at) == "protected" else {"url": url, "reason": ""}

        monkeypatch.setattr(main, "controller", lambda: SimpleNamespace(
            smapi=SimpleNamespace(get_media_uri=media_uri), remember_picture=lambda *_: None))
        monkeypatch.setattr(main, "_followed", followed)
        monkeypatch.setitem(main._RADIO_SESSIONS, "mixed", self.session)

    def next(self):
        return asyncio.run(main.stream_next("mixed"))

    def jump(self, at):
        return asyncio.run(main.stream_jump("mixed", at))

    def turn(self, *places):
        return asyncio.run(main.stream_turn("mixed", main.BrowserTurns(turns=list(places))))


@pytest.mark.parametrize("way, reason", [("refused", "service-refused"), ("nothing", "service-refused"), ("lost", "service-refused"),
                                         ("gone", "gone"), ("protected", "protected"), ("limited", "stream-limit")])
def test_next_passes_over_a_song_it_cannot_play_and_names_it(monkeypatch, way, reason):
    """The room stopped at it without a word, though the song after it would have played."""
    held = Listed(monkeypatch, "ABA", {1: way})
    answer = held.next()
    assert answer["url"] == "https://a.example/2.mp3" and (answer["index"], answer["reason"]) == (2, "")
    assert answer["passed"] == [{"title": "Song 1", "reason": reason, "service": "B"}]
    assert held.session["pos"] == 2


def test_the_rest_of_a_service_that_refuses_is_passed_over_unasked(monkeypatch):
    # 25 songs asked for in turn ran a service's rate limit out. It is asked for two, and the others go on.
    held = Listed(monkeypatch, "A" + "B" * 25 + "C", {n: "refused" for n in range(1, 26)})
    answer = held.next()
    assert answer["index"] == 26 and held.asked == [1, 2, 26]
    assert [song["title"] for song in answer["passed"]] == ["Song 1", "Song 2"]


def test_a_song_refused_by_a_service_that_serves_the_others_is_only_that_song(monkeypatch):
    # A service may answer with a fault of its own for one song it will not give, and serve the rest.
    held = Listed(monkeypatch, "A" * 40, {n: "refused" for n in range(2, 40)}, pos=0)
    assert held.next()["index"] == 1
    held.asked.clear()
    assert held.next()["reason"] == "service-refused" and len(held.asked) == 5      # and still not every one of them
    held.ways.pop(5)
    assert held.next()["index"] == 5


@pytest.mark.parametrize("way, asked", [("refused", 2), ("nothing", 2), ("lost", 2), ("gone", 5), ("protected", 5), ("limited", 1)])
def test_a_list_of_one_service_is_asked_only_so_often(monkeypatch, way, asked):
    held = Listed(monkeypatch, "A" * 40, {n: way for n in range(1, 40)})
    answer = held.next()
    assert answer["url"] == "" and answer["reason"] in ("service-refused", "stream-limit", way)
    assert (answer["service"], answer["title"], len(held.asked)) == ("A", "Song 1", asked)
    # Nothing was found, so the list is where it was, and is asked anew the next time.
    assert held.session["pos"] == 0
    held.ways.clear()
    assert held.next()["index"] == 1


def test_a_song_gone_or_protected_says_nothing_of_the_ones_after_it(monkeypatch):
    held = Listed(monkeypatch, "AAAAA", {1: "protected", 2: "gone", 3: "protected"})
    assert held.next()["index"] == 4 and held.asked == [1, 2, 3, 4]


def test_the_end_of_a_list_is_the_end_and_no_refusal(monkeypatch):
    held = Listed(monkeypatch, "AB", pos=1)
    answer = held.next()
    assert (answer["url"], answer["reason"]) == ("", "ended") and "passed" not in answer
    assert held.asked == [] and held.session["pos"] == 1


@pytest.mark.parametrize("way, reason", [("refused", "service-refused"), ("nothing", "service-refused"), ("gone", "gone"), ("protected", "protected")])
def test_a_song_picked_that_cannot_play_says_why_and_no_other_plays(monkeypatch, way, reason):
    held = Listed(monkeypatch, "AABA", {2: way}, pos=1)
    answer = held.jump(2)
    assert (answer["url"], answer["reason"], answer["service"]) == ("", reason, "B")
    assert held.asked == [2] and held.session["pos"] == 1      # what was playing keeps its place
    assert held.jump(3)["index"] == 3


def test_a_shuffled_list_goes_by_its_own_turns(monkeypatch):
    """Next asked for the same song again for as long as the shuffled order had it next."""
    held = Listed(monkeypatch, "ABABAB", {1: "refused", 3: "refused", 5: "refused"}, pos=2)
    answer = held.turn(3, 5, 1, 0, 4)
    assert answer["index"] == 0 and held.asked == [3, 5, 0] and held.session["pos"] == 0
    # Round to the start again, down to the one song that plays.
    held.ways.update({0: "protected", 4: "gone"})
    assert held.turn(3, 1, 0, 4, 2)["index"] == 2
    assert held.turn(3, 1)["reason"] == "service-refused" and held.session["pos"] == 2


def test_turns_are_places_in_the_list(monkeypatch):
    held = Listed(monkeypatch, "AB")
    for places in ((), (2,), (0, -1)):
        with pytest.raises(HTTPException) as caught:
            held.turn(*places)
        assert caught.value.status_code == 400
    main._RADIO_SESSIONS.pop("mixed")
    with pytest.raises(HTTPException) as caught:
        held.turn(0)
    assert caught.value.status_code == 404


def test_a_list_edited_while_a_song_is_asked_for_keeps_its_places(monkeypatch):
    held = Listed(monkeypatch, "ABAAA", {1: "refused"})

    async def edited():
        asking = asyncio.create_task(main.stream_next("mixed"))
        while held.asked != [1, 2]:
            await asyncio.sleep(0)
        del held.session["tracks"][1]            # the song passed over, taken out while the one after it is asked for
        return await asking

    answer = asyncio.run(edited())
    assert answer["track"]["title"] == "Song 2" and answer["index"] == held.session["pos"] == 1


def test_a_song_of_a_list_is_looked_at_once(monkeypatch):
    held = Listed(monkeypatch, "AA")
    assert held.next()["url"] and held.followed == [1]
    assert held.jump(0)["url"] and held.followed == [1, 0]


def test_a_playlist_whose_first_song_is_refused_begins_at_the_next(monkeypatch):
    _mixed_playlist(monkeypatch, refuses=("track:1",))
    answer = asyncio.run(main._speaker_list_stream("file:///jffs/settings/savedqueues.rsq#17", "RINCON_X"))
    main._RADIO_SESSIONS.pop(answer["session"])
    assert answer["index"] == 1 and _of(answer) == ("Tonewell", 188) and len(answer["queue"]) == 2
    assert answer["passed"] == [{"title": "Song 1", "reason": "service-refused", "service": "Plex"}]


def test_a_stations_next_song_that_cannot_play_here_says_whose_it_is(monkeypatch):
    """The reason was blanked on the way out, and the station stopped without a word."""
    async def track(_session):
        return {"url": "https://a.example/1.m3u8", "track": {"title": "Song 1"}, "account": ""}

    async def followed(url, depth=2, headers=None, unlock=None):
        return {"url": "", "reason": "protected"}
    monkeypatch.setattr(main, "_radio_track", track)
    monkeypatch.setattr(main, "_followed", followed)
    monkeypatch.setitem(main._RADIO_SESSIONS, "station", {"station": "s", "queue": [], "at": 0, "service": "Mixdown"})
    answer = asyncio.run(main.stream_next("station"))
    assert (answer["url"], answer["reason"], answer["service"]) == ("", "protected", "Mixdown")
    assert answer["track"]["title"] == "Song 1"


# --- Songs asked for faster than they are found -----------------------------------------------

def test_of_two_songs_asked_for_the_list_is_put_on_the_last(monkeypatch):
    """The first one's answer, coming in last, put the list on that song, and what followed was the song after it."""
    held = Listed(monkeypatch, "AAAAAAA")
    look = main._listed_track

    async def both():
        slow = asyncio.Event()

        async def track(session, item, known=False):
            if item is held.session["tracks"][2]:
                await slow.wait()
            return await look(session, item, known=known)

        monkeypatch.setattr(main, "_listed_track", track)
        first = asyncio.create_task(main.stream_jump("mixed", 2))
        await asyncio.sleep(0)
        second = await main.stream_jump("mixed", 5)
        slow.set()
        return (await first)["index"], second["index"]

    assert asyncio.run(both()) == (2, 5)          # each is answered; the page takes the one it asked for last
    assert held.session["pos"] == 5 and held.next()["index"] == 6


@pytest.mark.parametrize("edit, place", [
    ({"action": "remove", "index": 0}, 0), ({"action": "remove", "index": 3}, 1), ({"action": "move", "start": 1, "insert_before": 5}, 4)])
def test_an_edit_goes_by_the_song_the_page_has_on(edit, place):
    """The list is on the last song it answered for. The page may have let that one go: the room was stopped first."""
    session = _session(5, pos=4)
    listing = _edit(session, **edit, at=1, on=session["tracks"][1].id)
    assert (listing["index"], listing["playing"]) == (place, True)
    assert session["tracks"][place].title == "Song 2"


def test_a_song_another_edit_has_moved_is_found_by_its_id():
    session = _session(5, pos=2)
    session["tracks"].insert(4, session["tracks"][2])                      # the same song twice
    assert _edit(session, action="remove", index=5, at=3, on=session["tracks"][2].id)["index"] == 2
    assert _edit(_session(5, pos=2), action="remove", index=4, at=1, on="track:gone")["index"] == 2


def test_an_account_playing_elsewhere_is_said_to_be_and_not_that_its_service_refuses(monkeypatch):
    """Amazon Music plays in one place at a time, and past that the room said it never plays outside Sonos."""
    asked = []

    async def media_uri(*, item_id, **_login):
        asked.append(item_id)
        raise SmapiError("Amazon Music", "soap:Client.DeviceLimit", "SonosError 4", 4)

    async def metadata(**_login):
        return SimpleNamespace(items=[SimpleNamespace(id=f"t{n}", is_container=False) for n in range(4)])

    ctl = SimpleNamespace(smapi=SimpleNamespace(get_media_uri=media_uri, get_metadata=metadata), household_of=lambda _zone: "house")

    async def service(*_a):
        return SimpleNamespace(id=201, name="Amazon Music", auth="AppLink")

    async def login(*_a):
        return {}, ""

    monkeypatch.setattr(main, "controller", lambda: ctl)
    monkeypatch.setattr(main, "_cached_service", service)
    monkeypatch.setattr(main, "_stream_login", login)
    want = {"url": "", "reason": "stream-limit", "service": "Amazon Music"}
    assert asyncio.run(main._service_stream("x-sonos-http:song.mp4?sid=201&flags=8224&sn=1", "Z")) == want
    # A station asks for one song and stops there: it is the account, and not the song.
    asked.clear()
    station = {"station": "s", "queue": [], "index": 0, "smapi": {}, "service": "Amazon Music"}
    assert asyncio.run(main._radio_track(station)) == want and asked == ["t0"]
