"""Event parsing, including the malformed XML speakers really send."""

from backend.sonos.events import parse_notify

RCS = (
    '<?xml version="1.0"?>'
    '<e:propertyset xmlns:e="urn:schemas-upnp-org:event-1-0"><e:property>'
    "<LastChange>"
    '&lt;Event xmlns="urn:schemas-upnp-org:metadata-1-0/RCS/"&gt;'
    '&lt;InstanceID val="0"&gt;'
    '&lt;Volume channel="Master" val="38"/&gt;'
    '&lt;Volume channel="LF" val="100"/&gt;'
    '&lt;Mute channel="Master" val="0"/&gt;'
    '&lt;Bass val="3"/&gt;'
    "&lt;/InstanceID&gt;&lt;/Event&gt;"
    "</LastChange></e:property></e:propertyset>"
)


def test_channel_values_are_split_out_and_master_promoted():
    event = parse_notify("10.0.0.1", "RenderingControl", RCS, seq=7)
    assert event.seq == 7
    assert event.properties["Volume"] == "38"
    assert event.properties["Bass"] == "3"
    assert event.channels["LF"]["Volume"] == "100"
    assert event.channels["Master"]["Mute"] == "0"


def test_direct_properties_without_lastchange():
    body = (
        '<?xml version="1.0"?>'
        '<e:propertyset xmlns:e="urn:schemas-upnp-org:event-1-0">'
        "<e:property><UpdateID>12</UpdateID></e:property>"
        "<e:property><Curated>0</Curated></e:property>"
        "</e:propertyset>"
    )
    event = parse_notify("10.0.0.1", "Queue", body)
    assert event.properties == {"UpdateID": "12", "Curated": "0"}


def test_bare_ampersand_in_a_track_title_is_repaired():
    body = (
        '<?xml version="1.0"?>'
        '<e:propertyset xmlns:e="urn:schemas-upnp-org:event-1-0"><e:property>'
        "<LastChange>"
        '&lt;Event xmlns="urn:schemas-upnp-org:metadata-1-0/AVT/"&gt;'
        '&lt;InstanceID val="0"&gt;'
        '&lt;CurrentTrackURI val="x-sonos-http:t?sid=12&amp;sn=9"/&gt;'
        "&lt;/InstanceID&gt;&lt;/Event&gt;"
        "</LastChange></e:property></e:propertyset>"
    )
    event = parse_notify("10.0.0.1", "AVTransport", body)
    assert event.properties["CurrentTrackURI"] == "x-sonos-http:t?sid=12&sn=9"


def test_lastchange_never_leaks_as_an_empty_property():
    event = parse_notify("10.0.0.1", "AVTransport", RCS)
    assert "LastChange" not in event.properties


def test_filename_titles_are_cleaned_and_identifiers_dropped():
    from backend.sonos.didl import clean_title

    assert clean_title("Voices Carry") == "Voices Carry"
    assert clean_title("RINCON_542A1B0000B201400.mp3") == ""
    assert clean_title("6d92e3c132f50077da22052fcb324767.mp3?authSig=abc") == ""
    assert clean_title("Sealed%20With%20A%20Kiss.flac") == "Sealed With A Kiss"
    # A real title containing a question mark must survive untouched.
    assert clean_title("Where Did You Sleep Last Night?") == (
        "Where Did You Sleep Last Night?")


def test_uri_schemes_cover_third_party_lan_servers():
    from backend.sonos.models import TransportState

    cases = {
        "http://192.168.0.101:8097/x.flac": "http_stream",
        "x-sonos-spotify:spotify:track:abc?sid=12": "service_track",
        "x-rincon-mp3radio://http://host/stream": "radio",
        "x-sonos-vli:RINCON_1:2,spotify:xyz": "external_session",
        "x-rincon-queue:RINCON_1#0": "queue",
        "": "idle",
    }
    for uri, expected in cases.items():
        assert TransportState(track_uri=uri).source == expected, uri


def test_home_theater_is_detected_but_input_not_guessed():
    from backend.sonos.models import TransportState

    tv = TransportState(track_uri="x-sonos-htastream:RINCON_1:spdif")
    assert tv.is_home_theater and tv.source == "tv"
    # The :spdif URI token is fixed and must never become a displayed label:
    # an HDMI bar reports the same token, so a guess would be wrong.
    assert not hasattr(tv, "tv_input")
    assert not TransportState(track_uri="x-rincon-queue:RINCON_1#0").is_home_theater


