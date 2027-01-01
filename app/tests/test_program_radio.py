"""Stations a service serves from a radio endpoint of its own, played to This browser.

The answers are shaped as the services sent them on 2026-12-30, without their
addresses: JazzGroove.org's songs come with one, Pandora's by name only, and
Sonos Radio's in pieces.
"""

import asyncio
import json
import uuid
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from backend import main
from backend.sonos import controller as kept
from backend.sonos.programradio import Program, ProgramRadio, RadioError, parse_window
from backend.sonos.smapi import SmapiError


def _item(n, **track):
    return {"id": f"item:{n}", "track": {"mediaUrl": f"https://media.example/{n}.m4a", "contentType": "audio/mp4",
                                         "name": f"Song {n}", "durationMillis": 200000 + n * 1000,
                                         "artist": {"name": "Stan Getz"}, "album": {"name": "Sax Moods"}, **track}}


def _said(*items, **more):
    return {"contextVersion": "CV:1", "queueVersion": "QV:1", "items": list(items), **more}


class Service:
    """A radio endpoint: what it answers each request with, and what it was asked."""

    def __init__(self, *answers, context=None):
        self.answers, self.asked, self.reports = list(answers), [], []
        self.context_answer = context or {}

    def request(self, method, url, headers=None, json=None, timeout=None):
        what = url.path.rpartition("/")[2]
        self.asked.append(SimpleNamespace(what=what, url=url, headers=headers, **{"reason": "", "itemId": "", **url.query}))
        if json is not None:
            self.reports.append(json["items"][0])
            return _Reply(200, {})
        if what == "context":
            return _Reply(200, self.context_answer)
        said = self.answers.pop(0) if self.answers else _said()
        return said if isinstance(said, _Reply) else _Reply(200, said)

    @property
    def reasons(self):
        return [(one.reason, one.itemId) for one in self.asked if one.what == "itemWindow"]


class _Reply:
    def __init__(self, status, said, headers=None):
        self.status, self.said, self.headers = status, said, headers or {}

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        return False

    async def text(self):
        return self.said if isinstance(self.said, str) else json.dumps(self.said)


@pytest.fixture
def play(monkeypatch):
    """Play a station of ``service``: gives the first answer, and a way to ask for the next."""
    sessions = {}

    def begin(service, *, addresses=None, filtered=False, token="T", manifest="https://radio.example/v2.3/radio/", version="2.3"):
        async def media_uri(*, item_id, **_):
            said = (addresses or {}).get(item_id)
            if isinstance(said, Exception):
                raise said
            return {"url": said or "", "headers": {}}

        async def endpoint(_manifest):
            return manifest, version

        async def metadata(**_):
            return None

        fake = SimpleNamespace(
            programs=ProgramRadio(service), presentation=SimpleNamespace(radio_endpoint=endpoint),
            smapi=SimpleNamespace(get_media_uri=media_uri, get_media_metadata=metadata, filters=lambda _h: filtered,
                                  household_for=lambda household, _token: household,
                                  account_identity=lambda *_: None),
            remember_picture=lambda *_: None, households={})
        monkeypatch.setattr(main, "controller", lambda: fake)
        home, provider = SimpleNamespace(id="Sonos_home"), SimpleNamespace(id=314, name="Example", manifest_uri="m")
        first = asyncio.run(main._program_session(
            "x-sonosapi-radio:mix%3A1?sid=314&flags=8300&sn=70", home, provider,
            {"token": token, "key": "", "household_id": "Sonos_home"}, "mix:1"))
        sessions["key"] = first and first.get("session")
        sessions["fake"] = fake
        return first

    def then(at, why="next"):
        return asyncio.run(main.stream_next(sessions["key"], at=at, why=why))

    def tell(**body):
        return asyncio.run(main.stream_played(sessions["key"], main.Played(**body)))

    yield SimpleNamespace(begin=begin, then=then, tell=tell, sessions=sessions,
                          held=lambda: main._RADIO_SESSIONS[sessions["key"]])
    main._RADIO_SESSIONS.pop(sessions.get("key"), None)


