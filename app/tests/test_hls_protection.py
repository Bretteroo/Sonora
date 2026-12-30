"""Which HLS streams a browser cannot open, and which the service gives the key to.

A stream locked to the service's own players plays as silence in the page, so
the browser room says it cannot play it instead. Apple Music's live radio is
FairPlay (2026-11-02), and its key sits in the variant playlist, not the
master. Mixcloud names its AES key by a path (measured 2026-09-10), which it
trades for the key when asked as a speaker asks (2026-12-30).
"""

import asyncio
from types import SimpleNamespace

import pytest

from backend import main
from backend.sonos.localplay import hls_first_variant, hls_is_protected, hls_lock
from backend.sonos.smapi import SmapiClient, SmapiError

FAIRPLAY = (
    "#EXTM3U\n#EXT-X-VERSION:5\n"
    '#EXT-X-KEY:KEYFORMATVERSIONS="1",METHOD=SAMPLE-AES,URI="skd://linear/F8C8?e=radioEvent",'
    'IV=0x07375c8244adcb275ee947a1bf925dc4,KEYFORMAT="com.apple.streamingkeydelivery"\n'
    "#EXTINF:15.99998,\nsegment_1_2820086.aac\n"
)
MASTER = (
    "#EXTM3U\n#EXT-X-VERSION:6\n"
    '#EXT-X-STREAM-INF:CODECS="mp4a.40.2",BANDWIDTH=281600\n'
    "https://liveradio.example.invalid/ts/index_1.m3u8\n"
    '#EXT-X-STREAM-INF:CODECS="mp4a.40.5",BANDWIDTH=70400\n'
    "index_2.m3u8\n"
)


def test_a_fairplay_key_is_locked():
    assert hls_is_protected(FAIRPLAY)


def test_any_drm_key_format_is_locked():
    widevine = ('#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI="data:text/plain;base64,AAAA",'
                'KEYFORMAT="urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"\n')
    assert hls_is_protected(widevine)


def test_a_key_a_browser_can_fetch_is_not_locked():
    plain = '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="https://keys.example.invalid/k1"\n'
    assert not hls_is_protected(plain)
    named = ('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="https://keys.example.invalid/k1",'
             'KEYFORMAT="identity"\n')
    assert not hls_is_protected(named)


def test_mixclouds_path_for_a_key_is_still_locked():
    assert hls_is_protected('#EXT-X-KEY:METHOD=AES-128,URI="data:text/plain,/secure/hls_aes128/abc"\n')


def test_no_key_is_not_locked():
    assert not hls_is_protected("#EXTM3U\n#EXTINF:10,\nseg1.aac\n")
    assert not hls_is_protected(MASTER)


def test_the_first_variant_of_a_master():
    assert hls_first_variant(MASTER, "https://x.invalid/gl/1/index.m3u8") == \
        "https://liveradio.example.invalid/ts/index_1.m3u8"
    relative = MASTER.replace("https://liveradio.example.invalid/ts/index_1.m3u8", "ts/a.m3u8")
    assert hls_first_variant(relative, "https://x.invalid/gl/1/index.m3u8") == "https://x.invalid/gl/1/ts/a.m3u8"
    assert hls_first_variant(FAIRPLAY, "https://x.invalid/") == ""


PATH = "data:text/plain,/secure/hls_aes128/abc"
SHOW = f"""#EXTM3U
#EXT-X-MEDIA-SEQUENCE:1
#EXT-X-KEY:METHOD=AES-128,URI="{PATH}"
#EXTINF:10,
https://sound.example/1.ts
#EXTINF:10,
2.ts
#EXT-X-ENDLIST
"""


def test_the_lock_is_what_the_service_is_asked_with():
    assert hls_lock(SHOW) == PATH
    assert hls_lock(FAIRPLAY) == ""                      # no asking opens a DRM system's
    assert hls_lock(MASTER) is None
    assert hls_lock('#EXT-X-KEY:METHOD=SAMPLE-AES,URI="data:text/plain,/secure/abc"\n') == ""


def test_a_key_beside_the_manifest_is_no_lock():
    assert hls_lock('#EXT-X-KEY:METHOD=AES-128,URI="keys/1.bin"\n') is None
    assert hls_lock('#EXT-X-KEY:METHOD=AES-128,URI="/keys/1.bin"\n') is None


KEY = bytes(range(16))


