"""A service with two accounts on the system, played in the browser room.

An item's address names its account (``sn=``), and a speaker fetches the item with that
account's login. The browser room asked for the service's login with no account in mind,
which two accounts leave undecided, and told the reader to link a service already signed in.
"""

import asyncio
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from backend import main
from backend.sonos.accounts import Account
from backend.sonos.controller import SonosController
from backend.sonos.smapi import SmapiError

HH, SID = "HH", 212
ALBUM = "x-rincon-cpcontainer:1004206calbum%3a5?sid=212&flags=8300&sn={}"
STATION = "x-sonosapi-radio:station%3a5?sid=212&flags=8300&sn={}"
TRACK = "x-sonos-http:track%3a5.mp3?sid=212&flags=8224&sn={}"
PLAYLIST = "file:///jffs/settings/savedqueues.rsq#17"


def _track(n):
    return SimpleNamespace(id=f"track:{n}", title=f"Song {n}", artist="TWRP", album="Guardians of the Zone", art="",
                           duration=203, item_type="track", mime_type="audio/mpeg", can_play=True, is_container=False)


class House:
    """A system whose speakers list accounts 22 and 43 of one service, and that service.

    ``held`` is the login the speakers hold for each account, ``own`` the accounts linked in
    Sonora, and ``dead`` the logins the service no longer takes. ``asked`` collects the login
    of every question about an item.
    """

    credentials_for = SonosController.credentials_for
    item_login = SonosController.item_login
    note_system_login = SonosController.note_system_login
    system_login_works = SonosController.system_login_works
    tokens_for_service = SonosController.tokens_for_service
    _own_login = SonosController._own_login

    def __init__(self, held=None, own=(), dead=(), address="https://media.example/{}.mp3"):
        self.service_tokens = {(HH, SID, a): {"token": f"sonora-{a}", "key": "k"} for a in own}
        self._system_login_ok, self._renewed = {}, {}
        self._held = {"22": "speakers-22", "43": "speakers-43"} if held is None else held
        self._dead, self._address, self.asked, self.rated = dead, address, [], []
        self.cloud = SimpleNamespace(last_registrations=lambda _cloud_id: [])
        self.presentation = SimpleNamespace(ratings=self._ratings, radio_endpoint=self._radio)
        self.smapi = SimpleNamespace(get_media_uri=self._uri, get_metadata=self._list,
                                     get_media_metadata=self._facts, rate_item=self._rate)

    async def _radio(self, _manifest):
        return "", ""           # its stations are SMAPI's to serve

    def household_accounts(self, _household_id):
        return [Account(udn=f"udn-{serial}", service_type=SID * 256 + 7, username=f"u{serial}", nickname="",
                        serial=serial, token=token) for serial, token in self._held.items()]

    def household_of(self, _zone):
        return SimpleNamespace(id=HH, cloud_id=HH)

    def ordered_households(self):
        return [self.household_of("")]

    def account_udn(self, _household_id, _sid, serial):
        return f"udn-{serial}"

    def remember_picture(self, _url):
        pass

    async def device_serial(self, _household):
        return "SERIAL"

    def _check(self, token):
        if token in self._dead:
            raise SmapiError("Tonewell", "Client.AuthTokenExpired", "")

    async def _uri(self, *, item_id, token, **_):
        self.asked.append(token)
        self._check(token)
        # A station is no one stream: it is walked a track at a time.
        if item_id.startswith("station"):
            raise SmapiError("Tonewell", "Server.TypeError", "")
        return {"url": self._address.format(item_id), "headers": {}}

    async def _list(self, *, item_id, token, index=0, **_):
        self._check(token)
        if item_id == "root":
            return SimpleNamespace(items=[], total=0)
        self.asked.append(token)
        return SimpleNamespace(items=[_track(1), _track(2)] if index == 0 else [], total=2)

    async def _facts(self, *, item_id, token, **_):
        self.asked.append(token)
        self._check(token)
        return _track(item_id.rsplit(":", 1)[-1])

    async def _ratings(self, _uri):
        return {}

    async def _rate(self, *, token, **_):
        self.rated.append(token)
        return SimpleNamespace(should_skip=False, message_string_id="")


@pytest.fixture
def house(monkeypatch):
    """Puts a House in place of the controller, and forgets the sessions it leaves."""
    async def service(_ctl, _household, sid):
        return SimpleNamespace(id=sid, name="Tonewell", auth="AppLink", endpoint="https://e", manifest_uri="")

    async def followed(url, depth=2, headers=None, unlock=None):
        return {"url": url, "reason": ""}

    before = set(main._RADIO_SESSIONS)
    monkeypatch.setattr(main, "_followed", followed)
    monkeypatch.setattr(main, "_cached_service", service)
    monkeypatch.setattr(main, "_host_for", lambda _zone: "10.0.0.5")

    def put(**kwargs):
        made = House(**kwargs)
        monkeypatch.setattr(main, "controller", lambda: made)
        return made
    yield put
    for key in set(main._RADIO_SESSIONS) - before:
        del main._RADIO_SESSIONS[key]