def test_a_station_plays_from_its_services_own_endpoint(play):
    """Radio Paradise has no getMediaURI and JazzGroove.org answers it with nothing."""
    service = Service(_said(_item(1), _item(2)), context={"playbackPolicies": {"canSkip": False, "canSeek": False}})
    first = play.begin(service)
    assert first["url"] == "https://media.example/1.m4a" and first["service"] == "Example"
    assert (first["track"]["title"], first["track"]["artist"], first["track"]["album"]) == ("Song 1", "Stan Getz", "Sax Moods")
    assert first["track"]["duration"] == 201 and first["track"]["mime"] == "audio/mp4"
    assert first["program"]["item"] == "item:1"
    assert (first["program"]["skip"], first["program"]["seek"], first["program"]["back"]) == (False, False, False)
    # The station's id is one part of the address, colons and all.
    assert str(service.asked[0].url).startswith("https://radio.example/v2.3/radio/mix%3A1/itemWindow?")
    # The rules are asked for with the versions the songs came with, which Sonos Radio insists on.
    assert service.asked[1].what == "context" and service.asked[1].url.query["contextVersion"] == "CV:1"


def test_what_a_station_says_of_its_song_is_kept(play, monkeypatch):
    monkeypatch.setattr(kept, "GIVEN_SONGS", {})
    first = play.begin(Service(_said(_item(1), _item(2))))
    song = kept.GIVEN_SONGS[314, first["track"]["id"]]
    assert (song.title, song.artist, song.album) == ("Song 1", "Stan Getz", "Sax Moods")


def test_a_listening_has_an_id_that_names_nobody(play):
    """The same in all that is asked and reported of it, and another for the next."""
    ids = []
    for _ in range(2):
        service = Service(*[_said(_item(1), _item(2))] * 2)
        play.begin(service)
        play.then("item:1")
        play.tell(item="item:1", kind="final", played=2000)
        assert [one.what for one in service.asked] == ["itemWindow", "context", "itemWindow", "timePlayed"]
        mine = {one.headers["X-Sonos-Playback-Id"] for one in service.asked}
        assert len(mine) == 1
        ids.append(mine.pop())
        assert not any("sonora" in str(said).lower() for one in service.asked for said in one.headers.values())
        # Nor is the household named to a service that answers without.
        assert not any("X-Sonos-Device-Id" in one.headers for one in service.asked)
    assert ids[0] != ids[1] and all(str(uuid.UUID(one)) == one for one in ids)


def test_the_household_is_named_to_a_service_that_insists(play):
    """Amazon Music answers 401 in every form of the login until it is."""
    class Insists(Service):
        def request(self, method, url, headers=None, json=None, timeout=None):
            reply = super().request(method, url, headers, json, timeout)
            if headers.get("X-Sonos-Device-Id") == "Sonos_home":
                return reply
            if url.path.endswith("itemWindow"):
                self.answers.insert(0, _said(_item(1), _item(2)))
            return _Reply(401, {})

    service = Insists(_said(_item(1), _item(2)))
    assert play.begin(service)["url"]
    told = lambda: [(one.what, one.headers.get("Authorization"), "X-Sonos-Device-Id" in one.headers) for one in service.asked]
    assert told() == [("itemWindow", "T", False), ("itemWindow", "Bearer T", False), ("itemWindow", None, False),
                      ("itemWindow", "T", True), ("context", "T", True)]
    # It has shown what it wants, and is not made to refuse again.
    service.answers = [_said(_item(1), _item(2))]
    play.then("item:1")
    assert told()[5:] == [("itemWindow", "T", True)]


def test_a_refusal_after_an_answer_is_not_put_down_to_the_missing_id(play):
    """A skip refused, or a login run out, is asked about once: the service has answered without the id."""
    service = Service(_said(_item(1), _item(2)), _Reply(404, {}))
    play.begin(service)
    with pytest.raises(HTTPException):
        play.then("item:1", "skip")
    assert [one.what for one in service.asked] == ["itemWindow", "context", "itemWindow"]


def test_the_login_goes_as_each_service_takes_it(play):
    """Radio Paradise takes the token by itself, JazzGroove.org only after ``Bearer``, and
    Sonos Radio turns the one an S2 system holds down but answers without any."""
    for wanted, forms in (("T", ["T"]), ("Bearer T", ["T", "Bearer T"]), (None, ["T", "Bearer T", None])):
        class Fussy(Service):
            def request(self, method, url, headers=None, json=None, timeout=None):
                reply = super().request(method, url, headers, json, timeout)
                return reply if headers.get("Authorization") == wanted else self._no(url)

            def _no(self, url):
                if url.path.endswith("itemWindow"):
                    self.answers.insert(0, _said(_item(1), _item(2)))
                return _Reply(401, {})

        service = Fussy(_said(_item(1), _item(2)))
        assert play.begin(service)["url"]
        windows = [one.headers.get("Authorization") for one in service.asked if one.what == "itemWindow"]
        assert windows == forms
        # What it took once is what it is shown from then on.
        service.answers = [_said(_item(1), _item(2))]
        play.then("item:1")
        assert service.asked[-1].headers.get("Authorization") == wanted


