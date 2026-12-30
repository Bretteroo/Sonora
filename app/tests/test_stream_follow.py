"""A station listed as mirrors, each an HLS manifest, is played as HLS.

Sonos Radio's BBC stations answer getMediaURI with an M3U of four mirrors,
each a redirect to an HLS manifest. Sonora handed the list to the page as
plain audio, and "This browser" showed the art and played nothing:
Firefox has no HLS of its own, so the page has to be told.
"""

import asyncio
from types import SimpleNamespace

import backend.main as main

MIRRORS = "#EXTM3U\nhttps://a.example/one\nhttps://b.example/two\n"
MANIFEST = ("#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=96000\n"
            "https://c.example/radio.m3u8\n")


class _Answer:
    status = 200

    def __init__(self, url, kind, body, **headers):
        self.url, self._body = url, body.encode()
        self.headers = {"Content-Type": kind, **{k.replace("_", "-"): v for k, v in headers.items()}}
        self.content = SimpleNamespace(read=self._read)

    async def _read(self, n):
        return self._body[:n]

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False


class _Session:
    def __init__(self, pages):
        self.pages = pages

    def get(self, url, **kw):
        kind, body, *more = self.pages[url]
        return _Answer(url, kind, body, **(more[0] if more else {}))


def _follow(monkeypatch, pages, url):
    monkeypatch.setitem(main.state, "outward", _Session(pages))
    monkeypatch.setattr(main.fetchguard, "safe_to_fetch", lambda url: True)
    return asyncio.run(main._followed(url))


def test_mirrors_that_are_hls_are_played_as_hls(monkeypatch):
    pages = {"https://x.example/tune": ("audio/x-mpegurl", MIRRORS),
             "https://a.example/one": ("application/x-mpegurl", MANIFEST)}
    found = _follow(monkeypatch, pages, "https://x.example/tune")
    assert found == {"url": "https://a.example/one", "reason": "", "hls": True}


def test_mirrors_of_plain_audio_are_still_a_list(monkeypatch):
    pages = {"https://x.example/tune": ("audio/x-mpegurl", MIRRORS),
             "https://a.example/one": ("audio/mpeg", "ID3")}
    found = _follow(monkeypatch, pages, "https://x.example/tune")
    assert found["urls"] == ["https://a.example/one", "https://b.example/two"]
    assert not found.get("hls")


class _Asked(_Session):
    """Keeps the headers each address was asked for with."""

    def __init__(self, pages):
        super().__init__(pages)
        self.asked = {}

    def get(self, url, headers=None, **kw):
        self.asked[url] = dict(headers or {})
        return super().get(url)


def _for_page(monkeypatch, pages, answer):
    outward = _Asked(pages)
    monkeypatch.setitem(main.state, "outward", outward)
    monkeypatch.setattr(main.fetchguard, "safe_to_fetch", lambda url: True)
    return asyncio.run(main._for_page(answer)), outward.asked


def _behind(address):
    """The ticket behind one of Sonora's own addresses."""
    assert address.startswith("/api/stream/audio/")
    return main._STREAM_TICKETS[address.rsplit("/", 1)[1]]


def test_a_list_from_a_service_that_wants_headers_is_opened_too(monkeypatch):
    """TuneIn on S2 names its list with a header to fetch it by; the list went to the page as if it were the sound."""
    pages = {"https://x.example/tune": ("audio/x-mpegurl", "https://a.example/live\n"),
             "https://a.example/live": ("audio/mpeg", "ID3")}
    answer, asked = _for_page(monkeypatch, pages, {"url": "https://x.example/tune", "reason": "",
                                                   "headers": {"Authorization": "login"}, "service": "Radio"})
    assert (answer["url"], answer["host"], answer["service"]) == ("https://a.example/live", "a.example", "Radio")
    assert asked["https://x.example/tune"]["Authorization"] == "login"
    # The login is the service's alone: the station's own host is not shown it.
    assert "Authorization" not in asked["https://a.example/live"]
    assert "headers" not in answer


def test_a_stream_that_wants_headers_comes_through_sonora_with_them(monkeypatch):
    pages = {"https://x.example/song": ("audio/mpeg", "ID3")}
    answer, asked = _for_page(monkeypatch, pages, {"url": "https://x.example/song", "reason": "",
                                                   "headers": {"Authorization": "login"}})
    assert _behind(answer["url"])["headers"] == {"Authorization": "login"}
    assert (answer["upstream"], "headers" in answer) == ("https://x.example/song", False)
    # So does one its list names at the service's own host, and one that is chopped into pieces.
    pages["https://x.example/tune"] = ("audio/x-mpegurl", "https://x.example/song\n")
    answer, _ = _for_page(monkeypatch, pages, {"url": "https://x.example/tune", "reason": "",
                                               "headers": {"Authorization": "login"}})
    assert _behind(answer["url"]) | {"at": 0} == {"url": "https://x.example/song", "at": 0, "icy": False, "hls": False,
                                                  "headers": {"Authorization": "login"}}
    pages["https://x.example/song"] = ("application/x-mpegurl", MANIFEST)
    pages["https://c.example/radio.m3u8"] = ("application/x-mpegurl", "#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:6,\nid.ts\n")
    answer, asked = _for_page(monkeypatch, pages, {"url": "https://x.example/song", "reason": "",
                                                   "headers": {"Authorization": "login"}})
    assert (answer["hls"], _behind(answer["url"])["hls"]) == (True, True)
    assert "Authorization" not in asked["https://c.example/radio.m3u8"]