GOOLARRI_TRACK = (
    '<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" '
    'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" '
    'xmlns:r="urn:schemas-rinconnetworks-com:metadata-1-0/" '
    'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/">'
    '<item id="-1" parentID="-1" restricted="true">'
    '<res protocolInfo="x-rincon-mp3radio:*:*:*">'
    "x-rincon-mp3radio://https://firstnationsmedia.stream/8012/stream</res>"
    "<r:streamContent></r:streamContent><dc:title>stream</dc:title>"
    "<upnp:class>object.item</upnp:class></item></DIDL-Lite>"
)


def test_a_broadcast_titled_from_its_own_url_keeps_no_title():
    """Radio Goolarri (Community Radio Plus) as the speaker really reports it.

    The player names the track after the stream URL's last segment, so the
    DIDL reads <dc:title>stream</dc:title>. The room card must go on reading
    "Radio - Radio Goolarri" from the container, as the app's does.
    """
    from backend.sonos.controller import SonosController
    from backend.sonos.models import TransportState

    transport = TransportState(
        media_uri="x-sonosapi-stream:cbaa_svc_6GME?sid=330&flags=40&sn=10",
        track_uri="x-rincon-mp3radio://https://firstnationsmedia.stream/8012/stream",
        container_title="Radio Goolarri",
    )
    SonosController._apply_track_metadata(transport, GOOLARRI_TRACK)
    # The station's own name, which is what an event brings too.
    assert transport.title == "Radio Goolarri"


def test_a_stream_id_is_no_title():
    """Sonos Radio's BBC Radio 1 titles its track "bbc_radio_one", and the
    room's title flipped between that and the station's name."""
    from backend.sonos.controller import SonosController
    from backend.sonos.models import TransportState

    didl = (
        '<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" '
        'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/">'
        '<item id="-1"><dc:title>bbc_radio_one</dc:title></item></DIDL-Lite>'
    )
    transport = TransportState(
        media_uri="x-sonosapi-stream:tunein%3A9496?sid=303&flags=8224&sn=16",
        track_uri="x-sonosapi-hls:bbc_radio_one?sid=303",
        container_title="BBC Radio 1",
    )
    SonosController._apply_track_metadata(transport, didl)
    assert transport.title == "BBC Radio 1"


def test_a_real_song_on_a_station_survives():
    """The same scrub must not touch a station that names its track."""
    from backend.sonos.controller import SonosController
    from backend.sonos.models import TransportState

    didl = (
        '<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" '
        'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/">'
        '<item id="-1"><dc:title>Unitary</dc:title></item></DIDL-Lite>'
    )
    transport = TransportState(
        media_uri="x-sonosapi-stream:synphaera?sid=516&flags=8232&sn=5",
        track_uri="x-rincon-mp3radio://https://ice.somafm.com/synphaera",
        container_title="Synphaera Radio",
    )
    SonosController._apply_track_metadata(transport, didl)
    assert transport.title == "Unitary"


def test_a_position_carries_how_old_it_is():
    """RelTime is not evented, so a client has to know how stale it is.

    Without the age, a browser rendering a minute after the last reading
    starts its own clock from that reading and stays behind for the rest of
    the track (measured at a constant 29 seconds on 2026-09-14).
    """
    from time import monotonic

    from backend.sonos.controller import ZoneState
    from backend.sonos.models import TransportState

    state = ZoneState(uuid="RINCON_1", name="Spare Room", host="10.0.0.1")
    state.transport = TransportState(
        state="PLAYING", rel_time="0:00:30",
        position_read_at=monotonic() - 12.0)
    age = state.as_dict()["transport"]["position_age"]
    assert 11.5 <= age <= 12.5

    # A position never read reports no age rather than the whole uptime.
    state.transport.position_read_at = 0.0
    assert state.as_dict()["transport"]["position_age"] == 0.0


def test_a_pause_is_not_counted_into_the_positions_age():
    """A room that starts again is where it was paused, not the pause further on.

    Resuming goes PAUSED_PLAYBACK, TRANSITIONING, PLAYING, and only PLAYING
    reads the position again. In between, the reading taken at the pause went
    out with the whole pause as its age, and a client carrying it forward put
    the song that far ahead for a moment: timed lyrics leapt to another line
    and back.
    """
    from backend.sonos.controller import carry_position
    from backend.sonos.models import TransportState

    room = TransportState(state="PAUSED_PLAYBACK", rel_time="0:01:00", position_read_at=100.0)
    for said, now in (("TRANSITIONING", 160.0), ("PLAYING", 163.0)):
        carry_position(room, said, now)
        room.state = said
        assert (room.rel_time, room.position_read_at) == ("0:01:00", now)