def test_a_song_named_without_an_address_is_asked_for_as_any_other(play):
    """Pandora's window names its songs, and SMAPI's getMediaURI gives each its address."""
    named = _item(1, mediaUrl="", id={"objectId": "TR:1"})
    service = Service(_said(named))
    first = play.begin(service, addresses={"TR:1": "https://audio.example/access/1"})
    assert first["url"] == "https://audio.example/access/1"
    assert first["track"]["id"] == "TR:1"                 # what its rating is asked for by
    assert first["program"]["item"] == "item:1"           # what the station knows it by


def test_a_service_without_such_an_endpoint_is_asked_the_usual_way(play):
    service = Service()
    assert play.begin(service, manifest="", version="") is None
    assert play.begin(service, manifest="http://radio.example/v2.1") is None      # no login goes out in the clear
    assert service.asked == []
    # Nor does one whose endpoint will not answer keep the station from being asked for as before.
    assert play.begin(Service(_Reply(404, "no such thing"))) is None
    assert play.begin(Service(_Reply(200, "<html>"))) is None


def test_playing_somewhere_else_already_is_said(play):
    service = Service(_Reply(403, {}, {"X-Rejected-Reason": "ANOTHER_STREAM_BEING_PLAYED"}))
    assert play.begin(service) == {"url": "", "reason": "stream-limit", "service": "Example"}


def test_a_broadcast_is_joined_where_it_is(play):
    """Radio Paradise's main mix names a song and how far in it is."""
    service = Service(_said(_item(1), _item(2), windowPlayhead={"itemId": "item:2", "positionMillis": 36000}))
    first = play.begin(service)
    assert first["program"]["item"] == "item:2" and first["from"] == 36


def _left(item, seconds, *songs):
    """A station of songs of 201, 202, and 203 seconds that says this listener is ``seconds`` into ``item``."""
    return _said(*(songs or (_item(1), _item(2), _item(3))), windowPlayhead={"itemId": item, "positionMillis": seconds * 1000})


def test_a_station_left_a_while_ago_is_joined_where_it_is_by_now(play):
    """Radio Paradise counts on from the song this listener was last at, past its end and all."""
    joined = lambda *said: (lambda a: (a["program"]["item"], a.get("from")))(play.begin(Service(_left(*said))))
    assert joined("item:1", 200) == ("item:1", 200)
    assert joined("item:1", 201) == ("item:2", None)
    assert joined("item:1", 500) == ("item:3", 97)
    assert joined("item:2", 203) == ("item:3", 1)
    # Past everything it names, the last of it.
    assert joined("item:1", 5000) == ("item:3", None)
    # A song without a length may be anywhere in its course, and one with nothing after it is all there is.
    assert joined("item:1", 500, _item(1), _item(2, durationMillis=None), _item(3)) == ("item:2", None)
    assert joined("item:1", 500, _item(1, durationMillis=None), _item(2)) == ("item:1", 500)
    assert joined("item:1", 500, _item(1)) == ("item:1", 500)
    # Nor is a place in a song that is not there one in any other.
    assert joined("item:9", 500) == ("item:1", None)


def test_a_song_heard_to_its_end_is_followed_by_the_whole_of_the_next(play):
    """The service's clock may be past that end by then, or past the next song's after a pause."""
    service = Service(_said(_item(1), _item(2)), _left("item:1", 204), _left("item:1", 204), _left("item:1", 500), _left("item:2", 300),
                      _left("item:1", 500))
    play.begin(service)
    for why in ("early", "next", "skip", "next"):
        answer = play.then("item:1", why)
        assert (answer["program"]["item"], answer.get("from")) == ("item:2", None), why
    # After a pause longer than the station allows, it is joined where it is.
    later = play.then("item:1", "resume")
    assert (later["program"]["item"], later["from"]) == ("item:3", 97) and "same" not in later["program"]


