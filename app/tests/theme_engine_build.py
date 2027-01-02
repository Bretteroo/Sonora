"""Writes backend/theme_engine.json and docs/THEME-ENGINE.md: what a theme's own
code may use.

A theme with code names the theme engine it was built for, and that number is
all its author has to rely on. So what each engine offers is written down:
Sonora's modules, by path under frontend/src, and the names each gives; the
calls on `api` and the speaker `actions`; and the words Sonora has already
translated, by key. It is
what Sonora's own themes use, since they are the examples a theme is written
from. Everything here stays, under the same name, for as long as the engine's
major number does; tests/test_theme_engine.py fails when something goes.

Adding to it is a new minor number (ENGINE in backend/themes.py), and then:

    python tests/theme_engine_build.py             # add what themes use now
    python tests/theme_engine_build.py DIR ...     # and what these ones do

Nothing is ever taken out by this. That is a new major number, and by hand.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
SOURCE = APP / "frontend/src"
RECORD = APP / "backend/theme_engine.json"
#: Sonora's own business, which a theme of its own may have a hand in and an
#: installed one never does.
PRIVATE = {"components/ThemeCodeAsk.jsx"}
_IMPORT = re.compile(r"import\s+([^'\";]*?)\s+from\s+'[^']*?frontend/src/([\w./-]+\.jsx?)'")
_REEXPORT = re.compile(r"export\s+\{([^}]*)\}\s+from\s+'[^']*?frontend/src/([\w./-]+\.jsx?)'")


def _bare(source: str) -> str:
    """Without the comments that stand on lines of their own. (Anywhere else,
    `/*` is as likely to be inside a string.)"""
    return re.sub(r"^\s*(?:/\*.*?\*/|//[^\n]*)", "", source, flags=re.S | re.M)


def _listed(names: str, side: int) -> set[str]:
    """`a, b as c`: the names on one side of each `as`."""
    out = set()
    for part in filter(None, (p.strip() for p in names.split(","))):
        out.add(re.split(r"\s+as\s+", part)[side])
    return out


def exported(path: Path) -> set[str]:
    """What a module gives, by name."""
    source = _bare(path.read_text(encoding="utf-8"))
    names = set(re.findall(r"^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+(\w+)", source, re.M))
    for inside in re.findall(r"^export\s+\{([^}]*)\}", source, re.M):
        names |= _listed(inside, -1)
    for name in re.findall(r"^export\s+\*\s+from\s+'\./([\w./-]+)'", source, re.M):
        names |= exported(path.parent / name) - {"default"}
    if re.search(r"^export\s+default\b", source, re.M):
        names.add("default")
    return names


def used(folder: Path) -> dict[str, set[str]]:
    """What the themes in a folder take from Sonora."""
    out: dict[str, set[str]] = {}
    for path in [*folder.rglob("*.js"), *folder.rglob("*.jsx")]:
        if "tests" in path.relative_to(folder).parts or "node_modules" in path.parts:
            continue
        source = _bare(path.read_text(encoding="utf-8"))
        for clause, module in _IMPORT.findall(source):
            names = out.setdefault(module, set())
            if "*" in clause:
                names |= exported(SOURCE / module)
                continue
            braces = re.search(r"\{([^}]*)\}", clause)
            if braces:
                names |= _listed(braces.group(1), 0)
            if re.match(r"\w", clause):
                names.add("default")
        for inside, module in _REEXPORT.findall(source):
            out.setdefault(module, set()).update(_listed(inside, 0))
    return {module: names for module, names in out.items() if module not in PRIVATE}


#: The two objects themes do most of their work through: file, how it opens,
#: and how deep its own entries are set.
OBJECTS = {"api": ("lib/api.js", "export const api = {", 2),
           "actions": ("lib/store.jsx", "const actions = useMemo(() => ({", 4)}


def members(name: str) -> set[str]:
    """The entries of one of those."""
    module, opening, depth = OBJECTS[name]
    source = (SOURCE / module).read_text(encoding="utf-8")
    inside = source[source.index(opening) + len(opening):]
    inside = inside[:re.search(rf"^ {{{depth - 2}}}\}}", inside, re.M).start()]
    return set(re.findall(rf"^ {{{depth}}}(?:async )?(\w+)(?=:|\(|,)", inside, re.M))


def words() -> set[str]:
    """Every key of Sonora's own catalog."""
    return set(re.findall(r"^  '([^']+)':", (SOURCE / "i18n/en-US.js").read_text(encoding="utf-8"), re.M))