@pytest.mark.parametrize("said, given", [
    (f'<contentKey type="AES-ECB">{KEY.hex()}</contentKey>', KEY),                              # Mixcloud's, 2026-12-30
    (f'<contentKey><uri>x</uri><contentKey type="AES-CBC">{KEY.hex()}:{"0" * 32}</contentKey></contentKey>', KEY),
    (f'<deviceSessionKey type="AES-ECB">00ff</deviceSessionKey><contentKey type="AES-CBC">{KEY.hex()}</contentKey>', None),
    ("<contentKey>not hexadecimal</contentKey>", None),
    ("<contentKey>00ff</contentKey>", None),
    ("", None),
])
def test_a_key_is_taken_only_where_it_is_given_in_the_clear(said, given):
    """One sealed for the speaker that asks (``deviceSessionKey``) is of no use to anybody else."""
    client, asked = SmapiClient(None), []

    async def call(_endpoint, _service, action, body, **_):
        asked.append((action, body))
        return f"<s:Envelope xmlns:s='s'><s:Body><getContentKeyResponse>{said}</getContentKeyResponse></s:Body></s:Envelope>"
    client._call = call
    assert asyncio.run(client.get_content_key(endpoint="e", service_name="Example", item_id="show&1", uri=PATH)) == given
    assert asked == [("getContentKey", f"<id>show&amp;1</id><uri>{PATH}</uri>")]


class _Reply:
    status, headers = 200, {"Content-Type": "application/vnd.apple.mpegurl"}

    def __init__(self, url, body):
        self.url, self.body = url, body.encode()
        self.content = self

    async def read(self, _most=-1):
        return self.body

    async def iter_chunked(self, _size):
        yield self.body

    def release(self):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        return False

    def __await__(self):
        async def me():
            return self
        return me().__await__()


@pytest.fixture
def show(monkeypatch):
    """A show of an encrypted service, played to a page: ``play(gives)`` with what the service answers for the key."""
    asked = []

    def play(gives):
        async def content_key(*, item_id, uri, **_):
            asked.append((item_id, uri))
            if isinstance(gives, Exception):
                raise gives
            return gives
        monkeypatch.setattr(main, "controller", lambda: SimpleNamespace(smapi=SimpleNamespace(get_content_key=content_key)))
        monkeypatch.setattr(main.fetchguard, "safe_to_fetch", lambda url: True)
        master = MASTER.replace("https://liveradio.example.invalid/ts/index_1.m3u8", "https://sound.example/show.m3u8")
        pages = {"https://sound.example/master.m3u8": master, "https://sound.example/show.m3u8": SHOW}
        monkeypatch.setitem(main.state, "outward", SimpleNamespace(get=lambda url, **_: _Reply(url, pages[url])))
        return asyncio.run(main._for_page({"url": "https://sound.example/master.m3u8", "reason": "", "service": "Example",
                                           "unlock": main._key_asker("show:1", {})}))
    return SimpleNamespace(play=play, asked=asked)


def _served(answer, path=""):
    """What the page gets from an address of Sonora's: the manifest, or a part it names."""
    key = answer["url"].rsplit("/", 1)[1]
    request = SimpleNamespace(headers={}, url=SimpleNamespace(path=f"/api/stream/audio/{key}{'/piece' if path else ''}"))
    if not path:
        return asyncio.run(main.stream_audio(key, request)).body
    from urllib.parse import parse_qs
    part = {name: value[0] for name, value in parse_qs(path.partition("?")[2]).items()}
    return asyncio.run(main.stream_piece(key, part["u"], part["s"], request)).body


def test_a_show_whose_key_the_service_gives_plays(show):
    answer = show.play(KEY)
    assert answer["url"].startswith("/api/stream/audio/") and answer["hls"] is True and answer["reason"] == ""
    assert not {"keys", "unlock", "headers"} & set(answer)         # none of it is the page's to know
    assert show.asked == [("show:1", PATH)]
    # The master names the variant beside itself, and that the key, each by an address that holds
    # under whatever path the page is served at.
    ticket = answer["url"].rsplit("/", 1)[1]
    variant = next(line for line in _served(answer).decode().splitlines() if line and not line.startswith("#"))
    assert variant.startswith(f"{ticket}/piece?")
    text = _served(answer, variant).decode()
    named = text.partition('URI="')[2].partition('"')[0]
    assert named.startswith("piece?") and "secure" in named and "https://sound.example" not in text
    assert _served(answer, named) == KEY
    assert len(show.asked) == 1                                    # it was asked for once


@pytest.mark.parametrize("gives", [None, SmapiError("Example", "Client.LoginUnauthorized", "")])
def test_one_whose_key_it_keeps_says_so(show, gives):
    answer = show.play(gives)
    assert (answer["url"], answer["reason"]) == ("", "protected") and not {"keys", "unlock"} & set(answer)
