"""The recently played list: one entry per source, newest first, kept on disk."""

from backend.sonos.recent import LIMIT, RecentlyPlayed, is_announcement, kind_of


def test_newest_first_and_no_repeats(tmp_path):
    store = RecentlyPlayed(tmp_path / "recent.json")
    assert store.note("H", {"uri": "a", "title": "A"})
    assert store.note("H", {"uri": "b", "title": "B"})
    # Playing the same source again does not move anything.
    assert not store.note("H", {"uri": "b", "title": "B"})
    # An older source played again comes to the front, once.
    assert store.note("H", {"uri": "a", "title": "A"})
    assert [e["uri"] for e in store.items("H")] == ["a", "b"]


def test_bounded_and_persisted(tmp_path):
    path = tmp_path / "recent.json"
    store = RecentlyPlayed(path)
    for i in range(LIMIT + 5):
        store.note("H", {"uri": f"u{i}", "title": f"T{i}"})
    assert len(store.items("H")) == LIMIT
    assert store.items("H")[0]["uri"] == f"u{LIMIT + 4}"
    again = RecentlyPlayed(path)
    assert [e["uri"] for e in again.items("H")] == [e["uri"] for e in store.items("H")]
    assert again.items("elsewhere") == []


def test_untitled_or_empty_sources_are_not_history(tmp_path):
    store = RecentlyPlayed(tmp_path / "recent.json")
    assert not store.note("H", {"uri": "", "title": "A"})
    assert not store.note("H", {"uri": "a", "title": ""})
    assert store.items("H") == []


def test_kind_words():
    assert kind_of("object.item.audioItem.audioBroadcast", "x-sonosapi-stream:1") == "station"
    assert kind_of("", "x-rincon-mp3radio://host/stream") == "station"
    assert kind_of("object.container.album.musicAlbum", "x-rincon-cpcontainer:1") == "album"
    assert kind_of("object.container.playlistContainer", "x-rincon-cpcontainer:2") == "playlist"
    assert kind_of("object.container", "x-rincon-cpcontainer:3") == "other"


def test_announcements_and_chimes_are_not_history(tmp_path):
    # A chime a device on the network serves, and Home Assistant's spoken
    # announcements, on its own address or an outside one.
    for uri in ("http://192.168.1.245:33793/chime-0.wav",
                "http://192.168.1.17:8123/api/tts_proxy/abc123.mp3",
                "https://example.ui.nabu.casa/api/tts_proxy/abc123.mp3",
                "http://homeassistant.local:8123/local/doorbell.mp3"):
        assert is_announcement(uri), uri
    # Music reaches a speaker under schemes of its own, and a station on the
    # internet is a station.
    for uri in ("x-sonos-http:track%3a1.mp3?sid=212&sn=26",
                "x-rincon-mp3radio://ice1.somafm.com/groovesalad-256-mp3",
                "x-sonosapi-stream:s34635?sid=254",
                "https://stream.example.com/live.mp3",
                "x-file-cifs://nas/Music/a.flac"):
        assert not is_announcement(uri), uri
    store = RecentlyPlayed(tmp_path / "recent.json")
    assert not store.note("H", {"uri": "http://192.168.1.245:33793/chime-0.wav", "title": "Sonority chime"})
    assert store.items("H") == []


def test_an_announcement_kept_before_the_rule_is_not_listed(tmp_path):
    path = tmp_path / "recent.json"
    path.write_text('{"H": [{"uri": "http://192.168.1.245:33793/chime-0.wav", "title": "chime"}, '
                    '{"uri": "x-sonosapi-stream:s34635?sid=254", "title": "LAist"}]}')
    assert [e["title"] for e in RecentlyPlayed(path).items("H")] == ["LAist"]


def test_knows_what_is_on_the_list(tmp_path):
    store = RecentlyPlayed(tmp_path / "recent.json")
    store.note("H", {"uri": "a", "title": "A"})
    assert store.knows("H", "a")
    assert not store.knows("H", "b")
    assert not store.knows("elsewhere", "a")


