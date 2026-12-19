"""A station on a service's home page is played as a station.

The home pages come from the content service, whose names are not always
SMAPI's: TuneIn (New) calls its stations "station" and Sonos Radio calls a
live one "broadcast" where SMAPI says "stream". Read as songs, they were
queued as x-sonos-http tracks and the players refused them with UPnP 701
("Holiday Hits" on TuneIn (New)'s Hear The Holidays shelf, KXT on Sonos
Radio's Favorites).
"""

from dataclasses import replace

import pytest

from backend.sonos.contentsvc import _item
from backend.sonos.playback import playable


def row(kind, object_id, name):
    return {"id": {"objectId": object_id}, "content": {"track": {"type": kind, "name": name}}}


@pytest.mark.parametrize("kind", ["station", "track.station", "broadcast", "track.broadcast"])
def test_a_live_station_reads_as_smapis_stream(kind):
    item = _item(row(kind, "s249952", "Holiday Hits"))
    assert item.item_type == "stream" and not item.is_container


def test_a_tunein_station_from_the_home_page_plays_as_a_stream():
    item = _item(row("station", "s249952", "Holiday Hits"))
    item = replace(item, can_play=True)
    uri, metadata = playable(item, 333, "6")
    assert uri == "x-sonosapi-stream:s249952?sid=333&flags=8224&sn=6"
    assert "object.item.audioItem.audioBroadcast" in metadata


def test_a_sonos_radio_broadcast_plays_as_a_stream():
    item = _item(row("broadcast", "tunein:9940", "KXT"))
    item = replace(item, can_play=True)
    uri, _ = playable(item, 303, "1")
    assert uri == "x-sonosapi-stream:tunein%3A9940?sid=303&flags=8224&sn=1"


def test_other_names_are_kept_as_they_are():
    assert _item(row("trackList.program", "p1", "Chill")).item_type == "program"
    assert _item(row("track", "t1", "Song")).item_type == "track"
