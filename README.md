<div align="center">
<img src="docs/sonora-wordmark.png" alt="Sonora" width="75%">

**A self-hosted web controller for Sonos systems**

<p>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-1e5aa8?style=flat-square" alt="license: AGPL-3.0-only"></a>
<img src="https://img.shields.io/badge/Sonos-S1%20%7C%20S2-000000?logo=sonos&logoColor=white&style=flat-square" alt="Sonos: S1 and S2">
<img src="https://img.shields.io/badge/Python-%E2%89%A5%203.11-3776AB?logo=python&logoColor=white&style=flat-square" alt="Python 3.11 or newer">
<img src="https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white&style=flat-square" alt="FastAPI: backend">
<img src="https://img.shields.io/badge/React-19-1f6f8b?logo=react&logoColor=white&style=flat-square" alt="React: 19">
<img src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white&style=flat-square" alt="Vite: 8">
</p>

<p>
<a href="https://ko-fi.com/bretteroo"><img src="https://img.shields.io/badge/-Support%20Sonora-13C3FF?style=flat-square&labelColor=555555&logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0iI2ZmZmZmZiIgZD0iTTEyIDIxcy03LjQtNC41LTkuNC05LjFDMS4xIDguMyAzLjMgNC42IDcgNC42YzIgMCAzLjYgMS4xIDUgMi45IDEuNC0xLjggMy0yLjkgNS0yLjkgMy43IDAgNS45IDMuNyA0LjQgNy4zQzE5LjQgMTYuNSAxMiAyMSAxMiAyMXoiLz48L3N2Zz4=" alt="Support Sonora"></a>
</p>

---

_Sonora gives you more ways to play._