def test_a_source_played_while_sonora_was_not_listening_is_caught_up(tmp_path):
    """A room first seen stopped on a source that is not on the list played it
    while nothing was listening: it goes to the front. One already listed
    stays where it is, since when it last played is not known."""
    import asyncio
    from types import SimpleNamespace

    from backend.sonos.controller import SonosController, ZoneState

    ctl = SonosController.__new__(SonosController)
    ctl.recent = RecentlyPlayed(tmp_path / "recent.json")
    ctl.recent.note("H", {"uri": "old", "title": "Old"})
    ctl.recent.note("H", {"uri": "newer", "title": "Newer"})
    ctl.household_of = lambda _uuid: SimpleNamespace(id="H")
    sent = []

    async def broadcast(message):
        sent.append(message)

    ctl._broadcast = broadcast

    def room(uri, title):
        state = ZoneState(uuid="RINCON_A1", name="Playroom", host="192.168.1.9")
        state.transport.media_uri = uri
        state.transport.title = title
        state.transport.state = "STOPPED"
        return state

    asyncio.run(ctl._note_recently_played(room("old", "Old"), catch_up=True))
    assert [e["uri"] for e in ctl.recent.items("H")] == ["newer", "old"]
    asyncio.run(ctl._note_recently_played(
        room("x-sonosapi-stream:stream_100?sid=894&flags=8232&sn=9", "80er Kultnight"), catch_up=True))
    assert ctl.recent.items("H")[0]["title"] == "80er Kultnight"
    assert sent == [{"type": "recent", "household": "H"}]


def test_a_bare_queued_track_is_named_and_pictured_after_itself(tmp_path):
    """A library file queued with no description of its own took the name of
    whatever had been queued before it, and no picture: several different
    files all read as one earlier song. It is the track playing, so it takes
    that track's title and cover, and is not noted until it plays."""
    import asyncio
    import json
    from types import SimpleNamespace

    from backend.sonos.controller import SonosController, ZoneState

    path = tmp_path / "recent.json"
    path.write_text(json.dumps({"H": [
        {"uri": "x-file-cifs://nas/Music/old.flac", "title": "Earlier Song", "replace": True, "metadata": "", "art": ""},
        {"uri": "x-rincon-cpcontainer:1", "title": "An Album", "replace": True, "metadata": "<DIDL-Lite/>", "art": ""},
    ]}))
    ctl = SonosController.__new__(SonosController)
    ctl.recent = RecentlyPlayed(path)
    # The entry misnamed before the rule is dropped on load.
    assert [e["title"] for e in ctl.recent.items("H")] == ["An Album"]
    ctl.household_of = lambda _uuid: SimpleNamespace(id="H")

    async def broadcast(_message):
        pass

    ctl._broadcast = broadcast
    state = ZoneState(uuid="RINCON_A1", name="Playroom", host="192.168.1.9")
    tr = state.transport
    tr.media_uri = "x-rincon-queue:RINCON_A1#0"
    tr.state = "PLAYING"
    tr.container_title = "Earlier Song"
    state.enqueued_uri = "x-file-cifs://nas/Music/b.flac"
    state.enqueued_metadata = ""
    # Still on the track before it: nothing to say of it yet.
    tr.track_uri = "x-file-cifs://nas/Music/a.flac"
    tr.title = "Song A"
    asyncio.run(ctl._note_recently_played(state))
    assert [e["title"] for e in ctl.recent.items("H")] == ["An Album"]
    tr.track_uri = "x-file-cifs://nas/Music/b.flac"
    tr.title = "Song B"
    tr.album_art_uri = "/getaa?u=x-file-cifs%3a%2f%2fnas%2fMusic%2fb.flac"
    asyncio.run(ctl._note_recently_played(state))
    first = ctl.recent.items("H")[0]
    assert (first["title"], first["art"]) == ("Song B", tr.album_art_uri)
    # And it survives a reload.
    assert RecentlyPlayed(path).items("H")[0]["title"] == "Song B"


def test_the_explicit_badge_does_not_outlive_its_track():
    """The service's explicit flag was never cleared, so a library file that
    followed an explicit service track wore its badge."""
    import inspect

    from backend.sonos.controller import SonosController

    assert "transport.explicit = None" in inspect.getsource(SonosController._forget_track)


