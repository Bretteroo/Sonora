"""UPnP eventing (GENA) against ZonePlayers.

Sonos pushes state changes to subscribers rather than expecting a controller to
poll, which is how the official apps stay in step with the hardware. A
subscription is an HTTP ``SUBSCRIBE`` naming a callback URL on this machine;
the speaker then sends ``NOTIFY`` requests to it until the subscription lapses,
so a controller must renew before the timeout or go deaf.

Two payload shapes turn up. Most renderer services wrap everything in a single
``LastChange`` property holding an escaped XML document. Topology and queue
services instead send their properties directly. Both are normalized here into
flat dictionaries.
"""

from __future__ import annotations

import asyncio
from time import monotonic, time
import ipaddress
import logging
import re
import secrets
import socket
import struct
from collections import defaultdict, deque
from contextlib import contextmanager, suppress
from dataclasses import dataclass, field
from html import unescape
from pathlib import Path
from typing import Awaitable, Callable, Iterator

import aiohttp
from aiohttp import web
from defusedxml import ElementTree as DET

from .const import SONOS_PORT, Service

log = logging.getLogger(__name__)


def _why(exc: BaseException) -> str:
    """A reason worth printing.

    Several of the errors a speaker's silence raises carry no message at all:
    aiohttp's ServerDisconnectedError and asyncio's TimeoutError both stringify
    to nothing, so the log read "SUBSCRIBE 192.168.0.104 AVTransport failed: "
    and stopped, which says less than nothing. The class
    name is the least that identifies what happened.
    """
    return str(exc) or exc.__class__.__name__


#: Volume and mute, which are handled in a line of their own beside the
#: player's other events. Handling them asks the player nothing, while a change
#: of what plays asks it several things, 12.8 s of them on one slow player, and
#: a room unmuted by its Play stayed muted on the screen behind that.
_SOUND = frozenset({"RenderingControl", "GroupRenderingControl"})

#: Requested subscription lifetime, and the share of it waited before each
#: renewal: an hour, renewed every half hour, as the S1 Windows app does
#: (captured 2026-11-07: TIMEOUT Second-3600 on every SUBSCRIBE, renewals 30
#: minutes apart). Renewing halfway leaves a failed renewal half an hour to
#: be noticed and replaced before the speaker lets the subscription go.
#: Sonos honors the request but may shorten it, so the timeout granted is
#: read back from the response.
SUBSCRIPTION_SECONDS = 3600
#: How long the handlers of one event may take before it is logged as slow.
SLOW_HANDLING = 2.0
RENEW_AT = 0.5


@dataclass(slots=True)
class Event:
    """A normalized state change from one service on one player."""

    host: str
    service: str
    properties: dict[str, str] = field(default_factory=dict)
    #: Per-channel values, for services that report volume per channel.
    channels: dict[str, dict[str, str]] = field(default_factory=dict)
    seq: int = 0


EventHandler = Callable[[Event], Awaitable[None] | None]


@dataclass(slots=True)
class _Subscription:
    host: str
    service: Service
    sid: str
    timeout: int
    task: asyncio.Task | None = None


def on_own_link(host: str, route_table: Path = Path("/proc/net/route")) -> bool:
    """Whether ``host`` is on a network this machine is directly attached to.

    Read from the kernel's routing table. Where there is none to read (not
    Linux), the answer is yes, which keeps the plain choice of address.
    """
    try:
        rows = route_table.read_text().splitlines()[1:]
        target = struct.unpack("!I", socket.inet_aton(host))[0]
    except (OSError, ValueError):
        return True
    for row in rows:
        cols = row.split()
        if len(cols) < 8:
            continue
        try:
            # The table prints each address as the host-order hex of its
            # network-order bytes.
            dest, gateway, mask = (socket.ntohl(int(c, 16)) for c in (cols[1], cols[2], cols[7]))
        except ValueError:
            continue
        if gateway == 0 and mask and target & mask == dest:
            return True
    return False


#: The route before the first check, so that check is never a change.
_UNCHECKED = object()