[📚 Features](#-features) | [🎨 Themes](#-themes) | [🚀 Get Started](#-get-started) | [💙 Contributions](#-contributions) | [👏🏻 Credits](#-credits) | [🔒 License](#-license)

</div>

---

#  <img src="app/frontend/src/assets/sonora.png" style="height: 1.5em;"> Sonora

Sonora is the Sonos controller you've always wanted.

<img src="docs/screenshots/liquidglass/spread.webp" alt="Liquid Glass theme: Home, Now Playing and a music service">

Sonora's browser-based approach _finally_ brings desktop control to Linux users and web control to _all_ Sonos devices.

Most features included in Sonos' desktop and web apps are included in Sonora...plus some new ones!

A human designed Sonora and Claude Code built it.

Sonora is not affiliated with Sonos, Inc. and was created by an enthusiastic end user.

---

## 📚 Features

- 🔊 **S1 and S2 in one controller**
  - Control every Sonos speaker ever made from a single app.  (Room groupings and music services remain separate.)
- 🖥️ **Any browser, any screen**
  - Responsive design. No client to install. Linux users finally have a way to play!
- 🎨 **Theme engine**
  - Sonora comes with several themes, including three relatively close recreations of Sonos' own Windows, Mac, and web apps.
- 🎵 **All your music**
  - Enjoy streamed music services, local libraries, Sonos Favorites, and all your old playlists.
- 🎤 **Lyrics**
  - Follow along with the words to whatever's playing, timed to the music where possible.
- 🏠 **Every room**
  - Grouping, volume, EQ, sleep timers, and alarms (which can start a scene) are all included.
- 🎬 **Scenes**
  - One tap sets up the whole evening: which devices play, what they play, and the volume and tone levels for each.
- 📱 **A new virtual speaker: "This browser"**
  - Play audio through your browser as if it were one more room.
- 🧭 **S2 upgrade advisor**
  - Find out what it would take to upgrade your system to S2 or S2.1.
- 🌐 **VPN-Friendly**
  - Control speakers when you're away from home over your existing VPN connection
- 🩺 **Diagnostics**
  - View response times and radio conditions for every room to troubleshoot connection issues.
- 🏡 **Local first**
  - Talks to your speakers on your own network. Signing in to Sonos is optional, as it is on their apps.
- 🗣️ **Multilingual**
  - Twenty languages.
- ⚖️ **AGPL-3.0-only**
  - Because free software should stay that way.
- 🤖 **Guaranteed Non-Slop**
  - I built this because I wanted it for myself.  I use it daily, and it is good.

## 🚀 Get Started

Sonora needs to be installed on your home network on any machine that has access to your Sonos devices. Sonora is lightweight and runs well on even an older Raspberry Pi.

Docker is the recommended way to run Sonora: one command to install, one to update, and nothing else to set up on the machine.

If you run Home Assistant or Unraid, Sonora can also be installed as an app there.

Images are provided for `linux/amd64` and `linux/arm64`. Sonora is lightweight enough to run on an older Raspberry Pi.

<details>
<summary><strong>Install With Docker (recommended)</strong></summary>

### Install Sonora
* Install [Docker Engine](https://docs.docker.com/engine/install/) with [Docker Compose](https://docs.docker.com/compose/install)
  - If you're on macOS, enable Host Networking within Docker Desktop - it's disabled by default.
* Download [`docker-compose.yml`](docker-compose.yml) into a folder of its own.
* Then, from the folder holding `docker-compose.yml`:

```
docker compose up -d
```

Find it at <http://localhost:50205>.  (Get it?)

### Future Updates

From the same folder:

```
docker compose pull && docker compose up -d
```
</details>

<details>
<summary><strong>Install in Home Assistant</strong></summary>

You'll need Home Assistant OS or a Supervised install. Container and Core installs can't run apps, so use Docker there instead.

### Install Sonora
* In Home Assistant, go to **Settings > Apps** and choose **Install App**.
* Open the **⋮** menu at the top right, choose **Repositories**, and add `https://github.com/Bretteroo/Sonora`.
* Find **Sonora** in the store, then install and start it.
* Turn on **Show in sidebar**.

Sonora then appears in Home Assistant's sidebar for every user. Phones and other computers can also open it directly at <http://homeassistant.local:50205>, without signing in to Home Assistant.

### Future Updates

Home Assistant offers each new Sonora release as an app update, alongside its own updates.
</details>

<details>
<summary><strong>Install on Unraid</strong></summary>

### Install Sonora
* In Unraid, open the **Apps** tab. If it offers to install Community Applications, do that first.
* Search for **Sonora** and click **Install**.
* Click **Apply**. The defaults suit most servers.
* Open <http://your-server:50205>, or choose **WebUI** from Sonora's icon on the **Docker** tab.

### Future Updates

On the **Docker** tab, click **Check for Updates**, then **apply update** next to Sonora.
</details>

<details>
<summary><strong>Install Without Docker</strong></summary>

You'll need:
* Python 3.11 or newer, with its `venv` module. On Debian, Ubuntu and Raspberry
  Pi OS that's a separate package: `sudo apt install python3-venv`.
* Node.js 20.19 or newer (or 22.12 or newer), to build the interface.
* git.

### Install Sonora

```
sudo mkdir /opt/sonora
sudo chown $USER: /opt/sonora
git clone https://github.com/Bretteroo/Sonora.git /opt/sonora
cd /opt/sonora/app/frontend
npm ci
npm run build
cd /opt/sonora
python3 -m venv .venv
.venv/bin/pip install --require-hashes -r app/requirements.lock
```

### Future Updates

```
cd /opt/sonora && git pull
cd app/frontend && npm ci && npm run build
cd /opt/sonora && .venv/bin/pip install --require-hashes -r app/requirements.lock
sudo systemctl restart sonora
```

### Test it

```
cd /opt/sonora/app && /opt/sonora/.venv/bin/python -m backend
```

Find it at <http://localhost:50205> (Get it?).

This keeps its data (sign-ins, themes) in `~/.config/sonora`. The systemd service below keeps its own in `/var/lib/sonora`, so you'll sign in once more after switching to it. Sign-ins are encrypted and only open on the computer that saved them, so moving Sonora to another computer means signing in again, too.


### Make it persistent with systemd

Here's how to start Sonora when the machine boots (and keep it running) with systemd. 

If your OS doesn't use systemd, ask a robot how to do this.

Save this as `/etc/systemd/system/sonora.service`:

```
[Unit]
Description=Sonora
After=network-online.target
Wants=network-online.target

[Service]
DynamicUser=yes
StateDirectory=sonora
Environment=SONORA_DATA_DIR=/var/lib/sonora
WorkingDirectory=/opt/sonora/app
ExecStart=/opt/sonora/.venv/bin/python -m backend
Restart=on-failure
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes

[Install]
WantedBy=multi-user.target
```

Then `sudo systemctl daemon-reload && sudo systemctl enable --now sonora`.

Find it at <http://localhost:50205>

To use a different port, add `Environment=SONORA_WEB_PORT=<port>` to the `[Service]` section.
</details>

<details>
<summary><strong>Settings and Firewalls</strong></summary>

Sonora reads these from the environment when it starts. In `docker-compose.yml` they go under `environment:`, where `SONORA_WEB_PORT` is already set; in the systemd unit, as `Environment=` lines.

You shouldn't have to set any of these, ever, unless you've got some really unique shenanigans goin' on.

| Variable | Default | What it does |
| --- | --- | --- |
| `SONORA_WEB_PORT` | `50205` | The port the page is served on. |
| `SONORA_WEB_HOST` | `0.0.0.0` | The address to listen on. The default is every one. |
| `SONORA_EVENT_PORT` | `50206` | The port the speakers connect to with live updates. `0` picks any free port. |
| `SONORA_DATA_DIR` | `~/.config/sonora` | Where sign-ins, installed themes and caches are kept. `/data` in Docker. |
| `SONORA_ALLOWED_HOSTS` | | Extra names Sonora answers to, comma-separated, such as a reverse proxy's or a tunnel's (`sonora.example.net`, or `.example.net` for every name under it). Addresses, `localhost`, `.local` names and the machine's own name already work. |
| `SONORA_KEY_FILE` | `sign_ins.key` in the data folder | The key that encrypts your sign-ins. Keep it somewhere else, such as a Docker secret, if other people can read or back up your data folder. |
| `SONORA_LOG_LEVEL` | `INFO` | How much goes in the log. |

If the machine running Sonora has a firewall, it needs to let in:

* TCP `50205` (or your `SONORA_WEB_PORT`) from the devices you control it from.
* TCP `50206` (or your `SONORA_EVENT_PORT`) from the speakers. Without it Sonora still works, but it won't see changes made elsewhere until you reload.
* UDP from the speakers, which is how they answer when Sonora looks for them.

Docker's `network_mode: host` is required for the same reason: the speakers have to be able to reach Sonora, not just the other way round.
</details>

## 🎨 Themes

Sonora ships with over a dozen themes, selectable from within the Settings menu.  Ctrl+Y (Command+Y on a Mac) also opens up a floating theme selector for quick changes.

You can make your own themes, too! [THEMES.md](THEMES.md) shows how.

Themes made by other people will be listed in the [theme gallery](THEME-GALLERY.md).

<details open>
<summary><b>Coromar</b></summary>
<br>
Sonora's own default: light concrete, navy glass, tilt-up concrete walls, and stacked stone veneers. Inspired by the seaside office building Sonos calls home.
<br>
<br>
<img src="docs/screenshots/coromar/spread.webp" alt="Coromar theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/coromar/spread-mobile.webp" width="45%" alt="Coromar theme on a phone: Home and the full-screen player">
</details>

<details>
<summary><b>Sedona</b></summary>
<br>
Red rocks and a mesa horizon against a desert skyline. Gaze at sedimentary rock while you listen to progressive rock.
<br>
<br>
<img src="docs/screenshots/sedona/spread.webp" alt="Sedona theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/sedona/spread-mobile.webp" width="45%" alt="Sedona theme on a phone: Home and the full-screen player">
</details>

<details>
<summary><b>Outrun</b></summary>
<br>
A synthwave sunset, neon, lasers, and a nostalgic feeling. Quintessential Outrun.
<br>
<br>
<img src="docs/screenshots/outrun/spread.webp" alt="Outrun theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/outrun/spread-mobile.webp" width="45%" alt="Outrun theme on a phone: Home and the full-screen player">
</details>

<details>
<summary><b>Solarized</b></summary>
<br>
<a href="https://ethanschoonover.com/solarized/">Ethan Schoonover</a>'s famous palette for nerds.
<br>
<br>
<img src="docs/screenshots/solarized/spread.webp" alt="Solarized theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/solarized/spread-dark.webp" alt="Solarized theme in dark: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/solarized/spread-mobile.webp" width="70%" alt="Solarized theme on a phone: Home and the full-screen player, light and dark">
</details>

<details>
<summary><b>Hot Dog Stand</b></summary>
<br>
For the OGs. Windows 3.1's most infamous contribution to the world of UX. Ketchup, mustard, and a side of eye strain. Not recommended.
<br>
<br>
<img src="docs/screenshots/hotdog/spread.webp" alt="Hot Dog Stand theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/hotdog/spread-mobile.webp" width="45%" alt="Hot Dog Stand theme on a phone: Home and the full-screen player">
</details>

<details>
<summary><b>Liquid Glass</b></summary>
<br>
The visual design language made popular by Apple. Modern and clean. Floating panels of frosted, specular glass above a drifting mesh wallpaper, capsule controls, and concentric corners.
<br>
<br>
<img src="docs/screenshots/liquidglass/spread.webp" alt="Liquid Glass theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/liquidglass/spread-dark.webp" alt="Liquid Glass theme in dark: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/liquidglass/spread-mobile.webp" width="70%" alt="Liquid Glass theme on a phone: Home and the full-screen player, light and dark">
</details>

<details>
<summary><b>Sonofuture</b></summary>
<br>
The Sonos controller reimagined. Every room at a glance, with drag-to-group, and settings arranged by task. Every capability of the desktop apps, on shorter paths.
<br>
<br>
<img src="docs/screenshots/sonofuture/spread.webp" alt="Sonofuture theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/sonofuture/spread-dark.webp" alt="Sonofuture theme in dark: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/sonofuture/spread-mobile.webp" width="70%" alt="Sonofuture theme on a phone: Home and the full-screen player, light and dark">
</details>

<details>
<summary><b>Hi-Fi</b></summary>
<br>
Your house as a rack of audio components: a turning record, a glowing display, knobs, and a cassette deck for the queue. Brushed silver by day, black anodized at night.
<br>
<br>
<img src="docs/screenshots/hifi/spread.webp" alt="Hi-Fi theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/hifi/spread-dark.webp" alt="Hi-Fi theme in dark: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/hifi/spread-mobile.webp" width="70%" alt="Hi-Fi theme on a phone: Home and the full-screen player, light and dark">
</details>

<details>
<summary><b>Karaoke Machine</b></summary>
<br>
The karaoke aesthetic as foretold by 1990s LaserDisc players. A three-ring binder full of songs. Huge, chunky lyrics. Non sequitur video backgrounds.
<br>
<br>
This theme contains only the core elements needed to provide a solid karaoke experience. It is basic, yet emotionally powerful.
<br>
<br>
The songbook lists only your music library and any of your signed-in services that allow you to select songs by artist.
<br>
<br>
<img src="docs/screenshots/karaoke/spread.webp" alt="Karaoke Machine theme: the queue, the lyrics over a video, and the songbook">
<br>
<br>
<img src="docs/screenshots/karaoke/spread-dark.webp" alt="Karaoke Machine theme in dark: the queue, the lyrics over a video, and the songbook">
<br>
<br>
<img src="docs/screenshots/karaoke/spread-mobile.webp" width="70%" alt="Karaoke Machine theme on a phone: the lyrics with the full panel, and the songbook, light and dark">
</details>

<details>
<summary><b>Material Girl</b></summary>
<br>
Built on Google's Material 3 Expressive design system. Shape-shifting covers, a floating player tinted by what's playing, and wavy lines in all the right places.
<br>
<br>
<img src="docs/screenshots/materialgirl/spread.webp" alt="Material Girl theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/materialgirl/spread-dark.webp" alt="Material Girl theme in dark: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/materialgirl/spread-mobile.webp" width="70%" alt="Material Girl theme on a phone: Home and the full-screen player, light and dark">
</details>

<details>
<summary><b>Severed</b></summary>
<br>
A desk terminal for doing mysterious and important work. Soothing scanlines and a phosphor glow pour over your music library. Uniquely suited for macrodata refinement.
<br>
<br>
<img src="docs/screenshots/severed/spread.webp" alt="Severed theme: Home, Now Playing, and a music service">
<br>
<br>
<img src="docs/screenshots/severed/spread-dark.webp" alt="Severed theme in dark: Home, Now Playing, and a music service">
<br>
<br>
<img src="docs/screenshots/severed/spread-mobile.webp" width="70%" alt="Severed theme on a phone: Home and the full-screen player, light and dark">
</details>

<details>
<summary><b>Sonos Web</b></summary>
<br>
A recreation of Sonos' own web player, brought into the future (or is it the past?) with support for S1.
<br>
<br>
<img src="docs/screenshots/web/spread.webp" alt="Sonos Web theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/web/spread-mobile.webp" width="45%" alt="Sonos Web theme on a phone: Home and the full-screen player">
</details>

<details>
<summary><b>Sonos macOS Desktop</b></summary>
<br>
A web recreation of the Sonos desktop controller for macOS.
<br>
<br>
<img src="docs/screenshots/macos/spread.webp" alt="Sonos macOS Desktop theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/macos/spread-mobile.webp" width="45%" alt="Sonos macOS Desktop theme on a phone: Home and the full-screen player">
</details>

<details>
<summary><b>Sonos Windows Desktop</b></summary>
<br>
A web recreation of the Sonos desktop controller for Windows.
<br>
<br>
<img src="docs/screenshots/windows/spread.webp" alt="Sonos Windows Desktop theme: Home, Now Playing and a music service">
<br>
<br>
<img src="docs/screenshots/windows/spread-mobile.webp" width="45%" alt="Sonos Windows Desktop theme on a phone: Home and the full-screen player">
</details>

<details>
<summary><b>CR100</b></summary>
<br>
Available 2005-2009. The original hardware controller. A plastic body with backlit buttons and a touch-sensitive scroll wheel. 3.5" 320x240 screen. Much loved by all who used it. Reconstructed from artifacts online.
<br>
<br>
<img src="docs/screenshots/cr100/spread.webp" alt="CR100 theme: Now Playing in its cradle, with Home and a music service on either side">
<br>
<br>
<img src="docs/screenshots/cr100/spread-dark.webp" alt="CR100 theme in dark: Now Playing in its cradle, with Home and a music service on either side">
<br>
<br>
<img src="docs/screenshots/cr100/spread-mobile.webp" width="55%" alt="CR100 controller out of its cradle: Now Playing in light and Home in dark">
</details>

<details>
<summary><b>CR200</b></summary>
<br>
Available 2009-2012. An aluminum body paired a vertical 3.5" 640x480 touchscreen with physical buttons. Mostly loved by all who used it. Reconstructed from artifacts online.
<br>
<br>
<img src="docs/screenshots/cr200/spread.webp" alt="CR200 theme: Now Playing in its cradle, with Home and a music service on either side">
<br>
<br>
<img src="docs/screenshots/cr200/spread-dark.webp" alt="CR200 theme in dark: Now Playing in its cradle, with Home and a music service on either side">
<br>
<br>
<img src="docs/screenshots/cr200/spread-mobile.webp" width="60%" alt="CR200 controller out of its cradle: Now Playing in light and Home in dark">
</details>

<details>
<summary><b>CR300</b></summary>
<br>
The future we deserve. A virtual controller representing what dedicated, handheld Sonos control could look like today. Equally functional via touchscreen actions alone or through physical button and clickwheel control.
<br>
<br>
<img src="docs/screenshots/cr300/spread.webp" alt="CR300 theme: Now Playing in its cradle, with Home and a music service on either side">
<br>
<br>
<img src="docs/screenshots/cr300/spread-dark.webp" alt="CR300 theme in dark: Now Playing in its cradle, with Home and a music service on either side">
<br>
<br>
<img src="docs/screenshots/cr300/spread-mobile.webp" width="55%" alt="CR300 controller out of its cradle: Now Playing in light and Home in dark">
</details>

## Three generations of hardware

Sonos launched its first devices in 2005. They were, and still are, awesome.

In 2020 Sonos <a href="https://en.community.sonos.com/product-updates/introducing-s2-new-app-and-os-for-sonos-6841762">announced the move</a> to "S2", a minimum hardware spec paired with a new, separate control app.

In August 2025 there was another split, marked by a new <a href="https://support.sonos.com/en-us/article/legacy-product-update">"S2.1" (my term)</a> hardware tier.  As of August 2025, only S2.1 devices receive new features.

Sonora controls speakers from all three generations.  A wall still exists between S1 and S2 speakers, though. (You can't group rooms across systems and streaming service links remain independent across systems.)

### Sonos Platforms Through The Years
Some S1 speakers can be software-upgraded to S2.  You'll need to use an official Sonos S1 controller to do so.  <a href="https://support.sonos.com/en-us/article/update-to-the-latest-sonos-app-using-the-s1-controller">Here's how</a>.
<img src="docs/sonos-hardware-generations-2026.svg" width="100%">

### 🪄 Sonos Upgrade Advisor

Sonora includes an upgrade advisor that will help you understand:
 - Which S1 devices can be upgraded to S2 via software
 - Which devices would need to be replaced for S2 support
 - How to go all-in on S2.1 if you'd like to _try_ to future-proof your system.

Make sure you're sitting down - it'll show the MSRP cost estimates to do so. 🫠

## 🧐 Why Sonora exists

When I switched from Windows to Linux years ago, I lost a native desktop Sonos controller.  Without realizing it, I mostly stopped using my Sonos devices as a result.

I sit in front of a computer for several hours a day, and context-switching to jump on my phone and drill through menus to play music was _just_ annoying enough that I eventually stopped bothering.

I waited patiently for over a decade for Sonos to release a Linux desktop controller, scouring GitHub for any mature open source options every few months, finding none.

Then Claude Code came along and changed everything.  Claude helped me build the Sonos controller I'd always wanted in about two months.

Sonora is platform agnostic and controls both S1 and S2 devices from any OS with a browser.  I've been meticulous in working to recreate as much of Sonos' smooth interface as possible, and have included a theming engine so you can make Sonora look (and behave) however you'd like.

Sonos has built something wonderful, and Sonora helps even more of the world experience it.  I'm really proud of it!  I hope you like it.

## Using Sonora

It's really not that hard. You'll figure it out!

### Music services

To play a service that needs an account, like Spotify or Apple Music, add it in a Sonos app (S1 or S2). Sonora uses the login your speakers already keep, so the service shows up in Sonora too. A few services also ask to be signed in from Sonora; it will prompt you when one does.

Services that need no login, like Audacy, work in Sonora right away.

> [!NOTE]
> Some services only answer Sonos' own apps. **YouTube Music**, for example, requires a private key that only Sonos has. Sonora tells you when a service refuses it. For those services, browse and start playback in a Sonos app, and Sonora will still give you the basic playback controls.

### Virtual Room

You'll see a room called "This browser".  That's just what it sounds like - a virtual speaker for streaming audio to your browser.

This is experimental; many services will only permit streaming to a Sonos device.

It plays songs from your music library, too. Sonora reads them straight from the computer or drive they're on, so the first time, it may ask for the username and password that open that folder. They're saved encrypted, and only for as long as the folder is in your Sonos music library.

### Scenes

Scenes are a quick way to control several speakers at once with a single tap.  They're shortcuts!

They can be very simple, or they can get very complicated, very quickly.

Scenes can also be alarms: choose Sonora Scenes as an alarm's music, and Sonora sets the scene at that time. Sonora keeps these alarms itself, so they only go off while Sonora is running.

<details>  
<summary>Learn more about scenes</summary>

Scenes consist of "groups" of activities.  You "set" a scene to activate it, and you "end" it to end it.

When creating a Scene called "**Dinner Party**", you might have one group or you might have four:
* **Group 1** plays Sade's entire discography on repeat, shuffled, from your Plex library in the Entryway of your home on an S1 device.
* **Group 2** mutes any music that might be playing in the bedrooms during your dinner party, since nobody will be in them.
* **Group 3** waits 90 minutes before it activates, because that's when dinner is served.  It joins together the S2 speakers in the Dining Room and the Game Room to play Cocktail Jazz from Pandora.
* **Group 4** streams waterfall sounds from TuneIn to an S1 device hidden in your Guest Bathroom to help move things along throughout the entire evening.

More than one scene can be active at a time, and the most recently-activated scenes take priority if any given speaker appears in more than one active scene.  Multiple active scenes cascade against each other, so ending one scene makes Sonora revert to whatever behaviors the previous scene called for.

When you end a scene (or when it ends on its own) everything is returned to the way it was before the scene began: Any temporary speaker groupings created by the scene are destroyed, any previous speaker groupings are restored, and any audio that may have been playing previously resumes wherever it was originally playing. 

Scenes are a powerful way to control your Sonos devices.  They can be confusing, so start simple and work your way up from there!      
</details>




## 💙 Contributions

Issue reports are welcome. If you find a bug, <a href="https://github.com/Bretteroo/Sonora/issues/new?template=bug_report.yml">open an issue</a> and say which theme you were using, which system (S1 or S2), which music service, what you did, and what you saw.  Screenshots help!

My goal for Sonora is for it to feel every bit as polished as an official Sonos product.

There are many streaming services, each sending out a variety of content types (live streams, playlists, individual tracks, albums, podcasts, audiobooks, etc) and testing across all of them has taken up the bulk of development time.  I'm sure there are still some lingering display issues or bugs out there, but with over 100 streaming services supported by Sonos, I can't subscribe to everything.  Your reports help!

## 👏🏻 Credits

> “I love that people are experimenting enough to build third-party solutions when we haven’t shipped something ourselves yet.”<br/>- Sonos CEO Tom Conrad, <a href="https://www.reddit.com/r/sonos/comments/1qofc3w/comment/o29qixo/">Jan 28, 2026</a>

- Sonora stands on the shoulders of giants.  It is a functional synthesis of Sonos research from others that have come before.  These projects documented how the speakers worked long before Sonora existed.

  - <b>Sources of Information:</b>
    - <a href="https://github.com/svrooij/sonos-api-docs">Unofficial Sonos docs</a>
    - <a href="https://github.com/svrooij/sonos-net">sonos-net</a>
    - <a href="https://github.com/SoCo/SoCo">SoCo</a>
    - <a href="https://github.com/BookCatKid/SoCo-music-services-and-more/tree/music-services">SoCo music-services fork</a>
    - <a href="https://github.com/svrooij/node-sonos-ts">node-sonos-ts</a>

  - <b>Sources of Inspiration:</b>
    - <a href="https://github.com/sonos-web/sonos-web">Sonos Web</a>
    - <a href="https://github.com/janbar/noson-app">Noson</a>
    - <a href="https://github.com/pascalopitz/unoffical-sonos-controller-for-linux">Unofficial Sonos Controller for Linux</a>

- Sonos has been working tirelessly to create hardware and the software that drives it for over 20 years.  Their early decision to create a (relatively) open platform with a local-first design allows Sonora, and tools like it, to exist and function.
- The themes that follow Sonos' apps were made by using and measuring them. They contain none of Sonos' code, artwork, or translations.
- Service logos, product pictures, and cover art are fetched while Sonora runs and belong to their owners.
- Lyrics come from <a href="https://lrclib.net/">LRCLIB</a>, a free, community-run library. Big ups to the LRCLIB project.

## 🔒 License

This project is licensed under AGPL-3.0-only: the GNU Affero General Public License, version 3, and no later version. The full text is in
[LICENSE](LICENSE).

Sonora is not affiliated with, endorsed by, or supported by Sonos, Inc. "Sonos" is a trademark of Sonos, Inc.
