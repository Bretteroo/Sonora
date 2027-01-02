"""Songs of the music library, for the room that plays in the page.

A speaker is told where a song is and fetches it from the file server itself,
with the login it was given when the folder was added. It never gives that
login to anyone else, so Sonora has its own: the one typed when a folder is
added through Sonora, or else the one asked for when a song from the folder is
first played here. Either is kept for as long as a Sonos system has the folder, encrypted, and
with the password's hash in the password's place (sealed.py, ntlm.py).

Only what the speakers could play themselves is ever read: audio files, inside
folders a system lists. And nothing is sent to a file server until a speaker of
that system has answered for the folder, so a laptop or a phone taken to
another network shows its logins to nobody there.
"""

from __future__ import annotations

import json
import logging
from array import array
from dataclasses import dataclass, field
from time import monotonic, time
from urllib.parse import unquote

from . import audioheader
from .ntlm import GUEST, Login
from .sealed import Sealed
from .smbfile import FileServers, RemoteFile, SmbError, split_path

log = logging.getLogger(__name__)

SCHEME = "x-file-cifs:"

#: The files a speaker may be asked to play, with what each is sent to a page as.
MEDIA = {".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".m4b": "audio/mp4", ".mp4": "audio/mp4", ".aac": "audio/aac",
         ".flac": "audio/flac", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".wav": "audio/wav",
         ".aif": "audio/wav", ".aiff": "audio/wav", ".aifc": "audio/wav", ".wma": "audio/x-ms-wma"}

#: What few browsers play themselves, and Sonora's page takes apart for them.
TAKEN_APART = ("alac", "wma")

#: How long a login that was refused is left alone. A server may shut out an
#: address that keeps trying one.
REFUSED_FOR = 60.0
NO_GUESTS_FOR = 1800.0


class LibraryError(Exception):
    """Why a song does not play here. ``reason`` is what /api/stream says:
    ``library-login`` (the folder wants a login and Sonora has none),
    ``library-login-refused`` (the one it has is no longer taken),
    ``library-away`` (its file server does not answer), ``library-closed``
    (that server speaks only in ways Sonora does not), or ``gone``,
    ``no-sound``, and ``needs-speaker`` as for anything else."""

    def __init__(self, reason: str, folder: str = "", username: str = ""):
        super().__init__(reason)
        self.reason, self.folder, self.username = reason, folder, username

    def as_dict(self) -> dict:
        return {"reason": self.reason, **({"folder": self.folder, "server": split_path(self.folder)[0]} if self.folder else {}),
                **({"username": self.username} if self.username else {})}


def path_of(uri: str) -> str:
    """``//server/share/folder/song.mp3`` of a song's address, or ""."""
    if not (uri or "").lower().startswith(SCHEME):
        return ""
    path = unquote(uri[len(SCHEME):])
    parts = path.lstrip("/").split("/")
    if not path.startswith("//") or len(parts) < 3 or "\x00" in path or "\\" in path or ".." in parts or "." in parts:
        return ""
    return path


def kind_of(path: str) -> str:
    name = path.rpartition("/")[2].lower()
    return name[name.rfind("."):] if "." in name else ""


def is_song(uri: str) -> bool:
    return kind_of(path_of(uri)) in MEDIA


def inside(path: str, folders: list[str]) -> str:
    """The folder of ``folders`` that ``path`` is in, the nearest one, or ""."""
    wanted = path.casefold()
    found = [folder for folder in folders if wanted.startswith(folder.rstrip("/").casefold() + "/")]
    return max(found, key=len, default="")