def spoken(folder: Path) -> set[str]:
    """The keys of it a folder's themes name."""
    named: set[str] = set()
    for path in [*folder.rglob("*.js"), *folder.rglob("*.jsx")]:
        if "tests" not in path.relative_to(folder).parts and path.name != "strings.js":
            named |= set(re.findall(r"'([a-z][\w]*(?:\.[\w]+)+)'", path.read_text(encoding="utf-8")))
    return named & words()


def record() -> dict:
    return json.loads(RECORD.read_text(encoding="utf-8")) if RECORD.is_file() else {}


# --- the reference -----------------------------------------------------------
# The same record with what the source says of each thing, for whoever writes a
# theme: docs/THEME-ENGINE.md. Written from the source so that it cannot say
# something the source does not.

REFERENCE = APP.parent / "docs/THEME-ENGINE.md"
SAID = 600


def _said(lines: list[str], at: int) -> str:
    """The comment standing right above a line, as one paragraph."""
    out: list[str] = []
    at -= 1
    while at >= 0 and re.match(r"\s*(//|/\*|\*)", lines[at]):
        out.insert(0, re.sub(r"^\s*(?:/\*\*?|\*/|\*(?!\w)|//:?)\s?|\s*\*/\s*$", "", lines[at]).strip())
        at -= 1
    text = re.sub(r"\s+", " ", " ".join(out)).strip()
    if text.startswith("---") or "eslint" in text:
        return ""
    if len(text) > SAID:
        cut = text[:SAID]
        text = cut[:cut.rfind(". ") + 1] or cut + "..."
    return text


def _closing(source: str, at: int) -> int:
    """Where the bracket opened at `at` closes."""
    depth, quote, i = 0, "", at
    while i < len(source):
        c = source[i]
        if quote:
            if c == "\\":
                i += 1
            elif c == quote:
                quote = ""
        elif c in "'\"`":
            quote = c
        elif source.startswith("//", i):
            i = source.find("\n", i)
            continue
        elif c in "([{":
            depth += 1
        elif c in ")]}":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    raise AssertionError("a bracket is not closed")


def _takes(source: str, at: int) -> str:
    """A parameter list, on one line and without its comments."""
    inside = re.sub(r"^\s*//.*$|\s//\s.*$", "", source[at:_closing(source, at) + 1], flags=re.M)
    return re.sub(r"\s+", " ", inside).replace("( ", "(").replace(" )", ")").replace(", }", " }")


