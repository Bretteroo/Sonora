"""A file server to read from in the tests: enough of SMB 1, 2, and 3 to sign in to,
open a file on, and read it. What a client sends is checked as a strict server
checks it: the login, the seals over it, and every signature."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import os
import struct

from backend.sonos import ntlm, smbfile

NO = {"login": 0xC000006D, "more": 0xC0000016, "missing": 0xC0000034, "share": 0xC00000CC, "version": 0xC00000BB,
      "denied": 0xC0000022}


class Server:
    """``speaks``: the versions it has, of "1", "2", and "3". ``signs``: nothing unsigned is taken.
    ``seals``: files are only sent encrypted. ``old_login``: SMB 1 without NTLM's envelope."""

    def __init__(self, files: dict[str, bytes], *, speaks: str = "2", login: tuple[str, str] = ("listener", "correct horse"),
                 signs: bool = False, seals: bool = False, guests: bool = False, old_login: bool = False, mute: bool = False):
        self.files, self.speaks, self.login = files, speaks, login
        self.signs, self.seals, self.guests, self.old_login, self.mute = signs, seals, guests, old_login, mute
        self.logins: list[str] = []
        self.connections = self.opened = self.closed = self.left = 0
        self._writers: list = []

    async def __aenter__(self) -> "Server":
        self._server = await asyncio.start_server(self._serve, "127.0.0.1", 0)
        self.port = self._server.sockets[0].getsockname()[1]
        return self

    async def __aexit__(self, *_) -> None:
        self.hang_up()
        self._server.close()

    def hang_up(self) -> None:
        for writer in self._writers:
            writer.close()
        self._writers.clear()

    async def _serve(self, reader, writer) -> None:
        self.connections += 1
        self._writers.append(writer)
        talk = None
        try:
            while True:
                size = int.from_bytes(await reader.readexactly(4), "big")
                said = await reader.readexactly(size)
                if said[:4] == b"\xffSMB" and b"SMB 2.???" in said and set(self.speaks) & set("23"):
                    answer = _Two(self).answer(0, 0, struct.pack("<HHHHIIHHQQHHI", 65, 1, 0x02FF, 0, *(0,) * 9) + bytes(8))
                else:
                    kind = _One if said[:4] == b"\xffSMB" else _Two
                    if kind is _Two and (self.mute or not set(self.speaks) & set("23")):
                        return
                    if kind is _One and "1" not in self.speaks:
                        return
                    talk = talk or kind(self)
                    answer = talk.hear(said)
                writer.write(struct.pack(">I", len(answer)) + answer)
                await writer.drain()
        except (asyncio.IncompleteReadError, ConnectionError):
            pass
        finally:
            writer.close()

    def admitted(self, token: bytes, challenge: bytes, hello: bytes, asked: bytes) -> tuple[str, bytes]:
        """"yes", "guest", or "no" to an NTLM answer, and the session's key."""
        at = lambda n: (lambda size, _, offset: token[offset:offset + size])(*struct.unpack_from("<HHI", token, n))
        response, domain, user = at(20), at(28).decode("utf-16-le"), at(36).decode("utf-16-le")
        self.logins.append(user)
        assert len(response) != 24, "NTLM version 1 was offered"
        name, password = self.login
        key = hmac.new(ntlm.md4(password.encode("utf-16-le")), (user.upper() + domain).encode("utf-16-le"), "md5").digest()
        if user != name or hmac.new(key, challenge + response[16:], "md5").digest() != response[:16]:
            return ("guest" if self.guests else "no"), b""
        session = hmac.new(key, response[:16], "md5").digest()
        seal = token[72:88]
        assert hmac.new(session, hello + asked + token[:72] + bytes(16) + token[88:], "md5").digest() == seal
        return "yes", session


def _challenge() -> tuple[bytes, bytes]:
    info = (struct.pack("<HH", 2, 8) + "HOME".encode("utf-16-le") + struct.pack("<HH", 7, 8) + b"\x01" * 8 + bytes(4))
    eight = os.urandom(8)
    head = ntlm.MARK + struct.pack("<IHHI", 2, 0, 0, 56) + struct.pack("<I", ntlm._OFFERED) + eight + bytes(8)
    return head + struct.pack("<HHI", len(info), len(info), 56) + bytes(8) + info, eight


