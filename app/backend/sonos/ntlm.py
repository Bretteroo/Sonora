"""Signing in to a file server: NTLMv2, and the envelope it travels in.

NTLM never sends a password. The server sends eight random bytes, and what
comes back is a keyed hash of them (MS-NLMP). Version 2 is the only one
written here. The older answers can be worked back into the password in hours,
so a server that will take nothing else is not signed in to, and nor is one
that wants the password itself.

All of it is the standard library but MD4, which the password's own hash is
made with and OpenSSL no longer has.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import struct
import time
from dataclasses import dataclass, field

MARK = b"NTLMSSP\x00"

_UNICODE, _TARGET, _SIGN, _NTLM = 0x1, 0x4, 0x10, 0x200
_ANONYMOUS, _ALWAYS_SIGN, _EXTENDED = 0x800, 0x8000, 0x80000
_TARGET_INFO, _KEY_128, _KEY_56 = 0x800000, 0x20000000, 0x80000000
_OFFERED = (_UNICODE | _TARGET | _SIGN | _NTLM | _ALWAYS_SIGN | _EXTENDED | _TARGET_INFO
            | _KEY_128 | _KEY_56)

#: Pieces of a challenge's target information that are read or added here.
_END, _FLAGS, _TIME, _SPN = 0, 6, 7, 9


@dataclass(frozen=True)
class Login:
    """Who to be on a file server. ``DOMAIN\\user`` names a Windows domain.

    ``secret`` is the password's hash, which is all NTLM ever uses of it. The
    password itself is let go of where it is typed: a hash opens the file
    server and nothing else that it may be the password of.
    """

    username: str = ""
    secret: bytes = field(default=b"", repr=False)

    @classmethod
    def of(cls, username: str, password: str) -> "Login":
        return cls(username, md4(_wide(password)))

    @property
    def who(self) -> tuple[str, str]:
        """(domain, user), as they are hashed and sent."""
        domain, mark, user = self.username.partition("\\")
        return (domain, user) if mark else ("", self.username)


def md4(data: bytes) -> bytes:
    """RFC 1320."""
    words = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476]
    padded = data + b"\x80" + b"\x00" * ((55 - len(data)) % 64) + struct.pack("<Q", len(data) * 8)
    every = tuple(range(16))
    rounds = (
        (lambda b, c, d: (b & c) | (~b & d), 0, every, (3, 7, 11, 19)),
        (lambda b, c, d: (b & c) | (b & d) | (c & d), 0x5A827999,
         tuple(i + 4 * j for i in range(4) for j in range(4)), (3, 5, 9, 13)),
        (lambda b, c, d: b ^ c ^ d, 0x6ED9EBA1,
         (0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15), (3, 9, 11, 15)),
    )
    for at in range(0, len(padded), 64):
        block = struct.unpack("<16I", padded[at:at + 64])
        a, b, c, d = words
        for mix, constant, order, turns in rounds:
            for n, index in enumerate(order):
                value = (a + mix(b, c, d) + block[index] + constant) & 0xFFFFFFFF
                turn = turns[n % 4]
                a, b, c, d = d, ((value << turn) | (value >> (32 - turn))) & 0xFFFFFFFF, b, c
        words = [(x + y) & 0xFFFFFFFF for x, y in zip(words, (a, b, c, d))]
    return struct.pack("<4I", *words)


def _md5(key: bytes, data: bytes) -> bytes:
    return hmac.new(key, data, hashlib.md5).digest()


def _wide(text: str) -> bytes:
    return text.encode("utf-16-le")


#: What a speaker is where a folder was added without a login.
GUEST = Login.of("guest", "")


def _pieces(info: bytes) -> dict[int, bytes]:
    found, at = {}, 0
    while at + 4 <= len(info):
        kind, length = struct.unpack_from("<HH", info, at)
        if kind == _END:
            break
        found[kind] = info[at + 4:at + 4 + length]
        at += 4 + length
    return found


def answer(login: Login, challenge: bytes, info: bytes, stamp: bytes = b"") -> tuple[bytes, bytes]:
    """NTLMv2's answer to a server's eight bytes, and the key the session is signed with."""
    domain, user = login.who
    key = _md5(login.secret, _wide(user.upper() + domain))
    when = stamp or struct.pack("<Q", int((time.time() + 11644473600) * 10_000_000))
    blob = b"\x01\x01" + bytes(6) + when + os.urandom(8) + bytes(4) + info + bytes(4)
    proof = _md5(key, challenge + blob)
    return proof + blob, _md5(key, proof)


#: The first message, what this side speaks. Every message goes in the envelope every server
#: reads (SPNEGO, RFC 4178), which lists the ways of signing in on offer: this one.
_HELLO = MARK + struct.pack("<II", 1, _OFFERED) + bytes(16)


def hello() -> bytes:
    return _der(0x60, _SPNEGO, _der(0xA0, _der(0x30, _der(0xA0, _LIST), _der(0xA2, _der(0x04, _HELLO)))))


class BadChallenge(Exception):
    """What the server sent is no NTLM challenge, or asks for an older NTLM."""


def reply(login: Login | None, said: bytes, server: str) -> tuple[bytes, bytes]:
    """The last message, in answer to the server's: (message, session key).

    ``login`` None is nobody at all. ``server`` is named in the answer, so that
    it is good for that server only.
    """
    said = _unwrapped(said)
    if len(said) < 48 or struct.unpack_from("<I", said, 8)[0] != 2:
        raise BadChallenge("no challenge")
    flags = struct.unpack_from("<I", said, 20)[0]
    if login is None:
        return _wrapped(_last(b"\x00", b"", "", "", (flags | _ANONYMOUS) & ~_SIGN)[0]), b""
    length, _, offset = struct.unpack_from("<HHI", said, 40)
    info = said[offset:offset + length] if flags & _TARGET_INFO else b""
    if not info:
        # Without this the server expects version 1.
        raise BadChallenge("wants an older login")
    pieces = _pieces(info)
    stamp = pieces.get(_TIME, b"")
    # A server that tells the time also reads a seal over all three messages, and one over the list.
    added = {_SPN: _wide(f"cifs/{server}"), _FLAGS: struct.pack("<I", 2)} if stamp else {}
    info = b"".join(struct.pack("<HH", kind, len(value)) + value
                    for kind, value in {**pieces, **added}.items()) + bytes(4)
    response, key = answer(login, said[24:32], info, stamp)
    domain, user = login.who
    message, seal = _last(bytes(24), response, domain, user, flags & _OFFERED)
    if not stamp:
        return _wrapped(message), key
    message = message[:seal] + _md5(key, _HELLO + said + message) + message[seal + 16:]
    signing = hashlib.md5(key + b"session key to client-to-server signing key magic constant\x00").digest()
    return _wrapped(message, struct.pack("<I", 1) + _md5(signing, bytes(4) + _LIST)[:8] + bytes(4)), key


def _last(lm: bytes, nt: bytes, domain: str, user: str, flags: int) -> tuple[bytes, int]:
    """The third message, and where in it the seal goes."""
    seal = 72
    offset, fields, body = seal + 16, b"", b""
    for part in (lm, nt, _wide(domain), _wide(user), b"", b""):
        fields += struct.pack("<HHI", len(part), len(part), offset)
        offset, body = offset + len(part), body + part
    return MARK + struct.pack("<I", 3) + fields + struct.pack("<I", flags) + bytes(8 + 16) + body, seal


def _unwrapped(blob: bytes) -> bytes:
    """The NTLM message inside an envelope, by the length written just before it."""
    at = blob.find(MARK)
    if at < 0:
        return b""
    for wide in (2, 1):
        if at >= wide + 2 and blob[at - wide - 2] == 0x04 and blob[at - wide - 1] == 0x80 | wide:
            return blob[at:at + int.from_bytes(blob[at - wide:at], "big")]
    if at >= 2 and blob[at - 2] == 0x04 and blob[at - 1] < 0x80:
        return blob[at:at + blob[at - 1]]
    return blob[at:]


def _der(tag: int, *body: bytes) -> bytes:
    inside = b"".join(body)
    size = len(inside)
    if size < 0x80:
        return bytes((tag, size)) + inside
    wide = size.to_bytes((size.bit_length() + 7) // 8, "big")
    return bytes((tag, 0x80 | len(wide))) + wide + inside


def _wrapped(token: bytes, seal: bytes = b"") -> bytes:
    return _der(0xA1, _der(0x30, _der(0xA2, _der(0x04, token)), _der(0xA3, _der(0x04, seal)) if seal else b""))


_SPNEGO = bytes.fromhex("06062b0601050502")
_LIST = _der(0x30, bytes.fromhex("060a2b06010401823702020a"))
