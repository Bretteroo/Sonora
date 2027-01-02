"""Files are read from any kind of file server a music library may be on.

Each test reads from a small server of the tests' own (smb_server.py), which
checks the login and every signature. The same code was tried on Samba in
every version and setting it has.
"""

import asyncio
import os

import pytest

from backend.sonos import ntlm, smbfile
from backend.sonos.ntlm import GUEST, Login
from tests.smb_server import Server

SONG = os.urandom(200_000)
FILES = {"Album/01 Ünïcode & #1.flac": SONG, "Album/02.mp3": b"short"}
PATH = "//NAS/music/Album/01 Ünïcode & #1.flac"
GOOD, BAD = Login.of("listener", "correct horse"), Login.of("listener", "wrong")


def servers(server, **kw):
    async def address(name):
        return "127.0.0.1"
    return smbfile.FileServers(address, (server.port,))


def read(path=PATH, login=GOOD, folder=False, **how):
    """What comes of opening ``path``: its bytes, or the reason there are none; and the server."""
    async def go():
        async with Server(FILES, **how) as server:
            files = servers(server)
            try:
                file = await files.open(path, login, folder)
            except smbfile.SmbError as exc:
                return exc.reason, server
            found = await file.read(0, file.size + 10)
            middle = await file.read(70_001, 66_000)
            await file.close()
            await files.close()
            return (found, middle), server
    return asyncio.run(go())


@pytest.mark.parametrize("speaks, signs, old_login", [
    ("2", False, False), ("2", True, False), ("23", True, False), ("3", False, False), ("3", True, False),
    ("1", False, False), ("1", True, False), ("1", False, True), ("1", True, True), ("12", False, False)])
def test_a_file_is_read_whole_and_in_part(speaks, signs, old_login):
    (found, middle), server = read(speaks=speaks, signs=signs, old_login=old_login)
    assert found == SONG and middle == SONG[70_001:136_001]
    assert server.opened == server.closed == 1 and server.left == 1


@pytest.mark.parametrize("speaks", ["1", "2", "3"])
def test_what_is_wrong_is_told_apart(speaks):
    assert read(login=BAD, speaks=speaks)[0] == "login"
    assert read("//NAS/music/Album/gone.flac", speaks=speaks)[0] == "missing"
    assert read("//NAS/other/a.flac", speaks=speaks)[0] == "missing"


def test_a_folder_opens_and_a_guest_is_let_in_where_guests_are():
    assert read("//NAS/music/Album", folder=True)[0] == (b"", b"")
    assert read(login=GUEST)[0] == "login"
    assert read(login=GUEST, guests=True, signs=True)[0][0] == SONG


def test_a_server_that_only_sends_files_encrypted_says_so_and_wants_no_other_login():
    assert read(speaks="23", seals=True)[0] == "closed"


def test_an_old_version_is_never_asked_of_a_server_that_has_a_newer_one():
    async def go():
        async with Server(FILES, speaks="12") as server:
            files = servers(server)
            await (await files.open(PATH, GOOD)).read(0, 10)
            await files.close()
            # It stops answering in the newer one, as it might with someone in between.
            server.mute = True
            with pytest.raises(smbfile.SmbError) as said:
                await files.open(PATH, GOOD)
            return said.value.reason, server.logins
    assert asyncio.run(go()) == ("away", ["listener"])


def test_a_lost_connection_is_made_again_under_a_song():
    async def go():
        async with Server(FILES) as server:
            files = servers(server)
            file = await files.open(PATH, GOOD)
            first = await file.read(0, 65_000)
            server.hang_up()
            rest = await file.read(65_000, 200_000)
            return first + rest == SONG, server.connections
    assert asyncio.run(go()) == (True, 2)


def test_an_idle_connection_is_left_for_the_server_to_sleep(monkeypatch):
    monkeypatch.setattr(smbfile, "IDLE_AFTER", 0.05)

    async def go():
        async with Server(FILES) as server:
            files = servers(server)
            file = await files.open(PATH, GOOD)
            await asyncio.sleep(0.2)
            held = len(files._held)
            return server.left, held, await file.read(5, 5) == SONG[5:10], server.connections
    assert asyncio.run(go()) == (1, 0, True, 2)


def test_a_listener_who_leaves_does_not_cost_the_connection():
    async def go():
        async with Server(FILES) as server:
            files = servers(server)
            file = await files.open(PATH, GOOD)
            leaving = asyncio.create_task(file.read(0, 200_000))
            await asyncio.sleep(0)
            leaving.cancel()
            other = await files.open("//NAS/music/Album/02.mp3", GOOD)
            return await other.read(0, 99), server.connections
    assert asyncio.run(go()) == (b"short", 1)


def test_nobody_answering_is_told_as_that():
    async def go():
        async with Server(FILES) as server:
            files = servers(server)
        try:
            await files.open(PATH, GOOD)
        except smbfile.SmbError as exc:
            return exc.reason
    assert asyncio.run(go()) == "away"


def test_the_hashes_are_the_published_ones():
    assert ntlm.md4(b"message digest").hex() == "d9130a8164549fe818874806e1c7014b"
    assert ntlm.md4(b"1234567890" * 8).hex() == "e33b4ddc9c38f2199c3e7b164fcc0536"
    # MS-NLMP 4.2.4: the user, domain, password, and eight bytes of its example.
    response, key = ntlm.answer(Login.of("Domain\\User", "Password"), bytes.fromhex("0123456789abcdef"), b"", bytes(8))
    assert ntlm._md5(bytes.fromhex("0c868a403bfd7a93a3001ef22ef02e3f"), bytes.fromhex("0123456789abcdef") + response[16:]) == response[:16]
    assert ntlm._md5(bytes.fromhex("0c868a403bfd7a93a3001ef22ef02e3f"), response[:16]) == key
    # RFC 4493.
    seal = lambda text: smbfile._cmac(bytes.fromhex("2b7e151628aed2a6abf7158809cf4f3c"), bytes.fromhex(text)).hex()
    assert seal("") == "bb1d6929e95937287fa37d129b756746"
    assert seal("6bc1bee22e409f96e93d7e117393172a") == "070a16b46b4d4144f79bdd9dd04a287c"
    assert seal("6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411") == "dfa66747de9ae63030ca32611497c827"


def test_a_server_that_asks_for_an_older_login_is_given_none():
    with pytest.raises(ntlm.BadChallenge):
        ntlm.reply(GOOD, ntlm.MARK + (2).to_bytes(4, "little") + bytes(8) + (0x207).to_bytes(4, "little") + bytes(40), "NAS")


def test_a_login_holds_no_password_and_does_not_show_what_it_holds():
    assert "horse" not in repr(GOOD) and GOOD.secret.hex() not in repr(GOOD)
    assert GOOD == Login("listener", ntlm.md4("correct horse".encode("utf-16-le")))