def test_each_of_a_services_mirrors_gets_what_it_wants(monkeypatch):
    pages = {"https://x.example/tune": ("audio/x-mpegurl", "https://x.example/one\nhttps://b.example/two\n"),
             "https://x.example/one": ("audio/mpeg", "ID3")}
    answer, _ = _for_page(monkeypatch, pages, {"url": "https://x.example/tune", "reason": "",
                                               "headers": {"Authorization": "login"}})
    assert answer["urls"][0] == answer["url"]
    assert [(t["url"], t["headers"]) for t in map(_behind, answer["urls"])] == [
        ("https://x.example/one", {"Authorization": "login"}), ("https://b.example/two", {})]


def test_the_pieces_of_a_stream_are_fetched_with_what_its_service_wants(monkeypatch):
    asked = {}

    class _Whole:
        async def get(self, url, headers=None, **kw):
            asked[url] = headers
            return SimpleNamespace(status=404, release=lambda: None)

    monkeypatch.setitem(main.state, "outward", _Whole())
    monkeypatch.setattr(main.fetchguard, "safe_to_fetch", lambda url: True)
    key = main._issue_stream_ticket("https://x.example/live.m3u8", {"Authorization": "login"})
    for piece in ("https://x.example/1.ts", "https://cdn.example/2.ts"):
        try:
            asyncio.run(main._hls_part(key, piece, SimpleNamespace(headers={})))
        except main.HTTPException:
            pass
    assert asked == {"https://x.example/1.ts": {"Authorization": "login"}, "https://cdn.example/2.ts": {}}


TITLES = {"icy_metaint": "16000"}


def test_a_station_of_several_addresses_keeps_its_song_titles(monkeypatch):
    """KEXP's list names two addresses, and its titles were dropped with the look at the first."""
    pages = {"https://x.example/tune": ("audio/x-mpegurl", MIRRORS),
             "https://a.example/one": ("audio/aac", "", TITLES)}
    answer, asked = _for_page(monkeypatch, pages, {"url": "https://x.example/tune", "reason": ""})
    # The page may end up on either, so each comes through Sonora, asked for its titles.
    assert answer["urls"][0] == answer["url"]
    assert [(t["url"], t["headers"], t["icy"]) for t in map(_behind, answer["urls"])] == [
        ("https://a.example/one", {"Icy-MetaData": "1"}, True), ("https://b.example/two", {"Icy-MetaData": "1"}, True)]
    assert "https://b.example/two" not in asked


def test_a_list_named_by_a_list_is_opened(monkeypatch):
    """TuneIn's SomaFM stations name three .pls files, and the page was handed those as sound."""
    pages = {"https://x.example/tune": ("audio/x-mpegurl", "https://a.example/1.pls\nhttps://a.example/2.pls\n"),
             "https://a.example/1.pls": ("audio/x-scpls", "[playlist]\nFile1=https://ice1.example/s\nFile2=https://ice2.example/s\n"),
             "https://ice1.example/s": ("audio/mpeg", "", TITLES)}
    found = _follow(monkeypatch, pages, "https://x.example/tune")
    assert found == {"url": "https://ice1.example/s", "reason": "", "icy": True,
                     "urls": ["https://ice1.example/s", "https://ice2.example/s"]}


def test_a_list_further_down_is_left_out(monkeypatch):
    pages = {"https://x.example/tune": ("audio/x-mpegurl", "https://a.example/s\nhttps://a.example/s.pls\nhttps://b.example/s\n"
                                                           "https://a.example/s.m3u8\n"),
             "https://a.example/s": ("audio/mpeg", "")}
    assert _follow(monkeypatch, pages, "https://x.example/tune")["urls"] == ["https://a.example/s", "https://b.example/s"]


def test_the_station_after_a_greeting_says_how_it_is_played(monkeypatch):
    greeting = ("audio/mpeg", "ID3", {"Content_Length": "48000"})
    pages = {"https://x.example/tune": ("audio/x-mpegurl", "https://a.example/hello.mp3\nhttps://b.example/live\n"),
             "https://a.example/hello.mp3": greeting, "https://b.example/live": ("audio/mpeg", "", TITLES)}
    found = _follow(monkeypatch, pages, "https://x.example/tune")
    assert found == {"url": "https://a.example/hello.mp3", "reason": "", "icy": True,
                     "urls": ["https://a.example/hello.mp3", "https://b.example/live"]}
    # HLS cannot follow plain sound in the page, so the greeting is what gives way.
    pages["https://b.example/live"] = ("application/x-mpegurl", MANIFEST)
    pages["https://c.example/radio.m3u8"] = ("application/x-mpegurl", "#EXTM3U\n#EXTINF:6,\nid.ts\n")
    assert _follow(monkeypatch, pages, "https://x.example/tune") == {"url": "https://b.example/live", "reason": "", "hls": True}


def test_a_locked_address_gives_way_to_the_next(monkeypatch):
    locked = '#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI="skd://key",KEYFORMAT="com.apple.streamingkeydelivery"\n#EXTINF:6,\na.ts\n'
    pages = {"https://x.example/tune": ("audio/x-mpegurl", MIRRORS), "https://a.example/one": ("application/x-mpegurl", locked),
             "https://b.example/two": ("audio/mpeg", "")}
    assert _follow(monkeypatch, pages, "https://x.example/tune")["url"] == "https://b.example/two"
    pages["https://b.example/two"] = pages["https://a.example/one"]
    assert _follow(monkeypatch, pages, "https://x.example/tune")["reason"] == "protected"
