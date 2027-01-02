"""Songs of the music library play in "This browser".

Only a speaker could play them: it holds the folder's login, and gives it to
nobody. Sonora now keeps its own, asks for it where it has none, and reads the
file from its server.
"""

import asyncio
import struct
from types import SimpleNamespace
from urllib.parse import quote

import pytest
from fastapi import Request

from backend import main
from backend.sonos import audioheader, library, smbfile
from backend.sonos.controller import SonosController
from backend.sonos.didl import DidlItem
from backend.sonos.ntlm import GUEST, Login
from backend.sonos.sealed import Sealed
from backend.sonos.smapi import SmapiItem

FOLDER, GOOD = "//NAS/music", Login.of("listener", "correct horse")
MP3 = (b"\xff\xfb\x90\x64" + bytes(413)) * 40


class Disk:
    """A file as a server has it open."""

    def __init__(self, data: bytes):
        self.data, self.size, self.changed, self.open = data, len(data), 7, True

    async def read(self, at, count):
        return self.data[at:at + count]

    async def close(self):
        self.open = False


class FileServers:
    """What each login may read, by its name. ``asked`` is every attempt."""

    def __init__(self, **admits):
        self.admits, self.asked, self.files, self.wrong = admits, [], {}, {}
        #: The shares that one who is let in by the server is not let into, and how it says so.
        self.closed = {}

    async def open(self, path, login, folder=False):
        self.asked.append((path, login.username))
        if path in self.wrong:
            raise smbfile.SmbError(self.wrong[path])
        if login.username not in self.admits or login != Login.of(login.username, self.admits[login.username]):
            refused = smbfile.SmbError("login")
            refused.at_door = not self.closed
            raise refused
        if (share := "/".join(path.split("/")[:4])) in self.closed.get(login.username, ()):
            raise smbfile.SmbError(self.closed[login.username][share], status=0xC0000022)
        return Disk(self.files.get(path, MP3))


def files(tmp_path, **admits):
    return library.LibraryFiles(FileServers(**admits), library.FolderLogins(Sealed(tmp_path / "logins", tmp_path / "key")))


def opened(held, path=f"{FOLDER}/a.mp3", folder=FOLDER):
    try:
        return asyncio.run(held.open(path, folder, "HH"))
    except library.LibraryError as exc:
        return exc.as_dict()


# --- the logins -----------------------------------------------------------------------------

def test_a_folder_with_no_login_asks_for_one(tmp_path):
    held = files(tmp_path, listener="correct horse")
    assert opened(held) == {"reason": "library-login", "folder": FOLDER, "server": "NAS"}
    asyncio.run(held.sign_in(FOLDER, GOOD, "HH"))
    assert opened(held).media == "audio/mpeg"
    # It is there after a restart.
    again = library.FolderLogins(Sealed(tmp_path / "logins", tmp_path / "key"))
    assert again.get("//nas/music/") == GOOD


def test_a_login_that_does_not_open_the_folder_is_not_kept(tmp_path):
    held = files(tmp_path, listener="correct horse")
    with pytest.raises(library.LibraryError) as said:
        asyncio.run(held.sign_in(FOLDER, Login.of("listener", "wrong"), "HH"))
    assert said.value.reason == "library-login-refused" and not held.logins
    held.servers.wrong[FOLDER] = "away"
    with pytest.raises(library.LibraryError) as said:
        asyncio.run(held.sign_in(FOLDER, GOOD, "HH"))
    assert said.value.reason == "library-away" and not held.logins


def test_a_folder_open_to_anyone_asks_for_nothing(tmp_path):
    held = files(tmp_path, guest="")
    assert opened(held).media == "audio/mpeg" and not held.logins


def test_another_folders_login_on_the_same_server_is_tried_and_then_kept_for_this_one(tmp_path):
    held = files(tmp_path, listener="correct horse")
    held.logins.keep("//nas/talk", GOOD, "HH")
    held.logins.keep("//elsewhere/music", Login.of("other", "x"), "HH")
    assert opened(held).media == "audio/mpeg"
    assert [who for _path, who in held.servers.asked] == ["guest", "listener"]
    assert held.logins.get(FOLDER) == GOOD