def test_the_next_song_is_the_one_after_the_song_playing(play):
    service = Service(_said(_item(1), _item(2)), _said(_item(1), _item(2), _item(3)), _said(_item(2)), _said(_item(2), _item(3)))
    play.begin(service)
    assert play.then("item:1", "early")["program"]["item"] == "item:2"
    # At the window's end the service is asked what comes after it.
    assert play.then("item:2")["program"]["item"] == "item:3"
    assert service.reasons == [("load", ""), ("refresh", "item:1"), ("refresh", "item:2"), ("queueCompleted", "item:2")]
    assert [one.url.query["isExplicit"] for one in service.asked if one.what == "itemWindow"] == ["true", "false", "false", "false"]


def test_a_song_whose_id_changed_is_not_played_twice(play):
    """Sonos Radio renames the opening of a song once another has played ahead of it."""
    service = Service(_said(_item(1), _item(2), _item(3)), _said({**_item(1), "id": "item:1:mixed"}, _item(2), _item(3)))
    play.begin(service)
    assert play.then("item:1")["program"]["item"] == "item:2"


def test_a_song_in_pieces_is_one_song(play):
    """Sonos Radio cuts a song in three, none of which it gives a length."""
    def piece(n, name):
        return _item(n, name=name, durationMillis=None)
    pieces = [piece(1, "Bad Habits"), piece(2, "Bad Habits"), piece(3, "Bad Habits"), piece(4, "Hot in Herre")]
    service = Service(_said(*pieces), _said(*pieces), _said(*pieces), _said(*pieces), context={"playbackPolicies": {"limitedSkips": True}})
    assert "part" not in play.begin(service)["program"]
    assert play.then("item:1")["program"]["part"] is True
    assert "part" not in play.then("item:3")["program"]
    # Next leaves the song, and not only the piece of it playing.
    assert play.then("item:1", "skip")["program"]["item"] == "item:4"


def test_next_is_the_services_to_allow(play):
    limited = {"limitedSkipsState": {"skipsRemaining": 0, "skipLimitReached": True}}
    service = Service(_said(_item(1), _item(2)), _said(_item(1), _item(2)), _said(_item(2), _item(3), **limited), _Reply(304, ""))
    play.begin(service)
    assert play.then("item:1", "skip")["program"]["item"] == "item:2"
    for _ in range(2):          # said in the answer, and by the bare 304 the guide has it send after that
        refused = play.then("item:2", "skip")
        assert (refused["url"], refused["reason"]) == ("", "skip-limit")
    assert service.reasons[1:] == [("skipNext", "item:1"), ("skipNext", "item:2"), ("skipNext", "item:2")]


def test_a_song_may_have_rules_of_its_own(play):
    """An ad is not skipped on a station whose songs may be."""
    ad = {**_item(2, name=""), "policies": {"canSkip": False}}
    service = Service(_said(_item(1), ad), _said(_item(1), ad), context={"playbackPolicies": {"canSkip": True, "canSkipBack": True}})
    first = play.begin(service)["program"]
    assert first["skip"] is True and first["back"] is True and first["named"] is True
    second = play.then("item:1")["program"]
    assert second["skip"] is False and second["named"] is False


def test_what_cannot_be_played_is_passed_over(play):
    """A song gone, one with no address, and one the household's filter keeps out."""
    gone, bare = {**_item(1), "deleted": True}, _item(2, mediaUrl="", id={"objectId": "TR:2"})
    explicit = _item(3, tags=["TAG_EXPLICIT"])
    said = _said(gone, bare, explicit, _item(4))
    missing = {"TR:2": SmapiError("Example", "Client.ItemNotFound", "")}
    assert play.begin(Service(said), addresses=missing, filtered=True)["program"]["item"] == "item:4"
    assert play.begin(Service(said), addresses=missing)["program"]["item"] == "item:3"


def test_a_station_with_no_more_to_say_is_begun_once_more(play):
    """Pandora leaves an ad's place empty until it has heard that the song before it plays."""
    empty = {**_item(2), "deleted": True}
    service = Service(_said(_item(1)), _said(_item(1), empty), _said(_item(1), empty), _said(_item(1), empty), _said(_item(1), empty), _said(_item(7)))
    play.begin(service)
    # Asked for a little ahead of the end there is nothing yet, and nothing is begun for that.
    assert play.then("item:1", "early")["reason"] == "ended"
    assert play.then("item:1")["program"]["item"] == "item:7"
    assert [reason for reason, _ in service.reasons][-3:] == ["refresh", "queueCompleted", "load"]