def described(path: Path) -> dict[str, tuple[str, str]]:
    """What a module gives: how each is called, and what is said of it."""
    source = path.read_text(encoding="utf-8")
    lines = source.split("\n")
    out: dict[str, tuple[str, str]] = {}
    declared = re.compile(r"^(export\s+)?(default\s+)?(?:async\s+)?(function\*?|const|let|class)\s+(\w+)", re.M)
    for m in declared.finditer(source):
        kind, name = m.group(3), m.group(4)
        rest = source[m.end():]
        call = name
        if kind.startswith("function"):
            call = name + _takes(source, source.index("(", m.end() - 1))
        elif kind != "class" and (arrow := re.match(r"\s*=\s*(?:async\s*)?(\(|\w+\s*=>)", rest)):
            call = (name + _takes(source, m.end() + arrow.start(1)) if arrow.group(1) == "("
                    and re.match(r"\s*=>", source[_closing(source, m.end() + arrow.start(1)) + 1:])
                    else f"{name}({arrow.group(1).split()[0]})" if "=>" in arrow.group(1) else name)
        elif kind != "class" and (inner := re.match(r"\s*=\s*(?:forwardRef|memo)\(function \w*\(", rest)):
            call = name + _takes(source, m.end() + inner.end() - 1)
        elif kind != "class" and (plain := re.match(r"\s*=\s*('[^']*'|[\d.]+|\[[^\[\]{}\n]*\])\s*$", rest.split("\n")[0])):
            call = f"{name} = {plain.group(1)}"
        said = _said(lines, source.count("\n", 0, m.start()))
        if kind.startswith("function") and not name[0].isupper() and (back := _returns(source, m.start())):
            said = f"Returns `{{ {back} }}`. {said}".strip()
        entry = (call, said)
        out[name] = entry
        if m.group(2):
            out["default"] = entry
    if alone := re.search(r"^export default (\w+)\s*$", source, re.M):
        out["default"] = out.get(alone.group(1), (alone.group(1), ""))
    for name in re.findall(r"^export\s+\*\s+from\s+'\./([\w./-]+)'", source, re.M):
        out = {**{k: v for k, v in described(path.parent / name).items() if k != "default"}, **out}
    return out


def entries(name: str) -> dict[str, tuple[str, str]]:
    """The same for `api` and `actions`."""
    module, opening, depth = OBJECTS[name]
    source = (SOURCE / module).read_text(encoding="utf-8")
    lines = source.split("\n")
    start = source.index(opening)
    out = {}
    for m in re.finditer(rf"^ {{{depth}}}(?:async )?(\w+)(?=:|\(|,)", source[start:], re.M):
        if m.group(1) not in members(name) or m.group(1) in out:
            continue
        at = start + m.end()
        opened = re.match(r"\s*:?\s*(?:async\s*)?\(", source[at:])
        call = m.group(1) + (_takes(source, at + opened.end() - 1) if opened else "")
        said = _said(lines, source.count("\n", 0, start + m.start()))
        ahead = re.split(rf"^ {{{depth}}}\S", source[at:at + 1500], maxsplit=1, flags=re.M)[0]
        if name == "api" and (to := re.search(r"[`'](/api/[^`'?$]*)", ahead)):
            method = re.search(r"method: '(\w+)'", ahead)
            call += f"  ->  {method.group(1) if method else 'GET'} {to.group(1)}"
        out[m.group(1)] = (call, said)
    return out


def _returns(source: str, at: int) -> str:
    """The names in what a function hands back, where that is an object."""
    # A function of the module's own ends at the first brace on the margin.
    body = source[at:source.find("\n}", at)]
    best: list[str] = []
    for m in re.finditer(r"^  (?:  )?(?:.*\) )?(?:return |return useMemo\(\(\) => \()\{(?! *\n? *\()", body, re.M):
        try:
            inside = body[m.end():_closing(body, m.end() - 1)]
        except AssertionError:
            continue
        inside = re.sub(r"//.*$", "", inside, flags=re.M)
        names, depth, word = [], 0, ""
        for c in inside + ",":
            depth += (c in "([{") - (c in ")]}")
            if c == "," and depth == 0:
                if found := re.match(r"\s*(?:\.\.\.)?(\w+)", word):
                    names.append(("..." if word.strip().startswith("...") else "") + found.group(1))
                word = ""
            else:
                word += c
        if len(names) > len(best):
            best = names
    return ", ".join(best)


