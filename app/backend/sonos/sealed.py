"""A file that only this copy of Sonora can read: the sign-ins it keeps.

What is in it is encrypted, with a key that is kept in a file of its own. It
opens without anyone there, as it has to after a restart, so it is no secret
from whoever has the run of this computer. It is from everyone else who comes
by the file: in a backup, on a shared drive, or sent along with a question.

The key is random, and what it opens is also bound to this computer where
Sonora runs on one directly: the computer's own id goes into it, and neither
file says that. A container has no such id that outlives an update, so there
the key is all there is, and ``SONORA_KEY_FILE`` can keep it elsewhere.

The form is Fernet's (https://github.com/fernet/spec): AES-128 in CBC mode,
and an HMAC with SHA-256 over all of it, which is checked first.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import os
import sys
import time
from contextlib import suppress
from functools import lru_cache
from pathlib import Path

from .credentials import _pad, aes128_cbc, aes128_cbc_decrypt

log = logging.getLogger(__name__)


def seal(data: bytes, key: bytes, *, now: int | None = None, iv: bytes | None = None) -> bytes:
    """``data`` as a Fernet token. ``now`` and ``iv`` are for the tests."""
    iv = os.urandom(16) if iv is None else iv
    body = (b"\x80" + int(time.time() if now is None else now).to_bytes(8, "big") + iv
            + aes128_cbc(key[16:], iv, _pad(data)))
    return base64.urlsafe_b64encode(body + hmac.new(key[:16], body, hashlib.sha256).digest())


def unseal(token: bytes, key: bytes) -> bytes:
    """What is in a token. ValueError where this key did not seal it, or something else was done to it."""
    raw = base64.urlsafe_b64decode(token)
    body, mark = raw[:-32], raw[-32:]
    if len(raw) < 73 or raw[0] != 0x80 or not hmac.compare_digest(hmac.new(key[:16], body, hashlib.sha256).digest(), mark):
        raise ValueError("not sealed with this key")
    data = aes128_cbc_decrypt(key[16:], body[9:25], body[25:])
    return data[:-data[-1]]


def this_computer() -> bytes:
    """What the system calls this computer, or b"" where it has no name that lasts."""
    if Path("/.dockerenv").exists() or Path("/run/.containerenv").exists():
        return b""
    try:
        if sys.platform == "darwin":
            import ctypes
            found = (ctypes.c_ubyte * 16)()
            return bytes(found) if ctypes.CDLL(None).gethostuuid(found, (ctypes.c_long * 2)(1, 0)) == 0 else b""
        if sys.platform == "win32":
            import winreg
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Cryptography") as held:
                return winreg.QueryValueEx(held, "MachineGuid")[0].encode()
        return Path("/etc/machine-id").read_bytes().strip()
    except (OSError, AttributeError):
        return b""


@lru_cache(maxsize=2)
def _stretched(words: bytes) -> bytes:
    """A key out of somebody's own words, slow to guess at and worked out once."""
    return hashlib.pbkdf2_hmac("sha256", words, b"Sonora", 200_000)


class Sealed:
    """One such file. ``given`` says the key's file was named by whoever runs
    Sonora: it may hold words of their own, and goes wherever they take it."""

    @classmethod
    def of(cls, settings, name: str) -> "Sealed":
        """The file ``name`` in Sonora's data folder. They all have one key."""
        return cls(settings.data_dir / name, settings.key_file, bool(settings.key_given))

    def __init__(self, file: Path, key_file: Path, given: bool = False):
        self.file, self.key_file, self.given = file, key_file, given

    def _keys(self, make: bool = False) -> list[bytes]:
        """The key, and after it the one from before this computer had an id,
        if it has one now: a system update can bring it."""
        try:
            held = self.key_file.read_bytes().strip()
        except FileNotFoundError:
            if not make:
                return []
            held = base64.urlsafe_b64encode(os.urandom(32))
            self.key_file.parent.mkdir(parents=True, exist_ok=True)
            with open(os.open(self.key_file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as out:
                out.write(held + b"\n")
        if not held:
            raise OSError(f"{self.key_file} is empty")
        if self.given:
            return [_stretched(held)]
        return [hmac.new(held, bound, hashlib.sha256).digest() for bound in dict.fromkeys((this_computer(), b""))]

    def read(self) -> bytes | None:
        """What was written, or None where nothing was, or not by this copy."""
        try:
            token = self.file.read_bytes()
            keys = self._keys()
            if not keys:
                raise OSError("its key is not there")
            try:
                return unseal(token, keys[0])
            except ValueError:
                if len(keys) < 2:
                    raise
            data = unseal(token, keys[1])
            with suppress(OSError):
                self.write(data)            # bound to this computer from now on
            return data
        except FileNotFoundError:
            return None
        except (OSError, ValueError) as exc:
            log.warning("%s cannot be read here (%s), and what it held is asked for again", self.file.name, exc)
            return None

    def write(self, data: bytes) -> None:
        """Written whole or not at all, and never without its seal. Raises OSError."""
        token = seal(data, self._keys(make=True)[0])
        self.file.parent.mkdir(parents=True, exist_ok=True)
        part = self.file.with_name(self.file.name + ".new")
        with open(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as out:
            out.write(token + b"\n")
        os.replace(part, self.file)

    def forget(self) -> None:
        self.file.unlink(missing_ok=True)
