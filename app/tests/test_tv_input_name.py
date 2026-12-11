"""A television input keeps the name it had while it had a signal.

With the TV off an Arc Ultra calls its HDMI input "spdif", and "hdmi" again
when the TV comes on, so No Signal shows the name last seen with a signal,
or none at all for a room not yet seen with one.
"""
from backend.sonos.controller import ZoneState


def _soundbar(ht_input, ht_signal, seen=""):
    state = ZoneState(uuid="RINCON_FR", name="Family Room", host="10.0.0.5")
    state.transport.media_uri = state.transport.track_uri = "x-sonos-htastream:RINCON_FR:spdif"
    state.ht_input, state.ht_signal, state.ht_input_seen = ht_input, ht_signal, seen
    return state.as_dict()["transport"]


def test_named_with_a_signal():
    tr = _soundbar("HDMI", "Silence")
    assert (tr["source"], tr["tv_input"], tr["tv_signal"]) == ("tv", "HDMI", True)


def test_no_signal_keeps_the_name_seen_with_one():
    tr = _soundbar("SPDIF", "No Signal", seen="HDMI")
    assert (tr["tv_input"], tr["tv_signal"]) == ("HDMI", False)


def test_unnamed_until_seen_with_a_signal():
    tr = _soundbar("SPDIF", "No Signal")
    assert (tr["tv_input"], tr["tv_signal"]) == ("", False)


def test_the_speaker_names_its_own_input():
    """Read on the LAN from the player's playbackMetadata, no account."""
    import asyncio
    from types import SimpleNamespace as NS
    from backend.sonos.controller import SonosController

    body = {"_objectType": "metadataStatus", "container": {
        "type": "linein.homeTheater.hdmi",
        "htInputFormat": {"streamDescription": "Dolby Atmos"}}}
    asked = []

    class Resp:
        status = 200
        async def json(self, content_type=None):
            return body
        async def __aenter__(self):
            return self
        async def __aexit__(self, *exc):
            return False

    class Session:
        def get(self, url, **kw):
            asked.append(url)
            return Resp()

    state = ZoneState(uuid="RINCON_FR", name="Family Room", host="10.0.0.5")
    state.transport.media_uri = state.transport.track_uri = "x-sonos-htastream:RINCON_FR:spdif"
    state.is_coordinator = True
    ctl = SonosController.__new__(SonosController)
    ctl._session = Session()
    ctl._muse_status = {}
    ctl.registry = NS(households={})
    ctl.zones = {"RINCON_FR": state}
    group = NS(id="RINCON_FR:1", coordinator_uuid="RINCON_FR")
    ctl.household_of = lambda uuid: NS(group_for_zone=lambda u: group, groups={group.id: group})

    async def publish(_state):
        return None
    ctl._publish_zone = publish
    asyncio.run(ctl._read_tv_input(state))
    assert asked and asked[0].endswith("/groups/RINCON_FR%3A1/playbackMetadata")
    assert (state.ht_input, state.ht_signal) == ("HDMI", "Dolby Atmos")
    assert state.ht_input_seen == "HDMI"

    # The television goes off: the speaker says SPDIF, the name stays HDMI.
    body["container"] = {"type": "linein.homeTheater.spdif",
                         "htInputFormat": {"streamDescription": "No Signal"}}
    asyncio.run(ctl._read_tv_input(state))
    assert (state.ht_input, state.ht_input_seen) == ("SPDIF", "HDMI")
    assert state.as_dict()["transport"]["tv_input"] == "HDMI"