class _Two:
    """SMB 2 and 3."""

    def __init__(self, server: Server):
        self.s, self.dialect, self.key, self.hello, self.asked = server, 0, b"", b"", b""
        self.history, self.open = bytes(64), {}

    def sign(self, packet: bytes) -> bytes:
        seal = (smbfile._cmac(self.key, packet) if self.dialect >= 0x300 else hmac.new(self.key, packet, "sha256").digest()[:16])
        return packet[:48] + seal + packet[64:]

    def answer(self, command: int, number: int, body: bytes, status: int = 0, tree: int = 0) -> bytes:
        return (b"\xfeSMB" + struct.pack("<HHIHHIIQIIQ", 64, 0, status, command, 1, 1, 0, number, 0, tree, 77) + bytes(16)
                + (body if status in (0, NO["more"]) else struct.pack("<HHIB", 9, 0, 0, 0)))

    def hear(self, said: bytes) -> bytes:
        command, flags = struct.unpack_from("<H", said, 12)[0], struct.unpack_from("<I", said, 16)[0]
        number = struct.unpack_from("<Q", said, 24)[0]
        if command < 2:
            self.history = hashlib.sha512(self.history + said).digest()
        if flags & 8:
            assert self.sign(said[:48] + bytes(16) + said[64:]) == said, "a wrong signature"
        elif self.s.signs and self.key:
            raise AssertionError("not signed")
        status, body = getattr(self, f"on_{command}", lambda b: (0, struct.pack("<HH", 4, 0)))(said)
        answer = self.answer(command, number, body, status, 5)
        if command < 2 and (command == 0 or status == NO["more"]):
            self.history = hashlib.sha512(self.history + answer).digest()
        return self.sign(answer) if flags & 8 else answer

    def on_0(self, said):
        dialects = struct.unpack_from(f"<{struct.unpack_from('<H', said, 66)[0]}H", said, 100)
        self.candid = bool(struct.unpack_from("<I", said, 72)[0] & 0x40)
        known = ({0x202, 0x210} if "2" in self.s.speaks else set()) | ({0x300, 0x302, 0x311} if "3" in self.s.speaks else set())
        self.dialect = max(known & set(dialects), default=0)
        if not self.dialect:
            return NO["version"], b""
        return 0, (struct.pack("<HHHH", 65, 3 if self.s.signs else 1, self.dialect, 0) + bytes(16)
                   + struct.pack("<IIII", 1, 1 << 20, 1 << 20, 1 << 20) + bytes(16) + struct.pack("<HHI", 128, 0, 0))

    def on_1(self, said):
        at, size = struct.unpack_from("<HH", said, 76)
        token = ntlm._unwrapped(said[at:at + size])
        if token[8] == 1:
            self.hello = token
            self.asked, self.eight = _challenge()
            return NO["more"], struct.pack("<HHHH", 9, 0, 72, len(self.asked)) + self.asked
        if self.s.seals and not self.candid:
            return NO["denied"], b""
        how, key = self.s.admitted(token, self.eight, self.hello, self.asked)
        if how == "no":
            return NO["login"], b""
        if how == "yes":
            self.key = (key if self.dialect < 0x300 else smbfile._kdf(key, b"SMBSigningKey\x00", self.history) if self.dialect == 0x311
                        else smbfile._kdf(key, b"SMB2AESCMAC\x00", b"SmbSign\x00"))
        return 0, struct.pack("<HHHH", 9, (1 if how == "guest" else 0) | (4 if self.s.seals else 0), 72, 0)

    def on_2(self, said):
        self.s.left += 1
        return 0, struct.pack("<HH", 4, 0)

    def on_3(self, said):
        at, size = struct.unpack_from("<HH", said, 68)
        share = said[at:at + size].decode("utf-16-le").rpartition("\\")[2]
        return (0, struct.pack("<HBBIII", 16, 1, 0, 0, 0, 0x1F01FF)) if share == "music" else (NO["share"], b"")

    def on_5(self, said):
        at, size = struct.unpack_from("<HH", said, 108)
        name = said[at:at + size].decode("utf-16-le").replace("\\", "/")
        found = self.s.files.get(name)
        if found is None and not any(path.startswith(name + "/") or not name for path in self.s.files):
            return NO["missing"], b""
        self.s.opened += 1
        mark = struct.pack("<QQ", self.s.opened, 9)
        self.open[mark] = found or b""
        return 0, struct.pack("<HBBIQQQQQQIIQQII", 89, 0, 0, 1, 0, 0, 1234, 0, 0, len(found or b""), 0, 0, self.s.opened, 9, 0, 0)

    def on_6(self, said):
        self.s.closed += self.open.pop(said[72:88], None) is not None
        return 0, struct.pack("<HHI", 60, 0, 0) + bytes(52)

    def on_8(self, said):
        count, at = struct.unpack_from("<IQ", said, 68)
        found = self.open[said[80:96]][at:at + count]
        return 0, struct.pack("<HBBIII", 17, 80, 0, len(found), 0, 0) + found


