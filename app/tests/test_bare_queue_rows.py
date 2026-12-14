"""Queue rows a speaker holds with no description, described by their service.

A track queued by its URI alone is listed by the speaker titled with that URI,
with no artist, album, or length, until it has played. Reading the queue asks
the track's service for the rest, once per track, and keeps the answer.
"""

import asyncio
from types import SimpleNamespace

from backend import main
from backend.sonos import controller as module

URI = "x-sonos-http:abc%3a3%3a30727%3atrack.flac?sid=212&flags=24608&sn=26"
BARE = {"id": "Q:0/2", "title": "x-sonos-http:abc:3:30727:track.flac?sid=212&flags=24608&sn=26", "kind": "item",
        "uri": URI, "artist": "", "album": "", "duration": "", "art": "/api/art?u=x"}
TOLD = {"id": "Q:0/1", "title": "Its Own Title", "kind": "track", "uri": URI.replace("30727", "1"),
        "artist": "Its Artist", "album": "", "duration": "0:03:00", "art": ""}


def _house(monkeypatch, answer):
    monkeypatch.setattr(module, "BARE_TRACKS", {})
    monkeypatch.setattr(main, "_BARE_ASKS", {})
    monkeypatch.setattr(main, "_BARE_REFUSED", {})
    asked = []

    async def get_media_metadata(**kw):
        asked.append((kw["item_id"], kw["token"]))
        return answer

    async def service(ctl, household, sid):
        return SimpleNamespace(id=sid, auth="AppLink", endpoint="https://svc", name="Svc")

    async def serial(household):
        return "00-00"

    monkeypatch.setattr(main, "_cached_service", service)
    monkeypatch.setattr(main, "_reading_creds", lambda ctl, household, sid, account="": ({"token": f"t{account}", "key": "k"}, False))
    ctl = SimpleNamespace(household_of=lambda uuid: SimpleNamespace(id="HH"), device_serial=serial,
                          smapi=SimpleNamespace(get_media_metadata=get_media_metadata))
    return ctl, asked


def test_a_row_titled_with_its_uri_is_bare_and_a_described_one_is_not():
    assert main._is_bare_row(BARE)
    assert main._is_bare_row({**BARE, "title": ""})
    assert not main._is_bare_row(TOLD)
    assert not main._is_bare_row({**BARE, "uri": "x-file-cifs://nas/a.mp3", "title": "x-file-cifs://nas/a.mp3"})


def test_the_service_describes_a_bare_row_once_for_all_its_copies(monkeypatch):
    item = SimpleNamespace(title="Night Drive", artist="Michael Cassette", podcast="", album="Sunset Tapes", duration=245, art="")
    ctl, asked = _house(monkeypatch, item)
    rows = [dict(TOLD), dict(BARE), dict(BARE)]
    asyncio.run(main._describe_bare_rows(ctl, "RINCON_A", rows))
    assert asked == [("abc:3:30727:track", "t26")]
    assert rows[0] == TOLD
    for row in rows[1:]:
        assert (row["title"], row["artist"], row["album"], row["duration"], row["kind"]) == ("Night Drive", "Michael Cassette", "Sunset Tapes", "0:04:05", "track")
        assert row["art"] == "/api/art?u=x"
    again = [dict(BARE)]
    asyncio.run(main._describe_bare_rows(ctl, "RINCON_A", again))
    assert len(asked) == 1 and again[0]["title"] == "Night Drive"


def test_a_track_no_service_describes_keeps_its_row_and_is_left_alone(monkeypatch):
    ctl, asked = _house(monkeypatch, None)
    rows = [dict(BARE)]
    asyncio.run(main._describe_bare_rows(ctl, "RINCON_A", rows))
    asyncio.run(main._describe_bare_rows(ctl, "RINCON_A", rows))
    assert len(asked) == 1 and rows[0] == BARE


def test_a_slow_service_does_not_hold_the_queue(monkeypatch):
    ctl, asked = _house(monkeypatch, None)
    monkeypatch.setattr(main, "_BARE_WAIT_S", 0.05)
    item = SimpleNamespace(title="Night Drive", artist="A", podcast="", album="B", duration=0, art="")

    async def slow(**kw):
        await asyncio.sleep(0.2)
        return item
    ctl.smapi.get_media_metadata = slow

    async def run():
        first, second = [dict(BARE)], [dict(BARE)]
        await main._describe_bare_rows(ctl, "RINCON_A", first)
        await asyncio.sleep(0.3)
        await main._describe_bare_rows(ctl, "RINCON_A", second)
        return first, second
    first, second = asyncio.run(run())
    assert first[0] == BARE and second[0]["title"] == "Night Drive"