def test_a_login_no_longer_taken_is_asked_for_again_and_left_alone_meanwhile(tmp_path):
    held = files(tmp_path, listener="changed")
    held.logins.keep(FOLDER, GOOD, "HH")
    assert opened(held) == {"reason": "library-login-refused", "folder": FOLDER, "server": "NAS", "username": "listener"}
    # A server may shut out whoever keeps trying, so the next song of an album is not another attempt.
    assert opened(held, f"{FOLDER}/b.mp3")["reason"] == "library-login-refused" and len(held.servers.asked) == 1


def test_a_login_goes_with_the_last_system_that_has_its_folder(tmp_path):
    kept = library.FolderLogins(Sealed(tmp_path / "logins", tmp_path / "key"))
    kept.keep("\\\\NAS\\music", GOOD)
    kept.listed("S1", [])                       # added a moment ago, and not listed yet
    kept.listed("S1", ["//nas/Music"])
    kept.listed("S2", [FOLDER, "//nas/talk"])
    kept.listed("S1", [])
    assert kept.get(FOLDER) == GOOD
    kept.listed("S2", ["//nas/talk"])
    assert kept.get(FOLDER) is None
    assert Sealed(tmp_path / "logins", tmp_path / "key").read() == b"[]"


def test_a_folder_that_was_never_listed_does_not_keep_its_login(tmp_path, monkeypatch):
    kept = library.FolderLogins(Sealed(tmp_path / "logins", tmp_path / "key"))
    kept.keep(FOLDER, GOOD)
    now = library.time()
    monkeypatch.setattr(library, "time", lambda: now + 2 * 24 * 3600)
    kept.listed("S1", [])
    assert kept.get(FOLDER) is None


def test_a_system_reads_its_folders_again_when_they_change(tmp_path):
    ctl = SonosController.__new__(SonosController)
    household = SimpleNamespace(id="HH")
    ctl.household_of, ctl.any_host = lambda zone: household, lambda hh: "10.0.0.1"
    ctl._host_to_zone, ctl._shares_at, ctl._music_folders = {"10.0.0.1": "Z"}, {}, {}
    ctl.folder_logins = library.FolderLogins(Sealed(tmp_path / "logins", tmp_path / "key"))
    ctl.folder_logins.keep(FOLDER, GOOD, "HH")
    listed, asked = ["S://NAS/music", "S://NAS/talk%20shows"], []

    async def shares(host):
        asked.append(host)
        return [SimpleNamespace(id=each, title="") for each in listed]
    ctl.content = SimpleNamespace(shares=shares)

    async def go():
        assert await ctl.music_folders(household) == [FOLDER, "//NAS/talk shows"]
        await ctl.music_folders(household)
        ctl._note_folders_changed("10.0.0.1", "RINCON_A,7")
        await asyncio.sleep(0.01)
        ctl._note_folders_changed("10.0.0.1", "RINCON_A,7")
        assert len(asked) == 2 and ctl.folder_logins.get(FOLDER)
        listed.clear()                          # taken off the system, in another app
        ctl._note_folders_changed("10.0.0.1", "RINCON_A,8")
        await asyncio.sleep(0.01)
    asyncio.run(go())
    assert ctl.folder_logins.get(FOLDER) is None


# --- what may be read -----------------------------------------------------------------------

@pytest.mark.parametrize("uri", ["x-file-cifs://nas/music/../secret/a.mp3", "x-file-cifs://nas/music/%2e%2e/a.mp3",
                                 "x-file-cifs://nas/music/..%5ca.mp3", "x-file-cifs://nas/music/passwords.txt",
                                 "x-file-cifs://nas/music/a.mp3%00.txt", "file:///etc/a.mp3", ""])
def test_only_songs_in_their_folders_are_asked_for(uri):
    assert not library.is_song(uri)


def test_a_song_is_found_in_the_nearest_folder_a_system_lists():
    folders = ["//nas/music", "//NAS/Music/Live"]
    assert library.inside("//nas/music/live/a.mp3", folders) == "//NAS/Music/Live"
    assert library.inside("//nas/musical/a.mp3", folders) == ""


