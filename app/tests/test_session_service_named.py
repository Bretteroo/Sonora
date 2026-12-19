"""A session pushed in from its own app is named by that app.

A Spotify Connect session's own address (``x-sonos-vli:…:2,spotify:…``)
carries no ``sid``. While a room held it, Sonora had no service to name and
the themes fell back to "AirPlay or Spotify Connect", then showed Spotify a
second later when the speaker moved to the track's own address.
"""

from backend.sonos.controller import SonosController
from backend.sonos.models import TransportState


def controller():
    ctl = SonosController.__new__(SonosController)
    ctl._service_names = {12: "Spotify", 204: "Apple Music", 254: "TuneIn"}
    return ctl


def named(track_uri="", media_uri=""):
    transport = TransportState()
    transport.track_uri, transport.media_uri = track_uri, media_uri
    controller()._name_service(transport)
    return transport


def test_a_spotify_session_address_names_spotify():
    t = named("x-sonos-vli:RINCON_000E588357A201400:2,spotify:feb054acfe14825acc3731ce23e9215c")
    assert (t.service_id, t.service_name) == (12, "Spotify")
    assert t.source == "external_session"


def test_a_session_held_in_the_queue_slot_names_spotify():
    t = named("x-sonos-vli:RINCON_000E588357A201400:2,spotify:feb054acfe14825acc3731ce23e9215c",
              "x-rincon-queue:RINCON_000E588357A201400#vli")
    assert t.service_name == "Spotify"


def test_the_tracks_own_address_still_wins():
    t = named("x-sonos-spotify:spotify:track:1U39k07lfZQ0QZGZ2klJWw?sid=12&flags=0&sn=51",
              "x-rincon-queue:RINCON_000E588357A201400#vli")
    assert (t.service_id, t.service_name) == (12, "Spotify")


def test_airplay_names_no_service():
    t = named("x-sonos-vli:RINCON_000E588357A201400:1,airplay:abc123")
    assert (t.service_id, t.service_name) == (None, "")


def test_an_app_missing_from_the_directory_names_nothing():
    ctl = controller()
    ctl._service_names = {254: "TuneIn"}
    transport = TransportState()
    transport.track_uri = "x-sonos-vli:RINCON_X:2,spotify:abc"
    ctl._name_service(transport)
    assert (transport.service_id, transport.service_name) == (None, "")


def test_a_room_read_before_the_directory_is_named_when_it_is_sent():
    """The directory is read on demand, often after the room was first
    read, so the name is looked up again whenever the room is sent."""
    from backend.sonos.controller import ZoneState
    room = ZoneState(uuid="RINCON_A01400", name="Pool", host="192.168.0.10")
    room.transport.track_uri = "x-sonos-vli:RINCON_A01400:2,spotify:feb054acfe14825acc3731ce23e9215c"
    room.transport.media_uri = "x-rincon-queue:RINCON_A01400#vli"
    assert room.as_dict({})["transport"]["service_name"] == ""
    assert room.as_dict({12: "Spotify"})["transport"]["service_name"] == "Spotify"