def local_ip_for(host: str) -> str:
    """Which of our addresses a speaker will be able to reach us on.

    Opening a UDP socket toward the target makes the kernel pick the right
    source address, which matters on a machine with several interfaces.
    """
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.connect((host, SONOS_PORT))
        return sock.getsockname()[0]
    finally:
        sock.close()


class EventListener:
    """Runs the NOTIFY callback server and manages subscriptions."""

    def __init__(self, session: aiohttp.ClientSession, *, port: int = 0) -> None:
        # SUBSCRIBE, renewals and UNSUBSCRIBE go out on connections of their
        # own that are never kept for reuse. On the shared session a pooled
        # keep-alive connection to a Connect went dead without a
        # word, and every subscription to it then waited out its 8 s timeout
        # -- all day, retried every few minutes -- while a fresh connection
        # answered in 10 ms. Sonora never heard the Connect's
        # changes and showed it idle at volume 0 when it was paused at 26.
        # Subscriptions are rare, so a new connection each costs nothing.
        self._shared_session = session
        self._session = session
        self._own_session: aiohttp.ClientSession | None = None
        self._port = port
        self._runner: web.AppRunner | None = None
        self._subs: dict[tuple[str, str], _Subscription] = {}
        #: Every subscription asked for and not since given up, live or not.
        #: One that failed (a speaker unreachable for a moment, or the whole
        #: network down while a router updated) is taken out again by the
        #: sweep in _watch_callback; without it a speaker that missed one
        #: try was never heard from again until Sonora restarted.
        self._wanted: dict[tuple[str, str], Service] = {}
        #: This machine's address toward the speakers at the last check, or
        #: None while there was no route to them at all.
        self._route: str | None | object = _UNCHECKED
        #: How far the time of day was ahead of the clock that waits go by,
        #: at the last check; see _slept.
        self._ahead = time() - monotonic()
        #: Players that have stopped taking subscriptions, and when that was
        #: last a warning, so a slow player is reported once rather than once
        #: per service per try (see _failed).
        self._failing: dict[str, float] = {}
        self._handlers: dict[str, list[EventHandler]] = defaultdict(list)
        self._any_handlers: list[EventHandler] = []
        #: Events taken in and not yet handled, per player, in the order it
        #: sent them, and the task working through each player's. Its volume
        #: and mute are kept apart (see _SOUND).
        self._inbox: dict[str, deque[Event]] = {}
        self._draining: dict[str, asyncio.Task] = {}
        self.bound_port: int | None = None
        self._callback_ip: str | None = None
        self._callback_lock = asyncio.Lock()
        self._watch: asyncio.Task | None = None
        self._network_watch: asyncio.Task | None = None
        #: How much is under way that a round of subscriptions waits for, and
        #: what says that nothing is; see going_first.
        self._first = 0
        self._none_first = asyncio.Event()
        self._none_first.set()
        #: Answered at /whoami by this listener alone; see _find_own_address.
        self._token = secrets.token_hex(16)

    # -- lifecycle -----------------------------------------------------------

    async def start(self) -> None:
        if self._own_session is None:
            self._own_session = aiohttp.ClientSession(
                connector=aiohttp.TCPConnector(force_close=True))
            self._session = self._own_session
        app = web.Application()
        app.router.add_route("NOTIFY", "/notify/{host}/{service}", self._on_notify)
        app.router.add_get("/whoami", self._on_whoami)
        self._runner = web.AppRunner(app, access_log=None)
        await self._runner.setup()
        site = web.TCPSite(self._runner, "0.0.0.0", self._port)
        try:
            await site.start()
        except OSError as exc:
            if not self._port:
                raise
            # Something else has the port. Any port works on an open
            # network; behind a firewall the speakers' updates stop until
            # the rule names the new one, so it is said loudly.
            log.warning("event port %s is in use (%s); listening on a free port "
                        "instead, which a firewall may block (set SONORA_EVENT_PORT)",
                        self._port, exc)
            site = web.TCPSite(self._runner, "0.0.0.0", 0)
            await site.start()
        # Ask the socket what it actually got, since port 0 means "any".
        sockets = list(site._server.sockets or [])  # type: ignore[attr-defined]
        self.bound_port = sockets[0].getsockname()[1] if sockets else self._port
        log.info("event listener on port %s", self.bound_port)
        self._watch = asyncio.create_task(self._watch_callback(), name="callback-watch")
        self._network_watch = asyncio.create_task(self._watch_network(), name="network-watch")

    async def stop(self) -> None:
        for task in list(self._draining.values()):
            task.cancel()
        self._draining.clear()
        self._inbox.clear()
        if self._watch is not None:
            self._watch.cancel()
            self._watch = None
        if self._network_watch is not None:
            self._network_watch.cancel()
            self._network_watch = None
        await asyncio.gather(
            *(self.unsubscribe(host, name) for host, name in list(self._subs)),
            return_exceptions=True,
        )
        if self._runner is not None:
            await self._runner.cleanup()
            self._runner = None
        if self._own_session is not None:
            await self._own_session.close()
            self._own_session = None
            self._session = self._shared_session

    async def __aenter__(self) -> "EventListener":
        await self.start()
        return self

    async def __aexit__(self, *exc_info) -> None:
        await self.stop()

    # -- handlers ------------------------------------------------------------

    def on(self, service_name: str | None, handler: EventHandler) -> None:
        """Register a handler for one service, or for every service if ``None``."""
        if service_name is None:
            self._any_handlers.append(handler)
        else:
            self._handlers[service_name].append(handler)

    # -- subscriptions -------------------------------------------------------

    #: How long each address is given on each try, and how many are asked at
    #: once. The address that forwards here answers in milliseconds, so the
    #: first try is short and only addresses that never answer pay for it;
    #: the later, longer ones are for a port the VM has only just started
    #: forwarding. Docker Desktop relays every connection through the Mac,
    #: and 254 at once under one short deadline came back with nothing.
    SWEEP_TIMEOUTS_S = (0.5, 1.5)
    SWEEP_AT_ONCE = 64

    async def _on_whoami(self, request: web.Request) -> web.Response:
        return web.Response(text=self._token)

    async def _callback_address(self, host: str) -> str:
        """The address to give speakers for their NOTIFYs.

        Normally the kernel's own choice toward the speaker. When that address
        is not on the speaker's network, Sonora is behind a NAT the speakers
        cannot reach into (a container in Docker Desktop's VM on a Mac sees
        only the VM's addresses), and the address they can reach is the
        host's, found by _find_own_address.
        """
        local = local_ip_for(host)
        if on_own_link(host):
            return local
        for each in self.SWEEP_TIMEOUTS_S:
            found = await self._find_own_address(host, each)
            if found:
                log.info("speakers are not on this machine's network; NOTIFYs go to %s, "
                         "which forwards to this listener", found)
                return found
        log.warning("speakers are not on this machine's network and no address "
                    "near them forwards here; NOTIFYs go to %s, which they may not reach",
                    local)
        return local

    async def _find_own_address(self, host: str, each: float = 1.5) -> str | None:
        """An address on ``host``'s /24 that reaches this listener, if any.

        Each one is asked for /whoami on the event port; only a host that
        forwards that port here can answer with this listener's token.
        """
        network = ipaddress.ip_network(f"{host}/24", strict=False)
        limit = asyncio.Semaphore(self.SWEEP_AT_ONCE)

        async def ask(ip: str) -> str | None:
            async with limit:
                try:
                    async with self._session.get(
                        f"http://{ip}:{self.bound_port}/whoami",
                        timeout=aiohttp.ClientTimeout(total=each),
                    ) as resp:
                        return ip if resp.status == 200 and await resp.text() == self._token else None
                except Exception:
                    return None

        tasks = [asyncio.create_task(ask(str(ip))) for ip in network.hosts()]
        try:
            for done in asyncio.as_completed(tasks):
                if found := await done:
                    return found
        finally:
            for task in tasks:
                task.cancel()
        return None

    # -- keeping the callback address true ----------------------------------

    #: How often the address given to the speakers is checked, and how long
    #: it is given to answer.
    CALLBACK_CHECK_S = 60.0
    CALLBACK_ANSWER_S = 2.0

    async def _reaches_us(self, ip: str) -> bool:
        """Whether ``ip`` on the event port still answers as this listener."""
        try:
            async with self._session.get(
                f"http://{ip}:{self.bound_port}/whoami",
                timeout=aiohttp.ClientTimeout(total=self.CALLBACK_ANSWER_S),
            ) as resp:
                return resp.status == 200 and await resp.text() == self._token
        except Exception:
            return False

    async def _check_callback(self, host: str) -> bool:
        """Whether the address the speakers were given still reaches this
        listener; if it does not, find the one that does and move every
        subscription to it. True when they were moved.

        The address is found once, from the first speaker subscribed to. A
        machine's own address can change while Sonora runs (a laptop's lease
        renewed, a wake from sleep, another Wi-Fi network), and then every
        speaker went on sending its changes to the old one, which nothing
        answered: they dropped the subscriptions, the renewals were refused,
        each was taken out again with the same dead address, and Sonora showed
        what was playing when it started, for days. A new address is used only
        once it answers too, so a check that fails for a moment moves nothing.
        """
        async with self._callback_lock:
            old = self._callback_ip
            if old is None or await self._reaches_us(old):
                return False
            new = await self._callback_address(host)
            if new == old or not await self._reaches_us(new):
                log.info("the address the speakers send changes to (%s) no longer reaches "
                         "Sonora, and no other address does yet", old)
                return False
            self._callback_ip = new
            log.warning("this machine's address changed: speakers sent their changes to %s, "
                        "which no longer reaches Sonora; moving every subscription to %s", old, new)
            # Under the lock, so a renewal refused meanwhile waits for the move
            # and finds its subscription already taken out again.
            await self._move_all()
        return True

    async def _move_all(self) -> None:
        """Take every subscription out again, so it names the address now in
        use; a renewal keeps the address a subscription was taken out with."""
        subs = list(self._subs.values())
        for sub in subs:
            if sub.task is not None:
                sub.task.cancel()
        limit = asyncio.Semaphore(16)
        until = monotonic() + self.GIVE_WAY_S

        async def move(sub: _Subscription) -> None:
            async with limit:
                await self._give_way(until)
                url = f"http://{sub.host}:{SONOS_PORT}{sub.service.event}"
                try:
                    async with self._session.request(
                        "UNSUBSCRIBE", url, headers={"SID": sub.sid},
                        timeout=aiohttp.ClientTimeout(total=5),
                    ):
                        pass
                except Exception:
                    pass  # the speaker lets it lapse anyway
                key = (sub.host, sub.service.name)
                if not await self.subscribe(sub.host, sub.service) and self._subs.get(key) is sub:
                    # Nothing renews it any more: left for the sweep to take
                    # out again.
                    del self._subs[key]

        await asyncio.gather(*(move(sub) for sub in subs), return_exceptions=True)

    #: How long a round of subscriptions waits, all in all, for what goes
    #: first.
    GIVE_WAY_S = 5.0

    @contextmanager
    def going_first(self) -> Iterator[None]:
        """Around what a client is waiting for: no more of a round of
        subscriptions is begun meanwhile.

        A round has a few hundred requests and events in it. On a slow
        processor that is 5 to 6 s with no time for anything else, and it
        comes just as the network is back, when a client asks how its room
        stands: that took 0.2 s before the round, and 2.5 to 4 s or more
        within it.
        """
        self._first += 1
        self._none_first.clear()
        try:
            yield
        finally:
            self._first -= 1
            if not self._first:
                self._none_first.set()

    async def _give_way(self, until: float) -> None:
        """Wait for what goes first, though not past ``until``."""
        if self._first:
            with suppress(TimeoutError):
                async with asyncio.timeout(until - monotonic()):
                    await self._none_first.wait()

    async def _watch_callback(self) -> None:
        """Check the address now and then, so a change is caught before the
        speakers give up on it."""
        while True:
            try:
                await asyncio.sleep(self.CALLBACK_CHECK_S)
                host = next((sub.host for sub in self._subs.values()),
                            next((h for h, _ in self._wanted), None))
                if host is not None:
                    await self._check_callback(host)
            except asyncio.CancelledError:
                return
            except Exception as exc:
                log.info("callback address check failed: %s", _why(exc))
            try:
                await self._restore_missing()
            except asyncio.CancelledError:
                return
            except Exception as exc:
                log.info("restoring subscriptions failed: %s", _why(exc))

    #: How often the route toward the speakers is looked at, and how often
    #: while there is none or a round of subscriptions is due. It is a local
    #: lookup with nothing sent, so it can be frequent: the S1 Windows app took
    #: out its subscriptions again about 2 s after its network came back
    #: (measured 2026-11-07, two outages of 20 s and 2 min).
    NETWORK_CHECK_S = 5.0
    NETWORK_BACK_S = 1.0
    #: How far the time of day must have gone ahead between two checks for
    #: this machine to be taken to have been asleep. What keeps a clock right
    #: moves it by far less.
    ASLEEP_S = 5.0

    async def _watch_network(self) -> None:
        """Take out every subscription again when the network changes, or
        when this machine has been asleep."""
        why = ""
        while True:
            try:
                await asyncio.sleep(self.NETWORK_BACK_S if why or self._route is None else self.NETWORK_CHECK_S)
                slept, news = self._slept(), ""
                if slept > self.ASLEEP_S:
                    news = f"the clock went {slept:.0f} s ahead, as after a sleep"
                host = next((sub.host for sub in self._subs.values()),
                            next((h for h, _ in self._wanted), None))
                if host is None:
                    continue
                if self._network_changed(host):
                    news = "network changed"
                why = news or why
                # Seen to at the next check, so that what a client asks as
                # soon as the network is back comes before it, and kept for
                # later where there is no route: a machine that has just woken
                # is often not back on its network yet.
                if news or not why or self._route is None:
                    continue
                # The network went away and came back, this machine moved to
                # another one, or it slept: whatever the speakers held for us
                # may be gone, so every subscription is taken out again, as
                # the S1 apps do ("network changed, re-subscribing to UPnP
                # services"). The first event of each carries the state as it
                # stands.
                if not await self._check_callback(host):
                    log.info("%s; taking out every subscription again", why)
                    async with self._callback_lock:
                        await self._move_all()
                why = ""
                await self._restore_missing()
            except asyncio.CancelledError:
                return
            except Exception as exc:
                log.info("re-subscribing after a network change failed: %s", _why(exc))

    def _slept(self) -> float:
        """How many seconds this machine has been asleep since the last
        check, near 0 where it has not.

        The clock that waits go by stands still meanwhile, on Linux and on a
        Mac: a renewal half an hour away comes after half an hour awake,
        while the speakers let the subscription go after an hour on the wall
        clock. They keep trying for some minutes to send what this machine
        missed, but say nothing of what changes once the subscription has run
        out, so a laptop opened for a few minutes at a time could go on
        showing what was playing when it was closed. The time of day does go
        on, so it is what gives a sleep away. In a virtual machine held while
        its computer sleeps (Docker Desktop's) it does so once the clock
        there is put right, about half a minute later. A clock set ahead for
        another reason looks the same, and costs one round of subscriptions.
        """
        ahead = time() - monotonic()
        before, self._ahead = self._ahead, ahead
        return ahead - before

    def _network_changed(self, host: str) -> bool:
        """Whether the route toward the speakers changed since the last
        check: back after none at all (a router restarting for an update),
        or out through another address. False while there is none."""
        try:
            route: str | None = local_ip_for(host)
        except OSError:
            route = None
        before, self._route = self._route, route
        if route is None or before is _UNCHECKED:
            return False
        return before != route

    async def _restore_missing(self) -> None:
        """Take out again every wanted subscription that is not live."""
        await self._give_way(monotonic() + self.GIVE_WAY_S)
        missing: dict[str, list[Service]] = defaultdict(list)
        for (host, name), service in list(self._wanted.items()):
            if (host, name) not in self._subs:
                missing[host].append(service)
        if not missing:
            return
        log.info("taking out %d lapsed subscription(s) again on %s",
                 sum(len(v) for v in missing.values()), ", ".join(sorted(missing)))
        await asyncio.gather(*(self.subscribe_many(host, tuple(services))
                               for host, services in missing.items()),
                             return_exceptions=True)

    def retain(self, hosts: set[str]) -> None:
        """Stop wanting subscriptions to players not in ``hosts``: one that
        left the household, or went offline, is not retried every minute."""
        for key in [k for k in self._wanted if k[0] not in hosts]:
            del self._wanted[key]

    async def subscribe(self, host: str, service: Service, *, why: list | None = None) -> bool:
        """Subscribe to one service on one player, and keep it renewed.

        With ``why`` given (subscribe_many does), a failure is recorded there
        for one line about the player instead of being logged on its own.
        """
        if self.bound_port is None:
            raise RuntimeError("start() the listener before subscribing")
        self._wanted[(host, service.name)] = service
        if self._callback_ip is None:
            async with self._callback_lock:
                if self._callback_ip is None:
                    self._callback_ip = await self._callback_address(host)

        callback = (f"<http://{self._callback_ip}:{self.bound_port}"
                    f"/notify/{host}/{service.name}>")
        url = f"http://{host}:{SONOS_PORT}{service.event}"
        headers = {
            "CALLBACK": callback,
            "NT": "upnp:event",
            "TIMEOUT": f"Second-{SUBSCRIPTION_SECONDS}",
        }
        try:
            async with self._session.request(
                "SUBSCRIBE", url, headers=headers,
                timeout=aiohttp.ClientTimeout(total=8),
            ) as resp:
                if resp.status != 200:
                    if why is not None:
                        why.append((service.name, f"HTTP {resp.status}"))
                    else:
                        self._failed(host, "SUBSCRIBE %s %s -> HTTP %s",
                                     host, service.name, resp.status)
                    return False
                sid = resp.headers.get("SID", "")
                timeout = _parse_timeout(resp.headers.get("TIMEOUT", ""))
        except Exception as exc:
            if why is not None:
                why.append((service.name, _why(exc)))
            else:
                self._failed(host, "SUBSCRIBE %s %s failed: %s", host, service.name, _why(exc))
            return False

        if not sid:
            return False
        sub = _Subscription(host=host, service=service, sid=sid, timeout=timeout)
        key = (host, service.name)
        old = self._subs.get(key)
        if old is not None and old.task is not None:
            old.task.cancel()
        self._subs[key] = sub
        sub.task = asyncio.create_task(
            self._renew_loop(sub), name=f"renew:{host}:{service.name}")
        log.debug("subscribed %s %s sid=%s timeout=%ss",
                  host, service.name, sid, timeout)
        return True

    async def subscribe_many(
        self, host: str, services: tuple[Service, ...]
    ) -> dict[str, bool]:
        failures: list[tuple[str, str]] = []
        results = await asyncio.gather(
            *(self.subscribe(host, s, why=failures) for s in services),
            return_exceptions=True,
        )
        # One line for the player: which services failed and why. A player
        # that answers slowly (a Connect on a weak link) failed all nine at
        # each try, nine warnings a time.
        if failures:
            reasons = sorted({reason for _, reason in failures})
            names = ", ".join(name for name, _ in failures)
            self._failed(host, "SUBSCRIBE %s failed for %d of %d services (%s): %s",
                         host, len(failures), len(services), names, "; ".join(reasons))
        else:
            self._failing.pop(host, None)
        return {
            s.name: (r is True)
            for s, r in zip(services, results)
        }

    #: How long a player that keeps failing stays quiet before it is a
    #: warning again.
    QUIET_S = 3600.0

    def _failed(self, host: str, message: str, *args) -> None:
        """Log a player's failed subscription: a warning the first time, and
        only a note while it goes on failing, whatever the reason this time.

        A speaker on a weak wireless link timed out one try, refused the
        connection the next, and failed the renewals one service at a time,
        and each of those had been a fresh warning: 98 of the error log's 100
        entries in a day were one speaker, and pushed out everything else. It
        is a warning again once every subscription to it has succeeded, or
        after an hour of failing.
        """
        now = monotonic()
        warned = self._failing.get(host)
        if warned is not None and now - warned < self.QUIET_S:
            log.info(message, *args)
            return
        self._failing[host] = now
        log.warning(message, *args)

    async def unsubscribe(self, host: str, service_name: str) -> None:
        self._wanted.pop((host, service_name), None)
        sub = self._subs.pop((host, service_name), None)
        if sub is None:
            return
        if sub.task is not None:
            sub.task.cancel()
        url = f"http://{host}:{SONOS_PORT}{sub.service.event}"
        try:
            async with self._session.request(
                "UNSUBSCRIBE", url, headers={"SID": sub.sid},
                timeout=aiohttp.ClientTimeout(total=5),
            ):
                pass
        except Exception:
            pass  # the speaker will time us out anyway

    async def _renew_loop(self, sub: _Subscription) -> None:
        url = f"http://{sub.host}:{SONOS_PORT}{sub.service.event}"
        while True:
            delay = max(30, sub.timeout * RENEW_AT)
            try:
                await asyncio.sleep(delay)
            except asyncio.CancelledError:
                return
            try:
                async with self._session.request(
                    "SUBSCRIBE", url,
                    headers={"SID": sub.sid,
                             "TIMEOUT": f"Second-{SUBSCRIPTION_SECONDS}"},
                    timeout=aiohttp.ClientTimeout(total=8),
                ) as resp:
                    if resp.status == 200:
                        sub.timeout = _parse_timeout(
                            resp.headers.get("TIMEOUT", ""))
                        continue
                    if resp.status == 410:
                        # Gone: the player is going away (the S1 apps stop
                        # renewing then too). Not taken out again at once;
                        # the sweep does if it is still wanted and answers.
                        log.info("renewal for %s %s answered 410 Gone; left to the sweep",
                                 sub.host, sub.service.name)
                        if self._subs.get((sub.host, sub.service.name)) is sub:
                            del self._subs[(sub.host, sub.service.name)]
                        return
                    log.info("renewal for %s %s rejected (HTTP %s), resubscribing",
                             sub.host, sub.service.name, resp.status)
            except Exception as exc:
                log.info("renewal for %s %s failed (%s), resubscribing",
                         sub.host, sub.service.name, _why(exc))
            # A rejected renewal means the speaker forgot us: after a reboot,
            # or because the changes it sent could not reach the address it was
            # given. That address is checked first; if it has moved, every
            # subscription moves with it, this one included.
            asyncio.create_task(self._resubscribe(sub))
            return

    async def _resubscribe(self, sub: _Subscription) -> None:
        key = (sub.host, sub.service.name)
        try:
            await self._check_callback(sub.host)
        except Exception as exc:  # the network itself down: try anyway
            log.info("callback address check failed: %s", _why(exc))
        if self._subs.get(key, sub) is not sub:
            return  # already taken out again, by a move to a new address
        if not await self.subscribe(sub.host, sub.service) and self._subs.get(key) is sub:
            # Lapsed: left for the sweep to take out again.
            del self._subs[key]

    # -- inbound NOTIFY ------------------------------------------------------

    async def _on_notify(self, request: web.Request) -> web.Response:
        host = request.match_info["host"]
        service = request.match_info["service"]
        # A player that hangs up in the middle of its own NOTIFY is not a
        # fault worth a traceback: it happens when one reboots, drops off the
        # air or is power-cycled with an event half sent, and aiohttp's own
        # handler prints the whole stack for it (one speaker did it fifteen
        # times in a day). The event is simply lost; the
        # next one arrives with the state anyway.
        try:
            body = await request.text()
        except (OSError, asyncio.IncompleteReadError, asyncio.TimeoutError) as exc:
            log.info("NOTIFY from %s %s cut short: %s", host, service, _why(exc))
            return web.Response(status=200)
        seq = int(request.headers.get("SEQ", 0) or 0)
        try:
            event = parse_notify(host, service, body, seq)
        except Exception as exc:
            log.warning("unparseable NOTIFY from %s %s: %s", host, service, exc)
            return web.Response(status=200)

        # Answered at once, and handled after. A player sends its events one
        # at a time, to one subscriber after another, and waits for each to
        # answer before the next: while an event of its was being handled
        # here (calls back to the player, a service asked about the new
        # station) every event it had for anyone waited, Sonora's own next
        # ones included. In a spell when that handling had slowed, a Sonos
        # Radio station chosen on an S2 player showed here 12 to 57 seconds
        # after it was playing, and the players' events reached every
        # subscriber late.
        self._take_in(event)
        return web.Response(status=200)

    def _take_in(self, event: Event) -> None:
        """Queue an event for handling, after the earlier ones in its line."""
        line = f"{event.host} sound" if event.service in _SOUND else event.host
        self._inbox.setdefault(line, deque()).append(event)
        if line not in self._draining:
            self._draining[line] = asyncio.create_task(
                self._drain(line), name=f"events {line}")

    async def _drain(self, line: str) -> None:
        """Handle a line's events in the order the player sent them, one at a
        time, as its own waiting used to keep them."""
        inbox = self._inbox.get(line)
        try:
            while inbox:
                await self._handle(inbox.popleft())
        finally:
            self._draining.pop(line, None)
            if not inbox:
                self._inbox.pop(line, None)

    async def _handle(self, event: Event) -> None:
        began = monotonic()
        for handler in (*self._handlers.get(event.service, ()), *self._any_handlers):
            try:
                result = handler(event)
                if asyncio.iscoroutine(result):
                    await result
            except Exception:
                log.exception("event handler failed for %s %s", event.host, event.service)
        took = monotonic() - began
        if took > SLOW_HANDLING:
            log.info("handling %s %s took %.1f s", event.host, event.service, took)