# --- what is in a file ----------------------------------------------------------------------

def aiff(bits: int, count: int, kind: bytes = b"AIFF", packed: bytes = b"") -> tuple[bytes, bytes]:
    """An AIFF of two channels, and the same samples as a WAV has them."""
    width = bits // 8
    numbers = [(n * 7919) % (1 << bits) - (1 << bits - 1) for n in range(count * 2)]
    sound = b"".join(n.to_bytes(width, "big", signed=True) for n in numbers)
    rate = bytes.fromhex("400eac44000000000000")       # 44,100 as an 80-bit float
    form = struct.pack(">HIH", 2, count, bits) + rate + packed
    chunk = lambda name, body: name + struct.pack(">I", len(body)) + body + bytes(len(body) % 2)
    body = kind + chunk(b"COMM", form) + chunk(b"ID3 ", b"a picture") + chunk(b"SSND", bytes(8) + sound)
    return (b"FORM" + struct.pack(">I", len(body)) + body,
            b"".join((n + 128).to_bytes(1, "little") if width == 1 else n.to_bytes(width, "little", signed=True) for n in numbers))


@pytest.mark.parametrize("bits", [8, 16, 24, 32])
def test_an_aiff_is_handed_over_as_a_wav(bits):
    data, samples = aiff(bits, 5000)

    async def go():
        wav = await library.WavOfAiff.of(Disk(data))
        whole = await wav.read(0, wav.size)
        parts = [await wav.read(at, 1001) == whole[at:at + 1001] for at in range(0, wav.size, 777)]
        return whole, wav.size, all(parts)
    whole, size, parts = asyncio.run(go())
    assert parts and len(whole) == size and whole[44:] == samples
    facts = audioheader.read(whole)
    assert (facts.codec, facts.sample_rate, facts.bit_depth) == ("wav", 44100, bits)
    assert int.from_bytes(whole[4:8], "little") == size - 8 and int.from_bytes(whole[40:44], "little") == len(samples)


def test_an_aiff_that_is_already_the_right_way_round_is_left_so():
    data, _ = aiff(16, 100, b"AIFC", b"sowt\x00\x00")
    wav = asyncio.run(library.WavOfAiff.of(Disk(data)))
    assert asyncio.run(wav.read(44, 400)) == data[-400:]
    squeezed, _ = aiff(16, 100, b"AIFC", b"ima4\x00\x00")
    assert asyncio.run(library.WavOfAiff.of(Disk(squeezed))) is None


def asf(tag: int, *more: bytes) -> bytes:
    part = lambda kind, body: kind + struct.pack("<Q", 24 + len(body)) + body
    file = part(audioheader._ASF_FILE, bytes(40) + struct.pack("<QQQ", 200_000_000 + 31_000_000, 0, 3100) + bytes(16))
    stream = part(audioheader._ASF_STREAM, audioheader._ASF_AUDIO + bytes(38) + struct.pack("<HHIIHHH", tag, 2, 44100, 16003, 743, 16, 0))
    parts = b"".join((*more, file, stream))
    return audioheader.ASF + struct.pack("<QIH", 30 + len(parts), 2 + len(more), 0x0201) + parts


def test_windows_media_is_told_from_its_relatives():
    facts = audioheader.read(asf(0x161))
    assert (facts.codec, facts.sample_rate, facts.bitrate, round(facts.duration), facts.locked) == ("wma", 44100, 128, 20, False)
    assert [audioheader.read(asf(tag)).codec for tag in (0x160, 0x162, 0x163, 0x0A)] == ["wma", "wmapro", "wmalossless", "wmavoice"]
    assert audioheader.read(asf(0x161, audioheader._ASF_LOCKS[0] + struct.pack("<Q", 32) + bytes(8))).locked


def box(kind: bytes, *inside: bytes) -> bytes:
    body = b"".join(inside)
    return struct.pack(">I", 8 + len(body)) + kind + body


