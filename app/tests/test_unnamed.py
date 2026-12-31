"""A service is not told which system asks, nor from what address the page asks, unless it insists.

A speaker's serial number and its household's id never change, so by either one
a service that wants no login can still tell one listener from another.
"""

import asyncio
import re
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import Response

from backend import main
from backend.sonos.contentsvc import ContentService
from backend.sonos.smapi import SmapiClient, SmapiError

APP = Path(__file__).resolve().parents[1]
SERIAL, HOME = "C4-38-75-00-00-A7:6", "Sonos_home"
ENDPOINT = "https://svc.example/smapi"
ANSWER = "<Envelope><Body><getMetadataResult><index>0</index><count>0</count><total>0</total></getMetadataResult></Body></Envelope>"


def _fault(code, detail=""):
    return 500, f"<Envelope><Body><Fault><faultcode>{code}</faultcode><faultstring>{detail}</faultstring></Fault></Body></Envelope>"


class _Service:
    """A service as Sonora's session finds it: ``says(asked)`` gives each answer, ``asked`` having what was sent."""

    def __init__(self, says):
        self.says, self.asked = says, []

    def post(self, url, *, data, headers, timeout):
        return self._answer(data.decode("utf-8"))

    def get(self, url, *, headers, timeout):
        return self._answer(headers)

    def _answer(self, asked):
        self.asked.append(asked)
        said = self.says(asked)
        return _Reply(*said) if isinstance(said, tuple) else _Reply(200, said)

    @property
    def named(self):
        """For each request, whether it said which speaker asked."""
        return [SERIAL in str(asked) for asked in self.asked]


class _Reply:
    def __init__(self, status, said):
        self.status, self.said = status, said

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        return False

    async def text(self):
        return str(self.said)

    async def json(self, content_type=None):
        return self.said


def _browse(client, item="root", token=""):
    return asyncio.run(client.get_metadata(endpoint=ENDPOINT, service_name="Svc", item_id=item, household_id=HOME,
                                           token=token, key="k" if token else "", device_id=SERIAL))


def _about(client):
    return asyncio.run(client.get_media_metadata(endpoint=ENDPOINT, service_name="Svc", item_id="s1", household_id=HOME, device_id=SERIAL))


def _song(client):
    return asyncio.run(client.get_media_uri(endpoint=ENDPOINT, service_name="Svc", item_id="s1", household_id=HOME, device_id=SERIAL))


def _search(client):
    return asyncio.run(client.search(endpoint=ENDPOINT, service_name="Svc", category_id="tracks", term="love", household_id=HOME, device_id=SERIAL))


def test_a_service_is_asked_without_saying_who_asks():
    service = _Service(lambda asked: ANSWER)
    client = SmapiClient(service)
    _browse(client)
    assert len(service.asked) == 1
    assert "deviceId" not in service.asked[0] and HOME not in service.asked[0]


def test_a_login_goes_with_the_household_it_was_made_for():
    """Services are told by Sonos to check the one against the other; the speaker is still nobody's concern."""
    service = _Service(lambda asked: ANSWER)
    _browse(SmapiClient(service), token="tok")
    assert "<token>tok</token>" in service.asked[0] and f"<householdId>{HOME}</householdId>" in service.asked[0]
    assert service.named == [False]


def test_a_service_that_will_not_have_it_is_told_and_is_told_from_then_on():
    """AccuRadio's server fails for want of the field, whatever it is asked."""
    service = _Service(lambda asked: ANSWER if SERIAL in asked else _fault("Server.TypeError", "takes exactly 6 arguments"))
    client = SmapiClient(service)
    _browse(client)
    assert service.named == [False, True]
    _browse(client, "genre")
    # Nor does it have to refuse every other kind of request first.
    _about(client)
    assert service.named == [False, True, True, True]


def test_a_song_may_be_given_out_to_anybody_by_a_service_that_opens_to_none():
    """AccuRadio's stations play on without the serial, whose songs it will not describe without."""
    service = _Service(lambda asked: ANSWER if SERIAL in asked or "getMediaURI" in asked else _fault("Server.TypeError"))
    client = SmapiClient(service)
    _song(client)
    _about(client)                             # refused, so its root is asked for, which is refused as well
    assert service.named == [False, False, False, True, True]
    _about(client)
    assert service.named[5:] == [True]


def test_a_service_may_open_to_anybody_and_still_ask_whom_a_song_is_for():
    service = _Service(lambda asked: ANSWER if SERIAL in asked or "getMetadata" in asked else _fault("Client.LoginUnauthorized"))
    client = SmapiClient(service)
    _browse(client), _song(client)
    assert service.named == [False, False, True]
    _song(client), _browse(client)
    assert service.named[3:] == [True, False]


