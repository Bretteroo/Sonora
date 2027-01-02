"""Reading a music folder's files where they are: on a file server, over SMB.

A speaker is handed ``x-file-cifs://server/share/song.flac`` and fetches the
file itself. "This browser" has no speaker behind it, so Sonora fetches it the
same way. This is as much of SMB as reading takes; nothing here can write.

SMB 2 and 3 are asked for first. Version 1, the only one S1 speakers have, is
spoken with a server that has nothing newer, and not again with one that has
been heard to speak something newer. Of 2 and 3, 2 comes first: it is signed
with a hash every Python has, where 3 wants AES, which is written out in
Python here and slow. A server that only sends files encrypted is beyond it.

Requests go one at a time over one connection for each server and login, 64 KB
to a request, which a song needs a few of a second at most. An idle connection
is left, so that the server may sleep; the next read opens another.
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
import os
import struct
from contextlib import suppress
from dataclasses import dataclass, field

from . import ntlm
from .credentials import aes128_cbc
from .ntlm import GUEST, Login

log = logging.getLogger(__name__)

#: Direct SMB, and SMB inside a NetBIOS session, for a server from before it.
PORTS = (445, 139)
CHUNK = 64 * 1024
#: A server whose disks sleep takes ten seconds and more to wake.
CONNECT_WAIT, AGREE_WAIT, ANSWER_WAIT, IDLE_AFTER = 10.0, 15.0, 30.0, 60.0

_OK, _PENDING, _MORE = 0x0, 0x103, 0xC0000016
_NOT_SUPPORTED, _INVALID, _DENIED = 0xC00000BB, 0xC000000D, 0xC0000022
#: What a server says to a login it will not take.
_LOGIN = {_DENIED, 0xC000006D, 0xC000006A, 0xC0000064, 0xC000006E, 0xC000006F, 0xC0000070, 0xC0000071,
          0xC0000072, 0xC0000193, 0xC0000224, 0xC0000234, 0xC000015B, 0xC000018D, 0xC00000CA}


class SmbError(Exception):
    """Why a file was not read. ``reason`` is ``away`` (nothing answers, or
    nothing that is a file server), ``login`` (it wants a login, or not this
    one), ``missing`` (no such share, folder, or file, or not for this login),
    or ``closed`` (it speaks only in ways Sonora does not)."""

    def __init__(self, reason: str, text: str = "", status: int = 0):
        super().__init__(f"{text or reason} ({status:08x})" if status else text or reason)
        self.reason, self.status = reason, status
        #: Whether the login was turned away at the door, and so from all the server has.
        self.at_door = False

    @property
    def denied(self) -> bool:
        """Whether whoever asked is known to the server, and not let in there."""
        return self.status == _DENIED


class _Lost(Exception):
    """The connection ended, or said something that makes no sense."""


def split_path(path: str) -> tuple[str, str, str]:
    """(server, share, what is inside it) of ``//server/share/folder/song.mp3``."""
    server, _, rest = path.replace("\\", "/").lstrip("/").partition("/")
    share, _, inside = rest.partition("/")
    return server, share, inside.strip("/")


@dataclass
class _Open:
    """A file or a folder as a server has it open."""

    tree: int
    fid: bytes
    size: int = 0
    changed: int = 0