#: What the page is sent of each room, by where it is written down, and what of
#: it is Sonora's own bookkeeping and no promise to anyone.
_KEPT_BACK = re.compile(r"^(enqueued_|queue_(emptied|mode_)|media_metadata|sleep_|ht_|last_play_state|crossfade_refused|position_read_at|song_before)")
_WORKED_OUT = {
    "position_age": "How many seconds ago `rel_time` was read. `useElapsed` does this sum.",
    "source": "What kind of thing is playing: `queue`, `radio`, `service_stream`, `service_radio`, `service_hls`, `service_track`, `library_track`, `line_in`, `tv`, `external_session` (Spotify Connect or AirPlay, from another app), `http_stream`, `grouped` (this room follows another), `idle`, or `unknown`.",
    "is_playing": "`state` is `PLAYING` or `TRANSITIONING`.",
    "is_external_session": "Another app is in charge of the music. It can be steered and stopped, and not started from here.",
    "can_crossfade": "Whether crossfade can be set for what is playing.",
    "can_shuffle": "Whether shuffle can be set for what is playing.",
    "can_repeat": "Whether repeat all can be set for what is playing.",
    "can_repeat_one": "Whether repeat one can be set for what is playing.",
    "queue_play_mode": "The mode the queue will play in when it is next the source, and empty while it is.",
    "tv_input": "The television input in use, on a soundbar playing TV.",
    "tv_signal_text": "What the speaker says of that input's signal. `tvSignalLine` words it.",
    "tv_format_code": "The speaker's number for the sound format.",
    "tv_signal": "Whether the television input has a signal. Null when it is not known.",
}
_PLAINLY = {
    "uuid": "Names the room in every call.", "name": "The room's name.", "host": "The speaker's address. `artUrl` and `nowPlayingArt` need it.",
    "generation": "`S1` or `S2`.", "online": "False for a speaker that is remembered and does not answer.",
    "paired": "Whether the room is more than one speaker: a stereo pair, or a home theater.",
    "topology_label": "The name with what the room is made of, like `Den (L + R)`.",
    "volume": "0 to 100.", "bass": "-10 to 10.", "treble": "-10 to 10.", "group_volume": "0 to 100, for the room's whole group.",
    "fixed_output": "The volume cannot be changed.", "group_members": "The uuid of every room in the group, this one included.",
    "is_coordinator": "Whether the room leads its group. Playback belongs to the leader.", "transport": "What the room is doing: the table below. In a group, the leader's is the one that counts.",
    "state": "`PLAYING`, `PAUSED_PLAYBACK`, `STOPPED`, or `TRANSITIONING` (starting, or buffering).",
    "play_mode": "`NORMAL`, `REPEAT_ALL`, `REPEAT_ONE`, `SHUFFLE_NOREPEAT`, `SHUFFLE` (which repeats all), or `SHUFFLE_REPEAT_ONE`. `shuffleToggled` and `repeatCycled` give the next one.",
    "track_number": "The place in the queue, from 1.", "track_duration": "`H:MM:SS`. `parseDuration` reads it.", "rel_time": "`H:MM:SS`, as last read. Show `useElapsed`, not this.",
    "title": "The song.", "artist": "The artist.", "album": "The album.", "album_art_uri": "Often a path on the speaker. Use `nowPlayingArt`.",
    "stream_content": "What a broadcast says is on. `streamText` words it.", "stream_show": "The show on air.",
}
#: The question for a music folder's login, as `useSystem()` hands it to a theme (lib/libraryLogin.js).
_ASKED = {
    "title": "What to call the question.", "body": "The question itself, which names the folder.",
    "keeps": "What Sonora does with the login. Show it where the login is typed.",
    "error": "What was wrong with the last login given, and empty until then. Show it in place of `keeps`.",
    "username": "What to start the field with: the name Sonora had before, or nothing.",
    "busy": "A login is being tried.", "folder": "The folder, as `//server/share`.", "server": "The name of its file server.",
    "shown": "Call `shown()` as soon as the question is on the screen. A theme that doesn't, within a second and a half, is taken to have none, and the reader is told that it cannot ask.",
    "submit": "`submit(username, password)` tries a login. If it opens the folder, `libraryLogin` is null again and the song plays. Returns a promise of `error`.",
    "cancel": "`cancel()` leaves the folder's songs out.",
}
STATE = {"room": ("backend/sonos/controller.py", "ZoneState"), "transport": ("backend/sonos/models.py", "TransportState"),
         "libraryLogin": ("frontend/src/lib/libraryLogin.js", "worded")}