def test_a_song_that_stalls_or_stops_stands_where_the_clients_had_counted_to():
    """A client counts only while a room is PLAYING, and otherwise shows the
    reading as it is: one taken as the song began put it back there."""
    from backend.sonos.controller import carry_position
    from backend.sonos.models import TransportState

    def left(said, **reading):
        room = TransportState(state="PLAYING", rel_time="0:59:55", position_read_at=100.0, **reading)
        carry_position(room, said, 110.7)
        return room.rel_time, room.position_read_at

    # In whole seconds the reading is half a second behind, on average.
    assert left("TRANSITIONING") == ("1:00:06", 110.7)
    assert left("PAUSED_PLAYBACK", position_exact=True) == ("1:00:05", 110.7)
    # One still held at its start has not moved.
    assert left("PAUSED_PLAYBACK", position_waiting=True) == ("0:59:55", 110.7)
    # Never read, it has nothing to be carried from.
    never = TransportState(state="PLAYING")
    carry_position(never, "STOPPED", 110.7)
    assert (never.rel_time, never.position_read_at) == ("0:00:00", 0.0)


# -- the callback address -----------------------------------------------------

ROUTES = (
    "Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT\n"
    "eth0\t00000000\t0141A8C0\t0003\t0\t0\t0\t00000000\t0\t0\t0\n"   # default via 192.168.65.1
    "eth0\t0041A8C0\t00000000\t0001\t0\t0\t0\t00FFFFFF\t0\t0\t0\n"   # 192.168.65.0/24
)


def test_a_speaker_reached_only_through_a_gateway_is_off_link(tmp_path):
    from backend.sonos.events import on_own_link
    table = tmp_path / "route"
    table.write_text(ROUTES)
    assert not on_own_link("192.168.1.138", table)
    assert on_own_link("192.168.65.20", table)
    # No table to read (not Linux): keep the plain choice.
    assert on_own_link("192.168.1.138", tmp_path / "missing")


async def test_the_sweep_finds_the_address_that_reaches_this_listener():
    import aiohttp
    from backend.sonos.events import EventListener
    async with aiohttp.ClientSession() as session:
        listener = EventListener(session, port=0)
        await listener.start()
        try:
            # Every 127.0.0.x reaches a listener on all interfaces.
            found = await listener._find_own_address("127.0.0.9")
        finally:
            await listener.stop()
    assert found is not None and found.startswith("127.0.0.")


# -- an address that stops reaching Sonora ------------------------------------

DEAD = "192.0.2.1"  # TEST-NET-1: never answers


async def listener_with_subscriptions(monkeypatch, callback, found):
    """A started listener whose speakers were given ``callback``, with three
    subscriptions on two speakers, and whose search for its address finds
    ``found``. Subscribing records what was asked instead of reaching out."""
    import aiohttp
    from backend.sonos import events
    from backend.sonos.const import AV_TRANSPORT, RENDERING_CONTROL
    session = aiohttp.ClientSession()
    listener = events.EventListener(session, port=0)
    await listener.start()
    listener.CALLBACK_ANSWER_S = 0.3
    listener._callback_ip = callback
    for host, service in (("127.0.0.3", AV_TRANSPORT), ("127.0.0.3", RENDERING_CONTROL), ("127.0.0.4", AV_TRANSPORT)):
        listener._subs[(host, service.name)] = events._Subscription(host=host, service=service, sid="uuid:old", timeout=600)
    asked = []

    async def subscribe(host, service, *, why=None):
        asked.append((host, service.name, listener._callback_ip))
        listener._subs[(host, service.name)] = events._Subscription(host=host, service=service, sid="uuid:new", timeout=600)
        return True

    async def search(host):
        return found

    monkeypatch.setattr(listener, "subscribe", subscribe)
    monkeypatch.setattr(listener, "_callback_address", search)
    return listener, session, asked


async def test_a_changed_address_moves_every_subscription(monkeypatch):
    # The speakers were given an address that no longer answers; the one that
    # does now is found and every subscription is taken out again naming it.
    listener, session, asked = await listener_with_subscriptions(monkeypatch, DEAD, "127.0.0.1")
    try:
        assert await listener._check_callback("127.0.0.3") is True
    finally:
        await listener.stop()
        await session.close()
    assert listener._callback_ip == "127.0.0.1"
    assert sorted(asked) == [("127.0.0.3", "AVTransport", "127.0.0.1"), ("127.0.0.3", "RenderingControl", "127.0.0.1"),
                             ("127.0.0.4", "AVTransport", "127.0.0.1")]