class _Wire:
    """Packets to a server and back, each with its length ahead of it."""

    def __init__(self, reader, writer):
        self.reader, self.writer = reader, writer

    @classmethod
    async def to(cls, address: str, port: int) -> "_Wire":
        try:
            wire = cls(*await asyncio.wait_for(asyncio.open_connection(address, port), CONNECT_WAIT))
        except (OSError, asyncio.TimeoutError) as exc:
            raise _Lost(f"nothing at {address}:{port}") from exc
        if port == 139:
            from .lannames import netbios_name
            try:
                wire.writer.write(b"\x81\x00\x00\x44" + netbios_name("*SMBSERVER") + netbios_name("SONORA", 0))
                head = await asyncio.wait_for(wire.reader.readexactly(4), CONNECT_WAIT)
            except (OSError, asyncio.TimeoutError, asyncio.IncompleteReadError) as exc:
                wire.close()
                raise _Lost("no NetBIOS session") from exc
            if head[0] != 0x82:
                wire.close()
                raise _Lost("no NetBIOS session")
        return wire

    async def send(self, packet: bytes) -> None:
        try:
            self.writer.write(struct.pack(">I", len(packet)) + packet)
            await self.writer.drain()
        except OSError as exc:
            raise _Lost("the connection ended") from exc

    async def receive(self, wait: float) -> bytes:
        try:
            while True:
                head = await asyncio.wait_for(self.reader.readexactly(4), wait)
                body = await asyncio.wait_for(self.reader.readexactly(int.from_bytes(head[1:], "big")), wait)
                if head[0] == 0:            # anything else is NetBIOS keeping the line open
                    return body
        except (OSError, asyncio.TimeoutError, asyncio.IncompleteReadError) as exc:
            raise _Lost("no answer" if isinstance(exc, asyncio.TimeoutError) else "the connection ended") from exc

    def close(self) -> None:
        with suppress(Exception):
            self.writer.close()


def _kdf(key: bytes, label: bytes, context: bytes) -> bytes:
    return hmac.new(key, b"\x00\x00\x00\x01" + label + b"\x00" + context + b"\x00\x00\x00\x80", hashlib.sha256).digest()[:16]


def _cmac(key: bytes, data: bytes) -> bytes:
    """AES-CMAC (RFC 4493)."""
    def doubled(block: bytes) -> bytes:
        value = int.from_bytes(block, "big") << 1
        return (value & ((1 << 128) - 1) ^ (0x87 if value >> 128 else 0)).to_bytes(16, "big")
    tail = doubled(aes128_cbc(key, bytes(16), bytes(16)))
    whole, rest = divmod(len(data), 16)
    if rest or not data:
        data, tail, whole = data + b"\x80" + bytes(15 - rest), doubled(tail), whole + 1
    last = bytes(a ^ b for a, b in zip(data[-16:], tail))
    return aes128_cbc(key, bytes(16), data[:16 * (whole - 1)] + last)[-16:]


