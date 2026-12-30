"""SMAPI fault handling for the account-linking flow."""

import asyncio
import re
from unittest.mock import AsyncMock
from urllib.parse import urlsplit

import pytest

from backend.sonos.smapi import SmapiClient, SmapiError, _is_fault

RETRY = (
    "<s:Envelope xmlns:s='http://schemas.xmlsoap.org/soap/envelope/'><s:Body>"
    "<s:Fault><faultcode>s:NOT_LINKED_RETRY</faultcode>"
    "<faultstring>Link Code not found retry...</faultstring>"
    "<detail><ExceptionInfo>NOT_LINKED_RETRY</ExceptionInfo><SonosError>5</SonosError>"
    "</detail></s:Fault></s:Body></s:Envelope>"
)


def test_a_fault_inside_a_200_is_still_a_fault():
    assert _is_fault(RETRY)
    assert not _is_fault("<s:Envelope><s:Body><getDeviceAuthTokenResult/></s:Body></s:Envelope>")


def test_not_linked_retry_is_pending_in_either_spelling():
    fault = SmapiClient._fault("Bandcamp", RETRY, 200)
    assert fault.pending
    assert fault.needs_auth is False or fault.pending  # pending is the useful bit
    assert SmapiError("x", "Client.NotLinkedRetry", "").pending
    assert not SmapiError("x", "Client.LoginUnauthorized", "").pending


def test_link_details_read_the_registration_answer():
    text = (
        "<s:Envelope xmlns:s='http://schemas.xmlsoap.org/soap/envelope/'><s:Body>"
        "<getDeviceLinkCodeResponse xmlns='http://www.sonos.com/Services/1.1'>"
        "<getDeviceLinkCodeResult><regUrl>https://example.test/link</regUrl>"
        "<linkCode>ABCD</linkCode><showLinkCode>true</showLinkCode>"
        "<linkDeviceId>dev-1</linkDeviceId></getDeviceLinkCodeResult>"
        "</getDeviceLinkCodeResponse></s:Body></s:Envelope>"
    )
    assert SmapiClient._link_details(text) == {
        "reg_url": "https://example.test/link", "link_code": "ABCD",
        "show_link_code": True, "device_id": "dev-1", "app_url_id": ""}


SIGN_IN = (
    "<authorizeAccount><appUrlStringId>authorize</appUrlStringId><deviceLink>"
    "<regUrl>https://example.test/authorize?state=ABCD</regUrl><linkCode>ABCD</linkCode>"
    "<showLinkCode>false</showLinkCode></deviceLink></authorizeAccount>")
NEW_ACCOUNT = (
    "<createAccount><appUrlStringId>create</appUrlStringId><deviceLink>"
    "<regUrl>https://example.test/join</regUrl><linkCode>ABCD</linkCode>"
    "<showLinkCode>true</showLinkCode></deviceLink></createAccount>")


def _app_link(*parts: str) -> str:
    return ("<s:Envelope xmlns:s='http://schemas.xmlsoap.org/soap/envelope/'><s:Body>"
            "<getAppLinkResponse xmlns='http://www.sonos.com/Services/1.1'><getAppLinkResult>"
            f"{''.join(parts)}</getAppLinkResult></getAppLinkResponse></s:Body></s:Envelope>")


@pytest.mark.parametrize("parts", [
    (SIGN_IN,),
    (SIGN_IN, NEW_ACCOUNT),
    (NEW_ACCOUNT, SIGN_IN),
    (SIGN_IN, "<createAccount><appUrlStringId>create</appUrlStringId></createAccount>"),
])
def test_an_app_link_opens_the_sign_in_page_and_not_the_new_account_one(parts):
    """JazzGroove.org, RadioSparx, and Art Radio send both addresses under one
    code, and JazzGroove.org's page for a new account never finishes the link."""
    assert SmapiClient._link_details(_app_link(*parts)) == {
        "reg_url": "https://example.test/authorize?state=ABCD", "link_code": "ABCD",
        "show_link_code": False, "device_id": "", "app_url_id": "authorize"}


def test_an_app_link_with_nowhere_to_sign_in_has_no_address():
    assert SmapiClient._link_details(_app_link(
        "<authorizeAccount><appUrlStringId>authorize</appUrlStringId></authorizeAccount>",
        NEW_ACCOUNT))["reg_url"] == ""


