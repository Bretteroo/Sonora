# Building a theme for Sonora

This guide is for an AI assistant building a Sonora theme for the person
directing it. It is complete: with this file, the two references it links to,
and a running Sonora, nothing else is needed. A person can follow it just as
well.

## Contents

- [How to work](#how-to-work): what to ask, what to decide, and in what order
- [The theme engine](#the-theme-engine): the version number everything rests on
- [Installing a theme](#installing-a-theme)
- [theme.json](#themejson), and [checking it](#checking-a-theme-before-you-install-it)
- [A complete theme](#a-complete-theme) made of data
- [The layout](#the-layout), [Tokens](#tokens), [The stylesheet](#the-stylesheet), [Light and dark](#light-and-dark)
- [Themes with their own code](#themes-with-their-own-code)
- [When Sonora refuses it](#when-sonora-refuses-it): each message, and what to do
- [Before you publish it](#before-you-publish-it) and [Publishing your theme](#publishing-your-theme)

References, both exact:

- `GET /api/themes/schema` and `GET /api/themes/reference` on the person's own
  Sonora: the rules for `theme.json`, and every class name and token.
- [docs/THEME-ENGINE.md](docs/THEME-ENGINE.md): everything a theme's own code can
  use, with the arguments each thing takes. Only for themes with code.

## How to work

### Rules that always hold

1. **The speakers are real.** The person's Sonora controls the speakers in their
   home, and someone may be listening or asleep. Do not play, stop, skip, group,
   or change a volume to test something unless the person has said you may, and
   named the room. Reading (`GET`) is always safe. When you test in a browser,
   block every other kind of request.
2. **Do not guess names.** Every class name, token, part, prop, module, and
   function you use has to be in this guide or in a reference above. If it is
   not there, it does not exist, whatever it would sensibly be called.
3. **Target one theme engine,** and write its number in `theme.json`. It is the
   only thing about Sonora you can rely on. See the next section.
4. **Start with data.** Add code only when the person wants something data cannot
   do, and tell them what it costs before you do.
5. **Look at what you made.** A theme that installs can still be unreadable. If
   you can drive a browser, look at it yourself; if you cannot, ask the person
   for screenshots and say which views you need.
6. **Report what is true.** Say what you checked and what you did not.

### What to find out first

Ask for whatever the request does not already answer, all at once:

- What should it look like, or look like something they know? In a few words, or
  a picture.
- What is it for: a desk, a phone, a tablet on a wall, a television? That decides
  sizes, and whether it needs to be worked without a mouse.
- Light, dark, or both?
- What is the address of their Sonora? `http://localhost:50205` if it runs on the
  same machine.
- Will they share it? Then you also need their GitHub name and a name for the
  repository.

Choose the rest yourself: an `id`, a name, a version of `1`.

### Data or code

| What they want | Use |
| --- | --- |
| New colors, type, shapes, or spacing | data |
| Panes moved, resized, left out, or shown only in a wide or narrow window | data |
| Tabs, or one pane at a time | data: the `paneSwitch` part, and `:has()` in the stylesheet |
| A picture or texture behind everything | data: a `data:` URL in the stylesheet |
| Different words | not possible as data |
| Control by a remote, arrow keys, or a wheel | code |
| A visualizer, an animated scene, or a new kind of control | code |
| A screen none of the seven parts can make | code |
| Colors that follow the album cover | code |

### The order to do it in

1. Read the answers above, and pick data or code.
2. Fetch the schema and the reference from their Sonora. Check that its engine
   (`themeEngine` in `GET /api/themes`) is at least the one you need.
3. Start from the complete example in this guide, not from nothing.
4. Structure first, then color, then the stylesheet.
5. Validate `theme.json` against the schema.
6. Install it, with the placeholder picture if you have no screenshot yet.
7. Look at every pane, wide and narrow, and in each appearance.
8. Fix what you find and install again. The version can stay the same until you
   publish.
9. Take the real screenshot last, and install once more.
10. Tell the person how to put it on, what you checked, and anything left undone.

## The theme engine

Sonora's own version number is not the one that matters to a theme. The part of
Sonora that runs themes has a version of its own, the **theme engine**. This
Sonora has engine **1.3**. `GET /api/themes` gives the engine of any running
Sonora, as `themeEngine`.

Every theme says which engine it was made for, in `theme.json`:

```json
"themeEngine": "1.3"
```

That number is a promise in both directions, and the only one there is. A theme
that names an engine keeps working on every later Sonora with the same major
number. Anything a theme uses that is not part of its engine can change in the
next release without notice.

### What the numbers mean

- **The minor number** (the 3 in 1.3) goes up when something is added. Nothing is
  taken away, so a theme for 1.0 works on 1.3 and on 1.9.
- **The major number** (the 1) goes up only when themes made for the last one
  would stop working. Sonora refuses a theme with a different major number and
  says why, instead of drawing it wrong.

| engine | added |
| --- | --- |
| 1.0 | everything in this guide not listed below |
| 1.1 | the `bestArt` prop on `nowPlaying` |
| 1.2 | `theme.js`: a theme with its own code |
| 1.3 | `libraryLogin`: such a theme can ask for a music folder's login |

### Which number to write

Write the lowest one that has everything you use, so that the theme installs on
as many Sonoras as it can: `1.0` for most themes made of data, `1.1` if you set
`bestArt`, `1.2` if you bring code, and `1.3` if that code uses `libraryLogin`.

A theme made of data can name a minor number newer than the Sonora it is
installed on. It is accepted as long as it uses nothing that Sonora does not
know, and otherwise the refusal names the part, condition, or prop. Nothing
checks that the number is honest: a theme that says `1.0` and sets `bestArt`
installs on a 1.1 Sonora and is refused by a 1.0 one.

A theme with code is held to its number. It must say `1.2` or later, and no later
than the Sonora it is installed on, because code cannot be checked part by part.

### What each engine covers

| For a theme made of | the engine promises |
| --- | --- |
| data | the parts, regions, conditions, and props below; the tokens in `tokens.read`; the fields of `theme.json`; `.pt-` classes and `data-path` |
| code | everything in [docs/THEME-ENGINE.md](docs/THEME-ENGINE.md): modules and what they export, `api`, `actions`, the fields of a room, `libraryLogin`, and translated wording |

Class names starting with `dk-` are listed by `GET /api/themes/reference` for the
Sonora you ask. They change rarely, but they are not part of the promise. Prefer
a token to a class, and check your classes against the reference again when you
update a theme.

### When a new engine comes out

A new minor number asks nothing of you. For a new major number, read what changed
here, update the theme, set the new `themeEngine`, and raise the theme's own
`version`. Until then, a Sonora with the new engine tells people the theme needs
an update.

## Installing a theme

A theme is a **.zip**. Install it from Sonora's settings, under **Manage
Themes** → *Install theme…*, and remove it there with *Delete theme*. Where the
settings are depends on the theme being worn:

| theme | where the theme chooser is |
| --- | --- |
| Coromar, Sonos Windows Desktop, Sonos Windows Desktop Classic (9.1), Outrun, Sedona, Hot Dog Stand, Solarized | Manage → Settings… → the Sonora page |
| Sonos macOS Desktop | the application menu (named for the controller) → Settings… → the Sonora page |
| Sonofuture, Liquid Glass, Material Girl | Settings → Appearance |
| Hi-Fi | the Function knob turned to Setup → Appearance |
| Severed | the Setup key on the keyboard deck → Appearance |
| Karaoke Machine | the Settings key on the cabinet → Appearance |
| Sonos Web | Settings |
| a theme installed from a file | its `settings` part, or the Settings button Sonora adds (see *Your layout must be escapable*) |

The same thing over HTTP, for a build script:

    GET    /api/themes          the installed themes (the built-in ones are not listed)
    POST   /api/themes          install: the .zip as the raw request body
    DELETE /api/themes/<id>     remove one (a built-in theme cannot be removed)

A successful install answers `{"ok": true, "theme": {…}}` with the theme as
Sonora stored it. A refusal is a 400 whose body is `{"detail": "<the reason>"}`,
and an archive over 2 MB is a 413. Deleting an id that is not installed, a
built-in theme's included, answers 404.

Installing does not put the theme on. Which theme is worn is each browser's
own choice, kept in that browser: choosing one in the settings and pressing
*Apply* changes that browser only, and a browser whose chosen theme is later
deleted falls back to the default. *Apply* opens the new theme on its own theme
chooser, wherever that theme keeps it, so the next choice is one step away.

Installing again with the same `id` replaces the theme in place. The settings
page asks first, naming both versions, and says whether the new one is newer,
older, or the same. Over HTTP the replacement happens at once, unless you add
`?ask=1`: then an `id` already installed answers 409, with both versions in the
body, and nothing changes.

Three files, at the root of the archive:

    midnight.zip
    ├── theme.json       what is on screen, and what color
    ├── theme.css        how it is drawn, where color is not enough
    └── thumbnail.webp   a screenshot of it, 640×400

`theme.json` and the screenshot are both required. `theme.css` is optional, and
so is a fourth, `theme.js`, for a theme with its own code. Put them all at the
root: nothing is read from a folder inside the archive, and
anything else in there is ignored. 640×400 is the shape the chooser draws the
screenshot in, so take it at that size or at the same proportions; the size is
not checked.

**The two files divide the work.** `theme.json` sets the *structure* — which
parts are on screen, where, and how big — and the *palette*, as tokens the
interface already reads. Between them those decide most of what a theme looks
like, and a theme of only those two things is a complete theme.

`theme.css` is for what a palette cannot say: corner radius, borders, spacing,
type, shadows, and showing or hiding something the layout put there. It is ordinary
CSS against the running interface, and you write it only when you want
something the tokens do not offer.

A theme with a light and a dark way up may add `thumbnail-light.webp` and
`thumbnail-dark.webp` beside the first. Pictures may be `.webp`, `.png`,
`.jpg`, `.jpeg`, `.gif`, or `.avif`.

The **layout** in `theme.json` is what makes this a theme rather than a
repaint — Sonora has no layout of its own to fall back on.

Four things to know before you start.

**A theme needs no code.** Everything in this guide up to *Themes with their
own code* is data: Sonora draws it, and none of it runs. A theme that has to do
something Sonora's own parts do not can bring code as well, at a cost to the
people who install it. Try it as data first.

**A theme loads nothing from elsewhere.** Every `url()` in the stylesheet and
the tokens has to be a `data:` URL, and `@import` is refused, as is an
`image-set()` naming a file. Put a picture or a font inside the stylesheet as
a `data:` URL. A stylesheet that could fetch could also report what someone
types into a field, one character at a time, so Sonora refuses one that tries.

**A theme changes appearance, never wording.** There is no way for a file to
relabel a control, so an installed theme cannot make a button claim to do
something it does not do. The About Sonora view is the plainest case: style
and arrange it however you like, but a stylesheet that writes its own words
into it (`content:` with text, on a selector naming an `about-` class) is
refused at install.

**Behavior comes with the parts.** Restyling a part keeps what it does: every
slider, for example, follows the mouse wheel whatever it looks like (volume by
2 a notch, as in the Sonos desktop app). Covering a slider's range input with
another element, or `pointer-events: none` on it, takes that away.

## theme.json

| field | |
| --- | --- |
| `themeEngine` | **Required.** The theme engine this theme is made for, like `1.0`. See *The theme engine*. |
| `id` | 3–32 characters of lowercase letters, digits, and hyphens, starting and ending with a letter or digit. Names the file on disk and keys your CSS. |
| `name` | What the chooser lists. Anything past 60 characters is cut off. |
| `version` | `1`, `1.2` or `1.2.3`. Shown beside the theme. Ship an update as the same `id` with a higher version. |
| `repository` | Optional. The public GitHub repository your theme comes from, like `https://github.com/you/midnight`. Sonora looks there for a newer version. See *Publishing your theme*. |
| `layout` | **Required,** except in a theme with its own code, which draws itself. Where the parts go. See below. |
| `tokens` | A flat map of name to value. Each becomes `--t-<name>` on the document. |
| `description` | Optional, a line or two under the name. Anything past 400 characters is cut off. |
| `colorScheme` | `light`, `dark`, or `light dark` to follow the system. It tells the browser which way to draw what a theme does not paint: scrollbars, checkboxes, and the dropdowns in the settings. A variant's own `colorScheme` replaces it while that variant is worn. |
| `variants` | Optional light and dark token sets. See *Light and dark*. |

The stylesheet and the screenshot are not fields: they are `theme.css` and
`thumbnail.webp` beside this file.

The archive must be under 2 MB, which is generous for a stylesheet and a
picture. Everything is checked when you install it, and a theme that is
refused is refused with the reason — read it, fix that one thing, install
again. The messages name the field and, for a layout, the exact node.

Three things are changed rather than refused, and nothing says so: a `name`
over 60 characters and a `description` over 400 are cut to length, and a field
that is not in the table above is dropped. The answer to an install carries the
theme as it was stored, so compare it with what you sent if something seems to
be missing.

`theme.json` is strict JSON: double quotes, no trailing commas, and no
comments.

### Checking a theme before you install it

Your Sonora publishes the rules, so a theme can be checked without uploading
it and reading the refusal:

    GET /api/themes/schema      a JSON Schema for theme.json
    GET /api/themes/reference   the class names your stylesheet can use

The schema is generated from the same rules that accept or refuse an archive,
so a manifest that passes it will install. It is the stricter of the two: it
refuses the over-long name, the over-long description, and the unknown field
that an install lets through changed. It also carries an
`x-sonora-archive` block naming the files that go in the .zip, since that is
the one thing a schema for `theme.json` cannot say.

The reference carries three things: every class name the parts render, the
token names, and a placeholder picture to install with before you have a
screenshot. The class names are under `classes`, grouped by the part that
renders them, with three groups that are not one part: `any pane` holds the
names more than one part renders, `settings` covers both the `settings` part
and the Settings button Sonora adds when a layout places none, and `sliders` is
every slider wherever it appears. The tokens are under `tokens`: `read` is the
list the parts read when they draw your theme, and the one to work from.

**The screenshot is yours to take.** Sonora cannot do it for you — it has no
way to run a theme it has not installed — so an archive without one is
refused, and the chooser would otherwise offer a blank card and a name. It
must be a real picture: a fabricated `data:` URL is refused, so this is the
one part of a theme that cannot be written, only taken.

If you have no screenshot yet, `GET /api/themes/reference` carries a real
640×400 placeholder as a data URL. Decode it into `thumbnail.webp`, install,
look at what you made, then screenshot it and install again over the same id —
the second install replaces the first. A made-up data URL will not do: the
first bytes are checked against the type it claims.

## A complete theme

`theme.json`:

```json
{
  "themeEngine": "1.0",
  "id": "midnight",
  "name": "Midnight",
  "version": "1",
  "description": "Blue-black, shown under the name in the chooser.",
  "colorScheme": "dark",
  "layout": {
    "root": {
      "region": "column",
      "children": [
        { "part": "transport" },
        { "part": "paneSwitch", "when": { "narrow": true } },
        { "region": "row", "grow": true, "children": [
            { "region": "column", "key": "rooms", "width": 280, "when": { "paneRooms": true, "narrow": false }, "children": [
                { "part": "rooms", "grow": true },
                { "part": "settings", "height": 220, "scroll": true }
            ] },
            { "region": "column", "key": "rooms", "grow": true, "when": { "paneRooms": true, "narrow": true }, "children": [
                { "part": "rooms", "grow": true },
                { "part": "settings", "height": 220, "scroll": true }
            ] },
            { "region": "column", "grow": true, "when": { "paneNow": true }, "children": [
                { "part": "nowPlaying" },
                { "part": "queue", "grow": true, "scroll": true }
            ] },
            { "part": "browse", "key": "music", "width": 400, "when": { "paneMusic": true, "narrow": false } },
            { "part": "browse", "key": "music", "grow": true, "when": { "paneMusic": true, "narrow": true } }
        ] }
      ]
    }
  },
  "tokens": {
    "bg": "#0b1120",
    "surface": "#111a2e",
    "surface-hover": "#1b2740",
    "fg": "#dbe6ff",
    "fg-muted": "#8ea2c8",
    "fg-dim": "#5f7098",
    "border": "#1e2b47",
    "border-strong": "#33486f",
    "accent": "#4f8dff",
    "accent-fg": "#ffffff",
    "tile-selected": "#1d3157",
    "tile-selected-edge": "#24406f",
    "tile-selected-fg": "#dbe6ff",
    "row-hover": "#16203a",
    "row-selected": "#1d3157",
    "slider-track": "#33486f",
    "slider-fill": "#4f8dff",
    "thumb": "#33486f"
  }
}
```

`theme.css`:

```css
:root[data-theme='midnight'] .dk-tile { border-radius: 10px; }
```

Zip those two together with a screenshot and that is a theme:

    zip midnight.zip theme.json theme.css thumbnail.webp

The Rooms and Music panes are each written twice, once for a wide window and
once for a narrow one, because a `width` is kept at every window size: a
280-pixel Rooms pane would otherwise fill 280 pixels of a 400-pixel phone and
leave the rest empty. The wide copy has the width and the narrow copy has
`grow`. *Conditions* below explains the `when` on each and the `key` they
share.

Everything below is about doing more than that.

## The layout

A tree of **regions** holding **parts**.

### Parts

| part | |
| --- | --- |
| `rooms` | The rooms, and which one is in view. |
| `nowPlaying` | What that room is playing: art, title, metadata. |
| `queue` | Its queue, with save, clear, and reordering. |
| `browse` | Music: services, favorites, playlists, the library, search. |
| `transport` | Volume, the transport buttons, progress, and search. |
| `paneSwitch` | The tab row a narrow window uses to show one pane at a time: Rooms, Now Playing, Music. It answers the `pane…` conditions below. |
| `settings` | The language, the theme chooser with its Light, Dark, and System buttons, Manage Themes, and About Sonora. |

Each part is given what it needs — the room in view, the search, the callbacks
that open dialogs. A layout cannot reach into any of that. It says where things
go; Sonora says what they are looking at.

A part may be placed more than once. That is how the example gives a pane one
size in a wide window and another in a narrow one: two nodes for the same part
under opposite conditions, of which one is drawn at a time. Two copies drawn at
once both work, and each keeps its own scroll position and selection.

The `settings` part is about 500 pixels tall with a theme chosen, since it
shows that theme's screenshot. Under a `grow` sibling in a column it takes that
height first and squeezes the sibling, so give it a `height` and
`scroll: true`, or a column of its own. No fact shows or hides the settings on
demand: a `settings` part you place is on screen whenever its node is.

### Regions and sizing

**Regions** are `column`, `row` or `stack`. Stack puts children on top of one
another, the last in front.

**Sizing** is `width`, `height`, `grow` and `scroll`, on any node. A node with
none takes the space it needs; `grow: true` shares out what is left;
`scroll: true` gives that node its own scrollbar. The root fills the window
whether you say so or not. Nesting stops at twelve deep.

`width` and `height` take a number, which is pixels, or a CSS length written
as a string: `"50%"`, `"20rem"`, `"calc(100% - 300px)"`. A node with a `width`
or a `height` keeps exactly that size. It does not shrink when the window does,
so a width meant for a wide window needs a narrow counterpart, as in the
example. `grow` and `scroll` are `true` or `false`. An install does not check
these four values the way it checks the rest of a layout, so a mistake in one
is not refused and shows only as a node of the wrong size. The schema does
check them.

A node may also carry a `key`, a name of your choosing. Give the same `key` to
two sibling nodes that stand in for each other, such as the wide and narrow
copies of a pane, and the part keeps its state when the window crosses from one
to the other: the folder it had open, its scroll position, its selection.
Without one the part starts again from its first page.

### Conditions

Any node may carry a `when`, and is drawn only if every fact in it matches.

| fact | true when |
| --- | --- |
| `narrow` | the window is under 937px, too narrow for more than one pane. Re-read as the window is resized. |
| `paneRooms` | the window is wide, or it is narrow and the `paneSwitch` tabs chose Rooms |
| `paneNow` | the window is wide, or it is narrow and the tabs chose Now Playing (the first choice) |
| `paneMusic` | the window is wide, or it is narrow and the tabs chose Music |
| `roomSelected` | a room is in view |
| `grouped` | that room is grouped with at least one other |
| `queued` | that room has a queue |
| `signedIn` | a Sonos account is signed in |
| `manySystems` | both an S1 and an S2 system were found |

Every fact is `true` or `false`, and a `when` may ask for either: `{ "narrow":
false }` draws a node only in a wide window. The three `pane…` facts are what
make one layout serve both widths: put each pane's node under its own one, as
the example above does, and at full width all three show while a narrow window
shows the one its tabs chose.

A `when` with several facts needs all of them. The example's wide Rooms pane is
`{ "paneRooms": true, "narrow": false }` and its narrow one is `{ "paneRooms":
true, "narrow": true }`, so exactly one of the two is drawn whenever the Rooms
pane shows. There is no "or" and no "otherwise": write the opposite condition
on a second node.

They are facts, not expressions. A layout is checked and then drawn, and
something that can compute is neither checkable nor data.

### Props

A node may set a part's props under `props`. There are five:

| part | prop | |
| --- | --- | --- |
| `rooms` | `plainNames` | `true` or `false`. Show each room's bare name. Without it a stereo pair's name ends "(L + R)", and a room made of other bonded speakers ends with their count, as "(3 players)". |
| `nowPlaying` | `bestArt` | `true` or `false`. Ask for the largest copy of the cover the source has. Engine 1.1. |
| `queue` | `expanded` | `true` or `false`. Add the room's name to the queue's heading, as "Queue (Den)", for a layout that draws the queue away from the rooms. The queue is drawn in full either way; its size is the node's. |
| `transport` | `remainingTime` | `true` or `false`. Count down to the end of the track instead of up from its start. |
| `settings` | `variant` | `"panel"` or `"page"`. Sets the class `pt-settings-panel` or `pt-settings-page` on the part and nothing else. Sonora draws the two alike, so it is a hook for your own stylesheet. |

Anything else, or a value of the wrong kind, is refused by name.

**`bestArt`** is for a theme that draws the cover large. Without it, Sonora
fetches the picture the speaker or the service names, which is often far
smaller than what the service holds: a Plex cover named at 300px from a
1500px original, a Sonos Radio cover at 200px. With it, Sonora asks for a
copy as large as the art is drawn, in three ways and in this order: the size
table a music service may publish for its art, then the size the picture's
URL asks for (`w=`, `width=`, `height=` and the like) raised, then the
picture as named. None of it is written for one service, and nothing is
enlarged by Sonora itself, so a cover that only exists small stays small
(Libby's, for one). Leave it off for art drawn at its usual size: the
larger copy costs more to fetch and decode and shows nothing more there.

### Mistakes

A layout is checked when you install it, which refuses the file with the
reason, and again before it is drawn, which shows the problems in place of the
interface rather than an empty window. Every problem names its path:

    root.children[1].props: "rooms" takes no "color" (it takes plainNames)

That path and the `data-path` a node carries in the page (see *The
stylesheet*) name the same node two ways: `root.children[1].children[0]` is
`root.1.0`.

### Your layout must be escapable

A layout decides what is on the screen, so one that offers no way out would
strand whoever installed it. Place the `settings` part wherever suits you. If
you place none, Sonora draws a small **Settings** button in the bottom corner
over your layout. It is not an error — it is there so that choosing a theme is
never a one-way door. It sits over whatever your layout has in that corner, so
a layout with no `settings` part should leave the bottom right clear. A
`browse` part in that corner has its Alarms button under it, for one. The
button is `.pt-escape-button` and the panel it opens is `.pt-escape-panel`;
they are painted from `--t-accent`, `--t-accent-fg`, `--t-surface`, `--t-fg`,
and `--t-border-strong`.

When someone chooses your theme and presses *Apply*, it opens on the theme
chooser: a `settings` part you placed is scrolled into view, and without one
the Settings button opens with its chooser showing.

### Overlays are not yours

Dialogs, sheets, transient messages, and the Mini Controller are not part of a
layout, and a theme without code cannot bring its own; when a part asks to
open one, Sonora answers.

## Tokens

A token is a named value, almost always a color. Set them in `tokens`, and
each is published as a CSS custom property that the interface reads:

```json
"tokens": { "bg": "#0b1120", "fg": "#dbe6ff" }
```

```css
.dk-pane { background: var(--t-bg); color: var(--t-fg); }
```

Most of a theme is choosing values. These are the ones the parts read when
they draw your theme, and what each paints.

| token | paints |
| --- | --- |
| `--t-bg` | the window behind everything |
| `--t-fg` | text, and the thumb of every slider |
| `--t-fg-muted` | second lines, labels, anything deliberately quieter |
| `--t-fg-dim` | quieter still: hints, disabled text, the search field's placeholder, the thumb of a disabled slider |
| `--t-surface` | pane footers, menus, the search field, the Group Rooms button on a tile, the narrow tab row |
| `--t-surface-hover` | a footer button or the Group Rooms button under the pointer |
| `--t-border` | ordinary rules and edges, and the hairline under each pane's header |
| `--t-border-strong` | edges that need to be seen: the search field, the Group Rooms button, the Settings panel |
| `--t-accent` | the Settings button, the search field's edge while it has the focus, the place a dragged track will land |
| `--t-accent-fg` | text drawn on the accent |
| `--t-focus` | the keyboard focus ring |
| `--t-font` | the interface font stack |
| `--t-header-top`, `--t-header-bottom`, `--t-header-rule` | the bar at the top of each pane: a fade from the first to the second, with a rule of the third along its foot. Set all three or the bar is not drawn. |
| `--t-strip-top`, `--t-strip-mid`, `--t-strip-bottom` | the transport bar, a fade through the three. Set all three or the bar has no fill. |
| `--t-slider-track`, `--t-slider-fill` | a volume slider and the progress bar: the rail, and the part behind the thumb |
| `--t-thumb` | scrollbars |
| `--t-info` | the "nothing here" messages and the links in a notice |
| `--t-critical` | a portable room's battery at 10% or less |

Leave one out and what it paints has no color of its own: an unset
`--t-slider-track` is a slider with no rail, and an unset `--t-header-top` is
a header with no bar. Nothing falls back to a color Sonora chose.

Rows and tiles take `--t-tile`, `--t-tile-edge`, `--t-tile-hover`,
`--t-tile-hover-edge`, `--t-tile-selected`, `--t-tile-selected-edge`,
`--t-tile-selected-fg`, `--t-row-hover`, `--t-row-selected`,
`--t-row-selected-edge` and `--t-row-playing`. A room's tile is
filled with `--t-tile` under a 25px fade from its `-edge` color at the top,
so an edge is a highlight across the tile's head rather than a border; give
it the same value as the fill for a flat tile. `--t-tile-hover` and its
`-hover-edge`, and `--t-tile-selected` and its `-selected-edge`, do the same
for the tile under the pointer and the room in view. `--t-row-hover` is a
queue or browse row under the pointer, `--t-row-selected` a selected one and
the row of a menu under the pointer, and `--t-row-playing` the queue row that
is playing.

`--t-tile-selected-fg` is the one to watch: it is the text of the room in
view, and without it that text is `--t-fg`. A theme whose selected tile is the
opposite of its surfaces, dark on a light theme or light on a dark one, must
set it or the room's name disappears into its tile. In a stylesheet the room in
view is `.dk-tile[aria-pressed='true']`.

`GET /api/themes/reference` lists every one of these under `tokens.read`.
Beside it, `tokens.core` is the set most of Sonora's own themes define and
`tokens.all` is every name any of them reads. Those two describe the built-in
themes, which draw themselves: a name in them that is not in `tokens.read`
(`--t-radius`, `--t-shadow`, `--t-mono`, `--t-good`, and the `--t-win-…` family
among them) does nothing in a theme installed from a file unless your own
stylesheet reads it.

Any token you set is published whether or not the interface reads it, so you
can use `var(--t-whatever)` in your own stylesheet for values of your own.

## The stylesheet

You may not need one. Between the layout and the tokens, `theme.json` has
already said what is on screen and what color it is; `theme.css` is for the
rest — radius, borders, spacing, type, shadows, and hiding or reshaping
something the tokens have no word for.

It is plain CSS, applied to the whole document while your theme is worn. There
is no build step, no preprocessor and no scoping done for you.

Scope every rule to your own theme, by the attribute on the root element:

```css
:root[data-theme='midnight'] .dk-tile { border-radius: 10px; }
```

Scope it that way rather than by one of your layout's own nodes. A dialog is
drawn beside your layout, not inside the part that opened it, so a rule that
starts at `.pt-part-rooms` or a `data-path` never reaches it. The attribute on
the root reaches everything.

Sonora's own rules for these parts carry no weight in the cascade, so a rule
scoped this way wins without `!important`. The one exception is a size your
layout set: a node's `width`, `height`, and `grow` are written on the element
itself, and a stylesheet needs `!important` to override them.

The renderer gives you stable hooks. The root is `.pt-root`; every region is
`.pt-region` plus `.pt-column`, `.pt-row` or `.pt-stack`; every part is
`.pt-part` plus `.pt-part-rooms`, `.pt-part-queue` and so on.

Each node also carries a `data-path` naming its position in your layout: the
root is `root`, its children are `root.0`, `root.1` and so on, and a child of
`root.2` is `root.2.0`. The number is the node's place in the `children` array
you wrote, so a sibling hidden by a `when` leaves its number unused rather than
shifting the others. A rule can therefore reach one node without treating every
part alike:

```css
:root[data-theme='midnight'] [data-path='root.2.0'] { border-right: 2px solid var(--t-accent); }
```

Inside a part, the class names are Sonora's own, prefixed `dk-`. There are
several hundred; these are the ones worth knowing, by the part they are in.

| part | class | |
| --- | --- | --- |
| any | `.dk-pane` | a pane's whole column |
| any | `.dk-header` | the bar at the top of a pane |
| any | `.dk-header-title` | its title |
| any | `.dk-footer` | the bar at the bottom of a pane |
| any | `.dk-scroll` | the scrolling area inside a pane |
| any | `.dk-empty` | the "nothing here" message |
| any | `.dk-popover` | a menu opened from a control or a right click |
| any | `.dk-popover button[role='menuitem']` | a row in one, with `hr.dk-popover-sep` between groups of them |
| `rooms` | `.dk-tile` | one room |
| `rooms` | `.dk-tile[aria-pressed='true']` | the room in view |
| `rooms` | `.dk-tile-now` | a tile's second line: what the room is playing |
| `rooms` | `.dk-tile-group` | the Group Rooms button every tile carries |
| `rooms` | `.dk-tile-indicator` | its playing/paused mark |
| `rooms` | `.dk-tile-battery` | a portable room's battery: a `.sn-battery-glyph` and `.sn-battery-text`, with `data-low` at 10% or less and `data-charging` on wall power |
| `rooms` | `.dk-rooms-list` | the list of them |
| `nowPlaying` | `.dk-now` | the whole pane |
| `nowPlaying` | `.dk-now-art` | the artwork |
| `nowPlaying` | `.dk-now-info` | title, artist, album |
| `nowPlaying` | `.dk-now-line` | one line of that |
| `queue` | `.dk-row` | one track; `.dk-row[aria-current='true']` is the one playing and `[aria-selected='true']` a selected one |
| `browse` | `.dk-browse-row` | one row of music |
| `browse` | `.dk-browse-art` | its picture |
| `browse` | `.dk-browse-section` | a group of rows under a heading |
| `transport` | `.dk-strip-controls` | the transport buttons |
| `transport` | `.dk-btn-play` | the play button, and `-prev`, `-next` beside it |
| `transport` | `.dk-strip-progress` | the progress rail |
| `transport` | `.dk-strip-search` | the search field |
| `transport` | `.dk-slider` | a volume slider, with `.dk-slider-track` and `.dk-slider-fill` inside it |
| `transport` | `.dk-mode` | shuffle, repeat, crossfade, and EQ |
| `paneSwitch` | `.dk-pane-switch` | the tab row; the chosen tab is `button[aria-selected='true']` |
| `settings` | `.pt-settings` | the whole part, with its heading in an `h2` |
| `settings` | `.dk-field` | one labeled row: Language, Theme, Appearance |
| `settings` | `.theme-pill` | a Light, Dark, or System button; the chosen one is `[aria-pressed='true']` |
| `settings` | `.dk-theme-preview` | the chosen theme's screenshot |
| `settings` | `.dk-theme-actions` | the row holding Apply (`.theme-apply`) |
| `settings` | `.pt-settings-about` | the About Sonora button |

That table is the part you are likely to want. `GET /api/themes/reference` on
your own Sonora has every one of them under `classes`, grouped the same way,
and under `styled` the ones Sonora's own stylesheet paints, which are the ones
worth reaching for first; the browser's inspector on your running theme is the
other way to find one.

Three things the table cannot show:

**The selected tile's second line is dimmed.** `.dk-tile-now` is drawn in
`--t-fg-muted` on every tile, the room in view included. On a selected tile
that is the opposite of your surfaces, it needs a rule of its own:

```css
:root[data-theme='midnight'] .dk-tile[aria-pressed='true'] .dk-tile-now { color: inherit; }
```

**Dialogs do not read your tokens.** Group Rooms, Info & Options, and Pause
All open as a light window with dark text in every theme installed from a
file: `.dk-window`, with `.dk-window-title` across its top and
`.dk-window-body` under it, over a `.dk-modal-backdrop`. Its frame is safe to
restyle: the corner radius, the shadow, the border, the backdrop. Recoloring
its background is not, unless you also recolor everything a dialog can hold,
because the text inside stays dark.

**A picture in a `data:` URL cannot read a token.** An SVG written into a
`url("data:…")` is a separate document, so `var(--t-fg)` inside it means
nothing and its colors are whatever you typed. A theme with a light and a dark
variant needs the picture twice, one rule per `data-variant` (see *Light and
dark*).

Prefer a token to a rule wherever one exists. A color written into CSS is a
color that will not follow your light and dark variants, and will not be
there for the next thing Sonora draws with it.

## Light and dark

Settings offers Light, Dark or System. A theme takes part by declaring
`variants`: a light and a dark set of tokens laid over its base.

```json
"variants": {
  "light": { "tokens": { "bg": "#fdf6e3", "fg": "#657b83" }, "colorScheme": "light" },
  "dark":  { "tokens": {}, "colorScheme": "dark" }
}
```

Only the tokens that differ need listing. Add `thumbnail-light.webp` and
`thumbnail-dark.webp` to the archive and the chooser shows what each button
means. While a variant is
worn, `data-variant="light"` or `"dark"` is set on the root, so your stylesheet
can key rules on it:

```css
:root[data-variant='light'] .dk-pane { background: #eee8d5; }
```

Scope those rules to your theme as well, as
`:root[data-theme='midnight'][data-variant='light']`.

With the setting on System, the variant follows the device: `data-variant` is
`light` or `dark` according to the operating system's own setting, and changes
when that does. `data-appearance` carries the same resolved answer, `light` or
`dark`, whether or not your theme has a variant for it. A theme with no
`variants` has one look and keeps it, and `data-variant` is not set at all.

The top-level `tokens` and `colorScheme` are the base. A variant's tokens are
laid over the base tokens, and its `colorScheme` (which defaults to the
variant's own name) replaces the base one while it is worn. A theme that
declares only a `light` variant wears its base when the setting says Dark.

## Themes with their own code

A theme can bring a `theme.js` and draw everything itself, the way the themes
that come with Sonora do. That is how a theme gets its own navigation, its own
player, or a screen no layout can describe.

Everything it uses comes from the theme engine it names, and is listed with its
arguments in [docs/THEME-ENGINE.md](docs/THEME-ENGINE.md). Search that file before
you write a call; do not work from memory or from how another project does it.

Think about whether you need it. Before it runs, each person who chooses your
theme is told that it can do anything they can do in Sonora, and is asked
whether they trust you. They are asked again each time they install a new
version. It does not run inside Home Assistant at all. A theme made of data
asks nothing of anyone.

### What you write

A folder like the ones in [`app/themes`](app/themes), which are the best
examples there are:

    midnight/
    ├── theme.json
    ├── index.jsx        the theme
    ├── midnight.css     imported by index.jsx, along with anything else
    └── thumbnail.webp

`theme.json` has no `layout`, and names an engine that runs code:

```json
{
  "themeEngine": "1.3",
  "id": "midnight",
  "name": "Midnight",
  "version": "1",
  "description": "Blue-black, with the queue down the side.",
  "repository": "https://github.com/you/midnight",
  "colorScheme": "dark"
}
```

`index.jsx` has a default export. Only `Shell` is required:

| | |
| --- | --- |
| `Shell` | The React component that draws the whole page. It is given no props. |
| `tokens` | The same tokens as in `theme.json`. Shared components, like the theme chooser, draw themselves with these. |
| `variants` | `{ light: { tokens, colorScheme }, dark: { tokens, colorScheme } }`, for a theme with both. |
| `strings` | Words of your own, by language: `{ 'en-US': { 'mn.greeting': 'Hello' } }`. A language you leave out gets the English. Begin each key with a prefix of your own. |
| `localOutput` | `false` to leave out "This browser", the room that plays in the page. |

`id`, `name`, `version`, and `description` come from `theme.json`, not from here.

### A complete example

This works as it stands, and shows how the pieces fit together:

```jsx
import React, { useEffect, useRef, useState } from 'react'
import { useSystem } from '../frontend/src/lib/store.jsx'
import { useI18n } from '../frontend/src/i18n/index.jsx'
import { useShellSelection } from '../frontend/src/lib/shellSelection.js'
import { useThemeLanding } from '../frontend/src/lib/theme.jsx'
import { useElapsed } from '../frontend/src/lib/useElapsed.js'
import { useQueue } from '../frontend/src/lib/useQueue.js'
import { canAct, nextTransport, togglePlay } from '../frontend/src/lib/transport.js'
import { describeNowPlaying, formatDuration } from '../frontend/src/lib/format.js'
import { groupTitle } from '../frontend/src/lib/groups.js'
import Art, { nowPlayingArt } from '../frontend/src/components/Art.jsx'
import AboutSonora, { useAboutRequest } from '../frontend/src/components/AboutSonora.jsx'
import ThemeChooser from '../frontend/src/components/ThemeChooser.jsx'
import UpdateNotice from '../frontend/src/components/UpdateNotice.jsx'
import './midnight.css'

function Shell() {
  const { zones, connected, actions, notices, dismiss } = useSystem()
  const { t } = useI18n()
  const { activeZone, activeGroup, visibleGroups, select } = useShellSelection({ byMember: true })
  const [settings, setSettings] = useState(false)
  const [about, setAbout] = useState(false)
  useThemeLanding(() => setSettings(true))
  useAboutRequest(() => setAbout(true))

  return (
    <div className="mn-root">
      <nav className="mn-rooms" aria-label={t('desk.rooms.title')}>
        {visibleGroups.map((group) => (
          <button key={group.id} type="button" aria-pressed={group.id === activeGroup?.id}
                  onClick={() => select(group.coordinator)}>
            <strong>{groupTitle(group, zones, t)}</strong>
            <span>{describeNowPlaying(group.transport, t).primary}</span>
          </button>
        ))}
        <button type="button" onClick={() => setSettings((open) => !open)}>{t('common.settings')}</button>
      </nav>
      <main className="mn-main">
        {!connected && <p role="status">{t('common.reconnecting')}</p>}
        {settings && (
          <section className="mn-settings">
            <ThemeChooser />
            <button type="button" onClick={() => setAbout(true)}>{t('about.menu')}</button>
          </section>
        )}
        {!settings && activeZone && <Player zone={activeZone} />}
        {!settings && activeZone && <Queue zone={activeZone} />}
      </main>
      <div className="mn-notices" role="alert">
        {notices.map((notice) => (
          <p key={notice.id}>
            {t(notice.titleKey)} {notice.detail || (notice.detailKey ? t(notice.detailKey, notice.detailParams) : '')}
            <button type="button" onClick={() => dismiss(notice.id)}>{t('common.close')}</button>
          </p>
        ))}
      </div>
      <FolderLogin />
      {about && <AboutSonora onClose={() => setAbout(false)} />}
      <UpdateNotice />
    </div>
  )
}

// A song of the music library is to play in "This browser", and Sonora has no login for its
// folder. The texts are in the reader's language already.
function FolderLogin() {
  const { libraryLogin } = useSystem()
  return libraryLogin ? <LoginForm key={libraryLogin.folder} asked={libraryLogin} /> : null
}

function LoginForm({ asked }) {
  const { t } = useI18n()
  const [user, setUser] = useState(asked.username)
  const [password, setPassword] = useState('')
  useEffect(() => { asked.shown() }, [])
  return (
    <form className="mn-login" role="dialog" aria-label={asked.title}
          onSubmit={(event) => { event.preventDefault(); asked.submit(user, password) }}>
      <h2>{asked.title}</h2>
      <p>{asked.body}</p>
      <label>{t('desk.library.username')}
        <input value={user} autoFocus autoCapitalize="none" onChange={(event) => setUser(event.target.value)} />
      </label>
      <label>{t('desk.library.password')}
        <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
      </label>
      <p role="status">{asked.error || asked.keeps}</p>
      <button type="submit" disabled={asked.busy || !user}>{t('common.ok')}</button>
      <button type="button" onClick={asked.cancel}>{t('common.cancel')}</button>
    </form>
  )
}

function Player({ zone }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone.transport
  const { elapsed, duration, live } = useElapsed(tr)
  const { primary, secondary } = describeNowPlaying(tr, t)
  return (
    <section className="mn-player">
      <Art src={nowPlayingArt(zone.host, tr)} size={320} className="mn-cover" fade />
      <h1>{primary}</h1>
      <p>{secondary}</p>
      {duration > 0 && !live && (
        <p className="mn-time">
          {formatDuration(elapsed)}
          <progress max={duration} value={elapsed} aria-label={t('common.seek')} />
          {formatDuration(duration)}
        </p>
      )}
      <p className="mn-keys">
        <button type="button" disabled={!tr.can_previous} onClick={() => actions.previous(zone.uuid)}>{t('common.previous')}</button>
        <button type="button" disabled={!canAct(tr)} onClick={() => togglePlay(actions, zone)}>{t(`common.${nextTransport(tr)}`)}</button>
        <button type="button" disabled={!tr.can_next} onClick={() => actions.next(zone.uuid)}>{t('common.next')}</button>
      </p>
      <Volume zone={zone} />
    </section>
  )
}

// What the slider shows while it is dragged is its own. The speakers are told
// at most ten times a second, and always the last place it came to rest.
function Volume({ zone }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const [held, setHeld] = useState(null)
  const timer = useRef(null)
  const wanted = useRef(0)
  const move = (level) => {
    setHeld(level)
    wanted.current = level
    if (timer.current) return
    timer.current = setTimeout(() => { timer.current = null; actions.setGroupVolume(zone.uuid, wanted.current) }, 100)
  }
  return (
    <input type="range" min="0" max="100" aria-label={t('desk.transport.groupVolume')} disabled={zone.fixed_output}
           value={held ?? zone.group_volume} onChange={(event) => move(Number(event.target.value))}
           onPointerUp={() => setHeld(null)} onBlur={() => setHeld(null)} />
  )
}

function Queue({ zone }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const { items, total } = useQueue(zone, { count: 50 })
  const current = zone.transport.source === 'queue' ? zone.transport.track_number : 0
  return (
    <section className="mn-queue">
      <h2>{t('desk.queue.title')} ({total})</h2>
      <ol>
        {items.map((item, index) => (
          <li key={`${item.id}-${index}`} aria-current={index + 1 === current || undefined}>
            <button type="button" onClick={() => actions.seekTrack(zone.uuid, index + 1)}>
              <Art src={item.art} size={40} />
              <span>{item.title}<small>{item.artist}</small></span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default {
  Shell,
  tokens: {
    bg: '#0b1120', surface: '#111a2e', 'surface-hover': '#1b2740', border: '#1e2b47', 'border-strong': '#33486f',
    fg: '#dbe6ff', 'fg-muted': '#8ea2c8', 'fg-dim': '#8ea2c8', accent: '#4f8dff', 'accent-fg': '#0b1120', focus: '#dbe6ff',
    font: 'system-ui, sans-serif',
  },
}
```

`midnight.css`:

```css
.mn-root { display: grid; grid-template-columns: 260px 1fr; height: 100dvh; background: var(--t-bg); color: var(--t-fg); font-family: var(--t-font); }
.mn-root button { font: inherit; color: inherit; background: var(--t-surface); border: 1px solid var(--t-border-strong); border-radius: 8px; padding: 8px 12px; cursor: pointer; }
.mn-root button:hover:not(:disabled) { background: var(--t-surface-hover); }
.mn-root button:disabled { opacity: 0.45; cursor: default; }
.mn-root :focus-visible { outline: 2px solid var(--t-focus); outline-offset: 2px; }
.mn-rooms { display: flex; flex-direction: column; gap: 8px; padding: 16px; overflow-y: auto; }
.mn-rooms button { display: grid; gap: 2px; text-align: left; }
.mn-rooms button[aria-pressed='true'] { background: var(--t-accent); color: var(--t-accent-fg); }
.mn-rooms span { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mn-main { min-width: 0; padding: 24px; overflow-y: auto; }
.mn-player { text-align: center; }
.mn-cover { display: block; margin: 0 auto; width: 320px; height: 320px; max-width: 100%; object-fit: cover; border-radius: 12px; }
.mn-time, .mn-keys { display: flex; justify-content: center; align-items: center; gap: 12px; }
.mn-queue ol { list-style: none; margin: 0; padding: 0; }
.mn-queue button { display: flex; align-items: center; gap: 12px; width: 100%; border-color: transparent; background: none; text-align: left; }
.mn-queue li[aria-current] button { background: var(--t-surface); }
.mn-queue img, .mn-queue svg { width: 40px; height: 40px; flex: none; object-fit: cover; }
.mn-queue small { display: block; color: var(--t-fg-muted); }
.mn-login { position: fixed; inset: 0; margin: auto; width: min(360px, calc(100vw - 32px)); height: fit-content; display: grid; gap: 12px; padding: 20px; background: var(--t-surface); border: 1px solid var(--t-border-strong); border-radius: 12px; }
.mn-login h2, .mn-login p { margin: 0; }
.mn-login input { width: 100%; box-sizing: border-box; font: inherit; color: inherit; background: var(--t-bg); border: 1px solid var(--t-border-strong); border-radius: 8px; padding: 8px 12px; }
.mn-notices { position: fixed; right: 16px; bottom: 16px; max-width: 360px; }
.mn-notices p { padding: 12px; background: var(--t-surface); border: 1px solid var(--t-border-strong); border-radius: 8px; }
@media (max-width: 700px) {
  .mn-root { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
  .mn-rooms { flex-direction: row; overflow-x: auto; }
  .mn-rooms button { flex: none; max-width: 180px; }
}
```

Import Sonora's own modules by a path ending in `frontend/src/` and the file,
as here. It does not matter where your folder is. They are not copied into your
theme: it uses the ones in the page, and so the same rooms and the same state.
Import React as usual. Any other package is built into your theme.

### What every theme owes the person using it

Sonora draws none of these for a theme with code. Most are one or two lines in
the example:

- **A way out.** A `ThemeChooser` somewhere people can find it. Without one, the
  only way out is the Ctrl+Y switcher (Command+Y on a Mac).
- **`useThemeLanding`**, to open the page with the chooser when someone has just
  put your theme on from it.
- **Notices.** When a speaker refuses something, `useSystem().notices` says so.
  Show each one, with a way to call `dismiss(id)`. Without this, a refused press
  looks like a broken button.
- **`connected`.** When it is false, what is on screen may be out of date. Say so.
- **`libraryLogin`.** The first song from a music folder may need that folder's
  username and password before it can play in "This browser". Until it has them,
  `useSystem().libraryLogin` holds the question. Show it, as `FolderLogin` does in
  the example. Without this, those songs don't play in your theme, and Sonora
  tells people so. A theme with `localOutput: false` doesn't need it.
- **`AboutSonora`**, opened by `useAboutRequest` and from somewhere of your own.
- **`UpdateNotice`**, which says when there is a new Sonora.

### How Sonora behaves

These cause most of the bugs in a new theme:

- **Playback belongs to the group's leader.** Get the room in view from
  `useShellSelection()`, which gives `activeZone` as the leader. Send `play`,
  `next`, `seek`, and the like there. Read `transport` from there too.
- **`volume` is one room and `group_volume` is all of them.** `setVolume` and
  `setGroupVolume` match. For a room on its own they are the same.
- **Not everything can be paused, skipped, or moved through.** Use `canAct` and
  `nextTransport` for the play button, and `transport.can_next`, `can_previous`,
  and `can_seek` for the others. Radio has no length: `useElapsed` gives
  `live: true` and a `duration` of 0.
- **The cover of what is playing comes from `nowPlayingArt`.** An item in a list, like
  a queue, has an `art` that is ready to use. Draw either with `Art`, which copes
  with covers that are missing, slow, or on the speaker itself.
- **Nothing is ever certain to be there.** A house can have no speakers playing,
  one room, or two systems. `title` can be empty while a station plays;
  `describeNowPlaying` handles that, and gives `{ primary, secondary }`.
- **Lists are long.** A queue can hold thousands of songs. `useQueue` reads the
  first 500 and `more()` reads on. Draw what is in view with `useQueueRows`.
- **Do not poll.** `useSystem()` updates by itself when anything changes.
- **Words are already translated.** `t('common.play')` and hundreds more are in
  the reference under *Words*. Use those before writing your own.

### Building it

You need [Node.js](https://nodejs.org) 22 or later and a copy of Sonora's
source:

    git clone https://github.com/Bretteroo/Sonora.git
    cd Sonora/app/frontend && npm ci && cd ..
    node theme-kit/build.mjs path/to/midnight midnight.zip

That gives you a .zip to install like any other. It has to stay under 2 MB. The
kit builds for the engine of the copy it comes from, and stops with the name of
anything the engine does not offer. To build for engine 1.2, which works on older
Sonoras too, use the kit of version 1.5.1: `git checkout v1.5.1`.

To see your changes, build, install the .zip, and reload the page. Sonora asks
before it runs each new build.

### What you can rely on

The theme engine's number, and nothing else. What engine 1.3 offers is listed in
[`app/backend/theme_engine.json`](app/backend/theme_engine.json): Sonora's
modules and what each one exports, the calls on `api`, the speaker `actions`, and
the wording Sonora has already translated. All of it stays, under the same
names, in every 1.x engine. The build refuses anything that is not on the list.

Anything else in Sonora can change at any time: how its components are built
inside, their class names, and its files that are not listed. If you need
something that is missing, copy it into your theme, or open a
[discussion](https://github.com/Bretteroo/Sonora/discussions) about adding it.

### What your theme cannot do

While a theme's own code runs, and until the page is next loaded, the page
cannot reach other servers. Requests, pictures, fonts, frames, and media from
elsewhere are blocked, apart from what Sonora's own themes use: LRCLIB for lyrics,
and YouTube for Karaoke Machine. Cover art and stations still work, because
Sonora fetches them for you. `eval` and scripts written into the page are blocked
too.

If your theme freezes the page as it starts, Sonora does not start it again
without asking. If it fails to start, the reason is shown.

### Being trusted with it

- **Publish the source,** in the same repository as the .zip, so that anyone can
  read what they are about to run and build it themselves. Do not minify or
  scramble it there.
- **Say what it does** that a person might not expect, such as changing the
  volume by itself.
- **Keep it small.** Each package you build in is more for people to trust.

## When Sonora refuses it

A refusal is a 400 with the reason in `detail`. Fix the one thing it names and
install again.

| It says | Do this |
| --- | --- |
| `themeEngine must look like "1.2"` | Write it as text with two numbers: `"1.0"`. |
| `a theme declares themeEngine, not format` | Rename the field. |
| `this theme is written for theme engine 2.0; this Sonora has 1.3` | The major number has to match. |
| `a theme with code needs theme engine 1.2 or later` | Set `themeEngine` to `1.2` or `1.3`. |
| `...which needs a newer Sonora` | Update Sonora, or build with an older kit. |
| `id must be 3-32 characters...` | Lowercase letters, digits, and hyphens, starting and ending with a letter or digit. |
| `version must look like 1, 1.2 or 1.2.3` | Numbers and dots only. No `v`, no `-beta`. |
| `repository must be the address of a repository on GitHub...` | `https://github.com/name/repository`, with nothing after it. |
| `a theme needs a layout of its own` | Add `layout`, or `theme.js`. |
| `this layout cannot be drawn: root...` | The path names the node. The rest says what it does not know. |
| `tokens must be a flat object of names to values` | No objects inside. Light and dark go in `variants`. |
| `the stylesheet loads from somewhere else` | Turn the file into a `data:` URL. Take out any `@import`. |
| `the stylesheet writes its own words into About Sonora` | Remove `content:` text from rules that name an `about-` class. |
| `a theme needs a screenshot of itself` | Add `thumbnail.webp` at the root of the .zip, not in a folder. |
| `the thumbnail is not a picture...` | Its contents do not match its type. Convert it; do not rename it. |
| `a theme archive needs a theme.json at its root` | You zipped the folder. Zip the files inside it. |
| `that file is too large to be a theme` (413) | Under 2 MB in all. Make the pictures smaller. |
| `theme_installed` (409) | Only with `?ask=1`: that `id` is already installed. |

The build kit has two of its own: `theme.json says themeEngine 1.1; this kit
builds for 1.3`, and `theme engine 1.3 does not offer: ...`, which lists what to
do without or copy into your theme.

If it installs and then looks wrong, open the browser's console and read the
first error.

## Before you publish it

- **Read every pane at every size.** Your layout reflows however you wrote it,
  and the parts inside it reflow below 937px on their own. Check at about 400px
  wide as well as full screen.
- **Check contrast with a measurement, not a look.** Anything you color with
  `--t-accent-fg`, `--t-tile-selected` or a `selected` rule deserves a number.
- **Hover, select and press every kind of row.** Rooms, browse rows, queue rows
  and menu items each have their own states, and a palette that works at rest
  can vanish under the pointer.
- **Open a menu and a dialog.** Right-click a queue row, then choose Info &
  Options. Both are drawn in your theme's page and neither is in your layout.
- **Try each appearance** if you declared variants: Light, Dark, and System.
- **Take the screenshot last,** once the theme looks the way you want it.

For a theme with its own code, also:

- **Reload with it on.** It should come back without errors in the console.
- **Try a house that is not the one you built it in:** one room, a group, nothing
  playing, a radio station, a soundbar playing TV, and an S1 and an S2 system
  together.
- **Work it with the keyboard alone,** and with a finger.
- **Switch to another theme and back,** while something plays in "This browser".

## Publishing your theme

Themes from other people are not added to Sonora itself. Publish yours as a
.zip in a public repository of your own. People download the file and install
it from their settings, you release updates whenever you like, and the work
stays under your name. A pull request that adds a theme to Sonora's own code
will be declined, however good the theme is. The gallery is the place for it:
see *Getting into the gallery*.

### Setting up the repository

Use one public GitHub repository per theme, with these at its root:

    midnight/
    ├── README.md        what it looks like, and how to install it
    ├── LICENSE          what other people may do with it
    ├── theme.json
    ├── theme.css
    ├── thumbnail.webp
    └── midnight.zip     the theme, ready to install

A theme with its own code has its source here in place of `theme.css`.

Name the repository in `theme.json`:

```json
"repository": "https://github.com/you/midnight"
```

Keep `theme.json` at the root, even though it is in the .zip as well. Sonora
may read the version from it, as described below.

In the README, show a screenshot or two and link straight to the .zip. These
steps can be copied as they are:

> 1. Download `midnight.zip`. Leave it zipped.
> 2. In Sonora, open the settings and find **Manage Themes**.
> 3. Choose **Install theme…** and pick the file.
> 4. Pick the theme in the list and press **Apply**.

Say which Sonora you tested with. If your theme uses pictures, fonts, or other
work that is not yours, check that you may share it, and credit whoever made
it.

### Releasing an update

1. Raise `version` in `theme.json`. Leave the `id` alone: a new `id` is a new
   theme, and nobody who has the old one will hear about it.
2. Build the .zip again, and install it over the old one to check it.
3. Commit the new files.
4. Publish a GitHub release tagged with the same version (`1.3` or `v1.3`), say
   what changed, and attach the .zip.

The release is optional. Without any releases, Sonora goes by the `version` in
the `theme.json` on your default branch. Once you have published one, Sonora
goes by your latest release, so publish one for every version after that.
Drafts and pre-releases are not counted.

### How people hear about it

Once a week, Sonora checks the repository of each installed theme that names
one. If the version there is higher than the installed one, **Update
available** appears beside the version number in the theme chooser, linked to
your repository. There is no other notice, and Sonora downloads nothing by
itself.

People then download the new .zip and install it the same way as before.
Sonora sees that the `id` is already installed and offers to replace the old
version.

If your update does not show up, check these:

- `repository` was in the version people already have. A theme installed
  without it is never checked.
- The new version is higher. `1.10` is above `1.9`, and `1.2` is the same as
  `1.2.0`.
- The release tag is only a version, with or without a `v` in front.
  `midnight-1.3` is not read as one.
- With no releases, the `id` in the repository's `theme.json` matches the
  installed theme's.

A check happens about two minutes after Sonora starts, and then every seven
days, so restarting your own Sonora is the quick way to test this.

### Getting into the gallery

The [theme gallery](THEME-GALLERY.md) lists themes by other people. Each
entry is a screenshot, a title, and one paragraph, all written by the theme's
author.

Your theme needs to be in a public repository, install in the current Sonora,
and name its `repository` in `theme.json`. Then:

1. [Fork Sonora](https://github.com/Bretteroo/Sonora/fork) and make a branch
   for your entry.
2. Add your screenshot to `docs/theme-gallery/`, named for your theme's `id`:
   `midnight.webp`. Use a WebP picture, 1280 pixels wide or more and under
   500 KB. Show the whole window, with nothing private in it: room names,
   account names, and playlists all show.
3. Add your entry to `THEME-GALLERY.md`, in alphabetical order. The page
   has one to copy.
4. Open the pull request with the gallery's own form. This address does that,
   with your GitHub name and your branch filled in:
   `https://github.com/Bretteroo/Sonora/compare/main...YOU:Sonora:BRANCH?expand=1&template=theme-gallery.md`

Change nothing else in the pull request. Each one is looked at by hand, so it
may take a while. You do not need another one when you release an update, only
if your entry itself should change.