def test_a_page_that_was_reloaded_goes_on_with_its_song(play):
    """It reported the song over as it went, so Pandora has moved on from it."""
    service = Service(_said(_item(1), _item(2)), _said(_item(2), _item(3)), _said(_item(2), _item(3)))
    play.begin(service)
    back = play.then("item:1", "back")
    assert back["program"]["item"] == "item:1" and back["url"].endswith("/1.m4a") and "from" not in back
    # And what follows it is what was to.
    assert play.then("item:1")["program"]["item"] == "item:2"


def test_a_long_pause_ends_where_the_service_says(play):
    renamed = {**_item(1), "id": "item:1:mixed"}
    service = Service(_said(_item(1), _item(2)), _said(renamed, _item(2)), _said(_item(5), _item(6)))
    play.begin(service)
    assert play.then("item:1", "resume")["program"]["same"] is True       # still at the song, by another id
    later = play.then("item:1", "resume")
    assert later["program"]["item"] == "item:5" and "same" not in later["program"]


def test_a_login_that_ran_out_is_renewed_and_shown_again(play, monkeypatch):
    class Expired(Service):
        def request(self, method, url, headers=None, json=None, timeout=None):
            reply = super().request(method, url, headers, json, timeout)
            return reply if headers.get("Authorization") == "NEW" else _Reply(401, {})

    async def cached(*_):
        return SimpleNamespace(id=314, name="Example")

    async def login(*_):
        return {"token": "NEW", "key": "", "household_id": "Sonos_home"}, ""

    monkeypatch.setattr(main, "_cached_service", cached)
    monkeypatch.setattr(main, "_stream_login", login)
    play.begin(Service(_said(_item(1), _item(2))), token="OLD")
    play.sessions["fake"].households["Sonos_home"] = SimpleNamespace(id="Sonos_home")
    play.sessions["fake"].programs = ProgramRadio(Expired(*[_said(_item(1), _item(2))] * 9))
    # The new login may be known only by its account's own form of the household's id.
    play.sessions["fake"].smapi.household_for = lambda household, token: f"{household}_beef" if token == "NEW" else household
    assert play.then("item:1")["program"]["item"] == "item:2"
    assert (play.held()["program"].token, play.held()["program"].household_id) == ("NEW", "Sonos_home_beef")


def test_a_service_that_does_not_answer_is_for_the_page_to_try_again(play):
    service = Service(_said(_item(1), _item(2)), _Reply(500, "Something went wrong"))
    play.begin(service)
    with pytest.raises(HTTPException) as caught:
        play.then("item:1")
    assert caught.value.status_code == 502


def test_a_station_left_playing_goes_on_paused(play):
    """Pandora stops after eight hours with nobody there."""
    service = Service(*[_said(_item(1), _item(2))] * 4, context={"playbackPolicies": {"playTtlSec": 28800}})
    play.begin(service)
    assert "hold" not in play.then("item:1")
    play.held()["touched"] -= 28801
    assert play.then("item:1")["hold"] is True
    assert "hold" not in play.then("item:1", "skip")         # somebody is


def test_the_listening_is_reported_as_a_speaker_would(play):
    service = Service(_said(_item(1), _item(2)), context={"reports": {"sendUpdateAfterMillis": 500, "periodicIntervalMillis": 20000}})
    first = play.begin(service)["program"]
    assert (first["first"], first["every"], first["presses"]) == (500, 20000, False)
    playing = "0e5614b9-fcc7-4eec-b087-1892b7e64fa6"
    assert play.tell(item="item:1", playing=playing, kind="update", position=1200, start=0, played=1200, since=1250) == {"ok": True}
    assert service.asked[-1].what == "timePlayed"
    assert service.reports == [{
        "id": "item:1", "mediaUrl": "https://media.example/1.m4a", "queueVersion": "QV:1", "contextVersion": "CV:1",
        "type": "update", "positionMillis": 1200, "positionMillisAtSegmentStart": 0, "durationPlayedMillis": 1200,
        "timeSincePlaybackMillis": 1250, "reportId": playing}]
    # Presses are no business of a service that has not asked for them.
    play.tell(item="item:1", kind="pause", position=2000)
    play.tell(item="item:1", kind="final", position=3000, played=3000, skipped=True)
    assert len(service.reports) == 2 and "actions" not in service.reports[-1] and service.reports[-1]["type"] == "final"