class FolderLogins:
    """The logins Sonora keeps for music folders, in a sealed file."""

    #: How long a folder that was just added may take to be listed.
    PENDING_FOR = 24 * 3600

    def __init__(self, file: Sealed):
        self._file = file
        self._kept: dict[str, dict] = {}
        try:
            for row in json.loads(file.read() or b"[]"):
                self._kept[self._key(row["folder"])] = {
                    "folder": row["folder"], "login": Login(row["username"], bytes.fromhex(row["secret"])),
                    "systems": list(row["systems"]), "since": float(row["since"])}
        except (ValueError, KeyError, TypeError):
            log.warning("the logins of music folders make no sense, and are asked for again")

    @staticmethod
    def _key(folder: str) -> str:
        return folder.replace("\\", "/").rstrip("/").casefold()

    def __bool__(self) -> bool:
        return bool(self._kept)

    def get(self, folder: str) -> Login | None:
        row = self._kept.get(self._key(folder))
        return row["login"] if row else None

    def beside(self, folder: str) -> list[Login]:
        """The logins kept for other folders of the same server."""
        server = split_path(folder)[0].casefold()
        own = self._key(folder)
        return list(dict.fromkeys(row["login"] for key, row in self._kept.items()
                                  if key != own and split_path(row["folder"])[0].casefold() == server))

    def keep(self, folder: str, login: Login, system: str = "") -> None:
        """Keep a folder's login. ``system`` is the household that lists the
        folder; without one it is a folder that was only just added."""
        row = self._kept.get(self._key(folder)) or {"systems": []}
        self._kept[self._key(folder)] = {
            "folder": folder.replace("\\", "/").rstrip("/"), "login": login,
            "systems": [*row["systems"], *([system] if system and system not in row["systems"] else [])], "since": time()}
        self._save()

    def drop(self, folder: str) -> None:
        if self._kept.pop(self._key(folder), None):
            self._save()

    def listed(self, system: str, folders: list[str]) -> None:
        """What one system lists now. A login goes with the last system that had its folder."""
        have, changed = {self._key(folder) for folder in folders}, False
        for key, row in list(self._kept.items()):
            before = list(row["systems"])
            if key in have:
                row["systems"] = [*before, *([system] if system not in before else [])]
            else:
                row["systems"] = [other for other in before if other != system]
            if not row["systems"] and (before or time() - row["since"] > self.PENDING_FOR):
                del self._kept[key]
                log.info("no system has the music folder %s any more; its login is forgotten", row["folder"])
                changed = True
            changed = changed or row["systems"] != before
        if changed:
            self._save()

    def _save(self) -> None:
        rows = [{"folder": row["folder"], "username": row["login"].username, "secret": row["login"].secret.hex(),
                 "systems": row["systems"], "since": row["since"]} for row in self._kept.values()]
        try:
            self._file.write(json.dumps(rows).encode())
        except OSError as exc:
            log.warning("the logins of music folders are kept only until Sonora stops: %s", exc)


