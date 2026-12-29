"""Pictures a music service names by a path on its own server.

A service names each row's picture by an address. SoundCloud names some by a path alone,
"images/heart_legacy.png": those of its own lists (Likes, Playlists, Feed) and of a playlist
with no cover. Handed on as it came, the path was asked of Sonora by the page, or of a speaker
by Sonora, and neither has the picture. It is relative to the service's own address, and is
completed with that here, for any service that names a picture so.
"""

from __future__ import annotations

import re
from urllib.parse import urljoin

#: How a whole address starts, which a path does not.
_SCHEME = re.compile(r"[a-z][a-z0-9+.-]*:", re.IGNORECASE)

#: Each service's address by its sid, as the speakers list them.
_ADDRESSES: dict[int, str] = {}


def know(services) -> None:
    """Note each service's address, from a household's list of services."""
    _ADDRESSES.update({s.id: s.endpoint for s in services if s.endpoint})


def whole(picture: str, address: str) -> str:
    """The whole address of a picture named by the service at ``address``."""
    if not picture or not address or _SCHEME.match(picture):
        return picture
    return urljoin(address, picture)


def of_item(picture: str, sid: int | None) -> str:
    """The same for a service's item as a speaker describes it.

    A speaker hands back what it was given, a service's path included, and names its own
    pictures by a path that starts with a slash, which stays as it is. "" for a service's path
    when the service's address is not known: no speaker has the picture.
    """
    if not picture or picture.startswith("/") or _SCHEME.match(picture):
        return picture
    return whole(picture, _ADDRESSES[sid]) if sid in _ADDRESSES else ""
