"""A favorite's picture is kept as the speakers would keep it, and one kept wrongly still shows.

A page names a picture by the address it draws it with: Sonora's own, around
the address of the player that answered. Handed to the speakers as it stood,
that became the favorite's picture, a path no speaker serves.
"""

import asyncio
from types import SimpleNamespace
from urllib.parse import quote

from backend.sonos.controller import Commands
from backend.sonos.didl import DidlItem, proxied, speaker_path, unproxied

OWN = "/getaa?s=1&u=x-sonosapi-stream%3astream_125%3fsid%3d896%26flags%3d8224%26sn%3d54"
DRAWN = proxied(f"http://192.0.2.175:1400{OWN}")
PROVIDER = "https://images.example.com/covers/600.jpg"


def test_a_drawn_address_opens_to_the_one_inside_it():
    assert unproxied(DRAWN) == f"http://192.0.2.175:1400{OWN}"
    assert unproxied(DRAWN + "&s=64") == f"http://192.0.2.175:1400{OWN}"
    assert unproxied(PROVIDER) == PROVIDER
    assert unproxied(OWN) == OWN


def test_a_speakers_address_is_kept_as_its_path():
    assert speaker_path(f"http://192.0.2.175:1400{OWN}") == OWN
    assert speaker_path(PROVIDER) == PROVIDER
    assert speaker_path("http://images.example.com/a.jpg") == "http://images.example.com/a.jpg"
    assert speaker_path(OWN) == OWN
    assert speaker_path("") == ""


def _saved(art):
    """What add_favorite hands the speakers as the picture, for ``art`` from a page."""
    sent = {}

    async def call(host, service, action, args, **_kwargs):
        sent.update(args)
        return SimpleNamespace(args={}, get=lambda key, default="": default)

    commands = Commands(SimpleNamespace(soap=SimpleNamespace(call=call)))
    commands._household_host = lambda zone: "192.0.2.10"
    asyncio.run(commands.add_favorite("RINCON_R", "A station", "x-sonosapi-stream:stream_125?sid=896",
                                      "", "Station", art))
    elements = sent["Elements"]
    if "<upnp:albumArtURI>" not in elements:
        return None
    return elements.split("<upnp:albumArtURI>")[1].split("</upnp:albumArtURI>")[0].replace("&amp;", "&")


def test_a_favorite_is_saved_with_the_speakers_own_path():
    assert _saved(DRAWN) == OWN
    assert _saved(OWN) == OWN


def test_a_services_picture_is_saved_as_it_is():
    assert _saved(proxied(PROVIDER)) == PROVIDER
    assert _saved(PROVIDER) == PROVIDER


def test_no_picture_saves_none():
    assert _saved("") is None


def test_one_kept_wrongly_is_aimed_at_the_player_answering_now():
    kept = DidlItem(id="FV:2/9", art_uri=DRAWN)
    assert kept.art_url("192.0.2.15") == "/api/art?u=" + quote(f"http://192.0.2.15:1400{OWN}", safe="")


def test_one_kept_wrongly_around_a_services_picture_is_that_picture():
    assert DidlItem(id="FV:2/9", art_uri=proxied(PROVIDER)).art_url("192.0.2.15") == PROVIDER


def test_the_usual_addresses_are_untouched():
    assert DidlItem(id="1", art_uri=OWN).art_url("192.0.2.15") == proxied(f"http://192.0.2.15:1400{OWN}")
    assert DidlItem(id="1", art_uri=PROVIDER).art_url("192.0.2.15") == PROVIDER
    assert DidlItem(id="1", art_uri="").art_url("192.0.2.15") == ""