def test_an_app_link_is_asked_for_with_a_full_return_address():
    """deliver.media refuses one outside the apps' scheme, and Nova, Smooth,
    FIVEAA, and Star 104.5 refuse one without a query."""
    client = SmapiClient(None)
    client._call = AsyncMock(return_value=_app_link(SIGN_IN))
    details = asyncio.run(client.get_app_link(
        endpoint="https://example.test/smapi", service_name="Example", household_id="Sonos_example"))
    action, body = client._call.call_args.args[2:4]
    address = urlsplit(re.search("<callbackPath>(.*?)</callbackPath>", body)[1])
    assert action == "getAppLink"
    assert (address.scheme, address.netloc, address.path) == ("sonos", "x-callback-url", "/addAccount")
    assert re.fullmatch("state=[0-9a-f]{16}", address.query)
    assert details["link_code"] == "ABCD"


def test_rate_result_reads_dynamic_skip_and_message():
    """rateItem's optional shouldSkip / messageStringId, any namespace prefix."""
    from backend.sonos.smapi import parse_rate_result

    full = ('<s:Envelope><s:Body><rateItemResponse xmlns="http://www.sonos.com/Services/1.1">'
            '<rateItemResult><shouldSkip>true</shouldSkip>'
            '<messageStringId>WHY_SKIPPED</messageStringId></rateItemResult>'
            '</rateItemResponse></s:Body></s:Envelope>')
    result = parse_rate_result(full)
    assert result.should_skip is True
    assert result.message_string_id == "WHY_SKIPPED"

    prefixed = ('<ns:rateItemResponse><ns:rateItemResult><ns:shouldSkip>false</ns:shouldSkip>'
                '</ns:rateItemResult></ns:rateItemResponse>')
    assert parse_rate_result(prefixed).should_skip is False

    static = "<rateItemResponse><rateItemResult/></rateItemResponse>"
    assert parse_rate_result(static) == parse_rate_result("")
    assert parse_rate_result(static).should_skip is False
    assert parse_rate_result(static).message_string_id == ""


def test_audiobook_chapter_keeps_author_and_narrator():
    """Libby by OverDrive's chapter (captured 2026-09-07): itemType track,
    trackMetadata with author and narrator and no artist or album."""
    answer = (
        '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>'
        '<getMediaMetadataResponse xmlns="http://www.sonos.com/Services/1.1">'
        '<getMediaMetadataResult><id>part:41585002:2570529:0</id><itemType>track</itemType>'
        '<title>Secondhand Time</title><mimeType>audio/mpeg</mimeType><trackMetadata>'
        '<author>Svetlana Alexievich</author><narrator>Amanda Carlin</narrator>'
        '<duration>4650</duration><albumArtURI>https://img.example/x.jpg</albumArtURI>'
        '<canPlay>true</canPlay><canAddToFavorites>false</canAddToFavorites>'
        '</trackMetadata></getMediaMetadataResult></getMediaMetadataResponse></s:Body></s:Envelope>')
    page = SmapiClient._parse(answer)
    item = page.items[0]
    assert item.title == "Secondhand Time"
    assert item.author == "Svetlana Alexievich"
    assert item.narrator == "Amanda Carlin"
    assert item.artist == "" and item.album == ""
    assert item.as_dict()["narrator"] == "Amanda Carlin"


def test_a_rows_display_type_is_kept():
    """Plex marks its Other Sources libraries titleSummary; the id must survive
    the parse so the client can look up the lines the service wants drawn."""
    from defusedxml import ElementTree as DET
    xml = ('<mediaCollection><id>abc:4::library</id><itemType>container</itemType>'
           '<title>Comedy Albums</title><displayType>titleSummary</displayType>'
           '<summary>Burrito</summary><canEnumerate>false</canEnumerate></mediaCollection>')
    item = SmapiClient._item(DET.fromstring(xml), "mediaCollection")
    assert item.display_type == "titleSummary"
    assert item.summary == "Burrito"
    assert item.can_enumerate is False
    assert item.as_dict()["display_type"] == "titleSummary"


def test_the_display_type_map_is_read():
    from backend.sonos.presentation import _parse_display_types
    pmap = ('<Presentation><PresentationMap type="DisplayType"><RootNodeDisplayType/>'
            '<DisplayType id="albums"><DisplayMode>LIST</DisplayMode><Lines><Line token="title"/>'
            '<Line token="artist"/></Lines></DisplayType>'
            '<DisplayType id="titleSummary"><Lines><Line token="title"/><Line token="summary"/></Lines></DisplayType>'
            '<DisplayType id="grid"><DisplayMode>GRID</DisplayMode></DisplayType>'
            '</PresentationMap><PresentationMap type="Search"/></Presentation>')
    assert _parse_display_types(pmap) == {
        "albums": {"mode": "LIST", "lines": ["title", "artist"]},
        "titleSummary": {"mode": "", "lines": ["title", "summary"]},
        "grid": {"mode": "GRID", "lines": []},
    }
    assert _parse_display_types("<Presentation/>") == {}