def fields(name: str) -> dict[str, tuple[str, str]]:
    """What a room, its transport, or the question for a login holds: the type of each and what is said of it."""
    path, holder = STATE[name]
    if path.endswith(".js"):
        source = (APP / path).read_text(encoding="utf-8")
        given = _returns(source, source.index(f"export function {holder}(")).split(", ")
        return {key: ("", _ASKED.get(key, "")) for key in sorted(given, key=[*_ASKED].index)}
    source = (APP / path).read_text(encoding="utf-8")
    body = source[source.index(f"class {holder}:"):]
    body = body[:re.search(r"^    (?:@|def )", body, re.M).start()]
    out, said = {}, []
    for line in body.split("\n"):
        if line.startswith("    #:"):
            said.append(line[6:].strip())
        elif found := re.match(r"    (\w+): ([^=\n]+?)(?: = .*)?$", line):
            key = found.group(1)
            if not _KEPT_BACK.match(key):
                text = _PLAINLY.get(key) or " ".join(said)
                out[key] = (found.group(2).replace("TransportState", "transport").replace("RadioFacts", "dict"), re.split(r"(?<=[a-z)`\"])\. ", text)[0].rstrip(".") + "." if text else "")
            said = []
        elif line.strip():
            said = [] if not line.strip().startswith("#") else said
    if name == "transport":
        out.update({key: ("", text) for key, text in _WORKED_OUT.items()})
    return out


def _lines(found: dict[str, tuple[str, str]], names) -> list[str]:
    out = []
    for name in names:
        call, said = found.get(name, (name, ""))
        shown = f"default: {call}" if name == "default" else call
        out.append(f"- `{shown}`" + (f"<br>{said}" if said else ""))
    return out


