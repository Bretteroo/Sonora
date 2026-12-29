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


def _item(n, duration=203):
    return SimpleNamespace(id=f"track:{n}", title=f"Song {n}", artist="TWRP", album="Guardians of the Zone",
                           art="", duration=duration, is_container=False)


def test_a_queue_entry_looks_like_a_speakers_queue_item():
    entry = main._queue_entry(_item(3), 3)
    assert entry["title"] == "Song 3" and entry["kind"] == "track" and entry["is_container"] is False
    assert entry["duration"] == "0:03:23"
    assert entry["track_number"] == 3


def test_a_jump_moves_to_the_chosen_track_and_skips_what_will_not_play(monkeypatch):
    served = []

    async def media_uri(*, item_id, **_):
        served.append(item_id)
        return {"url": "" if item_id == "track:2" else f"https://media.example/{item_id}.mp3", "headers": {}}

    fake = SimpleNamespace(smapi=SimpleNamespace(get_media_uri=media_uri), remember_picture=lambda *_: None)
    monkeypatch.setattr(main, "controller", lambda: fake)
    session = {"tracks": [_item(n) for n in range(1, 6)], "pos": -1, "smapi": {}, "at": 0}

    first = asyncio.run(main._album_track(session))
    assert first["index"] == 0 and first["track"]["title"] == "Song 1"
    session["pos"] = 1 - 1            # what /api/stream/jump sets for index 1
    second = asyncio.run(main._album_track(session))
    assert second["index"] == 2       # Song 2 had no URL and was passed over
    session["pos"] = 4
    assert asyncio.run(main._album_track(session)) is None   # past the end: the album is over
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
                "service": SimpleNamespace(name="Plex"), "household": SimpleNamespace(id="HH")}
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


def test_a_jump_to_a_track_the_service_will_not_serve_leaves_the_place_and_names_the_service(monkeypatch):
    session = _session(n=5, pos=3)
    session["smapi"] = {"service_name": "Tonewell"}
    main._RADIO_SESSIONS["list"] = session

    async def refused(held):
        held["pos"] += 1
        return None

    monkeypatch.setattr(main, "_album_track", refused)
    try:
        answer = asyncio.run(main.stream_jump("list", 4))
    finally:
        main._RADIO_SESSIONS.pop("list", None)
    assert answer == {"url": "", "reason": "service-refused", "service": "Tonewell", "session": "list"}
    assert session["pos"] == 3


# --- Songs of several services in one list -------------------------------------------------------

SERVICES = {212: "Plex", 188: "Tonewell"}


def _mixed(monkeypatch, refuses=()):
    """Two services that serve their own tracks, but for the ids in ``refuses``."""
    async def media_uri(*, item_id, service_name, **_):
        if item_id in refuses:
            raise SmapiError(service_name, "Server.NotAllowed", "")
        return {"url": f"https://{service_name.lower()}.example/{item_id}.mp3", "headers": {}}

    async def followed(_url):
        return {}
    monkeypatch.setattr(main, "controller", lambda: SimpleNamespace(
        smapi=SimpleNamespace(get_media_uri=media_uri), remember_picture=lambda *_: None))
    monkeypatch.setattr(main, "_followed", followed)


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
    answer = asyncio.run(main._speaker_list_stream("file:///jffs/settings/savedqueues.rsq#17", "RINCON_X", start="track:2"))
    assert answer == {"url": "", "reason": "service-refused", "service": "Tonewell"}
