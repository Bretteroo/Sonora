"""A picture a service names by a path alone is completed with the service's own address.

SoundCloud names the pictures of its own lists, and of a playlist with no cover, as
"images/heart_legacy.png". Neither Sonora nor a speaker has the file, so the rows drew the
gray record.
"""

import asyncio
from types import SimpleNamespace

import pytest

from backend import main
from backend.sonos import pictures
from backend.sonos.controller import SonosController, ZoneState
from backend.sonos.didl import parse_didl, unproxied
from backend.sonos.services import ServiceReader
from backend.sonos.smapi import SmapiClient

HOME = "https://api.tonewell.example/"
HEART = "images/heart_legacy.png"
WHOLE = HOME + HEART
LIKES = "x-rincon-cpcontainer:1006206clikes?sid=160&flags=8300&sn=67"


@pytest.fixture(autouse=True)
def known(monkeypatch):
    monkeypatch.setattr(pictures, "_ADDRESSES", {160: HOME})


@pytest.mark.parametrize("picture, address, whole", [
    (HEART, HOME, WHOLE),
    (HEART, "https://api.tonewell.example/smapi/v1", "https://api.tonewell.example/smapi/" + HEART),
    ("/images/x.png", "https://api.tonewell.example/smapi/v1", "https://api.tonewell.example/images/x.png"),
    ("//cdn.example/x.png", HOME, "https://cdn.example/x.png"),
    ("https://cdn.example/x.png", HOME, "https://cdn.example/x.png"),
    ("", HOME, ""),
    (HEART, "", HEART),
])
def test_a_path_is_completed_and_an_address_left_alone(picture, address, whole):
    assert pictures.whole(picture, address) == whole


def test_a_speakers_own_path_is_left_to_the_speaker():
    assert pictures.of_item("/getaa?s=1&u=x", 160) == "/getaa?s=1&u=x"
    assert pictures.of_item(HEART, 160) == WHOLE
    # No speaker has a service's picture, so without the service's address there is none.
    assert pictures.of_item(HEART, 161) == pictures.of_item(HEART, None) == ""


# --- what the service says -----------------------------------------------------------------------

def _answer(call, row):
    return ('<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>'
            f'<{call}Response xmlns="http://www.sonos.com/Services/1.1"><{call}Result>{row}</{call}Result>'
            f'</{call}Response></s:Body></s:Envelope>')


LIST = f"<mediaCollection><id>likes</id><title>Likes</title><itemType>playlist</itemType><albumArtURI>{HEART}</albumArtURI></mediaCollection>"
STREAM = f"<mediaMetadata><id>s1</id><title>One</title><itemType>stream</itemType><streamMetadata><logo>{HEART}</logo></streamMetadata></mediaMetadata>"
SONG = f"<mediaMetadata><id>t1</id><title>One</title><itemType>track</itemType><trackMetadata><albumArtURI>{HEART}</albumArtURI></trackMetadata></mediaMetadata>"


def _client(answer):
    client = SmapiClient.__new__(SmapiClient)
    client.on_page = None
    client._filtered = lambda page, _household: page

    async def call(*_args, **_kwargs):
        return answer
    client._call = call
    return client


@pytest.mark.parametrize("row", [LIST, STREAM, SONG], ids=["list", "stream", "song"])
def test_every_answer_a_service_gives_has_its_pictures_completed(row):
    asked = {"endpoint": HOME, "service_name": "Tonewell"}

    async def rows():
        browsed = await _client(_answer("getMetadata", row)).get_metadata(item_id="root", **asked)
        found = await _client(_answer("search", row)).search(category_id="all", term="x", **asked)
        extended = await _client(_answer("getExtendedMetadata", row)).get_extended_metadata_item(item_id="x", **asked)
        return [browsed.items[0], found.items[0], extended]
    assert [item.art for item in asyncio.run(rows())] == [WHOLE] * 3


def test_one_item_asked_about_has_its_picture_completed():
    # getMediaMetadata's answer is the item itself, with no wrapper around it.
    answer = _answer("getMediaMetadata", f"<id>t1</id><title>One</title><itemType>track</itemType><albumArtURI>{HEART}</albumArtURI>")
    item = asyncio.run(_client(answer).get_media_metadata(endpoint=HOME, service_name="Tonewell", item_id="t1"))
    assert item.art == WHOLE


def test_an_svg_is_handed_out_as_sonoras_own_copy():
    """A browser draws an SVG only where its server names the type, and a service's may not."""
    listed = []

    async def sized(_manifest, url, want):
        return url.replace("_legacy.png", "_24.svg") if want >= 24 else url
    ctl = SimpleNamespace(presentation=SimpleNamespace(sized=sized), list_picture=listed.append)
    service = SimpleNamespace(manifest_uri="m")
    svg = HOME + "images/heart_24.svg"
    answer = asyncio.run(main._sized_picture(ctl, service, WHOLE, 290))
    assert answer.startswith("/api/art?u=") and unproxied(answer) == svg and listed == [svg]
    # Any other picture is drawn from the service itself, as it was.
    assert asyncio.run(main._sized_picture(ctl, service, WHOLE, 16)) == WHOLE and listed == [svg]


# --- what a speaker says of it --------------------------------------------------------------------

def test_the_speakers_list_of_services_says_where_each_is(monkeypatch):
    monkeypatch.setattr(pictures, "_ADDRESSES", {})
    listed = ('&lt;Services&gt;&lt;Service Id="160" Name="Tonewell" Version="1.1" Uri="http://plain.example/" '
              f'SecureUri="{HOME}"&gt;&lt;Policy Auth="AppLink"/&gt;&lt;/Service&gt;&lt;/Services&gt;')

    class Soap:
        async def call(self, *_args, **_kwargs):
            return {"AvailableServiceDescriptorList": listed}

    async def none(*_args, **_kwargs):
        return set()
    reader = ServiceReader(Soap())
    reader._service_ids_in_use = reader._anonymous_in_use = none
    asyncio.run(reader.read("10.0.0.5"))
    assert pictures.of_item(HEART, 160) == WHOLE


