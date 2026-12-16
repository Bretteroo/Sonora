"""SSDP search: listens through the MX window, then stops on a quiet spell."""
import asyncio


from backend.sonos import discovery

REPLY = b"HTTP/1.1 200 OK\r\nSERVER: Linux UPnP/1.0 Sonos/85.0\r\nUSN: uuid:RINCON_X\r\nLOCATION: http://h/x\r\n\r\n"


class FakeTransport:
    def __init__(self):
        self.sent = 0

    def sendto(self, data, addr):
        self.sent += 1

    def close(self):
        pass


def _patch(monkeypatch, schedule, scale=0.1):
    """Players answering at the given times (seconds after the first burst).

    The search's own timings are scaled down so a test takes a fraction of
    a second; ``scale`` applies to both them and the schedule.
    """
    monkeypatch.setattr(discovery, "SSDP_FLOOR_S", discovery.SSDP_FLOOR_S * scale)
    monkeypatch.setattr(discovery, "SSDP_QUIET_S", discovery.SSDP_QUIET_S * scale)
    monkeypatch.setattr(discovery, "SSDP_BURST_GAP_S", discovery.SSDP_BURST_GAP_S * scale)
    transport = FakeTransport()

    async def endpoint(factory, **kwargs):
        protocol = factory()
        loop = asyncio.get_running_loop()
        for at, host in schedule:
            loop.call_later(at * scale, protocol.datagram_received, REPLY, (host, 1900))
        return transport, protocol

    async def go(timeout):
        loop = asyncio.get_running_loop()
        monkeypatch.setattr(loop, "create_datagram_endpoint", endpoint)
        start = loop.time()
        replies = await discovery.ssdp_search(timeout=timeout * scale)
        return replies, (loop.time() - start) / scale

    return go, transport


def test_stops_soon_after_the_players_have_answered(monkeypatch):
    go, transport = _patch(monkeypatch, [(0.1, "10.0.0.1"), (0.3, "10.0.0.2"), (0.5, "10.0.0.3")])
    replies, took = asyncio.run(go(3.0))
    assert set(replies) == {"10.0.0.1", "10.0.0.2", "10.0.0.3"}
    assert transport.sent == 3
    # Three bursts (1.2), then the floor (1.3); far short of 1.2 + 3.0.
    assert 2.4 <= took < 3.2


def test_a_late_answer_keeps_it_listening(monkeypatch):
    # The last player answers after the floor but inside the quiet spell of the one before.
    go, _ = _patch(monkeypatch, [(0.2, "10.0.0.1"), (2.3, "10.0.0.2"), (2.8, "10.0.0.3")])
    replies, took = asyncio.run(go(3.0))
    assert set(replies) == {"10.0.0.1", "10.0.0.2", "10.0.0.3"}
    assert 3.3 <= took < 4.0


def test_timeout_still_bounds_it(monkeypatch):
    go, _ = _patch(monkeypatch, [(1.2 + 0.4 * i, f"10.0.0.{i}") for i in range(1, 20)])
    replies, took = asyncio.run(go(3.0))
    assert took < 4.4
    assert len(replies) >= 7


def test_nothing_answering_ends_at_the_floor(monkeypatch):
    go, _ = _patch(monkeypatch, [])
    replies, took = asyncio.run(go(3.0))
    assert replies == {}
    assert 2.4 <= took < 3.2


def test_a_repeat_answer_does_not_count_as_new(monkeypatch):
    go, _ = _patch(monkeypatch, [(0.1, "10.0.0.1"), (2.3, "10.0.0.1"), (2.6, "10.0.0.1")])
    replies, took = asyncio.run(go(3.0))
    assert set(replies) == {"10.0.0.1"}
    assert took < 3.2