def m4a(entry: bytes, last: bool = False) -> bytes:
    config = bytes(4) + struct.pack(">IBBBBBBHIII", 4096, 0, 24, 40, 10, 14, 2, 255, 0, 0, 96000)
    own = bytes(24) + struct.pack(">I", 96000 % 65536 << 16) + (box(b"alac", config) if entry == b"alac" else b"")
    moov = box(b"moov", box(b"trak", box(b"mdia", box(b"minf", box(b"stbl", box(b"stsd", bytes(4), struct.pack(">I", 1), box(entry, own)))))))
    sound = box(b"mdat", bytes(200_000))
    return box(b"ftyp", b"M4A " + bytes(4)) + (sound + moov if last else moov + sound)


@pytest.mark.parametrize("last", [False, True])
def test_apple_lossless_is_known_by_its_index_wherever_that_is(tmp_path, last):
    held = files(tmp_path, guest="")
    held.servers.files[f"{FOLDER}/a.m4a"] = m4a(b"alac", last)
    song = opened(held, f"{FOLDER}/a.m4a")
    assert (song.decode, song.media, song.facts.sample_rate, song.facts.bit_depth) == ("alac", "audio/mp4", 96000, 24)


def test_what_no_browser_is_to_play_is_told_and_let_go_of(tmp_path):
    held = files(tmp_path, guest="")
    held.servers.files.update({f"{FOLDER}/a.m4a": m4a(b"drms"), f"{FOLDER}/a.wma": asf(0x163)})
    assert opened(held, f"{FOLDER}/a.m4a")["reason"] == "no-sound"
    assert opened(held, f"{FOLDER}/a.wma")["reason"] == "no-sound"
    held.servers.wrong[f"{FOLDER}/b.mp3"] = "missing"
    assert opened(held, f"{FOLDER}/b.mp3")["reason"] == "gone"


# --- as the page asks for them --------------------------------------------------------------

def uri(name):
    return f"x-file-cifs://NAS/music/{quote(name)}"


def row(name, address=None, **more):
    return DidlItem(id=f"S://NAS/music/{quote(name)}", parent_id="", restricted=True, title=name, creator="The Testers",
                    album="Songs", duration="0:03:20", upnp_class="object.item.audioItem.musicTrack", uri=address or uri(name), **more)


@pytest.fixture
def house(tmp_path, monkeypatch):
    """A system whose library has the folder //NAS/music, with an album of three songs in it."""
    household = SimpleNamespace(id="HH", zone_uuids=["Z"], zones=["Z"])
    shelf = {"A:ALBUM/Songs": [row("one.mp3"), row("two & 3.mp3"), row("four.mp3")],
             "A:ARTIST/The%20Testers": [DidlItem(id="A:ARTIST/The%20Testers/", parent_id="", restricted=True, title="All", upnp_class="object.container"),
                                        DidlItem(id="A:ALBUM/Songs", parent_id="", restricted=True, title="Songs", upnp_class="object.container")],
             "A:ARTIST/The%20Testers/": [row("one.mp3"), row("five.mp3")],
             "S://NAS/music": [DidlItem(id="S://NAS/music/Live", parent_id="", restricted=True, title="Live", upnp_class="object.container"),
                               DidlItem(id="S://NAS/music/all.m3u", parent_id="", restricted=True, title="all", upnp_class="object.container.playlistContainer",
                                        uri="x-file-cifs://NAS/music/all.m3u"), row("one.mp3")],
             "S://NAS/music/Live": [row("Live/six.mp3")], "S://NAS/music/all.m3u": [row("four.mp3")],
             "SQ:4": [row("one.mp3"), row("Line", "x-rincon-stream:RINCON_X"), row("four.mp3")]}

    async def browse_all(host, object_id, limit=0):
        return shelf[object_id][:limit]

    async def browse(host, object_id, metadata=False, **_):
        return SimpleNamespace(items=[each for rows in shelf.values() for each in rows if each.id == object_id][:1])

    async def music_folders(_household):
        return [FOLDER]

    async def no_service(*_):
        return None
    ctl = SimpleNamespace(
        households={"HH": household}, household_of=lambda zone: household if zone == "Z" else None,
        ordered_households=lambda: [household], any_host=lambda hh: "10.0.0.1", household_host=lambda zone: "10.0.0.1",
        content=SimpleNamespace(browse_all=browse_all, browse=browse), music_folders=music_folders,
        _music_folders={"HH": (0, [FOLDER])}, remember_picture=lambda url: None,
        library_files=files(tmp_path, listener="correct horse"))
    monkeypatch.setattr(main, "controller", lambda: ctl)
    monkeypatch.setattr(main, "_first_picture", lambda: no_service())
    monkeypatch.setattr(main, "_cached_service", no_service)
    main._STREAM_TICKETS.clear()
    main._RADIO_SESSIONS.clear()
    return ctl


