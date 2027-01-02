"""The sign-ins to music services and to Sonos are kept encrypted, and those an
earlier Sonora kept in plain files are taken over and encrypted in turn."""

import asyncio
import base64
import json
import stat
from http.cookies import SimpleCookie

import aiohttp
import pytest
from yarl import URL

from backend.sonos import cloud as module
from backend.sonos import sealed
from backend.sonos.cloud import APP, SonosCloud
from backend.sonos.controller import SonosController

PLAY = URL(APP)


@pytest.fixture
def data(tmp_path, monkeypatch):
    monkeypatch.setattr(module.settings, "data_dir", tmp_path)
    monkeypatch.setattr(module.settings, "key_given", "")
    return tmp_path


def on_disk(folder) -> bytes:
    """Everything in the folder, with the encrypted files opened as far as anyone can."""
    found = b""
    for path in folder.iterdir():
        found += path.read_bytes()
        if path.suffix != ".key" and path.read_bytes()[:5] == b"gAAAA":
            found += base64.urlsafe_b64decode(path.read_bytes())
    return found


# --- music services -------------------------------------------------------------------------

def services(data):
    ctl = SonosController.__new__(SonosController)
    ctl.service_tokens, ctl._token_file = {}, sealed.Sealed.of(module.settings, "service_tokens")
    ctl._load_service_tokens()
    return ctl


TOKENS = [{"household": "HH", "sid": 188, "account": "2", "token": "a secret token", "key": "its key",
           "standalone": True, "seen_accounts": ["1"], "system_udn": "SA_1"}]


def test_a_services_login_is_kept_encrypted(data):
    ctl = services(data)
    ctl.service_tokens["HH", 188, "2"] = {k: v for k, v in TOKENS[0].items() if k not in ("household", "sid", "account")}
    ctl._persist_tokens()
    assert services(data).service_tokens == ctl.service_tokens
    assert b"secret token" not in on_disk(data) and b"its key" not in on_disk(data)
    assert {path.name for path in data.iterdir()} == {"service_tokens", "sign_ins.key"}
    assert {stat.S_IMODE(path.stat().st_mode) for path in data.iterdir()} == {0o600}


def test_those_kept_before_are_taken_over_and_the_plain_file_goes(data):
    (data / "service_tokens.json").write_text(json.dumps(TOKENS))
    first = services(data)
    assert first.service_tokens["HH", 188, "2"]["token"] == "a secret token"
    assert not (data / "service_tokens.json").exists() and b"secret token" not in on_disk(data)
    assert services(data).service_tokens == first.service_tokens


def test_someone_who_went_back_to_an_older_sonora_keeps_both(data):
    """That one could not read the encrypted file, and started a plain one."""
    other = {**TOKENS[0], "sid": 9, "token": "another service's"}
    (data / "service_tokens.json").write_text(json.dumps([*TOKENS, other]))
    services(data)
    (data / "service_tokens.json").write_text(json.dumps([{**TOKENS[0], "token": "a newer one"}]))
    for _ in range(2):
        held = services(data).service_tokens
        assert (held["HH", 188, "2"]["token"], held["HH", 9, "2"]["token"]) == ("a newer one", "another service's")
    assert not (data / "service_tokens.json").exists()
    # One that makes no sense takes nothing away.
    (data / "service_tokens.json").write_text("{half a file")
    assert len(services(data).service_tokens) == 2


def test_a_computer_that_gets_its_id_later_still_opens_them(data, monkeypatch):
    monkeypatch.setattr(sealed, "this_computer", lambda: b"")
    (data / "service_tokens.json").write_text(json.dumps(TOKENS))
    held = services(data).service_tokens
    monkeypatch.setattr(sealed, "this_computer", lambda: b"an id")
    assert services(data).service_tokens == held
    # And from then on only with it.
    monkeypatch.setattr(sealed, "this_computer", lambda: b"")
    assert services(data).service_tokens == {}