def _parse_timeout(header: str) -> int:
    if header.lower().startswith("second-"):
        try:
            return int(header.split("-", 1)[1])
        except ValueError:
            pass
    return SUBSCRIPTION_SECONDS


def parse_notify(host: str, service: str, body: str, seq: int = 0) -> Event:
    """Normalize a GENA NOTIFY body into an ``Event``."""
    event = Event(host=host, service=service, seq=seq)
    root = _lenient_fromstring(body)

    for prop in root.iter():
        tag = _localname(prop.tag)
        if tag not in ("property",):
            continue
        for child in prop:
            name = _localname(child.tag)
            if name == "LastChange":
                # Normally escaped text. Handle the element form too rather
                # than silently recording an empty property.
                if (child.text or "").strip():
                    _merge_last_change(event, child.text)
                elif len(child):
                    for node in child:
                        _merge_instance(event, node)
                continue
            event.properties[name] = child.text or ""
    return event


def _merge_last_change(event: Event, payload: str) -> None:
    """Unpack the document that renderer services hide state inside.

    The XML parser has already decoded one layer of escaping by the time the
    text reaches us, so decoding again would eat the escaping on the track
    metadata nested inside and corrupt it. Only decode when the payload has
    genuinely arrived still escaped.
    """
    text = payload.strip()
    if not text.startswith("<"):
        text = unescape(text)
    inner = _lenient_fromstring(text)
    for instance in inner:
        _merge_instance(event, instance)


def _merge_instance(event: Event, instance) -> None:
    """Flatten one ``InstanceID`` or ``QueueID`` block into the event."""
    if _localname(instance.tag) not in ("InstanceID", "QueueID"):
        return
    for node in instance:
        name = _localname(node.tag)
        value = node.get("val")
        if value is None:
            continue
        channel = node.get("channel")
        if channel:
            event.channels.setdefault(channel, {})[name] = value
            # Master is the value a controller shows, so promote it.
            if channel == "Master":
                event.properties[name] = value
        else:
            event.properties[name] = value


def _lenient_fromstring(text: str):
    """Parse XML that a speaker may have emitted slightly wrong.

    Sonos does not always escape ampersands inside track titles and stream
    descriptions, which is fatal to a strict parser. Rather than lose the whole
    event, repair bare ampersands and try once more.
    """
    try:
        return DET.fromstring(text)
    except Exception:
        repaired = _BARE_AMP.sub("&amp;", text)
        return DET.fromstring(repaired)


#: An ampersand that does not begin a valid entity reference.
_BARE_AMP = re.compile(r"&(?!#\d+;|#x[0-9a-fA-F]+;|[A-Za-z][A-Za-z0-9]*;)")


def _localname(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]
