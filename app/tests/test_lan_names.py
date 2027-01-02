"""A file server is found by the name its folder was added with, though no DNS server knows it."""

import asyncio
import socket
import struct

import pytest

from backend.sonos import dnssd, lannames


@pytest.fixture
def lan(monkeypatch):
    """A network where DNS knows nothing, and what was asked of it otherwise."""
    asked = {}
    loop_getaddrinfo = {}

    async def getaddrinfo(name, *_, **__):
        if name in loop_getaddrinfo:
            return [(socket.AF_INET, 0, 0, "", (each, 445)) for each in loop_getaddrinfo[name]]
        raise OSError("no such name")

    async def ask(packet, places, read, wait):
        asked[places[0][1]] = (packet, places)
        return asked.get("answers", {}).get(places[0][1], "")
    monkeypatch.setattr(lannames, "_ask", ask)
    monkeypatch.setattr(asyncio.BaseEventLoop, "getaddrinfo", lambda self, *a, **k: getaddrinfo(*a, **k))
    return asked, loop_getaddrinfo


def found(name, near=("192.0.2.7",)):
    async def go():
        return await lannames.address_of(name, list(near))
    return asyncio.run(go())


def test_an_address_is_its_own_and_this_machines_is_none(lan):
    assert found("192.0.2.10") == "192.0.2.10"
    assert found("127.0.0.1") == found("::1") == ""


def test_dns_comes_first_and_never_leads_to_this_machine(lan):
    asked, known = lan
    known.update(nas=["192.0.2.10"], odd=["127.0.0.1", "192.0.2.11"])
    assert found("nas") == "192.0.2.10" and found("odd") == "192.0.2.11" and not asked


def test_the_network_is_asked_where_dns_knows_nothing(lan):
    asked, _ = lan
    asked["answers"] = {137: "192.0.2.10"}
    assert found("DISKSTATION") == "192.0.2.10"
    assert asked[137][1] == [("192.0.2.255", 137), ("255.255.255.255", 137)]
    assert asked[5353][1] == [("224.0.0.251", 5353)] and b"\x0bDISKSTATION\x05local" in asked[5353][0]
    asked["answers"] = {5353: "192.0.2.12"}
    assert found("nas.local") == "192.0.2.12"
    assert found("nas.example.net") == ""


def test_the_file_server_sonora_runs_on_is_found_by_its_address_on_the_network(lan, monkeypatch):
    _, known = lan
    monkeypatch.setattr(socket, "gethostname", lambda: "tower")
    monkeypatch.setattr(lannames, "facing", lambda near: "192.0.2.10" if near == ["192.0.2.7"] else "")
    known["TOWER"] = ["127.0.1.1"]
    assert found("TOWER") == found("tower.local") == "192.0.2.10"


def test_a_netbios_answer_is_read_and_anything_else_is_not():
    name = lannames.netbios_name("nas")
    assert len(name) == 34 and name[1:7] == b"EOEBFD"
    good = struct.pack(">HHHHHH", 9, 0x8500, 0, 1, 0, 0) + name + struct.pack(">HHIHH", 0x20, 1, 300, 6, 0) + socket.inet_aton("192.0.2.10")
    assert lannames._netbios_answer(good, 9) == "192.0.2.10"
    assert lannames._netbios_answer(good, 8) == "" and lannames._netbios_answer(good[:12], 7) == ""
    refused = struct.pack(">HHHHHH", 9, 0x8503, 0, 0, 0, 0) + name
    assert lannames._netbios_answer(refused, 9) == ""
    told = struct.pack(">HHHHHH", 1, 0x8400, 0, 1, 0, 0) + dnssd.encode_name("nas.local") + struct.pack(">HHIH", 1, 0x8001, 120, 4) + socket.inet_aton("192.0.2.12")
    assert lannames._mdns_answer(told, 1) == "192.0.2.12"
