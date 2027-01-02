"""What Sonora signs in with is saved encrypted, and a music folder's login without the password."""

import base64
import json
import stat

import pytest

from backend.sonos import library, sealed
from backend.sonos.ntlm import Login
from backend.sonos.sealed import Sealed

#: Fernet's own example (https://github.com/fernet/spec, generate.json).
KEY = base64.urlsafe_b64decode("cw_0x689RpI-jtRR7oE8h_eQsKImvJapLeSbXpwF4e4=")
TOKEN = b"gAAAAAAdwJ6wAAECAwQFBgcICQoLDA0ODy021cpGVWKZ_eEwCGM4BLLF_5CV9dOPmrhuVUPgJobwOz7JcbmrR64jVmpU4IwqDA=="


@pytest.fixture
def place(tmp_path):
    return tmp_path / "data" / "library_logins", tmp_path / "data" / "sign_ins.key"


def test_the_form_is_the_published_one():
    assert sealed.seal(b"hello", KEY, now=499162800, iv=bytes(range(16))) == TOKEN
    assert sealed.unseal(TOKEN, KEY) == b"hello"
    assert sealed.seal(b"hello", KEY) != sealed.seal(b"hello", KEY)


@pytest.mark.parametrize("at", [0, 5, 15, 40, 70])
def test_nothing_that_was_changed_is_read(at):
    raw = bytearray(base64.urlsafe_b64decode(TOKEN))
    raw[at] ^= 1
    with pytest.raises(ValueError):
        sealed.unseal(base64.urlsafe_b64encode(bytes(raw)), KEY)
    with pytest.raises(ValueError):
        sealed.unseal(TOKEN[:20], KEY)


def test_neither_the_password_nor_anything_else_can_be_read_off_the_disk(place):
    library.FolderLogins(Sealed(*place)).keep("//NAS/music", Login.of("listener", "correct horse"), "HH")
    written = b"".join(path.read_bytes() for path in place)
    for plain in (b"listener", b"correct horse", b"NAS", b"music", Login.of("", "correct horse").secret.hex().encode()):
        assert plain not in written and plain not in base64.urlsafe_b64decode(place[0].read_bytes())
    assert [stat.S_IMODE(path.stat().st_mode) for path in place] == [0o600, 0o600]
    # Nor is the password in what is encrypted, only what NTLM makes of it.
    row = json.loads(Sealed(*place).read())[0]
    assert set(row) == {"folder", "username", "secret", "systems", "since"} and "horse" not in str(row)


def test_it_opens_after_a_restart_and_not_on_another_computer(place, monkeypatch):
    Sealed(*place).write(b"logins")
    assert Sealed(*place).read() == b"logins"
    monkeypatch.setattr(sealed, "this_computer", lambda: b"another")
    assert Sealed(*place).read() is None


def test_a_backup_without_the_key_opens_nothing_and_harms_nothing(place):
    Sealed(*place).write(b"logins")
    place[1].unlink()
    assert Sealed(*place).read() is None and not place[1].exists()
    assert not library.FolderLogins(Sealed(*place))
    Sealed(*place).write(b"new logins")
    assert Sealed(*place).read() == b"new logins"


def test_a_key_of_the_owners_own_goes_where_they_take_it(place, tmp_path, monkeypatch):
    secret = tmp_path / "secret"
    secret.write_text("words of my own\n")
    Sealed(place[0], secret, given=True).write(b"logins")
    monkeypatch.setattr(sealed, "this_computer", lambda: b"another")
    assert Sealed(place[0], secret, given=True).read() == b"logins" and not place[1].exists()


def test_with_nowhere_for_a_key_nothing_is_written(place, tmp_path):
    (tmp_path / "file").write_text("in the way")
    kept = library.FolderLogins(Sealed(place[0], tmp_path / "file" / "key", given=True))
    kept.keep("//NAS/music", Login.of("listener", "correct horse"), "HH")
    assert kept.get("//NAS/music") and not place[0].exists()