async def test_an_address_that_still_answers_moves_nothing(monkeypatch):
    listener, session, asked = await listener_with_subscriptions(monkeypatch, "127.0.0.1", "127.0.0.2")
    try:
        assert await listener._check_callback("127.0.0.3") is False
    finally:
        await listener.stop()
        await session.close()
    assert listener._callback_ip == "127.0.0.1" and asked == []


async def test_no_move_to_an_address_that_does_not_answer_either(monkeypatch):
    listener, session, asked = await listener_with_subscriptions(monkeypatch, DEAD, "192.0.2.2")
    try:
        assert await listener._check_callback("127.0.0.3") is False
    finally:
        await listener.stop()
        await session.close()
    assert listener._callback_ip == DEAD and asked == []


async def test_a_refused_renewal_after_the_address_moved_subscribes_once(monkeypatch):
    # Every speaker refuses its renewals at about the same time; the first
    # refusal moves them all, and the rest find theirs already taken out again.
    listener, session, asked = await listener_with_subscriptions(monkeypatch, DEAD, "127.0.0.1")
    refused = list(listener._subs.values())
    try:
        import asyncio
        await asyncio.gather(*(listener._resubscribe(sub) for sub in refused))
    finally:
        await listener.stop()
        await session.close()
    assert len(asked) == 3 and {ip for *_, ip in asked} == {"127.0.0.1"}


async def test_a_refused_renewal_with_a_good_address_subscribes_again(monkeypatch):
    # A speaker that rebooted forgot us; the address is fine, so only that
    # subscription is taken out again.
    listener, session, asked = await listener_with_subscriptions(monkeypatch, "127.0.0.1", "127.0.0.2")
    sub = listener._subs[("127.0.0.4", "AVTransport")]
    try:
        await listener._resubscribe(sub)
    finally:
        await listener.stop()
        await session.close()
    assert asked == [("127.0.0.4", "AVTransport", "127.0.0.1")]


# -- a subscription that lapses while the network is down ---------------------

async def test_a_resubscribe_that_fails_is_left_for_the_sweep(monkeypatch):
    # The renewal failed and so did the try after it (a router updating):
    # the subscription is dropped from the live ones, still wanted, and the
    # sweep takes it out again once the speaker answers.
    listener, session, asked = await listener_with_subscriptions(monkeypatch, "127.0.0.1", "127.0.0.2")
    sub = listener._subs[("127.0.0.4", "AVTransport")]
    listener._wanted[("127.0.0.4", "AVTransport")] = sub.service
    down = True

    async def subscribe(host, service, *, why=None):
        asked.append((host, service.name))
        if down:
            return False
        listener._subs[(host, service.name)] = sub
        return True

    async def subscribe_many(host, services):
        return {s.name: await subscribe(host, s) for s in services}

    monkeypatch.setattr(listener, "subscribe", subscribe)
    monkeypatch.setattr(listener, "subscribe_many", subscribe_many)
    try:
        await listener._resubscribe(sub)
        assert ("127.0.0.4", "AVTransport") not in listener._subs
        down = False
        await listener._restore_missing()
    finally:
        await listener.stop()
        await session.close()
    assert asked == [("127.0.0.4", "AVTransport"), ("127.0.0.4", "AVTransport")]


async def test_a_failed_address_check_does_not_stop_the_resubscribe(monkeypatch):
    # With the network down the address check itself raises; that once ended
    # the retry before it subscribed at all.
    listener, session, asked = await listener_with_subscriptions(monkeypatch, "127.0.0.1", "127.0.0.2")

    async def unreachable(host):
        raise OSError(101, "Network is unreachable")

    monkeypatch.setattr(listener, "_check_callback", unreachable)
    try:
        await listener._resubscribe(listener._subs[("127.0.0.4", "AVTransport")])
    finally:
        await listener.stop()
        await session.close()
    assert asked == [("127.0.0.4", "AVTransport", "127.0.0.1")]