class _One:
    """SMB 1."""

    def __init__(self, server: Server):
        self.s, self.key, self.turn, self.hello, self.asked = server, b"", 0, b"", b""
        self.open, self.eight = {}, os.urandom(8)

    def seal(self, packet: bytes, turn: int) -> bytes:
        return packet[:14] + hashlib.md5(self.key + packet[:14] + struct.pack("<Q", turn) + packet[22:]).digest()[:8] + packet[22:]

    def hear(self, said: bytes) -> bytes:
        command = said[4]
        if self.key:
            assert self.seal(said, self.turn) == said, "a wrong signature"
        signed = bool(self.key)
        status, words, data = {0x72: self.agree, 0x73: self.enter, 0x75: self.share, 0xA2: self.create, 0x2E: self.read,
                               0x04: self.shut, 0x74: self.leave}[command](said)
        answer = (b"\xffSMB" + bytes([command]) + struct.pack("<I", status) + b"\x98" + struct.pack("<HH", 0xC843, 0) + bytes(10)
                  + struct.pack("<HHHH", 3, 0xFEFF, 7, struct.unpack_from("<H", said, 30)[0])
                  + bytes([len(words) // 2]) + words + struct.pack("<H", len(data)) + data)
        if signed:
            answer = self.seal(answer, self.turn + 1)
            self.turn += 2
        return answer

    def agree(self, said):
        able = 0x4000 | (0 if self.s.old_login else 0x80000000)
        words = struct.pack("<HBHHIIIIQHB", 0, 3 | (12 if self.s.signs else 0), 1, 1, 16644, 65536, 0x01020304, able, 0, 0, 8)
        return 0, words, self.eight if self.s.old_login else bytes(16)

    def enter(self, said):
        assert struct.unpack_from("<I", said, 43)[0] == 0x01020304, "the session was not named"
        if self.s.old_login:
            size = struct.unpack_from("<H", said, 49)[0]
            response = said[61:61 + size]
            user, domain = said[61 + size + (1 - size % 2):].decode("utf-16-le").split("\x00")[:2]
            self.s.logins.append(user)
            name, password = self.s.login
            key = hmac.new(ntlm.md4(password.encode("utf-16-le")), (user.upper() + domain).encode("utf-16-le"), "md5").digest()
            if user != name or hmac.new(key, self.eight + response[16:], "md5").digest() != response[:16]:
                return NO["login"], b"", b""
            self.key = hmac.new(key, response[:16], "md5").digest() + response if self.s.signs else b""
            self.turn = 2
            return 0, struct.pack("<BBHH", 0xFF, 0, 0, 0), b""
        token = ntlm._unwrapped(said[59:59 + struct.unpack_from("<H", said, 47)[0]])
        if token[8] == 1:
            self.hello = token
            self.asked, self.eight = _challenge()
            return NO["more"], struct.pack("<BBHHH", 0xFF, 0, 0, 0, len(self.asked)), self.asked
        how, key = self.s.admitted(token, self.eight, self.hello, self.asked)
        if how == "no":
            return NO["login"], b"", b""
        self.key, self.turn = key if self.s.signs and how == "yes" else b"", 2
        return 0, struct.pack("<BBHHH", 0xFF, 0, 0, int(how == "guest"), 0), b""

    def share(self, said):
        name = said[44:].decode("utf-16-le", "ignore").split("\x00")[0].rpartition("\\")[2]
        return (0, struct.pack("<BBHH", 0xFF, 0, 0, 0), b"A:\x00") if name == "music" else (NO["share"], b"", b"")

    def create(self, said):
        size = struct.unpack_from("<H", said, 38)[0]
        name = said[84:84 + size].decode("utf-16-le").replace("\\", "/").strip("/")
        found = self.s.files.get(name)
        if found is None and not any(path.startswith(name + "/") or not name for path in self.s.files):
            return NO["missing"], b"", b""
        self.s.opened += 1
        self.open[self.s.opened] = found or b""
        return 0, (struct.pack("<BBHBHI", 0xFF, 0, 0, 0, self.s.opened, 1) + struct.pack("<QQQQI", 0, 0, 1234, 0, 0)
                   + struct.pack("<QQHHB", 0, len(found or b""), 0, 0, 0)), b""

    def read(self, said):
        number, low, count = struct.unpack_from("<HIH", said, 37)
        at = low | struct.unpack_from("<I", said, 53)[0] << 32
        found = self.open[number][at:at + count]
        return 0, struct.pack("<BBHHHHHH", 0xFF, 0, 0, 0, 0, 0, len(found), 59) + bytes(10), found

    def shut(self, said):
        self.s.closed += self.open.pop(struct.unpack_from("<H", said, 33)[0], None) is not None
        return 0, b"", b""

    def leave(self, said):
        self.s.left += 1
        return 0, struct.pack("<BBH", 0xFF, 0, 0), b""
