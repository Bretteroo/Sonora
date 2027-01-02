"""Stateful controller: one live picture of every household on the network.

The controller owns discovery, event subscriptions and the cached state that a
user interface renders. State arrives by event rather than by polling, so the
cache is authoritative between changes and a client can be handed a complete
snapshot at any moment without touching the speakers.

Group semantics drive most of the design. Transport belongs to a group, not to
a speaker: only the coordinator answers meaningfully about what is playing, and
a grouped member reports a transport URI of ``x-rincon:<coordinator>`` instead.
Volume, by contrast, is per speaker, with a separate group volume that Sonos
computes as a relative scale over its members. Commands therefore have to be
routed: transport to the coordinator, volume to the zone the user touched.
"""

from __future__ import annotations

import asyncio
import base64
import re
import json
import logging
from collections import Counter
from collections.abc import Coroutine
from contextlib import suppress
from dataclasses import asdict, dataclass, field, replace
from datetime import date, datetime, timezone
from time import monotonic, time
from typing import Awaitable, Callable
from urllib.parse import quote, unquote, urljoin

import aiohttp
from defusedxml import ElementTree as DET

from . import accounts, audiofacts, audioheader, const, fetchguard, lannames
from .battery import lowest, parse_battery
from .content import ContentBrowser
from .credentials import seal
from .didl import (DidlItem, _seconds, clean_title, escape, keyed_song, parse_didl, saved_queue_didl,
                   speaker_path, unproxied)
from .discovery import HouseholdRegistry
from .events import Event, EventListener
from .library import FolderLogins, LibraryFiles
from .playback import favorite_resmd, recording_didl
from .topology import parse_zone_group_state, remap_groups
from . import hhsettings
from .hhsettings import (EXPLICIT_FILTERING, HouseholdSettings, SettingsError,
                         SettingsUnanswered, SettingsUnauthorized)
from .models import Household, TransportState, Zone, _natural_key, zones_from_players
from .network import NetworkCollector, RadioFacts
from .products import MODEL_NAMES, S2_ONLY, model_label
from .recent import RecentlyPlayed, kind_of
from ..config import settings
from .cloud import SonosCloud
from .muse import HomeTheaterStatus, home_theater_status
from . import pictures
from .services import ServiceReader
from .contentsvc import ContentService
from .presentation import Presentation
from .programradio import ProgramRadio
from .smapi import SmapiClient, SmapiError, SmapiItem, smapi_account_serial, smapi_item_id
from .sealed import Sealed
from .smbfile import FileServers
from .dropouts import DropoutLog, DropoutWatch
from .artcache import ArtCache
from .soundcloud_art import SoundCloudArt
from .soap import _PLAYER_TLS, SoapClient, SoapFault

log = logging.getLogger(__name__)

#: Who a service's track is by, where the speaker does not say: a podcast
#: episode's show, by the track that plays it. The speaker reports a Pocket
#: Casts episode with an empty dc:creator, and while it plays even its class is
#: plain object.item, while the apps' compact lines name the show under it: the
#: Windows app's mini player reads "How surveillance crept up on us" over
#: "Planet Money". Only the service knows, so it is asked once per track
#: (SonosController.podcast_show) and the answer kept here, where every reading
#: of the track's metadata takes it as the artist.
PODCAST_SHOWS: dict[str, str] = {}
_PODCAST_SHOWS_KEPT = 500
#: A service track the speaker holds with no description at all: queued by a
#: controller that sent only its URI, its DIDL is item id -1 titled with the URI
#: itself, no artist, album or length (a Plex track at the end of a queue,
#: 2026-12-05). The service still describes it, so the same question asks for
#: the whole of it (SonosController.track_details) and what it says is kept
#: here, by URI: title, artist, album, duration in seconds, art. The room's
#: state takes from it only what the speaker leaves empty.
BARE_TRACKS: dict[str, dict] = {}
#: A queue of them can be long (main._describe_bare_rows).
_BARE_TRACKS_KEPT = 5000
#: Songs that stations gave themselves, by service and id, with all there is to
#: say of each. Some services serve their stations' songs from an address of
#: their own (programradio.py), to a speaker as to the browser room, and such a
#: song need not be in the service's catalog: Sonos Radio and Radio Paradise
#: fail on being asked about one of theirs (2027-01-01).
GIVEN_SONGS: dict[tuple[int, str], SmapiItem] = {}
_GIVEN_SONGS_KEPT = 300


def keep_given_song(sid: int, song: SmapiItem) -> None:
    """Note what a station said of a song of its own."""
    GIVEN_SONGS.pop((sid, song.id), None)
    GIVEN_SONGS[sid, song.id] = song
    if len(GIVEN_SONGS) > _GIVEN_SONGS_KEPT:
        del GIVEN_SONGS[next(iter(GIVEN_SONGS))]


async def given_song(ctl: SonosController, service, item_id: str) -> tuple[SmapiItem | None, bool]:
    """The song, where a station gave it itself, and whether its service is to
    be asked about it. Any other item is asked about.

    About a given song a service is asked only where it publishes something of
    its own to show with one: rating buttons, or rows for Info & Options. Of
    the 18 services that give their stations' songs, 14 publish neither. The
    S1 app goes by the same for the buttons.
    """
    song = GIVEN_SONGS.get((service.id, item_id))
    if song is None:
        return None, True
    shows = await ctl.presentation.info_view(service.manifest_uri)
    return song, bool(shows.get("ratings_propname") or shows.get("menu"))


#: Where a room plays a service's own track from.
_SERVICE_TRACK_SOURCES = ("queue", "service_track", "service_container")

#: How long a service that faulted on a station's art is left alone.
ART_FAULT_QUIET_S = 6 * 3600.0

#: Model numbers with two output channels of their own, on which both S1 apps
#: offer Balance for a single speaker. Measured 2026-10-02 in the Mac app:
#: a Play:5 (S5), a Connect (S15) and a Connect:Amp (ZP120) show it and
#: a Play:1 does not. The rest are those families' other
#: generations (Connect ZP80/ZP90, Connect:Amp ZP100, Amp S16, Play:5 Gen 2
#: S6, Port S19), unmeasured.
STEREO_MODELS = frozenset({"S5", "S6", "S15", "S16", "S19", "ZP80", "ZP90", "ZP100", "ZP120"})

#: Players whose speech enhancement has a switch of its own, SpeechEnhanceEnabled,
#: beside DialogLevel as its strength. No speaker feature names it, and a Beam
#: (Gen 2) and a Ray answer the read too but refuse every write with a 500, so
#: the model decides, as it does in the Sonos app.
SPEECH_SWITCH_MODELS = frozenset({"S45", "S59"})


def _balance_of(left: int, right: int) -> int:
    """The balance, -100 (left) to 100 (right), that two channel levels express:
    the inverse of set_balance, which attenuates the side away from it."""
    return max(-100, min(100, int(right) - int(left)))


def has_balance(paired: bool, model_number: str) -> bool:
    """A stereo pair always has a balance; a single speaker only when it
    drives two channels itself."""
    return paired or (model_number or "").upper() in STEREO_MODELS

#: Services worth subscribing to on every visible zone.
#: The ContentDirectory containers a controller watches, and what a client
#: refetches when one of them changes. Every controller on the household edits
#: these through the same service, so this is how Sonora hears about a queue
#: reordered in the desktop app or a favorite saved on a phone.
CONTAINERS = (("Q:", "queue"), ("FV:", "favorites"), ("SQ:", "playlists"),
              ("R:", "radio"))

#: How long one household container stays quiet after it has been announced.
#: A change reaches every player at once -- the household's eight answered
#: within three seconds of each other -- and this is what keeps the eight
#: reports one piece of news.
CONTAINER_BURST = 5.0

ZONE_SERVICES = (
    const.AV_TRANSPORT,
    const.RENDERING_CONTROL,
    const.GROUP_RENDERING_CONTROL,
    const.DEVICE_PROPERTIES,
    const.QUEUE,
    # On every player, not one: only the player doing the work says
    # ShareIndexInProgress=1, and which player that is depends on who was
    # asked to add the share (measured 2026-09-10: the desktop app added a
    # folder through one S2 player, which indexed it while the other two S2
    # players answered 0 all the way through).
    const.CONTENT_DIRECTORY,
    # On every player too, as the apps have it. It was on one per household,
    # and that one could be the speaker that had dropped off the network and
    # held a stale view: a regroup reached
    # Sonora late or not at all. Now the first player to announce it is heard.
    const.ZONE_GROUP_TOPOLOGY,
)

#: Only a player with a socket has anything to say here, and what it says is
#: whether something is plugged into it (LineInConnected). The apps' Line-In
#: page lists the players that answer yes.
LINE_IN_SERVICES = (const.AUDIO_IN,)

#: Subscribed on one member per household only, since it answers for all.
HOUSEHOLD_SERVICES = (
    const.ALARM_CLOCK,
    const.MUSIC_SERVICES,
    const.SYSTEM_PROPERTIES,
)

StateCallback = Callable[[dict], Awaitable[None] | None]

def parse_update_item(xml: str) -> dict:
    """The fields of an UpdateItem the speakers hand back, e.g.
    ``<UpdateItem Type="Software" Version="57.23-74170"
    UpdateURL="http://update-firmware.sonos.com/.../^57.23-74170" .../>``."""
    if "&lt;" in xml and "<UpdateItem" not in xml:
        xml = xml.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"').replace("&amp;", "&")
    match = re.search(r"<UpdateItem\b([^>]*)/?>", xml)
    if not match:
        return {}
    attrs = dict(re.findall(r'(\w+)="([^"]*)"', match.group(1)))
    return {"type": attrs.get("Type", ""), "version": attrs.get("Version", ""),
            "url": attrs.get("UpdateURL", ""), "display": attrs.get("DisplayVersion", ""),
            "manifest": attrs.get("ManifestURL", "")}


def version_key(version: str) -> tuple[int, ...]:
    """``86.10-81100`` as (86, 10, 81100), so builds compare as the speakers
    order them; anything unreadable sorts first."""
    return tuple(int(n) for n in re.findall(r"\d+", version or ""))


def parse_update_manifest(xml: str) -> dict:
    """The update manifest an UpdateItem names (ManifestURL), which is what
    each speaker reads to find its own image. Since S2 split into two lines,
    one household can hold players that are current at different builds:
    a Port on 97.2-81220 beside a Play:1 that can go no further than
    86.10-81100. The manifest says so: ``default_version`` is the system's,
    and an ``<image>`` per model (and submodel or current-version range)
    overrides it for the models that run something else.
    """
    try:
        root = DET.fromstring(xml.encode() if isinstance(xml, str) else xml)
    except Exception:
        return {}
    if root.tag != "update_manifest":
        return {}
    images = []
    for image in root.iter("image"):
        if not image.get("model") or not image.get("version"):
            continue
        images.append({"model": image.get("model", ""),
                       "submodel_min": image.get("submodel_min"), "submodel_max": image.get("submodel_max"),
                       "fromver_min": image.get("fromver_min", ""), "fromver_max": image.get("fromver_max", ""),
                       "version": image.get("version", ""), "url": (image.text or "").strip(),
                       # A stepping stone on the way up from far back, not a build to stay on.
                       "milestone": bool(int(image.get("flags", "0") or "0", 0) & 0x4) or image.get("milestone_index") is not None})
    # ``sonos_version`` is the release the default build belongs to, the
    # number the Sonos apps and release notes give ("27.5" for 98.1-83231).
    return {"revision": root.get("revision", ""), "default": root.get("default_version", "") or root.get("system_version", ""),
            "display": root.get("sonos_version", ""), "url": root.get("base_url", ""), "images": images}


def player_update_target(manifest: dict, hardware_version: str, software_version: str) -> tuple[str, str]:
    """What a player should run, and where it fetches it, by the manifest.

    A player's model in the manifest is the second field of its hardware
    version and its submodel the third (``1.20.1.6-1.1`` is model 20,
    submodel 1: a Play:1 S12 and a SYMFONISK Gen 1 both; a Ray, 1.36.1.8,
    is model 36). An image applies when its model matches, its submodel
    range (if any) holds, and the player's current build lies in its
    ``fromver`` range (if any). Several applying is a chain of milestones,
    and the lowest is the next step. No image: the system's default.
    """
    match = re.match(r"\d+\.(\d+)\.(\d+)", hardware_version or "")
    if not match:
        return manifest.get("default", ""), manifest.get("url", "")
    model, submodel = match.group(1), int(match.group(2))
    current = version_key(software_version)
    found = []
    for image in manifest.get("images", []):
        if image["model"] != model:
            continue
        if image["submodel_min"] is not None and submodel < int(image["submodel_min"]):
            continue
        if image["submodel_max"] is not None and submodel > int(image["submodel_max"]):
            continue
        if image["fromver_min"] and current < version_key(image["fromver_min"]):
            continue
        if image["fromver_max"] and current > version_key(image["fromver_max"]):
            continue
        found.append(image)
    if not found:
        return manifest.get("default", ""), manifest.get("url", "")
    step = min(found, key=lambda image: version_key(image["version"]))
    return step["version"], step["url"]


def release_of(manifest: dict, build: str, release: str) -> str:
    """The release number a build of this manifest belongs to. The manifest
    names one (``sonos_version``) beside its default build only, but a model
    held on a line of its own ships in the same release: the S2 legacy
    players report the system's release (27.3) on their own build
    (86.11-82170), and Sonos' notes list the two builds together. A
    milestone, a step on the way up from far back, belongs to no release."""
    if not build or not release:
        return ""
    if not manifest or build == manifest.get("default"):
        return release
    images = [image for image in manifest.get("images", []) if image["version"] == build]
    return release if images and not any(image["milestone"] for image in images) else ""


#: A room's play states as the speakers name them: with music running or
#: about to, and at rest.
MOVING = ("PLAYING", "TRANSITIONING")
AT_REST = ("PAUSED_PLAYBACK", "STOPPED")

#: How long after a speaker has taken a press an event at odds with it may be
#: one it had sent before, held up on the way.
PRESS_STANDS = 10.0
#: When a speaker that has said nothing of a press by itself is asked what
#: came of it: so long after it was taken, and then so long after each asking
#: for as long as it is still starting. Its event comes in 0.1 to 0.6 s where
#: nothing is wrong, and not at all where its subscription has lapsed.
PRESS_ASKED = (0.6, 1.5, 3.0, 6.0, 12.0)
#: The number of an "event" that is an answer to such a question.
ASKED = -1


def carry_position(transport: TransportState | Press, said: str, now: float) -> None:
    """Bring a room's position up to ``now``, as its play state becomes ``said``.

    A client counts on from the last reading for as long as the room is
    PLAYING. What it has counted to is where the room stands when that ends,
    and where the count goes on from when it plays again: neither a pause nor
    the wait while a speaker fills its buffer is part of the song. With the
    old reading left as it was, a song that stalled went back on the screen to
    wherever it was last read, and one that resumed was put further on by the
    whole pause.
    """
    if not transport.position_read_at:
        return
    if transport.state == "PLAYING" and not transport.position_waiting:
        base = _clock_seconds(transport.rel_time)
        if base is not None:
            # Half a second for the part a reading in whole seconds leaves
            # out, as the clients count it (positionNow in lib/format.js).
            counted = int(base + now - transport.position_read_at + (0 if transport.position_exact else 0.5))
            transport.rel_time = f"{counted // 3600}:{counted // 60 % 60:02d}:{counted % 60:02d}"
    transport.position_read_at = now
    transport.position_exact = False
    if said in AT_REST:
        transport.position_waiting = False


def _unmeasured_song(transport: TransportState) -> tuple[str, str, str] | None:
    """The song of a service's track that has no stated length; None for any
    other track."""
    if (transport.source != "service_track" or not transport.title or not transport.artist
            or _clock_seconds(transport.track_duration or "")):
        return None
    return transport.title, transport.artist, transport.album


_SESSION_APP = re.compile(r"x-sonos-vli:[^:]*:\d+,([a-z]+)")


def _session_service(transport, service_names: dict) -> tuple[int, str] | None:
    """The service of a session pushed in from its own app, if known.

    Such a session's address carries no ``sid`` but names the app that sent
    it (``x-sonos-vli:RINCON_…:2,spotify:…``, ``…:1,airplay:…``). A Spotify
    Connect room can hold that address for a moment mid-session and for as
    long as it is paused, and in that spell it read as "AirPlay or Spotify
    Connect" with no service. The service directory is searched by the app's
    name, so nothing here assumes Spotify's number. AirPlay is no service and
    names none.
    """
    session = (_SESSION_APP.match(transport.track_uri or "")
               or _SESSION_APP.match(transport.media_uri or ""))
    if session is None:
        return None
    app = session.group(1)
    for sid, name in service_names.items():
        if name.casefold() == app:
            return sid, name
    return None


@dataclass(slots=True)
class Press:
    """A Play, Pause, or Stop that is shown and that the speaker has yet to
    confirm: the state it is shown as, and what the speaker last said, to go
    back to if the answer is no."""

    shown: str
    track_uri: str
    state: str
    rel_time: str
    position_read_at: float
    position_exact: bool
    position_waiting: bool
    #: Whether one before it was unconfirmed when it was made, so that an
    #: event which seems to bear this one out may be that one's.
    follows: bool = False
    #: When the speaker took it, as a monotonic clock reading.
    taken: float | None = None
    #: What an earlier press has brought about, taken while this one waited
    #: its turn; empty where there was none.
    after: str = ""
    #: What the speaker said it was doing when it was asked, once it had taken
    #: this one; empty until then.
    answer: str = ""
    #: Whether an event of the speaker's has borne it out.
    confirmed: bool = False

    @property
    def starts(self) -> bool:
        return self.shown in MOVING

    @property
    def is_so(self) -> bool:
        """Whether the press before it has left the room as this one asks."""
        return self.after == self.shown or (self.after in AT_REST and self.shown == "PAUSED_PLAYBACK")


@dataclass(slots=True)
class ZoneState:
    """Everything a user interface needs about one room."""

    uuid: str
    name: str
    host: str
    model: str = ""
    model_number: str = ""
    generation: str = ""
    display_version: str = ""
    # The build of the same software ("97.1-80312" beside "18.8").
    software_version: str = ""
    online: bool = True
    paired: bool = False
    topology_label: str = ""
    #: The household's icon for the room (x-rincon-roomicon:<name>, from the
    #: topology), which the 2018 Windows app drew beside the room's name.
    room_icon: str = ""
    #: Whether the apps offer a Balance slider for the room (has_balance()).
    has_balance: bool = False
    #: The last source the transport was handed, as its own DIDL: the
    #: container queued (an album, a playlist) and the media loaded (a
    #: station). Events carry them only now and then, so they are kept here
    #: for the recently played list to read when playback starts.
    enqueued_uri: str = ""
    enqueued_metadata: str = ""
    #: The queue's length when ``enqueued_uri`` was handed to it, -1 while
    #: unknown; whether the first report has been seen; whether the queue has
    #: been empty since the last container arrived.
    enqueued_length: int = -1
    enqueued_seen: bool = False
    queue_emptied: bool = False
    media_metadata: str = ""
    #: The source ``media_metadata`` describes, so a description read for one
    #: station is never taken for the next.
    media_metadata_uri: str = ""
    #: The player's sleep-timer generation, which the transport event carries
    #: whenever the timer is set or cleared, from any controller.
    sleep_generation: str = ""
    #: While the group's sleep timer runs: when it is due (monotonic), and
    #: each member's volume as it last read before the fade (see
    #: _follow_sleep_timer).
    sleep_due: float | None = None
    sleep_volumes: dict[str, int] = field(default_factory=dict)
    #: Per-speaker volume, independent of the group's volume.
    volume: int = 0
    muted: bool = False
    bass: int = 0
    treble: int = 0
    loudness: bool = False
    balance: int = 0
    #: The left and right channel levels (0-100) the balance is made of; set_balance
    #: attenuates one side, and the speaker reports both in its RenderingControl events.
    channel_left: int = 100
    channel_right: int = 100
    fixed_output: bool = False
    #: Whether speech enhancement offers a Max level beyond High. The speaker
    #: says so only in its RenderingControl events; no action reads it.
    speech_max: bool = False
    supports_line_in: bool = False
    #: Whether something is plugged into that socket, from AudioIn events.
    line_in_connected: bool = False
    #: Group identity, and whether this zone leads it.
    group_id: str = ""
    is_coordinator: bool = False
    group_members: list[str] = field(default_factory=list)
    group_volume: int = 0
    group_muted: bool = False
    transport: TransportState = field(default_factory=TransportState)
    radio: RadioFacts | None = None
    #: ``HTAudioIn`` from ``GetZoneInfo``. Observed as 0 on a soundbar the
    #: official client labeled "No Signal" while its transport said PLAYING,
    #: and non-zero on an idle one; it is the only live datum that separates a
    #: TV input carrying audio from one that is not. Not evented, so it is
    #: re-read whenever a home-theater transport reports a change.
    ht_audio_in: int | None = None
    #: The most recent ``LastChangedPlayState`` from ``DeviceProperties``,
    #: whose ``NO-CONTENT`` token also marks a silent input.
    last_play_state: str = ""
    #: The television input's name ("SPDIF", "HDMI") and its stream
    #: description ("No Signal", a codec), read from the speaker's own API
    #: (_read_tv_input). Empty and None until it answers; the interface then shows the input without
    #: a name and falls back to the local signal reading.
    ht_input: str = ""
    ht_signal: str | None = None
    #: The input's name as last reported while it had a signal. With the
    #: television off a soundbar may name another input (an Arc Ultra says
    #: SPDIF, though it has no optical port), so No Signal shows this one.
    ht_input_seen: str = ""
    #: A portable speaker's battery (battery.py): level, charging, power
    #: source, health and temperature, the room's lowest when it has several.
    #: None for a room with no battery, or one not read yet.
    battery: dict | None = None
    #: What the player declares it can do in its own /info ``deviceFeatures``
    #: (S2 only: HEIGHT_CHANNEL_TUNING, STEREO_PAIR, MONO_SPEAKER, PORTABLE...).
    #: None until read, and an empty list on the S1 train, which has no such list.
    features: list[str] | None = None

    def _tv_signal(self) -> bool:
        """Whether the television input has a signal: the cloud's word when
        it has one, else the speaker's format code and play state."""
        if self.ht_signal is not None:
            return self.ht_signal != "No Signal"
        return not (self.ht_audio_in == 0 or "NO-CONTENT" in self.last_play_state)

    def as_dict(self, service_names: dict | None = None) -> dict:
        data = asdict(self)
        tv = self.transport.is_home_theater
        data["transport"] = {
            **asdict(self.transport),
            # How stale rel_time is, so a client can carry it forward instead
            # of starting its clock from whenever the last read happened.
            "position_age": (round(max(0.0, monotonic() - self.transport.position_read_at), 1)
                             if self.transport.position_read_at else 0.0),
            "source": self.transport.source,
            # Named here rather than when the track arrived, so a catalog
            # read after the event still names it.
            "service_name": (self.transport.service_name
                             or (service_names or {}).get(self.transport.service_id, "")
                             or (_session_service(self.transport, service_names or {}) or (None, ""))[1]),
            "is_playing": self.transport.is_playing,
            "is_external_session": self.transport.is_external_session,
            "can_crossfade": self.transport.can_crossfade,
            "can_shuffle": self.transport.can_shuffle,
            "can_repeat": self.transport.can_repeat,
            "can_repeat_one": self.transport.can_repeat_one,
            "queue_play_mode": self.transport.queue_play_mode,
            # The input's name and signal come from the speaker's own API
            # (_read_tv_input). None means "no reading", so the interface stays
            # silent rather than inventing one.
            # With the TV off an Arc Ultra calls its HDMI input "spdif" (seen
            # 2026-12-05, back to "hdmi" the moment the TV came on), so No
            # Signal shows the name last seen with a signal (ht_input_seen).
            "tv_input": (self.ht_input if self._tv_signal() else self.ht_input_seen) if tv else "",
            "tv_signal_text": (self.ht_signal or "") if tv else "",
            # HTAudioIn as the speaker reports it, which names the format on
            # the input (lib/tvFormat.js holds SoCo's table of them).
            "tv_format_code": self.ht_audio_in if tv else None,
            "tv_signal": self._tv_signal() if tv else None,
        }
        data["radio"] = asdict(self.radio) if self.radio else None
        return data



def _note_unwaited_failure(task: "asyncio.Task") -> None:
    """Log a background read that failed with nobody waiting on its answer."""
    if task.cancelled():
        return
    exc = task.exception()
    if exc is not None:
        log.info("%s failed: %s", task.get_name(), exc)

#: When a playing track's position is pinned to the speaker's count: once the
#: music has had time to start after buffering, and again a little later.
SETTLE_AFTER = (2.0, 6.0)
#: How far behind the clients' count a reading of the same track must be to
#: mean the track has begun again rather than drifted.
REPLAY_GAP = 3.0
#: How long a track read at 0:00 is watched for its count to start.
START_WAIT = 15.0


def _clock_seconds(text: str) -> int | None:
    """Seconds in an "H:MM:SS" reading, or None for anything else."""
    try:
        h, m, sec = (int(part) for part in text.split(":"))
    except ValueError:
        return None
    return h * 3600 + m * 60 + sec


def error_parts(description: str) -> list[str]:
    r"""The parts of a speaker's account of what it could not play
    (``TransportErrorDescription``), which are set apart by commas.

    A comma or a backslash inside a part has a backslash before it. A speaker
    sent ``2,0,Long\, Long Ago.mp3,192.0.2.1,...``, which split at every comma
    was a song called "Long\" from a service called "Long Ago.mp3".
    """
    parts, rest = [""], iter(description)
    for char in rest:
        if char == ",":
            parts.append("")
        else:
            parts[-1] += next(rest, "") if char == "\\" else char
    return [part.strip() for part in parts]


def actions_of(text: object) -> tuple[bool, bool, bool, bool, bool]:
    """Pause, seek, next, previous, and stop, from a ``CurrentTransportActions``
    list, whether asked for or sent in an event.

    Whole names, not letters: Pandora answered "Set, Stop, Pause, Play, Next,
    X_DLNA_SeekTrackNr", and the "seek" inside the track-number jump offered a
    time seek the speaker refused with 701. Moving within a track is
    X_DLNA_SeekTime (or a plain Seek).
    """
    actions = {a.strip().lower() for a in str(text or "").split(",")}
    return ("pause" in actions, bool(actions & {"x_dlna_seektime", "seek"}),
            "next" in actions, "previous" in actions, "stop" in actions)


class SonosController:
    """Owns the live view of every household and issues commands to it."""

    def __init__(
        self,
        session: aiohttp.ClientSession,
        *,
        event_port: int = 0,
        outward: aiohttp.ClientSession | None = None,
    ) -> None:
        self._session = session
        self.soap = SoapClient(session)
        self.registry = HouseholdRegistry(self.soap, session)
        self.content = ContentBrowser(self.soap)
        self.services = ServiceReader(self.soap)
        self.presentation = Presentation(session)
        self.hhsettings = HouseholdSettings(session)
        #: Each household's explicit-content setting, by household id, as
        #: last read off its speakers. Every SMAPI call carries it.
        self._filtering: dict[str, bool] = {}
        self.smapi = SmapiClient(session)
        self.programs = ProgramRadio(session)
        self.smapi.content_filtering = self.filtering
        self.smapi.on_page = self._note_pictures
        # Pictures fetched once from the speakers or the providers and served
        # to every window from here (see artcache.py).
        # ``outward`` is fetchguard's session, as provider art is a URL a
        # service chose and may redirect anywhere.
        self.art_cache = ArtCache(outward or session)
        self._outward = outward or session
        self.soundcloud_art = SoundCloudArt(session)
        self._art_prefetch: dict[str, asyncio.Task] = {}
        # One provider-art lookup per zone at a time, and the service
        # directory each household answered with (see ``service_directory``).
        self._art_tasks: dict[str, asyncio.Task] = {}
        #: Per room: the lookup of what the playing audio is (audiofacts.py).
        self._audio_tasks: dict[str, asyncio.Task] = {}
        #: What was read from each track's header, by track URI, so a track
        #: is read once however many rooms or restarts of a queue play it.
        self._audio_read: dict[str, audioheader.AudioFacts] = {}
        #: Services that would not hand Sonora a track's address, and until
        #: when each is left unasked.
        self._audio_refused: dict[int, float] = {}
        #: What a room's speaker is being asked beside its events, by room and
        #: question (see _ask_soon).
        self._asking: dict[tuple[str, str], asyncio.Task] = {}
        #: Per room: how often its speaker has said what it is doing or been
        #: told what to do, so that an answer asked for before the last time is
        #: known for an old one.
        self._told: Counter[str] = Counter()
        #: Per room: the press shown there and not confirmed yet.
        self._presses: dict[str, Press] = {}
        #: Stations (or single tracks) whose service faulted on the art
        #: lookup, until when not to ask again (see _resolve_provider_art).
        self._art_faults: dict[tuple[int, str], float] = {}
        self._directories: dict[str, tuple[float, object]] = {}
        #: The last catalog each household had before an account change dropped
        #: it: good enough to find a service's endpoint while the next is read.
        self._stale_directories: dict[str, object] = {}
        #: The directory read in flight per household, which every caller
        #: arriving meanwhile waits on rather than starting its own.
        self._directory_reads: dict[str, asyncio.Task] = {}
        #: Bumped per household when its directory is dropped, so a read that
        #: began before an account change does not put its answer back after.
        self._directory_gen: dict[str, int] = {}
        #: The accounts each household's directory was read with, so that a
        #: player's first account list only drops a directory that lacked it.
        self._directory_basis: dict[str, frozenset] = {}
        #: The version of the catalog each household's speakers last announced,
        #: and the households whose copy here is older than that.
        self._catalog_version: dict[str, str] = {}
        self._catalog_old: set[str] = set()
        #: Whether each household hides its built-in TuneIn, None where that
        #: was never set; and the stamps on its settings, last announced.
        self._tunein_hidden: dict[str, bool | None] = {}
        self._settings_told: dict[str, dict[str, str]] = {}
        #: The player that last answered a household's directory, asked first
        #: next time: the same one keeps its anonymous probe cached, and a
        #: player known to answer is not queued behind one that may not.
        self._directory_host: dict[str, str] = {}
        #: Each player's /info device record, by uuid, with when it was read.
        self._player_info: dict[str, tuple[float, dict]] = {}
        #: What Sonora last saw of each player, kept on disk: a speaker the
        #: household loses (switched off, out of range) is then still
        #: described in full, as play.sonos.com describes it. The speakers'
        #: own VanishedDevices entry names only its model number and MAC.
        self._known_path = settings.data_dir / "known_players.json"
        self._known: dict[str, dict] = self._read_known()
        self.registry.known_hosts = [f["host"] for f in self._known.values() if f.get("host")]
        self.contentsvc = ContentService(session)
        self.smapi.on_token_refresh = self._refresh_service_token
        self.smapi.on_token_refused = self._drop_renewed_login
        self.smapi.account_identity = self._account_identity
        # Optional, and the only cloud-dependent part of the app.
        self.cloud = SonosCloud()
        #: The last word on each group's television input, by group and by
        #: coordinator, so a room rebuilt by a topology change keeps its
        #: input's name without waiting for the next read.
        self._muse_status: dict[str, HomeTheaterStatus] = {}
        self.network = NetworkCollector(session)
        self.events = EventListener(session, port=event_port)
        #: Per household: what ContentDirectory last said about the index.
        self._index_state: dict[str, dict] = {}
        #: Which players are indexing, by host. The index is the household's,
        #: but only the player rebuilding it reports itself busy.
        self._indexing_hosts: dict[str, bool] = {}
        #: Per household: shares the players accepted but have not listed yet,
        #: keyed by the normalized path. A share added with credentials is not
        #: listed until the players have mounted it, and the desktop app holds
        #: its wizard on "Adding music folder" with a spinner for exactly this
        #: window, so the panes need something to show for it.
        #: Kept on disk: a large library indexes for many minutes before the
        #: players list it, and a restart in that window forgot the folder,
        #: so the pane showed indexing with no row for what was being added.
        self._pending_file = settings.data_dir / "pending_shares.json"
        self._pending_shares: dict[str, dict[str, dict]] = self._load_pending_shares()
        #: Cover URLs read for tracks the browser room is playing, which no
        #: speaker can vouch for. Bounded; /api/art serves only these.
        #: Pictures Sonora read from a service and may serve back (insertion
        #: ordered, so the oldest is the one dropped).
        #: Kept on disk: "This browser" brings back its last cover after a
        #: reload, and a restart had forgotten that Sonora vouched for it, so
        #: the bar showed a gray disc.
        self._vouched_path = settings.data_dir / "vouched_art.json"
        self._vouched_art: dict[str, None] = self._read_vouched()
        self._listed_art: dict[str, None] = {}
        #: Each room's last station cover, by room: the station it came with
        #: and the speaker's and the provider's picture. A paused Pandora
        #: station is stopped by the speaker after a while, which then reports
        #: no track and no art, and the room lost its cover where the station
        #: was still loaded. Kept on disk, so a restart does not forget it.
        self._covers_path = settings.data_dir / "station_covers.json"
        self._covers: dict[str, list[str]] = self._read_covers()
        #: Every browsed item's picture, by service endpoint and item id, so a
        #: station can wear its own: Pandora answers ItemNotFound when asked
        #: about a station, and names its picture only in its station list.
        #: Kept on disk, the oldest dropped first.
        self._pictures_path = settings.data_dir / "station_pictures.json"
        self._pictures: dict[str, str] = self._read_pictures()
        #: When each station was last looked for in its service's lists.
        self._picture_hunts: dict[str, float] = {}
        self.zones: dict[str, ZoneState] = {}
        #: Music-service credentials Sonora obtained itself by linking an
        #: account. They also live on the speakers, but the firmware will not
        #: read them back, so a service linked through Sonora is browsable
        #: only with the token received at link time, which is kept across
        #: restarts, encrypted (sealed.py).
        #: Keyed by (household id, service id, household account id). A
        #: service several people use (Spotify Family on Sonos is one account
        #: per member) is linked once per account, so each row browses and
        #: plays as its own person. An empty account id is a login from
        #: before accounts were tracked, or for a service the household does
        #: not have; see credentials_for.
        self.service_tokens: dict[tuple[str, int, str], dict[str, str]] = {}
        self._token_file = Sealed.of(settings, "service_tokens")
        #: Each household's AlarmListVersion count, by household id, to
        #: ignore the repeats every subscription renewal brings.
        self._alarm_version: dict[str, str] = {}
        self._load_service_tokens()
        #: Services linked through Sonora this session, per household id, so the
        #: list shows them at once even before the speakers or the cloud report
        #: them back. Keyed by service id. Persisted so a service linked through
        #: Sonora keeps its place in the list across a restart, matching its
        #: token, which is persisted too.
        self.linked_services: dict[str, dict[int, dict]] = {}
        self._linked_file = settings.data_dir / "linked_services.json"
        #: The music library's songs, for the room that plays in the page, and
        #: the folders each system lists, with when that was read.
        self.folder_logins = FolderLogins(Sealed.of(settings, "library_logins"))
        self.library_files = LibraryFiles(FileServers(self._file_server), self.folder_logins)
        self._music_folders: dict[str, tuple[float, list[str]]] = {}
        self._shares_at: dict[str, str] = {}
        #: Whether each login borrowed from the speakers opens its service,
        #: by (household, sid, token). Learned once per token, from a browse
        #: or from ``system_login_works``.
        self._system_login_ok: dict[tuple[str, int, str], bool] = {}
        #: What a service gave for a login borrowed from the speakers that had
        #: run out, as (token, key), by household and the token the speakers
        #: hold. They keep theirs, and have it renewed when they next need it.
        self._renewed: dict[tuple[str, str], tuple[str, str]] = {}
        #: The logins a service turns Sonora away with, keyed the same way: its
        #: door lets in only the Sonos apps, or it refuses the speakers' login
        #: and can't be linked here. It can be neither browsed nor searched.
        self._turned_away: set[tuple[str, int, str]] = set()
        #: What each household has played, for the web theme's home.
        self.recent = RecentlyPlayed(settings.data_dir / "recent.json")
        self._load_linked_services()
        #: Services taken off a household through Sonora in the last few
        #: minutes, per household id, as sid -> when. The cloud's registration
        #: list lags the speakers after a RemoveAccount, so without this the
        #: next list would show the service again until the cloud caught up.
        #: Memory only: by the time Sonora restarts the cloud agrees.
        self.removed_services: dict[str, dict[tuple[int, str], float]] = {}
        #: Cached R_TrialZPSerial per household, the device id SMAPI wants.
        self._device_ids: dict[str, str] = {}
        self._radio_locations: dict[str, tuple[float, dict]] = {}
        #: household id -> (when, the software_update answer)
        self._software_updates: dict[str, tuple[float, dict]] = {}
        # Updates started from here and not yet seen finished, per
        # household: player uuid -> (name, target version, when started).
        self._updates_started: dict[str, dict[str, tuple[str, str, float]]] = {}
        #: manifest URL -> the parsed update manifest; a revision has a URL
        #: of its own, so one is read once
        self._update_manifests: dict[str, dict] = {}
        #: household id -> (the update the players announce, what each runs),
        #: from the last topology event; a change is passed straight on
        self._update_seen: dict[str, tuple[str, tuple]] = {}
        #: sid -> service name, from the last catalog read; names the service
        #: behind whatever a room is playing.
        self._service_names: dict[int, str] = {}
        #: Last ContentDirectory revision per host and container, so a
        #: change is told apart from the opening snapshot.
        self._container_ids: dict[tuple[str, str], str] = {}
        #: When a household container was last announced, so the same edit
        #: arriving from every player is told once.
        self._container_said: dict[tuple[str, str], float] = {}
        #: Last playback failure per room and when it arrived, so one
        #: fault repeated by the speakers is reported once.
        self._last_play_error: dict[str, tuple[tuple[str, str], float]] = {}
        #: Playback dropouts (dropouts.py). The log's file is set at start-up
        #: by main.py, so a controller built in a test writes nothing.
        self.dropouts = DropoutWatch(DropoutLog(), self._position_seconds,
                                     household_of=lambda uuid: getattr(self.household_of(uuid), "id", ""))
        #: Last ThirdPartyMediaServersX per host, to notice a service being
        #: added or removed (in another app) and refresh the list live.
        self._service_blob: dict[str, str] = {}
        #: What each host's list last said once opened (_note_accounts), or
        #: None where it could not be: the text alone differs every time.
        self._service_list_said: dict[str, tuple | None] = {}
        #: The household's own account list, opened from that blob: household
        #: id -> account UDN -> Account. The speakers' answer to what an
        #: account is called, which the cloud list gives late.
        self.accounts: dict[str, dict[str, accounts.Account]] = {}
        #: Set when a household's account list comes; see _account_list_in.
        self._accounts_awaited: dict[str, asyncio.Event] = {}
        self._host_to_zone: dict[str, str] = {}
        self._callbacks: list[StateCallback] = []
        #: Last payload sent per zone, so unchanged state is not rebroadcast.
        #: Speakers emit overlapping events from several services at once, so
        #: a naive fan-out sends identical state three times per volume nudge.
        self._last_sent: dict[str, dict] = {}
        #: Asks the service for the show of the podcast episode a room plays
        #: (set by the app, which has the service lookup); see PODCAST_SHOWS.
        self.podcast_show: Callable[[str], Awaitable[str]] | None = None
        #: The service's whole description of what a room plays (main.py), for
        #: a track the speaker holds undescribed (BARE_TRACKS).
        self.track_details: Callable[[str], Awaitable[dict]] | None = None
        self._podcast_asked: set[str] = set()
        self._topology_lock = asyncio.Lock()
        self._retopology: asyncio.Task | None = None
        #: Set when topology events arrive during a refresh; see
        #: _on_topology_event.
        self._retopology_again = False
        #: What each player's last topology event said, by property, as far as
        #: Sonora takes anything from it (_is_topology_news).
        self._topology_said: dict[str, dict[str, object]] = {}
        #: Whether each room was last said to be at rest (_check_idle).
        self._idle: dict[str, bool] = {}
        #: When the network was last looked at as a whole, by the time of day.
        self._looked_at = 0.0
        self._looks: asyncio.Task | None = None
        #: (household id, ZoneGroupState, when) of the last regroup applied
        #: straight from an event; see _apply_topology.
        self._last_evented_topology: tuple[str, str, float] | None = None
        #: Pending service-list refresh; see _note_service_change.
        self._services_refresh: asyncio.Task | None = None
        #: Looking again for speakers that start-up did not find.
        self._searching: asyncio.Task | None = None
        #: Set once the first picture of the network is in, or the first look
        #: has ended with none: whoever serves the state waits on it, so a
        #: client that connects during start-up is not told there are no
        #: rooms.
        self.ready = asyncio.Event()
        #: Rooms still being read, and subscriptions still being taken out,
        #: after a refresh stopped waiting for them.
        self._late_seeds: set[asyncio.Task] = set()
        self._late_subs: set[asyncio.Task] = set()
        self._patient_refresh: asyncio.Task | None = None
        #: Re-reading the format on soundbars playing their TV input.
        self._tv_formats: asyncio.Task | None = None
        self._batteries: asyncio.Task | None = None
        self._max_volumes: asyncio.Task | None = None
        self._track_ends: asyncio.Task | None = None
        #: Hosts that answered the battery page with no battery: a speaker
        #: does not grow one, so it is not asked again until it changes address.
        self._no_battery: set[str] = set()

    # -- lifecycle -----------------------------------------------------------

    async def start(self) -> None:
        await self.events.start()
        self.events.on("AVTransport", self._on_transport)
        self.events.on("RenderingControl", self._on_rendering)
        self.events.on("GroupRenderingControl", self._on_group_rendering)
        self.events.on("DeviceProperties", self._on_device_properties)
        self.events.on("AudioIn", self._on_audio_in)
        self.events.on("ZoneGroupTopology", self._on_topology_event)
        self.events.on("AlarmClock", self._on_alarm_clock)
        self.events.on("ContentDirectory", self._on_content_directory)
        self.events.on("MusicServices", self._on_music_services)
        self.events.on("SystemProperties", self._on_system_properties)
        try:
            await self.refresh()
        finally:
            self.ready.set()
            # A machine that boots before its network is up finds nothing,
            # and nothing looked again until someone pressed "Search again"
            # (found in review). So it keeps looking, less often each time.
            if not self.households:
                self._searching = asyncio.create_task(self._search_until_found())
        self._read_directories()
        self._tv_formats = asyncio.create_task(self._watch_tv_formats(), name="tv-formats")
        self._batteries = asyncio.create_task(self._watch_batteries(), name="batteries")
        self._max_volumes = asyncio.create_task(self._watch_max_volumes(), name="max-volumes")
        self._track_ends = asyncio.create_task(self._watch_track_ends(), name="track-ends")
        self._looks = asyncio.create_task(self._look_now_and_then(), name="looks")

    async def _refresh_patiently(self) -> None:
        """Look again, giving the players the first look hurried past the
        long wait a slow one needs to describe itself."""
        try:
            await self.refresh()
        except Exception as exc:
            log.info("the second look at start-up failed: %s", exc)

    #: How long after one look at the whole network the next is due where
    #: nothing has called for it, and where a speaker could not be described.
    LOOK_EVERY_S = 3600.0
    LOOK_SOONER_S = 1800.0

    async def _look_now_and_then(self, every: float = 60.0) -> None:
        """Look at the whole network once an hour, for what no speaker
        announces: another system set up beside this one, or explicit content
        turned on or off in a Sonos app.

        The hour is one by the time of day. The clock that waits go by stands
        still while the machine sleeps, and an hour of it can take days on a
        laptop. A clock set back counts as an hour gone by."""
        while True:
            await asyncio.sleep(every)
            due = self.LOOK_SOONER_S if getattr(self.registry, "_down", None) else self.LOOK_EVERY_S
            if not self.households or 0 <= time() - self._looked_at < due:
                continue
            try:
                await self.refresh()
            except Exception:
                log.exception("the hourly look at the network failed")

    def _read_directories(self) -> None:
        # Each household's service directory is read now, behind start-up,
        # so the first page to ask for the service list finds it waiting
        # rather than paying a first read of its own (about five seconds).
        # What the rooms play may have had one read already.
        for household in self.households.values():
            if household.id not in self._directories:
                self._directory_read(household)

    async def _watch_tv_formats(self, every: float = 5.0) -> None:
        """Keep the format a soundbar's TV input carries current.

        HTAudioIn is not evented: it was read only when the home-theater
        transport changed, and a TV going from a stereo menu to a 5.1 film
        changes the format without touching the transport. So a coordinator
        on its TV input is read again every few seconds, on the LAN only.
        """
        while True:
            await asyncio.sleep(every)
            for state in list(self.zones.values()):
                if not (state.online and state.is_coordinator
                        and state.transport.is_home_theater):
                    continue
                try:
                    info = await self.soap.call(
                        state.host, const.DEVICE_PROPERTIES, "GetZoneInfo")
                except Exception:
                    continue
                code = _as_int(info.get("HTAudioIn", ""), -1)
                code = None if code < 0 else code
                if code != state.ht_audio_in:
                    state.ht_audio_in = code
                    # A new format is often a TV coming on or going off, which
                    # is when the input's name and signal change too.
                    await self._read_tv_input(state)
                    try:
                        await self._publish_zone(state)
                    except Exception:
                        log.exception("publishing %s's TV format failed", state.name)

    #: How far past its end a playing track is counted before its position is
    #: read again, and how soon the same room may be read again after that.
    TRACK_END_GRACE = 1.5
    TRACK_END_AGAIN = 5.0

    async def _watch_track_ends(self, every: float = 1.0) -> None:
        """Read a room's position again when its track has run past its end.

        The position is not evented, and a track that starts over says
        nothing else either: with Repeat One on, the same track plays again
        with no change of track to report, and every client went on counting
        from the first reading, to the end of the song and then stuck there.
        So a playing track that should have ended by now, and has not been
        replaced, is asked where it is.
        """
        asked: dict[str, float] = {}
        while True:
            await asyncio.sleep(every)
            now = monotonic()
            for state in list(self.zones.values()):
                transport = state.transport
                if not (state.online and state.is_coordinator and transport.state == "PLAYING"
                        and transport.position_read_at):
                    continue
                length = _clock_seconds(transport.track_duration or "")
                at = _clock_seconds(transport.rel_time or "")
                if not length or at is None:
                    continue
                if at + (now - transport.position_read_at) < length + self.TRACK_END_GRACE:
                    continue
                if now - asked.get(state.uuid, 0.0) < self.TRACK_END_AGAIN:
                    continue
                asked[state.uuid] = now
                try:
                    await self.repost_position(state.uuid)
                except Exception:
                    log.exception("reading %s's position at its track's end failed", state.name)

    async def _watch_batteries(self, every: float = 60.0) -> None:
        """Keep each portable room's battery current.

        Nothing about the battery is evented that Sonora subscribes to, and a
        level moves slowly, so each player is asked once a minute, on the LAN.
        A player that answers with no battery is not asked again.
        """
        await asyncio.sleep(3)
        while True:
            for state in list(self.zones.values()):
                try:
                    await self._read_battery(state)
                except Exception:
                    log.exception("reading %s's battery failed", state.name)
                if state.features is None and state.online:
                    try:
                        await self._read_features(state)
                    except Exception:
                        log.exception("reading %s's features failed", state.name)
            await asyncio.sleep(every)

    async def _read_features(self, state: ZoneState) -> None:
        """Publish what the player declares it can do, so a setting it lacks
        is not offered: a Roam 2 answers the height EQ read like any S2
        player, but declares no HEIGHT_CHANNEL_TUNING (2026-10-05)."""
        features = sorted(await self.device_features(state.uuid))
        state.features = features
        if "MONO_SPEAKER" in features and not state.paired:
            state.has_balance = False
        await self._publish_zone(state)

    async def _read_battery(self, state: ZoneState) -> None:
        zone = None
        for household in self.households.values():
            zone = next((z for z in household.visible_zones if z.uuid == state.uuid), None)
            if zone is not None:
                break
        hosts = [p.host for p in (zone.players if zone else []) if p.host] or [state.host]
        readings = []
        for host in hosts:
            if host in self._no_battery:
                continue
            try:
                async with self._session.get(f"http://{host}:1400/status/batterystatus",
                                             timeout=aiohttp.ClientTimeout(total=4)) as resp:
                    if resp.status != 200:
                        continue
                    reading = parse_battery(await resp.text())
            except Exception:
                continue        # asleep or unreachable: keep what was read last
            if reading is None:
                self._no_battery.add(host)
            else:
                readings.append(reading)
        battery = lowest(readings)
        if battery is None and any(h not in self._no_battery for h in hosts):
            return              # a portable one did not answer this time
        if battery != state.battery:
            state.battery = battery
            await self._publish_zone(state)

    async def device_features(self, uuid: str) -> set[str]:
        """The features a player declares in its own /info (``deviceFeatures``):
        HEIGHT_CHANNEL_TUNING, PORTABLE, DOLBY_ATMOS and the like. Empty when
        it publishes none (the S1 train has no such list)."""
        household, player = self.player_record(uuid)
        if player is None:
            return set()
        cached = self._player_info.get(uuid)
        if cached is None or monotonic() - cached[0] > self.PLAYER_INFO_TTL:
            device: dict = {}
            try:
                async with self._session.get(f"http://{player.host}:1400/info",
                                             timeout=aiohttp.ClientTimeout(total=4)) as resp:
                    if resp.status == 200:
                        device = (await resp.json(content_type=None)).get("device") or {}
            except Exception as exc:
                log.info("no /info from %s: %s", player.host, exc)
            cached = (monotonic(), device)
            if device:
                self._player_info[uuid] = cached
        return {str(f.get("name", "")) for f in (cached[1].get("deviceFeatures") or [])
                if isinstance(f, dict)}

    async def device_capabilities(self, uuid: str) -> set[str]:
        """The capabilities a player lists in its /info: PLAYBACK, HT_PLAYBACK,
        IR_CONTROL, LINE_IN and the like. Unlike deviceFeatures, S1 players
        publish these too."""
        await self.device_features(uuid)        # fills the /info cache
        cached = self._player_info.get(uuid)
        return {str(c) for c in ((cached[1].get("capabilities") if cached else None) or [])}

    async def _search_until_found(self, first: float = 10.0, longest: float = 300.0) -> None:
        wait = first
        while not self.households:
            await asyncio.sleep(wait)
            wait = min(wait * 2, longest)
            if self.households:
                break          # "Search again" found them meanwhile
            log.info("no speakers found yet; looking again")
            try:
                await self.refresh(unless_found=True)
            except Exception as exc:
                log.info("looking for speakers failed: %s", exc)
        self._read_directories()

    async def stop(self) -> None:
        if self._searching is not None:
            self._searching.cancel()
        if self._patient_refresh is not None:
            self._patient_refresh.cancel()
        for task in (*self._late_seeds, *self._late_subs):
            task.cancel()
        if self._tv_formats is not None:
            self._tv_formats.cancel()
        if self._batteries is not None:
            self._batteries.cancel()
        if self._max_volumes is not None:
            self._max_volumes.cancel()
        if self._track_ends is not None:
            self._track_ends.cancel()
        if self._looks is not None:
            self._looks.cancel()
        if self._retopology is not None:
            self._retopology.cancel()
        if self._services_refresh is not None:
            self._services_refresh.cancel()
        for task in self._asking.values():
            task.cancel()
        if self._token_writer is not None:
            await self._token_writer
        await self.events.stop()
        await self.cloud.close()
        await self.library_files.servers.close()

    async def refresh(self, *, unless_found: bool = False) -> None:
        """Rediscover the network and rebuild state from scratch.

        ``unless_found``: only if no speakers are known by the time this
        look's turn comes. The search that keeps looking after a start with
        no network waits its turn behind a refresh asked for meanwhile, and
        once that one has found the speakers a second whole look gains
        nothing.
        """
        async with self._topology_lock:
            if unless_found and self.households:
                return
            started = monotonic()
            # Until a look has found the speakers, it does not wait out a
            # player that is slow to describe itself (20 s more): the rooms
            # that answered are shown, and that player is asked again on a
            # look behind this one. That holds for the first look after
            # start-up, and for the first that finds anything when start-up
            # came before the network.
            first = not self.households
            self.registry.patient = not first
            try:
                households = await self.registry.discover()
            finally:
                self.registry.patient = True
            # A regroup evented while this read was under way is newer than
            # what it read; put it back rather than flick the rooms back to
            # the old grouping until the next refresh.
            evented = self._last_evented_topology
            if evented and evented[2] > started and evented[0] in households:
                household = households[evented[0]]
                players, groups, _ = parse_zone_group_state(evented[1])
                if set(players) <= set(household.players):
                    household.groups = remap_groups(groups, household.zones, household.players)
            self._fill_from_known(households)
            self._rebuild_zones(households)
            await self._seed_state()
            await self._subscribe_all(households)
        await self._read_content_filtering()
        self._looked_at = time()
        self._last_sent.clear()
        self.ready.set()
        await self._broadcast({"type": "snapshot", "data": self.snapshot()})
        if first and households and getattr(self.registry, "hurried", None) \
                and (self._patient_refresh is None or self._patient_refresh.done()):
            self._patient_refresh = asyncio.create_task(
                self._refresh_patiently(), name="patient-refresh")

    def filtering(self, household_id: str) -> bool:
        """Whether that household filters explicit content, as last read."""
        return self._filtering.get(household_id, False)

    def note_filtering(self, household_id: str, on: bool) -> None:
        """Remember what a speaker just said, so browsing carries the same."""
        if household_id:
            self._filtering[household_id] = on

    async def _read_content_filtering(self) -> None:
        """Note each household's explicit-content setting.

        Held here rather than fetched per call because every SMAPI request
        carries it (see ``SmapiClient``), and because a household that will
        not answer should cost one read per refresh rather than one per
        browse. Unknown reads as off, which is what a controller that cannot
        see the setting has to assume.
        """
        for household in self.households.values():
            hosts = sorted((p.host for p in household.players.values() if p.online and p.host),
                           key=self.soap.is_silent)
            if not hosts:
                continue
            try:
                text, _ = await self.read_household_setting(hosts, EXPLICIT_FILTERING)
            except SettingsError as exc:
                log.info("content filtering unknown for %s (%s)",
                         household.id[:22], exc)
                continue
            self._filtering[household.id] = HouseholdSettings.read_bool_text(text)

    async def read_household_setting(self, hosts: list[str], setting) -> tuple[str, str]:
        """A household setting and the player that gave it, asking ``hosts``
        in turn. Any player of the household answers the same, so one that
        does not answer is passed over and steered around afterwards; one
        that answers with a refusal has answered. Every player but the last
        gets one short try. The read used to go to one player, and the S1
        system's filtering showed "could not be read" whenever that player
        let 8 seconds pass."""
        last: Exception | None = None
        for index, host in enumerate(hosts):
            final = index == len(hosts) - 1
            try:
                text = await self.hhsettings.read(host, setting, timeout=None if final else 4.0)
            except SettingsUnanswered as exc:
                self.soap.mark_silent(host)
                last = exc
                continue
            return text, host
        raise last if last is not None else SettingsError("no player to ask")

    @property
    def households(self) -> dict[str, Household]:
        return self.registry.households

    def ordered_households(self) -> list[Household]:
        """Households in a stable order.

        Discovery returns them in whatever sequence the network answered,
        which reshuffles every view between refreshes. Order by generation,
        oldest first, since S1 is the system this project exists to serve.
        """
        return sorted(
            self.households.values(),
            key=lambda household: (household.generation, household.id),
        )

    # -- state assembly ------------------------------------------------------

    def _rebuild_zones(self, households: dict[str, Household]) -> None:
        zones: dict[str, ZoneState] = {}
        host_map: dict[str, str] = {}

        for household in households.values():
            for zone in household.visible_zones:
                group = household.group_for_zone(zone.uuid)
                existing = self.zones.get(zone.uuid)
                state = ZoneState(
                    uuid=zone.uuid,
                    name=zone.name,
                    host=zone.primary.host,
                    model=model_label(zone.primary.model, zone.primary.model_number, getattr(zone.primary, 'series_id', '')),
                    model_number=zone.primary.model_number,
                    generation=zone.primary.generation,
                    software_version=zone.primary.software_version,
                    online=zone.primary.online,
                    paired=zone.is_paired,
                    has_balance=has_balance(zone.is_paired, zone.primary.model_number),
                    topology_label=zone.topology_label,
                    room_icon=zone.primary.icon,
                    supports_line_in=zone.primary.supports_line_in,
                    group_id=group.id if group else "",
                    is_coordinator=bool(group and group.coordinator_uuid == zone.uuid),
                    group_members=list(group.zone_uuids) if group else [zone.uuid],
                )
                # Carry forward anything already known so a topology change
                # does not blank the interface while state refills.
                if existing is not None:
                    state.volume = existing.volume
                    state.muted = existing.muted
                    state.bass = existing.bass
                    state.treble = existing.treble
                    state.loudness = existing.loudness
                    state.balance = existing.balance
                    state.channel_left = existing.channel_left
                    state.channel_right = existing.channel_right
                    state.fixed_output = existing.fixed_output
                    state.transport = existing.transport
                    state.group_volume = existing.group_volume
                    state.group_muted = existing.group_muted
                    state.radio = existing.radio
                    state.display_version = existing.display_version
                    # The cloud names a television input only when it
                    # changes, so a rebuild that dropped it left a soundbar
                    # on HDMI showing a bare "TV" until the next switch.
                    state.ht_audio_in = existing.ht_audio_in
                    state.last_play_state = existing.last_play_state
                    state.ht_input = existing.ht_input
                    state.ht_signal = existing.ht_signal
                    state.ht_input_seen = existing.ht_input_seen
                    state.battery = existing.battery
                    state.features = existing.features
                    if existing.features and "MONO_SPEAKER" in existing.features and not zone.is_paired:
                        state.has_balance = False
                known = self._muse_status.get(state.group_id) or self._muse_status.get(zone.uuid)
                if not state.ht_input and state.is_coordinator and known is not None:
                    # A room first seen after its input was read.
                    status = known
                    state.ht_input, state.ht_signal = status.input, status.signal
                    if status.input and status.signal not in (None, "No Signal"):
                        state.ht_input_seen = status.input
                zones[zone.uuid] = state
                host_map[zone.primary.host] = zone.uuid

        self.zones = zones
        self._host_to_zone = host_map

    #: How long a refresh waits on the rooms' first reads, and then on their
    #: subscriptions, before it publishes what it has. A household answers
    #: both in well under a second; one player that had stopped answering
    #: held every refresh, the one at start-up included, for the two minutes
    #: its calls took to time out one after another.
    SEED_WAIT = 3.0
    SUBSCRIBE_WAIT = 3.0

    async def _seed_state(self) -> None:
        """Fill in state that events will not deliver until something changes.

        A room that has not answered within ``SEED_WAIT``, or whose player
        was already not answering, is read behind the refresh and published
        on its own when it does answer.
        """
        async def one(state: ZoneState) -> None:
            try:
                info = await self.soap.call(
                    state.host, const.DEVICE_PROPERTIES, "GetZoneInfo")
                state.display_version = info.get("DisplaySoftwareVersion", "")
                state.software_version = info.get("SoftwareVersion", "") or state.software_version
                state.ht_audio_in = _as_int(info.get("HTAudioIn", ""), -1)
                if state.ht_audio_in < 0:
                    state.ht_audio_in = None
            except ConnectionError as exc:
                # No answer at all: the calls that follow would each wait out
                # the same timeout. Its subscriptions are taken out again
                # when it is back, and their first events carry this state.
                log.info("seed skipped for %s: %s", state.name, exc)
                return
            except Exception:
                pass
            try:
                volume = await self.soap.call(
                    state.host, const.RENDERING_CONTROL, "GetVolume",
                    {"InstanceID": 0, "Channel": "Master"})
                state.volume = volume.int_("CurrentVolume")
                mute = await self.soap.call(
                    state.host, const.RENDERING_CONTROL, "GetMute",
                    {"InstanceID": 0, "Channel": "Master"})
                state.muted = mute.bool_("CurrentMute")
                if state.has_balance:
                    left = await self.soap.call(state.host, const.RENDERING_CONTROL, "GetVolume",
                                                {"InstanceID": 0, "Channel": "LF"})
                    right = await self.soap.call(state.host, const.RENDERING_CONTROL, "GetVolume",
                                                 {"InstanceID": 0, "Channel": "RF"})
                    state.channel_left = left.int_("CurrentVolume")
                    state.channel_right = right.int_("CurrentVolume")
                    state.balance = _balance_of(state.channel_left, state.channel_right)
            except ConnectionError as exc:
                log.info("volume seed failed for %s: %s", state.name, exc)
                return
            except Exception as exc:
                log.info("volume seed failed for %s: %s", state.name, exc)
            if state.is_coordinator:
                await self._refresh_transport(state)
                await self._read_tv_input(state)

        async def behind(state: ZoneState, reading: asyncio.Future) -> None:
            try:
                await reading
            except Exception as exc:
                log.info("late seed failed for %s: %s", state.name, exc)
                return
            # A refresh since then built the room anew and reads it itself.
            if self.zones.get(state.uuid) is state:
                await self._publish_zone(state)

        def later(state: ZoneState, reading) -> None:
            task = asyncio.ensure_future(behind(state, reading))
            self._late_seeds.add(task)
            task.add_done_callback(self._late_seeds.discard)

        for task in list(self._late_seeds):
            task.cancel()       # they read rooms this refresh has replaced
        prompt: dict[asyncio.Future, ZoneState] = {}
        for state in self.zones.values():
            if not state.online:
                continue
            if self.soap.is_silent(state.host):
                later(state, one(state))
            else:
                prompt[asyncio.ensure_future(one(state))] = state
        if not prompt:
            return
        try:
            done, pending = await asyncio.wait(prompt, timeout=self.SEED_WAIT)
        except asyncio.CancelledError:
            for task in prompt:
                task.cancel()
            raise
        for task in pending:
            later(prompt[task], task)
        if pending:
            log.info("still reading %s; published when read",
                     ", ".join(sorted(prompt[task].name for task in pending)))
        for task in done:
            task.result()

    async def _refresh_transport(self, state: ZoneState, once: bool = False) -> None:
        """Read what a room plays from its speaker. With ``once``, each
        question is put one time, and no answer is raised to the caller."""
        transport = state.transport
        before = (self._told[state.uuid], transport.media_uri, transport.track_uri)
        ask = self.ONCE if once else {}
        try:
            info = await self.soap.call(
                state.host, const.AV_TRANSPORT, "GetTransportInfo",
                {"InstanceID": 0}, **ask)
            asked = monotonic()
            position = await self.soap.call(
                state.host, const.AV_TRANSPORT, "GetPositionInfo",
                {"InstanceID": 0}, **ask)
            read_at = (asked + monotonic()) / 2
            settings = await self.soap.call(
                state.host, const.AV_TRANSPORT, "GetTransportSettings",
                {"InstanceID": 0}, **ask)
            media = await self.soap.call(
                state.host, const.AV_TRANSPORT, "GetMediaInfo",
                {"InstanceID": 0}, **ask)
        except Exception as exc:
            if once and isinstance(exc, ConnectionError):
                raise
            log.info("transport seed failed for %s: %s", state.name, exc)
            return
        if (before != (self._told[state.uuid], transport.media_uri, transport.track_uri)
                or self._press_on(state) is not None):
            # The speaker has said what it is doing since the first of these
            # was asked, or been told what to do, and that is the later word.
            # A slow one takes seconds over the four, and a room paused
            # meanwhile went back to playing.
            return

        if media.get("CurrentURI", "") != transport.media_uri:
            self._forget_source(transport)
        transport.media_uri = media.get("CurrentURI", "")
        described = media.get("CurrentURIMetaData", "")
        self._apply_media_metadata(transport, described)
        if described and described != "NOT_IMPLEMENTED":
            # Kept as an event's is, so that a station's picture is its own
            # here too, with no question to its service.
            state.media_metadata, state.media_metadata_uri = described, transport.media_uri
        transport.state = info.get("CurrentTransportState", transport.state)
        transport.status = info.get("CurrentTransportStatus", transport.status)
        transport.play_mode = settings.get("PlayMode", transport.play_mode)
        transport.track_number = position.int_("Track")
        transport.track_duration = position.get("TrackDuration", "")
        prev_track = transport.track_uri
        transport.track_uri = position.get("TrackURI", "")
        if transport.track_uri != prev_track:
            transport.audio_mime = ""
            transport.song_before = None
        self._name_service(transport)
        transport.rel_time = position.get("RelTime", "")
        transport.position_read_at = read_at
        transport.position_exact = False
        transport.position_waiting = False
        (transport.can_pause, transport.can_seek,
         transport.can_next, transport.can_previous, transport.can_stop) = await self._transport_actions(state.host, **ask)
        if position.get("TrackMetaData") or transport.track_uri:
            self._apply_track_metadata(transport, position.get("TrackMetaData", ""))
        else:
            self._forget_track(transport, again=not prev_track)
            self._name_station(transport)
        if transport.track_uri != prev_track:
            # The badge is the service's word on one track; the next track
            # has none until its own answer arrives, and a library file
            # never gets one.
            if not transport.handed_over:
                transport.explicit = None
        if transport.track_uri != prev_track or not transport.provider_art_uri:
            self._track_changed(state)
        if transport.track_uri != prev_track:
            self._audio_changed(state)

    #: How read_room puts a question: one time, with no bearing on where
    #: other questions go if nothing comes back.
    ONCE = {"retries": 0, "steer": False}
    #: How long it gives the speakers for each of its two steps.
    ROOM_READ_S = 4.0

    async def read_room(self, uuid: str) -> dict:
        """Read one room from its speakers now, and answer with it as it then
        stands, in the form of a ``zone`` message.

        For a client whose machine has just come back on the network. It may
        hold the room as it was hours ago, and a volume worked out from that
        one can be far too loud; and since nothing is sent where nothing has
        changed, it cannot tell that from a room not read yet. What has
        changed is published before the answer.

        The room's own speaker says how the rooms are grouped, and the lead
        of its group what plays. No answer in time is a ConnectionError, for
        the caller to ask again.
        """
        async def level(state: ZoneState, held: str, service: const.Service, action: str) -> None:
            before = getattr(state, held)
            args = {"InstanceID": 0, "Channel": "Master"} if service is const.RENDERING_CONTROL else {"InstanceID": 0}
            try:
                said = await self.soap.call(state.host, service, action, args, **self.ONCE)
            except SoapFault as exc:
                log.info("%s would not say: %s", state.name, exc)
                return
            # The room may have been built anew since, and an event that came
            # meanwhile is the later word.
            now = self.zones.get(state.uuid)
            if now is not None and getattr(now, held) == before:
                setattr(now, held, said.bool_("CurrentMute", before) if isinstance(before, bool)
                        else said.int_("CurrentVolume", before))

        room = self.zone(uuid)
        try:
            async with asyncio.timeout(self.ROOM_READ_S):
                said = await self.soap.call(room.host, const.ZONE_GROUP_TOPOLOGY, "GetZoneGroupState", **self.ONCE)
            grouping = said.get("ZoneGroupState", "")
            if grouping and not await self._apply_topology(room.host, grouping):
                # More than the grouping is new: a name, an address, a pair.
                # One look serves all who ask.
                if self._retopology is None or self._retopology.done():
                    self._retopology = asyncio.create_task(self._debounced_retopology())
                await asyncio.wait({self._retopology})
            room, lead = self.zone(uuid), self.coordinator_of(uuid)
            async with asyncio.timeout(self.ROOM_READ_S):
                await asyncio.gather(
                    level(room, "volume", const.RENDERING_CONTROL, "GetVolume"),
                    level(room, "muted", const.RENDERING_CONTROL, "GetMute"),
                    level(lead, "group_volume", const.GROUP_RENDERING_CONTROL, "GetGroupVolume"),
                    level(lead, "group_muted", const.GROUP_RENDERING_CONTROL, "GetGroupMute"),
                    self._refresh_transport(lead, once=True))
        except TimeoutError:
            raise ConnectionError(f"{room.name} could not be read within {self.ROOM_READ_S:.0f} s") from None
        await self._publish_zone(lead)
        await self._publish_zone(room)
        self._follow_reading(self.zones.get(lead.uuid, lead))
        return self._zone_payload(self.zone(uuid))

    def _track_changed(self, state: ZoneState) -> None:
        """A new track: drop the old provider art and go and ask for the new."""
        transport = state.transport
        transport.provider_art_uri = ""
        old = self._art_tasks.pop(state.uuid, None)
        if old is not None and not old.done():
            old.cancel()
        # Warm the picture cache with the speaker's copy now, so the first
        # window to ask -- or the Mini Controller opening later -- gets it at
        # once rather than after the speaker's own slow fetch.
        self.prefetch_art(self.speaker_art_url(state), first=True)
        item_id = smapi_item_id(transport.track_uri or "")
        brought = transport.album_art_uri.startswith(("http://", "https://"))
        if transport.service_id and item_id and transport.handed_over:
            keep_given_song(transport.service_id, SmapiItem(
                id=item_id, title=transport.title, item_type="track", artist=transport.artist,
                album=transport.album, art=transport.album_art_uri if brought else "", explicit=transport.explicit))
        if transport.service_id and item_id and not (transport.handed_over and brought):
            self._art_tasks[state.uuid] = asyncio.create_task(
                self._resolve_provider_art(state, transport.track_uri))
        elif transport.source in _RADIO_SOURCES:
            # A station plays a bare stream, which names no item to ask the
            # service about, so its picture came only through the speaker's
            # proxy. NTS's often took 5 s there and then failed (404 on half
            # its stations, 2026-11-07) while the S1 app showed the art at
            # once. The station's own picture stands in: the one its DIDL
            # carries (Sonora's and the apps' both name it), or else the
            # service's answer for the station itself.
            if self._use_station_art(state):
                pass
            elif transport.service_id and _station_id(transport.media_uri or ""):
                self._art_tasks[state.uuid] = asyncio.create_task(
                    self._resolve_provider_art(state, transport.track_uri,
                                               _station_id(transport.media_uri or "")))

    @staticmethod
    def _note_service_audio(transport: TransportState, item) -> None:
        """Keep what a service's answer says about the audio: a station's
        type and bitrate. A track's type is the speaker's to say."""
        if transport.source not in _RADIO_SOURCES:
            return
        mime = audiofacts.clean_mime(getattr(item, "mime_type", ""))
        if mime and not transport.audio_mime:
            transport.audio_mime = mime
        if getattr(item, "bitrate", 0):
            transport.audio_bitrate = audiofacts.kbps(item.bitrate) or transport.audio_bitrate

    def _audio_changed(self, state: ZoneState) -> None:
        """A new track: what was known of the last one's bitrate and sample
        format goes, and the new one's is asked for."""
        transport = state.transport
        transport.audio_codec = ""
        transport.audio_bitrate = None
        transport.audio_bit_depth = None
        transport.audio_sample_rate = None
        transport.audio_lossless = None
        transport.audio_variable = None
        transport.audio_pending = False
        old = self._audio_tasks.pop(state.uuid, None)
        if old is not None and not old.done():
            old.cancel()
        if not transport.track_uri or not state.is_coordinator:
            return
        if transport.source in ("tv", "line_in", "grouped", "idle"):
            return
        transport.audio_pending = True
        # A station the art lookup is already asking its service about gets
        # its audio from that same answer.
        art = self._art_tasks.get(state.uuid)
        asked = art is not None and not art.done()
        self._audio_tasks[state.uuid] = asyncio.create_task(
            self._resolve_audio(state, transport.track_uri, station_asked=asked))

    async def _resolve_audio(self, state: ZoneState, track_uri: str, station_asked: bool) -> None:
        """Work out what the playing audio is.

        Sonora reads the opening of the audio itself (audioheader.py), which
        answers the same way for an S1 player and an S2 one. Where that is
        not to be had, whoever else states a fact fills it: an S2 player's
        quality block, or a service's word on its station. One reading per
        track, and none where nobody would answer."""
        transport = state.transport
        try:
            household = self.household_of(state.uuid)
            found = await self._measure_audio(state, household, track_uri)
            if transport.track_uri != track_uri:
                return
            if (household is not None and household.generation == "S2"
                    and not transport.audio_sample_rate):
                found = await self._read_quality(state, household, track_uri) or found
            if (not transport.audio_bitrate and not station_asked
                    and transport.source in ("service_stream", "service_hls")):
                found = await self._read_station_audio(state, household, track_uri) or found
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            log.info("no audio facts for %s: %s", state.name, exc)
        # Published whether or not anything was found: the page has been
        # holding its badges for this.
        if transport.track_uri == track_uri:
            transport.audio_pending = False
            await self._publish_zone(state)

    async def _measure_audio(self, state: ZoneState, household, track_uri: str) -> bool:
        """Read the playing audio's own header and keep what it states."""
        transport = state.transport
        facts = self._audio_read.get(track_uri)
        if facts is None:
            url, headers = await self._audio_address(state, household, track_uri)
            if not url:
                return False
            facts = await self._read_header(url, headers, float(_seconds(transport.track_duration or "")))
            # A live stream is read afresh each time it starts; a track's
            # file does not change.
            if facts and transport.source not in _RADIO_SOURCES:
                if len(self._audio_read) > 512:
                    self._audio_read.clear()
                self._audio_read[track_uri] = facts
        if not facts or transport.track_uri != track_uri:
            return False
        transport.audio_codec = facts.codec
        transport.audio_bitrate = facts.bitrate or transport.audio_bitrate
        transport.audio_sample_rate = facts.sample_rate or None
        transport.audio_bit_depth = facts.bit_depth or None
        transport.audio_lossless = facts.lossless
        transport.audio_variable = facts.variable
        return True

    @staticmethod
    def _playing_account(transport: TransportState, track_uri: str) -> str:
        """Which of its service's accounts the playing track is, by its address
        or, for a station's track that names none, by the station's."""
        return smapi_account_serial(track_uri) or smapi_account_serial(transport.media_uri or "")

    async def _audio_address(self, state: ZoneState, household, track_uri: str) -> tuple[str, dict]:
        """Where the playing audio is fetched from, and the headers its
        service wants sent: a plain station's own address, or the one a
        service gives for its track or station, asked for as a player asks.
        ("", {}) for what has no address Sonora may read: a library file,
        which is on a share only the players hold the login for, and a
        service that keeps its audio to its own player."""
        transport = state.transport
        # An address the players themselves fetch as it stands: a plain
        # station's, or a service's track handed over as a bare web address.
        direct = audiofacts.stream_url(track_uri)
        if direct or transport.source == "radio":
            return direct, {}
        sid = transport.service_id
        # A track names its item; a station's stream is its own URI.
        item_id = smapi_item_id(track_uri) or _station_id(track_uri)
        if not sid or not item_id or household is None:
            return "", {}
        if self._audio_refused.get(sid, 0) > monotonic():
            return "", {}
        service = await self._service_by_id(household, sid)
        if service is None:
            return "", {}
        creds = await self.item_login(household, service, self._playing_account(transport, track_uri))
        if service.auth != "Anonymous" and not creds.get("token"):
            return "", {}
        try:
            answer = await self.smapi.get_media_uri(
                endpoint=service.endpoint, service_name=service.name,
                item_id=item_id, household_id=household.id,
                token=creds.get("token", ""), key=creds.get("key", ""),
                device_id=await self.device_serial(household))
        except SmapiError as exc:
            if exc.refresh is None:
                self._audio_refused[sid] = monotonic() + ART_FAULT_QUIET_S
            return "", {}
        url = str(answer.get("url") or "")
        if not re.match(r"https?://", url, re.I):
            # The service's own scheme, for its own player (Spotify's): it
            # will answer the same for every track, so it is not asked again.
            self._audio_refused[sid] = monotonic() + ART_FAULT_QUIET_S
            return "", {}
        return url, dict(answer.get("headers") or {})

    async def audio_header(self, url: str, headers: dict | None = None, duration: float = 0.0) -> dict:
        """What the audio at ``url`` is, read from its opening, as the facts
        a room's transport carries. For the room that plays in the page,
        whose audio Sonora resolved and can read as it reads a speaker's."""
        return audiofacts.as_dict(await self._read_header(url, dict(headers or {}), max(0.0, float(duration or 0.0))))

    #: How long the opening of a stream is waited for, in all.
    HEADER_WAIT = 8.0

    async def _read_header(self, url: str, headers: dict, duration: float, depth: int = 0) -> audioheader.AudioFacts:
        """Fetch the first bytes at ``url`` and read them. A playlist is
        followed to the audio it names."""
        if not await asyncio.to_thread(fetchguard.safe_to_fetch, url):
            return audioheader.AudioFacts()
        asked = {**headers, "Range": f"bytes=0-{audioheader.HEAD_BYTES - 1}"}
        head = b""
        async with self._outward.get(url, headers=asked,
                                     timeout=aiohttp.ClientTimeout(total=self.HEADER_WAIT)) as resp:
            if resp.status >= 400:
                return audioheader.AudioFacts()
            total = 0
            ranged = resp.headers.get("Content-Range", "").rsplit("/", 1)
            if len(ranged) == 2 and ranged[1].isdigit():
                total = int(ranged[1])
            elif resp.status == 200 and resp.headers.get("Content-Length", "").isdigit():
                total = int(resp.headers["Content-Length"])
            stated = audiofacts.kbps(resp.headers.get("icy-br"))
            try:
                while len(head) < audioheader.HEAD_BYTES:
                    chunk = await resp.content.read(audioheader.HEAD_BYTES - len(head))
                    if not chunk:
                        break
                    head += chunk
                    # A live stream has no end to wait for, and its frames
                    # say all there is to say well within this much.
                    if not total and len(head) >= 24 * 1024:
                        break
            except asyncio.TimeoutError:
                # A live stream that sends slowly: what came is read.
                pass
            ranged_read = resp.status == 206
        # A tag longer than the read leaves no audio in it: the read is made
        # again from where the tag ends, and the tag is not counted as audio.
        tag = audioheader.tag_length(head)
        if tag and tag + 8192 > len(head) and ranged_read:
            after = {**headers, "Range": f"bytes={tag}-{tag + audioheader.HEAD_BYTES - 1}"}
            try:
                async with self._outward.get(url, headers=after,
                                             timeout=aiohttp.ClientTimeout(total=self.HEADER_WAIT)) as more:
                    if more.status == 206:
                        head = await more.content.read(audioheader.HEAD_BYTES)
                        while len(head) < audioheader.HEAD_BYTES:
                            chunk = await more.content.read(audioheader.HEAD_BYTES - len(head))
                            if not chunk:
                                break
                            head += chunk
                        total = max(0, total - tag)
            except (aiohttp.ClientError, asyncio.TimeoutError):
                pass
        if depth < 2:
            for target in audioheader.playlist_targets(head)[:3]:
                facts = await self._read_header(target, {}, duration, depth + 1)
                if facts:
                    return facts
        facts = audioheader.read(head, total, duration)
        # An HLS playlist that does not name its encoding: its first entry is
        # a variant's playlist or a piece of the audio, and says.
        onward = audioheader.hls_first_entry(head) if not facts.codec else ""
        if onward and depth < 3:
            # A media playlist whose audio is in MP4 fragments names an
            # opening piece that describes them; the fragments themselves
            # say nothing. Either way a piece's size over the seconds it
            # plays for is the rate, where nothing states one.
            opening, piece, seconds = audioheader.hls_pieces(head)
            base = str(resp.url)
            deeper = audioheader.AudioFacts()
            if opening:
                deeper = await self._read_header(urljoin(base, opening), headers, 0.0, depth + 1)
                if deeper.codec and not deeper.bitrate and not facts.bitrate and piece and seconds > 1:
                    sized = await self._read_header(urljoin(base, piece), headers, seconds, depth + 1)
                    deeper.bitrate = audioheader.nominal(sized.bitrate) if sized.bitrate else 0
            if not deeper.codec:
                deeper = await self._read_header(urljoin(base, onward), headers, seconds, depth + 1)
            if deeper:
                deeper.bitrate = facts.bitrate or deeper.bitrate
                return deeper
        if facts and not facts.bitrate and stated:
            facts.bitrate = stated
        return facts

    #: A playbackMetadata answer can still be about the last track just
    #: after a change; it is asked again this many times, this far apart.
    QUALITY_TRIES = 3
    QUALITY_EVERY = 1.5

    async def _read_quality(self, state: ZoneState, household, track_uri: str) -> bool:
        """An S2 player's bit depth, sample rate, and lossless flag for the
        track, from the player's own API on the LAN. UPnP has no such field."""
        group = household.group_for_zone(state.uuid)
        if group is None or not getattr(group, "id", ""):
            return False
        url = (f"http://{state.host}:{const.SONOS_PORT}/api/v1/households/local/groups/"
               f"{quote(group.id, safe='')}/playbackMetadata")
        headers = {"X-Sonos-Api-Key": const.SONORA_API_KEY, "X-Sonos-SWGen": "2"}
        transport = state.transport
        for attempt in range(self.QUALITY_TRIES):
            if attempt:
                await asyncio.sleep(self.QUALITY_EVERY)
            if transport.track_uri != track_uri:
                return False
            async with self._session.get(url, headers=headers,
                                         timeout=aiohttp.ClientTimeout(total=5)) as resp:
                if resp.status != 200:
                    return False
                body = await resp.json(content_type=None)
            facts = audiofacts.quality_of(body if isinstance(body, dict) else {}, track_uri)
            if facts is None:
                continue
            if transport.track_uri != track_uri or not facts:
                return False
            transport.audio_bit_depth = facts.get("bit_depth")
            transport.audio_sample_rate = facts.get("sample_rate")
            transport.audio_lossless = facts.get("lossless")
            return True
        return False

    async def _read_station_audio(self, state: ZoneState, household, track_uri: str) -> bool:
        """A service's own word on the station playing: its type and bitrate."""
        transport = state.transport
        sid = transport.service_id
        item_id = _station_id(transport.media_uri or "")
        if not sid or not item_id or household is None:
            return False
        fault_key = (sid, transport.media_uri, True)
        if self._art_faults.get(fault_key, 0) > monotonic():
            return False
        service = await self._service_by_id(household, sid)
        if service is None:
            return False
        creds = await self.item_login(household, service, self._playing_account(transport, track_uri))
        if service.auth != "Anonymous" and not creds.get("token"):
            return False
        try:
            item = await self.smapi.get_media_metadata(
                endpoint=service.endpoint, service_name=service.name,
                item_id=item_id, household_id=household.id,
                token=creds.get("token", ""), key=creds.get("key", ""),
                device_id=await self.device_serial(household))
        except SmapiError as exc:
            if exc.refresh is None:
                self._art_faults[fault_key] = monotonic() + ART_FAULT_QUIET_S
            return False
        if item is None or transport.track_uri != track_uri:
            return False
        before = (transport.audio_mime, transport.audio_bitrate)
        self._note_service_audio(transport, item)
        return before != (transport.audio_mime, transport.audio_bitrate)

    @staticmethod
    def _use_station_art(state: ZoneState) -> bool:
        """Give a station with no picture of its own track the one its own
        DIDL names, if that description is this station's. Whether it did.

        A station that sends each song as a file of its own (JazzGroove.org)
        names the song's cover with it, by its web address, and then nothing
        stands in for it: the station's logo was shown over the cover."""
        transport = state.transport
        if transport.source == "http_stream" and transport.album_art_uri.startswith(("http://", "https://")):
            transport.provider_art_uri = ""
            return False
        if transport.source not in (*_RADIO_SOURCES, "http_stream") or transport.provider_art_uri:
            return bool(transport.provider_art_uri)
        if state.media_metadata_uri != transport.media_uri:
            return False
        art = _station_art(state.media_metadata)
        if art:
            transport.provider_art_uri = art
        return bool(art)

    async def _resolve_provider_art(self, state: ZoneState, track_uri: str,
                                    item_id: str = "") -> None:
        """Ask the service for the playing item's own art.

        The speaker offers art through its /getaa proxy, keyed by the track
        URI, and browsers are sent there first. For some services the proxy
        never has the picture: AccuRadio's answered 404 for whole tracks
        (measured 2026-09-07) while the desktop app showed the cover it had
        read from the service's getMediaMetadata. This reads the same, and
        the front end falls back to it when the speaker's copy fails.
        """
        transport = state.transport
        sid = transport.service_id
        # Asked about the station itself rather than its playing track.
        asks_station = bool(item_id)
        item_id = item_id or smapi_item_id(track_uri)
        household = self.household_of(state.uuid)
        if not sid or not item_id or household is None:
            return
        # A station's tracks can carry one-off ids their service cannot look
        # up. Once it faults on a station it is not asked again for that
        # station's tracks for a while; a queue's tracks are each their own
        # question.
        # A fault on the station itself keeps its own window: AccuRadio
        # faults on its station ids yet answers for every track
        # (2026-11-11), and one window for both left a station's tracks
        # without covers for six hours after it was started.
        # A station whose picture a browse already showed wears it, with no
        # question to the service.
        if asks_station:
            known = self._known_picture(state)
            if known:
                self._wear_station_picture(transport, known)
                await self._publish_zone(state)
                return
        media = transport.media_uri or ""
        fault_key = (sid, track_uri if not media or media.startswith("x-rincon-queue:") else media,
                     asks_station)
        if self._art_faults.get(fault_key, 0) > monotonic():
            return
        service, creds = None, {}
        try:
            service = await self._service_by_id(household, sid)
            if service is None or not (asks_station or (await given_song(self, service, item_id))[1]):
                return
            creds = await self.item_login(household, service, self._playing_account(transport, track_uri))
            if service.auth != "Anonymous" and not creds.get("token"):
                return
            item = await self.smapi.get_media_metadata(
                endpoint=service.endpoint, service_name=service.name,
                item_id=item_id, household_id=household.id,
                token=creds.get("token", ""), key=creds.get("key", ""),
                device_id=await self.device_serial(household))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            if isinstance(exc, SmapiError) and exc.refresh is None:
                if len(self._art_faults) > 512:
                    self._art_faults.clear()
                self._art_faults[fault_key] = monotonic() + ART_FAULT_QUIET_S
            log.info("no provider art for %s (sid %s): %s", state.name, sid, exc)
            if asks_station and service is not None:
                await self._station_picture_from_lists(state, service, item_id, household, creds, track_uri)
            return
        if item is None or transport.track_uri != track_uri:
            return
        # The same answer carries whether the service calls this track
        # explicit, which is what the apps' badge is bound to; it is read here
        # rather than in a second call because it arrives in the same envelope.
        transport.explicit = item.explicit
        self._note_service_audio(transport, item)
        if not item.art:
            if asks_station:
                await self._station_picture_from_lists(state, service, item_id, household, creds, track_uri)
                return
            await self._publish_zone(state)
            return
        transport.provider_art_uri = item.art
        await self._publish_zone(state)

    async def _station_picture_from_lists(self, state: ZoneState, service, station: str,
                                          household, creds: dict, track_uri: str) -> None:
        """A station the service will not describe, looked for in its lists."""
        picture = await self._hunt_picture(service, station, household, creds)
        transport = state.transport
        if picture and transport.track_uri == track_uri and _station_id(transport.media_uri or "") == station:
            self._wear_station_picture(transport, picture)
        await self._publish_zone(state)

    @staticmethod
    def _wear_station_picture(transport: TransportState, picture: str) -> None:
        """The station's own picture, in place of a track's where it has none."""
        if not transport.track_uri:
            transport.album_art_uri = ""
        transport.provider_art_uri = picture

    @staticmethod
    def speaker_art_url(state: ZoneState) -> str:
        """The absolute URL of the art the speaker offers for its track."""
        return SonosController._speaker_url(state, state.transport.album_art_uri or "")

    @staticmethod
    def _speaker_url(state: ZoneState, uri: str) -> str:
        """An art path a speaker reported, as an absolute URL."""
        if not uri:
            return ""
        if uri.startswith(("http://", "https://")):
            return uri
        # A speaker's own paths start with a slash. Any other is a service's
        # own (pictures.py), and no speaker has it.
        return f"http://{state.host}:1400{uri}" if uri.startswith("/") else ""

    def prefetch_art(self, url: str, first: bool = False) -> None:
        """Fetch a picture into the cache in the background, once per URL.
        ``first``: ahead of the covers waiting their turn (ArtCache.get)."""
        if not url or self.art_cache.peek(url) is not None:
            return
        running = self._art_prefetch.get(url)
        if running is not None and not running.done() and not first:
            return
        for key, task in list(self._art_prefetch.items()):
            if task.done():
                self._art_prefetch.pop(key, None)
        self._art_prefetch[url] = asyncio.create_task(self._prefetch(url, first))

    async def _prefetch(self, url: str, first: bool = False) -> None:
        try:
            await self.art_cache.get(url, first=first)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            log.info("art prefetch of %s failed: %s", url[:80], exc)

    def art_url_allowed(self, url: str) -> bool:
        """Only the speakers' own art and the providers' URLs Sonora itself
        recorded may be fetched through /api/art: it must not be a general proxy."""
        if not url.startswith(("http://", "https://")):
            return False
        hosts = {f"http://{z.host}:1400/" for z in self.zones.values() if z.host}
        if any(url.startswith(prefix) for prefix in hosts):
            return True
        # A stream's art can be an absolute URL on some other host (a radio
        # logo, a music bridge on the LAN); what a speaker reports is allowed
        # as it stands, as is the provider URL Sonora read for the track.
        if url in self._vouched_art or url in getattr(self, "_listed_art", ()):
            return True
        return any(url in (self.speaker_art_url(z), z.transport.provider_art_uri)
                   for z in self.zones.values())

    def list_picture(self, url: str) -> None:
        """Vouch for a picture Sonora has just named in a list. A long library
        names thousands, so these are kept apart from the few that must last,
        and in memory only."""
        self._listed_art.pop(url, None)
        self._listed_art[url] = None
        while len(self._listed_art) > 20_000:
            del self._listed_art[next(iter(self._listed_art))]

    def remember_picture(self, url: str) -> None:
        """Vouch for a picture Sonora itself read out of a service.

        No zone reports these, so nothing else in the allow-list covers them:
        the cover of a track the browser room is playing, and the icons a
        service names in its own rating map. Kept in the order they arrived
        and the oldest dropped, so a picture the page is showing now is not
        the one evicted.
        """
        if not url.startswith(("http://", "https://")):
            return
        fresh = url not in self._vouched_art
        self._vouched_art.pop(url, None)
        self._vouched_art[url] = None
        while len(self._vouched_art) > 256:
            del self._vouched_art[next(iter(self._vouched_art))]
        path = getattr(self, "_vouched_path", None)   # absent on a bare test controller
        if fresh and path is not None:
            try:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(json.dumps(list(self._vouched_art)), encoding="utf-8")
            except OSError as exc:
                log.info("could not keep the vouched art list: %s", exc)

    def _read_covers(self) -> dict[str, list[str]]:
        try:
            kept = json.loads(self._covers_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        return {room: entry for room, entry in kept.items()
                if isinstance(entry, list) and len(entry) == 3 and all(isinstance(x, str) for x in entry)} \
            if isinstance(kept, dict) else {}

    def _read_pictures(self) -> dict[str, str]:
        try:
            kept = json.loads(self._pictures_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        if not isinstance(kept, dict):
            return {}
        return {k: v for k, v in kept.items() if isinstance(k, str) and isinstance(v, str)
                and v.startswith(("http://", "https://"))}

    #: How many browsed pictures are kept.
    PICTURES_KEPT = 4000

    def _note_pictures(self, endpoint: str, items) -> None:
        """Keep the pictures of the items a service just listed."""
        pictures = getattr(self, "_pictures", None)
        if pictures is None:
            return
        fresh = False
        for item in items:
            art = getattr(item, "art", "") or ""
            if not item.id or not art.startswith(("http://", "https://")):
                continue
            key = f"{endpoint}|{item.id}"
            if pictures.get(key) != art:
                pictures.pop(key, None)
                pictures[key] = art
                fresh = True
        if not fresh:
            return
        while len(pictures) > self.PICTURES_KEPT:
            del pictures[next(iter(pictures))]
        try:
            self._pictures_path.parent.mkdir(parents=True, exist_ok=True)
            self._pictures_path.write_text(json.dumps(pictures), encoding="utf-8")
        except OSError as exc:
            log.info("could not keep the station pictures: %s", exc)

    def browsed_picture(self, endpoint: str, item_id: str) -> str:
        """The picture a service's own list showed for ``item_id``, if one was browsed."""
        return (getattr(self, "_pictures", None) or {}).get(f"{endpoint}|{item_id}", "")

    def picture_endpoint(self, url: str) -> str:
        """The endpoint of the service whose list showed the picture at ``url``, or ""."""
        for key, art in (getattr(self, "_pictures", None) or {}).items():
            if art == url:
                return key.split("|", 1)[0]
        return ""

    def _known_picture(self, state: ZoneState) -> str:
        """The picture a browse showed for the station a room has loaded."""
        pictures = getattr(self, "_pictures", None)
        transport = state.transport
        station = _station_id(transport.media_uri or "")
        if not pictures or not station or not transport.service_id:
            return ""
        service = self._catalog_entry(state, transport.service_id)
        return pictures.get(f"{service.endpoint}|{station}", "") if service is not None else ""

    def _catalog_entry(self, state: ZoneState, sid: int):
        """A service's entry from the catalog already held, without reading it."""
        household = self.household_of(state.uuid) if getattr(self, "registry", None) is not None else None
        if household is None:
            return None
        held = getattr(self, "_directories", {}).get(household.id) or (None, getattr(self, "_stale_directories", {}).get(household.id))
        directory = held[1] if held else None
        return directory.by_id(sid) if directory is not None else None

    #: How long a station not found in its service's lists is left before it
    #: is looked for again, and how many of the top-level lists are opened.
    PICTURE_HUNT_QUIET_S = 6 * 3600.0
    PICTURE_HUNT_LISTS = 8

    async def _hunt_picture(self, service, station: str, household, creds: dict) -> str:
        """Look for a station in the lists at the top of its service's tree,
        where a service that will not describe the station still shows it
        (Pandora's My Stations). Each list read leaves its pictures kept."""
        if getattr(self, "_pictures", None) is None:   # absent on a bare test controller
            return ""
        key = f"{service.endpoint}|{station}"
        if self._pictures.get(key) or self._picture_hunts.get(key, 0) > monotonic():
            return self._pictures.get(key, "")
        self._picture_hunts[key] = monotonic() + self.PICTURE_HUNT_QUIET_S
        ask = dict(endpoint=service.endpoint, service_name=service.name, household_id=household.id,
                   token=creds.get("token", ""), key=creds.get("key", ""),
                   device_id=await self.device_serial(household))
        try:
            root = await self.smapi.get_metadata(item_id="root", count=100, **ask)
            lists = [item for item in root.items if item.is_container][:self.PICTURE_HUNT_LISTS]
            for shelf in lists:
                if self._pictures.get(key):
                    break
                await self.smapi.get_metadata(item_id=shelf.id, count=200, **ask)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            log.info("no station picture for %s in %s's lists: %s", station, service.name, exc)
        return self._pictures.get(key, "")

    def _hold_cover(self, state: ZoneState) -> None:
        """A station's last cover, kept while it is showing one and given back
        while the same station is loaded with none. A station with no track
        (one the service stopped after a pause) wears its own picture where a
        browse has shown it."""
        transport = state.transport
        if transport.source not in _RADIO_SOURCES or not transport.media_uri:
            return
        covers = getattr(self, "_covers", None)   # absent on a bare test controller
        if covers is None:
            return
        if not transport.track_uri:
            picture = self._known_picture(state)
            if picture:
                transport.album_art_uri, transport.provider_art_uri = "", picture
                return
        if transport.album_art_uri or transport.provider_art_uri:
            entry = [transport.media_uri, transport.album_art_uri, transport.provider_art_uri]
            if covers.get(state.uuid) == entry:
                return
            covers[state.uuid] = entry
            try:
                self._covers_path.parent.mkdir(parents=True, exist_ok=True)
                self._covers_path.write_text(json.dumps(covers), encoding="utf-8")
            except OSError as exc:
                log.info("could not keep the station covers: %s", exc)
            return
        kept = covers.get(state.uuid)
        if kept and kept[0] == transport.media_uri:
            transport.album_art_uri, transport.provider_art_uri = kept[1], kept[2]

    def _read_vouched(self) -> dict[str, None]:
        try:
            urls = json.loads(self._vouched_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        return {u: None for u in urls[-256:]
                if isinstance(u, str) and u.startswith(("http://", "https://"))}

    #: How long a household's directory is served before it is read again
    #: behind the answer, where its speakers' announcements of a new one do not
    #: reach Sonora (_on_music_services). An account added or removed drops it
    #: at once (``forget_service_directories``).
    DIRECTORY_FRESH = 600.0

    def _directory_due(self, household_id: str, read_at: float) -> bool:
        """Whether a directory held since ``read_at`` is to be read again."""
        if household_id in self._catalog_version:
            return household_id in self._catalog_old
        return monotonic() - read_at > self.DIRECTORY_FRESH

    async def service_directory(self, household: Household, *, stale_ok: bool = False):
        """The household's catalog, answered at once whenever one is held.

        Building one is not free: it asks a player for the whole list and then
        browses the favorites, the playlists and the saved stations to see
        which services the household actually uses. Every page of every
        service browse was rebuilding it -- 1465 times in a day's log against
        31 asks for the service list itself -- so everything that
        wants the catalog for a browse, a search or a rating comes through
        here, and the service list itself does too: it read
        the speakers afresh for every page that asked, each open window asking
        on its own, and one S1 Play:1 slow to answer made that 4 to 56 seconds.

        A copy older than what the speakers last announced is still answered
        with, and a fresh read starts behind it. With no copy (the
        first ask, or after an account change) the caller waits, and so does
        everyone else who asks meanwhile, on the one read.
        """
        hit = self._directories.get(household.id)
        if hit is not None:
            if self._directory_due(household.id, hit[0]):
                self._directory_read(household)
            return hit[1]
        if stale_ok and household.id in self._stale_directories:
            # The copy an account change dropped still names every service
            # and its endpoint, which is all a sign-in needs; the fresh read
            # goes on behind it.
            self._directory_read(household)
            return self._stale_directories[household.id]
        # Shielded: a page that leaves while it waits is canceled, and would
        # take the one read, and so everyone else's answer, with it.
        return await asyncio.shield(self._directory_read(household))

    def held_service_directory(self, household: Household) -> tuple[object | None, asyncio.Task | None]:
        """The household's catalog if one is held, for a caller that has to
        answer now. With none held, the copy an account change dropped if
        there is one, and a read under way either way: ``(copy, task)``,
        the task finishing when the fresh catalog is there."""
        hit = self._directories.get(household.id)
        if hit is not None:
            return hit[1], None
        return self._stale_directories.get(household.id), self._directory_read(household)

    def _directory_read(self, household: Household) -> asyncio.Task:
        """The household's directory read, started if none is in flight."""
        task = self._directory_reads.get(household.id)
        if task is None or task.done():
            task = asyncio.create_task(self._read_and_keep_directory(household),
                                       name=f"service directory read for {household.id[:22]}")
            # A read nobody waits on (one refreshing behind a held copy)
            # still has its failure seen, in the log rather than as an
            # unretrieved exception.
            task.add_done_callback(_note_unwaited_failure)
            self._directory_reads[household.id] = task
        return task

    #: How long the first read of a household's catalog waits for its account
    #: list, which the speakers send a few seconds after start-up.
    ACCOUNT_LIST_WAIT = 10.0

    async def _account_list_in(self, household: Household) -> None:
        """Wait for a household's account list, where it has not come yet.

        A catalog read without it, as at every start, counted 16 services in
        use against 23 and was read over when the list came.
        """
        if self._accounts_for(household.id):
            return
        came = self._accounts_awaited.setdefault(household.id, asyncio.Event())
        try:
            async with asyncio.timeout(self.ACCOUNT_LIST_WAIT):
                await came.wait()
        except TimeoutError:
            log.info("no account list from %s; reading its services without", household.id[:22])

    async def _read_and_keep_directory(self, household: Household):
        if household.id not in self._directory_basis:
            await self._account_list_in(household)
        gen = self._directory_gen.get(household.id, 0)
        self._directory_basis[household.id] = frozenset(self.configured_sids(household.id))
        told = self._catalog_version.get(household.id)
        directory = await self.read_service_directory(household)
        if gen == self._directory_gen.get(household.id, 0):
            self._directories[household.id] = (monotonic(), directory)
            # One announced while this was being read is still to be read.
            now = self._catalog_version.get(household.id)
            if now == told or now == directory.version:
                self._catalog_old.discard(household.id)
            else:
                self._catalog_old.add(household.id)
        return directory

    async def _on_music_services(self, event: Event) -> None:
        """The speakers announce each new version of the services on offer. The
        catalog is read again then, and only then, as the S1 app has it (66 ms
        after the word of one, 2027-01-01): it was read every ten minutes for
        as long as a page was open. The speaker that told is asked first, since
        it is sure to have the new one."""
        version = event.properties.get("ServiceListVersion")
        household = self.household_of(self._host_to_zone.get(event.host, ""))
        if not version or household is None:
            return
        self._catalog_version[household.id] = version
        hit = self._directories.get(household.id)
        if hit is None or hit[1].version == version:
            return
        log.info("new service catalog announced by %s", event.host)
        self._catalog_old.add(household.id)
        self._directory_host[household.id] = event.host
        task = asyncio.create_task(self._read_new_catalog(household),
                                   name=f"new service catalog for {household.id[:22]}")
        task.add_done_callback(_note_unwaited_failure)

    async def _read_new_catalog(self, household: Household) -> None:
        await self._directory_read(household)
        await self._broadcast({"type": "services"})

    async def tunein_listed(self, household: Household) -> bool:
        """Whether the TuneIn a system comes with is among its music sources.

        The apps go by the household's ``R_HideTuneIn``. Nobody can set it in
        them: they set it themselves, to "true", on registering a system (read
        out of the S1 app and watched in it, 2027-01-01). Where it was never
        set TuneIn is listed on S1 and not on S2.

        "TuneIn (New)", which S2 systems can add, is another service: one with
        an account, listed wherever it was added, and the setting doesn't
        touch it (nothing in the S2 apps ties the two together).
        """
        if household.id not in self._tunein_hidden:
            try:
                self._tunein_hidden[household.id] = await self._read_tunein_hidden(household)
            except Exception as exc:
                log.info("whether %s lists TuneIn could not be read: %s", household.id[:22], exc)
        hidden = self._tunein_hidden.get(household.id)
        return household.generation == "S1" if hidden is None else not hidden

    async def _read_tunein_hidden(self, household: Household) -> bool | None:
        host = self.any_host(household)
        if host is None:
            raise ConnectionError("no speaker available")
        try:
            result = await self.soap.call(host, const.SYSTEM_PROPERTIES, "GetString",
                                          {"VariableName": "R_HideTuneIn"}, quiet_codes=frozenset({"800"}))
        except SoapFault as exc:
            if exc.code == "800":       # never set here
                return None
            raise
        return str(result.get("StringValue", "") or "").strip().lower() == "true"

    async def _on_system_properties(self, event: Event) -> None:
        """A setting the household's speakers share has changed. The only one
        that is kept here is whether TuneIn is listed."""
        household = self.household_of(self._host_to_zone.get(event.host, ""))
        told = {k: event.properties[k] for k in ("UpdateID", "UpdateIDX") if k in event.properties}
        if household is None or not told:
            return
        known = self._settings_told.setdefault(household.id, {})
        changed = bool(known) and any(known.get(k) != v for k, v in told.items())
        known.update(told)
        if changed and household.id in self._tunein_hidden:
            task = asyncio.create_task(self._reread_tunein(household),
                                       name=f"TuneIn setting of {household.id[:22]}")
            task.add_done_callback(_note_unwaited_failure)

    async def _reread_tunein(self, household: Household) -> None:
        before = self._tunein_hidden.pop(household.id, None)
        await self.tunein_listed(household)
        if self._tunein_hidden.get(household.id) != before:
            await self._broadcast({"type": "services"})

    def forget_service_directories(self) -> None:
        """Drop the cached catalogs, after the household's accounts changed."""
        for household_id in set(self._directories) | set(self._directory_reads):
            self.forget_service_directory(household_id)

    def forget_service_directory(self, household_id: str) -> None:
        """Drop one household's catalog. A read already under way began
        before the change, so it is neither kept nor handed to the next
        caller, who starts a fresh one."""
        dropped = self._directories.pop(household_id, None)
        if dropped is not None:
            self._stale_directories[household_id] = dropped[1]
        self._directory_reads.pop(household_id, None)
        self._directory_gen[household_id] = self._directory_gen.get(household_id, 0) + 1

    async def _service_by_id(self, household: Household, sid: int):
        """The catalog entry for ``sid``, from a directory at most ten minutes old."""
        directory = await self.service_directory(household)
        return directory.by_id(sid)

    @staticmethod
    def _apply_media_metadata(transport: TransportState, metadata: str) -> None:
        """The source's own DIDL (a station, playlist or album): its title is
        what the apps print under the art and on the room card."""
        if not metadata or metadata == "NOT_IMPLEMENTED":
            return
        items = parse_didl(metadata)
        if items and items[0].title and not _uri_like(items[0].title):
            transport.container_title = items[0].title
            SonosController._name_file(transport)

    @staticmethod
    def _name_file(transport: TransportState) -> None:
        """Give a plain file the title it came with.

        A speaker titles one after the file, whatever it was told: the notice
        Virgin Radio UK sends in place of its broadcast showed as
        "virgin-stations". The title it was given with is in the source's
        DIDL, for every controller to read. Without one, the file's name is
        all there is, and stays.
        """
        if (transport.source == "http_stream" and transport.container_title
                and _named_by_uri(transport.title, transport.track_uri)):
            transport.title = transport.container_title

    @staticmethod
    def _forget_source(transport: TransportState) -> None:
        """Everything the last source said about itself, gone. A station's
        DIDL carries no artist, album or item id, and its stream text only
        arrives once the stream is up, so without this a room that had been
        playing a service track kept naming that track's artist under the new
        station (Amazon Music followed by a TuneIn stream)."""
        transport.container_title = ""
        transport.stream_content = ""
        transport.stream_show = ""
        transport.stream_show_id = ""
        transport.item_id = ""
        transport.rating = 0
        transport.next_title = ""
        transport.next_artist = ""

    @staticmethod
    def _name_station(transport: TransportState) -> None:
        """Call a station that holds no track by its own name.

        Sonos Radio's hold none once they are paused. The name came with an
        event and was gone with the next reading of the room, and Now Playing
        went back and forth between "Portrait Mode" and "[No music selected]".
        """
        if transport.source in _RADIO_SOURCES and not transport.track_uri and transport.container_title:
            transport.title = transport.container_title

    @staticmethod
    def _forget_track(transport: TransportState, again: bool = False) -> None:
        """Everything the last track said about itself, gone. ``again``: there
        was no track before this either, and the picture is the station's own,
        which stays."""
        # The stream text too: a queue emptied while a stream was opening
        # kept ZPSTR_CONNECTING, and the room read "Connecting..." over an
        # empty queue with the speaker reporting no track at all. An empty
        # queue plays no playlist either, so its name goes; a stopped
        # station keeps its own.
        transport.stream_content = ""
        if transport.source == "queue":
            transport.container_title = ""
        transport.title = ""
        transport.artist = ""
        transport.album = ""
        transport.album_art_uri = ""
        if not again:
            transport.provider_art_uri = ""
        transport.explicit = None
        transport.audio_mime = ""
        transport.audio_pending = False
        transport.audio_codec = ""
        transport.audio_bitrate = None
        transport.audio_bit_depth = None
        transport.audio_sample_rate = None
        transport.audio_lossless = None
        transport.audio_variable = None
        transport.stream_show = ""
        transport.stream_show_id = ""
        transport.rating = 0
        transport.item_id = ""
        transport.track_kind = ""
        transport.narrator = ""
        transport.book = ""
        transport.track_duration = ""
        transport.next_title = ""
        transport.next_artist = ""

    @staticmethod
    def _apply_track_metadata(transport: TransportState, metadata: str) -> None:
        items = parse_didl(metadata)
        if not items:
            return
        item = items[0]
        # A service stream's current-track DIDL titles itself with its own
        # URI ("x-sonosapi-stream:235812?sid=254&flags=8224&sn=0"), and the
        # room card was printing that where the app prints "Radio - 94.7 The
        # WAVE". A URI is no title.
        title = "" if _uri_like(item.title) else clean_title(item.title)
        # A broadcast that resolves to a bare stream URL is titled by the
        # player after the URL's last path segment, not by the station:
        # Community Radio Plus' Radio Goolarri plays
        # x-rincon-mp3radio://https://firstnationsmedia.stream/8012/stream and
        # its track DIDL comes back <dc:title>stream</dc:title>, which the room
        # card printed where the app prints "Radio - Radio Goolarri"
        # (intermittently, because it only shows once that DIDL has been
        # read). A station names what is on air in r:streamContent.
        if title and transport.source in _RADIO_SOURCES and _named_by_uri(title, transport.track_uri):
            title = ""
        # Sonos Radio's BBC stations title the track with the stream's id,
        # "bbc_radio_one", and the room's title flipped between that and
        # "BBC Radio 1" as reads and events took turns. An id is
        # no title either; the station's own name stands in, as it does when
        # an event brings it.
        if title and transport.source in _RADIO_SOURCES and re.fullmatch(r"[a-z0-9]+(?:_[a-z0-9]+)+", title):
            title = ""
        if not title and transport.source in _RADIO_SOURCES:
            title = transport.container_title
        transport.title = title
        transport.artist = item.display_artist
        transport.album = item.album
        # A station's track DIDL names no type; one a service or the station
        # itself gave stays.
        transport.audio_mime = audiofacts.mime_of(item.protocol_info) or transport.audio_mime
        # A station's track DIDL may come without its picture: planet radio's
        # did twice in its first 20 s, and the Windows theme flicked to the
        # empty note and back each time. The station's own stays until one
        # arrives; a new station clears it (_forget_track).
        art = pictures.of_item(item.art_uri, transport.service_id)
        if art or transport.source not in _RADIO_SOURCES:
            transport.album_art_uri = art
        if item.stream_content or item.description:
            transport.stream_content = item.stream_content or item.description
        # A station that announces its song as keyed fields gets that song as
        # its track, as the S2 app shows it, where the track DIDL names none
        # of its own.
        song = keyed_song(item.stream_content) if not item.display_artist else None
        if song:
            transport.title, transport.artist, transport.album = song
            transport.stream_content = ""
        transport.stream_show = item.stream_show
        transport.stream_show_id = item.stream_show_id
        transport.rating = {"THUMBSUP": 1, "THUMBSDOWN": 2}.get(item.rating.upper(), 0)
        transport.item_id = item.tiid
        if transport.handed_over:
            # Any other song's mark is its service's to say (_resolve_provider_art).
            transport.explicit = item.explicit
        transport.track_kind = item.kind
        if not transport.artist:
            transport.artist = PODCAST_SHOWS.get(transport.track_uri, "")
        transport.narrator = item.narrator
        transport.book = item.book
        SonosController._name_file(transport)

    async def _transport_actions(self, host: str, **ask) -> tuple[bool, bool, bool, bool, bool]:
        """What the player will take for what it plays now: pause, seek, next,
        previous, stop.

        Stop is not always among them: an S2 soundbar on its TV input answers
        a bare "Set, Play" and refuses Stop with 701 (Arc Ultra and Ray,
        2026-10-27), and play.sonos.com dims its stop button there.

        ``AVTransport#GetCurrentTransportActions`` answers with the list the
        source allows -- "Set, Stop, Pause, Play, X_DLNA_SeekTime, Previous,
        X_DLNA_SeekTrackNr" for a queue, a bare "Set, Stop, Play" for a
        broadcast stream -- which is the same signal the apps label their room
        menu from, gray their progress bar by, and enable their skip buttons
        from (measured 2026-09-12: a TuneIn station answers without Pause,
        seek or either skip, and the app draws Stop with both skip glyphs
        dimmed).
        """
        try:
            result = await self.soap.call(
                host, const.AV_TRANSPORT, "GetCurrentTransportActions",
                {"InstanceID": 0}, **ask)
        except Exception:
            return True, True, True, True, True
        return actions_of(result.get("Actions", ""))

    async def _subscribe_all(self, households: dict[str, Household]) -> None:
        tasks = []
        asked: list[str] = []       # the player each task goes to
        hosts: set[str] = set()
        for household in households.values():
            for zone in household.visible_zones:
                if not zone.primary.online:
                    continue
                hosts.add(zone.primary.host)
                tasks.append(self.events.subscribe_many(
                    zone.primary.host, ZONE_SERVICES))
                asked.append(zone.primary.host)
                if zone.primary.supports_line_in:
                    tasks.append(self.events.subscribe_many(
                        zone.primary.host, LINE_IN_SERVICES))
                    asked.append(zone.primary.host)
            host = self.any_host(household)
            if host:
                hosts.add(host)
                tasks.append(self.events.subscribe_many(host, HOUSEHOLD_SERVICES))
                asked.append(host)
        # A player no longer among them is not taken out again by the
        # listener's sweep; one that is, and failed here, is.
        self.events.retain(hosts)
        if not tasks:
            return
        # Not held for a player that is slow to take them: the listener's
        # sweep takes out again whatever fails here.
        def settled(task: asyncio.Future) -> None:
            self._late_subs.discard(task)
            if not task.cancelled():
                task.exception()
        taking = [asyncio.ensure_future(task) for task in tasks]
        # A player already not answering is not waited on at all.
        waited = [task for task, host in zip(taking, asked)
                  if not self.soap.is_silent(host)]
        if waited:
            await asyncio.wait(waited, timeout=self.SUBSCRIBE_WAIT)
        for task in taking:
            if not task.done():
                self._late_subs.add(task)
            task.add_done_callback(settled)

    # -- event handling ------------------------------------------------------

    #: How close to its due time a timer must clear to count as having run out
    #: rather than been cancelled. The speaker fades the volume to 0 at the
    #: due time and clears the timer about 7 s later (measured on a Beam,
    #: 2026-11-07: 4 to 0 in 3.5 s).
    SLEEP_DUE_SLACK = 2.0

    async def _follow_sleep_timer(self, coordinator: ZoneState) -> None:
        """Note a sleep timer being set, and act when one runs out on a TV.

        A soundbar on its TV input cannot be stopped, so when the timer runs
        out it fades the volume to 0 and goes on playing the TV in silence,
        and the next time the TV is switched on it is silent too. Sonora
        finishes the job: the TV is put in standby over HDMI CEC and every
        speaker in the group gets back the volume it had before the fade.
        """
        try:
            result = await self.soap.call(coordinator.host, const.AV_TRANSPORT,
                                          "GetRemainingSleepTimerDuration", {"InstanceID": 0})
            remaining = result.args.get("RemainingSleepTimerDuration", "") or ""
        except Exception as exc:
            log.info("sleep timer on %s unread: %s", coordinator.uuid, exc)
            return
        due = coordinator.sleep_due
        if remaining and remaining != "00:00:00":
            coordinator.sleep_due = monotonic() + _seconds(remaining)
            coordinator.sleep_volumes = {
                uuid: self.zones[uuid].volume
                for uuid in (coordinator.group_members or [coordinator.uuid])
                if uuid in self.zones}
            return
        if remaining:
            return  # at zero and fading; the clear that follows decides
        volumes, coordinator.sleep_due, coordinator.sleep_volumes = coordinator.sleep_volumes, None, {}
        if due is None or monotonic() < due - self.SLEEP_DUE_SLACK:
            return  # cancelled, or set before Sonora was watching
        if not coordinator.transport.track_uri.startswith("x-sonos-htastream:"):
            return
        if not await self._tv_standby(coordinator.host):
            return  # refused: no CEC, or S1, whose firmware has no such command
        # Only once the TV has gone quiet: put back at once, the volume had
        # the TV audible again for the 7 s it took to power down (Beam,
        # 2026-11-07). A TV that never goes off (no CEC, or on optical) keeps
        # the silence the timer asked for.
        if not await self._tv_went_quiet(coordinator.host):
            log.info("the TV on %s did not go off; its volume is left at 0", coordinator.host)
            return
        for uuid, volume in volumes.items():
            member = self.zones.get(uuid)
            if member is None or not volume:
                continue
            try:
                await self.soap.call(member.host, const.RENDERING_CONTROL, "SetVolume",
                                     {"InstanceID": 0, "Channel": "Master",
                                      "DesiredVolume": volume})
            except Exception as exc:
                log.info("volume after the sleep timer not put back on %s: %s", uuid, exc)

    def _note_volume_before_sleep(self, state: ZoneState) -> None:
        """Keep a member's volume as the one to put back, until the fade."""
        for coordinator in self.zones.values():
            due = coordinator.sleep_due
            if (due is not None and state.uuid in coordinator.sleep_volumes
                    and monotonic() < due - 0.5):
                coordinator.sleep_volumes[state.uuid] = state.volume

    #: How long a TV is given to go into standby, and how often it is asked.
    TV_OFF_WAIT = 30.0
    TV_OFF_EVERY = 1.0

    async def _tv_went_quiet(self, host: str) -> bool:
        """Whether the soundbar stops hearing its TV within TV_OFF_WAIT."""
        end = monotonic() + self.TV_OFF_WAIT
        while monotonic() < end:
            await asyncio.sleep(self.TV_OFF_EVERY)
            try:
                async with self._session.get(
                        f"https://{host}:{const.SONOS_TLS_PORT}"
                        "/api/v1/players/local/homeTheater/tvAudioSignalStatus",
                        headers={"X-Sonos-Api-Key": const.SONORA_API_KEY},
                        ssl=_PLAYER_TLS, timeout=aiohttp.ClientTimeout(total=4)) as resp:
                    if resp.status == 200:
                        body = await resp.json(content_type=None)
                        if body.get("signalDetected") is False:
                            return True
            except Exception:
                pass
        return False

    async def _tv_standby(self, host: str) -> bool:
        """Ask a soundbar to put its TV in standby over HDMI CEC; whether it
        took the request.

        UPnP has no such command; the player's own API does, and it takes
        Sonora's key. A soundbar without CEC (a Ray, or one on optical)
        answers ERROR_UNSUPPORTED_COMMAND, and S1 firmware has no home
        theater commands at all (ERROR_UNSUPPORTED_NAMESPACE on 57.23), which
        is no fault here either.
        """
        try:
            async with self._session.post(
                    f"https://{host}:{const.SONOS_TLS_PORT}"
                    "/api/v1/players/local/homeTheater/tvPowerState",
                    json={"tvPowerState": "STANDBY"},
                    headers={"X-Sonos-Api-Key": const.SONORA_API_KEY},
                    ssl=_PLAYER_TLS, timeout=aiohttp.ClientTimeout(total=6)) as resp:
                log.info("sleep timer ran out on the TV input of %s: TV standby -> HTTP %s",
                         host, resp.status)
                return resp.status == 200
        except Exception as exc:
            log.info("TV standby on %s failed: %s", host, exc)
        return False

    def _zone_for_host(self, host: str) -> ZoneState | None:
        uuid = self._host_to_zone.get(host)
        return self.zones.get(uuid) if uuid else None

    async def _note_playback_error(self, event: Event, state: ZoneState) -> None:
        """A source the speaker could not play, reported by the speaker.

        A player answers Play with success and then fails quietly: it goes
        TRANSITIONING, cannot open the source, and drops back to STOPPED. Its
        transport info says ``OK`` throughout, so watching that says nothing --
        but the event names the fault exactly (measured on this household
        2026-09-14 with SomaFM's Groove Salad FLAC, which the desktop app also
        refuses)::

            TransportStatus          ERROR_UNSUPPORTED_FORMAT
            TransportErrorDescription 8,132103,Groove Salad FLAC,SomaFM Radio,
                                      hls-radio://.../program.m3u8,
            TransportErrorURI        x-sonosapi-stream:experimental%3a...

        That is the speaker's own account of any failed source, whatever
        service it came from and however playback was started, so it is the
        one place a playback failure is noticed.
        """
        status = event.properties.get("TransportStatus", "")
        if not status or status == "OK":
            return
        # A room that has just left its group, or whose queue ran out, says
        # it has nothing to play, naming no source: not a failure of anything
        # asked for, and the page already shows the room empty. The Office
        # raised one four seconds after it handed its group to another room.
        if status == "ERROR_NO_CONTENT" and not event.properties.get("TransportErrorURI"):
            log.info("%s reports nothing to play (%s)", state.name, status)
            return
        # The speakers repeat an event now and then, and a group reports one
        # fault from more than one player, so the same failure arriving twice
        # in a moment is told once. A fresh attempt at the same thing is a
        # fresh failure and is reported again: trying it a second time in
        # another theme showed nothing at all when this was remembered until
        # the room next played something.
        signature = (status, event.properties.get("TransportErrorURI", ""))
        before, when = self._last_play_error.get(state.uuid, (None, 0.0))
        now = monotonic()
        self._last_play_error[state.uuid] = (signature, now)
        if before == signature and now - when < 3.0:
            return
        # A failure is followed at once by a second report naming no source
        # (ERROR_NO_PLAYABLE_CONTENT, with no URI and no title): the player
        # saying it was left with nothing to play. Region-locked Virgin Radio
        # UK failed as ERROR_CORRUPT_FILE and the echo came 50 ms behind it,
        # and the page showed the echo in place of the failure it followed.
        description = event.properties.get("TransportErrorDescription", "") or ""
        if (not signature[1] and before is not None and before[1] and now - when < 10.0
                and not "".join(error_parts(description)[2:4])):
            log.info("%s reports nothing left to play after %s (%s)", state.name, before[0], status)
            return
        # A speaker keeps the last failure in its status long after it has
        # gone on to play other things, and sends it again with every later
        # event: a seek, a change of play mode, the next song. Office told of
        # one item five times in two hours that way, each time something
        # else was done to it. So a subscription's opening message, which is
        # the state as it stands, raises nothing, and a failure already told
        # is told again only while its source is what the room is on or was
        # just given.
        failed = signature[1]
        if getattr(event, "seq", None) == 0:
            log.info("%s still carries an old failure (%s)", state.name, status)
            return
        if before == signature and failed:
            props = event.properties
            asked = {props.get("CurrentTrackURI"), props.get("AVTransportURI"),
                     props.get("EnqueuedTransportURI"),
                     getattr(state.transport, "track_uri", ""),
                     getattr(state.transport, "media_uri", "")}
            if failed not in asked:
                return
        # "<code>,<service type>,<title>,<service>,<resolved uri>,"
        parts = error_parts(description)
        title = parts[2] if len(parts) > 2 else ""
        service = parts[3] if len(parts) > 3 else ""
        resolved = parts[4] if len(parts) > 4 else ""
        host = ""
        if "://" in resolved:
            rest = resolved.split("://", 1)[1]
            if rest.startswith(("http://", "https://")):
                rest = rest.split("://", 1)[1]
            host = rest.split("/", 1)[0]
        household = self.household_of(state.uuid)
        group = household.group_for_zone(state.uuid) if household is not None else None
        room = state.name
        lead = state
        if group is not None:
            lead = self.zones.get(group.coordinator_uuid) or state
        if group is not None and len(group.zone_uuids) > 1:
            room = lead.name
        message = {
            "type": "playbackError", "zone": state.uuid, "room": room,
            "status": status, "title": title, "service": service, "host": host,
        }
        # The service the failed item came from, for its own words on the fault.
        sid = re.search(r"[?&]sid=(\d+)", failed or resolved or "")
        if sid:
            message["sid"] = int(sid.group(1))
        task = asyncio.create_task(
            self._report_playback_error(lead, message, title or resolved),
            name=f"playback-error:{state.uuid}")
        task.add_done_callback(_note_unwaited_failure)

    #: How long a speaker gets to carry on by itself after a failure.
    PLAYBACK_RECOVERY = 4.0
    #: How much longer one still opening the next item gets before the
    #: failure counts: a station just started whose first item fails (an
    #: ad the ad server never serves) can sit in TRANSITIONING well past
    #: the four seconds while the player fetches the item after it.
    PLAYBACK_SETTLING = 20.0

    async def _report_playback_error(self, lead: ZoneState, message: dict, item: str) -> None:
        """Tell the pages about a failure, unless the speaker got past it.

        A station or a service's radio fails an item now and then and moves on
        to the next without stopping: Pandora's audio ads, where the network's
        DNS blocks the ad server, came back as ERROR_CANT_REACH_SERVER four
        times in half an hour while the music played on, and each raised a "cannot play" warning on every open
        page. So the group is looked at again a moment later. Still playing
        means it recovered, and the failure is only logged; stopped means the
        music did not start, which is what the warning is for. The rule is the
        transport's, so it holds for every service.
        """
        where, reason = message["room"], message["status"]
        # A station that has stopped on a source it could not read is not going
        # to get past it, and a recording it sent instead is played as soon as
        # it has stopped rather than after the whole wait.
        if self._may_be_a_recording(lead, reason):
            # Looked at every fifth of a second instead: the speaker drops
            # to STOPPED a moment after it reports the fault.
            waited = 0.0
            while lead.transport.state != "STOPPED" and waited < self.PLAYBACK_RECOVERY:
                await asyncio.sleep(0.2)
                waited += 0.2
        else:
            await asyncio.sleep(self.PLAYBACK_RECOVERY)
        # TRANSITIONING does not count: a source that cannot open sits there
        # before it drops to STOPPED. It is given a while longer to turn
        # into one or the other, since a player still fetching the next
        # item has neither failed nor recovered yet.
        waited = 0.0
        while lead.transport.state == "TRANSITIONING" and waited < self.PLAYBACK_SETTLING:
            step = min(1.0, self.PLAYBACK_SETTLING / 10)
            await asyncio.sleep(step)
            waited += step
        # From a queue, playing on is no recovery: the speaker skips the item
        # that failed and plays the next one in the queue, which is not what
        # was asked for. Radio France's "100% années 80", queued as a
        # station, failed to reach its server and Office went straight to
        # the queue's next song with nothing said, where the S1 app reports
        # the failure (2026-11-07).
        carried_on = (lead.transport.state == "PLAYING"
                      and not (lead.transport.media_uri or "").startswith("x-rincon-queue:"))
        await self.dropouts.failed(lead, carried_on=carried_on, item=item,
                                   service=message["service"], reason=reason)
        if carried_on:
            log.info("%s could not play %r (%s): %s, and carried on playing",
                     where, item, message["service"], reason)
            return
        if await self._play_recording_instead(lead, message, reason):
            return
        log.warning("%s could not play %r (%s): %s", where, item, message["service"], reason)
        message["service_text"] = await self._service_fault_text(lead, message.get("sid"), reason)
        await self._broadcast(message)

    async def _service_fault_text(self, lead: ZoneState, sid: int | None, status: str) -> str:
        """The service's own words for a fault the speaker passed on, or "".

        A music service's fault reaches the speaker's status as
        ERROR_SONOSAPI_<N>, N being the SonosError it sent. The service's
        strings table may carry Error<N>Message for it, and the S1 app shows
        that text after a failed Play: Apple Music, its subscription lapsed,
        failed with ERROR_SONOSAPI_3, and the app said to renew it.
        """
        code = re.fullmatch(r"ERROR_SONOSAPI_(\d+)", status or "")
        if not code or sid is None:
            return ""
        household = self.household_of(lead.uuid)
        if household is None:
            return ""
        try:
            directory = await self.service_directory(household, stale_ok=True)
            service = directory.by_id(sid)
        except Exception as exc:  # the words are a nicety; the failure is still told
            log.info("no service %s for its fault text: %s", sid, exc)
            return ""
        if service is None:
            return ""
        return await self.presentation.error_message(service.manifest_uri, int(code.group(1)))

    #: Failures where a station may have answered with a recording of its own
    #: (a notice that it is not available where the listener is) rather than
    #: its broadcast, which a speaker expecting the broadcast cannot read.
    RECORDING_STATUSES = frozenset({"ERROR_CORRUPT_FILE", "ERROR_UNSUPPORTED_FORMAT"})

    #: Sources that never answer with one. A file handed over this way, or any
    #: plain address: its own failure would send Sonora back for the same file.
    #: And a station that hands out songs one at a time (``x-sonosapi-radio``,
    #: whichever service's): it has no broadcast to send a recording in place
    #: of, and its next song, as short and whole a file, was taken for one. The
    #: room lost its station and named that song after its file.
    NO_RECORDING = ("x-rincon-queue:", "x-file-cifs:", "x-rincon-stream:", "x-sonos-htastream:", "http://", "https://",
                    "x-sonosapi-radio:")

    def _may_be_a_recording(self, lead: ZoneState, reason: str) -> bool:
        """Whether what failed may be a recording a station sent in place of its broadcast."""
        source = getattr(lead.transport, "media_uri", "") or ""
        return (reason in self.RECORDING_STATUSES and getattr(self, "recording_for", None) is not None
                and bool(source) and not source.startswith(self.NO_RECORDING))

    async def _play_recording_instead(self, lead: ZoneState, message: dict, reason: str) -> bool:
        """Play the recording a station sent in place of its broadcast.

        Region-locked Virgin Radio UK answers a listener outside the UK with a
        redirect to a few seconds of MP3 saying so. A speaker given the station
        expects an HLS stream there, cannot read a plain file in its place, and
        stops with ERROR_CORRUPT_FILE; a browser plays the file. So when a
        station fails that way, Sonora fetches the station's address itself
        (``recording_for``, set by the app) and, where what comes back is one
        short, whole audio file, has the speaker play that file once under the
        station's name. Whether it applies is read from what the station's
        server sends, never from which service or station it is.

        Only for a room that has stopped, and still stands on that station once
        the file is found. Finding it takes seconds, in which the room may have
        been paused or given something else, and events can come later than
        that: a room paused 41 seconds before was started again. Where another
        Sonora in the house was quicker, the recording is playing and there is
        nothing left to do or to tell.
        """
        if lead.transport.state != "STOPPED" or not self._may_be_a_recording(lead, reason):
            return False
        source = lead.transport.media_uri
        try:
            url = await self.recording_for(source, lead.uuid)
        except Exception as exc:
            log.info("no recording in place of %s: %s", source, exc)
            return False
        if not url:
            return False
        doing, given = await self._says(lead)
        if given == url:
            log.info("%s has been given the recording by another Sonora: %s", message["room"], url)
            return True
        if doing != "STOPPED" or given != source:
            return False
        title = message.get("title") or getattr(lead.transport, "title", "") or ""
        # By an address every controller can ask for.
        art = (getattr(lead.transport, "provider_art_uri", "")
               or self._speaker_url(lead, getattr(lead.transport, "album_art_uri", "")))
        metadata = recording_didl(url, title, art)
        try:
            await self.soap.call(lead.host, const.AV_TRANSPORT, "SetAVTransportURI",
                                 {"InstanceID": 0, "CurrentURI": url, "CurrentURIMetaData": metadata})
            await self.soap.call(lead.host, const.AV_TRANSPORT, "Play", {"InstanceID": 0, "Speed": "1"})
        except Exception as exc:
            log.info("%s could not be given the recording %s: %s", lead.name, url, exc)
            return False
        log.info("%s could not play %r (%s); playing the recording the station sent instead: %s",
                 message["room"], title, reason, url)
        return True

    async def _says(self, lead: ZoneState) -> tuple[str, str]:
        """What the speaker itself says it is doing, and the source it was given."""
        try:
            info = await self.soap.call(lead.host, const.AV_TRANSPORT, "GetTransportInfo", {"InstanceID": 0})
            media = await self.soap.call(lead.host, const.AV_TRANSPORT, "GetMediaInfo", {"InstanceID": 0})
        except Exception as exc:
            log.info("%s did not say what it is doing: %s", lead.name, exc)
            return "", ""
        return info.get("CurrentTransportState", ""), media.get("CurrentURI", "")

    async def _note_recently_played(self, state: ZoneState, catch_up: bool = False) -> None:
        """Put what this room has started playing on its household's list.

        A queue is remembered by the container that filled it (album,
        playlist), a stream by the stream itself; a member following its
        coordinator, a television or line-in, and anything without a name
        are not history.

        ``catch_up`` is for a room first seen already holding a source: it
        was played while Sonora was not listening (stopped, or restarting),
        so it goes on the list only if it is not there already.
        """
        transport = state.transport
        media = transport.media_uri
        if not media or media.startswith(("x-rincon:", "x-rincon-stream:", "x-sonos-htastream:")):
            return
        household = self.household_of(state.uuid)
        if household is None:
            return
        if media.startswith("x-rincon-queue:"):
            uri, metadata = state.enqueued_uri, state.enqueued_metadata
            replace = True
        else:
            uri, metadata = media, state.media_metadata
            replace = False
        if not uri:
            return
        items = parse_didl(metadata) if metadata else []
        item = items[0] if items else None
        # A single track handed to the queue is its own source, and what the
        # speaker says of the playing track is what there is to say of it.
        # Without a description of its own (a library file queued bare) it
        # is noted once it is the track playing: the container name still
        # held then belongs to whatever was queued before it.
        single = replace and uri == transport.track_uri
        if replace and item is None:
            if not single:
                return
            title = transport.title
        else:
            title = (item.title if item else "") or transport.container_title
            if not title and not replace:
                title = transport.title
        # A programmed station's (x-sonosapi-radio, Pandora's say) playing picture is the song's
        # cover, not the station's, so it is not taken; the list looks the station's own up.
        radio = uri.startswith("x-sonosapi-radio:")
        art = (pictures.of_item(item.art_uri, transport.service_id) if item else "") or (
            transport.album_art_uri if single or not (replace or radio) else "")
        entry = {
            "uri": uri, "metadata": metadata, "title": title, "replace": replace,
            "kind": kind_of(item.upnp_class if item else "", uri),
            "art": art, "host": state.host, "service_id": transport.service_id,
        }
        if single:
            entry["track"] = True
        if catch_up and self.recent.knows(household.id, uri):
            return
        if self.recent.note(household.id, entry) or self.recent.fill_art(household.id, uri, art):
            await self._broadcast({"type": "recent", "household": household.id})

    async def _on_transport(self, event: Event) -> None:
        """Take in what a speaker says of its transport, and show it.

        What the event leaves open is asked of the speaker after that, beside
        its line of events, and shown as each answer comes: the position,
        which no event carries, a new source's name, and what it will take.
        Asked first, as they once were, they held back the news that raised
        them and everything the speaker said next. A change of track asks
        three things, each with three tries, and on a weak link a room that
        had been paused went on playing on the screen for half a minute.
        """
        state = self._zone_for_host(event.host)
        if state is None:
            return
        props = event.properties
        transport = state.transport
        prev_track = transport.track_uri
        prev_song = _unmeasured_song(transport)

        await self._note_playback_error(event, state)

        if "TransportState" in props:
            self._told[state.uuid] += 1
        began = False
        halted = False
        # What the room was doing when the speaker last said. A press may be
        # shown over that, and the event it leads to is still a change from
        # there: a Pause pressed here ends the playing before it.
        state_before = transport.state
        said = props.get("TransportState", "")
        press = self._press_on(state) if said else None
        if press is not None:
            state_before = press.state if not press.after else ""
            if not self._stands_over(state, press, said, asked=event.seq == ASKED):
                said = ""
        if said:
            began = said == "PLAYING" and (state_before != "PLAYING" or transport.state != "PLAYING")
            # Paused or stopped: where it stopped is the position from now on,
            # and nothing else reads it. Without this a paused room showed the
            # reading taken when the track began, and every pause and resume
            # left the count a little further out (Pandora beside the Windows
            # app).
            halted = said in AT_REST and (state_before not in AT_REST or transport.state not in AT_REST)
            if said != transport.state:
                carry_position(transport, said, monotonic())
            transport.state = said
        else:
            state_before = transport.state
        if "CurrentPlayMode" in props:
            transport.play_mode = props["CurrentPlayMode"]
        if "CurrentCrossfadeMode" in props:
            transport.crossfade = props["CurrentCrossfadeMode"] == "1"
        if "AlarmRunning" in props:
            transport.alarm_running = props["AlarmRunning"] == "1"
        if "SnoozeRunning" in props:
            transport.snooze_running = props["SnoozeRunning"] == "1"
        if "AlarmIDRunning" in props:
            transport.alarm_id = props["AlarmIDRunning"] or ""
        # What the source will take, as the S1 apps learn it. A track change
        # can carry the short list of a track still opening ("Set, Stop,
        # Pause, Play" for Spotify Connect) and the full list follows in the
        # next event, a fraction of a second later (2026-12-11).
        evented_actions = "CurrentTransportActions" in props
        if evented_actions:
            (transport.can_pause, transport.can_seek,
             transport.can_next, transport.can_previous, transport.can_stop) = actions_of(props["CurrentTransportActions"])
        if "CurrentValidPlayModes" in props:
            transport.valid_play_modes = props["CurrentValidPlayModes"]
        if "CurrentTrack" in props:
            transport.track_number = _as_int(props["CurrentTrack"])
        if "CurrentTrackDuration" in props:
            transport.track_duration = props["CurrentTrackDuration"]
        track_changed = False
        if "CurrentTrackURI" in props:
            track_changed = props["CurrentTrackURI"] != transport.track_uri
            transport.track_uri = props["CurrentTrackURI"]
            if track_changed:
                transport.audio_mime = ""
            self._name_service(transport)
        media_changed = False
        if "AVTransportURI" in props:
            media_changed = props["AVTransportURI"] != transport.media_uri
            transport.media_uri = props["AVTransportURI"]
            # Named again once the media is known: a station loaded while
            # stopped arrives with an empty track, and the name read above
            # came from the media URI before this event replaced it -- a
            # stopped AccuRadio station lost "AccuRadio".
            self._name_service(transport)
        if media_changed:
            self._forget_source(transport)
        if "NumberOfTracks" in props:
            transport.queue_length = _as_int(props["NumberOfTracks"])
        # Commands that hand the transport to the queue set a kept play mode
        # themselves; this is for a switch made anywhere else (the Sonos app
        # starting a queue row).
        due = transport.note_queue_mode()
        if due:
            asyncio.get_running_loop().create_task(self._set_held_mode(state, due))
        if props.get("CurrentTrackMetaData"):
            self._apply_track_metadata(transport, props["CurrentTrackMetaData"])
        elif "CurrentTrackMetaData" in props and not transport.track_uri:
            # The speaker says there is no current track: an emptied queue
            # reports CurrentTrackURI and CurrentTrackMetaData both empty.
            # The last song's words and art had stayed, and a room
            # read "Land Of The Blind - Information Society" over a queue of
            # 0 songs where the Windows app reads "[No music selected]".
            self._forget_track(transport, again=not prev_track and not media_changed)
        if "NextTrackMetaData" in props:
            following = parse_didl(props["NextTrackMetaData"] or "")
            head = following[0] if following else None
            transport.next_title = clean_title(head.title) if head and not _uri_like(head.title) else ""
            transport.next_artist = (head.artist if head else "") or ""
            # The next track's cover is fetched now, while the speaker has
            # time for it. Asked for at the moment of a skip, a speaker busy
            # starting the track kept the page on the last cover for seconds.
            self.prefetch_art(self._speaker_url(state, head.art_uri if head else ""))
        goes_on = False
        if transport.track_uri != prev_track:
            # A subscription's first event tells what plays by then, not what
            # has just begun.
            seen = event.seq != 0 and bool(props.get("CurrentTrackMetaData"))
            goes_on = self._place_in_song(transport, prev_track, prev_song, seen) and not began
            if prev_track and not goes_on:
                # Counted from its start until its position is read.
                transport.rel_time = "0:00:00"
                transport.position_read_at = monotonic()
                transport.position_exact = False
                transport.position_waiting = False
            self._track_changed(state)
            self._audio_changed(state)
        if "TransportState" in props and state_before != transport.state:
            if state.is_coordinator:
                asyncio.create_task(self.dropouts.transport(state, state_before, transport.state,
                                                             new_track=transport.track_uri != prev_track),
                                    name=f"dropout:{state.uuid}")
            else:
                self.dropouts.forget(state.uuid)
        if transport.is_home_theater and (media_changed or track_changed):
            # Last read when the television was last on, which says nothing of
            # now: the signal and its format are unknown until they are read.
            state.ht_audio_in = state.ht_signal = None
        # Radio streams carry the now-playing text separately from the track.
        #
        # The container's name only arrives with EnqueuedTransportURIMetaData,
        # and a source change does not always bring that field along. Keeping
        # the old name then left a room tile naming the station it used to be
        # playing -- the user's "sometimes updates, sometimes doesn't".
        # A new media URI means a new container, so the old name
        # goes whether or not a replacement came with it.
        if props.get("EnqueuedTransportURIMetaData"):
            items = parse_didl(props["EnqueuedTransportURIMetaData"])
            if items and items[0].title:
                # The container being played: a station, playlist or album.
                transport.container_title = items[0].title
                if not transport.title:
                    transport.title = items[0].title
        if "EnqueuedTransportURI" in props:
            state.enqueued_metadata = props.get("EnqueuedTransportURIMetaData", "") or ""
        note_queue_source(state, transport, props)
        if props.get("AVTransportURIMetaData"):
            state.media_metadata = props["AVTransportURIMetaData"]
            state.media_metadata_uri = transport.media_uri
            self._use_station_art(state)
            if not transport.container_title:
                self._apply_media_metadata(transport, props["AVTransportURIMetaData"])
        elif props.get("CurrentTrackMetaData") and transport.source == "http_stream":
            # The song's cover may come after the station's own picture.
            self._use_station_art(state)
        self._name_station(transport)
        self._name_file(transport)
        # A sleep timer set or cleared anywhere shows up here first; clients
        # read the timers again when told.
        timer_changed = ("SleepTimerGeneration" in props
                         and props["SleepTimerGeneration"] != state.sleep_generation)
        if timer_changed:
            state.sleep_generation = props["SleepTimerGeneration"]

        await self._publish_zone(state)

        if timer_changed:
            await self._broadcast({"type": "sleep", "zone": state.uuid})
            # A speaker joining a group takes the group's generation, and only
            # the coordinator answers for the timer (a member refuses the read
            # with UPnP error 800), and the coordinator's timer is followed already.
            if state.is_coordinator:
                task = asyncio.create_task(self._follow_sleep_timer(state),
                                           name=f"sleep timer {state.uuid}")
                task.add_done_callback(_note_unwaited_failure)
        if transport.is_home_theater:
            # The signal is not evented; it is read again when the
            # home-theater transport reports anything.
            self._ask_soon(state, "TV format", self._ask_tv_format(state))
            if media_changed or track_changed:
                self._ask_soon(state, "TV input", self._read_tv_input(state))
        if media_changed:
            # The new source's own name and current-track text are read back
            # now rather than waited for: the events that carry them can
            # trail the switch by seconds, and Now Playing kept the previous
            # station's Station / On Now / Information lines up meanwhile
            # (seen on TuneIn station changes).
            self._ask_soon(state, "source", self._ask_source(state))
        if props.get("CurrentTrackMetaData"):
            # Read while a stream opens, the player's current track is its
            # playlist file ("playlist", "regc-80s80sreggae...") with no show,
            # and applying it blanked a TuneIn station's On Now line for
            # seconds: the event's own text stands.
            self._drop_question(state, "text")
        elif media_changed:
            self._ask_soon(state, "text", self._ask_text(state))
        if evented_actions:
            self._drop_question(state, "actions")
        elif media_changed or began or track_changed:
            # An event that changed what plays without saying what it will
            # take: ask. The apps label the room menu from this (a queue or an
            # on-demand station offers "Pause Group", a broadcast stream "Stop
            # Group"), and a station's Next comes and goes with its skip limit.
            self._ask_soon(state, "actions", self._ask_actions(state))
        if transport.state == "PLAYING" and (began or track_changed or media_changed):
            self._note_played_soon(state)
        elif event.seq == 0 and transport.state != "TRANSITIONING":
            # A subscription's first event, on start or after a reconnect:
            # a room sitting on a source Sonora never saw start played it
            # while nothing was listening, and the cloud's history has it.
            # The same goes for a room already playing that was read before
            # this event, which then shows no change.
            self._note_played_soon(state, catch_up=True)

        # Playback that has just started, and every track after it, settles the
        # position: no event carries RelTime, so without this the clients go on
        # counting from where the *previous* track had reached. A new track then
        # appeared part way along the bar and its countdown ran out before the
        # music did, which is what Amazon Music's stream looked like beside the
        # desktop app. One small call per track, which is
        # what the app does too.
        starts = began or (track_changed and transport.state in MOVING)
        if goes_on and not halted:
            # The music never stopped, so there is no start to wait for.
            self._ask_soon(state, "position", self._settle_position(state, transport.track_uri))
        elif starts or halted or media_changed or (transport.track_uri and not transport.position_read_at):
            self._ask_soon(state, "position", self._ask_position(state, transport.track_uri, settle=starts))
        elif track_changed or transport.state != state_before:
            self._drop_question(state, "position")
        elif ("CurrentTrackURI" in props and transport.state == "PLAYING"
              and transport.position_read_at and not transport.position_waiting):
            self._ask_soon(state, "replay", self._ask_replay(state, transport.track_uri))

    def _place_in_song(self, transport: TransportState, prev_track: str,
                       prev_song: tuple[str, str, str] | None, seen: bool) -> bool:
        """Say how much of its song went before a track that has just begun
        (TransportState.song_before). ``seen`` is whether it was seen to begin.

        Where it goes on with the song of the track before it, the room's
        count is carried over to it and True comes back. The track before is
        as long as its own file says: the event that tells of this one is up
        to a few seconds late, and the count has run on past the end of the
        other by as much, which is how far into this one the room is.
        """
        before, transport.song_before = transport.song_before, None
        song = _unmeasured_song(transport)
        if song is None or not seen:
            return False
        if song != prev_song:
            # A room that leaves its group can be handed a song partway.
            if not prev_track.startswith("x-rincon:"):
                transport.song_before = 0.0
            return False
        read = self._audio_read.get(prev_track)
        if before is None or read is None or not read.duration:
            return False
        transport.song_before = before + read.duration
        counted = _clock_seconds(transport.rel_time)
        if counted is None or transport.state != "PLAYING" or transport.position_waiting:
            return False
        now = monotonic()
        over = counted + now - transport.position_read_at - read.duration
        if over < -1:
            return False
        transport.rel_time = "0:00:00"
        transport.position_read_at = now - max(0.0, over)
        return True

    # -- presses ----------------------------------------------------------------

    async def show_press(self, state: ZoneState, shown: str) -> Press | None:
        """Show Play, Pause, or Stop as it is pressed.

        The speaker's word for it can be a while coming: its event is sent to
        every controller in the house in turn, and on a weak link each may be
        held up for seconds, while the speaker itself has long since done what
        it was asked. What is shown is ``shown`` until it says otherwise, and
        what it last said comes back if it refuses (press_refused).

        None where there is nothing to show: the room is doing that already,
        or its speaker has said it will not.
        """
        transport = state.transport
        if shown in MOVING:
            empty = transport.source == "idle" or (transport.plays_own_queue and not transport.queue_length)
            unchanged = transport.state in MOVING or empty
        elif shown == "STOPPED":
            unchanged = transport.state == "STOPPED" or not transport.can_stop
        else:
            unchanged = transport.state not in MOVING or not transport.can_pause
        if unchanged or not state.online:
            return None
        # Pressed again before the speaker answered the last: what it last
        # said is still what it said before that one.
        last = self._press_on(state)
        was = last if last is not None and last.taken is None else transport
        press = Press(shown, was.track_uri, was.state, was.rel_time, was.position_read_at,
                      was.position_exact, was.position_waiting, follows=last is not None)
        carry_position(transport, shown, monotonic())
        transport.state = shown
        self._presses[state.uuid] = press
        self._told[state.uuid] += 1
        for what in ("press", "position", "replay"):
            self._drop_question(state, what)
        await self._publish_zone(state)
        return press

    def press_taken(self, state: ZoneState, press: Press | None) -> None:
        """The speaker has taken a press. Its event says the rest; where that
        is late or lost, the speaker is asked."""
        shown = self._presses.get(state.uuid)
        if press is None or shown is None:
            return
        if shown is press:
            press.taken = monotonic()
            self._ask_soon(state, "press", self._ask_doing(state, PRESS_ASKED))
        elif shown.taken is None:
            # Another waits behind it: that one starts from here.
            carry_position(shown, press.shown, monotonic())
            shown.state = shown.after = press.shown

    def press_over(self, state: ZoneState) -> Press | None:
        """The room has been given something else to play since: what its
        speaker says from here on is about that. Returns the press this ends."""
        self._drop_question(state, "press")
        return self._presses.pop(state.uuid, None)

    async def press_refused(self, state: ZoneState, press: Press | None) -> None:
        """The speaker would not, or did not answer: show what it last said,
        and ask, since a refusal can mean that was no longer so."""
        shown = self._presses.get(state.uuid)
        transport = state.transport
        # Not over a later press, nor over what the speaker has said since.
        if press is None or press.confirmed or shown not in (press, None) \
                or (shown is None and transport.state != press.shown):
            return
        self._presses.pop(state.uuid, None)
        if press.taken is None:         # one that was is so; what failed came after it
            transport.state = press.state
            if transport.track_uri == press.track_uri:
                transport.rel_time, transport.position_read_at = press.rel_time, press.position_read_at
                transport.position_exact, transport.position_waiting = press.position_exact, press.position_waiting
            await self._publish_zone(state)
            if transport.state == "PLAYING":
                self._ask_soon(state, "position", self._settle_position(state, transport.track_uri))
        self._ask_soon(state, "press", self._ask_doing(state, (0,)))

    async def is_as_pressed(self, state: ZoneState, press: Press) -> bool:
        """Whether the speaker says it is doing what a press asked for."""
        try:
            info = await self.soap.call(state.host, const.AV_TRANSPORT, "GetTransportInfo", {"InstanceID": 0})
        except Exception:
            return False
        return (info.get("CurrentTransportState", "") in MOVING) == press.starts

    def _press_on(self, state: ZoneState) -> Press | None:
        """The press shown on a room, while its speaker may still say something
        from before it."""
        press = self._presses.get(state.uuid)
        if press is not None and press.taken is not None and monotonic() - press.taken > PRESS_STANDS:
            del self._presses[state.uuid]
            return None
        return press

    def _stands_over(self, state: ZoneState, press: Press, said: str, *, asked: bool) -> bool:
        """Whether what a speaker says is to be shown over a press.

        What it answers when asked is, whatever it says: that was after it
        took the press. An event may have been on its way since before then,
        and shown, it put a paused room back to playing until the next one
        came. A speaker's events come in the order it sent them, so one that
        bears the press out is the last of those. Any other is not shown, and
        the speaker is asked how things are.
        """
        borne_out = (said in MOVING) == press.starts
        if said != press.state:
            carry_position(press, said, monotonic())
            press.state = said
        if asked:
            press.answer, press.after = said, ""
            if not borne_out:
                del self._presses[state.uuid]
            return True
        # Not an earlier press's event, nor one from before the last answer.
        if borne_out and (press.answer or not press.follows) and (press.answer, said) != ("PLAYING", "TRANSITIONING"):
            press.confirmed = True
            del self._presses[state.uuid]
            self._drop_question(state, "press")
            return True
        if press.taken is not None:
            self._ask_soon(state, "press", self._ask_doing(state, (0, *PRESS_ASKED)))
        return False

    async def _ask_doing(self, state: ZoneState, waits: tuple[float, ...]) -> None:
        """Ask what a room is doing, after a press or a start that no event
        has told of, for as long as its speaker does not say.

        An answer at odds with a press is shown at once where an event was
        too, and otherwise only once it has been given twice: a speaker slow
        to start may not have moved yet when it is first asked.
        """
        told = self._told[state.uuid]
        sure = not waits[0]
        for wait in waits:
            await asyncio.sleep(wait)
            if self._told[state.uuid] != told:
                return
            try:
                info = await self.soap.call(
                    state.host, const.AV_TRANSPORT, "GetTransportInfo", {"InstanceID": 0}, timeout=4.0, retries=0)
            except Exception:
                continue
            if self._told[state.uuid] != told:
                return
            said = info.get("CurrentTransportState", "")
            press = self._press_on(state)
            if not sure and press is not None and (said in MOVING) != press.starts:
                sure = True
                continue
            if said:
                await self._on_transport(Event(state.host, "AVTransport", {"TransportState": said}, seq=ASKED))
                told = self._told[state.uuid]
            if said != "TRANSITIONING":
                return

    # -- what an event leaves open --------------------------------------------

    def _ask_soon(self, state: ZoneState, what: str, asking: Coroutine) -> None:
        """Ask a room's speaker something beside its line of events, in place
        of the same question if that is still out: what raised it again is
        newer than what it was asked about."""
        self._drop_question(state, what)
        task = asyncio.create_task(asking, name=f"{what} {state.uuid}")
        task.add_done_callback(_note_unwaited_failure)
        self._asking[state.uuid, what] = task

    def _drop_question(self, state: ZoneState, what: str) -> None:
        held = self._asking.pop((state.uuid, what), None)
        if held is not None and not held.done():
            held.cancel()

    async def _ask_tv_format(self, state: ZoneState) -> None:
        info = await self.soap.call(state.host, const.DEVICE_PROPERTIES, "GetZoneInfo")
        code = _as_int(info.get("HTAudioIn", ""), -1)
        state = self.zones.get(state.uuid, state)
        state.ht_audio_in = None if code < 0 else code
        await self._publish_zone(state)

    async def _ask_source(self, state: ZoneState) -> None:
        """Read the name of what a room has been given to play."""
        media = await self.soap.call(state.host, const.AV_TRANSPORT, "GetMediaInfo", {"InstanceID": 0})
        if media.get("CurrentURI", "") == state.transport.media_uri:
            self._apply_media_metadata(state.transport, media.get("CurrentURIMetaData", ""))
            await self._publish_zone(state)

    async def _ask_text(self, state: ZoneState) -> None:
        """Read the current track's text."""
        position = await self.soap.call(state.host, const.AV_TRANSPORT, "GetPositionInfo", {"InstanceID": 0})
        if position.get("TrackMetaData"):
            self._apply_track_metadata(state.transport, position["TrackMetaData"])
            await self._publish_zone(state)

    async def _ask_actions(self, state: ZoneState) -> None:
        transport = state.transport
        actions = await self._transport_actions(state.host)
        if actions != (transport.can_pause, transport.can_seek, transport.can_next, transport.can_previous, transport.can_stop):
            (transport.can_pause, transport.can_seek,
             transport.can_next, transport.can_previous, transport.can_stop) = actions
            await self._publish_zone(state)

    def _note_played_soon(self, state: ZoneState, catch_up: bool = False) -> None:
        """Put what a room plays on its household's list, once the name of its
        source is in hand: a station goes on it by name."""
        media = state.transport.media_uri

        async def note() -> None:
            asked = self._asking.get((state.uuid, "source"))
            if asked is not None and not state.transport.container_title:
                await asyncio.wait({asked})
            if state.transport.media_uri == media:
                await self._note_recently_played(self.zones.get(state.uuid, state), catch_up=catch_up)
        self._ask_soon(state, "played", note())

    async def _ask_position(self, state: ZoneState, uri: str, *, settle: bool) -> None:
        """Read where a track has begun or come to rest, and with ``settle``,
        pin it to the speaker's own count once it plays."""
        transport = state.transport
        held = transport.position_read_at
        asked = monotonic()
        try:
            position = await self.soap.call(
                state.host, const.AV_TRANSPORT, "GetPositionInfo", {"InstanceID": 0})
        except Exception:
            position = None
        # Not where it has been read or set since: a seek reads its own.
        if position is not None and transport.position_read_at == held:
            self._take_position(transport, position, (asked + monotonic()) / 2)
            await self._publish_zone(state)
        if settle:
            await self._settle_position(state, uri)

    @staticmethod
    def _take_position(transport: TransportState, position, read_at: float) -> None:
        transport.rel_time = position.get("RelTime", "")
        transport.position_read_at = read_at
        transport.position_exact = False
        # A track read at 0:00 as it begins may still be buffering:
        # the clients wait at 0:00 until the count is seen to move.
        transport.position_waiting = (
            transport.state in MOVING and _clock_seconds(transport.rel_time) == 0)
        transport.track_duration = position.get("TrackDuration", transport.track_duration)

    async def _ask_replay(self, state: ZoneState, uri: str) -> None:
        """Whether a playing track has begun again.

        The same track starting over says nothing new: a track on repeat, or
        a song queued twice in a row, comes back with the same URI and the
        room PLAYING throughout. The event that marks it is read against
        where the clients have counted to, and a reading well behind that is
        the track begun again; left alone, the clients counted on past its
        end and the lyrics stayed on the last line.
        """
        transport = state.transport
        held = transport.position_read_at
        asked = monotonic()
        try:
            position = await self.soap.call(
                state.host, const.AV_TRANSPORT, "GetPositionInfo", {"InstanceID": 0})
        except Exception:
            return
        read_at = (asked + monotonic()) / 2
        if transport.track_uri != uri or transport.state != "PLAYING" or transport.position_read_at != held:
            return
        base, now = _clock_seconds(transport.rel_time), _clock_seconds(position.get("RelTime", ""))
        if base is None or now is None or now + REPLAY_GAP >= base + read_at - held:
            return
        self._take_position(transport, position, read_at)
        await self._publish_zone(state)
        self._ask_soon(state, "position", self._settle_position(state, uri))

    async def _settle_position(self, state: ZoneState, uri: str) -> None:
        """Pin a playing track's position to the speaker's own count.

        The reading taken when a track begins is often taken while the
        speaker is still filling its buffer, and the music starts a moment
        after it: a client counting from that reading runs ahead of what is
        heard by however long the buffering took, which the karaoke words show
        plainly. Once the music has had time to start, the position is read
        until the speaker's count of seconds ticks over, which places it to a
        tenth of a second or so, and once more a little later in case the
        start stumbled. A dozen small calls on the local network per track.
        """
        if state.transport.position_waiting:
            await self._await_start(state, uri)
        for wait in SETTLE_AFTER:
            await asyncio.sleep(wait)
            transport = state.transport
            if transport.track_uri != uri or transport.state != "PLAYING":
                return
            if await self._read_tick(state, uri):
                await self._publish_zone(state)

    async def _await_start(self, state: ZoneState, uri: str) -> None:
        """Watch a track read at 0:00 until the speaker's count moves.

        A speaker can report PLAYING while a stream is still buffering, its
        position held at 0:00. A client counting from the first reading ran a
        few seconds ahead and was pulled back to the start when the position
        was next read. Reading every quarter second until the count reaches
        0:01 starts the clients' clocks with the music. Gives up after
        START_WAIT seconds and lets the clients count from where it stands.
        """
        transport = state.transport
        last_mid = monotonic()
        deadline = last_mid + START_WAIT
        while monotonic() < deadline:
            await asyncio.sleep(0.25)
            if transport.track_uri != uri or not transport.position_waiting:
                return
            sent = monotonic()
            try:
                position = await self.soap.call(
                    state.host, const.AV_TRANSPORT, "GetPositionInfo", {"InstanceID": 0})
            except Exception:
                continue
            got = monotonic()
            if transport.track_uri != uri or not transport.position_waiting:
                return
            rel = position.get("RelTime", "")
            seconds = _clock_seconds(rel)
            mid = (sent + got) / 2
            if seconds is None:
                break
            if seconds >= 1:
                transport.rel_time = rel
                # From 0 to 1 between two close readings places the tick
                # between them; a larger step only says it has started.
                transport.position_exact = seconds == 1
                transport.position_read_at = (last_mid + mid) / 2 if seconds == 1 else mid
                break
            last_mid = mid
        else:
            # Still at 0:00: count on from now rather than hold forever.
            transport.position_read_at = monotonic()
            transport.position_exact = False
        # Not where this was called off: another watch has the track then,
        # and the clients go on waiting for that one.
        if transport.track_uri == uri and transport.position_waiting:
            transport.position_waiting = False
            await self._publish_zone(state)

    async def _read_tick(self, state: ZoneState, uri: str) -> bool:
        """Read the position until its whole second changes; True once placed."""
        first = None
        last_mid = 0.0
        deadline = monotonic() + 1.4
        while monotonic() < deadline:
            sent = monotonic()
            try:
                position = await self.soap.call(
                    state.host, const.AV_TRANSPORT, "GetPositionInfo", {"InstanceID": 0})
            except Exception:
                return False
            got = monotonic()
            transport = state.transport
            if transport.track_uri != uri or transport.state != "PLAYING":
                return False
            rel = position.get("RelTime", "")
            seconds = _clock_seconds(rel)
            mid = (sent + got) / 2
            if seconds is None:
                return False
            if first is None:
                first = seconds
            elif seconds == first + 1:
                # The second turned over between the last reading and this one.
                transport.rel_time = rel
                transport.position_read_at = (last_mid + mid) / 2
                transport.position_exact = True
                return True
            elif seconds != first:
                return False
            last_mid = mid
            await asyncio.sleep(0.08)
        return False

    async def repost_position(self, zone_uuid: str) -> None:
        """Re-read a coordinator's position and tell the browsers.

        ``RelTime`` is not evented, so nothing tells a client that the track
        jumped: the browsers carry the position forward a second at a time
        from the last value they were given, and after a seek they were out
        by however far the seek moved (a three-hour Mixcloud show, Sonora
        reading 3:20 where the app read 20:29).
        """
        state = self.zones.get(zone_uuid)
        if state is None:
            return
        try:
            position = await self.soap.call(
                state.host, const.AV_TRANSPORT, "GetPositionInfo",
                {"InstanceID": 0})
        except Exception as exc:
            log.info("position re-read failed for %s: %s", state.name, exc)
            return
        state.transport.rel_time = position.get("RelTime", "")
        state.transport.position_read_at = monotonic()
        state.transport.position_exact = False
        state.transport.position_waiting = False
        state.transport.track_number = position.int_("Track")
        state.transport.track_duration = position.get("TrackDuration", "")
        await self._publish_zone(state)

    def _name_service(self, transport) -> None:
        """Set the service id and name from the ``sid`` in the URIs.

        The track URI answers it while something plays. A room stopped on a
        station has no track URI but still holds the station as its media
        URI, and the app keeps naming the service in that state ("Pandora"
        over the station's name, seen 2026-09-06), so that is read next.
        """
        match = (re.search(r"[?&]sid=(\d+)", transport.track_uri or "")
                 or re.search(r"[?&]sid=(\d+)", transport.media_uri or ""))
        transport.service_id = int(match.group(1)) if match else None
        transport.service_name = (
            self._service_names.get(transport.service_id, "") if match else "")
        if match is None:
            self._name_session_service(transport)

    def _name_session_service(self, transport) -> None:
        if not transport.is_external_session and "x-sonos-vli:" not in (transport.media_uri or ""):
            return
        found = _session_service(transport, self._service_names)
        if found:
            transport.service_id, transport.service_name = found

    async def _on_rendering(self, event: Event) -> None:
        state = self._zone_for_host(event.host)
        if state is None:
            return
        master = event.channels.get("Master", {})
        props = event.properties
        if "Volume" in master:
            state.volume = _as_int(master["Volume"])
            self._note_volume_before_sleep(state)
        if "Mute" in master:
            state.muted = master["Mute"] == "1"
        # Balance is the two channels' levels, which set_balance writes and the speaker
        # announces here. It was never read back, so every slider showed it centered.
        if "Volume" in event.channels.get("LF", {}) or "Volume" in event.channels.get("RF", {}):
            state.channel_left = _as_int(event.channels.get("LF", {}).get("Volume", state.channel_left))
            state.channel_right = _as_int(event.channels.get("RF", {}).get("Volume", state.channel_right))
            state.balance = _balance_of(state.channel_left, state.channel_right)
        if "Bass" in props:
            state.bass = _as_int(props["Bass"])
        if "Treble" in props:
            state.treble = _as_int(props["Treble"])
        if "Loudness" in event.channels.get("Master", {}):
            state.loudness = event.channels["Master"]["Loudness"] == "1"
        elif "Loudness" in props:
            state.loudness = props["Loudness"] == "1"
        if "SupportsMaxDialogLevel" in props:
            state.speech_max = props["SupportsMaxDialogLevel"] == "1"
        if "OutputFixed" in props:
            state.fixed_output = props["OutputFixed"] == "1"
        await self._publish_zone(state)

    async def _on_group_rendering(self, event: Event) -> None:
        state = self._zone_for_host(event.host)
        if state is None:
            return
        props = event.properties
        if "GroupVolume" in props:
            state.group_volume = _as_int(props["GroupVolume"])
        if "GroupMute" in props:
            state.group_muted = props["GroupMute"] == "1"
        await self._publish_zone(state)

    async def _on_audio_in(self, event: Event) -> None:
        """Whether anything is plugged into this player's line-in socket."""
        state = self._zone_for_host(event.host)
        if state is None:
            return
        raw = event.properties.get("LineInConnected")
        if raw is None:
            return
        state.line_in_connected = str(raw) in ("1", "true", "True")
        await self._publish_zone(state)

    async def _on_device_properties(self, event: Event) -> None:
        state = self._zone_for_host(event.host)
        if state is None:
            return
        state.radio = RadioFacts.from_event_properties(event.properties)
        if "LastChangedPlayState" in event.properties:
            state.last_play_state = event.properties["LastChangedPlayState"]
        if event.properties.get("ZoneName"):
            state.name = event.properties["ZoneName"]
        # The icon comes in the same event as the name. Left to the topology
        # refresh, a new one showed several seconds after the new name. The
        # room's own player is the one that says it, and its record is
        # updated too, so the topology event that follows reads as nothing
        # new and a rebuild before it keeps the icon.
        icon = event.properties.get("Icon")
        if icon and event.host == state.host:
            state.room_icon = icon
            for household in self.households.values():
                zone = household.zones.get(state.uuid)
                if zone is not None:
                    zone.primary.icon = icon
        await self._publish_zone(state)

    async def _on_topology_event(self, event: Event) -> None:
        """Rebuild topology when the household says it changed.

        Grouping changes arrive as a burst of events from several speakers, so
        rebuilding is debounced rather than done once per event.
        """
        await self._note_service_change(event)
        await self._note_software_update(event)
        news = self._is_topology_news(event)
        # The event carries the topology itself. Applied at once, a grouping
        # change shows as soon as the speakers announce it, as the Windows app
        # has it; the full rediscovery behind it takes ten seconds or more
        # and used to be the only path.
        state_xml = event.properties.get("ZoneGroupState", "")
        # Not from a speaker that has stopped answering: it may be describing
        # the household as it was before it dropped off.
        if state_xml and not self.soap.is_silent(event.host) \
                and event.host not in getattr(self.registry, "_down", set()):
            try:
                applied = await self._apply_topology(event.host, state_xml)
            except Exception:
                log.exception("applying evented topology failed")
                applied = False
            self._check_idle(event.host)
            # Applied, one that brings no news needs no rediscovery behind it,
            # and nor does a subscription's opening message, which is the
            # state as it stands.
            if applied and (event.seq == 0 or not news):
                return
        elif not news:
            return
        if self._retopology is not None and not self._retopology.done():
            # A refresh is already reading the topology, and may have read it
            # before this change settled: one more follows it. Dropping these
            # left Sonora showing a group the speakers had split, after a
            # coordinator hand-off whose events landed during a refresh slowed
            # by two unreachable players. A subscription's first
            # message (SEQ 0) is not a change, only the state as it stands,
            # and every refresh subscribes afresh: counting those kept Sonora
            # refreshing back to back.
            if event.seq > 0:
                self._retopology_again = True
            return
        self._retopology = asyncio.create_task(self._debounced_retopology())

    #: What a topology event can carry that says nothing of which speakers
    #: there are or how they are grouped. Each is seen to on its own.
    _ASIDE = frozenset({"ThirdPartyMediaServersX", "AvailableSoftwareUpdate", "AlarmRunSequence"})

    def _is_topology_news(self, event: Event) -> bool:
        """Whether a topology event changes anything Sonora takes from one.

        Every speaker sends one when a room anywhere in its household starts
        to play or goes idle, when a portable's battery is a little lower, and
        when a TV is turned on. Nothing here is read from what those change,
        and yet each had every speaker of every household found, described,
        read, and subscribed to again: a hundred times a day and more, and just
        as a room was starting, which a speaker on a weak link could least
        afford. So each is compared, as far as it is read, with that player's
        last.
        """
        said: dict[str, object] = {k: v for k, v in event.properties.items() if k not in self._ASIDE}
        if said.get("ZoneGroupState"):
            try:
                said["ZoneGroupState"] = parse_zone_group_state(event.properties["ZoneGroupState"])
            except Exception:
                pass            # left as text: any difference counts
        before = self._topology_said.setdefault(event.host, {})
        news = any(key not in before or before[key] != value for key, value in said.items())
        before.update(said)
        return news

    def _check_idle(self, host: str) -> None:
        """Hold what a household says of its rooms against what is shown.

        A speaker on a weak link can lose an event of its own on the way here,
        and the room then stays as it was until the next. The rest of the
        household hears it all the same, and each of them says in its own
        events which rooms are at rest. A room that has just started or gone
        idle by their account, and is not shown so, is asked.
        """
        told = self._topology_said.get(host, {}).get("ZoneGroupState")
        for uuid, player in (told[0] if isinstance(told, tuple) else {}).items():
            state = self.zones.get(uuid)
            if state is None or player.idle is None:
                continue
            before, self._idle[uuid] = self._idle.get(uuid), player.idle
            if (before is not None and before != player.idle and state.is_coordinator
                    and player.idle == (state.transport.state in MOVING)):
                self._ask_soon(state, "idle", self._ask_unheard(state))

    async def _ask_unheard(self, state: ZoneState) -> None:
        """Read a room again if it is doing something no event has told of."""
        info = await self.soap.call(state.host, const.AV_TRANSPORT, "GetTransportInfo", {"InstanceID": 0})
        said = info.get("CurrentTransportState", "")
        if not said or said == state.transport.state or self._press_on(state) is not None:
            return
        log.info("%s is %s, which no event of its own has said; reading it again", state.name, said)
        await self._refresh_transport(state)
        await self._publish_zone(state)
        self._follow_reading(state)

    def _follow_reading(self, state: ZoneState) -> None:
        """Ask what an event of the same news would have asked, where a room
        was read instead."""
        transport = state.transport
        if transport.state == "PLAYING":
            self._ask_soon(state, "position", self._settle_position(state, transport.track_uri))
        elif transport.state == "TRANSITIONING":
            self._ask_soon(state, "press", self._ask_doing(state, PRESS_ASKED))
        if transport.is_home_theater:
            self._ask_soon(state, "TV input", self._read_tv_input(state))

    async def _note_software_update(self, event: Event) -> None:
        """Pass on a change in a household's speaker update as the speakers
        announce it, which is how the S1 apps learn of one: they keep no
        timer of their own. Every topology event carries the update the
        players last found (AvailableSoftwareUpdate) and, in ZoneGroupState,
        the software each player runs. When either changes, the cached
        answer is dropped and the pages are told to ask again, so "Update
        Now" appears as an update is found and goes once the players run it.
        """
        props = event.properties
        if "AvailableSoftwareUpdate" not in props and "ZoneGroupState" not in props:
            return
        household = next((h for h in self.households.values()
                          if any(p.host == event.host for p in h.players.values())), None)
        if household is None:
            return
        previous = self._update_seen.get(household.id)
        if "AvailableSoftwareUpdate" in props:
            item = parse_update_item(str(props.get("AvailableSoftwareUpdate") or ""))
            offered = item.get("version", "") if item.get("type") == "Software" else ""
        else:
            offered = previous[0] if previous else ""
        running: dict[str, str] = {}
        if props.get("ZoneGroupState"):
            try:
                players, _, _ = parse_zone_group_state(props["ZoneGroupState"])
            except Exception:
                players = {}
            running = {uuid: p.software_version for uuid, p in players.items()
                       if p.software_version and uuid in household.players}
            # What a player says it runs is the truth: the update's own check
            # compares against these, and rediscovery after a restart lags.
            for uuid, version in running.items():
                household.players[uuid].software_version = version
                if uuid in self.zones:
                    self.zones[uuid].software_version = version
        if not running and previous:
            running = dict(previous[1])
        seen = (offered, tuple(sorted(running.items())))
        self._update_seen[household.id] = seen
        if previous is not None and seen != previous:
            log.info("speaker update news for %s: offered %s, running %s", household.id[:22],
                     offered or "nothing", ", ".join(sorted(set(running.values()))) or "unknown")
            self._software_updates.pop(household.id, None)
            await self._broadcast({"type": "softwareUpdate", "household": household.id})

    async def _note_service_change(self, event: Event) -> None:
        """When a speaker's configured-service list changes, refresh it live.

        The account list rides along in ``ThirdPartyMediaServersX``, sealed
        with the household cipher. Every new value is opened and kept, because
        it carries each account's nickname the moment the speakers have it --
        the cloud's registration list takes its time. A change also means a
        service was added or removed (here or in another app), so the cloud
        cache is dropped and clients are told to refetch; the first value from
        a host seeds the baseline without that broadcast.
        """
        blob = event.properties.get("ThirdPartyMediaServersX")
        if not blob:
            return
        previous = self._service_blob.get(event.host)
        if blob == previous:
            return
        self._service_blob[event.host] = blob
        says = self._note_accounts(event.host, blob)
        said = self._service_list_said.get(event.host)
        self._service_list_said[event.host] = says
        if previous is None:
            # The first account list from a player is a baseline, not news --
            # but a directory read before any had arrived (_account_list_in
            # gave up on it) knows none of the household's accounts, and one
            # is kept now, so that household's is dropped to be read again
            # with them. Only when it was read with different accounts,
            # though: every player of a household sends the same list, a dozen
            # of them at start-up, and each was dropping the directory the one
            # before had fixed. A read still waiting for the list has no basis
            # yet, and will have this one.
            household = self.household_of(self._host_to_zone.get(event.host, ""))
            basis = self._directory_basis.get(household.id) if household is not None else None
            if basis is not None and basis != frozenset(self.configured_sids(household.id)):
                self.forget_service_directory(household.id)
            return
        # New text is not a new list. A player seals the list afresh for every
        # event it sends, so the same accounts never arrive as the same text
        # twice (measured 2026-12-10: three subscriptions to one player, three
        # different texts, each opening to the same 29 accounts and logins).
        # Compared as text, every rescan had all twelve players reporting a
        # change, and each round read both households' lists from the cloud
        # again: 533 reads in two days while neither list changed. The
        # accounts have been kept above, a rotated login among them; only a
        # list that says something else is news. One that could not be opened
        # is still judged by its text.
        if says is not None and says == said:
            return
        # Every player reports the change on its own, a dozen events in a few
        # seconds after an add in the Sonos app. One refresh a moment after the
        # last of them is enough; each event would otherwise cost a cloud
        # fetch and a client refresh of its own.
        log.info("configured-service list changed on %s; refresh scheduled", event.host)
        if self._services_refresh is not None and not self._services_refresh.done():
            self._services_refresh.cancel()
        self._services_refresh = asyncio.create_task(self._debounced_services_refresh())

    def _note_accounts(self, host: str, blob: str) -> tuple | None:
        """Open a household's account list and keep it, credentials dropped.

        Returns what the list says, to tell one list from another: each
        account, its name, and its serial, without the logins, which a
        provider rotates without the list changing. None where it could not
        be opened.
        """
        household = self.household_of(self._host_to_zone.get(host, ""))
        if household is None:
            return None
        found = accounts.parse(blob, household.id)
        if not found:
            return None
        self._keep_accounts(household.id, found)
        return tuple(sorted((a.udn, a.nickname, a.serial) for a in found))

    def _keep_accounts(self, household_id: str, found: list[accounts.Account]) -> dict[str, accounts.Account]:
        self.accounts[household_id] = held = {a.udn: a for a in found}
        came = self._accounts_awaited.pop(household_id, None)
        if came is not None:
            came.set()
        return held

    def _accounts_for(self, household_id: str) -> dict[str, accounts.Account]:
        """The household's accounts, opening a stored blob if none are held.

        The first event from a host can arrive before the topology knows which
        household that host is in, and that blob is then never opened. Rather
        than wait for the next one -- which only comes when a service is added
        or removed -- the stored value is opened on the first question asked.
        """
        held = self.accounts.get(household_id)
        if held is not None:
            return held
        household = self.households.get(household_id)
        if household is None:
            return {}
        for player in household.players.values():
            found = accounts.parse(self._service_blob.get(player.host or "", ""),
                                   household_id)
            if found:
                return self._keep_accounts(household_id, found)
        return {}

    def configured_sids(self, household_id: str) -> set[int]:
        """Browse sids the household has an account for, from the speakers.

        ``ThirdPartyMediaServersX`` names every configured account and the
        service type it belongs to, which is the browse sid shifted left by
        eight. This is the household's own record, so it stands whether or not
        anyone is signed in to Sonos -- and it names a service configured but
        never yet saved from, which inferring use from saved content cannot
        (closed).
        """
        # A service's account type is its sid times 256, plus 7 (Spotify is
        # 3079, Sonos Radio 77575). The list also holds Sonos' own records,
        # whose types are not: one on this S1 household is type 711 and
        # nicknamed "Deezer 34", and read as sid 2 it listed Deezer, which
        # nobody had added, and put it in every search.
        return {a.service_type >> 8 for a in self._accounts_for(household_id).values()
                if a.service_type and a.service_type & 0xFF == 7}

    def account_udn(self, household_id: str, sid: int, serial: str = "") -> str:
        """The descriptor the speakers know this service's account by.

        Content played from a service carries the account in its DIDL, as
        ``SA_RINCON<type>_<logon string>``. Sonora used to compose that from
        the service type alone -- ``X_#Svc<type>-0-Token``, which is what the
        common libraries send and what most accounts happen to be -- but an
        anonymous account has no logon string at all, so its real descriptor
        is ``SA_RINCON<type>_``. Sending the invented one had the player
        answer UPnP 402 Invalid Args and play nothing, which is what every
        Community Radio Plus station did.

        The household's own account list has the true one. Empty when it
        holds no account for the service, and the caller keeps its guess.
        """
        held = self._accounts_for(household_id)
        matches = [a for a in held.values() if a.service_id == sid]
        if serial:
            for account in matches:
                if account.serial == str(serial):
                    return account.udn
        return matches[0].udn if len(matches) == 1 else ""

    def household_accounts(self, household_id: str) -> list[accounts.Account]:
        """Every account the speakers hold for the household, from their list."""
        return list(self._accounts_for(household_id).values())

    def account_nickname(self, household_id: str, service_type: int,
                         username: str) -> str | None:
        """What the speakers call this account, or None if they say nothing.

        None and "" are different answers: an account the list does not hold
        leaves whatever the caller already had, while one held under no name
        is unnamed on the system.
        """
        account = self._accounts_for(household_id).get(
            accounts.account_udn(service_type, username))
        return None if account is None else account.nickname

    def note_account_renamed(self, household_id: str, udn: str,
                             nickname: str) -> None:
        """Record a rename Sonora just made, ahead of the event confirming it.

        The speakers publish the new list within a second or so, but the
        client refetches as soon as the rename returns, and that is sooner.
        """
        held = self._accounts_for(household_id)
        account = held.get(udn)
        if account is not None:
            held[udn] = replace(account, nickname=nickname)

    async def _debounced_services_refresh(self) -> None:
        await asyncio.sleep(2.0)
        # The anonymous-service probe is re-run on the next read: an account
        # change is exactly what would alter its answer, and so is the catalog
        # every browse now reads from.
        self.services.forget_anonymous()
        self.forget_service_directories()
        try:
            await self._refresh_services_after_change()
        except Exception:
            log.exception("service list refresh failed")

    async def _refresh_services_after_change(self) -> None:
        """Refetch each household's service list and drop links to services gone."""
        for household in self.households.values():
            if not household.cloud_id:
                continue
            # The last-known list is the "before" and a fresh fetch the
            # "after". Anything in the first but not the second was removed in
            # another app, and Sonora drops its own link for it as well: the
            # person took the service off their system, so it should go here
            # too, linked in Sonora or not. A service Sonora only ever held
            # itself was never in the household's list, so it is untouched.
            before = {r.service_id for r in
                      (self.cloud.last_registrations(household.cloud_id) or [])}
            self.cloud.forget_registrations(household.cloud_id)
            if not before:
                continue
            try:
                after = {r.service_id for r in
                         await self.cloud.registrations(household.cloud_id)}
            except Exception as exc:
                log.info("could not refetch services after a change: %s", exc)
                continue
            for sid in before - after:
                self.forget_linked_service(household.id, sid)
                self.forget_service_token(household.id, sid)
                log.info("service %s left household %s; Sonora's link dropped too",
                         sid, household.id[:22])
        await self._broadcast({"type": "services"})

    async def _apply_topology(self, host: str, state_xml: str) -> bool:
        """Regroup from an evented ZoneGroupState when it names only players
        already known, unchanged in name, icon and bonding; anything else (a
        new player, a rename, a new icon, a pair forming) is left to the full
        refresh."""
        players, groups, _ = parse_zone_group_state(state_xml)
        if not players:
            return False
        household = next((h for h in self.households.values()
                          if set(players) <= set(h.players)), None)
        if household is None:
            return False
        # The same rooms, built the same way: the players themselves have
        # been adjusted by that building (a pair's second unit is marked
        # invisible), so comparing them raw would refuse every event.
        # The icon too: a room given a new one in another app, or in Sonora,
        # kept its old one here until the page was reloaded. And the address:
        # a player given a new one by the router is subscribed to again
        # there by the refresh, where this path kept the old address and
        # never heard from the room again.
        def rooms(zones):
            return {uuid: (zone.name, zone.primary.icon, zone.primary.host,
                           tuple(sorted(p.uuid for p in zone.players)))
                    for uuid, zone in zones.items()}
        if rooms(zones_from_players(players.values())) != rooms(household.zones):
            return False
        regrouped = remap_groups(groups, household.zones, household.players)
        shape = lambda gs: sorted((g.coordinator_uuid, tuple(sorted(g.zone_uuids))) for g in gs.values())
        if shape(regrouped) == shape(household.groups):
            return True
        household.groups = regrouped
        log.info("regrouped from %s's topology event", host)
        self._last_evented_topology = (household.id, state_xml, monotonic())
        self._rebuild_zones(self.households)
        self._last_sent.clear()
        await self._broadcast({"type": "snapshot", "data": self.snapshot()})
        return True

    async def _debounced_retopology(self) -> None:
        while True:
            self._retopology_again = False
            await asyncio.sleep(0.6)
            try:
                await self.refresh()
            except Exception:
                log.exception("topology refresh failed")
            if not self._retopology_again:
                return

    async def _on_alarm_clock(self, event: Event) -> None:
        """The household's alarm list changed, wherever the change came from.

        AlarmClock publishes AlarmListVersion on every create, update, delete
        and on/off, so a change made in one of the desktop apps reaches the
        browsers here rather than waiting for the pane to be reopened.
        """
        version = event.properties.get("AlarmListVersion")
        if not version:
            return
        # The value is "<a speaker>:<count>", where the count runs household
        # wide but the speaker named in front of it is whichever one handled
        # the change: this household published RINCON_7828CA0000A101400:37,
        # then :38, then RINCON_542A1B0000B201400:39. So the household keys
        # it and only the count is compared -- keying by the whole string
        # meant every change made from a different speaker looked like a
        # first sighting and was swallowed, which is why an alarm added in
        # the Windows app sometimes never reached Sonora.
        state = self._zone_for_host(event.host)
        household = self.household_of(state.uuid) if state is not None else None
        key = household.id if household is not None else event.host
        count = version.rpartition(":")[2]
        if count == self._alarm_version.get(key):
            return
        first = key not in self._alarm_version
        self._alarm_version[key] = count
        log.info("alarm list version %s from %s%s", version, event.host,
                 " (first)" if first else "")
        if not first:
            await self._broadcast({"type": "alarms"})

    async def _note_container_changes(self, event: Event) -> None:
        """Containers changed by any controller, named by the speaker itself.

        ContentDirectory publishes ``ContainerUpdateIDs`` as pairs of container
        and revision -- ``Q:0,11`` for the queue, ``FV:2`` for favorites,
        ``SQ:`` for Sonos playlists, ``R:0`` for saved stations -- whenever one
        of them changes, whoever changed it. Sonora subscribed to this service
        already but read only the music-index properties out of it, so a queue
        edited in the desktop app or on a phone sat stale until something else
        happened to refetch it.

        The first revision seen from a host is the subscription's own opening
        snapshot, so it is recorded without telling anyone.

        A queue belongs to one player, but favorites, Sonos playlists and
        saved stations belong to the household: every player announces the
        same change, so one edit of a favorite in a six-room household fired
        six identical broadcasts and six refetches in every open page. Those
        three are now announced once per household per revision.
        """
        raw = event.properties.get("ContainerUpdateIDs", "")
        if not raw:
            return
        parts = [part for part in raw.split(",") if part]
        state = self._zone_for_host(event.host)
        uuid = state.uuid if state is not None else ""
        for container, revision in zip(parts[0::2], parts[1::2]):
            kind = next((name for prefix, name in CONTAINERS
                         if container.startswith(prefix)), "")
            if not kind:
                continue
            # The queue is the player's own; the rest are the household's,
            # and every player reports them.
            household = self.household_of(uuid) if kind != "queue" else None
            # Each player keeps its own counter for the same household
            # container -- one household's eight players answered a single
            # change of "R:" with revisions of their own -- so the revision is
            # remembered per player, and the announcement is what the
            # household shares. Keying the revision on the household instead
            # made every player's report look like a change: 56 edits of the
            # saved stations reached the interface 319 times in a day, each
            # one refetching the list in every open page (the
            # players are 6 to 8 deep in a burst under 3s).
            key = (event.host, container)
            before = self._container_ids.get(key)
            self._container_ids[key] = revision
            if before is None or before == revision:
                continue
            if household is not None:
                said = self._container_said.get((household.id, container), 0.0)
                now = monotonic()
                if now - said < CONTAINER_BURST:
                    continue
                self._container_said[(household.id, container)] = now
            log.info("%s changed on %s (%s)", kind, event.host, container)
            await self._broadcast({"type": kind, "zone": uuid})

    async def _on_content_directory(self, event: Event) -> None:
        """The music index's state, pushed as it changes.

        ContentDirectory publishes ShareIndexInProgress while an index runs and
        ShareIndexLastError when one fails -- the desktop app's "There is not
        enough room to update your music library" comes from that variable, and
        without it a controller can only watch the index stop and call it done
        (measured on this household 2026-09-10, where the app reported the
        failure and Sonora reported success).
        """
        await self._note_container_changes(event)
        props = event.properties
        if "ShareListUpdateID" in props:
            self._note_folders_changed(event.host, props["ShareListUpdateID"])
        if "ShareIndexInProgress" not in props and "ShareIndexLastError" not in props:
            return
        state = self._zone_for_host(event.host)
        household = self.household_of(state.uuid) if state is not None else None
        key = household.id if household is not None else event.host
        before = dict(self._index_state.get(key) or {})
        after = dict(before)
        if "ShareIndexInProgress" in props:
            self._indexing_hosts[event.host] = props["ShareIndexInProgress"] == "1"
            after["indexing"] = self.household_indexing(key)
        if "ShareIndexLastError" in props:
            after["error"] = (props["ShareIndexLastError"] or "").strip()
        # A share landing or leaving changes this, and it is how a pane
        # learns that an add finally took.
        if "ShareListUpdateID" in props:
            after["shares_at"] = props["ShareListUpdateID"]
        if after == before:
            return
        self._index_state[key] = after
        if after.get("error") and after.get("error") != before.get("error"):
            log.warning("music index on %s failed: %s", key, after["error"])
        await self._broadcast({"type": "library"})

    def _note_folders_changed(self, host: str, number: str) -> None:
        """A system's music folders changed, in any app. A login kept for a
        folder is forgotten with it, so they are read again where one is kept."""
        household = self.household_of(self._host_to_zone.get(host, ""))
        if household is None or self._shares_at.get(household.id) == number:
            return
        self._shares_at[household.id] = number
        self._music_folders.pop(household.id, None)
        if self.folder_logins:
            task = asyncio.create_task(self.music_folders(household), name=f"music folders of {household.id[:22]}")
            task.add_done_callback(_note_unwaited_failure)

    async def music_folders(self, household: Household, fresh: float = 60.0) -> list[str]:
        """The folders of a system's music library, as ``//server/share/folder``,
        from one of its speakers within the last ``fresh`` seconds."""
        held = self._music_folders.get(household.id)
        if held is not None and monotonic() - held[0] < fresh:
            return held[1]
        host = self.any_host(household)
        if host is None:
            raise ConnectionError("no speaker available")
        folders = [unquote(share.id[2:]) if share.id.startswith("S://") else share_path(share)
                   for share in await self.content.shares(host)]
        self._music_folders[household.id] = (monotonic(), folders)
        self.folder_logins.listed(household.id, folders)
        return folders

    async def _file_server(self, name: str) -> str:
        """Where a file server is, by the name a folder was added with."""
        return await lannames.address_of(name, [p.host for h in self.households.values()
                                                for p in h.players.values() if p.host])

    @property
    def session(self) -> aiohttp.ClientSession:
        """The shared HTTP session, for the few callers that stream through."""
        return self._session

    def household_indexing(self, household_id: str) -> bool:
        """Whether any player of the household is rebuilding the index."""
        household = self.households.get(household_id)
        hosts = ({p.host for p in household.players.values()} if household is not None
                 else set(self._indexing_hosts))
        return any(busy for host, busy in self._indexing_hosts.items() if host in hosts)

    def index_state(self, zone_uuid: str) -> dict:
        """What the household's players last said about the music index."""
        household = self.household_of(zone_uuid)
        key = household.id if household is not None else zone_uuid
        return dict(self._index_state.get(key) or {})

    def index_error(self, zone_uuid: str) -> str:
        return str(self.index_state(zone_uuid).get("error") or "")

    def clear_index_error(self, zone_uuid: str) -> None:
        """Forget the last index error, so the next one can be told apart."""
        household = self.household_of(zone_uuid)
        key = household.id if household is not None else zone_uuid
        state = self._index_state.get(key)
        if state:
            state["error"] = ""

    # -- shares the players have taken but not listed ------------------------

    #: How long an unlisted share is still called "adding". The app does not
    #: time-box the operation either; its one hard ceiling is the 30 minute
    #: abort on the share migration path, so that is the ceiling here.
    PENDING_SHARE_LIMIT = 30 * 60

    @staticmethod
    def _share_key(path: str) -> str:
        """A share path in one shape, so typed and listed forms compare."""
        return (path or "").strip().replace("\\", "/").rstrip("/").lower()

    def note_pending_share(self, zone_uuid: str, path: str, object_id: str = "",
                           took: str = "") -> None:
        """Remember a share the players have taken but not listed.

        ``took`` is the player that accepted it, when one has: the folder is
        then reported as added and indexing, which is what the desktop app
        shows the moment its own calls return.
        """
        household = self.household_of(zone_uuid)
        key = household.id if household is not None else zone_uuid
        self._pending_shares.setdefault(key, {})[self._share_key(path)] = {
            "path": path, "object_id": object_id, "since": time(), "hint": "",
            "took": took,
        }
        self._save_pending_shares()

    def _load_pending_shares(self) -> dict[str, dict[str, dict]]:
        try:
            raw = json.loads(self._pending_file.read_text())
        except (OSError, ValueError):
            return {}
        if not isinstance(raw, dict):
            return {}
        return {key: {path: rec for path, rec in recs.items() if isinstance(rec, dict) and rec.get("path")}
                for key, recs in raw.items() if isinstance(recs, dict)}

    def _save_pending_shares(self) -> None:
        try:
            self._pending_file.parent.mkdir(parents=True, exist_ok=True)
            self._pending_file.write_text(json.dumps(self._pending_shares))
        except OSError as exc:
            log.warning("could not keep the shares being added: %s", exc)

    def note_pending_share_hint(self, zone_uuid: str, path: str, hint: str,
                                failed: bool = False) -> None:
        """Attach what the file server said about a share that did not land.

        ``failed`` when every player has refused it: there is nothing left to
        wait for, so the pane says so instead of spinning.
        """
        household = self.household_of(zone_uuid)
        key = household.id if household is not None else zone_uuid
        record = (self._pending_shares.get(key) or {}).get(self._share_key(path))
        if record is not None:
            record["hint"] = hint
            record["failed"] = failed
            self._save_pending_shares()

    def clear_pending_share(self, zone_uuid: str, path: str) -> None:
        household = self.household_of(zone_uuid)
        key = household.id if household is not None else zone_uuid
        if (self._pending_shares.get(key) or {}).pop(self._share_key(path), None) is not None:
            self._save_pending_shares()

    def settle_pending_shares(self, zone_uuid: str, listed: list[str],
                              indexing: bool = False, error: str = "") -> list[dict]:
        """Drop the ones that have arrived; report what is still outstanding.

        ``indexing`` is no longer read: a busy household says nothing about any
        one share, and treating it as success lost the refusals that arrive a
        minute late. It stays in the signature for the callers.

        Called from the library settings read, so a pane that is polling is
        what notices the share land -- there is no event for it beyond
        ShareListUpdateID, which says only that something changed.
        """
        household = self.household_of(zone_uuid)
        key = household.id if household is not None else zone_uuid
        records = self._pending_shares.get(key) or {}
        before = {path: dict(rec) for path, rec in records.items()}
        for path in [self._share_key(p) for p in listed]:
            records.pop(path, None)
        # A share is not listed under S: until its index run has finished --
        # measured 2026-09-10, where the desktop app's own add indexed for
        # minutes with S: still empty, the app showing the folder from its
        # own optimistic copy. So indexing, with nothing published against
        # that path, is the add having worked.
        # A player publishes `<code>,<path>` about the share it could not
        # mount, and it takes its time: a folder offered at 18:49:13 was not
        # complained about until 18:50:20 (2026-09-11). So a record lives until
        # the share is listed for real (handled above) or an error names it.
        # Sonora used to clear every record the moment the household was
        # indexing anything, which threw them away before the complaint
        # arrived and made a refused share read as one that had landed.
        blamed = self._share_key(error.split(",", 1)[-1]) if error else ""
        if blamed and blamed in records:
            records[blamed]["failed"] = True
            records[blamed]["took"] = ""
        if records != before:
            self._save_pending_shares()
        now = time()
        return [
            {
                "path": record["path"],
                "seconds": int(now - record["since"]),
                "hint": record["hint"],
                # Past the ceiling it is not "still going" in any useful
                # sense; the pane says so rather than spinning for ever.
                "state": ("indexing" if record.get("took")
                          else "failed" if record.get("failed")
                          or now - record["since"] >= self.PENDING_SHARE_LIMIT
                          else "adding"),
            }
            for record in sorted(records.values(), key=lambda r: r["since"])
        ]

    # -- client push ---------------------------------------------------------

    def on_state(self, callback: StateCallback) -> None:
        self._callbacks.append(callback)

    def remove_listener(self, callback: StateCallback) -> None:
        if callback in self._callbacks:
            self._callbacks.remove(callback)

    async def _read_tv_input(self, state: ZoneState) -> None:
        """A soundbar's television input, named by the soundbar itself.

        The transport URI ends ``:spdif`` whatever the input, and UPnP names it
        nowhere, but the player's own API answers it: ``container.type`` ``linein.homeTheater.hdmi`` and the input's
        ``htInputFormat`` ("No Signal", a codec). Read on the LAN, with no
        Sonos account, whenever the input starts or its format changes."""
        if not (state.is_coordinator and state.transport.is_home_theater and state.online):
            return
        household = self.household_of(state.uuid)
        group = household.group_for_zone(state.uuid) if household is not None else None
        if group is None or not getattr(group, "id", ""):
            return
        url = (f"http://{state.host}:{const.SONOS_PORT}/api/v1/households/local/groups/"
               f"{quote(group.id, safe='')}/playbackMetadata")
        headers = {"X-Sonos-Api-Key": const.SONORA_API_KEY, "X-Sonos-SWGen": "2"}
        try:
            async with self._session.get(url, headers=headers,
                                         timeout=aiohttp.ClientTimeout(total=5)) as resp:
                if resp.status != 200:
                    return
                body = await resp.json(content_type=None)
        except Exception as exc:
            log.info("no TV input from %s: %s", state.name, exc)
            return
        status = home_theater_status({"metadata": body if isinstance(body, dict) else {}})
        if status.input:
            await self._on_muse_status(group.id, status)

    async def _on_muse_status(self, group_id: str,
                              status: HomeTheaterStatus) -> None:
        """A group's television input, as the speaker reports it."""
        coordinator_uuid = next((g.coordinator_uuid for h in self.households.values()
                                 for gid, g in h.groups.items() if gid == group_id), None) \
            or group_id.split(":", 1)[0]
        self._muse_status[group_id] = status
        self._muse_status[coordinator_uuid] = status
        state = self.zones.get(coordinator_uuid)
        if state is None:
            return
        if status.input and status.signal not in (None, "No Signal"):
            state.ht_input_seen = status.input
        if (state.ht_input, state.ht_signal) == (status.input, status.signal):
            return
        state.ht_input, state.ht_signal = status.input, status.signal
        await self._publish_zone(state)

    def _want_podcast_show(self, state: ZoneState) -> None:
        """Ask the service, once per track, for the show of a service track
        the speaker reports with no artist (a podcast episode, which it does not
        always even class as one); the answer lands in PODCAST_SHOWS and the
        room is published again with it."""
        tr = state.transport
        uri = tr.track_uri or ""
        service_track = tr.track_kind == "podcast" or (tr.service_id and tr.source in _SERVICE_TRACK_SOURCES)
        details = getattr(self, "track_details", None)
        # No artist, or (with the whole description to ask for) no title either.
        missing = not tr.artist or (details is not None and not tr.title)
        if (getattr(self, "podcast_show", None) is None or not service_track or not missing or not uri
                or uri in PODCAST_SHOWS or uri in self._podcast_asked):
            return
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return  # no loop to ask on; the next update asks
        self._podcast_asked.add(uri)

        async def ask() -> None:
            whole: dict = {}
            try:
                if details is not None and not tr.title:
                    whole = await details(state.uuid) or {}
                    show = whole.get("artist") or ""
                else:
                    show = await self.podcast_show(state.uuid)
            except Exception as exc:  # noqa: BLE001 -- the show is a nicety
                log.info("no podcast show for %s: %s", uri[:80], exc)
                show = ""
            if len(PODCAST_SHOWS) >= _PODCAST_SHOWS_KEPT:
                PODCAST_SHOWS.pop(next(iter(PODCAST_SHOWS)))
            PODCAST_SHOWS[uri] = show
            if whole.get("title"):
                if len(BARE_TRACKS) >= _BARE_TRACKS_KEPT:
                    BARE_TRACKS.pop(next(iter(BARE_TRACKS)))
                BARE_TRACKS[uri] = whole
            self._podcast_asked.discard(uri)
            if state.transport.track_uri == uri and ((show and not state.transport.artist) or whole.get("title")):
                if show and not state.transport.artist:
                    state.transport.artist = show
                await self._publish_zone(state)

        loop.create_task(ask())

    async def _publish_zone(self, state: ZoneState) -> None:
        """Send a zone update only when it differs from what clients hold."""
        # As the room is now, if there still is one: a question asked of its
        # speaker can outlast a regrouping, which builds the rooms anew.
        state = self.zones.get(state.uuid)
        if state is None:
            return
        payload = self._zone_payload(state)
        if self._last_sent.get(state.uuid) == payload:
            return
        self._last_sent[state.uuid] = payload
        await self._broadcast({"type": "zone", "data": payload})
        if state.is_coordinator:
            # The rooms grouped under it carry its play-mode flags.
            for member in list(self.zones.values()):
                if member is not state and not member.is_coordinator \
                        and self.coordinator_of(member.uuid) is state:
                    await self._publish_zone(member)

    async def _broadcast(self, message: dict) -> None:
        for callback in list(self._callbacks):
            try:
                result = callback(message)
                if asyncio.iscoroutine(result):
                    await result
            except Exception:
                log.exception("state callback failed")

    def snapshot(self) -> dict:
        """A complete, serializable picture of everything known."""
        for household in self.households.values():
            for p in household.players.values():
                if p.online:
                    # The day, not the moment, so the file is written once a
                    # day at most.
                    self.remember_player(p.uuid, {"name": p.name, "model_number": p.model_number,
                                                  "serial": p.serial, "host": p.host,
                                                  # Its own versions, which a lost player keeps
                                                  # while the rest of the household updates.
                                                  "software_version": p.software_version,
                                                  "display_version": p.display_version,
                                                  "household": household.id,
                                                  "last_seen": datetime.now(timezone.utc).date().isoformat()})
        return {
            "households": [
                {
                    "id": household.id,
                    "generation": household.generation,
                    "zone_uuids": [z.uuid for z in household.visible_zones],
                    # Every physical speaker, the hidden halves of stereo pairs
                    # and surround satellites included, for the About dialog;
                    # rooms are what the rest of the interface works in.
                    "players": [
                        {
                            "uuid": p.uuid, "zone": zone.uuid, "name": zone.name,
                            "model": model_label(p.model, p.model_number, p.series_id), "host": p.host,
                            "display_version": (
                                self.zones[zone.uuid].display_version
                                if zone.uuid in self.zones else p.software_version),
                            "role": p.role_label, "online": p.online,
                            # The rest of what the desktop apps' About box prints.
                            "model_number": p.model_number, "serial": p.serial,
                            "software_version": p.software_version,
                            "hardware_version": p.hardware_version,
                            "series_id": p.series_id, "extra_version": p.extra_version,
                            "wireless_mode": p.wireless_mode,
                        }
                        for zone in household.visible_zones
                        for p in zone.players
                    ],
                    "vanished": [
                        {"uuid": v.uuid, "name": v.name, "reason": v.reason,
                         "model_number": v.model_number, "last_seen": v.last_seen,
                         "model": model_label(getattr(self, "_known", {}).get(v.uuid, {}).get("model")
                                              or MODEL_NAMES.get(v.model_number.upper(), v.model_number),
                                              v.model_number)}
                        for v in household.vanished
                    ] + self._remembered_lost(household),
                }
                for household in self.ordered_households()
            ],
            "zones": [self._zone_payload(state) for state in self._sorted_zones()],
            # Each group's entry carries a copy of its coordinator's
            # transport as it was when the topology was last built. The
            # interface replaces it with the room's own live state (see
            # store.jsx), so nothing should read this copy for what is
            # playing now.
            "groups": self._group_view(),
        }

    def _sorted_zones(self) -> list[ZoneState]:
        return sorted(self.zones.values(), key=lambda s: s.name.casefold())

    def _group_view(self) -> list[dict]:
        """Groups in the order a controller should list them.

        Topology returns them in whatever order the household reported, which
        is arbitrary and changes between refreshes. Sonos' own controllers list
        rooms alphabetically and do not promote whichever room is playing, so
        the ordering is settled here rather than left to each consumer.
        """
        groups: list[dict] = []
        for household in self.ordered_households():
            ordered = sorted(
                household.groups.values(),
                key=lambda group: _natural_key(
                    self.zones[group.coordinator_uuid].name
                    if group.coordinator_uuid in self.zones else ""),
            )
            for group in ordered:
                coordinator = self.zones.get(group.coordinator_uuid)
                if coordinator is None:
                    continue
                groups.append({
                    "id": group.id,
                    "household": household.id,
                    "coordinator": group.coordinator_uuid,
                    "members": list(group.zone_uuids),
                    "name": self._group_label(group.zone_uuids),
                    "transport": coordinator.as_dict()["transport"],
                })
        return groups

    def _group_label(self, zone_uuids: list[str]) -> str:
        """How controllers name a group: the leader plus a count."""
        names = [self.zones[u].name for u in zone_uuids if u in self.zones]
        if not names:
            return ""
        if len(names) == 1:
            return names[0]
        return f"{names[0]} + {len(names) - 1}"

    # -- lookups -------------------------------------------------------------

    def zone(self, uuid: str) -> ZoneState:
        state = self.zones.get(uuid)
        if state is None:
            raise KeyError(f"unknown zone {uuid}")
        return state

    async def _position_seconds(self, state: ZoneState) -> float | None:
        """Where the group is in its track, in seconds, or None unread."""
        try:
            info = await self.soap.call(self.coordinator_of(state.uuid).host,
                                        const.AV_TRANSPORT, "GetPositionInfo", {"InstanceID": 0})
        except Exception:
            return None
        parts = str(info.get("RelTime", "") or "").split(":")
        try:
            return float(sum(int(p) * 60 ** i for i, p in enumerate(reversed(parts))))
        except ValueError:
            return None

    def hold_queue_mode(self, state: ZoneState, mode: str) -> None:
        """Keep a play mode for a room's queue until the queue is what plays,
        and say so to every page."""
        state.transport.queue_mode_wanted = mode
        asyncio.get_running_loop().create_task(self._publish_zone(state))

    async def _set_held_mode(self, state: ZoneState, mode: str) -> None:
        """Set a kept play mode on a room whose queue has just become its
        source. A refusal is nothing to tell anyone: the queue plays in the
        mode it had."""
        try:
            await self.soap.call(state.host, const.AV_TRANSPORT, "SetPlayMode",
                                 {"InstanceID": 0, "NewPlayMode": mode})
        except Exception as exc:                      # noqa: BLE001
            log.info("%s did not take the play mode kept for its queue: %s", state.name, exc)

    def crossfade_refused_for(self, state: ZoneState) -> None:
        """The speaker refused crossfade for what it has loaded: say so to
        every page, until something else is loaded."""
        state.transport.crossfade_refused_uri = state.transport.media_uri
        # The group's other rooms follow in _publish_zone.
        asyncio.get_running_loop().create_task(self._publish_zone(state))

    #: What a room may be asked to do follows the room that plays for it.
    _MODE_FLAGS = ("can_crossfade", "can_shuffle", "can_repeat", "can_repeat_one", "queue_play_mode")

    def _zone_payload(self, state: ZoneState) -> dict:
        """A zone as the pages get it. A room grouped under another reports
        its own transport as following that one, and its own play-mode event
        said CROSSFADE although every change goes to the coordinator: the
        phone pressed Crossfade on a room grouped under one playing a Sonos
        Radio station, and the coordinator refused it. Its flags are the
        coordinator's."""
        # whatever shows the room, a published update or a snapshot, asks for
        # a show the speaker does not name
        self._want_podcast_show(state)
        self._hold_cover(state)
        payload = state.as_dict(self._service_names)
        _fill_bare_track(payload["transport"], BARE_TRACKS.get(state.transport.track_uri or ""))
        if not state.is_coordinator:
            lead = self.coordinator_of(state.uuid)
            if lead is not state:
                for flag in self._MODE_FLAGS:
                    payload["transport"][flag] = getattr(lead.transport, flag)
        return payload

    def coordinator_of(self, uuid: str) -> ZoneState:
        """The zone that owns transport for whichever group ``uuid`` is in."""
        state = self.zone(uuid)
        if state.is_coordinator:
            return state
        for household in self.households.values():
            group = household.group_for_zone(uuid)
            if group and group.coordinator_uuid in self.zones:
                return self.zones[group.coordinator_uuid]
        return state

    def any_host(self, household: "Household") -> str | None:
        """A player to aim a household-wide question at, avoiding quiet ones.

        ``Household.any_host`` cannot know which players have stopped
        answering; the SOAP client does, and a question put to a sleeping
        speaker fails for the whole household -- an unreachable Play:1 turned
        the service list into a 504.
        """
        quiet = {p.host for p in household.players.values()
                 if self.soap.is_silent(p.host)}
        return household.any_host(quiet)

    async def read_service_directory(self, household: "Household"):
        """Read a household's service catalog, trying its players in turn.

        ``ListAvailableServices`` is a household-wide query, so any player can
        answer it, but a sleeping speaker never will. Aiming at one host and
        failing the whole list when that host is the asleep one is the wrong
        behavior; here each online player is tried until one answers.
        """
        players = list(household.players.values())
        hosts = [p.host for p in players if p.online and not p.invisible]
        hosts += [p.host for p in players if p.online and p.invisible]
        # A player that has just stopped answering goes to the back of the
        # line rather than costing every read its timeout first, and the one
        # that answered last time goes to the front.
        known = self._directory_host.get(household.id)
        hosts.sort(key=lambda h: (self.soap.is_silent(h), h != known))
        last: Exception | None = None
        configured = self.configured_sids(household.id)
        for index, host in enumerate(hosts):
            # Every player but the last is given one short try and no second
            # chance, and must answer every part of the read: with another to
            # ask, waiting out 3 x 8s on a Play:1 that has stalled is the
            # whole of the delay. The last
            # has the client's own patience and may leave a gap.
            final = index == len(hosts) - 1
            quick = {} if final else {"timeout": 4.0, "retries": 0, "strict": True}
            try:
                directory = await self.services.read(host, configured=configured, **quick)
                self._directory_host[household.id] = host
                self._service_names.update({svc.id: svc.name for svc in directory.services})
                return directory
            except Exception as exc:
                last = exc
                log.info("player %s did not answer the service catalog: %s",
                         host, exc)
        if last is not None:
            raise last
        raise ConnectionError("no reachable player for the service catalog")

    async def device_serial(self, household: "Household") -> str:
        """The household's R_TrialZPSerial, used as the SMAPI device id.

        Read from any speaker and cached; the empty string if unavailable, in
        which case callers fall back to the household id.
        """
        cached = self._device_ids.get(household.id)
        if cached is not None:
            return cached
        serial = ""
        host = self.any_host(household)
        if host is not None:
            try:
                result = await self.soap.call(
                    host, const.SYSTEM_PROPERTIES, "GetString",
                    {"VariableName": "R_TrialZPSerial"})
                serial = str(result.get("StringValue", "") or "")
            except Exception:
                serial = ""
        self._device_ids[household.id] = serial
        return serial

    #: How long a household's update answer is trusted. The speakers check
    #: Sonos for updates themselves; this only reads what they last found.
    SOFTWARE_UPDATE_TTL = 600.0

    #: How long a player's /info answer is kept: its color and model do not
    #: change while it runs.
    PLAYER_INFO_TTL = 3600.0

    def _read_known(self) -> dict[str, dict]:
        try:
            data = json.loads(self._known_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        return {k: v for k, v in data.items() if isinstance(v, dict)} if isinstance(data, dict) else {}

    def _fill_from_known(self, households: dict[str, Household]) -> None:
        """Give a listed player whose description did not come, on the first
        read since start-up, the model and serial last seen of it."""
        known = getattr(self, "_known", {})
        for household in households.values():
            for player in household.players.values():
                facts = known.get(player.uuid)
                if player.model or not facts:
                    continue
                player.model = facts.get("model", "")
                player.model_number = player.model_number or facts.get("model_number", "")
                player.serial = player.serial or facts.get("serial", "")

    def remember_player(self, uuid: str, facts: dict) -> None:
        """Keep what was seen of a player, writing only when it changed."""
        known = getattr(self, "_known", None)
        if known is None:       # a controller built without its state
            return
        keep = {k: v for k, v in facts.items() if v not in (None, "")}
        merged = {**known.get(uuid, {}), **keep}
        if merged == known.get(uuid):
            return
        known[uuid] = merged
        # The addresses last seen are what an SSDP round that nothing
        # answers asks directly, from the first round after a restart.
        registry = getattr(self, "registry", None)
        if registry is not None:
            registry.known_hosts = [f["host"] for f in known.values() if f.get("host")]
        try:
            self._known_path.parent.mkdir(parents=True, exist_ok=True)
            self._known_path.write_text(json.dumps(self._known, indent=1, ensure_ascii=False), encoding="utf-8")
        except OSError as exc:
            log.info("could not keep player facts: %s", exc)

    #: How long a player missing from its household stays listed, counted
    #: from the day it was last seen: the Sonos apps drop a product that has
    #: been offline for over three months (support.sonos.com, "Products
    #: missing from the Sonos app", read 2026-12-07).
    LOST_KEEP_DAYS = 90

    def _remembered_lost(self, household) -> list[dict]:
        """Players this household had that neither it nor its speakers list
        any more, while they were last seen within LOST_KEEP_DAYS."""
        known = getattr(self, "_known", None)
        if not known:
            return []
        present = {u for h in self.households.values() for u in h.players}
        present |= {v.uuid for h in self.households.values() for v in getattr(h, "vanished", [])}
        today = datetime.now(timezone.utc).date()
        lost = []
        for uuid, facts in list(known.items()):
            if uuid in present:
                continue
            if not facts.get("household") and not self._adopt_lost(uuid, facts):
                continue
            if facts.get("household") != household.id:
                continue
            try:
                seen = date.fromisoformat(str(facts.get("last_seen", ""))[:10])
            except ValueError:
                continue
            if (today - seen).days > self.LOST_KEEP_DAYS:
                continue
            number = facts.get("model_number", "")
            model = facts.get("model") or MODEL_NAMES.get(number.upper(), number)
            lost.append({"uuid": uuid, "name": facts.get("name", ""), "reason": "",
                         "model_number": number, "last_seen": seen.isoformat(),
                         "model": model_label(model, number, facts.get("series_id", ""))})
        return sorted(lost, key=lambda v: v["name"].casefold())

    def _adopt_lost(self, uuid: str, facts: dict) -> bool:
        """Give a missing player remembered without a household (kept before
        households were stored) the one household it can belong to, and
        start its clock today. False when that is not clear."""
        households = list(self.households.values())
        number = (facts.get("model_number") or "").upper()
        if number in S2_ONLY:
            households = [h for h in households if h.generation == "S2"]
        if len(households) != 1:
            return False
        self.remember_player(uuid, {"household": households[0].id,
                                    "last_seen": facts.get("last_seen")
                                    or datetime.now(timezone.utc).date().isoformat()})
        facts.update(self._known.get(uuid, {}))
        return True

    def _vanished_details(self, uuid: str) -> dict | None:
        """A lost speaker, from its VanishedDevices entry and what was last
        seen of it: its Max Volume as last read, and the
        version is the one it ran when last seen, as play.sonos.com prints
        it; the household's may have moved on since, so none is given when
        that was not recorded."""
        for household in self.households.values():
            gone = next((v for v in getattr(household, "vanished", []) if v.uuid == uuid), None)
            if gone is None:
                continue
            known = getattr(self, "_known", {}).get(uuid, {})
            number = gone.model_number or known.get("model_number", "")
            model = known.get("model") or MODEL_NAMES.get(number.upper(), number)
            return {
                "uuid": uuid,
                "name": gone.name or known.get("name", ""),
                "model": model_label(model, number, known.get("series_id", "")),
                "model_number": number,
                "color": known.get("color", ""),
                "serial": known.get("serial", ""),
                "software_version": known.get("software_version", ""),
                "display_version": known.get("display_version", ""),
                "generation": household.generation,
                "max_volume": known.get("max_volume"),
                "online": False,
                "last_seen": gone.last_seen,
            }
        for household in self.households.values():
            gone = next((v for v in self._remembered_lost(household) if v["uuid"] == uuid), None)
            if gone is None:
                continue
            known = self._known.get(uuid, {})
            return {
                **gone,
                "color": known.get("color", ""),
                "serial": known.get("serial", ""),
                "software_version": known.get("software_version", ""),
                "display_version": known.get("display_version", ""),
                "generation": household.generation,
                "max_volume": known.get("max_volume"),
                "online": False,
            }
        return None

    def player_record(self, uuid: str):
        """The physical player with this uuid, in whichever household holds it."""
        for household in self.households.values():
            player = household.players.get(uuid)
            if player is not None:
                return household, player
        return None, None

    async def _read_max_volume(self, host: str) -> int | None:
        """The room's Max Volume, as ``volumeScalingFactor`` in the player's
        settings on 1443 (Sonora's own api key, both generations), or None."""
        try:
            async with self._session.get(
                    f"https://{host}:{const.SONOS_TLS_PORT}"
                    "/api/v1/players/local/settings/player",
                    headers={"X-Sonos-Api-Key": const.SONORA_API_KEY},
                    ssl=_PLAYER_TLS, timeout=aiohttp.ClientTimeout(total=4)) as resp:
                if resp.status == 200:
                    factor = (await resp.json(content_type=None)).get("volumeScalingFactor")
                    if isinstance(factor, (int, float)):
                        return round(factor * 100)
        except Exception as exc:
            log.info("no player settings from %s: %s", host, exc)
        return None

    async def _watch_max_volumes(self, every: float = 30.0) -> None:
        """Keep each player's Max Volume, so one that goes missing still shows
        the limit it had, as play.sonos.com does. Nothing on the LAN events a
        change to it, and only a Sonos app can make one, so a player is asked
        when it joins (start-up, or back from being away) and whenever its
        details are opened, never on a timer. This loop only notices joins:
        it asks no speaker that has already answered."""
        await asyncio.sleep(20)
        asked: set[str] = set()
        while True:
            here = set()
            for household in list(self.households.values()):
                for player in list(household.players.values()):
                    if not (player.online and player.host):
                        continue
                    here.add(player.uuid)
                    if player.uuid in asked:
                        continue
                    # Asked once per visit, answer or not: one that did not
                    # answer is read next when its details are opened.
                    asked.add(player.uuid)
                    limit = await self._read_max_volume(player.host)
                    if limit is not None:
                        self.remember_player(player.uuid, {"max_volume": limit})
            # One that left is asked again when it comes back.
            asked &= here
            await asyncio.sleep(every)

    async def player_details(self, uuid: str) -> dict | None:
        """What play.sonos.com's View System Details prints about one product.

        Its row reads "Beam • Black" over the room, and its View dialog adds
        the serial number, the model, the color, the room's Max Volume and
        the version, "S2 97.1-80312" (2026-09-24). All of it is the player's
        own: the color and model name from its ``/info`` (an older board
        leaves the color out, see ``products.FALLBACK_COLORS``), the Max
        Volume as ``volumeScalingFactor`` in its
        player settings on 1443, which both generations answer with Sonora's
        own api key. Nothing goes to Sonos.
        """
        household, player = self.player_record(uuid)
        if player is None:
            return self._vanished_details(uuid)
        cached = self._player_info.get(uuid)
        if cached is None or monotonic() - cached[0] > self.PLAYER_INFO_TTL:
            device: dict = {}
            try:
                async with self._session.get(
                        f"http://{player.host}:1400/info",
                        timeout=aiohttp.ClientTimeout(total=4)) as resp:
                    if resp.status == 200:
                        device = (await resp.json(content_type=None)).get("device") or {}
            except Exception as exc:
                log.info("no /info from %s: %s", player.host, exc)
            cached = (monotonic(), device)
            if device:
                self._player_info[uuid] = cached
        device = cached[1]
        max_volume = await self._read_max_volume(player.host)
        if max_volume is None:
            # A player that did not answer shows the limit it last had.
            max_volume = getattr(self, "_known", {}).get(uuid, {}).get("max_volume")
        model = (device.get("modelDisplayName") or player.display_name
                 or player.model.removeprefix("Sonos ").strip())
        # A player that did not answer keeps the color it last reported, so
        # its picture does not change while it is away.
        color = device.get("color") or getattr(self, "_known", {}).get(uuid, {}).get("color", "")
        self.remember_player(uuid, {"name": player.name, "model": model,
                                    "model_number": player.model_number,
                                    "series_id": getattr(player, "series_id", ""),
                                    "color": color, "host": player.host,
                                    "serial": device.get("serialNumber") or player.serial,
                                    "max_volume": max_volume})
        return {
            "uuid": uuid,
            "name": player.name,
            "model": model_label(model, player.model_number, getattr(player, "series_id", "")),
            "model_number": player.model_number,
            "color": color,
            "serial": device.get("serialNumber") or player.serial,
            "software_version": device.get("softwareVersion") or player.software_version,
            "display_version": getattr(player, "display_version", "") or "",
            "generation": household.generation if household is not None else "",
            "max_volume": max_volume,
            "online": player.online,
        }

    async def software_update(self, household: "Household", fresh: bool = False) -> dict:
        """Whether the household's speakers have an update to install.

        The speakers keep the update they last found as an UpdateItem
        (ZoneGroupTopology#CheckForUpdate with CachedOnly, the same item the
        topology event carries as AvailableSoftwareUpdate): its Version is
        what the players should run and its UpdateURL where each fetches its
        own model's image (the trailing ``^version`` is theirs to expand).
        The Sonos app's own update is a separate matter -- the S1 Mac app
        showed "Update Now" for itself on 2026-09-23 while every player
        was current -- and is never counted here.

        The item's Version is not every player's: S2 runs in two lines,
        and a legacy player (Play:1, Play:3, SYMFONISK Gen 1) is current at
        86.10-81100 while the item, from any player of the household, says
        97.2-81220. Each player asked answers with the same item (measured
        2026-10-30, a Play:1 on 86.10-81100 included). So the manifest the
        item names is read, once per revision, and each player is compared
        with the build it names for that player's model; a player is
        behind when it runs something else. Without the manifest (Sonora
        cut off from update.sonos.com) the item's Version stands for the
        players on its own line only, and the read is tried again next
        time. A player that is not online is never counted."""
        cached = self._software_updates.get(household.id)
        if cached and not fresh and monotonic() - cached[0] < self.SOFTWARE_UPDATE_TTL:
            return cached[1]
        answer = {"pending": False, "version": "", "url": "", "players": []}
        host = self.any_host(household)
        if host is not None:
            try:
                result = await self.soap.call(
                    host, const.ZONE_GROUP_TOPOLOGY, "CheckForUpdate",
                    # "Software": the SCPD lists "All" too, but the players
                    # answer it with 402 (2026-09-23).
                    {"UpdateType": "Software", "CachedOnly": 1, "Version": ""})
                item = parse_update_item(str(result.get("UpdateItem", "") or ""))
            except Exception as exc:
                log.info("no update answer for %s: %s", household.id[:22], exc)
                item = {}
            version = item.get("version", "")
            if item.get("type") == "Software" and version and item.get("url"):
                manifest = await self._update_manifest(item.get("manifest", ""))
                behind = []
                for p in household.players.values():
                    if not (p.online and p.software_version):
                        continue
                    if manifest:
                        to, url = player_update_target(manifest, p.hardware_version, p.software_version)
                    elif p.software_version.split(".", 1)[0] == version.split(".", 1)[0]:
                        to, url = version, item["url"]
                    else:
                        # Without the manifest a player on another line (a
                        # Play:1 on S2's legacy 86.x beside 98.x) cannot be
                        # judged, and is not offered an update it may not get.
                        continue
                    if to and url and version_key(p.software_version) != version_key(to):
                        behind.append({"uuid": p.uuid, "name": p.name, "host": p.host,
                                       "from": p.software_version, "to": to, "url": url})
                # The row names one version: the item's, unless every player
                # behind is going somewhere else (the legacy line's build).
                targets = {b["to"] for b in behind}
                named = targets.pop() if len(targets) == 1 and version not in targets else version
                # The release, from the item or else from the manifest: the
                # speakers' item carries only the build. Each player's own
                # target, a legacy line's build included, carries it too.
                release = item.get("display", "") or (manifest or {}).get("display", "")
                for b in behind:
                    b["display"] = release_of(manifest, b["to"], release)
                answer = {"pending": bool(behind), "version": named, "url": item["url"],
                          "display": release_of(manifest, named, release),
                          "players": behind}
        self._software_updates[household.id] = (monotonic(), answer)
        return answer

    #: Seconds allowed for reading an update manifest from Sonos.
    UPDATE_MANIFEST_TIMEOUT = 10.0

    async def _update_manifest(self, url: str) -> dict:
        """The update manifest at ``url``, read once per revision (a
        revision has a URL of its own) from update.sonos.com, as the
        speakers read it. Empty when there is none or it cannot be read."""
        if not url or not url.startswith(("http://", "https://")):
            return {}
        known = self._update_manifests.get(url)
        if known is not None:
            return known
        manifest: dict = {}
        try:
            async with self._outward.get(url, timeout=aiohttp.ClientTimeout(total=self.UPDATE_MANIFEST_TIMEOUT)) as response:
                if response.status == 200:
                    manifest = parse_update_manifest(await response.text())
        except Exception as exc:
            log.info("update manifest not read from %s: %s", url, exc)
        if manifest:
            # A handful at most: one per revision seen while running.
            while len(self._update_manifests) >= 8:
                self._update_manifests.pop(next(iter(self._update_manifests)))
            self._update_manifests[url] = manifest
            log.info("update manifest %s read: default %s, %d images",
                     manifest.get("revision", "")[:8], manifest.get("default"), len(manifest.get("images", [])))
        return manifest

    #: Seconds a started update is taken to be still installing. One that
    #: has not shown its new version by then is offered again.
    UPDATE_INSTALL_LIMIT = 1800.0

    def updating_players(self, household: "Household") -> dict[str, str]:
        """The players an update was started on from here that have not
        yet come back on the version they were sent to, uuid to name. A
        player restarting is off the network for a while and still counts.
        An update started from a Sonos app is not known here."""
        started = self._updates_started.get(household.id)
        if not started:
            return {}
        now = monotonic()
        still = {}
        for uuid, (name, to, at) in started.items():
            if now - at > self.UPDATE_INSTALL_LIMIT:
                continue
            p = household.players.get(uuid)
            if (p is not None and p.online and p.software_version
                    and version_key(p.software_version) == version_key(to)):
                continue
            still[uuid] = (name, to, at)
        if still:
            self._updates_started[household.id] = still
        else:
            self._updates_started.pop(household.id, None)
        return {uuid: entry[0] for uuid, entry in still.items()}

    async def begin_software_update(self, household: "Household", only: str = "") -> dict:
        """Start the speaker update the household has waiting: each player
        that is behind is told to fetch and install the build the manifest
        names for its model (ZoneGroupTopology#BeginSoftwareUpdate with
        that image's URL, or the item's UpdateURL without a manifest).
        With ``only``, a player's uuid, that player alone is told."""
        status = await self.software_update(household, fresh=True)
        # A player already installing is not told twice.
        updating = self.updating_players(household)
        waiting = [p for p in status["players"] if p["uuid"] not in updating and (not only or p["uuid"] == only)]
        if not waiting:
            return {"started": [], "pending": False}
        started, failed = [], []
        for player in waiting:
            try:
                await self.soap.call(
                    player["host"], const.ZONE_GROUP_TOPOLOGY, "BeginSoftwareUpdate",
                    {"UpdateURL": player.get("url") or status["url"], "Flags": 0, "ExtraOptions": ""})
                started.append(player["name"])
                self._updates_started.setdefault(household.id, {})[player["uuid"]] = (
                    player["name"], player["to"], monotonic())
            except Exception as exc:
                log.warning("update did not start on %s: %s", player["name"], exc)
                failed.append(player["name"])
        log.info("speaker update to %s started on %s", status["version"], ", ".join(started) or "nothing")
        self._software_updates.pop(household.id, None)
        return {"started": started, "failed": failed, "pending": True, "version": status["version"]}

    #: Seconds a household's radio location is trusted before it is re-read.
    RADIO_LOCATION_TTL = 30.0

    async def radio_location(self, household: "Household") -> dict:
        """The household's configured local-radio node and its city.

        The speakers hold this as the SystemProperties string
        ``R_RadioLocation``, which reads like ``F00080000z92808,Anaheim``: an
        object-id prefix, TuneIn's node for the postcode, then the city. The
        S1 apps label TuneIn's local row from it -- SCLib's string table has
        RHHSTR_LOCALRADIO with one argument for the city and
        RHHSTR_LOCALRADIO_NOLOCDCR for a household that has no location set.
        Measured 2026-09-06; the node browses to 157 stations here.
        """
        # Another controller can move the location at any time (the S1 app's
        # Change Location writes the same string), so the cache only saves
        # the repeat reads of one page load.
        cached = self._radio_locations.get(household.id)
        if cached is not None and monotonic() - cached[0] < self.RADIO_LOCATION_TTL:
            return cached[1]
        found: dict = {"node": "", "city": ""}
        host = self.any_host(household)
        if host is not None:
            try:
                # An S2 household answers 800 "Command not supported by this
                # device" here, which is an answer this caller handles, not a
                # fault worth a warning.
                result = await self.soap.call(
                    host, const.SYSTEM_PROPERTIES, "GetString",
                    {"VariableName": "R_RadioLocation"}, quiet_codes=frozenset({"800"}))
                raw = str(result.get("StringValue", "") or "")
            except Exception as exc:
                log.info("no radio location for %s: %s", household.id[:22], exc)
                raw = ""
            if raw:
                head, _, city = raw.partition(",")
                # The node id is what follows the object-id prefix.
                node = re.sub(r"^F[0-9A-Fa-f]{8}", "", head)
                found = {"node": node, "city": city.strip()}
        self._radio_locations[household.id] = (monotonic(), found)
        return found

    async def set_radio_location(self, household: "Household", node: str,
                                 city: str) -> dict:
        """Write the household's local-radio node (Change Location).

        The stored string keeps an object-id prefix in front of the node
        ("F00080000z92808,Anaheim"), so whatever prefix the household already
        has is reused and only the node and the city change. TuneIn takes both
        a postcode node ("z92808") and one of its own location containers
        ("r100455"), and answers getExtendedMetadata on either with the place
        spelled out, which is where the city comes from (2026-09-07).
        """
        host = self.any_host(household)
        if host is None:
            raise RuntimeError("no speaker available")
        prefix = "F00080000"
        try:
            result = await self.soap.call(
                host, const.SYSTEM_PROPERTIES, "GetString",
                {"VariableName": "R_RadioLocation"})
            raw = str(result.get("StringValue", "") or "")
            found = re.match(r"^(F[0-9A-Fa-f]{8})", raw.partition(",")[0])
            if found:
                prefix = found.group(1)
        except Exception:
            pass
        value = f"{prefix}{node}" + (f",{city}" if city else "")
        await self.soap.call(host, const.SYSTEM_PROPERTIES, "SetString",
                             {"VariableName": "R_RadioLocation",
                              "StringValue": value})
        self._radio_locations[household.id] = (monotonic(), {"node": node, "city": city})
        return {"node": node, "city": city}

    #: The household settings the 2018 Windows app (9.1) kept on its Advanced
    #: tab, each a SystemProperties string, with the values its native core
    #: writes: line-in Audio Compression, automatic update checks, the two
    #: "show" switches for music servers on its Music Servers tab, and how the
    #: music library sorts a folder. Only these names and values are written.
    ADVANCED_PROPERTIES: dict[str, tuple[str, frozenset[str]]] = {
        "audio_compression": ("R_AudioInEncodeType", frozenset({"AUTO", "UNCOMPRESSED", "COMPRESSED"})),
        "auto_update": ("R_UpdatePreference", frozenset({"all", "none"})),
        "show_media_servers": ("R_ShowNSSServers", frozenset({"0", "1"})),
        "show_upnp": ("R_ShowRhapUPnP", frozenset({"0", "1"})),
        "folder_sort": ("R_BrowseByFolderSort", frozenset({"File", "Tracknum"})),
    }

    async def advanced_settings(self, household: "Household") -> dict:
        """The household's Advanced settings as their stored strings ("" where
        the household keeps none; an S2 household answers 800 to all)."""
        host = self.any_host(household)
        out: dict = {}
        for key, (name, _values) in self.ADVANCED_PROPERTIES.items():
            raw = ""
            if host is not None:
                try:
                    result = await self.soap.call(
                        host, const.SYSTEM_PROPERTIES, "GetString",
                        {"VariableName": name}, quiet_codes=frozenset({"800"}))
                    raw = str(result.get("StringValue", "") or "")
                except Exception as exc:
                    log.info("no %s for %s: %s", name, household.id[:22], exc)
            out[key] = raw
        return out

    async def set_advanced_setting(self, household: "Household", key: str, value: str) -> dict:
        """Write one Advanced setting, refusing any name or value the app
        itself would not write."""
        if key not in self.ADVANCED_PROPERTIES:
            raise ValueError(f"unknown setting {key}")
        name, values = self.ADVANCED_PROPERTIES[key]
        if value not in values:
            raise ValueError(f"{key} cannot be {value!r}")
        host = self.any_host(household)
        if host is None:
            raise RuntimeError("no speaker available")
        await self.soap.call(host, const.SYSTEM_PROPERTIES, "SetString",
                             {"VariableName": name, "StringValue": value})
        return await self.advanced_settings(household)

    def tokens_for_service(self, household_id: str, sid: int) -> dict[str, dict]:
        """Logins held for one service on a household, by account id."""
        return {a: v for (h, s, a), v in self.service_tokens.items()
                if h == household_id and s == sid}

    def credentials_for(self, household_id: str, sid: int, account_id: str = "",
                        single_account: bool = False) -> dict | None:
        """The login to browse ``sid`` as household account ``account_id``.

        Sonora's own login wins; failing that, the one the speakers already
        hold for the account is used, so a service linked only in a Sonos app
        (Apple Music, SoundCloud, any that refuse Sonora the sign-in) still
        browses and plays here. The speaker login is marked ``from_system``:
        it is usable but not Sonora's own, so nothing offers to remove it.
        """
        own = self._own_login(household_id, sid, account_id, single_account)
        if own is not None:
            return own
        # Nothing of Sonora's own: use the login the speakers already hold for
        # the account. The account id is the account's serial; with one named,
        # its account is used, and with none named and a single account, that
        # one. An account with no stored token (nothing linked, or a token the
        # speakers withhold) yields nothing.
        held = [a for a in self.household_accounts(household_id)
                if a.service_id == sid and getattr(a, "token", "")]
        if not held:
            return None
        if account_id:
            match = next((a for a in held if a.serial == account_id), None)
        elif len(held) == 1:
            match = held[0]
        else:
            match = None
        if match is None:
            return None
        token, key = self._renewed.get((household_id, match.token), (match.token, getattr(match, "key", "")))
        return {"token": token, "key": key,
                "from_system": True, "standalone": False,
                "seen_accounts": [], "system_udn": ""}

    async def item_login(self, household: Household, service, account: str = "") -> dict:
        """The login to ask ``service`` about an item that is ``account``'s.

        An item's address names its account (``sn=``), and with two of the
        service on the system that account's login is the one to use. Asked
        for no account in particular, two logins gave neither, and the browser
        room said to link a service that was signed in twice over. An account
        since removed stands for the first one linked in Sonora, or the first
        there is. One with no login of its own, or a login the service has
        stopped taking, falls back to the service's only login. {} where there
        is none at all.
        """
        only = self.credentials_for(household.id, service.id, "", single_account=True) or {}
        serials = [a.serial for a in self.household_accounts(household.id) if a.service_id == service.id and a.serial]
        if not account or len(serials) < 2:
            return only
        if account not in serials:
            linked = self.tokens_for_service(household.id, service.id)
            account = next((serial for serial in serials if serial in linked), serials[0])
        named = self.credentials_for(household.id, service.id, account)
        if named and named.get("from_system") and not await self.system_login_works(household, service, named):
            named = None
        return named or only

    def note_system_login(self, household_id: str, sid: int, token: str, works: bool) -> None:
        """Record whether a login borrowed from the speakers opened ``sid``."""
        if token:
            self._system_login_ok[(household_id, sid, token)] = works

    def turned_away(self, household_id: str, sid: int, token: str) -> bool:
        """Whether ``sid`` lets Sonora neither browse nor search it with this login."""
        return (household_id, sid, token) in self._turned_away

    def note_turned_away(self, household_id: str, sid: int, token: str, refused: bool) -> bool:
        """Record whether ``sid`` turns Sonora away. True when that is news."""
        key = (household_id, sid, token)
        if refused == (key in self._turned_away):
            return False
        if refused:
            self._turned_away.add(key)
        else:
            self._turned_away.discard(key)
        return True

    async def system_login_works(self, household: Household, service, creds: dict) -> bool:
        """Whether the speakers' login for ``service`` opens it here.

        A Sonos app keeps a login on the speakers after the service stops
        honoring it (TuneIn (New) answered an S2 one with AuthTokenExpired),
        and such a login is no better than none: the service still needs
        linking in Sonora. Asked once per token, at the service's root; any
        answer but a refusal counts as working.
        """
        token = creds.get("token", "")
        known = self._system_login_ok.get((household.id, service.id, token))
        if known is not None or not token:
            return known is not False
        try:
            await self.smapi.get_metadata(
                endpoint=service.endpoint, service_name=service.name,
                item_id="root", index=0, count=1, household_id=household.id,
                token=token, key=creds.get("key", ""),
                device_id=await self.device_serial(household))
            works = True
        except SmapiError as exc:
            works = not exc.needs_auth
            if exc.refuses_caller:
                self.note_turned_away(household.id, service.id, token, True)
        except Exception:  # unreachable or slow: say nothing either way
            return True
        self.note_system_login(household.id, service.id, token, works)
        return works

    def _account_identity(self, household_id: str, token: str) -> str | None:
        """The account-scoped household id of the speakers' account holding ``token``."""
        # One renewed for Sonora is still the account's whose login ran out.
        token = next((held for (hid, held), now in self._renewed.items()
                      if hid == household_id and now[0] == token), token)
        account = next((a for a in self.household_accounts(household_id)
                        if getattr(a, "token", "") == token), None)
        return (account.scoped_household(household_id) or None) if account else None

    def _own_login(self, household_id: str, sid: int, account_id: str = "",
                   single_account: bool = False) -> dict | None:
        """The login Sonora holds itself for ``sid``, or None."""
        exact = self.service_tokens.get((household_id, sid, account_id))
        if exact is not None and account_id:
            return exact
        legacy = self.service_tokens.get((household_id, sid, ""))
        if legacy is None:
            # Asked for no account in particular: the service's one login, if
            # it has exactly one. A page opened on an account-less login keeps
            # working after that login is attributed to a household account.
            if not account_id:
                held = self.tokens_for_service(household_id, sid)
                if len(held) == 1:
                    return next(iter(held.values()))
            return None
        if not account_id:
            # One made beside accounts the household already had, whose own
            # account never turned up, is nobody's here: the household's
            # accounts answer instead.
            listed = {a.serial for a in self.household_accounts(household_id)
                      if a.service_id == sid and a.serial}
            if legacy.get("standalone") and listed and listed <= set(legacy.get("seen_accounts") or []):
                held = {a: v for a, v in self.tokens_for_service(household_id, sid).items() if a}
                return next(iter(held.values())) if len(held) == 1 else None
            return legacy
        if legacy.get("standalone"):
            # A login made for a service as it was being added belongs to the
            # one household account of that service that has appeared since.
            # The services listing makes that match too, but a page that
            # browses as the new account the moment the link finishes can
            # ask first, and was told the service needed linking until the
            # person browsed away and back (TuneIn (New)). The
            # same rule here, from the speakers' own account list: exactly
            # one new, unclaimed account, and it is the one asked for.
            seen = set(legacy.get("seen_accounts") or [])
            held = set(self.tokens_for_service(household_id, sid)) - {""}
            fresh = [a.serial for a in self.household_accounts(household_id)
                     if a.service_id == sid and a.serial and a.serial not in seen and a.serial not in held]
            if fresh == [account_id]:
                self.remember_service_token(household_id, sid, legacy["token"],
                                            legacy["key"], account_id)
                return legacy
            return None
        if single_account:
            self.remember_service_token(household_id, sid, legacy["token"],
                                        legacy["key"], account_id)
            return legacy
        return None

    def _load_service_tokens(self) -> None:
        """Read persisted music-service tokens, if any, from the data dir."""
        # Sonora 1.5.1 and before kept them in a plain file. Where that is there beside the
        # encrypted one, someone went back to such a Sonora for a while, and the login of a
        # service in it is the newer.
        plain, kept = self._token_file.file.with_suffix(".json"), [self._token_file.read()]
        with suppress(OSError):
            kept.append(plain.read_bytes())
        rows = []
        for data in kept:
            with suppress(ValueError, TypeError):
                rows += json.loads(data or b"[]")
        for entry in rows:
            try:
                key = (entry["household"], int(entry["sid"]),
                       str(entry.get("account", "") or ""))
                self.service_tokens[key] = {
                    "token": entry["token"], "key": entry["key"],
                    "standalone": bool(entry.get("standalone", False)),
                    "seen_accounts": list(entry.get("seen_accounts") or []),
                    "system_udn": str(entry.get("system_udn", "") or "")}
            except (KeyError, TypeError, ValueError):
                continue
        if len(kept) > 1 and self._seal_tokens(self._token_rows()):
            plain.unlink(missing_ok=True)

    def remember_service_token(self, household_id: str, sid: int,
                               token: str, key: str, account_id: str = "",
                               standalone: bool = False,
                               seen_accounts: list[str] | None = None,
                               system_udn: str | None = None) -> None:
        """Hold a service's login token and persist it across restarts.

        Kept in the data dir, never in the repository. This is what lets a
        service linked through Sonora stay browsable after a restart, since the
        speakers will not hand the token back.
        """
        # `standalone`: a login made knowing it belongs to no household account
        # (the service was already on the system under someone else, or not on
        # it at all). It is never attributed to an account later; a login from
        # before accounts were tracked has no flag and may be.
        # `seen_accounts`: the household accounts of the service that existed
        # when a standalone login was made. One that appears later, alone, is
        # taken to be this login's account (the person linked here, then added
        # the same account in the Sonos app), and the login is attributed to it.
        # `system_udn`: the household account this same login was put on
        # (Reauthorize, below), so a token the provider rotates for Sonora is
        # handed to the speakers too; None keeps whatever was recorded.
        previous = self.service_tokens.get((household_id, sid, account_id)) or {}
        self.service_tokens[(household_id, sid, account_id)] = {
            "token": token, "key": key, "standalone": standalone and not account_id,
            "seen_accounts": list(seen_accounts or []) if not account_id else [],
            "system_udn": previous.get("system_udn", "") if system_udn is None else system_udn}
        # Attributing a login to an account retires any unattributed one for
        # the same service: it was this login, or one this person has replaced.
        if account_id:
            self.service_tokens.pop((household_id, sid, ""), None)
        self._persist_tokens()

    def _refresh_service_token(self, household_id: str, old_token: str,
                               token: str, key: str) -> None:
        """Replace a login the provider has just rotated.

        SMAPI clients get no notice of the service id inside a call, so the
        entry is found by the token being replaced.
        """
        for (hid, sid, account), creds in list(self.service_tokens.items()):
            if hid == household_id and creds.get("token") == old_token:
                log.info("service %s on %s rotated its login token", sid, hid[:22])
                self.remember_service_token(hid, sid, token, key, account,
                                            standalone=bool(creds.get("standalone")),
                                            seen_accounts=creds.get("seen_accounts"))
                # A login the speakers share (put there by Reauthorize) is
                # handed to them too, or their copy would be the stale one.
                udn = creds.get("system_udn")
                if udn:
                    try:
                        asyncio.get_running_loop().create_task(
                            self._share_rotated_login(hid, udn, token, key))
                    except RuntimeError:
                        pass
                return
        # Not one of Sonora's own, so one the speakers lent it, or what such a
        # one was renewed as before.
        held = next((held for (hid, held), now in self._renewed.items()
                     if hid == household_id and now[0] == old_token), old_token)
        self._renewed[(household_id, held)] = (token, key)
        sid = next((a.service_id for a in self.household_accounts(household_id)
                    if getattr(a, "token", "") == held), 0)
        log.info("service %s on %s renewed the login borrowed from the speakers", sid, household_id[:22])

    def _drop_renewed_login(self, household_id: str, token: str) -> None:
        """Go back to the login the speakers hold, once what it was renewed as is refused."""
        for held, now in list(self._renewed.items()):
            if held[0] == household_id and now[0] == token:
                del self._renewed[held]

    async def _share_rotated_login(self, household_id: str, udn: str,
                                   token: str, key: str) -> None:
        household = self.households.get(household_id)
        zone = next((z for z in self.zones.values()
                     if z.online and household is not None
                     and z.uuid in household.zones), None)
        if zone is None:
            return
        try:
            await Commands(self).replace_oauth_account(
                zone.uuid, udn, token, key, await self.device_serial(household))
        except Exception as exc:  # noqa: BLE001 - the speakers keep their old pair
            log.info("could not hand a rotated login to the speakers: %s", exc)

    def forget_service_token(self, household_id: str, sid: int,
                             account_id: str | None = None) -> None:
        """Drop a service's login: one account's, or every account's."""
        if account_id is None:
            keys = [k for k in self.service_tokens if k[0] == household_id and k[1] == sid]
        else:
            keys = [(household_id, sid, account_id)]
        dropped = [k for k in keys if self.service_tokens.pop(k, None) is not None]
        if dropped:
            self._persist_tokens()

    #: The task that writes the services' logins down, and whether they have changed since it began.
    _token_writer: asyncio.Task | None = None
    _tokens_changed = False

    def _persist_tokens(self) -> None:
        """Keep the services' logins, encrypted. That takes a small computer a
        moment, so it is done beside everything else, and once for all that
        changed meanwhile."""
        self._tokens_changed = True
        if self._token_writer is not None and not self._token_writer.done():
            return
        try:
            self._token_writer = asyncio.get_running_loop().create_task(self._write_tokens(), name="services' logins")
        except RuntimeError:            # nothing else is running
            self._tokens_changed = False
            self._seal_tokens(self._token_rows())

    async def _write_tokens(self) -> None:
        while self._tokens_changed:
            self._tokens_changed = False
            await asyncio.to_thread(self._seal_tokens, self._token_rows())

    def _token_rows(self) -> bytes:
        return json.dumps([
            {"household": hid, "sid": s, "account": a,
             "token": v["token"], "key": v["key"],
             "standalone": bool(v.get("standalone", False)),
             "seen_accounts": list(v.get("seen_accounts") or []),
             "system_udn": v.get("system_udn", "")}
            for (hid, s, a), v in self.service_tokens.items()
        ]).encode()

    def _seal_tokens(self, rows: bytes) -> bool:
        try:
            self._token_file.write(rows)
        except OSError as exc:
            log.warning("could not persist service tokens: %s", exc)
            return False
        return True

    def _load_linked_services(self) -> None:
        """Read persisted Sonora-linked service entries, if any."""
        try:
            raw = json.loads(self._linked_file.read_text())
        except (OSError, ValueError):
            return
        for entry in raw:
            try:
                hid = entry["household"]
                sid = int(entry["sid"])
            except (KeyError, TypeError, ValueError):
                continue
            meta = {k: v for k, v in entry.items() if k != "household"}
            meta["id"] = sid
            self.linked_services.setdefault(hid, {})[sid] = meta

    def remember_linked_service(self, household_id: str, sid: int,
                                entry: dict) -> None:
        """Record a Sonora-linked service and persist it across restarts.

        Companion to ``remember_service_token``: the token keeps the service
        usable, this keeps it visible in the list.
        """
        # When the record was first made, kept across later updates. The
        # reconcile against the cloud list leaves a young record alone, since
        # the cloud takes a moment to list a service just added here.
        entry.setdefault("added_at", time())
        self.linked_services.setdefault(household_id, {})[sid] = entry
        self.removed_services.get(household_id, {}).pop(sid, None)
        self._persist_linked()

    #: How long a removal hides a service the cloud still lists. The cloud has
    #: been seen to trail the speakers by about a minute on adds; this leaves
    #: a comfortable margin, and a service still on the household after that
    #: was not really removed.
    REMOVED_GRACE = 180.0

    def remember_removed_service(self, household_id: str, sid: int,
                                 account_id: str = "") -> None:
        """Note that this household account for ``sid`` was just removed."""
        self.removed_services.setdefault(household_id, {})[(sid, account_id)] = time()

    def clear_removed_service(self, household_id: str, sid: int) -> None:
        """Forget that ``sid`` was removed, once it has been added back."""
        stamps = self.removed_services.get(household_id, {})
        for key in [k for k in stamps if k[0] == sid]:
            del stamps[key]

    def recently_removed(self, household_id: str) -> set[tuple[int, str]]:
        """(service id, account id) pairs removed within REMOVED_GRACE."""
        cutoff = time() - self.REMOVED_GRACE
        stamps = self.removed_services.get(household_id, {})
        for k in [k for k, at in stamps.items() if at < cutoff]:
            del stamps[k]
        return set(stamps)

    def forget_linked_service(self, household_id: str, sid: int) -> None:
        """Drop a Sonora-linked entry, after the household no longer has it."""
        if self.linked_services.get(household_id, {}).pop(sid, None) is not None:
            self._persist_linked()

    def _persist_linked(self) -> None:
        payload = [
            {"household": hid, "sid": s, **meta}
            for hid, svcs in self.linked_services.items()
            for s, meta in svcs.items()
        ]
        try:
            self._linked_file.parent.mkdir(parents=True, exist_ok=True)
            self._linked_file.write_text(json.dumps(payload))
            self._linked_file.chmod(0o600)
        except OSError as exc:
            log.warning("could not persist linked services: %s", exc)

    def household_of(self, uuid: str) -> Household | None:
        for household in self.households.values():
            if uuid in household.zones:
                return household
        return None

    def household_host(self, uuid: str) -> str:
        """A player to answer a household-wide query aimed at ``uuid``.

        Favorites, playlists, the library, alarms, the clock, and the service
        catalog are the household's, so any of its players answers the same.
        The zone's own player is used unless it has just stopped answering, in
        which case another online player of the household stands in rather than
        every list waiting out the timeout (a stalled Play:1 blanked the web
        theme's home for a minute at a time).
        """
        own = self.zone(uuid).host
        if not self.soap.is_silent(own):
            return own
        household = self.household_of(uuid)
        if household is not None:
            for player in household.players.values():
                if player.online and player.host and not self.soap.is_silent(player.host):
                    log.info("%s is not answering; asking %s for the household instead", own, player.host)
                    return player.host
        return own

    def household_hosts(self, uuid: str) -> list[str]:
        """Every player that could answer a household-wide query aimed at
        ``uuid``, in the order to ask them: the zone's own, the household's
        other online players, and last any that have just stopped answering."""
        own = self.zone(uuid).host
        household = self.household_of(uuid)
        others = [p.host for p in (household.players.values() if household else [])
                  if p.online and p.host and p.host != own]
        ordered = [own] + others
        return sorted(dict.fromkeys(ordered), key=self.soap.is_silent)


_URI_LIKE = re.compile(r"^[A-Za-z][A-Za-z0-9+.-]+:\S+$")


def _uri_like(text: str) -> bool:
    """Whether a title is really a URI (a scheme, a colon, and no spaces)."""
    return bool(text) and bool(_URI_LIKE.match(text.strip()))


#: The source kinds whose "track" is a broadcast rather than a song.
_RADIO_SOURCES = frozenset({"radio", "service_stream", "service_radio", "service_hls"})


def _station_art(didl: str) -> str:
    """The picture a station's own DIDL names, when it is a web address."""
    if not didl or didl == "NOT_IMPLEMENTED":
        return ""
    items = parse_didl(didl)
    art = items[0].art_uri if items else ""
    return art if art.startswith(("http://", "https://")) else ""


def _station_id(media_uri: str) -> str:
    """The service's id for the station a room plays, from its URI."""
    scheme, _, rest = media_uri.partition(":")
    if scheme not in ("x-sonosapi-stream", "x-sonosapi-hls", "x-sonosapi-radio"):
        return ""
    return unquote(rest.split("?", 1)[0])


def _fill_bare_track(transport: dict, described: dict | None) -> None:
    """What the service said of a track the speaker holds undescribed
    (BARE_TRACKS), in the fields the speaker left empty."""
    if not described:
        return
    for key in ("title", "artist", "album"):
        if not transport.get(key) and described.get(key):
            transport[key] = described[key]
    seconds = int(described.get("duration") or 0)
    if seconds > 0 and (transport.get("track_duration") or "0:00:00") in ("0:00:00", "NOT_IMPLEMENTED"):
        transport["track_duration"] = f"{seconds // 3600}:{seconds // 60 % 60:02d}:{seconds % 60:02d}"
    if described.get("art") and not transport.get("album_art_uri") and not transport.get("provider_art_uri"):
        transport["provider_art_uri"] = described["art"]


def _named_by_uri(title: str, uri: str) -> bool:
    """Whether a title is nothing but a piece of the URI it came from.

    A player handed a bare stream names the track after the URL's last path
    segment, so a station whose stream ends /stream arrives titled "stream".
    Only whole segments count, so a station really called "Radio Goolarri"
    (with a space, and not in its own URL) is never mistaken for one. A
    segment counts with or without its file extension: planet radio's
    .../plrplus/hqdance.aac arrives titled "hqdance". So does the last with
    all that follows it, its escapes undone, which is how 80s80s arrives: its
    addresses end in a long query.
    """
    if not title or not uri:
        return False
    title, uri = title.strip().casefold(), uri.casefold()
    parts = {part for part in re.split(r"[/:?&=#]+", uri) if part}
    parts |= {part.rsplit(".", 1)[0] for part in parts if "." in part}
    return title in parts or unquote(uri).endswith("/" + unquote(title))


def _account_type(sid: int) -> int:
    """The account type Sonos wants for a service, from its browse sid.

    Registrations across this household show ``service_type = sid * 256 + 7``
    without exception, so that relationship is used to register an account.
    """
    return (sid << 8) | 7


def _as_int(value: str, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


#: Re-exported: the api-key header Sonora sends (see const.py).
SONORA_API_KEY = const.SONORA_API_KEY

#: The desktop app's own api key and user agent were tried here on
#: 2026-09-11, with the user's say-so, as the last difference left on the
#: wire. They made no difference: every player refused the share exactly as
#: before. So Sonora does not wear them -- the answer was elsewhere (the
#: credentials are AES-encrypted, see share_elements), and a controller that
#: claims to be the Sonos app would be lying for nothing.
SHARE_ADD_AS_APP = False

def _b64(value: str) -> str:
    """A credential as the players want it in the share DIDL: base64 UTF-8."""
    return base64.b64encode((value or "").encode("utf-8")).decode("ascii")


def share_path(share) -> str:
    """A music-library share as a person wrote it: ``//host/share/folder``.

    A share's id is that path behind an "S:" prefix, and its title is usually
    the same string, but the browse URI the players report is
    ``x-rincon-playlist:RINCON_...#S://host/share`` -- which is what folder
    lists were showing.
    """
    title = (getattr(share, "title", "") or "").strip()
    if title.startswith("//") or title.startswith("\\\\"):
        return title
    ident = (getattr(share, "id", "") or "").strip()
    if "#" in ident:
        ident = ident.rpartition("#")[2]
    if ident.startswith("S:"):
        return ident[2:]
    return title or ident


class Commands:
    """Actions a user interface can invoke, routed to the right speaker.

    Routing is the substance here. Transport commands must reach the group
    coordinator, because a grouped member will either refuse them or, worse,
    quietly break the group. Volume must reach the specific speaker the user
    touched. Grouping is expressed by pointing a member's transport at its
    intended coordinator, which is Sonos' own mechanism rather than a
    dedicated join call.
    """

    def __init__(self, controller: SonosController) -> None:
        self._c = controller
        self._tz_tables: dict[str, list[dict]] = {}
        #: Households whose speakers were told to clear their time server and
        #: kept it anyway; see time_server_fixed.
        self._fixed_time_server: set[str] = set()
        #: Per group coordinator: the level a slider last asked for and not yet
        #: sent, one set at a time, when a level was last sent, and which it was
        #: and what went wrong with it, if anything did.
        self._group_volume_wanted: dict[str, int] = {}
        self._group_volume_locks: dict[str, asyncio.Lock] = {}
        self._group_volume_sent: dict[str, float] = {}
        self._group_volume_last: dict[str, tuple[int, Exception | None]] = {}
        #: Per room: how many levels have been asked for, which tells a level
        #: the speaker gave up on from one that has been replaced since.
        self._volume_asked: dict[str, int] = {}
        #: Per group coordinator: how often Play, Pause, or Stop was pressed,
        #: and what keeps one from overtaking another (_press).
        self._pressed: dict[str, int] = {}
        self._press_locks: dict[str, asyncio.Lock] = {}

    @property
    def soap(self) -> SoapClient:
        return self._c.soap

    # -- transport -----------------------------------------------------------

    async def play(self, zone_uuid: str) -> None:
        await self._press(zone_uuid, "Play", "TRANSITIONING", Speed="1")

    async def pause(self, zone_uuid: str) -> None:
        await self._press(zone_uuid, "Pause", "PAUSED_PLAYBACK")

    async def stop(self, zone_uuid: str) -> None:
        await self._press(zone_uuid, "Stop", "STOPPED")

    async def start(self, zone_uuid: str) -> None:
        """Play what a room has just been given. Not shown ahead of the
        speaker as Play is: until it says so the room is still seen with what
        it had before, and that is not what is about to play."""
        await self._press(zone_uuid, "Play", "", Speed="1")

    async def _press(self, zone_uuid: str, action: str, shown: str, **args) -> None:
        """Send a room what was pressed, showing it meanwhile as ``shown``
        (show_press), where that is not empty.

        A room's presses are sent one at a time, in the order they were made.
        Each has a connection of its own, so on a link that loses packets a
        Pause could reach the speaker after the Play that was to follow it. One
        that something else was pressed after is not sent if it is still
        waiting, nor sent again if it has had no answer, and what becomes of it
        is no longer news to anyone.
        """
        target = self._c.coordinator_of(zone_uuid)
        number = self._pressed[target.uuid] = self._pressed.get(target.uuid, 0) + 1
        press = await self._c.show_press(target, shown) if shown else None
        ended = None if shown else self._c.press_over(target)
        repeated = False

        def is_last() -> bool:
            return self._pressed[target.uuid] == number

        def again() -> bool:
            nonlocal repeated
            repeated = is_last() and not (press is not None and press.confirmed)
            return repeated

        async def came_about(exc: BaseException) -> bool:
            """Whether only the answer was lost: the press's event has come,
            or, sent again, it is refused for being so already."""
            if press is None:
                return False
            if isinstance(exc, ConnectionError):
                return press.confirmed
            return (repeated and isinstance(exc, SoapFault) and exc.code == "701"
                    and await self._c.is_as_pressed(target, press))

        async with self._press_locks.setdefault(target.uuid, asyncio.Lock()):
            if not is_last():
                return
            try:
                if press is None or not press.is_so:
                    await self.soap.call(
                        target.host, const.AV_TRANSPORT, action, {"InstanceID": 0, **args}, again=again)
            except BaseException as exc:
                if not await came_about(exc):
                    await self._c.press_refused(target, press or ended)
                    if is_last() or not isinstance(exc, Exception):
                        raise
                    return
            self._c.press_taken(target, press)

    async def stop_to_tv(self, zone_uuid: str) -> None:
        """Stop, and where the group is led by a soundbar playing something
        other than its television, hand it back to the television.

        A soundbar is a player that lists HT_PLAYBACK among its capabilities.
        Pointing its transport at the television input ends the music as Stop
        would, so the one call does both. Any other group is only stopped.
        """
        target = self._c.coordinator_of(zone_uuid)
        state = self._c.zones.get(target.uuid)
        media = state.transport.media_uri if state is not None else ""
        if (not media.startswith("x-sonos-htastream:")
                and "HT_PLAYBACK" in await self._c.device_capabilities(target.uuid)):
            await self.play_tv(target.uuid)
            await self.start(target.uuid)
            return
        await self.stop(zone_uuid)

    async def next_track(self, zone_uuid: str) -> None:
        """The next track. A UPnP 800 here is what Sonos' own apps read as a
        skip limit reached (SC_NP_ERR_SKIP_LIMIT in the S1 Android app): a
        Sonos Radio station offers Next and then answers it so
        (2026-10-03). The page says so; it is no fault, so it is not logged as
        one, and the key stays live, since a limit lifts again."""
        target = self._c.coordinator_of(zone_uuid)
        await self.soap.call(target.host, const.AV_TRANSPORT, "Next",
                             {"InstanceID": 0}, quiet_codes=frozenset({"800"}))

    async def previous_track(self, zone_uuid: str) -> None:
        """The track before, or the start of this one when there is none.

        On a queue's first track the speaker has nowhere to go back to and
        answers Previous with 711; play.sonos.com keeps its button live there
        and takes the track back to 0:00, which it did when pressed at 3:00
        of track 1 (2026-09-24).
        """
        target = self._c.coordinator_of(zone_uuid)
        tr = target.transport
        if tr.can_previous is False and tr.can_seek is False:
            # Nothing before and no start to go back to: a Sonos Radio station
            # offers neither, and answered a Previous from a page that still
            # showed the key with 701. Not asked.
            raise SoapFault("701", "Previous is not offered for this source", "AVTransport", "Previous")
        try:
            await self.soap.call(target.host, const.AV_TRANSPORT, "Previous",
                                 {"InstanceID": 0}, quiet_codes=frozenset({"711", "800"}))
        except SoapFault as exc:
            if exc.code != "711":
                raise
            await self.seek_time(zone_uuid, "0:00:00")

    async def seek_time(self, zone_uuid: str, position: str) -> None:
        """Seek within the current track. ``position`` is ``H:MM:SS``."""
        target = self._c.coordinator_of(zone_uuid)
        await self.soap.call(target.host, const.AV_TRANSPORT, "Seek",
                             {"InstanceID": 0, "Unit": "REL_TIME",
                              "Target": position})
        await self._c.repost_position(target.uuid)

    async def seek_track(self, zone_uuid: str, index: int) -> None:
        """Jump to a queue position. One-based, as Sonos numbers them.

        A room playing a stream has its transport pointed at the stream, and
        a track-number seek there is refused with 701 -- which is what every
        queue row did after a TuneIn station had been playing. The apps point the
        transport back at the queue first, and so does this.
        """
        target = self._c.coordinator_of(zone_uuid)
        state = self._c.zones.get(target.uuid)
        media = state.transport.media_uri if state is not None else ""
        playing = state is not None and state.transport.state in ("PLAYING", "TRANSITIONING")
        # A Spotify Connect session's queue (``...#vli``) is not the room's:
        # it goes by a queue's name and refuses a track number the same way.
        switched = not (state is not None and state.transport.plays_own_queue)
        if switched:
            await self.soap.call(target.host, const.AV_TRANSPORT, "SetAVTransportURI",
                                 {"InstanceID": 0,
                                  "CurrentURI": f"x-rincon-queue:{target.uuid}#0",
                                  "CurrentURIMetaData": ""})
            await self._queue_took_over(target)
        await self.soap.call(target.host, const.AV_TRANSPORT, "Seek",
                             {"InstanceID": 0, "Unit": "TRACK_NR",
                              "Target": index})
        # Handing the transport back to the queue stops it, and the page asks
        # for Play only when the room was not playing already. A room playing
        # a station went quiet on the chosen row where the app plays it,
        # so the switch resumes here.
        if switched and playing:
            await self.soap.call(target.host, const.AV_TRANSPORT, "Play",
                                 {"InstanceID": 0, "Speed": 1})
        await self._c.repost_position(target.uuid)

    async def set_play_mode(self, zone_uuid: str, mode: str, *, held: bool = False) -> None:
        """Set shuffle and repeat for what the room plays.

        ``held`` says the mode is meant for the room's queue whether or not
        the queue is what plays: beside a station, or on an empty queue, where
        the speaker refuses any mode (712), it is kept and set when the queue
        takes over. Without it the speaker's refusal is the answer.
        """
        if mode not in const.PLAY_MODES:
            raise ValueError(f"unknown play mode {mode!r}")
        target = self._c.coordinator_of(zone_uuid)
        if held and not target.transport.plays_own_queue:
            self._c.hold_queue_mode(target, mode)
            return
        try:
            await self.soap.call(target.host, const.AV_TRANSPORT, "SetPlayMode",
                                 {"InstanceID": 0, "NewPlayMode": mode})
        except SoapFault as exc:
            if not held or exc.code != "712":
                raise
            self._c.hold_queue_mode(target, mode)
            return
        if target.transport.queue_mode_wanted:
            # Set outright, so nothing older is left waiting to undo it.
            self._c.hold_queue_mode(target, "")

    async def _queue_took_over(self, target: ZoneState) -> None:
        """The transport has just been pointed at the room's queue: a play
        mode kept for it is set before anything is played from it."""
        wanted = target.transport.queue_mode_wanted
        if not wanted:
            return
        target.transport.queue_mode_wanted = ""
        await self._c._set_held_mode(target, wanted)

    async def set_crossfade(self, zone_uuid: str, enabled: bool) -> None:
        target = self._c.coordinator_of(zone_uuid)
        try:
            await self.soap.call(target.host, const.AV_TRANSPORT, "SetCrossfadeMode",
                                 {"InstanceID": 0, "CrossfadeMode": enabled})
        except SoapFault as exc:
            # 712: not for what is loaded, whatever the speaker announced.
            # Every page dims the key from here until the source changes.
            if exc.code == "712":
                self._c.crossfade_refused_for(target)
            raise

    async def set_sleep_timer(self, zone_uuid: str, duration: str | None) -> None:
        """Set or clear a sleep timer. ``duration`` is ``H:MM:SS`` or ``None``."""
        target = self._c.coordinator_of(zone_uuid)
        await self.soap.call(
            target.host, const.AV_TRANSPORT, "ConfigureSleepTimer",
            {"InstanceID": 0, "NewSleepTimerDuration": duration or ""})

    async def snooze_alarm(self, zone_uuid: str, duration: str = "0:09:00") -> None:
        """Put the alarm sounding in the group to sleep for ``duration``
        (``H:MM:SS``), after which the speakers sound it again."""
        target = self._c.coordinator_of(zone_uuid)
        await self.soap.call(
            target.host, const.AV_TRANSPORT, "SnoozeAlarm",
            {"InstanceID": 0, "Duration": duration})

    async def sleep_timer_remaining(self, zone_uuid: str) -> str:
        """``H:MM:SS`` left on the group's sleep timer, or ``""`` with none set."""
        target = self._c.coordinator_of(zone_uuid)
        result = await self.soap.call(
            target.host, const.AV_TRANSPORT, "GetRemainingSleepTimerDuration",
            {"InstanceID": 0})
        return result.args.get("RemainingSleepTimerDuration", "") or ""

    async def save_queue(self, zone_uuid: str, title: str, object_id: str = "") -> dict:
        """Save the group's queue as a Sonos playlist named ``title``.

        With ``object_id`` (an existing ``SQ:n`` playlist) the speakers replace
        that playlist's contents, as the app's "select an existing Sonos
        Playlist to replace" does.
        """
        target = self._c.coordinator_of(zone_uuid)
        result = await self.soap.call(
            target.host, const.AV_TRANSPORT, "SaveQueue",
            {"InstanceID": 0, "Title": title, "ObjectID": object_id or ""})
        return dict(result.args)

    # -- volume --------------------------------------------------------------

    #: What a stereo pair's first speaker answers when a level did not reach
    #: its other speaker in time; see set_volume.
    VOLUME_NOT_PASSED_ON = frozenset({"1001", "1002"})
    #: How long to leave it before each time a level given up on is sent
    #: again. The stretches that lose a level run longer than a moment: one
    #: sent again at once was given up on as well (2026-12-10).
    VOLUME_SENT_AGAIN_AFTER = (0.5, 1.5)

    async def set_volume(self, zone_uuid: str, level: int) -> None:
        """Set a room's volume.

        A stereo pair takes the level at its first speaker, which passes it to
        the other and gives up on that after two seconds, answering UPnP error
        1001 or 1002 with no description (measured 2026-12-10 on a pair whose
        second speaker's Wi-Fi was losing packets: 2 of 465 sets of the level
        it already had, each refused after 2.0 s, where a single speaker on
        the same software refused none of 465). By then the notches turned
        after it have been taken, so the notice for it came up over a volume
        that was where it had been put. A level given up on that a later one
        has replaced is let go: sending it again would put the volume back.
        So is one that had no answer. The latest level is sent again after a
        pause, twice at most, and only the last of those failing is reported.
        """
        state = self._c.zone(zone_uuid)
        low, high = const.VOLUME_RANGE
        level = max(low, min(high, int(level)))
        asked = self._volume_asked[zone_uuid] = self._volume_asked.get(zone_uuid, 0) + 1
        replaced = lambda: self._volume_asked.get(zone_uuid) != asked
        args = {"InstanceID": 0, "Channel": "Master", "DesiredVolume": level}
        for pause in (*self.VOLUME_SENT_AGAIN_AFTER, None):
            try:
                await self.soap.call(state.host, const.RENDERING_CONTROL, "SetVolume", args,
                                     quiet_codes=self.VOLUME_NOT_PASSED_ON, again=lambda: not replaced())
                return
            except ConnectionError:
                if replaced():
                    return
                raise
            except SoapFault as exc:
                if exc.code not in self.VOLUME_NOT_PASSED_ON:
                    raise
                if replaced():
                    log.info("%s gave up on volume %s (UPnP %s); a later level has replaced it",
                             state.name, level, exc.code)
                    return
                if pause is None:
                    log.warning("%s gave up on volume %s each time it was sent (UPnP %s)",
                                state.name, level, exc.code)
                    raise
                log.info("%s gave up on volume %s (UPnP %s); sending it again in %s s",
                         state.name, level, exc.code, pause)
            await asyncio.sleep(pause)
            if replaced():
                return

    async def adjust_volume(self, zone_uuid: str, delta: int) -> None:
        state = self._c.zone(zone_uuid)
        await self.soap.call(
            state.host, const.RENDERING_CONTROL, "SetRelativeVolume",
            {"InstanceID": 0, "Channel": "Master", "Adjustment": int(delta)})

    async def set_mute(self, zone_uuid: str, muted: bool) -> None:
        state = self._c.zone(zone_uuid)
        await self.soap.call(state.host, const.RENDERING_CONTROL, "SetMute",
                             {"InstanceID": 0, "Channel": "Master",
                              "DesiredMute": muted})

    #: GroupRenderingControl codes the coordinator answers when a member of
    #: the group did not take a change in time (seen 2026-09-05 with a
    #: freshly bonded pair in the group). The rest of the group has changed
    #: and the member catches up on its own, so this is not a refusal to
    #: report; the volume events set the interface straight.
    GROUP_PARTIAL = {"801", "803"}

    async def set_group_volume(self, zone_uuid: str, level: int) -> None:
        """Set a group's volume, which Sonos scales across its members.

        The coordinator scales members against a *snapshot* of their relative
        levels, and uses whatever snapshot it last took (from the grouping, or
        a power cycle) unless told to take a fresh one. Measured 2026-09-05:
        without a snapshot a one-point raise moved one room 13 -> 18 and the
        other 5 -> 2; with one, both moved with the group. The official
        controllers snapshot before adjusting, so this does too: once, when an
        adjustment begins, not again for every step of a drag, which doubled
        the calls and could catch the members partway through the step before.

        A dragged slider sends a step every 90ms or so. One set goes to a
        group at a time, and a step that arrives while one is under way waits
        in a single place, replaced by any newer one, so the speakers never
        work through a queue of levels the slider has already passed.
        """
        target = self._c.coordinator_of(zone_uuid)
        key = target.uuid
        self._group_volume_wanted[key] = max(0, min(100, int(level)))
        lock = self._group_volume_locks.setdefault(key, asyncio.Lock())
        async with lock:
            wanted = self._group_volume_wanted.pop(key, None)
            if wanted is None:
                # An earlier step's turn sent the newest there was. Where that
                # was this one, what became of it is this one's answer too.
                sent, failure = self._group_volume_last.get(key, (None, None))
                if failure is not None and sent == max(0, min(100, int(level))):
                    raise failure
                return
            fresh = monotonic() - self._group_volume_sent.get(key, 0.0) > self.GROUP_VOLUME_GESTURE_S
            self._group_volume_last[key] = (wanted, None)
            try:
                await self._send_group_volume(target, wanted, snapshot=fresh)
            except Exception as exc:
                self._group_volume_last[key] = (wanted, exc)
                raise
            finally:
                self._group_volume_sent[key] = monotonic()

    #: How long after a group volume set the next one still counts as the same
    #: adjustment, sharing its snapshot.
    GROUP_VOLUME_GESTURE_S = 1.5

    async def _send_group_volume(self, target, level: int, *, snapshot: bool) -> None:
        try:
            if snapshot:
                await self.soap.call(target.host, const.GROUP_RENDERING_CONTROL,
                                     "SnapshotGroupVolume", {"InstanceID": 0})
            await self.soap.call(
                target.host, const.GROUP_RENDERING_CONTROL, "SetGroupVolume",
                {"InstanceID": 0, "DesiredVolume": level},
                quiet_codes=self.GROUP_PARTIAL)
        except SoapFault as exc:
            if exc.code not in self.GROUP_PARTIAL:
                raise
            log.info("group volume on %s applied partially (UPnP %s); a member lagged",
                     target.name, exc.code)

    async def set_group_mute(self, zone_uuid: str, muted: bool) -> None:
        target = self._c.coordinator_of(zone_uuid)
        await self.soap.call(
            target.host, const.GROUP_RENDERING_CONTROL, "SetGroupMute",
            {"InstanceID": 0, "DesiredMute": muted})

    # -- tone and output -----------------------------------------------------

    async def set_bass(self, zone_uuid: str, value: int) -> None:
        await self._set_eq_scalar(zone_uuid, "SetBass", "DesiredBass",
                                  value, const.BASS_RANGE)

    async def set_treble(self, zone_uuid: str, value: int) -> None:
        await self._set_eq_scalar(zone_uuid, "SetTreble", "DesiredTreble",
                                  value, const.TREBLE_RANGE)

    async def _set_eq_scalar(self, zone_uuid: str, action: str, argument: str,
                             value: int, bounds: tuple[int, int]) -> None:
        state = self._c.zone(zone_uuid)
        low, high = bounds
        await self.soap.call(
            state.host, const.RENDERING_CONTROL, action,
            {"InstanceID": 0, argument: max(low, min(high, int(value)))})

    async def set_loudness(self, zone_uuid: str, enabled: bool) -> None:
        state = self._c.zone(zone_uuid)
        await self.soap.call(state.host, const.RENDERING_CONTROL, "SetLoudness",
                             {"InstanceID": 0, "Channel": "Master",
                              "DesiredLoudness": enabled})

    #: The RenderingControl EQ types the home-theater products and line-in
    #: devices expose (GetEQ/SetEQ): on/off flags and levels.
    EQ_TYPES = ("NightMode", "DialogLevel", "SubEnable", "SubGain", "SubPolarity", "SurroundEnable",
                "SurroundLevel", "MusicSurroundLevel", "SurroundMode", "AudioDelayLeftRear",
                "AudioDelayRightRear", "AudioDelay", "HeightChannelLevel", "SpeechEnhanceEnabled")

    async def room_settings(self, zone_uuid: str) -> dict:
        """Everything a room's settings page can show beyond bass/treble: the
        EQ types the device answers for, its line-in level and name, and its
        autoplay setup. Absent keys mean the device has no such setting."""
        state = self._c.zone(zone_uuid)
        household = self._c.household_of(zone_uuid)
        zone: Zone | None = household.zones.get(zone_uuid) if household else None
        roles = {p.bonded_role for p in (zone.players if zone else []) if p.bonded_role}
        # Every player answers GetEQ for a sub or surrounds it does not have;
        # only the bonded roles say which settings are real.
        wanted = [t for t in self.EQ_TYPES
                  if (not t.startswith("Sub") or "SW" in roles)
                  and (not t.startswith(("Surround", "MusicSurround", "AudioDelayLeft", "AudioDelayRight"))
                       or roles & {"LR", "RR"})]
        # Every S2 player answers HeightChannelLevel too, 0, the Roam 2 and the
        # Ray as well as the Arc Ultra (measured 2026-10-05); what tells them
        # apart is the speaker's own feature list, where only a player with
        # height drivers declares HEIGHT_CHANNEL_TUNING.
        if "HEIGHT_CHANNEL_TUNING" not in await self._c.device_features(zone_uuid):
            wanted.remove("HeightChannelLevel")
        if not self._has_speech_switch(state):
            wanted.remove("SpeechEnhanceEnabled")
        out: dict = {"eq": {}}
        for eq_type in wanted:
            # Asking is how a type is found out: a player without it answers
            # 402, which is the expected answer and not worth a warning (a
            # Play:1 and a Connect filled the log with four apiece each time
            # their settings opened).
            try:
                result = await self.soap.call(state.host, const.RENDERING_CONTROL, "GetEQ",
                                              {"InstanceID": 0, "EQType": eq_type},
                                              quiet_codes=frozenset({"402"}))
                out["eq"][eq_type] = int(result.get("CurrentValue", "0") or 0)
            except Exception:
                continue
        # An Arc Ultra has speech enhancement as a switch, SpeechEnhanceEnabled,
        # with DialogLevel as its strength; older players have DialogLevel
        # alone, as the switch. The panes know one speech switch, DialogLevel,
        # so on a player with the separate switch that is what it reports, and
        # set_eq writes the switch for it. Reading DialogLevel as the switch
        # there let speech enhancement be turned on and never off: 0 is not a
        # strength, and the level stayed at 1.
        if "SpeechEnhanceEnabled" in out["eq"]:
            out["speech_level"] = out["eq"].get("DialogLevel")
            out["speech_max"] = state.speech_max
            out["eq"]["DialogLevel"] = out["eq"].pop("SpeechEnhanceEnabled")
        if state.supports_line_in:
            try:
                level = await self.soap.call(state.host, const.AUDIO_IN, "GetLineInLevel")
                out["line_in_level"] = int(level.get("CurrentLeftLineInLevel", "0") or 0)
                attrs = await self.soap.call(state.host, const.AUDIO_IN, "GetAudioInputAttributes")
                out["line_in_name"] = attrs.get("CurrentName", "")
                out["line_in_icon"] = attrs.get("CurrentIcon", "")
            except Exception:
                pass
        # The status light, read so a room's settings can show it as a
        # switch in its real position rather than as a pair of buttons.
        try:
            led = await self.soap.call(state.host, const.DEVICE_PROPERTIES, "GetLEDState")
            out["status_light"] = led.get("CurrentLEDState", "") == "On"
        except Exception:
            pass
        await self._read_hardware_settings(zone_uuid, state, out)
        # Autoplay is what a player does when sound arrives at its line-in socket: which room
        # plays it, grouped or not, at what volume. Every player answers the four reads, a
        # Play:1 with no socket included, so a successful read says nothing; only a player
        # with the AudioIn service is asked, and only it shows the settings.
        if not state.supports_line_in:
            return out
        try:
            room = await self.soap.call(state.host, const.DEVICE_PROPERTIES, "GetAutoplayRoomUUID", {"Source": ""})
            out["autoplay_room"] = room.get("RoomUUID", "")
            linked = await self.soap.call(state.host, const.DEVICE_PROPERTIES, "GetAutoplayLinkedZones", {"Source": ""})
            out["autoplay_linked"] = linked.get("IncludeLinkedZones", "0") == "1"
            use = await self.soap.call(state.host, const.DEVICE_PROPERTIES, "GetUseAutoplayVolume", {"Source": ""})
            out["autoplay_use_volume"] = use.get("UseVolume", "0") == "1"
            vol = await self.soap.call(state.host, const.DEVICE_PROPERTIES, "GetAutoplayVolume", {"Source": ""})
            out["autoplay_volume"] = int(vol.get("CurrentVolume", "0") or 0)
        except Exception:
            pass
        return out

    async def _read_hardware_settings(self, zone_uuid: str, state, out: dict) -> None:
        """The settings beyond sound that the Sonos app offers on a player's
        own page: touch controls, Trueplay, and on a home theater player its
        TV autoplay and IR. Each is asked for only where the player declares
        the hardware behind it, since every player answers these reads."""
        rc, dp, ht = const.RENDERING_CONTROL, const.DEVICE_PROPERTIES, const.HT_CONTROL
        capabilities = await self._c.device_capabilities(zone_uuid)
        features = await self._c.device_features(zone_uuid)
        try:
            lock = await self.soap.call(state.host, dp, "GetButtonLockState")
            out["button_lock"] = lock.get("CurrentButtonLockState", "") == "On"
        except Exception:
            pass
        # Trueplay can be switched off and on only once the room has a tuning.
        try:
            cal = await self.soap.call(state.host, rc, "GetRoomCalibrationStatus", {"InstanceID": 0})
            if cal.get("RoomCalibrationAvailable") == "1":
                out["trueplay"] = cal.get("RoomCalibrationEnabled") == "1"
        except Exception:
            pass
        if "HT_PLAYBACK" in capabilities:
            # TV autoplay is the line-in autoplay with the TV as its source: the
            # room is this one or none, and "ungroup" is the inverse of
            # including the grouped rooms.
            try:
                room = await self.soap.call(state.host, dp, "GetAutoplayRoomUUID", {"Source": "TV"})
                out["tv_autoplay"] = bool(room.get("RoomUUID"))
                linked = await self.soap.call(state.host, dp, "GetAutoplayLinkedZones", {"Source": "TV"})
                out["tv_autoplay_ungroup"] = linked.get("IncludeLinkedZones", "0") != "1"
            except Exception:
                pass
        if "IR_CONTROL" in capabilities:
            try:
                light = await self.soap.call(state.host, ht, "GetLEDFeedbackState")
                out["ir_light"] = light.get("LEDFeedbackState", "") == "On"
            except Exception:
                pass
        if "IR_TRANSMITTER" in features:
            try:
                rep = await self.soap.call(state.host, ht, "GetIRRepeaterState")
                out["ir_repeater"] = rep.get("CurrentIRRepeaterState", "") == "On"
            except Exception:
                pass

    async def set_speech_level(self, zone_uuid: str, level: int) -> None:
        """The strength of speech enhancement on a player that keeps it apart
        from the switch: 1 low to 3 high, 4 max where the player offers it."""
        state = self._c.zone(zone_uuid)
        if not self._has_speech_switch(state) or not 1 <= level <= (4 if state.speech_max else 3):
            raise ValueError(level)
        await self.soap.call(state.host, const.RENDERING_CONTROL, "SetEQ",
                             {"InstanceID": 0, "EQType": "DialogLevel", "DesiredValue": level})

    async def set_tv_autoplay(self, zone_uuid: str, on: bool | None = None, ungroup: bool | None = None) -> None:
        state = self._c.zone(zone_uuid)
        dp = const.DEVICE_PROPERTIES
        if on is not None:
            await self.soap.call(state.host, dp, "SetAutoplayRoomUUID",
                                 {"RoomUUID": zone_uuid if on else "", "Source": "TV"})
            # As in the Sonos app, turning autoplay off puts the grouped
            # rooms back in.
            if not on:
                ungroup = False
        if ungroup is not None:
            await self.soap.call(state.host, dp, "SetAutoplayLinkedZones",
                                 {"IncludeLinkedZones": "0" if ungroup else "1", "Source": "TV"})

    async def set_ir(self, zone_uuid: str, light: bool | None = None, repeater: bool | None = None) -> None:
        state = self._c.zone(zone_uuid)
        if light is not None:
            await self.soap.call(state.host, const.HT_CONTROL, "SetLEDFeedbackState",
                                 {"LEDFeedbackState": "On" if light else "Off"})
        if repeater is not None:
            await self.soap.call(state.host, const.HT_CONTROL, "SetIRRepeaterState",
                                 {"DesiredIRRepeaterState": "On" if repeater else "Off"})

    async def set_trueplay(self, zone_uuid: str, on: bool) -> None:
        state = self._c.zone(zone_uuid)
        await self.soap.call(state.host, const.RENDERING_CONTROL, "SetRoomCalibrationStatus",
                             {"InstanceID": 0, "RoomCalibrationEnabled": "1" if on else "0"})

    async def set_eq(self, zone_uuid: str, eq_type: str, value: int) -> None:
        if eq_type not in self.EQ_TYPES:
            raise ValueError(eq_type)
        state = self._c.zone(zone_uuid)
        # The speech switch, on a player that keeps it apart from its level
        # (see room_settings).
        if eq_type == "DialogLevel" and self._has_speech_switch(state):
            eq_type = "SpeechEnhanceEnabled"
            value = 1 if value else 0
        await self.soap.call(state.host, const.RENDERING_CONTROL, "SetEQ",
                             {"InstanceID": 0, "EQType": eq_type, "DesiredValue": value})

    @staticmethod
    def _has_speech_switch(state) -> bool:
        return (state.model_number or "").upper() in SPEECH_SWITCH_MODELS

    async def set_line_in(self, zone_uuid: str, level: int | None = None, name: str | None = None) -> None:
        state = self._c.zone(zone_uuid)
        if level is not None:
            await self.soap.call(state.host, const.AUDIO_IN, "SetLineInLevel",
                                 {"DesiredLeftLineInLevel": level, "DesiredRightLineInLevel": level})
        if name is not None:
            attrs = await self.soap.call(state.host, const.AUDIO_IN, "GetAudioInputAttributes")
            await self.soap.call(state.host, const.AUDIO_IN, "SetAudioInputAttributes",
                                 {"DesiredName": name, "DesiredIcon": attrs.get("CurrentIcon", "")})

    async def set_autoplay(self, zone_uuid: str, room: str | None = None, linked: bool | None = None,
                           use_volume: bool | None = None, volume: int | None = None) -> None:
        state = self._c.zone(zone_uuid)
        if room is not None:
            await self.soap.call(state.host, const.DEVICE_PROPERTIES, "SetAutoplayRoomUUID", {"RoomUUID": room, "Source": ""})
        if linked is not None:
            await self.soap.call(state.host, const.DEVICE_PROPERTIES, "SetAutoplayLinkedZones", {"IncludeLinkedZones": 1 if linked else 0, "Source": ""})
        if use_volume is not None:
            await self.soap.call(state.host, const.DEVICE_PROPERTIES, "SetUseAutoplayVolume", {"UseVolume": 1 if use_volume else 0, "Source": ""})
        if volume is not None:
            await self.soap.call(state.host, const.DEVICE_PROPERTIES, "SetAutoplayVolume", {"Volume": volume, "Source": ""})

    async def set_balance(self, zone_uuid: str, value: int) -> None:
        """Balance on a stereo pair, from -100 (left) to 100 (right).

        Sonos has no balance argument. It is expressed as the two channels'
        relative volumes, so the pair is driven by attenuating one side.
        """
        state = self._c.zone(zone_uuid)
        low, high = const.BALANCE_RANGE
        value = max(low, min(high, int(value)))
        left = 100 if value <= 0 else 100 - value
        right = 100 if value >= 0 else 100 + value
        for channel, level in (("LF", left), ("RF", right)):
            await self.soap.call(
                state.host, const.RENDERING_CONTROL, "SetVolume",
                {"InstanceID": 0, "Channel": channel, "DesiredVolume": level})

    # -- grouping ------------------------------------------------------------

    async def join(self, zone_uuid: str, coordinator_uuid: str) -> None:
        """Add a zone to another zone's group.

        Sonos expresses this by pointing the joining player's transport at the
        coordinator. It starts audio on the joining speaker whenever the group
        is already playing, which is why it sits in the audio tier.
        """
        state = self._c.zone(zone_uuid)
        target = self._c.zone(coordinator_uuid)
        await self.soap.call(
            state.host, const.AV_TRANSPORT, "SetAVTransportURI",
            {"InstanceID": 0,
             "CurrentURI": f"x-rincon:{target.uuid}",
             "CurrentURIMetaData": ""})

    async def unjoin(self, zone_uuid: str) -> None:
        """Remove a zone from its group, leaving it standalone and stopped."""
        state = self._c.zone(zone_uuid)
        await self.soap.call(
            state.host, const.AV_TRANSPORT,
            "BecomeCoordinatorOfStandaloneGroup", {"InstanceID": 0})

    async def delegate(self, coordinator_uuid: str, heir_uuid: str) -> None:
        """Hand a group's lead, and its music, to another member, and leave.

        The S1 app's Group Rooms does this when the room it was opened from is
        unticked but others in its group stay ticked: they carry on with the
        music and the opening room drops out (measured 2026-09-23).
        """
        state = self._c.coordinator_of(coordinator_uuid)
        await self.soap.call(
            state.host, const.AV_TRANSPORT, "DelegateGroupCoordinationTo",
            {"InstanceID": 0, "NewCoordinator": heir_uuid, "RejoinGroup": 0})

    async def group_all(self, coordinator_uuid: str) -> None:
        """Gather every zone in the household onto one coordinator."""
        household = self._c.household_of(coordinator_uuid)
        if household is None:
            raise KeyError(f"unknown zone {coordinator_uuid}")
        for zone in household.visible_zones:
            if zone.uuid == coordinator_uuid:
                continue
            await self.join(zone.uuid, coordinator_uuid)

    # -- queue ---------------------------------------------------------------

    async def clear_queue(self, zone_uuid: str) -> None:
        target = self._c.coordinator_of(zone_uuid)
        await self.soap.call(
            target.host, const.AV_TRANSPORT, "RemoveAllTracksFromQueue",
            {"InstanceID": 0})

    async def reorder_queue(self, zone_uuid: str, start: int, count: int, insert_before: int) -> None:
        """Move ``count`` tracks from 1-based ``start`` to sit before 1-based
        ``insert_before`` (AVTransport#ReorderTracksInQueue)."""
        target = self._c.coordinator_of(zone_uuid)
        await self.soap.call(
            target.host, const.AV_TRANSPORT, "ReorderTracksInQueue",
            {"InstanceID": 0, "StartingIndex": start, "NumberOfTracks": count,
             "InsertBefore": insert_before, "UpdateID": 0})

    async def remove_from_queue(self, zone_uuid: str, index: int) -> None:
        target = self._c.coordinator_of(zone_uuid)
        await self.soap.call(
            target.host, const.AV_TRANSPORT, "RemoveTrackFromQueue",
            {"InstanceID": 0, "ObjectID": f"Q:0/{index}", "UpdateID": 0})

    async def add_to_queue(
        self, zone_uuid: str, uri: str, metadata: str = "",
        *, next_: bool = False, position: int = 0,
    ) -> dict:
        """Put something in a room's queue.

        ``position`` is the 1-based place the item should land in, which is
        what a drop between two rows asks for; 0 means the end, as the
        firmware reads it.
        """
        target = self._c.coordinator_of(zone_uuid)
        try:
            result = await self.soap.call(
                target.host, const.AV_TRANSPORT, "AddURIToQueue",
                {"InstanceID": 0,
                 "EnqueuedURI": uri,
                 "EnqueuedURIMetaData": metadata,
                 "DesiredFirstTrackNumberEnqueued": max(0, position),
                 "EnqueueAsNext": next_},
                # A whole album or playlist takes a player a while to take in, and
                # this is not retried (soap.ONCE_ONLY), so it is given time.
                timeout=20.0)
        except SoapFault as fault:
            # The refusal alone says nothing of what was asked; this line is
            # what a report of one can be traced from. The metadata is left
            # out: it names the account.
            transport = target.transport
            log.warning("queue add refused on %s (UPnP %s): %s, as next %s, at %s; "
                        "the room was %s on %s, play mode %s, queue of %s",
                        target.name, fault.code, uri, bool(next_), max(0, position),
                        transport.state, transport.media_uri or "nothing",
                        transport.play_mode, transport.queue_length)
            raise
        return dict(result.args)

    async def add_oauth_account(self, zone_uuid: str, sid: int, token: str,
                                key: str, device_id: str) -> dict:
        """Store a linked service account on the household.

        The token and key come from the provider after the person signed in
        there; the speakers keep them and use them for every later request.

        ``AccountType`` is the service *type*, not the browse sid: every
        configured service on this household follows ``type = sid * 256 + 7``,
        and passing the bare sid is what a UPnP 402 "Invalid arguments" answers.

        The X means encrypted, as it does on ``SetAccountNicknameX``: the
        token, the key and the device id travel sealed under the household
        cipher. Sent in the clear, every shape was refused with 402 and this
        looked locked down; sealed, a probe with no such service got past
        the argument check to 809 (2026-09-28). Sealing the token and key but
        not the device id is still 402.
        """
        state = self._c.zone(zone_uuid)
        household = self._c.household_of(zone_uuid)
        if household is None:
            raise ValueError("that room is in no household, so there is no cipher to seal with")
        hid = household.id
        result = await self.soap.call(
            state.host, const.SYSTEM_PROPERTIES, "AddOAuthAccountX",
            {"AccountType": _account_type(sid),
             "AccountToken": seal(token, hid), "AccountKey": seal(key, hid),
             "OAuthDeviceID": seal(device_id, hid), "AuthorizationCode": "",
             "RedirectURI": "", "UserIdHashCode": "", "AccountTier": 0})
        return dict(result.args)

    async def replace_oauth_account(self, zone_uuid: str, udn: str, token: str,
                                    key: str, device_id: str) -> dict:
        """Give an account the household already has a new login, in place.

        ``ReplaceAccountX`` keeps the account's UDN and serial number, so the
        Favorites and playlists saved against it go on playing; removing it
        and adding it again gives it a new serial, and they stop. This is the
        Sonos app's Reauthorize. Every argument but the out-argument
        NewAccountUDN is sealed like AddOAuthAccountX's; the logon string and
        password are empty for an OAuth service. The idea came from a SoCo
        fork's onboarding module (SoCo, MIT); the argument list is the one
        the speakers' own SystemProperties1.xml publishes, S1 and S2 alike
        (2026-10-05).
        """
        state = self._c.zone(zone_uuid)
        household = self._c.household_of(zone_uuid)
        if household is None:
            raise ValueError("that room is in no household, so there is no cipher to seal with")
        hid = household.id
        result = await self.soap.call(
            state.host, const.SYSTEM_PROPERTIES, "ReplaceAccountX",
            {"AccountUDN": seal(udn, hid), "NewAccountID": "", "NewAccountPassword": "",
             "AccountToken": seal(token, hid), "AccountKey": seal(key, hid),
             "OAuthDeviceID": seal(device_id, hid)})
        return dict(result.args)

    async def add_anonymous_account(self, zone_uuid: str, sid: int) -> dict:
        """Add a service that needs no account at all."""
        state = self._c.zone(zone_uuid)
        result = await self.soap.call(
            state.host, const.SYSTEM_PROPERTIES, "AddAccountX",
            {"AccountType": _account_type(sid), "AccountID": "",
             "AccountPassword": ""})
        return dict(result.args)

    async def remove_account(self, zone_uuid: str, sid: int,
                             account_id: str = "") -> dict:
        """Take a service's account off the household.

        What the desktop app's Service Settings "Remove" button does: one
        ``SystemProperties#RemoveAccount`` with the service's account type and
        the account id the registration list reports (empty for an anonymous
        service). The speakers apply it household-wide, so every app sees the
        service go.
        """
        state = self._c.zone(zone_uuid)
        result = await self.soap.call(
            state.host, const.SYSTEM_PROPERTIES, "RemoveAccount",
            {"AccountType": _account_type(sid), "AccountID": account_id})
        return dict(result.args)

    async def rename_account(self, zone_uuid: str, account_udn: str,
                             nickname: str) -> dict:
        """Rename a service account, as Service Settings' "Edit" does.

        The ``X`` on ``SetAccountNicknameX`` means what it means on a share's
        ``r:usernameX``: both arguments travel sealed under the household
        cipher. Sent in the clear -- in either argument order, to any player,
        with or without the app's own headers -- the firmware answers 402, so
        this looked for a long time like an argument the action did not want.
        The desktop app renaming an account, read off the wire, sends
        ``2:``-tagged ciphertext for the UDN as well as the name.
        """
        household = self._c.household_of(zone_uuid)
        if household is None:
            raise ValueError(f"{zone_uuid} is not in a known household")
        # The name is the household's, so any player takes it: the room's
        # own when it answers, another when it has gone quiet (a rename from
        # Preferences went to an unreachable player and hung).
        result = await self.soap.call(
            self._household_host(zone_uuid), const.SYSTEM_PROPERTIES, "SetAccountNicknameX",
            {"AccountUDN": seal(account_udn, household.id),
             "AccountNickname": seal(nickname, household.id)})
        return dict(result.args)

    async def set_source(self, zone_uuid: str, uri: str,
                         metadata: str = "") -> None:
        """Point a group at a source directly, bypassing the queue.

        Used for radio, line-in and television, none of which are queueable.
        """
        target = self._c.coordinator_of(zone_uuid)
        await self.soap.call(
            target.host, const.AV_TRANSPORT, "SetAVTransportURI",
            {"InstanceID": 0, "CurrentURI": uri,
             "CurrentURIMetaData": metadata})

    async def play_line_in(self, zone_uuid: str,
                           source_uuid: str | None = None) -> None:
        """Switch a zone to a line-in source, its own by default."""
        state = self._c.zone(zone_uuid)
        source = source_uuid or state.uuid
        await self.set_source(zone_uuid, f"x-rincon-stream:{source}")

    async def play_tv(self, zone_uuid: str) -> None:
        """Switch a soundbar to its television input."""
        state = self._c.zone(zone_uuid)
        await self.set_source(zone_uuid, f"x-sonos-htastream:{state.uuid}:spdif")

    # -- zone settings -------------------------------------------------------

    async def rename_zone(self, zone_uuid: str, name: str | None, icon: str | None = None) -> None:
        """Set a room's name, its icon, or both. SetZoneAttributes always takes
        all three of name, icon and configuration, so whatever is not being
        changed is read back first and sent as it stands."""
        state = self._c.zone(zone_uuid)
        current = await self.soap.call(state.host, const.DEVICE_PROPERTIES, "GetZoneAttributes")
        await self.soap.call(
            state.host, const.DEVICE_PROPERTIES, "SetZoneAttributes",
            {"DesiredZoneName": name or current.get("CurrentZoneName", ""),
             "DesiredIcon": icon if icon is not None else current.get("CurrentIcon", ""),
             "DesiredConfiguration": current.get("CurrentConfiguration", "")})

    async def set_fixed_output(self, zone_uuid: str, fixed: bool) -> None:
        """Line-Out Level: Fixed hands the line out at full level for another
        amplifier to set; Variable lets Sonos volume drive it."""
        state = self._c.zone(zone_uuid)
        await self.soap.call(state.host, const.RENDERING_CONTROL, "SetOutputFixed",
                             {"InstanceID": 0, "DesiredFixed": "1" if fixed else "0"})
        state.fixed_output = fixed

    # -- date and time -------------------------------------------------------
    #
    # Kept by the household: any player answers for all of them, and a change
    # made through one propagates. The desktop app's Date and Time Settings
    # pane is built on these AlarmClock actions.

    #: Sonos' default NTP pool, what "set the time from the Internet" selects.
    DEFAULT_TIME_SERVER = ("0.sonostime.pool.ntp.org,1.sonostime.pool.ntp.org,"
                           "2.sonostime.pool.ntp.org,3.sonostime.pool.ntp.org")

    # -- content filtering ---------------------------------------------------

    async def content_filtering(self, zone_uuid: str) -> dict:
        """Whether the household filters explicit content.

        The setting belongs to the household, so any of its players answers
        the same value; the zone's own player is asked first and another
        stands in when it is not answering.
        """
        text, host = await self._c.read_household_setting(
            self._c.household_hosts(zone_uuid), EXPLICIT_FILTERING)
        return self._note_filtering(zone_uuid, text, host)

    def _note_filtering(self, zone_uuid: str, text: str, host: str) -> dict:
        """Record what the speaker said, so browsing carries the same value."""
        on = HouseholdSettings.read_bool_text(text)
        household = self._c.household_of(zone_uuid)
        self._c.note_filtering(household.id if household else "", on)
        return {"filtering": on, "raw": text, "player": host,
                "changeable": hhsettings.CAN_WRITE}

    async def set_content_filtering(self, zone_uuid: str, on: bool) -> dict:
        """Turn the household's filter on or off.

        Written to one player, which replicates it to the rest; the write is
        offered to the household's other players if the first will not take
        it. The value is read back afterwards, from a different player where
        there is one, so the answer is the household's rather than this
        call's own optimism.
        """
        household = self._c.household_of(zone_uuid)
        hosts = [self._c.household_host(zone_uuid)]
        if household is not None:
            hosts += [p.host for p in household.players.values()
                      if p.online and p.host and not p.invisible
                      and p.host not in hosts]
        last: Exception | None = None
        refused = 0
        for host in hosts:
            try:
                await self._c.hhsettings.write_bool(host, EXPLICIT_FILTERING, on)
            except SettingsUnauthorized as exc:
                last, refused = exc, refused + 1
                continue
            except SettingsError as exc:
                last = exc
                log.info("content filtering: %s would not take it (%s)", host, exc)
                continue
            log.info("content filtering set to %s via %s", on, host)
            for reader in hosts[1:] + hosts[:1]:
                try:
                    text = await self._c.hhsettings.read(reader, EXPLICIT_FILTERING)
                except SettingsError:
                    continue
                return self._note_filtering(zone_uuid, text, host)
            return self._note_filtering(zone_uuid, "true" if on else "false", host)
        if refused and refused == len(hosts):
            raise SettingsUnauthorized(
                "This system does not allow its content filtering to be "
                "changed: the speakers ask for a credential of their own, "
                "and the Sonos command for it is not implemented on their "
                "software.")
        raise last or SettingsError("no player would take the setting")

    async def time_settings(self, zone_uuid: str) -> dict:
        """The household's time zone, clock, time source, and display formats."""
        host = self._c.household_host(zone_uuid)
        tz = (await self.soap.call(host, const.ALARM_CLOCK, "GetTimeZone")).args
        now = (await self.soap.call(host, const.ALARM_CLOCK, "GetTimeNow")).args
        server = (await self.soap.call(host, const.ALARM_CLOCK, "GetTimeServer")).args
        fmt = (await self.soap.call(host, const.ALARM_CLOCK, "GetFormat")).args
        return {
            "index": int(tz.get("Index", 0) or 0),
            "auto_dst": tz.get("AutoAdjustDst", "0") == "1",
            "utc": now.get("CurrentUTCTime", ""),
            "local": now.get("CurrentLocalTime", ""),
            "rule": now.get("CurrentTimeZone", ""),
            "server": server.get("CurrentTimeServer", ""),
            "server_fixed": self.time_server_fixed(zone_uuid),
            # "INV" is what the firmware reports before a format is chosen.
            "time_format": fmt.get("CurrentTimeFormat", ""),
            "date_format": fmt.get("CurrentDateFormat", ""),
            "zones": await self.time_zone_table(zone_uuid),
        }

    async def time_zone_table(self, zone_uuid: str) -> list[dict]:
        """The speaker's time-zone table: index, UTC offset and whether DST applies.

        The firmware holds a fixed list (75 entries on 11.x) addressed by index
        in SetTimeZone; each entry is a rule string whose first two bytes are
        the offset in minutes west of UTC and whose middle is the DST rule, all
        zero where none applies. Read once per household and kept.
        """
        host = self._c.household_host(zone_uuid)
        cached = self._tz_tables.get(host)
        if cached is not None:
            return cached
        table: list[dict] = []
        for index in range(0, 128):
            try:
                rule = (await self.soap.call(
                    host, const.ALARM_CLOCK, "GetTimeZoneRule",
                    {"Index": index})).args.get("TimeZone", "")
            except Exception:
                break
            # Past the end the firmware answers an all-zero rule (or repeats).
            if not rule or rule == "0" * len(rule) or (table and rule == table[-1]["rule"]
                                                      and index > 60 and rule.endswith("0000")):
                break
            west = int(rule[0:4], 16)
            if west >= 0x8000:
                west -= 0x10000
            table.append({"index": index, "rule": rule, "offset": -west,
                          "dst": rule[4:24] != "0" * 20})
        self._tz_tables[host] = table
        return table

    def _household_host(self, zone_uuid: str) -> str:
        """Where to send a change the whole household shares -- a favorite, a
        playlist, a saved station, a share, the clock -- which any player can
        make. The room's own speaker unless it has stopped answering, then
        another: a playlist deleted from a page whose room's speaker was
        unreachable waited 26 seconds and failed."""
        state = self._c.zone(zone_uuid)
        silent = getattr(self.soap, "is_silent", None)
        quiet = not getattr(state, "online", True) or (silent is not None and silent(state.host))
        if not quiet:
            return state.host
        household = self._c.household_of(zone_uuid)
        return (self._c.any_host(household) if household is not None else None) or state.host

    async def set_time_zone(self, zone_uuid: str, index: int, auto_dst: bool) -> None:
        host = self._household_host(zone_uuid)
        await self.soap.call(host, const.ALARM_CLOCK, "SetTimeZone",
                             {"Index": int(index), "AutoAdjustDst": 1 if auto_dst else 0})

    def time_server_fixed(self, zone_uuid: str) -> bool:
        """Whether this household's clock always follows the Internet.

        An S2 speaker answers ``SetTimeServer`` with an empty server as a
        success and keeps its server all the same (seen 2026-09-30 on 17.x:
        "Set the date and time from the Internet" switched off, and the next
        read had it back on). The S2 apps offer no such switch at all. So S2
        is taken to be fixed, and any other household that is seen to ignore
        the change is remembered as fixed too.
        """
        state = self._c.zone(zone_uuid)
        household = self._c.household_of(zone_uuid)
        learned = household is not None and household.id in self._fixed_time_server
        return learned or getattr(state, "generation", "") == "S2"

    async def set_time_server(self, zone_uuid: str, server: str) -> None:
        """Point the clock at NTP (Sonos' pool by default) or, empty, at nothing."""
        host = self._household_host(zone_uuid)
        await self.soap.call(host, const.ALARM_CLOCK, "SetTimeServer",
                             {"DesiredTimeServer": server})
        if server:
            return
        kept = (await self.soap.call(host, const.ALARM_CLOCK, "GetTimeServer")).args.get("CurrentTimeServer", "")
        household = self._c.household_of(zone_uuid)
        if kept and household is not None:
            self._fixed_time_server.add(household.id)

    #: What ``SetTimeNow`` takes for the time: the firmware's own
    #: ``CurrentLocalTime`` shape, a space between date and time. The ISO
    #: ``T`` is refused (402), as is anything shorter.
    _LOCAL_TIME = re.compile(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$")

    async def set_time_now(self, zone_uuid: str, local_time: str, tz_index: int) -> None:
        """Set the clock by hand: ``YYYY-MM-DD HH:MM:SS`` in the given zone.

        ``TimeZoneForDesiredTime`` is the zone's *rule string* (the
        ``A_ARG_TYPE_TimeZoneInformation`` that ``GetTimeZoneRule`` answers for
        the index), not the index: the index is refused with 402, and an empty
        rule is accepted but reads the time as UTC, which put a household seven
        hours out while this was being worked out (2026-09-14, S1 and S2 both).
        """
        if not self._LOCAL_TIME.match(local_time):
            raise ValueError("the time must be YYYY-MM-DD HH:MM:SS")
        try:
            datetime.strptime(local_time, "%Y-%m-%d %H:%M:%S")
        except ValueError:
            raise ValueError(f"{local_time} is not a real date and time") from None
        host = self._household_host(zone_uuid)
        rule = next((z["rule"] for z in await self.time_zone_table(zone_uuid)
                     if z["index"] == int(tz_index)), "")
        if not rule:
            raise ValueError(f"no time zone at index {tz_index}")
        await self.soap.call(host, const.ALARM_CLOCK, "SetTimeNow",
                             {"DesiredTime": local_time, "TimeZoneForDesiredTime": rule})

    async def set_time_format(self, zone_uuid: str, time_format: str, date_format: str) -> None:
        """``12H``/``24H`` and ``MDY``/``DMY``/``YMD``, as the firmware names them."""
        host = self._household_host(zone_uuid)
        await self.soap.call(host, const.ALARM_CLOCK, "SetFormat",
                             {"DesiredTimeFormat": time_format, "DesiredDateFormat": date_format})

    # -- music library -------------------------------------------------------
    #
    # The Music Library Settings pane: the shared folders the household indexes,
    # the index itself (rebuild now, or nightly), and how compilations are
    # grouped. Shares are children of the ContentDirectory container "S:".

    _DIDL_NS = ('xmlns:dc="http://purl.org/dc/elements/1.1/" '
                'xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/" '
                'xmlns:r="urn:schemas-rinconnetworks-com:metadata-1-0/" '
                'xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"')

    async def library_settings(self, zone_uuid: str) -> dict:
        host = self._c.household_host(zone_uuid)
        shares = await self._c.content.shares(host)
        # This player's own answer, and what any other player of the
        # household has published: only the one doing the work says yes.
        indexing = (await self._c.content.share_index_state(host)).get("IsIndexing") == "1"
        household = self._c.household_of(zone_uuid)
        if household is not None and self._c.household_indexing(household.id):
            indexing = True
        option = (await self.soap.call(host, const.CONTENT_DIRECTORY,
                                       "GetAlbumArtistDisplayOption")).args
        daily = (await self.soap.call(host, const.ALARM_CLOCK,
                                      "GetDailyIndexRefreshTime")).args
        listed = [share_path(s) for s in shares]
        return {
            # `uri` is the browse URI the players answer with
            # (x-rincon-playlist:RINCON_...#S://host/share); `path` is the
            # share as a person wrote it, which is what a folder list should
            # show. The id carries it after "S:", and the title is the same
            # thing when the players kept it.
            "shares": [{"id": s.id, "title": s.title, "uri": s.uri,
                        "path": share_path(s)} for s in shares],
            # Shares the players took but have not listed yet. Reading the
            # list is what settles them, so a polling pane is what notices
            # one land.
            "pending_shares": self._c.settle_pending_shares(
                zone_uuid, listed, indexing, self._c.index_error(zone_uuid)),
            "indexing": indexing,
            # Empty unless the household's last index attempt failed. The
            # players publish it on ContentDirectory as ShareIndexLastError.
            "index_error": self._c.index_error(zone_uuid),
            # WMP groups by album artist, ITUNES by the iTunes compilation flag,
            # NONE leaves compilations split by artist.
            "album_artist_option": option.get("AlbumArtistDisplayOption", ""),
            # "" when no nightly update is scheduled.
            "daily_refresh": daily.get("CurrentDailyIndexRefreshTime", ""),
        }

    @staticmethod
    def share_uri(path: str) -> str:
        """``//host/share``, ``\\\\host\\share`` or ``smb://host/share`` as a Sonos share URI."""
        p = path.strip().replace("\\", "/")
        for prefix in ("x-file-cifs://", "smb://", "cifs://"):
            if p.lower().startswith(prefix):
                p = p[len(prefix):]
        p = p.lstrip("/")
        if "/" not in p:
            raise ValueError("a share path needs a host and a folder, like //nas/music")
        return "x-file-cifs://" + p

    async def add_share(self, zone_uuid: str, path: str,
                        username: str = "", password: str = "",
                        album_artist_option: str = "WMP", variant: str = "") -> dict:
        """Add a shared folder to the household's music library.

        ContentDirectory#CreateObject on "S:" with the DIDL the apps send. The
        shape is the one their own library builds (the template is in
        sclib-csharp.dll in both the S1 and the S2 desktop payloads, read
        2026-09-09): a *container*, and credentials in ``r:usernameX`` and
        ``r:passwordX`` rather than in the URI.

        Sonora used to write them into the resource URI's authority
        (``user:password@host``), which the players ignore -- they then mounted
        the share anonymously, and a server that refuses anonymous logins
        dropped the share a moment later with nothing to say why.

        A share with a password goes over the player's TLS port, which is
        where the desktop app sends it (measured 2026-09-10: the app's add is
        a TLS connection to 1443 and there is no CreateObject on 1400 at all).

        The add is offered to the room in view first, and then to the
        household's other players until one takes it. Not every player can
        necessarily reach the file server: on this household every add sent
        through one player came back ``1,<path>`` -- the players' code for
        could not reach or mount it, the same code a nonexistent host gives --
        while the same folder with the same credentials mounted and indexed
        when the request went through another.

        Indexing starts on its own once a player has mounted it.
        """
        uri = self.share_uri(path)
        household = self._c.household_of(zone_uuid)
        elements = self.share_elements(uri, username, password, variant,
                                       household_id=household.id if household else "")
        # What the log shows is built with a stand-in password, so the real one
        # never reaches a log line.
        redacted = self.share_elements(uri, username, "***" if password else "", variant,
                                       household_id=household.id if household else "")
        hosts = [self._c.zone(zone_uuid).host]
        if household is not None:
            # Bonded satellites are skipped: Sonora has no event subscription
            # to them, so their ShareIndexLastError never arrives and silence
            # from one reads as success. A stereo pair's second speaker once
            # "took" every share the other players refused.
            hosts += [p.host for p in household.players.values()
                      if p.online and p.host and not p.invisible and p.host not in hosts]
        # The apps address the player by UDN as well as by address, and they
        # name themselves with an api key on every call (read off the wire
        # 2026-09-10). The UDN is plain addressing, so Sonora sends it too;
        # the key is Sonora's own name rather than an app's, since the point
        # is to find out whether the firmware wants the header at all.
        udns = {}
        if household is not None:
            udns = {p.host: f"uuid:{uuid}" for uuid, p in household.players.items() if p.host}

        args: dict = {}
        for attempt, host in enumerate(hosts):
            log.info("add share on %s (%s): %s", host,
                     "tls" if password else "plain", redacted)
            self._c.clear_index_error(zone_uuid)
            extra = {"X-Sonos-Api-Key": SONORA_API_KEY}
            if udns.get(host):
                extra["X-SONOS-TARGET-UDN"] = udns[host]
            try:
                # "http" in the variant forces the plain port, to find out
                # whether the firmware treats the two channels differently.
                over_tls = bool(password) and "http" not in variant
                result = await self.soap.call(
                    host, const.CONTENT_DIRECTORY, "CreateObject",
                    {"ContainerID": "S:", "Elements": elements}, secure=over_tls,
                    extra_headers=extra)
            except Exception as exc:
                if not password:
                    raise
                # Older players have no TLS port; the plain one is all they have.
                log.info("add share: TLS refused on %s (%s); using 1400", host, exc)
                try:
                    result = await self.soap.call(
                        host, const.CONTENT_DIRECTORY, "CreateObject",
                        {"ContainerID": "S:", "Elements": elements}, extra_headers=extra)
                except Exception as plain_exc:
                    # A player that reads the login and then cannot mount the
                    # folder says so here rather than through the evented
                    # error: an S1 player answered UPnP 900 to a share on a
                    # server it has no SMBv1 to reach (2026-09-11), and an S2
                    # one answered 907 for a folder that is not there. Both
                    # are this player refusing this share, so treat them as
                    # such and offer it to the next player instead of letting
                    # the whole request fail.
                    refusal = str(plain_exc)
                    log.info("add share: %s would not take it (%s)", host, refusal)
                    continue
            args = dict(result.args)
            log.info("add share answered by %s: %s", host,
                     {k: v for k, v in args.items() if k != "Result"})
            # And then ask the same player to index, which is what the desktop
            # app does: its add is two TLS calls a second apart, the second one
            # small enough to be a bare action with no payload, and its UI goes
            # straight to "Updating Music Library" (measured 2026-09-10).
            # Without it the players take the share and drop it again.
            try:
                await self.soap.call(host, const.CONTENT_DIRECTORY, "RefreshShareIndex",
                                     {"AlbumArtistDisplayOption": album_artist_option},
                                     secure=over_tls)
                log.info("add share: asked %s to index", host)
            except Exception as exc:
                log.info("add share: %s would not start an index (%s)", host, exc)
            refusal = await self._share_refused(zone_uuid, uri)
            if not refusal:
                if attempt:
                    log.info("add share: %s took it", host)
                return {**args, "took": host, "refused": ""}
            log.info("add share: %s could not mount it (%s)", host, refusal)
        return {**args, "took": "", "refused": refusal}

    async def _share_refused(self, zone_uuid: str, uri: str, seconds: float = 8.0) -> str:
        """The players' complaint about this share, if one arrives.

        ContentDirectory publishes ShareIndexLastError as ``<code>,<path>``
        within a few seconds of an add that cannot be mounted; silence for
        that long means a player has taken it and indexing is under way.
        """
        wanted = uri[len("x-file-cifs:"):].rstrip("/").lower()
        deadline = monotonic() + seconds
        while monotonic() < deadline:
            error = self._c.index_error(zone_uuid)
            if error and error.split(",", 1)[-1].rstrip("/").lower() == wanted:
                return error
            await asyncio.sleep(0.5)
        return ""

    #: The share DIDL exactly as the apps build it, read out of their own
    #: native library (libsonos-jni.so arm64, builder at 0xb5a600): the two
    #: spaces between the namespace attributes and the newline before the
    #: closing tag are the app's, and are kept so the request is the one the
    #: players are used to.
    _SHARE_DIDL_OPEN = (
        '<DIDL-Lite  xmlns:dc="http://purl.org/dc/elements/1.1/"'
        '  xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"'
        '  xmlns:r="urn:schemas-rinconnetworks-com:metadata-1-0/"'
        '  xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/">'
        '<container id="" restricted="false">'
    )
    _SHARE_DIDL_CLOSE = "</container>\n</DIDL-Lite>"

    @classmethod
    def share_elements(cls, uri: str, username: str = "", password: str = "",
                       variant: str = "", household_id: str = "") -> str:
        """The CreateObject DIDL for a share, as the apps' own library builds it.

        Three things about it are not what a reading of DIDL would suggest,
        and all three come from the apps' native library (2026-09-10):

        * the share's path is the **title**. There is no ``<res>`` and no
          ``<upnp:class>``: the builder writes ``dc:title`` and the two
          credential elements, and nothing else. Sonora sent a res-based
          container for weeks; the players accepted it, created the object,
          and then would not mount it.
        * the path is written with forward slashes, the app converting any
          backslash as it copies it.
        * the ``X`` on ``usernameX`` and ``passwordX`` means **encrypted**.
          The value is AES-encrypted and then base64'd, in the scheme
          sonos-net discovered and published (see ``credentials.py``): the object the
          builder feeds is an ``RAesEncoder`` (named by its own RTTI at
          vtable 0x123ebd0, reached through the GOT slot at 0x124f3f8), and
          the base64 writer at 0xc46e5c wraps it. ``seal`` is that cipher,
          and a capture of the desktop app renaming a service account
          (2026-09-14) confirmed it byte for byte: the app's own ciphertext
          opens with Sonora's ``secret()``, checksum and all.

        The base64 alphabet is XML-safe, so the encoded values need no
        escaping of their own.
        """
        path = uri[len("x-file-cifs:"):] if uri.startswith("x-file-cifs:") else uri
        path = path.replace("\\", "/")
        # `variant` exists for experiments that try these
        # against a real household because nothing else can tell them apart:
        # the players accept every one of them and then say only "1,<path>".
        # Empty means the app's own shape, which is what Sonora sends.
        # The X means encrypted. `seal` is what the players accept; the other
        # two are the shapes Sonora used to send, kept for those experiments
        # so the difference can still be demonstrated against a real household.
        if "plain" in variant:
            wrap = escape
        elif "b64" in variant:
            wrap = _b64
        else:
            wrap = lambda value: seal(value, household_id)  # noqa: E731
        # "nox" drops the X, on the chance the firmware still reads the
        # cleartext element names the X ones replaced.
        user_tag, pass_tag = (("r:username", "r:password") if "nox" in variant
                              else ("r:usernameX", "r:passwordX"))
        credentials = ""
        if username:
            credentials = (f"<{user_tag}>{wrap(username)}</{user_tag}>"
                           f"<{pass_tag}>{wrap(password)}</{pass_tag}>")
        body = f"<dc:title>{escape(path)}</dc:title>"
        if "res" in variant:
            body += (f"<upnp:class>object.container</upnp:class>"
                     f'<res protocolInfo="x-file-cifs:*:*:*">'
                     f'{escape("x-file-cifs:" + path)}</res>')
        return f"{cls._SHARE_DIDL_OPEN}{body}{credentials}{cls._SHARE_DIDL_CLOSE}"

    async def media_info(self, zone_uuid: str) -> dict:
        """The coordinator's AVTransport#GetMediaInfo: what is loaded (a station,
        playlist or the queue) as ``uri`` and its DIDL ``metadata``."""
        host = self._c.coordinator_of(zone_uuid).host
        result = await self.soap.call(host, const.AV_TRANSPORT, "GetMediaInfo", {"InstanceID": 0})
        return {"uri": result.get("CurrentURI", ""), "metadata": result.get("CurrentURIMetaData", "")}

    async def track_info(self, zone_uuid: str) -> dict:
        """The song the coordinator is on, by AVTransport#GetPositionInfo: its
        address and DIDL, where media_info names the queue it plays from."""
        host = self._c.coordinator_of(zone_uuid).host
        result = await self.soap.call(host, const.AV_TRANSPORT, "GetPositionInfo", {"InstanceID": 0})
        return {"uri": result.get("TrackURI", ""), "metadata": result.get("TrackMetaData", "")}

    async def add_favorite(self, zone_uuid: str, title: str, uri: str, metadata: str,
                           description: str, art: str) -> dict:
        """Add a Sonos Favorite: ContentDirectory#CreateObject on "FV:2" with the
        item the speakers themselves list there (read from a real household on
        2026-09-05): class ``object.itemobject.item.sonos-favorite``, the
        playable URI as its resource, ``r:type`` instantPlay, a description
        such as "Pandora Station", and the source's DIDL in ``r:resMD``."""
        host = self._household_host(zone_uuid)
        metadata = favorite_resmd(uri, metadata)
        # A page names a picture by the address it draws it with, which is
        # Sonora's own around one player's. The speakers are given what they
        # would keep themselves: the path for a picture of their own, or the
        # service's address.
        art = speaker_path(unproxied(art or ""))
        scheme = uri.split(":", 1)[0] if ":" in uri else "x-rincon-playlist"
        # Stations carry a MIME-ish middle part in the apps' entries.
        proto = f"{scheme}:*:audio/{scheme}:*" if scheme == "x-sonosapi-radio" else f"{scheme}:*:*:*"
        elements = (
            f'<DIDL-Lite {self._DIDL_NS}>'
            f'<item id="" parentID="FV:2" restricted="false">'
            f'<dc:title>{escape(title)}</dc:title>'
            f'<upnp:class>object.itemobject.item.sonos-favorite</upnp:class>'
            f'<res protocolInfo="{escape(proto)}">{escape(uri)}</res>'
            + (f'<upnp:albumArtURI>{escape(art)}</upnp:albumArtURI>' if art else '')
            + f'<r:type>instantPlay</r:type>'
            f'<r:description>{escape(description)}</r:description>'
            f'<r:resMD>{escape(metadata)}</r:resMD>'
            f'</item></DIDL-Lite>'
        )
        result = await self.soap.call(host, const.CONTENT_DIRECTORY, "CreateObject",
                                      {"ContainerID": "FV:2", "Elements": elements})
        return dict(result.args)

    async def add_radio_station(self, zone_uuid: str, title: str, url: str,
                                container: str = "R:0/0") -> dict:
        """Add a stream to TuneIn > My Radio Stations: ContentDirectory#CreateObject
        on "R:0/0" with the item the speakers list there (read from a real
        household 2026-09-05: class audioBroadcast, protocolInfo
        x-rincon-mp3radio). A plain http(s) URL becomes x-rincon-mp3radio://.

        ``container`` is "R:0/1" for My Radio Shows, which the speakers keep
        in exactly the same shape: TuneIn hands back a station's current show
        as its own stream item (id p1151215, "Marci Wiser"), so the row the
        apps call "Add to My Radio Shows" writes the show's own
        x-sonosapi-stream URI there (2026-09-07)."""
        host = self._household_host(zone_uuid)
        stream = url.strip()
        # A station already belonging to a music service goes in as it is,
        # with the service's own descriptor: the household's R:0/0 is full of
        # x-sonosapi-stream entries carrying sid=254, which is what the app's
        # "Add to My Radio Stations" writes for the station now playing
        # (2026-09-06). Only a bare URL needs the mp3radio scheme.
        service = stream.split(":", 1)[0] in (
            "x-sonosapi-stream", "x-sonosapi-radio", "x-sonosapi-hls")
        if not service:
            if "://" in stream and not stream.startswith("x-rincon-mp3radio:"):
                stream = "x-rincon-mp3radio://" + stream.split("://", 1)[1]
            elif "://" not in stream:
                stream = "x-rincon-mp3radio://" + stream
        proto = (stream.split(":", 1)[0] if service else "x-rincon-mp3radio")
        desc = ""
        if service:
            sid = re.search(r"[?&]sid=(\d+)", stream)
            if sid:
                stype = (int(sid.group(1)) << 8) | 7
                desc = ('<desc id="cdudn" nameSpace="urn:schemas-rincon'
                        f'networks-com:metadata-1-0/">SA_RINCON{stype}_'
                        f'X_#Svc{stype}-0-Token</desc>')
        elements = (
            f'<DIDL-Lite {self._DIDL_NS}>'
            f'<item id="" parentID="{container}" restricted="false">'
            f'<dc:title>{escape(title)}</dc:title>'
            f'<upnp:class>object.item.audioItem.audioBroadcast</upnp:class>'
            f'<res protocolInfo="{proto}:*:*:*">{escape(stream)}</res>'
            f'{desc}'
            f'</item></DIDL-Lite>'
        )
        result = await self.soap.call(host, const.CONTENT_DIRECTORY, "CreateObject",
                                      {"ContainerID": container, "Elements": elements})
        return dict(result.args)

    async def create_playlist(self, zone_uuid: str, title: str) -> str:
        """An empty Sonos playlist: AVTransport#CreateSavedQueue with no URI
        (verified 2026-09-05; ContentDirectory#CreateObject on SQ: is refused)."""
        target = self._c.coordinator_of(zone_uuid)
        result = await self.soap.call(target.host, const.AV_TRANSPORT, "CreateSavedQueue",
                                      {"InstanceID": 0, "Title": title, "EnqueuedURI": "", "EnqueuedURIMetaData": ""})
        return result.get("AssignedObjectID", "")

    async def add_to_playlist(self, zone_uuid: str, object_id: str, uri: str,
                              metadata: str = "", title: str = "",
                              source_id: str = "") -> int:
        """Append one item to a Sonos playlist (the apps' Add to Sonos Playlist).

        Three things the players insist on, all found by trying them against a
        real playlist on 2026-09-06: the item goes at AddAtIndex, so the
        playlist's current length is read first to append; the container's own
        UpdateID has to be quoted back, or the write is refused with UPnP
        1028; and the row's title, artist and album come from the metadata's
        item id, not its tags (see saved_queue_didl). The fields for that id
        are read from the container the item was browsed in.
        """
        target = self._c.coordinator_of(zone_uuid)
        existing = await self._c.content.browse(target.host, object_id, count=0)
        source = await self._source_item(target.host, source_id, uri)
        if not metadata:
            if source is not None:
                metadata = saved_queue_didl(object_id, source)
            elif title:
                metadata = saved_queue_didl(
                    object_id, DidlItem(id="", parent_id="", restricted=True,
                                        title=title, upnp_class="", uri=uri))
        result = await self.soap.call(
            target.host, const.AV_TRANSPORT, "AddURIToSavedQueue",
            {"InstanceID": 0, "ObjectID": object_id,
             "UpdateID": existing.update_id,
             "EnqueuedURI": uri, "EnqueuedURIMetaData": metadata,
             "AddAtIndex": existing.total})
        return int(result.get("NumTracksAdded") or 0)

    async def remove_from_playlist(self, zone_uuid: str, object_id: str,
                                   index: int) -> None:
        """Drop one track from a Sonos playlist (the apps' Remove Song).

``index`` counts from one, as the queue's own
        removal does. ReorderTracksInSavedQueue is the only saved-queue
        editor the players expose, and moving a track to nowhere deletes it:
        the track list names the position, the new-position list is empty.
        That list counts from zero, unlike the play queue (checked against a
        three-track playlist on 2026-09-06: TrackList 0 took the first).
        """
        target = self._c.coordinator_of(zone_uuid)
        existing = await self._c.content.browse(target.host, object_id, count=0)
        await self.soap.call(
            target.host, const.AV_TRANSPORT, "ReorderTracksInSavedQueue",
            {"InstanceID": 0, "ObjectID": object_id,
             "UpdateID": existing.update_id,
             "TrackList": str(index - 1), "NewPositionList": ""})

    async def replace_playlist(self, zone_uuid: str, object_id: str,
                               entries: list[tuple[str, str]]) -> int:
        """Put these tracks, each an address and its description, in the place
        of what a Sonos playlist holds, as a speaker's SaveQueue does with its
        own queue. How many went in.

        They go in at the end, and what was there is taken out once they all
        have. A speaker that stops answering, or refuses one, partway through
        leaves the playlist as it was.
        """
        target = self._c.coordinator_of(zone_uuid)
        held = (await self._c.content.browse(target.host, object_id, count=0)).total
        added = 0
        try:
            for uri, metadata in entries:
                added += await self.add_to_playlist(zone_uuid, object_id, uri, metadata)
        except Exception:
            try:
                await self._cut_playlist(target.host, object_id, held, None)
            except Exception as exc:                  # noqa: BLE001 - what stopped the save is the error to tell
                log.warning("could not take back a save over %s cut short: %s", object_id, exc)
            raise
        await self._cut_playlist(target.host, object_id, 0, held)
        return added

    async def _cut_playlist(self, host: str, object_id: str, start: int, count: int | None) -> None:
        """Take ``count`` tracks out of a Sonos playlist from ``start``, from
        zero, or all from there on where it is None. The players' editor takes
        a list of places, and a list of none to put them in deletes them."""
        existing = await self._c.content.browse(host, object_id, count=0)
        places = range(start, existing.total if count is None else start + count)
        if not places:
            return
        await self.soap.call(
            host, const.AV_TRANSPORT, "ReorderTracksInSavedQueue",
            {"InstanceID": 0, "ObjectID": object_id,
             "UpdateID": existing.update_id,
             "TrackList": ",".join(str(n) for n in places), "NewPositionList": ""})

    async def move_in_playlist(self, zone_uuid: str, object_id: str,
                               index: int, to: int) -> None:
        """Move one track of a Sonos playlist to another place in it, as the
        apps do when a track is dragged within the playlist's page (the S1
        Windows app, 2026-09-29: The Prize dragged above What Child Is This?
        on "test", and back).

        ``index`` and ``to`` count from one, the new place being where the
        track stands afterwards. The same editor as a removal: the track list
        names the track, the new-position list its place, both from zero.
        """
        if index == to:
            return
        target = self._c.coordinator_of(zone_uuid)
        existing = await self._c.content.browse(target.host, object_id, count=0)
        await self.soap.call(
            target.host, const.AV_TRANSPORT, "ReorderTracksInSavedQueue",
            {"InstanceID": 0, "ObjectID": object_id,
             "UpdateID": existing.update_id,
             "TrackList": str(index - 1), "NewPositionList": str(to - 1)})

    async def _source_item(self, host: str, source_id: str, uri: str):
        """The item as the container it was browsed in reports it.

        Its title, artist, album, and duration are what a saved-queue row
        records, and only the source knows them: a browse of a playlist or
        the queue gives no per-track metadata back to the interface.
        """
        if not source_id or not uri:
            return None
        start = 0
        while True:
            page = await self._c.content.browse(host, source_id, start=start, count=100)
            for item in page.items:
                if item.uri == uri:
                    return item
            start += page.returned or 0
            if not page.has_more or not page.returned:
                return None

    async def rename_object(self, zone_uuid: str, object_id: str, current: str, title: str) -> None:
        """Rename a ContentDirectory object (favorite, playlist) by swapping its dc:title."""
        host = self._household_host(zone_uuid)
        await self.soap.call(host, const.CONTENT_DIRECTORY, "UpdateObject",
                             {"ObjectID": object_id,
                              "CurrentTagValue": f"<dc:title>{escape(current)}</dc:title>",
                              "NewTagValue": f"<dc:title>{escape(title)}</dc:title>"})

    async def destroy_object(self, zone_uuid: str, object_id: str) -> None:
        host = self._household_host(zone_uuid)
        await self.soap.call(host, const.CONTENT_DIRECTORY, "DestroyObject", {"ObjectID": object_id})

    async def rename_favorite(self, zone_uuid: str, object_id: str, current: str, title: str) -> None:
        """Rename a Sonos Favorite: ContentDirectory#UpdateObject swapping its
        dc:title (verified on a real household 2026-09-05)."""
        host = self._household_host(zone_uuid)
        await self.soap.call(host, const.CONTENT_DIRECTORY, "UpdateObject",
                             {"ObjectID": object_id,
                              "CurrentTagValue": f"<dc:title>{escape(current)}</dc:title>",
                              "NewTagValue": f"<dc:title>{escape(title)}</dc:title>"})

    async def remove_favorite(self, zone_uuid: str, object_id: str) -> None:
        host = self._household_host(zone_uuid)
        await self.soap.call(host, const.CONTENT_DIRECTORY, "DestroyObject", {"ObjectID": object_id})

    #: What the speakers will hold in a queue. A station or a live stream is
    #: not one of them: it becomes the transport's own source. Everything else
    #: -- a service track, a library track, an album or playlist container --
    #: goes through the queue, which is what the apps' Play Now does with it.
    NOT_QUEUEABLE = ("x-sonos-htastream:", "x-rincon-stream:", "x-sonosapi-radio:",
                     "x-sonosapi-stream:", "x-rincon-mp3radio:", "hls-radio:",
                     "aac:", "http:", "https:")

    @classmethod
    def _queueable(cls, uri: str) -> bool:
        if not uri or uri.startswith(cls.NOT_QUEUEABLE):
            return False
        # A live HLS stream is a station; Amazon Music's tracks arrive as
        # x-sonosapi-hls-static and do sit in the queue (2026-09-07).
        return not (uri.startswith("x-sonosapi-hls:"))

    async def play_now(self, zone_uuid: str, uri: str, metadata: str = "",
                       kind: str = "", *, at_end: bool = False) -> None:
        """Play a source at once, as the apps' Play Now does.

        Anything the queue can hold -- a track, an album, a playlist -- goes
        into the queue right after what is playing, the transport is pointed
        at the queue and the queue jumps to it. That is the state the app
        produces: a Plex album playing as Song [1/12] became Song [2/13] when
        Play Now was used on a track from another album (2026-09-06). Pointing
        the transport straight at the track instead left the room unable to
        seek within its queue, which is where Sonora's 701 on a double-clicked
        Plex track came from. A station or a live stream
        has no queue to join and becomes the transport's source.

        ``at_end`` puts the item at the end of the queue instead of after
        what is playing, and plays from there.
        """
        target = self._c.coordinator_of(zone_uuid)
        # An audiobook is the exception among containers: Sonos' SMAPI
        # reference has the app hand the book's id to the player rather than
        # queue it, and the player plays the chapters in order and resumes.
        # Queued, the speaker expanded the book into 21 queue entries
        # (Libby by OverDrive, 2026-09-08). Its reference looks like any
        # playlist container, so the kind has to say so.
        if self._queueable(uri) and kind != "audiobook":
            result = await self.add_to_queue(zone_uuid, uri, metadata, next_=not at_end)
            first = int(result.get("FirstTrackNumberEnqueued", "0") or 0)
            # A transport already on the queue is left there. Pointed at it
            # again, the speaker goes back to the queue's first track until
            # the seek below lands, and every page showed that track's name
            # and cover for a moment before the one that was asked for.
            state = self._c.zones.get(target.uuid)
            media = state.transport.media_uri if state is not None else ""
            # A Spotify Connect session left on the room is not one of them:
            # its address reads as a queue (``...#vli``), the seek below was
            # refused with 701, and Play Now did nothing but add to the queue.
            if not (state is not None and state.transport.plays_own_queue):
                await self.soap.call(target.host, const.AV_TRANSPORT, "SetAVTransportURI",
                                     {"InstanceID": 0, "CurrentURI": f"x-rincon-queue:{target.uuid}#0",
                                      "CurrentURIMetaData": ""})
                await self._queue_took_over(target)
            if first:
                await self.soap.call(target.host, const.AV_TRANSPORT, "Seek",
                                     {"InstanceID": 0, "Unit": "TRACK_NR", "Target": str(first)})
        else:
            await self.set_source(zone_uuid, uri, metadata)
        await self.start(zone_uuid)

    async def replace_queue(self, zone_uuid: str, uri: str, metadata: str = "", *,
                            play: bool = True, start_track: int = 1) -> None:
        """The apps' Replace Queue: empty the queue, add the source, play it.

        Seek before Play so starting midway through an album never sounds
        its first track. With ``play`` False, leave the queue there to wait.
        """
        target = self._c.coordinator_of(zone_uuid)
        await self.clear_queue(zone_uuid)
        added = await self.add_to_queue(zone_uuid, uri, metadata)
        await self.soap.call(target.host, const.AV_TRANSPORT, "SetAVTransportURI",
                             {"InstanceID": 0, "CurrentURI": f"x-rincon-queue:{target.uuid}#0",
                              "CurrentURIMetaData": ""})
        await self._queue_took_over(target)
        # A service can hand the player fewer songs than its page listed; a
        # start past the end plays the last one rather than failing the seek.
        try:
            queued = int(added.get("NumTracksAdded") or 0)
        except (TypeError, ValueError):
            queued = 0
        if queued:
            start_track = min(start_track, queued)
        await self.soap.call(target.host, const.AV_TRANSPORT, "Seek",
                             {"InstanceID": 0, "Unit": "TRACK_NR", "Target": str(start_track)})
        if play:
            await self.start(zone_uuid)

    async def remove_share(self, zone_uuid: str, object_id: str) -> None:
        host = self._household_host(zone_uuid)
        await self.soap.call(host, const.CONTENT_DIRECTORY, "DestroyObject",
                             {"ObjectID": object_id})

    async def refresh_share_index(self, zone_uuid: str, album_artist_option: str) -> None:
        """Rebuild the index now; the option is how compilations are grouped."""
        host = self._household_host(zone_uuid)
        await self.soap.call(host, const.CONTENT_DIRECTORY, "RefreshShareIndex",
                             {"AlbumArtistDisplayOption": album_artist_option})

    async def set_daily_index_refresh(self, zone_uuid: str, at: str) -> None:
        """Nightly index update at ``HH:MM:SS``, or none when empty."""
        host = self._household_host(zone_uuid)
        await self.soap.call(host, const.ALARM_CLOCK, "SetDailyIndexRefreshTime",
                             {"DesiredDailyIndexRefreshTime": at})

    async def set_status_light(self, zone_uuid: str, on: bool) -> None:
        state = self._c.zone(zone_uuid)
        await self.soap.call(
            state.host, const.DEVICE_PROPERTIES, "SetLEDState",
            {"DesiredLEDState": "On" if on else "Off"})

    async def set_button_lock(self, zone_uuid: str, locked: bool) -> None:
        state = self._c.zone(zone_uuid)
        await self.soap.call(
            state.host, const.DEVICE_PROPERTIES, "SetButtonLockState",
            {"DesiredButtonLockState": "On" if locked else "Off"})

    async def create_stereo_pair(self, left_uuid: str, right_uuid: str) -> None:
        left = self._c.zone(left_uuid)
        right = self._c.zone(right_uuid)
        await self.soap.call(
            left.host, const.DEVICE_PROPERTIES, "CreateStereoPair",
            {"ChannelMapSet": f"{left.uuid}:LF,LF;{right.uuid}:RF,RF"})

    async def separate_stereo_pair(self, zone_uuid: str) -> None:
        state = self._c.zone(zone_uuid)
        household = self._c.household_of(zone_uuid)
        zone: Zone | None = household.zones.get(zone_uuid) if household else None
        if zone is None or not zone.is_paired:
            raise ValueError(f"{state.name} is not a stereo pair")
        channel_map = zone.players[0].channel_map
        await self.soap.call(
            state.host, const.DEVICE_PROPERTIES, "SeparateStereoPair",
            {"ChannelMapSet": channel_map})

    # -- alarms --------------------------------------------------------------

    async def list_alarms(self, zone_uuid: str) -> str:
        result = await self.soap.call(
            self._c.household_host(zone_uuid), const.ALARM_CLOCK, "ListAlarms")
        return result.get("CurrentAlarmList", "")

    async def _list_alarms_settled(self, zone_uuid: str) -> str:
        """ListAlarms, read again while the speaker is behind the change.

        The list is household state that every speaker serves, and one asked
        straight after another controller's change can still answer with the
        list from before it -- ListAlarms carries the version it is serving,
        and the AlarmClock event that woke the browsers carried the newer
        one. So the version count is compared with the last event's, and the
        read is repeated a few times while it lags (an alarm deleted in the
        Windows app was "sometimes" still listed).
        """
        household = self._c.household_of(zone_uuid)
        wanted = self._c._alarm_version.get(household.id) if household else None
        raw = ""
        for attempt in range(4):
            # Any of the household's players, so the list still opens from a
            # room whose own speaker has stopped answering.
            result = await self.soap.call(
                self._c.household_host(zone_uuid), const.ALARM_CLOCK, "ListAlarms")
            raw = result.get("CurrentAlarmList", "")
            version = str(result.get("CurrentAlarmListVersion", "") or "")
            count = version.rpartition(":")[2]
            if (not wanted or not count.isdigit() or not wanted.isdigit()
                    or int(count) >= int(wanted)):
                break
            await asyncio.sleep(0.35 * (attempt + 1))
        return raw

    #: The attributes ListAlarms reports per alarm, in UpdateAlarm's argument
    #: names; StartTime is what the list calls StartLocalTime.
    _ALARM_FIELDS = ("ID", "StartTime", "Duration", "Recurrence", "Enabled",
                     "RoomUUID", "ProgramURI", "ProgramMetaData", "PlayMode",
                     "Volume", "IncludeLinkedZones")

    async def alarms(self, zone_uuid: str) -> list[dict]:
        """The household's alarms as plain dicts (ListAlarms parsed).

        Through the hardened parser, like every other document a speaker
        hands us: this one was still going through the standard library's,
        which honors entity and DTD declarations.
        """
        raw = await self._list_alarms_settled(zone_uuid)
        out: list[dict] = []
        if not raw:
            return out
        try:
            root = DET.fromstring(raw)
        except Exception:
            return out
        for node in root.iter("Alarm"):
            out.append({k: node.get(k, "") for k in self._ALARM_FIELDS})
        return out

    async def set_alarm_enabled(self, zone_uuid: str, alarm_id: str, enabled: bool) -> None:
        """Turn one alarm on or off, keeping everything else about it.

        UpdateAlarm takes the whole alarm, so the current definition is read
        back and re-sent with only Enabled changed.
        """
        alarm = next((a for a in await self.alarms(zone_uuid) if a["ID"] == str(alarm_id)), None)
        if alarm is None:
            raise KeyError(alarm_id)
        state = self._c.zone(zone_uuid)
        await self.soap.call(state.host, const.ALARM_CLOCK, "UpdateAlarm", {
            "ID": alarm["ID"], "StartLocalTime": alarm["StartTime"],
            "Duration": alarm["Duration"], "Recurrence": alarm["Recurrence"],
            "Enabled": 1 if enabled else 0, "RoomUUID": alarm["RoomUUID"],
            "ProgramURI": alarm["ProgramURI"], "ProgramMetaData": alarm["ProgramMetaData"],
            "PlayMode": alarm["PlayMode"], "Volume": alarm["Volume"],
            "IncludeLinkedZones": alarm["IncludeLinkedZones"]})

    def _alarm_args(self, alarm: dict) -> dict:
        return {"StartLocalTime": alarm["start_time"], "Duration": alarm.get("duration", ""),
                "Recurrence": alarm.get("recurrence", "ONCE"), "Enabled": 1 if alarm.get("enabled", True) else 0,
                "RoomUUID": alarm["room_uuid"], "ProgramURI": alarm.get("program_uri") or const.CHIME_URI,
                "ProgramMetaData": alarm.get("program_metadata", ""),
                "PlayMode": alarm.get("play_mode", "NORMAL"), "Volume": int(alarm.get("volume", 25)),
                "IncludeLinkedZones": 1 if alarm.get("include_linked_zones") else 0}

    async def create_alarm(self, zone_uuid: str, alarm: dict) -> str:
        """AlarmClock#CreateAlarm; returns the new alarm's id."""
        state = self._c.zone(zone_uuid)
        result = await self.soap.call(state.host, const.ALARM_CLOCK, "CreateAlarm", self._alarm_args(alarm))
        return result.get("AssignedID", "")

    async def update_alarm(self, zone_uuid: str, alarm_id: str, alarm: dict) -> None:
        state = self._c.zone(zone_uuid)
        await self.soap.call(state.host, const.ALARM_CLOCK, "UpdateAlarm",
                             {"ID": alarm_id, **self._alarm_args(alarm)})

    async def destroy_alarm(self, zone_uuid: str, alarm_id: str) -> None:
        state = self._c.zone(zone_uuid)
        await self.soap.call(state.host, const.ALARM_CLOCK, "DestroyAlarm",
                             {"ID": alarm_id})


def note_queue_source(state, transport, props: dict) -> None:
    """Keep ``transport.queue_source``: the one album or playlist the queue
    holds, which Save Queue offers as the playlist's name, as the desktop
    apps offer it ("Hamilton (Original Broadway Cast Recording)", "Chill
    Tracks"); a queue added to since is a mix (Windows app, 2026-09-29).

    A container handed to the queue while Sonora watched makes the queue as
    long as it is then, and a queue still that long is that container alone.
    The first report after start-up names only what was enqueued last, not
    whether anything was added after it, so it proves nothing.
    """
    if "EnqueuedTransportURI" in props:
        fresh = props["EnqueuedTransportURI"]
        if state.enqueued_seen and fresh and (fresh != state.enqueued_uri or state.queue_emptied):
            state.enqueued_length = transport.queue_length
            state.queue_emptied = False
        state.enqueued_seen = True
        state.enqueued_uri = fresh
        transport.queue_container, transport.queue_container_sid = _enqueued_container(
            fresh, getattr(state, "enqueued_metadata", "") or "")
    if transport.queue_length == 0:
        state.queue_emptied = True
        state.enqueued_length = -1
    transport.queue_source = (transport.container_title
                              if state.enqueued_length > 0 and transport.queue_length == state.enqueued_length
                              else "")


def _enqueued_container(uri: str, metadata: str) -> tuple[str, int | None]:
    """The list the queue was last filled from, as the web client reopens it
    from the bar's words: a library object (``A:TRACKS``, off an
    ``x-rincon-playlist:...#A:TRACKS``) with no service, or a service's own
    container id (``spotify:playlist:7mSU...``, the DIDL id of an
    ``x-rincon-cpcontainer:`` less its eight-digit prefix) with its ``sid``.
    A track played off a Spotify playlist reopens the playlist, not the
    track's album (play.sonos.com, 2026-09-30)."""
    import html as _html
    from urllib.parse import unquote
    if uri.startswith("x-rincon-playlist:") and "#" in uri:
        return uri.split("#", 1)[1], None
    if uri.startswith("x-rincon-cpcontainer:"):
        sid = re.search(r"[?&]sid=(\d+)", uri)
        found = re.search(r'<(?:item|container)\b[^>]*\bid="([^"]+)"', _html.unescape(metadata or ""))
        if found and sid:
            raw = unquote(found.group(1))
            return (raw[8:] if re.match(r"^[0-9a-fA-F]{8}", raw) else raw), int(sid.group(1))
    return "", None