def test_a_burst_of_renewals_is_written_once_or_twice_and_holds_nothing_up(data, monkeypatch):
    ctl, written = services(data), []
    write = ctl._token_file.write
    monkeypatch.setattr(ctl._token_file, "write", lambda rows: (written.append(rows), write(rows)))

    async def go():
        for n in range(8):
            ctl.service_tokens["HH", n, ""] = {"token": f"token {n}", "key": "k"}
            ctl._persist_tokens()
        assert not written
        await asyncio.sleep(0)
        ctl.service_tokens["HH", 8, ""] = {"token": "token 8", "key": "k"}      # while that is written
        ctl._persist_tokens()
        await ctl._token_writer
    asyncio.run(go())
    assert len(written) <= 2 and len(services(data).service_tokens) == 9


def test_on_another_computer_they_are_asked_for_again(data, monkeypatch):
    (data / "service_tokens.json").write_text(json.dumps(TOKENS))
    services(data)
    monkeypatch.setattr(sealed, "this_computer", lambda: b"another")
    assert services(data).service_tokens == {}


# --- the Sonos account ----------------------------------------------------------------------

def jar() -> aiohttp.CookieJar:
    """Cookies as the web app sets them: bound to the host or to all of sonos.com, with an end and without."""
    held = aiohttp.CookieJar()
    for said, where in (("__Secure-next-auth.session-token.0=the-session; Path=/; Expires=Thu, 01 Jan 2099 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax", PLAY),
                        ("next-auth.csrf=a%7Cb; Path=/api; Secure", PLAY),
                        ('odd="two words; and more"; Domain=.sonos.com; Path=/', URL("https://login.sonos.com/"))):
        held.update_cookies(SimpleCookie(said), where)
    return held


def sent(held) -> dict:
    return {str(where): {name: cookie.value for name, cookie in held.filter_cookies(where).items()}
            for where in (PLAY, PLAY / "api/auth/session", URL("https://login.sonos.com/api"), URL("https://example.com/"))}


def test_the_session_is_kept_encrypted_and_comes_back_as_it_was(data):
    async def go():
        cloud, held = SonosCloud(), jar()
        cloud._write(held, {"email": "someone@example.com", "user_id": "00u1"})
        back, whose = SonosCloud()._stored()
        return sent(held), sent(back), whose
    before, after, whose = asyncio.run(go())
    assert before == after and before[str(PLAY)]["__Secure-next-auth.session-token.0"] == "the-session"
    assert whose == {"email": "someone@example.com", "user_id": "00u1"}
    for plain in (b"the-session", b"someone@example.com", b"next-auth"):
        assert plain not in on_disk(data)
    assert {path.name for path in data.iterdir()} == {"cloud_session", "sign_ins.key"}


def test_a_session_kept_before_is_taken_over_and_the_plain_files_go(data):
    async def go():
        held = jar()
        held.save(data / "cloud_session.cookies")
        (data / "cloud_session.json").write_text(json.dumps({"email": "someone@example.com", "user_id": "00u1"}))
        back, whose = SonosCloud()._stored()
        again, _ = SonosCloud()._stored()
        return sent(held), sent(back), sent(again), whose["email"]
    before, taken, again, email = asyncio.run(go())
    assert before == taken == again and email == "someone@example.com"
    assert {path.name for path in data.iterdir()} == {"cloud_session", "sign_ins.key"} and b"the-session" not in on_disk(data)


def test_a_session_nobody_can_read_is_no_session_and_no_failure(data, monkeypatch):
    async def go():
        SonosCloud()._write(jar(), {"email": "someone@example.com", "user_id": "00u1"})
        monkeypatch.setattr(sealed, "this_computer", lambda: b"another")
        elsewhere = await SonosCloud().restore()
        (data / "cloud_session.cookies").write_bytes(b"neither JSON nor a pickle")
        return elsewhere, await SonosCloud().restore()
    assert asyncio.run(go()) == (False, False)


def test_signing_out_leaves_nothing(data):
    async def go():
        cloud = SonosCloud()
        cloud._write(jar(), {"email": "someone@example.com", "user_id": "00u1"})
        await cloud.sign_out()
    asyncio.run(go())
    assert {path.name for path in data.iterdir()} == {"sign_ins.key"}