def test_presses_are_told_to_a_service_that_asks(play):
    """Amazon Music wants them in its reports, and Pandora asked of it as they happen."""
    service = Service(_said(_item(1)), context={"reports": {"sendPlaybackActions": True}})
    assert play.begin(service)["program"]["presses"] is True
    play.tell(item="item:1", kind="pause", position=4211, played=4000)
    play.tell(item="item:1", kind="final", position=5000, played=4800, skipped=True)
    assert [row["actions"] for row in service.reports] == [[{"pause": [{"positionMillis": 4211}]}], [{"skip": [{"positionMillis": 5000}]}]]
    assert [row["type"] for row in service.reports] == ["update", "final"]

    asking = Service(_said(_item(1)), context={"playbackPolicies": {"notifyUserIntent": True}})
    play.begin(asking)
    play.tell(item="item:1", kind="pause")
    play.tell(item="item:1", kind="play")
    assert asking.reasons[1:] == [("pause", "item:1"), ("play", "item:1")] and asking.reports == []


def test_a_report_says_what_that_version_of_the_interface_knows(play):
    """A song named without an address is reported by a speaker's own name for it."""
    service = Service(_said(_item(1, mediaUrl="", id={"objectId": "TR:1"})), context={"reports": {"sendPlaybackActions": True}})
    play.begin(service, addresses={"TR:1": "https://audio.example/access/1"}, version="2.1")
    play.tell(item="item:1", playing="0e5614b9-fcc7-4eec-b087-1892b7e64fa6", kind="final", played=2000)
    row = service.reports[0]
    assert "reportId" not in row and row["objectId"] == "TR:1"
    assert row["mediaUrl"] == "x-sonos-http:TR%3A1?sid=314&flags=0&sn=70"


def test_only_a_stations_own_songs_are_reported(play):
    play.begin(Service(_said(_item(1))))
    with pytest.raises(HTTPException) as caught:
        play.tell(item="item:99", kind="final")
    assert caught.value.status_code == 404
    with pytest.raises(HTTPException):
        asyncio.run(main.stream_played("nobody", main.Played(item="item:1", kind="final")))


def test_a_window_is_read_whatever_is_missing_from_it():
    assert parse_window({}).songs == []
    said = {"items": [None, {"track": {}}, {"id": "a"}, {"id": "b", "track": {"artist": "Meat Loaf", "album": "Bat", "canSkip": False}}]}
    one, two = parse_window(said).songs
    assert (one.id, one.title, one.duration) == ("a", "", 0)
    assert (two.artist, two.album, two.rules) == ("Meat Loaf", "Bat", {"canSkip": False})


def test_a_busy_service_is_waited_for_a_moment():
    service = Service(_Reply(503, "", {"Retry-After": "0.01"}), _said(_item(1)))
    window = asyncio.run(ProgramRadio(service).window(Program("https://radio.example/r", "s"), "load"))
    assert [song.id for song in window.songs] == ["item:1"]
    with pytest.raises(RadioError) as caught:
        asyncio.run(ProgramRadio(Service(_Reply(503, "", {"Retry-After": "60"}))).window(Program("https://radio.example/r", "s"), "load"))
    assert caught.value.status == 503


def test_the_endpoint_is_the_one_the_services_manifest_names(monkeypatch):
    """And a manifest that could not be read is asked for again soon, not taken for one that names none."""
    from backend.sonos import presentation

    read, clock = [], [1000.0]
    manifests = [RuntimeError("no network yet"), json.dumps({"endpoints": [
        {"type": "browse", "uri": "https://radio.example/home"}, {"type": "reporting", "uri": "https://radio.example/report", "version": "2.3"},
        {"type": "radio", "uri": "https://radio.example/v2.3/radio/", "version": "2.3"}]})]

    async def get(self, url):
        read.append(url)
        said = manifests.pop(0)
        if isinstance(said, Exception):
            raise said
        return said

    monkeypatch.setattr(presentation.Presentation, "_get", get)
    monkeypatch.setattr(presentation.time, "monotonic", lambda: clock[0])
    reader = presentation.Presentation(None)
    assert asyncio.run(reader.radio_endpoint("m")) == ("", "")
    assert asyncio.run(reader.radio_endpoint("m")) == ("", "") and len(read) == 1
    clock[0] += presentation.FAILED_TTL + 1
    assert asyncio.run(reader.radio_endpoint("m")) == ("https://radio.example/v2.3/radio/", "2.3")
    assert asyncio.run(reader.browse_endpoint("m")) == "https://radio.example/home" and len(read) == 2