def _didl(art, uri=LIKES):
    return ('<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" '
            'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"><item id="1" parentID="0"><dc:title>Likes</dc:title>'
            f'<upnp:class>object.item.audioItem.musicTrack</upnp:class><upnp:albumArtURI>{art}</upnp:albumArtURI>'
            f'<res protocolInfo="x">{uri.replace("&", "&amp;")}</res></item></DIDL-Lite>')


def test_a_saved_item_draws_the_services_picture():
    assert parse_didl(_didl(HEART))[0].as_dict("10.0.0.5")["art"] == WHOLE
    assert parse_didl(_didl(HEART, "x-file-cifs://nas/a.mp3"))[0].as_dict("10.0.0.5")["art"] == ""
    speakers = parse_didl(_didl("/getaa?s=1"))[0].as_dict("10.0.0.5")["art"]
    assert speakers.startswith("/api/art?u=") and "10.0.0.5" in speakers


def test_a_room_draws_the_services_picture():
    room = ZoneState(uuid="Z", name="Den", host="10.0.0.5")
    room.transport.service_id = 160
    SonosController._apply_track_metadata(room.transport, _didl(HEART))
    assert room.transport.album_art_uri == WHOLE == SonosController.speaker_art_url(room)
    assert SonosController._speaker_url(room, "/getaa?s=1") == "http://10.0.0.5:1400/getaa?s=1"
    # Never aimed at a speaker, which has no such file.
    assert SonosController._speaker_url(room, HEART) == ""


def test_something_played_before_draws_the_services_picture(monkeypatch):
    noted = [{"uri": LIKES, "title": "Likes", "art": HEART, "service_id": 160},
             {"uri": "x-rincon-cpcontainer:1?sid=161", "title": "Gone", "art": HEART, "service_id": 161},
             {"uri": "x-rincon-mp3radio://r.example", "title": "Plain", "art": ""}]
    vouched = []

    async def nothing(*_args):
        return None
    monkeypatch.setattr(main, "_station_pictures", nothing)
    monkeypatch.setattr(main, "controller", lambda: SimpleNamespace(
        zone=lambda _uuid: SimpleNamespace(host="10.0.0.5"), household_of=lambda _uuid: SimpleNamespace(id="H"),
        recent=SimpleNamespace(items=lambda _household: noted), remember_picture=vouched.append))
    answer = asyncio.run(main.recently_played("Z"))
    assert [row["art"] for row in answer["items"]] == [WHOLE, "", ""] and vouched == [WHOLE]
    # The list itself is not rewritten: the service may only be unknown for now.
    assert [entry["art"] for entry in noted] == [HEART, HEART, ""]


def test_what_a_room_starts_is_noted_with_the_services_picture():
    ctl = SonosController.__new__(SonosController)
    noted = []

    async def looked_up(*_args, **_kwargs):
        return None
    ctl.recent = SimpleNamespace(note=lambda _household, entry: noted.append(entry) or True)
    ctl.household_of = lambda _uuid: SimpleNamespace(id="H")
    ctl._broadcast = looked_up
    room = ZoneState(uuid="Z", name="Den", host="10.0.0.5", is_coordinator=True)
    room.transport.service_id, room.transport.state = 160, "PLAYING"
    room.transport.media_uri = room.transport.track_uri = LIKES
    room.media_metadata, room.media_metadata_uri = _didl(HEART), LIKES
    asyncio.run(ctl._note_recently_played(room))
    assert [entry["art"] for entry in noted] == [WHOLE]


def test_a_sonos_playlists_song_draws_the_services_picture(monkeypatch):
    song = "x-sonos-http:track%3a1.mp3?sid=160&sn=67"

    async def browse_all(_host, _object_id, limit=0):
        return parse_didl(_didl(HEART, song))

    async def service(*_args):
        return SimpleNamespace(id=160, name="Tonewell", auth="AppLink", endpoint=HOME)

    async def login(*_args):
        return {}, ""
    monkeypatch.setattr(main, "controller", lambda: SimpleNamespace(
        household_of=lambda _uuid: SimpleNamespace(id="H"), content=SimpleNamespace(browse_all=browse_all)))
    monkeypatch.setattr(main, "_host_for", lambda _zone: "10.0.0.5")
    monkeypatch.setattr(main, "_cached_service", service)
    monkeypatch.setattr(main, "_stream_login", login)
    read = asyncio.run(main._saved_queue_tracks("file:///jffs/settings/savedqueues.rsq#17", "Z"))
    assert [track.art for track in read["tracks"]] == [WHOLE]


def test_a_favorite_is_saved_with_the_services_picture(monkeypatch):
    room = ZoneState(uuid="Z", name="Den", host="10.0.0.5", is_coordinator=True)
    room.transport.service_id, saved = 160, []

    async def media_info(_uuid):
        return {"uri": LIKES, "metadata": _didl(HEART)}

    async def add_favorite(_uuid, _title, _uri, _metadata, _description, art):
        saved.append(art)
        return {"id": "FV:2/1"}
    monkeypatch.setattr(main, "controller", lambda: SimpleNamespace(coordinator_of=lambda _uuid: room))
    monkeypatch.setattr(main, "commands", lambda: SimpleNamespace(media_info=media_info, add_favorite=add_favorite))
    asyncio.run(main.add_station_favorite("Z"))
    assert saved == [WHOLE]