def asked(address, **more):
    return asyncio.run(main.stream_for_browser(address, zone="Z", **more))


def test_a_song_comes_with_what_the_speakers_say_of_it(house):
    house.library_files.logins.keep(FOLDER, GOOD, "HH")
    answer = asked(uri("one.mp3"))
    assert answer["url"].startswith("/api/stream/audio/") and answer["reason"] == "" and "decode" not in answer
    assert {k: answer["track"][k] for k in ("title", "artist", "album", "duration")} == {
        "title": "one.mp3", "artist": "The Testers", "album": "Songs", "duration": 200}
    assert asyncio.run(main.stream_format(answer["url"]))["codec"] == "mp3"


def test_a_song_with_no_login_says_whose_to_ask_for(house):
    answer = asked(uri("one.mp3"))
    assert (answer["url"], answer["reason"], answer["folder"], answer["server"]) == ("", "library-login", FOLDER, "NAS")


def test_a_song_in_no_systems_folder_is_not_read(house):
    assert asked("x-file-cifs://NAS/private/one.mp3")["reason"] == "needs-speaker"
    assert asked("x-file-cifs://127.0.0.1/music/one.mp3")["reason"] == "needs-speaker"
    assert house.library_files.servers.asked == []


@pytest.mark.parametrize("address, names", [
    ("x-rincon-playlist:RINCON_A#A:ALBUM/Songs", ["one.mp3", "two & 3.mp3", "four.mp3"]),
    ("x-rincon-playlist:RINCON_A#A:ARTIST/The%20Testers", ["one.mp3", "five.mp3"]),
    ("x-rincon-playlist:RINCON_A#S://NAS/music", ["one.mp3", "Live/six.mp3"]),
    ("x-file-cifs://NAS/music/all.m3u", ["four.mp3"]),
    ("file:///jffs/settings/savedqueues.rsq#4", ["one.mp3", "four.mp3"])])
def test_an_album_an_artist_a_folder_and_a_playlist_play_through(house, address, names):
    house.library_files.logins.keep(FOLDER, GOOD, "HH")
    answer = asked(address)
    assert [each["title"] for each in answer["queue"]] == names and answer["index"] == 0
    assert all("sid" not in each and each["from_zone"] == "Z" for each in answer["queue"])
    if len(names) > 1:
        after = asyncio.run(main.stream_next(answer["session"]))
        assert after["index"] == 1 and after["track"]["title"] == names[1] and after["url"] != answer["url"]


def test_an_album_with_no_login_asks_once_and_says_whose(house):
    answer = asked("x-rincon-playlist:RINCON_A#A:ALBUM/Songs")
    assert (answer["reason"], answer["folder"], answer["title"]) == ("library-login", FOLDER, "one.mp3")
    assert len(house.library_files.servers.asked) == 1


def test_a_song_joins_the_list_and_the_page_can_hand_the_list_back(house):
    house.library_files.logins.keep(FOLDER, GOOD, "HH")
    begun = asyncio.run(main.stream_queue_start(main.BrowserQueueStart(uri=uri("one.mp3"), zone="Z")))
    more = asyncio.run(main.stream_queue_edit(begun["session"], main.BrowserQueueEdit(
        action="add", uri="x-rincon-playlist:RINCON_A#A:ALBUM/Songs", zone="Z")))
    assert [each["title"] for each in more["queue"]] == ["one.mp3", "one.mp3", "two & 3.mp3", "four.mp3"]
    rows = [main.BrowserQueueRow(**{k: each[k] for k in ("uri", "title", "artist", "album", "duration", "from_zone")}) for each in more["queue"]]
    back = asyncio.run(main.stream_queue_rebuild(main.BrowserQueueRebuild(rows=rows, zone="Z", index=2)))
    assert [each["uri"] for each in back["queue"]] == [each["uri"] for each in more["queue"]] and back["index"] == 2
    assert asyncio.run(main.stream_jump(back["session"], 3))["track"]["title"] == "four.mp3"