class _Smb2:
    """A connection to a server of SMB 2 or 3."""

    def __init__(self, wire: _Wire, server: str):
        self.wire, self.server = wire, server
        self.dialect = self.session = self.sent = 0
        self.limit, self.must_sign, self.key = CHUNK, False, b""
        self.history = bytes(64)            # of what was said, which SMB 3.1.1 makes its keys with

    async def call(self, command: int, body: bytes, tree: int = 0, sign: bool = False) -> tuple[int, bytes]:
        sign = bool(self.key) and (sign or self.must_sign)
        number, self.sent = self.sent, self.sent + 1
        packet = (b"\xfeSMB" + struct.pack("<HHIHHIIQIIQ", 64, int(self.dialect > 0x0202), 0, command, 16,
                                           8 if sign else 0, 0, number, 0, tree, self.session) + bytes(16) + body)
        if sign:
            packet = packet[:48] + self.seal(packet) + packet[64:]
        if command < 2:
            self.history = hashlib.sha512(self.history + packet).digest()
        await self.wire.send(packet)
        while True:
            said = await self.wire.receive(ANSWER_WAIT if command else AGREE_WAIT)
            if said[:4] != b"\xfeSMB" or len(said) < 72:
                raise _Lost("not an answer in SMB 2")
            status = struct.unpack_from("<I", said, 8)[0]
            # A slow answer is announced first, and an older one may still be on its way.
            if struct.unpack_from("<Q", said, 24)[0] != number or status == _PENDING:
                continue
            break
        # In SMB 3 this costs seconds for a megabyte of a song; there the small answers alone are checked.
        if sign and status != 0xC0000203 and (self.dialect < 0x0300 or len(said) < 2048):
            if not hmac.compare_digest(said[48:64], self.seal(said[:48] + bytes(16) + said[64:])):
                raise _Lost("an answer that is not the server's")
        if command == 0 or (command == 1 and status == _MORE):
            self.history = hashlib.sha512(self.history + said).digest()
        self.session = struct.unpack_from("<Q", said, 40)[0] or self.session
        return status, said

    def seal(self, packet: bytes) -> bytes:
        return (_cmac(self.key, packet) if self.dialect >= 0x0300
                else hmac.new(self.key, packet, hashlib.sha256).digest()[:16])

    async def begin(self, dialects: tuple[int, ...], encrypt: bool = False) -> bool:
        """Agree on a version; False where the server has none of these. With ``encrypt`` the
        server is told it may encrypt, for it to say whether it must."""
        body = struct.pack("<HHHHI", 36, len(dialects), 1, 0, 0x40 if encrypt else 0) + os.urandom(16)
        listed = struct.pack(f"<{len(dialects)}H", *dialects)
        if 0x0311 in dialects:
            start = 64 + 36 + len(listed)
            gap = -start % 8
            listed += bytes(gap) + struct.pack("<HHIHHH", 1, 38, 0, 1, 32, 1) + os.urandom(32)
            if encrypt:
                listed += bytes(2) + struct.pack("<HHIHHH", 2, 6, 0, 2, 2, 1)
            body += struct.pack("<IHH", start + gap, 2 if encrypt else 1, 0)
        else:
            body += bytes(8)
        status, said = await self.call(0, body + listed)
        if status in (_NOT_SUPPORTED, _INVALID):
            return False
        if status != _OK or len(said) < 128:
            raise _Lost(f"no agreement ({status:08x})")
        self.dialect = struct.unpack_from("<H", said, 68)[0]
        self.must_sign = bool(said[66] & 2)
        self.limit = min(CHUNK, struct.unpack_from("<I", said, 96)[0] or CHUNK)
        return True

    async def sign_in(self, login: Login) -> None:
        def setup(token: bytes) -> bytes:
            return struct.pack("<HBBIIHHQ", 25, 0, 1, 0, 0, 88, len(token), 0) + token
        status, said = await self.call(1, setup(ntlm.hello()))
        if status != _MORE:
            raise SmbError("login" if status in _LOGIN else "closed", "login refused", status)
        at, size = struct.unpack_from("<HH", said, 68)
        try:
            token, key = ntlm.reply(login, said[at:at + size], self.server)
        except ntlm.BadChallenge as exc:
            raise SmbError("closed", str(exc)) from exc
        status, said = await self.call(1, setup(token))
        if status != _OK:
            raise SmbError("login" if status in _LOGIN else "closed", "login refused", status)
        said_of_it = struct.unpack_from("<H", said, 66)[0]
        if said_of_it & 4:
            raise SmbError("closed", "the server only sends files encrypted")
        # A guest has no key to sign with.
        if said_of_it & 3:
            self.must_sign = False
        elif self.dialect >= 0x0311:
            self.key = _kdf(key, b"SMBSigningKey\x00", self.history)
        elif self.dialect >= 0x0300:
            self.key = _kdf(key, b"SMB2AESCMAC\x00", b"SmbSign\x00")
        else:
            self.key = key

    async def share(self, name: str) -> int:
        path = f"\\\\{self.server}\\{name}".encode("utf-16-le")
        status, said = await self.call(3, struct.pack("<HHHH", 9, 0, 72, len(path)) + path,
                                       sign=self.dialect >= 0x0311)
        if status != _OK:
            raise SmbError("login" if status in _LOGIN else "missing", f"no share {name}", status)
        if struct.unpack_from("<I", said, 68)[0] & 0x8000:
            raise SmbError("closed", "the server only sends files encrypted")
        return struct.unpack_from("<I", said, 36)[0]

    async def open(self, tree: int, path: str, folder: bool) -> _Open:
        name = path.replace("/", "\\").encode("utf-16-le")
        status, said = await self.call(5, struct.pack(
            "<HBBIQQIIIIIHHII", 57, 0, 0, 2, 0, 0, 0x00100081, 0x10 if folder else 0x80, 7, 1,
            0x1 if folder else 0x40, 120, len(name), 0, 0) + (name or b"\x00"), tree)
        if status != _OK:
            raise SmbError("login" if status == _DENIED and folder else "missing", "not opened", status)
        return _Open(tree, said[128:144], *struct.unpack_from("<Q", said, 112), *struct.unpack_from("<Q", said, 88))

    async def read(self, held: _Open, at: int, count: int) -> bytes:
        status, said = await self.call(8, struct.pack("<HBBIQ", 49, 0x50, 0, count, at) + held.fid
                                       + struct.pack("<IIIHH", 1, 0, 0, 0, 0) + b"\x00", held.tree)
        if status == 0xC0000011:            # past the end
            return b""
        if status != _OK:
            raise _Lost(f"not read ({status:08x})")
        start, size = said[66], struct.unpack_from("<I", said, 68)[0]
        return said[start:start + size]

    async def shut(self, held: _Open) -> None:
        await self.call(6, struct.pack("<HHI", 24, 0, 0) + held.fid, held.tree)

    async def leave(self) -> None:
        await self.call(2, struct.pack("<HH", 4, 0))