class WavOfAiff:
    """An AIFF as a WAV. Few browsers play AIFF, and the two hold the same
    numbers, most often with the bytes of each the other way around."""

    #: The kinds of AIFF-C that hold plain numbers: whether each is turned, and whether it is a fraction.
    PLAIN = {b"NONE": (True, False), b"twos": (True, False), b"in24": (True, False), b"in32": (True, False),
             b"sowt": (False, False), b"fl32": (True, True), b"FL32": (True, True), b"fl64": (True, True), b"FL64": (True, True)}

    def __init__(self, file: RemoteFile, header: bytes, start: int, length: int, width: int, turned: bool):
        self._file, self._header, self._start = file, header, start
        self._length, self._width, self._turned = length, width, turned
        self.size, self.changed = len(header) + length, file.changed

    @classmethod
    async def of(cls, file: RemoteFile) -> "WavOfAiff | None":
        at, form, sound = 12, None, None
        head = await file.read(0, 12)
        if head[:4] != b"FORM" or head[8:] not in (b"AIFF", b"AIFC"):
            return None
        while at + 8 <= file.size and (form is None or sound is None):
            chunk = await file.read(at, 34)
            kind, length = chunk[:4], int.from_bytes(chunk[4:8], "big")
            if kind == b"COMM" and len(chunk) >= 26:
                form = chunk[8:]
            elif kind == b"SSND" and len(chunk) >= 16:
                skip = int.from_bytes(chunk[8:12], "big")
                sound = (at + 16 + skip, min(length - 8 - skip, file.size - at - 16 - skip))
            at += 8 + length + (length & 1)
        if form is None or sound is None:
            return None
        channels, bits = int.from_bytes(form[:2], "big"), int.from_bytes(form[6:8], "big")
        exponent, mantissa = int.from_bytes(form[8:10], "big") & 0x7FFF, int.from_bytes(form[10:18], "big")
        rate = round(mantissa * 2.0 ** (exponent - 16383 - 63))
        plain = cls.PLAIN.get(form[18:22] if head[8:] == b"AIFC" else b"NONE")
        width = (bits + 7) // 8
        if plain is None or not channels or not rate or width not in (1, 2, 3, 4, 8):
            return None
        turned, fraction = plain
        length = max(0, sound[1]) // (width * channels) * width * channels
        header = (b"RIFF" + (36 + length).to_bytes(4, "little") + b"WAVEfmt " + (16).to_bytes(4, "little")
                  + (3 if fraction else 1).to_bytes(2, "little") + channels.to_bytes(2, "little")
                  + rate.to_bytes(4, "little") + (rate * channels * width).to_bytes(4, "little")
                  + (channels * width).to_bytes(2, "little") + (width * 8).to_bytes(2, "little")
                  + b"data" + length.to_bytes(4, "little"))
        return cls(file, header, sound[0], length, width, turned)

    async def read(self, at: int, count: int) -> bytes:
        end = min(self.size, at + count)
        top = self._header[at:end]
        first, last = max(0, at - len(self._header)), end - len(self._header)
        if last <= first:
            return top
        width = self._width
        begin = first - first % width
        data = bytearray(await self._file.read(self._start + begin, -(-last // width) * width - begin))
        whole = len(data) - len(data) % width
        del data[whole:]
        if width == 1:
            # Eight bits are signed in an AIFF and not in a WAV.
            data = data.translate(bytes((n + 128) % 256 for n in range(256)))
        elif self._turned and width == 3:
            data[0::3], data[2::3] = data[2::3], data[0::3]
        elif self._turned:
            numbers = array({2: "H", 4: "I", 8: "Q"}[width], bytes(data))
            numbers.byteswap()
            data = numbers.tobytes()
        return top + bytes(data[first - begin:last - begin])

    async def close(self) -> None:
        await self._file.close()


@dataclass
class Song:
    """A song, looked into and ready to be sent."""

    file: RemoteFile | WavOfAiff
    media: str
    facts: audioheader.AudioFacts = field(default_factory=audioheader.AudioFacts)

    @property
    def decode(self) -> str:
        """What the page is to take it apart as, where its browser can't play it."""
        return self.facts.codec if self.facts.codec in TAKEN_APART else ""


async def read_facts(file: RemoteFile) -> audioheader.AudioFacts:
    """What a file's own opening says it is."""
    head = await file.read(0, audioheader.HEAD_BYTES)
    tag = audioheader.tag_length(head)
    if tag and tag + 8192 > len(head):
        head = await file.read(tag, audioheader.HEAD_BYTES)
    elif head[4:8] == b"ftyp" and b"moov" not in head:
        # An index at the end of the file, where a program that made it in one go leaves it.
        at = 0
        while at + 16 <= file.size:
            box = head[at:at + 16] if at + 16 <= len(head) else await file.read(at, 16)
            size = int.from_bytes(box[:4], "big")
            size = int.from_bytes(box[8:16], "big") if size == 1 else size
            if box[4:8] == b"moov":
                head = b"\x00\x00\x00\x08ftyp" + await file.read(at, audioheader.HEAD_BYTES)
                break
            if size < 8:
                break
            at += size
    elif len(head) < (header := min(8 << 20, audioheader.asf_header_length(head))):
        # A picture of the album among what an ASF opens with.
        head += await file.read(len(head), header - len(head))
    return audioheader.read(head, total=file.size)


class LibraryFiles:
    """The library's songs, opened for the page with the logins Sonora has."""

    def __init__(self, servers: FileServers, logins: FolderLogins):
        self.servers, self.logins = servers, logins
        #: When a login was last refused, by the server, its share, and the login: a share
        #: open to anyone may be next to one that is not. "" is all the server's shares.
        self._refused: dict[tuple[str, str, Login], float] = {}

    @staticmethod
    def _doors(path: str, login: Login) -> tuple[tuple[str, str, Login], ...]:
        server, share, _ = split_path(path.casefold())
        return (server, "", login), (server, share, login)

    async def _try(self, path: str, login: Login, folder: bool = False) -> RemoteFile:
        doors, lasting = self._doors(path, login), NO_GUESTS_FOR if login == GUEST else REFUSED_FOR
        if any(monotonic() - self._refused[door] < lasting for door in doors if door in self._refused):
            raise SmbError("login", "refused a moment ago")
        try:
            return await self.servers.open(path, login, folder)
        except SmbError as exc:
            if exc.reason == "login":
                self._refused[doors[0 if exc.at_door else 1]] = monotonic()
            raise

    async def open(self, path: str, folder: str, system: str) -> Song:
        """A song of a folder that the household ``system`` lists. Raises LibraryError."""
        own = self.logins.get(folder)
        # With none of its own, a folder may be open to anyone, or to who another of the server's is open to.
        ways = [own] if own else [GUEST, *self.logins.beside(folder)]
        file = None
        for login in ways:
            try:
                file = await self._try(path, login)
                break
            except SmbError as exc:
                log.info("%s was not opened: %s", path, exc)
                # A stranger, or another folder's login, may be let into this one and not to its songs.
                if exc.reason == "login" or (exc.denied and not own):
                    continue
                raise LibraryError({"away": "library-away", "closed": "library-closed"}.get(exc.reason, "gone"), folder) from exc
        if file is None:
            raise LibraryError("library-login-refused" if own else "library-login", folder, own.username if own else "")
        if not own and login != GUEST:
            self.logins.keep(folder, login, system)
        return await self._ready(file, path, folder)

    async def _ready(self, file: RemoteFile, path: str, folder: str) -> Song:
        kind = kind_of(path)
        try:
            facts = await read_facts(file)
            sound = file
            if facts.codec == "aiff":
                sound = await WavOfAiff.of(file)
        except SmbError as exc:
            raise LibraryError("library-away", folder) from exc
        if facts.locked or sound is None or facts.codec in ("wmapro", "wmalossless", "wmavoice"):
            await file.close()
            raise LibraryError("no-sound", folder)
        # By what it is and not what it is called: an Apple Lossless file may well be named .mp4.
        media = {"wma": "audio/x-ms-wma", "aiff": "audio/wav", "wav": "audio/wav", "flac": "audio/flac",
                 "mp3": "audio/mpeg"}.get(facts.codec) if kind not in (".m4a", ".m4b", ".mp4", ".ogg", ".oga") else None
        return Song(sound, media or MEDIA[kind], facts)

    async def sign_in(self, folder: str, login: Login, system: str) -> None:
        """Try a login on a folder, and keep it if the folder opens. Raises LibraryError."""
        for door in self._doors(folder, login):
            self._refused.pop(door, None)
        try:
            await (await self._try(folder, login, folder=True)).close()
        except SmbError as exc:
            log.info("a login for %s was not taken: %s", folder, exc)
            raise LibraryError({"login": "library-login-refused", "away": "library-away",
                                "closed": "library-closed"}.get(exc.reason, "gone"), folder, login.username) from exc
        self.logins.keep(folder, login, system)