def test_the_list_is_saved_with_its_library_songs(house, monkeypatch):
    house.library_files.logins.keep(FOLDER, GOOD, "HH")
    house.zones = {"Z": SimpleNamespace(online=True)}
    saved = []

    class Commands:
        async def create_playlist(self, zone, title):
            return "SQ:9"

        async def add_to_playlist(self, zone, object_id, address, metadata=""):
            saved.append((address, metadata))
            return 1

    async def serials(zone):
        return {}
    monkeypatch.setattr(main, "commands", Commands)
    monkeypatch.setattr(main, "_household_serials", serials)
    answer = asked("x-rincon-playlist:RINCON_A#A:ALBUM/Songs")
    asyncio.run(main.stream_queue_save(answer["session"], main.BrowserQueueSave(title="Mine", zone="Z")))
    assert [address for address, _ in saved] == [uri("one.mp3"), uri("two & 3.mp3"), uri("four.mp3")]
    assert 'id="SQ:9/' in saved[1][1] and "<dc:title>two &amp; 3.mp3</dc:title>" in saved[1][1] and "The Testers" in saved[1][1]


def test_the_page_may_give_the_login_of_a_listed_folder_only(house):
    give = lambda folder, password: asyncio.run(main.library_login(main.FolderLoginBody(folder=folder, username="listener", password=password)))
    assert give(FOLDER, "wrong")["reason"] == "library-login-refused"
    assert give("//nas/music/", "correct horse") == {"ok": True} and house.library_files.logins.get(FOLDER) == GOOD
    for other in ("//NAS/music/Live", "//NAS", "//NAS/private"):
        with pytest.raises(main.HTTPException) as said:
            give(other, "correct horse")
        assert said.value.status_code == 404


def sent(**headers):
    """What the page is sent for the song: the status, the headers, and the bytes."""
    request = Request({"type": "http", "method": "GET", "path": "/", "headers": [(k.replace("_", "-").encode(), v.encode()) for k, v in headers.items()]})
    answer = asyncio.run(main.stream_audio("KEY", request))

    async def body():
        return b"".join([piece async for piece in answer.body_iterator])
    return answer.status_code, answer.headers, answer.body if answer.status_code == 416 else asyncio.run(body())


def test_the_file_is_sent_whole_or_in_part(house):
    song, disk = bytes(range(256)) * 700, None
    disk = Disk(song)
    main._STREAM_TICKETS["KEY"] = {"at": main.time.time(), "headers": {}, "url": "", "song": library.Song(disk, "audio/flac")}
    status, headers, whole = sent()
    assert (status, headers["content-type"], headers["content-length"], headers["accept-ranges"]) == (200, "audio/flac", str(len(song)), "bytes")
    assert whole == song and not disk.open
    for said, want in (("bytes=10-", (10, len(song))), ("bytes=5-9", (5, 10)), ("bytes=-7", (len(song) - 7, len(song))), ("bytes=100-99999999", (100, len(song)))):
        status, part, found = sent(range=said, if_range=headers["etag"])
        assert status == 206 and found == song[slice(*want)]
        assert part["content-range"] == f"bytes {want[0]}-{want[1] - 1}/{len(song)}"
    assert sent(range=f"bytes={len(song)}-")[0] == 416
    assert sent(range="bytes=1-2", if_range='"another"')[0] == 200