async def test_the_sweep_leaves_live_subscriptions_and_players_given_up():
    import aiohttp
    from backend.sonos import events
    from backend.sonos.const import AV_TRANSPORT
    session = aiohttp.ClientSession()
    listener = events.EventListener(session, port=0)
    asked = []

    async def subscribe_many(host, services):
        asked.append(host)
        return {}

    listener.subscribe_many = subscribe_many
    for host in ("127.0.0.3", "127.0.0.4", "127.0.0.5"):
        listener._wanted[(host, AV_TRANSPORT.name)] = AV_TRANSPORT
    listener._subs[("127.0.0.3", AV_TRANSPORT.name)] = events._Subscription(
        host="127.0.0.3", service=AV_TRANSPORT, sid="uuid:live", timeout=600)
    listener.retain({"127.0.0.3", "127.0.0.4"})
    try:
        await listener._restore_missing()
    finally:
        await session.close()
    assert asked == ["127.0.0.4"]


def test_the_network_coming_back_is_a_change(monkeypatch):
    # A router restarting for an update: no route, then the same one back.
    from backend.sonos import events
    listener = events.EventListener.__new__(events.EventListener)
    listener._route = events._UNCHECKED
    routes = iter(["192.168.1.20", OSError(101, "Network is unreachable"), "192.168.1.20",
                   "192.168.1.20", "10.0.0.5"])

    def route(host):
        value = next(routes)
        if isinstance(value, Exception):
            raise value
        return value

    monkeypatch.setattr(events, "local_ip_for", route)
    seen = [listener._network_changed("192.168.1.165") for _ in range(5)]
    # First check, outage, back, unchanged, another network.
    assert seen == [False, False, True, False, True]


async def test_a_gone_renewal_is_left_for_the_sweep(monkeypatch):
    listener, session, asked = await listener_with_subscriptions(monkeypatch, "127.0.0.1", "127.0.0.2")
    sub = listener._subs[("127.0.0.4", "AVTransport")]
    sub.timeout = 0

    class Gone:
        status, headers = 410, {}

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

    from backend.sonos import events
    monkeypatch.setattr(listener._session, "request", lambda *a, **k: Gone())

    async def no_wait(_):
        return None

    monkeypatch.setattr(events.asyncio, "sleep", no_wait)
    try:
        await listener._renew_loop(sub)
    finally:
        monkeypatch.undo()
        await listener.stop()
        await session.close()
    assert ("127.0.0.4", "AVTransport") not in listener._subs and asked == []


async def test_a_network_change_takes_out_every_subscription_again(monkeypatch):
    import asyncio
    listener, session, asked = await listener_with_subscriptions(monkeypatch, "127.0.0.1", "127.0.0.2")
    listener.NETWORK_CHECK_S = listener.NETWORK_BACK_S = 0.01
    changes = iter([True])
    monkeypatch.setattr(listener, "_network_changed", lambda host: next(changes, False))

    async def still_reaches(host):
        return False

    monkeypatch.setattr(listener, "_check_callback", still_reaches)
    try:
        watch = asyncio.create_task(listener._watch_network())
        await asyncio.sleep(0.2)
        watch.cancel()
    finally:
        await listener.stop()
        await session.close()
    assert sorted(asked) == [("127.0.0.3", "AVTransport", "127.0.0.1"), ("127.0.0.3", "RenderingControl", "127.0.0.1"),
                             ("127.0.0.4", "AVTransport", "127.0.0.1")]


async def test_a_subscription_that_cannot_be_moved_is_left_for_the_sweep(monkeypatch):
    # The network is back and one speaker is not, or none is yet: with its
    # renewal stopped and nothing to say so, that one was never heard again.
    listener, session, asked = await listener_with_subscriptions(monkeypatch, "127.0.0.1", "127.0.0.2")
    for (host, name), sub in listener._subs.items():
        listener._wanted[(host, name)] = sub.service
    take_out, away = listener.subscribe, {"127.0.0.4"}

    async def subscribe(host, service, *, why=None):
        return False if host in away else await take_out(host, service)

    async def subscribe_many(host, services):
        return {s.name: await subscribe(host, s) for s in services}

    monkeypatch.setattr(listener, "subscribe", subscribe)
    monkeypatch.setattr(listener, "subscribe_many", subscribe_many)
    try:
        await listener._move_all()
        assert sorted(listener._subs) == [("127.0.0.3", "AVTransport"), ("127.0.0.3", "RenderingControl")]
        away.clear()
        asked.clear()
        await listener._restore_missing()
    finally:
        await listener.stop()
        await session.close()
    assert asked == [("127.0.0.4", "AVTransport", "127.0.0.1")]


# -- a machine that sleeps ----------------------------------------------------