def _play(uri):
    return asyncio.run(main._service_stream(uri, "RINCON_X"))


@pytest.mark.parametrize("uri", [ALBUM, STATION, TRACK], ids=["album", "station", "track"])
@pytest.mark.parametrize("serial", ["22", "43"])
def test_an_item_is_asked_for_as_the_account_it_names(house, uri, serial):
    ctl = house()
    answer = _play(uri.format(serial))
    assert answer["url"].startswith("https://media.example/") and answer["reason"] == ""
    assert answer["account"] == serial
    assert set(ctl.asked) == {f"speakers-{serial}"}


def test_two_accounts_linked_in_sonora_itself_are_told_apart_too(house):
    ctl = house(held={"22": "", "43": ""}, own=("22", "43"))
    assert _play(ALBUM.format("43"))["account"] == "43"
    assert set(ctl.asked) == {"sonora-43"}


@pytest.mark.parametrize("uri", [ALBUM, STATION, TRACK], ids=["album", "station", "track"])
def test_a_service_only_its_own_player_can_follow_is_the_one_that_refuses(house, uri):
    ctl = house(address="x-own://{}")
    answer = _play(uri.format("43"))
    assert (answer["url"], answer["reason"], answer["service"]) == ("", "service-refused", "Tonewell")
    assert set(ctl.asked) == {"speakers-43"}


def test_an_item_that_names_no_account_cannot_be_asked_for(house):
    ctl = house()
    assert _play(ALBUM.format("")) == {"url": "", "reason": "needs-link", "service": "Tonewell"}
    assert ctl.asked == []


def test_an_account_no_longer_on_the_system_stands_for_the_first_there_is(house):
    # A favorite saved before the account was removed and added again.
    ctl = house()
    assert _play(ALBUM.format("7"))["account"] == "22"
    assert set(ctl.asked) == {"speakers-22"}
    # One linked in Sonora comes before one that is not.
    ctl = house(own=("43",))
    assert _play(ALBUM.format("7"))["account"] == "43"
    assert set(ctl.asked) == {"sonora-43"}


def test_one_accounts_login_does_not_answer_for_the_other(house):
    ctl = house(own=("22",))
    _play(ALBUM.format("43"))
    assert set(ctl.asked) == {"speakers-43"}


def test_a_login_the_service_stopped_taking_gives_way_to_one_it_takes(house):
    # The speakers keep a login after that. The item is still the other account's.
    ctl = house(own=("22",), dead=("speakers-43",))
    answer = _play(ALBUM.format("43"))
    assert answer["url"] and answer["account"] == "43"
    assert set(ctl.asked) == {"sonora-22"}
    # With no other login it is as good as none, and linking is what would help.
    ctl = house(dead=("speakers-43",))
    assert _play(ALBUM.format("43"))["reason"] == "needs-link" and ctl.asked == []


def test_an_account_with_no_login_goes_by_the_one_there_is(house):
    ctl = house(held={"22": "speakers-22", "43": ""})
    assert _play(ALBUM.format("43"))["url"]
    assert set(ctl.asked) == {"speakers-22"}


def test_one_account_is_asked_as_it_always_was(house):
    # Whatever the address says, and with nothing for the page to tell apart.
    for serial in ("22", "7", ""):
        ctl = house(held={"22": "speakers-22"})
        answer = _play(ALBUM.format(serial))
        assert answer["account"] == "" and all("sn" not in row for row in answer["queue"])
        assert set(ctl.asked) == {"speakers-22"}
    # Sonora's own login, from before logins were put to accounts, comes before the speakers'.
    ctl = house(held={"22": "speakers-22"})
    ctl.service_tokens[(HH, SID, "")] = {"token": "sonora", "key": "k"}
    assert _play(ALBUM.format("22"))["url"] and set(ctl.asked) == {"sonora"}


# --- the list ----------------------------------------------------------------------------------

def _playlist(ctl, *serials):
    """A Sonos playlist holding a song of each account."""
    rows = [SimpleNamespace(id=f"SQ:17/{n}", uri=f"x-sonos-http:track%3a{n}.mp3?sid=212&sn={serial}", title=f"Song {n}",
                            artist="TWRP", creator="", album="", art_uri="", duration="0:03:23", is_container=False)
            for n, serial in enumerate(serials, 1)]

    async def browse_all(_host, _object_id, limit=0):
        return rows
    ctl.content = SimpleNamespace(browse_all=browse_all)


def test_an_album_says_whose_it_is_on_every_row(house):
    house()
    assert [row["sn"] for row in _play(ALBUM.format("43"))["queue"]] == ["43", "43"]


def test_a_sonos_playlist_asks_for_each_song_as_its_own_account(house):
    ctl = house()
    _playlist(ctl, "22", "43")
    answer = asyncio.run(main._speaker_list_stream(PLAYLIST, "RINCON_X"))
    assert [row["sn"] for row in answer["queue"]] == ["22", "43"] and answer["account"] == "22"
    more = asyncio.run(main._radio_track(main._RADIO_SESSIONS[answer["session"]]))
    assert more["account"] == "43" and ctl.asked == ["speakers-22", "speakers-43"]


