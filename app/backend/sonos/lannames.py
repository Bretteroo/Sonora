"""The address of a computer by the name its own network knows it by.

A music folder is often added as ``//DISKSTATION/music``. No DNS server need
know such a name: a speaker asks the network itself. Sonora asks the system
first, then the two ways a file server answers to its name: mDNS
(``diskstation.local``) and the older NetBIOS.
"""

from __future__ import annotations

import asyncio
import ipaddress
import secrets
import socket
import struct

from . import dnssd, fetchguard

MDNS = ("224.0.0.251", 5353)
NETBIOS_PORT = 137


def netbios_name(name: str, kind: int = 0x20) -> bytes:
    """A NetBIOS name on the wire: 16 bytes, each as two letters."""
    padded = name.upper().encode("ascii", "replace")[:15].ljust(15) + bytes([kind])
    return b"\x20" + bytes(0x41 + half for byte in padded for half in (byte >> 4, byte & 15)) + b"\x00"


def _netbios_answer(data: bytes, qid: int) -> str:
    if len(data) < 12 or struct.unpack_from(">HH", data)[0] != qid or not data[2] & 0x80 or data[3] & 0x0F:
        return ""
    if not struct.unpack_from(">H", data, 6)[0]:
        return ""
    at = 12
    at += 2 if data[at] & 0xC0 == 0xC0 else 34
    kind, _, _, length = struct.unpack_from(">HHIH", data, at)
    at += 10
    return socket.inet_ntoa(data[at + 2:at + 6]) if kind == 0x20 and length >= 6 and len(data) >= at + 6 else ""


def _mdns_answer(data: bytes, qid: int) -> str:
    _, records = dnssd.parse_response(data)
    return next((str(value) for _, kind, value in records if kind == dnssd.A), "")


class _Asked(asyncio.DatagramProtocol):
    """The first answer that reads, from whoever gives it."""

    def __init__(self, read):
        self.read, self.found = read, asyncio.get_running_loop().create_future()

    def datagram_received(self, data, addr):
        try:
            address = self.read(data)
        except Exception:  # noqa: BLE001 - anyone may send anything here
            return
        if address and not self.found.done():
            self.found.set_result(address)


async def _ask(packet: bytes, places: list[tuple[str, int]], read, wait: float) -> str:
    loop = asyncio.get_running_loop()
    try:
        transport, asked = await loop.create_datagram_endpoint(
            lambda: _Asked(read), local_addr=("0.0.0.0", 0), family=socket.AF_INET, allow_broadcast=True)
    except OSError:
        return ""
    try:
        # Twice: a broadcast over Wi-Fi is easily lost.
        for pause in (wait * 0.3, wait * 0.7):
            for place in places:
                try:
                    transport.sendto(packet, place)
                except OSError:
                    continue
            try:
                return await asyncio.wait_for(asyncio.shield(asked.found), pause)
            except asyncio.TimeoutError:
                continue
        return ""
    finally:
        transport.close()


def facing(near: list[str]) -> str:
    """This computer's own address on the network that ``near`` is on."""
    for host in near:
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
                probe.connect((host, 9))        # which sends nothing, and picks the way there
                return probe.getsockname()[0]
        except OSError:
            continue
    return ""


async def address_of(name: str, near: list[str] | None = None, *, wait: float = 2.5) -> str:
    """The address of ``name``, or "". ``near`` are addresses on the networks it
    may be on (the speakers'), to whose neighbors NetBIOS is asked.

    Only an address the speakers could use themselves is one: never this
    machine's own 127.0.0.1. Where Sonora runs on the file server, which knows
    its own name as just that, it is the address it has on their network.
    """
    def usable(address: str) -> bool:
        try:
            return not fetchguard.is_own_machine(ipaddress.ip_address(address.split("%", 1)[0]))
        except ValueError:
            return False

    try:
        ipaddress.ip_address(name)
        return name if usable(name) else ""
    except ValueError:
        pass
    try:
        found = await asyncio.get_running_loop().getaddrinfo(name, 445, type=socket.SOCK_STREAM)
        for *_, where in sorted(found, key=lambda entry: entry[0] != socket.AF_INET):
            if usable(where[0]):
                return where[0]
    except (OSError, UnicodeError):
        pass
    bare = name[:-6] if name.lower().endswith(".local") else name
    if bare.partition(".")[0].casefold() == socket.gethostname().partition(".")[0].casefold():
        return facing(near or [])
    if "." in bare or not bare:
        return ""
    qid = secrets.randbelow(0x10000)
    around = {"255.255.255.255"} | {host.rpartition(".")[0] + ".255" for host in near or [] if host.count(".") == 3}
    answers = await asyncio.gather(
        _ask(dnssd.build_query(qid, bare + ".local", dnssd.A), [MDNS], lambda data: _mdns_answer(data, qid), wait),
        _ask(struct.pack(">HHHHHH", qid, 0x0110, 1, 0, 0, 0) + netbios_name(bare) + struct.pack(">HH", 0x20, 1),
             [(place, NETBIOS_PORT) for place in sorted(around)], lambda data: _netbios_answer(data, qid), wait))
    return next((address for address in answers if address and usable(address)), "")