class Clocks:
    """The time of day, and the clock that waits go by, which stands still
    while the machine sleeps."""

    def __init__(self, monkeypatch):
        from backend.sonos import events
        self.day, self.waits = 1_800_000_000.0, 500.0
        monkeypatch.setattr(events, "time", lambda: self.day)
        monkeypatch.setattr(events, "monotonic", lambda: self.waits)

    def awake(self, seconds):
        self.day += seconds
        self.waits += seconds

    def asleep(self, seconds):
        self.day += seconds


def test_a_sleep_is_told_from_time_awake_and_from_a_clock_put_right(monkeypatch):
    from backend.sonos import events
    clocks = Clocks(monkeypatch)
    listener = events.EventListener(session=None)
    clocks.awake(5)
    assert listener._slept() == 0
    clocks.asleep(7200)
    clocks.awake(3)
    assert listener._slept() == 7200
    clocks.awake(5)
    assert listener._slept() == 0           # told once
    clocks.day += 0.4
    assert listener._slept() < listener.ASLEEP_S
    clocks.day -= 3600                      # set back: no sleep, nor is what follows
    assert listener._slept() < 0
    clocks.awake(5)
    assert listener._slept() == 0


async def watched_through(monkeypatch, steps):
    """What a listener takes out again over some checks of the network, each
    step the address toward the speakers (None: no route) and how long the
    machine slept before it, and how long it waited before each check."""
    import asyncio
    from backend.sonos import events
    listener, session, asked = await listener_with_subscriptions(monkeypatch, "127.0.0.1", "127.0.0.2")
    for watch in (listener._watch, listener._network_watch):
        watch.cancel()                      # this one alone goes by the steps
    clocks, waits, rounds = Clocks(monkeypatch), [], []
    listener._ahead = clocks.day - clocks.waits
    left = iter(steps)
    address = None

    async def sleep(seconds):
        nonlocal address
        rounds.append(len(asked))
        asked.clear()
        waits.append(seconds)
        try:
            address, slept = next(left)
        except StopIteration:
            raise asyncio.CancelledError from None
        clocks.awake(seconds)
        clocks.asleep(slept)

    def route(host):
        if address is None:
            raise OSError(101, "Network is unreachable")
        return address

    monkeypatch.setattr(events, "local_ip_for", route)
    monkeypatch.setattr(events.asyncio, "sleep", sleep)
    try:
        await listener._watch_network()
    finally:
        monkeypatch.undo()
        await listener.stop()
        await session.close()
    return rounds[1:], waits


async def test_a_sleep_takes_out_every_subscription_again(monkeypatch):
    # The network never went away as far as this machine saw: one on a cable,
    # or one that was back on it before the first check after waking.
    # Each time at the check after the one that shows it.
    here = "127.0.0.1"
    rounds, _ = await watched_through(monkeypatch, [(here, 0), (here, 0), (here, 7200), (here, 0), (here, 0), (here, 40), (here, 0)])
    assert rounds == [0, 0, 0, 3, 0, 0, 3]


async def test_after_a_sleep_the_network_is_waited_for(monkeypatch):
    here = "127.0.0.1"
    rounds, waits = await watched_through(monkeypatch, [(here, 0), (None, 7200), (None, 0), (here, 0), (here, 0), (here, 0)])
    assert rounds == [0, 0, 0, 0, 3, 0]     # once, a second after it is back
    # Looked for every second while there is none.
    assert waits == [5.0, 5.0, 1.0, 1.0, 1.0, 5.0, 5.0]


async def test_a_network_that_goes_again_at_once_is_waited_for_again(monkeypatch):
    here = "127.0.0.1"
    rounds, _ = await watched_through(monkeypatch, [(here, 0), (None, 0), (here, 0), (None, 0), (here, 0), (here, 0)])
    assert rounds == [0, 0, 0, 0, 0, 3]


# -- what goes before a round of subscriptions --------------------------------

async def test_a_round_waits_for_what_goes_first(monkeypatch):
    import asyncio
    listener, session, asked = await listener_with_subscriptions(monkeypatch, "127.0.0.1", "127.0.0.2")
    try:
        with listener.going_first():
            with listener.going_first():
                every = asyncio.create_task(listener._move_all())
                await asyncio.sleep(0.05)
            await asyncio.sleep(0.05)       # one of the two is still under way
            assert asked == []
        await every
        assert len(asked) == 3
        # And so do those that lapsed.
        listener._wanted = {key: sub.service for key, sub in listener._subs.items()}
        listener._subs.clear()
        monkeypatch.setattr(listener, "subscribe_many", lambda host, services: asyncio.sleep(0, asked.append(host)))
        asked.clear()
        with listener.going_first():
            lapsed = asyncio.create_task(listener._restore_missing())
            await asyncio.sleep(0.05)
            assert asked == []
        await lapsed
        assert sorted(asked) == ["127.0.0.3", "127.0.0.4"]
    finally:
        await listener.stop()
        await session.close()