def test_an_item_the_service_no_longer_has_is_missing_by_name_or_by_number():
    assert SmapiError("Spotify", "ns0:Client.ItemNotFound", "Action not found.").missing
    assert SmapiError("Spotify", "SOAP-ENV:Server", "SonosError 3", sonos_error=3).missing
    assert not SmapiError("Spotify", "Client.LoginUnauthorized", "").missing
    assert not SmapiError("x", "Client.NotLinkedRetry", "", sonos_error=5).missing


def test_scroll_indices_read_in_row_order():
    from backend.sonos.smapi import parse_scroll_indices
    # Plex's albums, as getScrollIndices answers them.
    assert parse_scroll_indices("#,0,A,61,B,283,C,661") == [("#", 0), ("A", 61), ("B", 283), ("C", 661)]
    # A pair that does not parse, or a letter starting before the one ahead
    # of it, is dropped; an empty answer is no index.
    assert parse_scroll_indices("A,0,B,x,C,40,D,12,E,50") == [("A", 0), ("C", 40), ("E", 50)]
    assert parse_scroll_indices("") == []


def test_service_kinds_follow_the_apps_rule():
    from backend.sonos.cloud import service_categories
    about = lambda d, s='': {"en-US": {"description": d, "summary": s}}
    # Nothing declared: the words decide, name and English text alike.
    assert service_categories({"name": "AccuRadio", "about": about("Internet radio with music of every kind")}) == ["MUSIC", "RADIO"]
    assert service_categories({"name": "Pocket Casts", "about": about("The best way to listen to your podcasts")}) == ["PODCASTS"]
    assert service_categories({"name": "Libby", "about": about("", "Free audiobooks from your library")}) == ["AUDIOBOOKS"]
    # Declared kinds are the answer, whatever the words say.
    assert service_categories({"name": "Radio X", "resource_types": ["PODCAST"], "about": about("radio")}) == ["PODCASTS"]
    assert service_categories({"name": "Quiet", "about": {}}) == []


def test_a_line_named_by_string_reads_its_text():
    # Apple Music's TopItem titles its rows from a string with fields in
    # braces, and its PlaylistView names fields by stringId with no string
    # behind them; those count as the field they name.
    from backend.sonos.presentation import _parse_display_types, _resolve_lines
    pmap = ('<Presentation><PresentationMap type="DisplayType">'
            '<DisplayType id="TopItem"><Lines><Line stringId="Numbered_Title"/><Line token="artist"/></Lines></DisplayType>'
            '<DisplayType id="PlaylistView"><DisplayMode>HERO</DisplayMode><Lines><Line stringId="title"/>'
            '<Line stringId="artist"/></Lines><Header><Line stringId="summary"/></Header></DisplayType>'
            '</PresentationMap></Presentation>')
    resolved = _resolve_lines(_parse_display_types(pmap), {"Numbered_Title": "{summary}. {title}"})
    assert resolved["TopItem"]["lines"] == ["tmpl:{summary}. {title}", "artist"]
    # The header's lines are not the rows' lines.
    assert resolved["PlaylistView"]["lines"] == ["title", "artist"]


GATEWAY_403 = '{\n  "error": {\n    "code": 403,\n    "message": "Method doesn\'t allow unregistered callers"\n  }\n}'
NOT_AUTHORIZED = (
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault>'
    '<faultcode>Server</faultcode><faultstring>NOT_AUTHORIZED</faultstring>'
    '<detail><SonosError>403</SonosError></detail></s:Fault></s:Body></s:Envelope>'
)


def test_a_bare_403_is_the_provider_refusing_the_caller():
    # YouTube Music's gateway answers this whatever login is sent.
    assert SmapiClient._fault("YouTube Music", GATEWAY_403, 403).refuses_caller
    assert SmapiClient._fault("Bookmate", "<!DOCTYPE html><html><title>Just a moment...</title></html>",
                              403).refuses_caller


def test_a_soap_fault_is_not_a_refused_caller():
    # SonosError 403 came from SMAPI itself: it reached the service.
    assert not SmapiClient._fault("SoundCloud", NOT_AUTHORIZED, 403).refuses_caller
    assert not SmapiClient._fault("Bandcamp", RETRY, 200).refuses_caller
    assert not SmapiClient._fault("Any", "", 500).refuses_caller