def test_one_item_under_two_addresses_is_one_entry(tmp_path):
    """Queued as a track and as a container, a service's item was listed twice."""
    recent = RecentlyPlayed(tmp_path / "recent.json")
    track = {"uri": "x-sonos-http:catalog%3a%3a77%3atrack.mp3?sid=212&flags=8224&sn=26", "title": "A Song"}
    boxed = {"uri": "x-rincon-cpcontainer:1006206ccatalog%3a%3a77%3atrack?sid=212&flags=8300&sn=26", "title": "A Song"}
    other = {"uri": "x-sonos-http:catalog%3a%3a78%3atrack.mp3?sid=212&flags=8224&sn=26", "title": "Another"}
    elsewhere = {"uri": "x-sonos-http:catalog%3a%3a77%3atrack.mp3?sid=204&flags=8224&sn=3", "title": "A Song"}
    assert recent.note("H", track)
    assert recent.note("H", other)
    assert recent.note("H", elsewhere)
    assert recent.note("H", boxed)
    assert [e["uri"] for e in recent.items("H")] == [boxed["uri"], elsewhere["uri"], other["uri"]]
    assert recent.knows("H", track["uri"])
    assert not recent.note("H", track)          # already at the front, under its other address


def test_a_saved_list_with_an_item_twice_is_read_with_it_once(tmp_path):
    import json
    path = tmp_path / "recent.json"
    path.write_text(json.dumps({"H": [
        {"uri": "x-rincon-cpcontainer:1006206cid%3a1?sid=9", "title": "A", "metadata": "m"},
        {"uri": "x-sonosapi-stream:s1?sid=254", "title": "B"},
        {"uri": "x-sonos-http:id%3a1.mp3?sid=9", "title": "A", "metadata": "m"},
    ]}))
    assert [e["title"] for e in RecentlyPlayed(path).items("H")] == ["A", "B"]


def test_a_programmed_station_is_not_pictured_with_its_song(tmp_path):
    """A Pandora station's room shows the cover of the song it plays, which is
    not the station's picture; a plain stream's picture is its own."""
    import asyncio
    from types import SimpleNamespace

    from backend.sonos.controller import SonosController, ZoneState

    ctl = SonosController.__new__(SonosController)
    ctl.recent = RecentlyPlayed(tmp_path / "recent.json")
    ctl.household_of = lambda _uuid: SimpleNamespace(id="H")

    async def broadcast(_message):
        return None

    ctl._broadcast = broadcast

    def play(uri, title):
        state = ZoneState(uuid="RINCON_A1", name="Den", host="192.168.1.9")
        state.transport.media_uri = uri
        state.transport.title = title
        state.transport.album_art_uri = "https://img.example/song.jpg"
        state.transport.state = "PLAYING"
        asyncio.run(ctl._note_recently_played(state))
        return ctl.recent.items("H")[0]["art"]

    assert play("x-sonosapi-radio:ST%3a91902681555159579?sid=236&flags=0&sn=2", "Cocktail Jazz Radio") == ""
    assert play("x-sonosapi-stream:s33122?sid=254&flags=8224&sn=0", "KIIS FM") == "https://img.example/song.jpg"


def test_a_recording_in_place_of_a_station_is_not_history(tmp_path):
    """A notice that a station is not available, kept under the station's
    name, would play the notice each time it was chosen. One already kept,
    by an earlier version, goes when the list is next read."""
    import json

    from backend.sonos.playback import recording_didl
    path = tmp_path / "recent.json"
    notice = {"uri": "https://example.test/notice.mp3", "title": "A Station", "kind": "station",
              "metadata": recording_didl("https://example.test/notice.mp3", "A Station", "")}
    # A station started from Sonos' cloud has the same bare id, and a file
    # another controller played has a plain address: both stay.
    station = {"uri": "x-sonosapi-stream:s1?sid=254", "title": "A Station", "metadata": notice["metadata"]}
    file = {"uri": "https://example.test/episode.mp3", "title": "An Episode", "metadata": ""}
    path.write_text(json.dumps({"H": [notice, station, file]}))
    store = RecentlyPlayed(path)
    assert [e["uri"] for e in store.items("H")] == [station["uri"], file["uri"]]
    assert not store.note("H", notice)
    assert [e["uri"] for e in store.items("H")] == [station["uri"], file["uri"]]