async def test_a_round_under_way_stops_for_what_goes_first_but_not_for_good(monkeypatch):
    import asyncio
    from backend.sonos import events
    from backend.sonos.const import AV_TRANSPORT
    listener, session, _ = await listener_with_subscriptions(monkeypatch, "127.0.0.1", "127.0.0.2")
    listener._subs = {(f"127.0.0.{n}", "AVTransport"): events._Subscription(
        host=f"127.0.0.{n}", service=AV_TRANSPORT, sid="uuid:old", timeout=600) for n in range(10, 60)}
    asked, begun = [], asyncio.Event()

    async def subscribe(host, service, *, why=None):
        asked.append(host)
        begun.set()
        await asyncio.sleep(0.001)
        return True

    monkeypatch.setattr(listener, "subscribe", subscribe)
    listener.GIVE_WAY_S = 0.4
    try:
        every = asyncio.create_task(listener._move_all())
        await begun.wait()
        with listener.going_first():
            await asyncio.sleep(0.1)
            # Those already begun are finished, and no others.
            assert len(asked) <= 32
            await every                     # one that never ends holds nothing up for long
        assert len(asked) == 50
    finally:
        await listener.stop()
        await session.close()


def test_a_subscription_is_asked_for_an_hour_and_renewed_at_the_half():
    # As the S1 Windows app keeps its own.
    from backend.sonos import events
    assert events.SUBSCRIPTION_SECONDS == 3600
    assert max(30, 3600 * events.RENEW_AT) == 1800


PLANET_TRACK = (
    '<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" '
    'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" '
    'xmlns:r="urn:schemas-rinconnetworks-com:metadata-1-0/" '
    'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/">'
    '<item id="-1" parentID="-1" restricted="true">'
    '<res protocolInfo="aac:*:application/octet-stream:*">'
    'aac://http://mp3.planetradio.de/plrplus/hqdance.aac?aw_0_req.gdpr=true</res>'
    '<r:streamContent></r:streamContent><dc:title>hqdance</dc:title>'
    '<upnp:class>object.item</upnp:class></item></DIDL-Lite>')


def test_a_station_keeps_its_name_and_picture_through_a_bare_track_report():
    """planet radio mit mehr Dance, as Kitchen reported it twice in its first
    20 s (2026-11-07): titled after the stream file and with no picture. The
    Windows theme flicked to the empty note and the file name each time."""
    from backend.sonos.controller import SonosController
    from backend.sonos.models import TransportState

    art = "/getaa?s=1&u=x-sonosapi-stream%3astream_125%3fsid%3d896%26flags%3d8224"
    transport = TransportState(
        media_uri="x-sonosapi-stream:stream_125?sid=896&flags=8224&sn=54",
        track_uri="aac://http://mp3.planetradio.de/plrplus/hqdance.aac?aw_0_req.gdpr=true",
        container_title="planet radio mit mehr Dance", album_art_uri=art,
    )
    SonosController._apply_track_metadata(transport, PLANET_TRACK)
    assert transport.title == "planet radio mit mehr Dance"
    assert transport.album_art_uri == art


def test_a_station_titled_with_the_end_of_its_address_keeps_its_name():
    """80s80s, whose addresses end in a long query, all of it in the title."""
    from backend.sonos.controller import SonosController
    from backend.sonos.models import TransportState

    end = "reggae-mp3-192-1?sABC=1a2b%230%2375&amsparams=playerid:station;skey:1"
    transport = TransportState(
        media_uri="x-sonosapi-stream:a3?sid=321&flags=40&sn=1",
        track_uri=f"x-rincon-mp3radio://https://stream.example.net/{end}", container_title="80s80s Reggae")
    track = PLANET_TRACK.replace("<dc:title>hqdance<", f"<dc:title>{end.replace('%23', '#').replace('&', '&amp;')}<")
    SonosController._apply_track_metadata(transport, track)
    assert transport.title == "80s80s Reggae"
    # A name that only ends the way its address does is a name.
    SonosController._apply_track_metadata(transport, PLANET_TRACK.replace(">hqdance<", ">skey:1 FM<"))
    assert transport.title == "skey:1 FM"