@pytest.mark.parametrize("opened", [True, False])
def test_a_service_that_opens_is_not_told_for_refusing_something_else(opened):
    """Sonos Radio and Radio Paradise refuse a song's details whoever asks, and several services have no search."""
    service = _Service(lambda asked: ANSWER if "getMetadata" in asked else _fault("InternalServerError", "ValidationException"))
    client = SmapiClient(service)
    if opened:
        _browse(client)
    for ask in (_about, _about, _search):
        with pytest.raises(SmapiError, match="ValidationException"):
            ask(client)
    # Not opened yet, it was opened once, to see.
    assert service.named == [False] * 4


def test_an_ordinary_refusal_is_taken_as_one():
    said = [ANSWER, _fault("Client.ItemNotFound"), _fault("Server.Unknown"), ANSWER]
    service = _Service(lambda asked: said.pop(0))
    client = SmapiClient(service)
    _browse(client)
    for fault in ("ItemNotFound", "Unknown"):
        with pytest.raises(SmapiError, match=fault):
            _browse(client, "gone")
    _browse(client)
    assert service.named == [False] * 4


def test_a_login_run_out_is_not_looked_into_for_a_songs_details():
    service = _Service(lambda asked: _fault("Client.AuthTokenExpired"))
    with pytest.raises(SmapiError):
        asyncio.run(SmapiClient(service)._ask(ENDPOINT, "Svc", "getMediaMetadata", "", device_id=SERIAL, household_id=HOME, token="t"))
    assert service.named == [False]


@pytest.mark.parametrize("status", [403, 429, 502, 503, 504])
def test_a_service_that_read_nothing_is_not_asked_twice(status):
    """It is down or busy, or its front door lets only speakers in (YouTube Music's bare 403)."""
    service = _Service(lambda asked: (status, "<html>no</html>"))
    with pytest.raises(SmapiError):
        _browse(SmapiClient(service))
    assert service.named == [False]


def test_a_new_login_is_used_as_it_comes():
    """The fault that hands one over has understood who asked."""
    fresh = (500, "<Envelope><Body><Fault><faultcode>Client.TokenRefreshRequired</faultcode><detail><refreshAuthTokenResult>"
                  "<authToken>new</authToken><privateKey>k2</privateKey></refreshAuthTokenResult></detail></Fault></Body></Envelope>")
    service = _Service(lambda asked: ANSWER if "<token>new</token>" in asked else fresh)
    client, kept = SmapiClient(service), []
    client.on_token_refresh = lambda *login: kept.append(login)
    _browse(client, token="old")
    assert service.named == [False, False] and kept == [(HOME, "old", "new", "k2")]


def test_signing_in_and_changing_something_say_who_asks_as_before():
    service = _Service(lambda asked: "<Envelope><Body><rateItemResult/></Body></Envelope>")
    client = SmapiClient(service)
    common = {"endpoint": ENDPOINT, "service_name": "Svc", "household_id": HOME, "device_id": SERIAL}
    asyncio.run(client.get_app_link(**common))
    asyncio.run(client.rate_item(item_id="s1", rating=1, token="tok", key="k", **common))
    assert service.named == [True, True]


def test_a_services_home_page_is_asked_for_the_same_way():
    """Amazon Music's answers 401 without the serial. Others open without it."""
    page = {"views": [], "total": 0}
    home = lambda svc, at: asyncio.run(svc.home(endpoint=at, service_name="Svc", token="tok", device_id=SERIAL, household_id=HOME))
    strict = _Service(lambda asked: page if "X-Sonos-Device-Id" in asked else (401, "who?"))
    svc = ContentService(strict)
    home(svc, ENDPOINT), home(svc, ENDPOINT)
    assert strict.named == [False, True, True]
    assert all(asked["Authorization"] == "Bearer tok" for asked in strict.asked)
    easy = _Service(lambda asked: page)
    home(ContentService(easy), ENDPOINT)
    assert easy.named == [False] and HOME not in str(easy.asked)


def test_no_other_site_is_told_where_the_page_is_open():
    """Streams, pictures, and links go to other hosts, and the address Sonora is open at may name it."""
    async def answer(_request):
        return Response("", media_type="text/html")

    for path in ("/", "/assets/index.css", "/api/state", "/api/art"):
        request = SimpleNamespace(headers={}, url=SimpleNamespace(path=path))
        assert asyncio.run(main.inert_headers(request, answer)).headers["Referrer-Policy"] == "same-origin", path


def test_a_frame_of_another_site_says_so_for_itself():
    """YouTube's player will not play for a page that does not say where it is."""
    frames = [(path.name, tag) for where in ("themes", "frontend/src") for path in (APP / where).rglob("*.jsx")
              for tag in re.findall(r"<iframe\b.*?/>", path.read_text(encoding="utf-8"), re.S)]
    others = [(name, tag) for name, tag in frames if "src={withBase(" not in tag]       # Sonora's own pages
    assert others
    assert [name for name, tag in others if "referrerPolicy=" not in tag] == []