def test_a_song_waits_for_a_file_server_that_is_away_for_a_moment(house, monkeypatch):
    song, trouble, waited = bytes(range(256)) * 700, {0: ["away", "away"], smbfile.CHUNK: ["away"]}, []
    nap, disk = asyncio.sleep, Disk(song)
    told = disk.read

    async def read(at, count):
        if trouble.get(at):
            raise smbfile.SmbError(trouble[at].pop())
        return await told(at, count)

    async def sleep(seconds):
        waited.append(seconds)
        await nap(0)
    disk.read = read
    monkeypatch.setattr(main.asyncio, "sleep", sleep)
    main._STREAM_TICKETS["KEY"] = {"at": main.time.time(), "headers": {}, "url": "", "song": library.Song(disk, "audio/flac")}
    assert sent()[2] == song and waited == [1, 1, 1]
    # One that stays away is told of before anything is sent, and one that is gone is not waited for.
    for reason, says in (("away", 503), ("missing", 404)):
        monkeypatch.setattr(main, "_AWAY_FOR", -1 if reason == "away" else 10)
        trouble[0] = [reason]
        with pytest.raises(main.HTTPException) as said:
            sent()
        assert said.value.status_code == says
    assert waited == [1, 1, 1]


def test_a_login_typed_for_a_new_folder_is_kept_once_the_speakers_take_it(tmp_path, monkeypatch):
    kept = library.FolderLogins(Sealed(tmp_path / "logins", tmp_path / "key"))
    took = {"took": "10.0.0.1", "refused": "", "ObjectID": "S://nas/My Music"}

    class Commands:
        share_uri = staticmethod(main.Commands.share_uri)

        async def library_settings(self, zone):
            return {"album_artist_option": "WMP", "shares": []}

        async def add_share(self, *_):
            return took

    async def probe(host):
        return {"host": host, "port": None, "smb1": None, "smb2": "", "anonymous": None}
    monkeypatch.setattr(main, "commands", Commands)
    monkeypatch.setattr(main.smb, "probe", probe)
    monkeypatch.setattr(main, "controller", lambda: SimpleNamespace(
        folder_logins=kept, household_of=lambda zone: SimpleNamespace(id="HH", generation="S2"),
        note_pending_share=lambda *a: None, note_pending_share_hint=lambda *a, **k: None))
    add = lambda path: asyncio.run(main.set_library_settings(main.LibraryBody(
        zone="Z", add_path=path, add_username="listener", add_password="correct horse")))
    add("\\\\nas\\My Music")
    assert kept.get("//NAS/My Music") == GOOD
    took.update(took="", refused="1,//nas/other")
    add("//nas/other")
    assert kept.get("//nas/other") is None


def test_guests_are_not_tried_over_and_over(tmp_path):
    held = files(tmp_path)
    for n in range(4):
        assert opened(held, f"{FOLDER}/{n}.mp3")["reason"] == "library-login"
    assert held.servers.asked == [(f"{FOLDER}/0.mp3", GUEST.username)]


def test_a_folder_open_to_anyone_is_read_though_the_one_beside_it_is_not(tmp_path):
    held = files(tmp_path, guest="", listener="correct horse")
    held.servers.closed = {"guest": {FOLDER: "login"}}
    assert opened(held)["reason"] == "library-login"
    assert opened(held, "//NAS/open/b.mp3", "//NAS/open").media == "audio/mpeg"
    # The locked one is not knocked at again for each song, and is asked for by whose it is.
    count = len(held.servers.asked)
    assert opened(held)["reason"] == "library-login" and len(held.servers.asked) == count


def test_a_folder_that_lets_a_stranger_in_but_not_to_its_songs_asks_for_a_login(tmp_path):
    held = files(tmp_path, guest="", listener="correct horse")
    held.servers.closed = {"guest": {FOLDER: "missing"}}
    assert opened(held) == {"reason": "library-login", "folder": FOLDER, "server": "NAS"}
    asyncio.run(held.sign_in(FOLDER, GOOD, "HH"))
    assert opened(held).media == "audio/mpeg"
    # To the folder's own login it is a song that isn't to be had.
    held.servers.closed["listener"] = {FOLDER: "missing"}
    assert opened(held)["reason"] == "gone"


def test_a_library_song_is_of_no_service_in_a_list_that_has_one():
    session = {"sid": 212, "service": "Plex", "smapi": {"service_name": "Plex"}}
    assert main._track_service(session, SmapiItem(id=uri("one.mp3"), title="")) == {"service": "", "sid": 0}
    assert main._track_service(session, SmapiItem(id="plex:1", title="")) == {"service": "Plex", "sid": 212}