NTS_STATION = (
    '<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/" '
    'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" '
    'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/">'
    '<item id="10092020nts1" parentID="0" restricted="true">'
    '<dc:title>NTS - Live on 1</dc:title>'
    '<upnp:class>object.item.audioItem.audioBroadcast</upnp:class>'
    '<upnp:albumArtURI>https://media.ntslive.co.uk/resize/800x800/nts1.png</upnp:albumArtURI>'
    '</item></DIDL-Lite>')


def _station_state(media_uri, metadata, metadata_uri):
    from backend.sonos.controller import ZoneState
    state = ZoneState(uuid="RINCON_K01400", name="Kitchen", host="192.168.0.20")
    state.transport.media_uri = media_uri
    state.transport.track_uri = "x-rincon-mp3radio://https://stream-relay-geo.ntslive.net/stream"
    state.media_metadata, state.media_metadata_uri = metadata, metadata_uri
    return state


def test_a_station_offers_its_own_picture_beside_the_speakers():
    """NTS's pictures took the speaker 5 s and then often failed (2026-11-07);
    the station's own, named in its DIDL, is the second choice."""
    from backend.sonos.controller import SonosController
    uri = "x-sonosapi-stream:nts1?sid=230&flags=8224&sn=61"
    state = _station_state(uri, NTS_STATION, uri)
    assert SonosController._use_station_art(state)
    assert state.transport.provider_art_uri == "https://media.ntslive.co.uk/resize/800x800/nts1.png"


def test_one_stations_picture_is_never_taken_for_the_next():
    from backend.sonos.controller import SonosController
    state = _station_state("x-sonosapi-stream:nts2?sid=230&flags=8224&sn=61", NTS_STATION,
                           "x-sonosapi-stream:nts1?sid=230&flags=8224&sn=61")
    assert not SonosController._use_station_art(state)
    assert state.transport.provider_art_uri == ""


def _reporting(media_uri, state="PLAYING"):
    import asyncio
    from types import SimpleNamespace
    from backend.sonos.controller import SonosController, ZoneState
    ctl = SonosController.__new__(SonosController)
    ctl.PLAYBACK_RECOVERY = 0
    ctl.PLAYBACK_SETTLING = 0
    sent = []

    async def broadcast(message):
        sent.append(message)

    async def failed(*a, **k):
        return None

    ctl._broadcast = broadcast
    ctl.dropouts = SimpleNamespace(failed=failed)
    lead = ZoneState(uuid="RINCON_O01400", name="Office", host="192.168.0.30")
    lead.transport.state = state
    lead.transport.media_uri = media_uri
    message = {"room": "Office", "status": "ERROR_CANT_REACH_SERVER", "service": "Radio France"}
    asyncio.run(ctl._report_playback_error(lead, message, "Direct 100% années 80"))
    return sent


def test_a_queued_item_that_fails_is_reported_though_the_queue_plays_on():
    """Office skipped the station it could not reach and played the queue's
    next song; the S1 app says the station failed, and so does Sonora now."""
    assert _reporting("x-rincon-queue:RINCON_O01400#0")


def test_a_station_that_plays_on_past_a_failed_item_is_not_reported():
    # Pandora's blocked ads: the station carries on, nothing to warn about.
    assert not _reporting("x-sonosapi-radio:ST%3a123?sid=236&flags=8300&sn=2")


def test_an_emptied_queue_forgets_its_stream_text_and_playlist():
    """No current track leaves nothing to read, "Connecting..." included."""
    from backend.sonos.controller import SonosController
    from backend.sonos.models import TransportState

    transport = TransportState(
        media_uri="x-rincon-queue:RINCON_000000000000001400#0",
        stream_content="ZPSTR_CONNECTING",
        container_title="Summer Playlist",
    )
    assert transport.source == "queue"
    SonosController._forget_track(transport)
    assert transport.stream_content == ""
    assert transport.container_title == ""


def test_a_stopped_station_with_no_track_keeps_its_name():
    from backend.sonos.controller import SonosController
    from backend.sonos.models import TransportState

    transport = TransportState(
        media_uri="x-sonosapi-stream:s24861?sid=254&flags=8224&sn=0",
        stream_content="ZPSTR_CONNECTING",
        container_title="KEXP",
    )
    SonosController._forget_track(transport)
    assert transport.stream_content == ""
    assert transport.container_title == "KEXP"