class _Smb1:
    """A connection to a server that has SMB 1 and nothing newer."""

    def __init__(self, wire: _Wire, server: str):
        self.wire, self.server = wire, server
        self.user = self.sent = self.signed = 0
        self.limit, self.must_sign, self.key = 4096, False, b""
        self.extended, self.challenge, self.number = False, b"", bytes(4)

    async def call(self, command: int, words: bytes, data: bytes = b"", tree: int = 0) -> tuple[int, bytes]:
        self.sent = self.sent % 0xFFF0 + 1
        # Long names, NT's own errors, and Unicode; and NTLM in an envelope.
        flags = 0xC041 | (0x0004 if self.key else 0) | (0x0800 if self.extended else 0)
        packet = (b"\xffSMB" + bytes([command]) + bytes(4) + b"\x18" + struct.pack("<HH", flags, 0) + bytes(10)
                  + struct.pack("<HHHH", tree, 0xFEFF, self.user, self.sent)
                  + bytes([len(words) // 2]) + words + struct.pack("<H", len(data)) + data)
        turn, self.signed = self.signed, self.signed + 2
        if self.key:
            packet = packet[:14] + self.seal(packet, turn) + packet[22:]
        await self.wire.send(packet)
        while True:
            said = await self.wire.receive(ANSWER_WAIT if command != 0x72 else AGREE_WAIT)
            if said[:4] != b"\xffSMB" or len(said) < 35:
                raise _Lost("not an answer in SMB 1")
            if said[4] == command and struct.unpack_from("<H", said, 30)[0] == self.sent:
                break
        if self.key and not hmac.compare_digest(said[14:22], self.seal(said, turn + 1)):
            raise _Lost("an answer that is not the server's")
        return struct.unpack_from("<I", said, 5)[0], said

    def seal(self, packet: bytes, turn: int) -> bytes:
        return hashlib.md5(self.key + packet[:14] + struct.pack("<Q", turn) + packet[22:]).digest()[:8]

    async def begin(self, newer_too: bool = False) -> bool:
        """Agree on SMB 1. False where the server answers in SMB 2, which it is offered with ``newer_too``."""
        self.extended = True
        names = ["NT LM 0.12", *(("SMB 2.002", "SMB 2.???") if newer_too else ())]
        try:
            _, said = await self.call(0x72, b"", b"".join(b"\x02" + name.encode() + b"\x00" for name in names))
        except _Lost as exc:
            if str(exc).startswith("not an answer"):
                return False
            raise
        if said[32] < 17 or struct.unpack_from("<H", said, 33)[0]:
            raise SmbError("closed", "no version of SMB in common")
        mode, buffer, abilities = said[35], *struct.unpack_from("<I", said, 40), *struct.unpack_from("<I", said, 52)
        self.number = said[48:52]
        if not mode & 2:
            raise SmbError("closed", "the server wants the password itself")
        self.must_sign = bool(mode & 8)
        self.limit = 0xF000 if abilities & 0x4000 else max(1024, (buffer - 128) & ~0x3FF)
        self.extended = bool(abilities & 0x80000000)
        self.challenge = said[69:77]
        return True

    async def sign_in(self, login: Login) -> None:
        who, abilities = bytes(4), 0x4000 | 0x0040 | 0x0010 | 0x0008 | 0x0004
        if self.extended:
            def setup(token: bytes) -> tuple[bytes, bytes]:
                return (struct.pack("<BBHHHH4sHII", 0xFF, 0, 0, 0xFFFF, 1, 0, self.number, len(token), 0, abilities | 0x80000000),
                        token + bytes(1 - len(token) % 2) + who)
            status, said = await self.call(0x73, *setup(ntlm.hello()))
            if status != _MORE:
                raise SmbError("login" if status in _LOGIN else "closed", "login refused", status)
            self.user = struct.unpack_from("<H", said, 28)[0]
            try:
                token, key = ntlm.reply(login, said[43:43 + struct.unpack_from("<H", said, 39)[0]], self.server)
            except ntlm.BadChallenge as exc:
                raise SmbError("closed", str(exc)) from exc
            words, data = setup(token)
        else:
            domain, user = login.who
            response, key = ntlm.answer(login, self.challenge, bytes(4))
            key += response
            words = struct.pack("<BBHHHH4sHHII", 0xFF, 0, 0, 0xFFFF, 1, 0, self.number, 0, len(response), 0, abilities)
            data = (response + bytes(1 - len(response) % 2) + user.encode("utf-16-le") + bytes(2)
                    + domain.encode("utf-16-le") + bytes(2) + who)
        self.signed = 0
        status, said = await self.call(0x73, words, data)
        if status != _OK:
            raise SmbError("login" if status in _LOGIN else "closed", "login refused", status)
        self.user = struct.unpack_from("<H", said, 28)[0]
        if self.must_sign and not said[37] & 1:
            self.key = key

    async def share(self, name: str) -> int:
        path = f"\\\\{self.server}\\{name}".encode("utf-16-le") + bytes(2)
        status, said = await self.call(0x75, struct.pack("<BBHHH", 0xFF, 0, 0, 0, 1), b"\x00" + path + b"?????\x00")
        if status != _OK:
            raise SmbError("login" if status in _LOGIN else "missing", f"no share {name}", status)
        return struct.unpack_from("<H", said, 24)[0]

    async def open(self, tree: int, path: str, folder: bool) -> _Open:
        name = ("\\" + path.replace("/", "\\")).encode("utf-16-le")
        status, said = await self.call(0xA2, struct.pack(
            "<BBHBHIIIQIIIIIB", 0xFF, 0, 0, 0, len(name), 0, 0, 0x00100081, 0, 0x10 if folder else 0x80, 7, 1,
            0x1 if folder else 0x40, 2, 3), b"\x00" + name + bytes(2), tree)
        if status != _OK:
            raise SmbError("login" if status == _DENIED and folder else "missing", "not opened", status)
        return _Open(tree, said[38:40], *struct.unpack_from("<Q", said, 88), *struct.unpack_from("<Q", said, 60))

    async def read(self, held: _Open, at: int, count: int) -> bytes:
        status, said = await self.call(0x2E, struct.pack("<BBH", 0xFF, 0, 0) + held.fid + struct.pack(
            "<IHHIHI", at & 0xFFFFFFFF, count, count, 0, 0, at >> 32), b"", held.tree)
        if status != _OK:
            raise _Lost(f"not read ({status:08x})")
        size, start = struct.unpack_from("<HH", said, 43)
        return said[start:start + size]

    async def shut(self, held: _Open) -> None:
        await self.call(0x04, held.fid + bytes(4), b"", held.tree)

    async def leave(self) -> None:
        await self.call(0x74, struct.pack("<BBH", 0xFF, 0, 0))


@dataclass
class _Held:
    """The connection to one server with one login, and who is using it."""

    link: _Smb1 | _Smb2 | None = None
    shares: dict[str, int] = field(default_factory=dict)
    #: One question at a time. Songs share the connection by taking turns at it.
    turn: asyncio.Lock = field(default_factory=asyncio.Lock)
    wanted: int = 0
    rest: asyncio.TimerHandle | None = None
    leaving: asyncio.Task | None = None


class FileServers:
    """The file servers Sonora reads from."""

    def __init__(self, address_of, ports: tuple[int, ...] = PORTS):
        #: Finds a server by its name; "" where it cannot.
        self.address_of, self.ports = address_of, ports
        self._held: dict[tuple[str, Login], _Held] = {}
        #: Servers heard to speak something newer than SMB 1, and those asked whether they encrypt.
        self._newer: set[str] = set()
        self._candid: set[str] = set()

    async def open(self, path: str, login: Login, folder: bool = False) -> "RemoteFile":
        """A file, ready to be read, or with ``folder`` a folder that may be. Raises SmbError."""
        found = RemoteFile(self, path, login, folder)
        await _to_its_end(found.ask(None))
        return found

    async def close(self) -> None:
        """Leave every server."""
        for key in list(self._held):
            await self._drop(self._held.pop(key))

    async def _drop(self, held: _Held, politely: bool = True) -> None:
        link, held.link = held.link, None
        held.shares.clear()
        if held.rest:
            held.rest.cancel()
            held.rest = None
        if link is None:
            return
        if politely:
            with suppress(_Lost, asyncio.TimeoutError):
                await asyncio.wait_for(link.leave(), 2)
        link.wire.close()

    def _leave_later(self, key: tuple[str, Login], held: _Held) -> None:
        async def leave() -> None:
            async with held.turn:
                if not held.wanted:
                    await self._drop(held)
                    self._forget(key, held)

        def due() -> None:
            held.leaving = asyncio.get_running_loop().create_task(leave())
        held.rest = asyncio.get_running_loop().call_later(IDLE_AFTER, due)

    def _forget(self, key: tuple[str, Login], held: _Held) -> None:
        if not held.wanted and held.link is None and self._held.get(key) is held:
            del self._held[key]

    async def _connect(self, server: str, login: Login) -> _Smb1 | _Smb2:
        address = await self.address_of(server)
        if not address:
            raise SmbError("away", f"no address for {server}")
        heard = None
        for port in self.ports:
            try:
                link = await self._agree(server, address, port)
            except _Lost as exc:
                heard = heard or exc
                continue
            try:
                await link.sign_in(login)
            except _Lost as exc:
                link.wire.close()
                # Some servers hang up on a stranger and say nothing.
                raise SmbError("login" if login == GUEST else "away", str(exc)) from exc
            except BaseException as exc:
                link.wire.close()
                if isinstance(exc, SmbError):
                    exc.at_door = True
                raise
            return link
        raise SmbError("away", str(heard or "nothing answers"))

    async def _agree(self, server: str, address: str, port: int) -> _Smb1 | _Smb2:
        """A connection in the newest version that will do."""
        async def started(kind, *how):
            link = kind(await _Wire.to(address, port), server)
            try:
                if await link.begin(*how):
                    return link
            except BaseException:
                link.wire.close()
                raise
            link.wire.close()
            return None

        try:
            third, candid = (0x0300, 0x0302, 0x0311), server in self._candid
            for how in ((third, True),) if candid else (((0x0202, 0x0210),), (third,)):
                link = await started(_Smb2, *how)
                if link:
                    self._newer.add(address)
                    return link
            raise SmbError("closed", "no version of SMB in common")
        except _Lost as exc:
            if address in self._newer or str(exc).startswith("nothing at"):
                raise
            refused = exc
        # It hung up, or said nothing to SMB 2. This asks in a way both can read, to which a
        # server that has SMB 2 and was only slow answers in that.
        link = await started(_Smb1, True)
        if link is None:
            self._newer.add(address)
            raise refused
        return link


class RemoteFile:
    """A file on a server: its size, and any stretch of it.

    Nothing of it need stay open. The connection may be left and made again
    between two reads, and the file is then opened again where it is.
    """

    def __init__(self, servers: FileServers, path: str, login: Login, folder: bool = False):
        self.servers, self.path, self.login, self.folder = servers, path, login, folder
        self.size, self.changed = 0, 0
        self._known = False
        self._link = self._open = None

    async def read(self, at: int, count: int) -> bytes:
        """``count`` bytes from ``at``; fewer only at the file's end."""
        return await _to_its_end(self._read(at, count))

    async def _read(self, at: int, count: int) -> bytes:
        found = bytearray()
        while count > 0 and at < self.size:
            piece = await self.ask(lambda link, held: link.read(held, at, min(count, link.limit, self.size - at)))
            if not piece:
                break
            found += piece
            at, count = at + len(piece), count - len(piece)
        return bytes(found)

    async def ask(self, question, tries: int = 2):
        """Put a question to the server about this file, over a connection made anew if need be."""
        server, share, inside = split_path(self.path)
        key = (server.lower(), self.login)
        held = self.servers._held.setdefault(key, _Held())
        held.wanted += 1
        async with held.turn:
            held.wanted -= 1
            if held.rest:
                held.rest.cancel()
            fresh = held.link is None
            try:
                if fresh:
                    held.link = await self.servers._connect(server, self.login)
                if share.lower() not in held.shares:
                    held.shares[share.lower()] = await held.link.share(share)
                if self._link is not held.link:
                    opened = await held.link.open(held.shares[share.lower()], inside, self.folder)
                    if self._known and (opened.size, opened.changed) != (self.size, self.changed):
                        raise SmbError("missing", "the file is not the one it was")
                    self._link, self._open, self._known = held.link, opened, True
                    self.size, self.changed = opened.size, opened.changed
                return await question(held.link, self._open) if question else None
            except SmbError as exc:
                # A server that only sends its files encrypted turns away one that does not say it
                # can read them so as it does a stranger.
                if exc.status != _DENIED:
                    raise
                if server in self.servers._candid:
                    self.servers._candid.discard(server)
                    raise
                self.servers._candid.add(server)
                await self.servers._drop(held)
            except _Lost as exc:
                await self.servers._drop(held, politely=False)
                if fresh or tries < 2:
                    raise SmbError("away", str(exc)) from exc
            except (struct.error, IndexError) as exc:
                await self.servers._drop(held, politely=False)
                raise SmbError("away", "an answer cut short") from exc
            finally:
                if held.link is not None:
                    self.servers._leave_later(key, held)
                self.servers._forget(key, held)
        return await self.ask(question, tries - 1)

    async def close(self) -> None:
        """Let go of it on the server. A later read opens it again."""
        await _to_its_end(self._close())

    async def _close(self) -> None:
        held = self.servers._held.get((split_path(self.path)[0].lower(), self.login))
        if held is None:
            self._link = self._open = None
            return
        async with held.turn:
            link, opened = self._link, self._open
            self._link = self._open = None
            if opened is not None and held.link is link:
                with suppress(_Lost, struct.error, IndexError):
                    await link.shut(opened)


async def _to_its_end(work):
    """``work``, which goes on to its end though nobody waits for it any more. A listener who
    skips a song leaves in the middle of an answer, and the connection would be lost with it."""
    task = asyncio.ensure_future(work)
    task.add_done_callback(lambda done: done.cancelled() or done.exception())
    return await asyncio.shield(task)