def reference() -> str:
    held = record()
    out = [f"""# Theme engine {held["engine"]}: what a theme's code can use

Everything here stays, under the same name, in every {held["engine"].split(".")[0]}.x engine. Anything in Sonora that is not here can change at any time, and `theme-kit/build.mjs` refuses it. [THEMES.md](../THEMES.md) explains how to use this. The same list, for a program to read, is [app/backend/theme_engine.json](../app/backend/theme_engine.json).

This page is written from the source by `app/tests/theme_engine_build.py`. Do not edit it by hand.

- [Speaker actions](#speaker-actions): `useSystem().actions`
- [Calls to Sonora](#calls-to-sonora): `api`
- [What a room holds](#what-a-room-holds): the fields of a zone and its transport, and what else `useSystem()` gives
- [Modules](#modules): everything to import
- [Words](#words): text already translated, for `t()`

## Speaker actions

`const {{ actions }} = useSystem()`. Each returns a promise, and shows its own notice when a speaker refuses.
"""]
    out += _lines(entries("actions"), held["objects"]["actions"])
    out += ["\n## Calls to Sonora\n", "`import { api } from '.../frontend/src/lib/api.js'`. Each returns a promise of the answer, and throws an `ApiError` when it fails. Where `actions` has the same thing, use that: it updates the page at once and reports failures.\n"]
    out += _lines(entries("api"), held["objects"]["api"])
    out += ["\n## What a room holds\n", "`const { zones, zoneList, groups, households } = useSystem()`. A zone is a room. Fields not listed here are Sonora's own bookkeeping and may change.\n\n### A zone\n"]
    out += [f"- `{key}`" + (f" ({kind})" if kind else "") + (f": {said}" if said else "") for key, (kind, said) in fields("room").items()]
    out += ["\n### `zone.transport`\n"]
    out += [f"- `{key}`" + (f" ({kind})" if kind else "") + (f": {said}" if said else "") for key, (kind, said) in fields("transport").items()]
    out += ["""
### A group

- `id`: names the group until its rooms change.
- `household`: the `id` of the system it belongs to.
- `coordinator`: the uuid of the room that leads it. Send playback calls there.
- `members`: the uuid of every room in it, the leader included. A room on its own is a group of one.
- `name`: its rooms' names. `groupTitle(group, zones, t)` words it in the reader's language.
- `transport`: the leader's.
- `local`: true for "This browser", the room that plays in the page.

### A household

One Sonos system. A house can have an S1 system and an S2 system, and rooms in different systems cannot be grouped.

- `id`: names it.
- `generation`: `S1` or `S2`.
- `zone_uuids`: its rooms.
- `players`: every speaker in it, the hidden ones in pairs and home theaters included.
- `vanished`: speakers it remembers and cannot find.

### `libraryLogin`

`const { libraryLogin } = useSystem()`, from engine 1.3 on. Null, except while a song of the music library waits for the login of its folder before it can play in "This browser". `FolderLogin` in the guide's example shows it. The texts are in the reader's language already.
"""]
    out += [f"- `{key}`: {said}" for key, (_kind, said) in fields("libraryLogin").items()]
    out += ["\n## Modules\n", "Import each by a path ending in `frontend/src/` and the name here."]
    for module, names in held["modules"].items():
        out += [f"\n### {module}\n", *_lines(described(SOURCE / module), names)]
    catalog = (SOURCE / "i18n/en-US.js").read_text(encoding="utf-8")
    out += ["\n## Words\n", "`const { t } = useI18n()`, then `t('common.play')`, or `t(key, { name: value })` where the text has `{name}`. The text shown here is the US English.\n"]
    for key in held["words"]:
        said = re.search(rf"^  '{re.escape(key)}':\s*((?:'(?:[^'\\]|\\.)*'|\"[^\"]*\"|`[^`]*`)(?:\s*\+\s*'(?:[^'\\]|\\.)*')*)", catalog, re.M)
        text = "".join(re.findall(r"'((?:[^'\\]|\\.)*)'|\"([^\"]*)\"", said.group(1))[n][m] for n in range(len(re.findall(r"'((?:[^'\\]|\\.)*)'|\"([^\"]*)\"", said.group(1)))) for m in (0, 1)) if said else ""
        out.append(f"- `{key}`: {text}")
    return "\n".join(out) + "\n"


def main(folders: list[str]) -> None:
    sys.path.insert(0, str(APP))
    from backend.themes import ENGINE

    offered = {module: set(names) for module, names in record().get("modules", {}).items()}
    keys = set(record().get("words", []))
    for folder in [APP / "themes", *map(Path, folders)]:
        for module, names in used(folder).items():
            missing = names - exported(SOURCE / module)
            assert not missing, f"{folder} takes {sorted(missing)} from {module}, which has no such thing"
            offered.setdefault(module, set()).update(names)
        keys |= spoken(folder)
    modules = {module: sorted(names) for module, names in sorted(offered.items())}
    objects = {name: sorted(members(name) | set(record().get("objects", {}).get(name, []))) for name in OBJECTS}
    state = {name: sorted(set(fields(name)) | set(record().get("state", {}).get(name, []))) for name in STATE}
    RECORD.write_text(json.dumps({"engine": ENGINE, "modules": modules, "objects": objects, "state": state, "words": sorted(keys)},
                                 indent=1) + "\n", encoding="utf-8")
    REFERENCE.write_text(reference(), encoding="utf-8")
    print(f"engine {ENGINE}: {len(modules)} modules with {sum(map(len, modules.values()))} names, "
          f"{', '.join(f'{len(v)} {k}' for k, v in objects.items())}, {len(keys)} words")


if __name__ == "__main__":
    main(sys.argv[1:])