def test_a_song_and_an_album_are_added_as_their_own_accounts(house):
    ctl = house()
    started = asyncio.run(main.stream_queue_start(main.BrowserQueueStart(uri=TRACK.format("43"), zone="RINCON_X")))
    assert [row["sn"] for row in started["queue"]] == ["43"] and ctl.asked == ["speakers-43"]
    listing = asyncio.run(main.stream_queue_edit(started["session"], main.BrowserQueueEdit(
        action="add", uri=ALBUM.format("22"), zone="RINCON_X")))
    assert [row["sn"] for row in listing["queue"]] == ["43", "22", "22"] and set(ctl.asked[1:]) == {"speakers-22"}
    # Each is then fetched with the login it was added with.
    held = main._RADIO_SESSIONS[started["session"]]
    assert [main._track_context(held, t)["token"] for t in held["tracks"]] == ["speakers-43", "speakers-22", "speakers-22"]


def _rebuild(source, *rows):
    answer = asyncio.run(main.stream_queue_rebuild(main.BrowserQueueRebuild(
        rows=[main.BrowserQueueRow(title="Song", **row) for row in rows], zone="RINCON_X", source=source)))
    held = main._RADIO_SESSIONS[answer["session"]]
    return [row["sn"] for row in answer["queue"]], [main._track_context(held, t)["token"] for t in held["tracks"]]


def test_a_list_given_back_by_the_page_keeps_each_rows_account(house):
    ctl = house()
    assert _rebuild(ALBUM.format("22"), {"uri": "track:1", "sid": SID, "sn": "43"},      # named by the row
                    {"uri": "track:2", "sid": SID},                                      # an older row: by the album
                    {"uri": TRACK.format("43")}) == (                                    # added on the page
        ["43", "22", "43"], ["speakers-43", "speakers-22", "speakers-43"])
    _playlist(ctl, "22", "43")
    assert _rebuild(PLAYLIST, {"uri": "track:1"}, {"uri": "track:2"}) == (
        ["22", "43"], ["speakers-22", "speakers-43"])


def test_a_list_is_saved_with_each_songs_own_account(house, monkeypatch):
    ctl = house()
    _playlist(ctl, "22", "43")
    playing = asyncio.run(main._speaker_list_stream(PLAYLIST, "RINCON_X"))
    household = SimpleNamespace(id=HH, cloud_id=HH, zones=["RINCON_X"])
    ctl.households, ctl.household_of, saved = {HH: household}, lambda _zone: household, []
    ctl.zones = {"RINCON_X": SimpleNamespace(online=True)}

    async def serials(_zone):
        return {SID: "22"}

    async def create(_zone, _title):
        return "SQ:18"

    async def add(_zone, _list_id, uri, metadata):
        saved.append((main.smapi_account_serial(uri), "udn-43" in metadata))
        return 1

    monkeypatch.setattr(main, "_household_serials", serials)
    monkeypatch.setattr(main, "commands", lambda: SimpleNamespace(create_playlist=create, add_to_playlist=add))
    asyncio.run(main.stream_queue_save(playing["session"], main.BrowserQueueSave(title="Two of us", zone="RINCON_X")))
    assert saved == [("22", False), ("43", True)]


# --- ratings -----------------------------------------------------------------------------------

def _rate(account):
    return asyncio.run(main.rate_browser_item(main.BrowserRateBody(
        sid=SID, item_id="track:1", rating="1", zone="RINCON_X", account=account)))


def test_a_rating_goes_to_the_tracks_own_account_or_nowhere(house, monkeypatch):
    async def none(*_):
        return {}
    monkeypatch.setattr(main, "_rating_button", none)
    monkeypatch.setattr(main, "_rating_texts", none)
    ctl = house(own=("22",))
    ctl.zones = {"RINCON_X": object()}
    _rate("43")
    assert ctl.rated == ["speakers-43"]
    # Not said to be anyone's (an older page): the service's only login, as before.
    _rate("")
    assert ctl.rated == ["speakers-43", "sonora-22"]
    ctl = house(held={"22": "", "43": ""}, own=("22",))
    ctl.zones = {"RINCON_X": object()}
    with pytest.raises(HTTPException) as caught:
        _rate("43")
    assert caught.value.status_code == 409 and ctl.rated == []


def test_the_buttons_are_asked_for_as_the_tracks_own_account(house, monkeypatch):
    ctl = house()
    ctl.zones = {"RINCON_X": object()}
    asked = []

    async def provider_item(_ctl, _household, _service, sid, item, account, *_):
        asked.append((sid, item, account))
        return {}
    monkeypatch.setattr(main, "_provider_item", provider_item)
    asyncio.run(main.browser_item_metadata(SID, "track:1", "RINCON_X", "43"))
    assert asked == [(SID, "track:1", "43")]
