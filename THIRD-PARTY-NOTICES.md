# Third-party notices

Sonora is free software under AGPL-3.0-only (see `LICENSE`). It includes
the open-source components below, each under its own license, and their
notices are reproduced here as those licenses require. This file is
generated from what is installed; `app/tests/test_third_party_notices.py`
fails when it falls behind.

## In the web page

Bundled into the JavaScript every browser loads:

| Component | Version | License | What it does |
|---|---|---|---|
| [react](https://react.dev/) | 19.3.1 | MIT | The user interface library the page is built with. |
| [react-dom](https://react.dev/) | 19.3.1 | MIT | Renders it in the browser. |
| [scheduler](https://react.dev/) | 0.28.0 | MIT | React DOM's task scheduler, bundled with it. |
| [hls.js](https://github.com/video-dev/hls.js) | 1.7.5 | Apache-2.0 | Plays HLS radio streams in the "This browser" room. |
| [@material/material-color-utilities](https://github.com/material-foundation/material-color-utilities) | 0.4.0 | Apache-2.0 | Material Girl's dynamic color: picks the seed from the playing cover and builds the Material scheme from it. |
| [three](https://threejs.org/) | 0.188.0 | MIT | Renders CR100's, CR200's, and CR300's cradles in 3D, lit and shaded, with its room environment, rounded box geometry, and creased-normals helper; loaded only when a cradle is shown. |
| [three-bvh-csg](https://github.com/gkjohnson/three-bvh-csg) | 0.0.19 | MIT | Cuts the hollows, the indents, and the thumb scoop out of the cradles' solid blocks when their models are built. |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | 0.10.1 | MIT | three-bvh-csg's spatial index, bundled with it. |
| [vite](https://vite.dev) | 8.4.4 | MIT | The build tool; only its small module-preload helper is in the page. |
| [Material Design Icons](https://pictogrammers.com/library/mdi/), "speaker-multiple" | 7.x | Apache-2.0 | The room-speaker glyph (`RoomSpeaker` in `app/frontend/src/components/Icons.jsx`). |
| [Material Design Icons](https://pictogrammers.com/library/mdi/), "link-off" | 7.x | Apache-2.0 | Sonofuture's and Liquid Glass's leave-group glyph (`LeaveGroup` in each theme's `icons.jsx`). |
| [Material Design Icons](https://pictogrammers.com/library/mdi/), "movie-open" | 7.x | Apache-2.0 | The Scenes glyph (`Scenes` in `app/frontend/src/components/Icons.jsx` and `app/themes/hifi/glyphs.jsx`). |
| [Material Design Icons](https://pictogrammers.com/library/mdi/), "movie-open-outline" | 7.x | Apache-2.0 | Sonofuture's, Liquid Glass's and Material Girl's Scenes glyph (`Clapper` in each theme's `icons.jsx`), and Hi-Fi's function key (`ScenesOutline` in `app/themes/hifi/glyphs.jsx`). |
| [Material Design Icons](https://pictogrammers.com/library/mdi/), "infinity" | 7.x | Apache-2.0 | A scene that plays until it is ended (`Infinity` in `app/frontend/src/components/Icons.jsx`, in Sonofuture's, Liquid Glass's and Material Girl's `icons.jsx`, and in `app/themes/hifi/glyphs.jsx`). |
| [Roboto Flex](https://fonts.google.com/specimen/Roboto+Flex), by Font Bureau and Google | v30 | OFL-1.1 | Material Girl's typeface (`app/themes/materialgirl/fonts/`), and the type on CR300's screen (`app/themes/cr300/fonts/`, the same files), its Latin and Cyrillic subsets as Google Fonts serves them, WOFF2. |
| [Jost](https://fonts.google.com/specimen/Jost), by Owen Earl | 3.710 | OFL-1.1 | The name on CR300's case and on its screen as it comes on (`Wordmark` and `NAME_LETTERS` in `app/themes/cr300/glyphs.jsx`): six capitals at weight 370, kept as outlines. No font file is shipped. |
| [Roboto Condensed](https://fonts.google.com/specimen/Roboto+Condensed), by Christian Robertson and Google | 5.1.0 (Fontsource) | OFL-1.1 | The song titles in Karaoke Machine's songbook (`app/themes/karaoke/fonts/robotocondensed-*.woff2`), weights 400 and 500, its Latin and Cyrillic subsets as Fontsource packages them, WOFF2. |
| [Permanent Marker](https://fonts.google.com/specimen/Permanent+Marker), by Font Diner | 1.0 | Apache-2.0 | Hi-Fi's cassette label (`app/themes/hifi/permanent-marker.woff2`), its Latin letters, converted to WOFF2. |
| [VT323](https://fonts.google.com/specimen/VT323), by Peter Hull | v18 | OFL-1.1 | Severed's screen type (`app/themes/severed/fonts/vt323-*.woff2`), its Latin subsets as Google Fonts serves them, WOFF2. |
| [Michroma](https://fonts.google.com/specimen/Michroma), by Vernon Adams | v21 | OFL-1.1 | The lettering on Severed's console (`app/themes/severed/fonts/michroma-*.woff2`), its Latin subsets as Google Fonts serves them, WOFF2. |
| [Noto Emoji](https://fonts.google.com/noto/specimen/Noto+Emoji), by Google | 3.002 | OFL-1.1 | The emoji on Severed's screen, drawn in one color (`app/themes/severed/fonts/noto-emoji.woff2`): its outlines at weight 700 redrawn as squares on the grid of the screen's type, thirteen pixels a side, WOFF2. |
| [Arimo](https://fonts.google.com/specimen/Arimo), by Steve Matteson | 1.33 | Apache-2.0 | CR200's screen type (`app/themes/cr200/fonts/arimo-*.woff2`), its Latin subsets as Google Fonts serves them, WOFF2. |
| [Galmuri](https://github.com/quiple/galmuri), by Lee Minseo | 2.40.4 | OFL-1.1 | CR100's screen type: Galmuri9 and Galmuri7 (`app/themes/cr100/fonts/galmuri9-*.woff2`, `galmuri7-*.woff2`), their Latin and Cyrillic subsets, WOFF2, with bold weights made from them by widening each glyph's pixels one to the right (`galmuri*-bold-*.woff2`), and in every face each glyph's touching pixels redrawn as one outline, so no seams show between them at sizes between whole pixels. |
| [Tiny5](https://fonts.google.com/specimen/Tiny5), by Stefan Schmidt | v4 | OFL-1.1 | The small Cyrillic captions on CR100's screen (`app/themes/cr100/fonts/tiny5-cyrillic.woff2`), its Cyrillic subset as Google Fonts serves it, WOFF2. |
| [Noto Sans](https://fonts.google.com/noto/specimen/Noto+Sans), by Google | v42 | OFL-1.1 | The titles and clock figures on CR100's screen and the lettering on its case (`app/themes/cr100/fonts/notosans-*.woff2`), its Latin and Cyrillic subsets as Google Fonts serves them, WOFF2; the same Latin subset sets the lettering on CR200's case (`app/themes/cr200/fonts/notosans-latin.woff2`). |
| [Black Han Sans](https://fonts.google.com/specimen/Black+Han+Sans), by Zess Type | 1.001 | OFL-1.1 | Karaoke Machine's display lettering (`app/themes/karaoke/fonts/blackhansans-*.woff2`): the Latin letters and the syllables on its keys and nameplate as one small subset and the rest of its Hangul as another, WOFF2. |
| [Bungee](https://fonts.google.com/specimen/Bungee), by David Jonathan Ross | 2.000 | OFL-1.1 | The lettering on the cover of Karaoke Machine's songbook, set into the picture of the binder (`app/themes/karaoke/img/book-cover.webp`); the font itself is not shipped. |
| [Keyboard Soundpack #1](https://opengameart.org/content/keyboard-soundpack-1-typing-and-single-keystrokes), by unicaegames | 1.0 | CC0-1.0 | Severed's key sounds (`app/themes/severed/sounds/keys.ogg`): eight of its single keystrokes, each cut into its press and its release, joined into one file, Opus. |
| [WPF](https://github.com/dotnet/wpf), Aero2 theme | main | MIT | The Windows theme's checkbox tick (`app/frontend/src/parts/window-chrome.css`), the path from `Aero2.NormalColor.xaml`. |
| [SoCo](https://github.com/SoCo/SoCo), `AUDIO_INPUT_FORMATS` | master, 18effdc | MIT | The names of the audio formats a soundbar reports on its TV input, by HTAudioIn code (`app/frontend/src/lib/tvFormat.js` and the `tvFormat.*` strings). |
| [FFmpeg](https://ffmpeg.org/), the Windows Media Audio decoder of `libavcodec`, Copyright (c) 2002 The FFmpeg Project | n7.1 | LGPL-2.1-or-later | How Windows Media Audio, versions 1 and 2, is taken apart: FFmpeg's `wma.c` and `wmadec.c` written again in JavaScript, so that "This browser" plays such songs of a music library (`app/frontend/src/lib/sound/wma.js`), with the tables of its `wmadata.h` and one of its `aactab.c` (`wmaTables.js`). Changed in 2027. |
| [Apple Lossless Audio Codec](https://github.com/macosforge/alac), by Apple | master, c38887c | Apache-2.0 | The format's description and its published decoder, from which `app/frontend/src/lib/sound/alac.js` was written. |
| [IANA Time Zone Database](https://www.iana.org/time-zones), `zone.tab` and `zone1970.tab` | 2026f | Public domain | The place each time zone is named for, to a tenth of a degree (`app/frontend/src/lib/sunZones.js`), from which the CR200 and CR300 themes work out sunset and sunrise to light their keys. |
| [NASA imagery](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/), from the Earth Observatory and the Scientific Visualization Studio | Black Marble 2016; [Blue Marble: Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), October 2004; [Blue Marble](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/), 2002; SVS [3615](https://svs.gsfc.nasa.gov/3615/) and [4720](https://svs.gsfc.nasa.gov/4720/) | Public domain | CR300's Low Orbit: the earth's lights at night, its land and seas by day, and its clouds, made into one gray map (`app/themes/cr300/screens/earth-night.webp`). Its Earthrise: the moon's colors and heights, shaded from the side, and the earth by day (`app/themes/cr300/screens/earth-moon.webp`). |
| [Natural Earth](https://www.naturalearthdata.com/) | 4.1.0 (land) and 5.0.0 | Public domain | The coasts, lakes, rivers, mountains, and deserts on the globe of CR300's Terra Incognita (`app/themes/cr300/screens/world-map.webp`). Its woods come from the NASA imagery above. |
| [IM Fell English](https://fonts.google.com/specimen/IM+Fell+English), by Igino Marini | 2010 | OFL-1.1 | The names on that globe, set into its map; the font itself is not shipped. |

Sedona's header photograph of the Sonoran Desert (`app/themes/sedona/landscape.webp`) was generated by Bretteroo with ChatGPT on 2026-10-04 and cropped for the theme.

Every other glyph, picture, drawing, font, and sound in Sonora is its own.

## In the server

Written into Sonora's own Python code rather than installed as a package:

| Component | License | What it does |
|---|---|---|
| [SoCo](https://github.com/SoCo/SoCo), via the [music-services fork](https://github.com/BookCatKid/SoCo-music-services-and-more/tree/music-services) by BookCatKid | MIT | Four ideas, written afresh in Sonora's own code: Reauthorize replacing a household account's login in place with `ReplaceAccountX` (`replace_oauth_account` in `app/backend/sonos/controller.py`); asking a provider for a fresh token with `refreshAuthToken` when one expires with none attached (`app/backend/sonos/smapi.py`); and browsing a service linked only in a Sonos app with the login the speakers already hold, including services that store a token but no key (`credentials_for` in `app/backend/sonos/controller.py`, the `loginToken` in `app/backend/sonos/smapi.py`); and sending such a login under the household id scoped to its account, which is how an S2 app links one (`SmapiClient._call` in `app/backend/sonos/smapi.py`, `scoped_household` in `app/backend/sonos/accounts.py`). The license text is SoCo's, below. |
| [sonos-net](https://github.com/svrooij/sonos-net) by Stephan van Rooij | GPL-3.0 | The scheme and key that seal a music share's username and password for the speakers, found and published there first (`app/backend/sonos/credentials.py`; `THIRD_PARTY_MEDIA_SERVERS_KEY` and `DecryptMediaServers` in sonos-net's `ZoneGroupTopologyService.cs`). Sonora's code is its own; section 13 of the GPL-3.0 and of the AGPL-3.0 lets the two be combined. The license text is at <https://www.gnu.org/licenses/gpl-3.0.txt>. |

## In the Docker image

The image installs these Python packages. Each ships its full license text
inside the image, under `/venv/lib/python3.*/site-packages/<package>.dist-info/`.

| Package | Version | License |
|---|---|---|
| [aiohappyeyeballs](https://github.com/aio-libs/aiohappyeyeballs) | 2.7.1 | Python Software Foundation License |
| [aiohttp](https://github.com/aio-libs/aiohttp) | 3.14.5 | Apache-2.0 AND MIT |
| [aiosignal](https://github.com/aio-libs/aiosignal) | 1.4.0 | Apache Software License |
| [annotated-doc](https://github.com/fastapi/annotated-doc) | 0.0.7 | MIT |
| [annotated-types](https://github.com/annotated-types/annotated-types) | 0.8.0 | MIT |
| [anyio](https://github.com/agronholm/anyio) | 4.16.0 | MIT |
| [attrs](https://github.com/python-attrs/attrs) | 26.1.0 | MIT |
| [click](https://github.com/pallets/click/) | 8.5.1 | BSD-3-Clause |
| [defusedxml](https://github.com/tiran/defusedxml) | 0.7.1 | Python Software Foundation License |
| [fastapi](https://github.com/fastapi/fastapi) | 0.169.0 | MIT |
| [frozenlist](https://github.com/aio-libs/frozenlist) | 1.8.0 | Apache-2.0 |
| [h11](https://github.com/python-hyper/h11) | 0.16.0 | MIT License |
| [httptools](https://github.com/MagicStack/httptools) | 0.9.0 | MIT |
| [idna](https://github.com/kjd/idna) | 3.22 | BSD-3-Clause |
| [multidict](https://github.com/aio-libs/multidict) | 7.3.0 | Apache-2.0 |
| [opentelemetry-api](https://github.com/open-telemetry/opentelemetry-python/tree/main/opentelemetry-api) | 1.46.2 | Apache-2.0 |
| [pillow](https://python-pillow.org) | 13.0.0 | MIT-CMU |
| [propcache](https://github.com/aio-libs/propcache) | 0.5.4 | Apache-2.0 |
| [pydantic](https://github.com/pydantic/pydantic) | 2.14.4 | MIT |
| [pydantic_core](https://github.com/pydantic/pydantic) | 2.50.5 | MIT |
| [python-dotenv](https://github.com/theskumar/python-dotenv) | 1.2.4 | BSD-3-Clause |
| [PyYAML](https://pyyaml.org/) | 6.0.5 | MIT License |
| [starlette](https://github.com/Kludex/starlette) | 1.11.2 | BSD-3-Clause |
| [typing-inspection](https://github.com/pydantic/typing-inspection) | 0.4.5 | MIT |
| [typing_extensions](https://github.com/python/typing_extensions) | 4.16.0 | PSF-2.0 |
| [uvicorn](https://uvicorn.dev/) | 0.58.0 | BSD-3-Clause |
| [uvloop](https://github.com/MagicStack/uvloop) | 0.24.0 | Apache Software License |
| [watchfiles](https://github.com/samuelcolvin/watchfiles) | 1.3.0 | MIT License |
| [websockets](https://github.com/python-websockets/websockets) | 17.4 | BSD-3-Clause |
| [yarl](https://github.com/aio-libs/yarl) | 1.25.1 | Apache-2.0 |

## Doom, a separate program

The CR300 theme can run Doom. The engine is not part of Sonora's code: it is a
separate program in `app/doom`, under the GNU General Public License, version 2
or later, shown in a frame of its own. Sonora and it exchange only messages.
Its license is `app/doom/LICENSE` and its complete source is in that folder,
which the Docker image carries whole at `/app/doom`.

| Component | License | What it is |
|---|---|---|
| [doomgeneric](https://github.com/ozkl/doomgeneric) by ozkl, derived from Chocolate Doom (copyright id Software, Inc. and Simon Howard) | GPL-2.0-or-later | The Doom engine, unchanged, in `app/doom/engine`. |
| Sonora's platform layer and page for it | GPL-2.0-or-later | `app/doom/sonora` and `app/doom/web`: the picture, keys, sound, and a synthesizer for the music. |

Sonora contains none of the game itself. Its data file, `DOOM1.WAD` from the
shareware release, is fetched from the
[Internet Archive](https://archive.org/details/DoomsharewareEpisode) by a
Sonora server only when someone there agrees to it, and is kept in that
server's data folder. It belongs to its owners and is covered by neither
license.

## Lyrics: LRCLIB

The lyrics Sonora shows come from [LRCLIB](https://lrclib.net), a
free library of synced lyrics built by tranxuanthang and filled by its
community of contributors. Its server is open source under the MIT license
(<https://github.com/tranxuanthang/lrclib>). LRCLIB doesn't require credit,
but Sonora gives it here and beside the lyrics themselves ("Lyrics from
LRCLIB").

Sonora contains none of LRCLIB's code or lyrics. When someone turns lyrics
on, their own browser asks LRCLIB's public API for each song
(`app/frontend/src/lib/lrclib.js`), and the answer is kept only in that
page's memory, for as long as the page is open, and never in the browser's
cache or anywhere else on disk; the Sonora server never fetches, stores, or
passes on lyrics. The words of every song belong to their songwriters and
publishers.

## Not part of Sonora

A running copy shows pictures it fetches as it goes, and none of them is in
this repository or covered by Sonora's license. They belong to their owners:

- music services' logos, from the public list Sonos publishes for its own apps
- product pictures of Sonos speakers, fetched from Sonos' media server once and kept
- album, station and podcast art, from the speakers and the services
- TuneIn's browse icons, from TuneIn

Sonos and the names of Sonos products are trademarks of Sonos, Inc. Music
service names are trademarks of their owners. Sonora is not affiliated with,
endorsed by, or supported by any of them.

## License texts

### react 19.3.0

```
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### react-dom 19.3.0

```
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### scheduler 0.28.0

```
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### vite 8.3.0

```
MIT License

Copyright (c) 2019-present, VoidZero Inc. and Vite contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### three 0.188.0

```
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

### three-bvh-csg 0.0.19

```
MIT License

Copyright (c) 2022 Garrett Johnson

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### three-mesh-bvh 0.10.0

```
MIT License

Copyright (c) 2018 Garrett Johnson

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### WPF (Aero2 checkbox tick)

```
The MIT License (MIT)

Copyright (c) .NET Foundation and Contributors

All rights reserved.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### SoCo

```
The MIT License (MIT)

Copyright (c) Rahim Sonawalla and individual contributors (see AUTHORS)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

### hls.js 1.7.3

```
Copyright (c) 2017 Dailymotion (http://www.dailymotion.com)

Licensed under the Apache License, Version 2.0; the text is below.
```

### @material/material-color-utilities 0.4.0

```
Copyright 2021 Google LLC

Licensed under the Apache License, Version 2.0; the text is below.
```

### Material Design Icons

```
Pictogrammers Free License

This icon collection is released as free, open source, and GPL friendly by
the Pictogrammers (http://pictogrammers.com/) icon group. You may use it
for commercial projects, open source projects, or anything really.

Icons: Apache 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
Some of the icons are redistributed under the Apache 2.0 license. All other
icons are either redistributed under their respective licenses or are
distributed under the Apache 2.0 license.
```

### Roboto Condensed

```
Copyright 2011 Google Inc. All Rights Reserved.

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, below.
```

### Roboto Flex

```
Copyright 2011 The Roboto Flex Project Authors (https://github.com/googlefonts/roboto-flex)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

### VT323

```
Copyright 2011, The VT323 Project Authors (peter.hull@oikoi.com)

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, above.
```

### Michroma

```
Copyright 2011 The Michroma Project Authors (https://github.com/googlefonts/Michroma-font)

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, above.
```

### Noto Emoji

```
Copyright 2013 Google LLC

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, above.
```

### Black Han Sans

```
Copyright 2015 The Black Han Sans Project Authors (https://github.com/zesstype/Black-Han-Sans)

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, above.
```

### Bungee

```
Copyright 2023 The Bungee Project Authors (https://github.com/djrrb/Bungee)

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, above.
```

### Keyboard Soundpack #1

```
Keyboard Soundpack #1 by unicaegames (opengameart.org), recorded on a Cherry KC 1000 keyboard.
Dedicated to the public domain under CC0 1.0 Universal: "Free to use however you like."
https://creativecommons.org/publicdomain/zero/1.0/
```

### NASA imagery

```
NASA Earth Observatory: Black Marble 2016; and Blue Marble: Next Generation and the clouds of the Blue Marble of 2002, by Reto Stockli (NASA Goddard Space Flight Center).
NASA's Scientific Visualization Studio: 3615, the earth with clouds, by Greg Shirah (the Blue Marble data is courtesy of Reto Stockli, NASA/GSFC), and 4720, the CGI Moon Kit, by Ernie Wright (from the camera and the laser altimeter of the Lunar Reconnaissance Orbiter; NASA/GSFC/Arizona State University).
NASA's material is generally not subject to copyright in the United States. NASA has not endorsed Sonora.
https://www.nasa.gov/nasa-brand-center/images-and-media/
```

### Natural Earth

```
Made with Natural Earth. Free vector and raster map data @ naturalearthdata.com.
"All versions of Natural Earth raster + vector map data found on this website are in the public domain."
https://www.naturalearthdata.com/about/terms-of-use/
```

### IM Fell English

```
Copyright (c) 2010, Igino Marini (mail@iginomarini.com)

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, above.
```

### Permanent Marker

```
Copyright (c) 2010 by Font Diner, Inc. All rights reserved.

Licensed under the Apache License, Version 2.0; the text is below.
```

### Arimo

```
Digitized data copyright (c) 2010-2012 Google Corporation.

Licensed under the Apache License, Version 2.0; the text is below.
```

### Galmuri

```
Copyright (c) 2019-2025 Lee Minseo (quiple@quiple.dev)

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, above.
```

### Tiny5

```
Copyright 2022-2024 The Tiny5 Project Authors (https://github.com/Gissio/font_tiny5)

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, above.
```

### Noto Sans

```
Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic)

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, above.
```

### Jost

```
Copyright 2020 The Jost Project Authors (https://github.com/indestructible-type/Jost)

This Font Software is licensed under the SIL Open Font License, Version 1.1; the text is under Roboto Flex, above.
```

### Apache License 2.0

The license of hls.js, of Material Color Utilities, of Material Design Icons, of Permanent Marker, and of the Apple Lossless Audio Codec.

```
Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS
```

### GNU Lesser General Public License 2.1

The license of FFmpeg's Windows Media Audio decoder. Its source, as Sonora has it, is in the
files named above.

```
                  GNU LESSER GENERAL PUBLIC LICENSE
                       Version 2.1, February 1999

 Copyright (C) 1991, 1999 Free Software Foundation, Inc.
 <https://fsf.org/>
 Everyone is permitted to copy and distribute verbatim copies
 of this license document, but changing it is not allowed.

[This is the first released version of the Lesser GPL.  It also counts
 as the successor of the GNU Library Public License, version 2, hence
 the version number 2.1.]

                            Preamble

  The licenses for most software are designed to take away your
freedom to share and change it.  By contrast, the GNU General Public
Licenses are intended to guarantee your freedom to share and change
free software--to make sure the software is free for all its users.

  This license, the Lesser General Public License, applies to some
specially designated software packages--typically libraries--of the
Free Software Foundation and other authors who decide to use it.  You
can use it too, but we suggest you first think carefully about whether
this license or the ordinary General Public License is the better
strategy to use in any particular case, based on the explanations below.

  When we speak of free software, we are referring to freedom of use,
not price.  Our General Public Licenses are designed to make sure that
you have the freedom to distribute copies of free software (and charge
for this service if you wish); that you receive source code or can get
it if you want it; that you can change the software and use pieces of
it in new free programs; and that you are informed that you can do
these things.

  To protect your rights, we need to make restrictions that forbid
distributors to deny you these rights or to ask you to surrender these
rights.  These restrictions translate to certain responsibilities for
you if you distribute copies of the library or if you modify it.

  For example, if you distribute copies of the library, whether gratis
or for a fee, you must give the recipients all the rights that we gave
you.  You must make sure that they, too, receive or can get the source
code.  If you link other code with the library, you must provide
complete object files to the recipients, so that they can relink them
with the library after making changes to the library and recompiling
it.  And you must show them these terms so they know their rights.

  We protect your rights with a two-step method: (1) we copyright the
library, and (2) we offer you this license, which gives you legal
permission to copy, distribute and/or modify the library.

  To protect each distributor, we want to make it very clear that
there is no warranty for the free library.  Also, if the library is
modified by someone else and passed on, the recipients should know
that what they have is not the original version, so that the original
author's reputation will not be affected by problems that might be
introduced by others.

  Finally, software patents pose a constant threat to the existence of
any free program.  We wish to make sure that a company cannot
effectively restrict the users of a free program by obtaining a
restrictive license from a patent holder.  Therefore, we insist that
any patent license obtained for a version of the library must be
consistent with the full freedom of use specified in this license.

  Most GNU software, including some libraries, is covered by the
ordinary GNU General Public License.  This license, the GNU Lesser
General Public License, applies to certain designated libraries, and
is quite different from the ordinary General Public License.  We use
this license for certain libraries in order to permit linking those
libraries into non-free programs.

  When a program is linked with a library, whether statically or using
a shared library, the combination of the two is legally speaking a
combined work, a derivative of the original library.  The ordinary
General Public License therefore permits such linking only if the
entire combination fits its criteria of freedom.  The Lesser General
Public License permits more lax criteria for linking other code with
the library.

  We call this license the "Lesser" General Public License because it
does Less to protect the user's freedom than the ordinary General
Public License.  It also provides other free software developers Less
of an advantage over competing non-free programs.  These disadvantages
are the reason we use the ordinary General Public License for many
libraries.  However, the Lesser license provides advantages in certain
special circumstances.

  For example, on rare occasions, there may be a special need to
encourage the widest possible use of a certain library, so that it becomes
a de-facto standard.  To achieve this, non-free programs must be
allowed to use the library.  A more frequent case is that a free
library does the same job as widely used non-free libraries.  In this
case, there is little to gain by limiting the free library to free
software only, so we use the Lesser General Public License.

  In other cases, permission to use a particular library in non-free
programs enables a greater number of people to use a large body of
free software.  For example, permission to use the GNU C Library in
non-free programs enables many more people to use the whole GNU
operating system, as well as its variant, the GNU/Linux operating
system.

  Although the Lesser General Public License is Less protective of the
users' freedom, it does ensure that the user of a program that is
linked with the Library has the freedom and the wherewithal to run
that program using a modified version of the Library.

  The precise terms and conditions for copying, distribution and
modification follow.  Pay close attention to the difference between a
"work based on the library" and a "work that uses the library".  The
former contains code derived from the library, whereas the latter must
be combined with the library in order to run.

                  GNU LESSER GENERAL PUBLIC LICENSE
   TERMS AND CONDITIONS FOR COPYING, DISTRIBUTION AND MODIFICATION

  0. This License Agreement applies to any software library or other
program which contains a notice placed by the copyright holder or
other authorized party saying it may be distributed under the terms of
this Lesser General Public License (also called "this License").
Each licensee is addressed as "you".

  A "library" means a collection of software functions and/or data
prepared so as to be conveniently linked with application programs
(which use some of those functions and data) to form executables.

  The "Library", below, refers to any such software library or work
which has been distributed under these terms.  A "work based on the
Library" means either the Library or any derivative work under
copyright law: that is to say, a work containing the Library or a
portion of it, either verbatim or with modifications and/or translated
straightforwardly into another language.  (Hereinafter, translation is
included without limitation in the term "modification".)

  "Source code" for a work means the preferred form of the work for
making modifications to it.  For a library, complete source code means
all the source code for all modules it contains, plus any associated
interface definition files, plus the scripts used to control compilation
and installation of the library.

  Activities other than copying, distribution and modification are not
covered by this License; they are outside its scope.  The act of
running a program using the Library is not restricted, and output from
such a program is covered only if its contents constitute a work based
on the Library (independent of the use of the Library in a tool for
writing it).  Whether that is true depends on what the Library does
and what the program that uses the Library does.

  1. You may copy and distribute verbatim copies of the Library's
complete source code as you receive it, in any medium, provided that
you conspicuously and appropriately publish on each copy an
appropriate copyright notice and disclaimer of warranty; keep intact
all the notices that refer to this License and to the absence of any
warranty; and distribute a copy of this License along with the
Library.

  You may charge a fee for the physical act of transferring a copy,
and you may at your option offer warranty protection in exchange for a
fee.

  2. You may modify your copy or copies of the Library or any portion
of it, thus forming a work based on the Library, and copy and
distribute such modifications or work under the terms of Section 1
above, provided that you also meet all of these conditions:

    a) The modified work must itself be a software library.

    b) You must cause the files modified to carry prominent notices
    stating that you changed the files and the date of any change.

    c) You must cause the whole of the work to be licensed at no
    charge to all third parties under the terms of this License.

    d) If a facility in the modified Library refers to a function or a
    table of data to be supplied by an application program that uses
    the facility, other than as an argument passed when the facility
    is invoked, then you must make a good faith effort to ensure that,
    in the event an application does not supply such function or
    table, the facility still operates, and performs whatever part of
    its purpose remains meaningful.

    (For example, a function in a library to compute square roots has
    a purpose that is entirely well-defined independent of the
    application.  Therefore, Subsection 2d requires that any
    application-supplied function or table used by this function must
    be optional: if the application does not supply it, the square
    root function must still compute square roots.)

These requirements apply to the modified work as a whole.  If
identifiable sections of that work are not derived from the Library,
and can be reasonably considered independent and separate works in
themselves, then this License, and its terms, do not apply to those
sections when you distribute them as separate works.  But when you
distribute the same sections as part of a whole which is a work based
on the Library, the distribution of the whole must be on the terms of
this License, whose permissions for other licensees extend to the
entire whole, and thus to each and every part regardless of who wrote
it.

Thus, it is not the intent of this section to claim rights or contest
your rights to work written entirely by you; rather, the intent is to
exercise the right to control the distribution of derivative or
collective works based on the Library.

In addition, mere aggregation of another work not based on the Library
with the Library (or with a work based on the Library) on a volume of
a storage or distribution medium does not bring the other work under
the scope of this License.

  3. You may opt to apply the terms of the ordinary GNU General Public
License instead of this License to a given copy of the Library.  To do
this, you must alter all the notices that refer to this License, so
that they refer to the ordinary GNU General Public License, version 2,
instead of to this License.  (If a newer version than version 2 of the
ordinary GNU General Public License has appeared, then you can specify
that version instead if you wish.)  Do not make any other change in
these notices.

  Once this change is made in a given copy, it is irreversible for
that copy, so the ordinary GNU General Public License applies to all
subsequent copies and derivative works made from that copy.

  This option is useful when you wish to copy part of the code of
the Library into a program that is not a library.

  4. You may copy and distribute the Library (or a portion or
derivative of it, under Section 2) in object code or executable form
under the terms of Sections 1 and 2 above provided that you accompany
it with the complete corresponding machine-readable source code, which
must be distributed under the terms of Sections 1 and 2 above on a
medium customarily used for software interchange.

  If distribution of object code is made by offering access to copy
from a designated place, then offering equivalent access to copy the
source code from the same place satisfies the requirement to
distribute the source code, even though third parties are not
compelled to copy the source along with the object code.

  5. A program that contains no derivative of any portion of the
Library, but is designed to work with the Library by being compiled or
linked with it, is called a "work that uses the Library".  Such a
work, in isolation, is not a derivative work of the Library, and
therefore falls outside the scope of this License.

  However, linking a "work that uses the Library" with the Library
creates an executable that is a derivative of the Library (because it
contains portions of the Library), rather than a "work that uses the
library".  The executable is therefore covered by this License.
Section 6 states terms for distribution of such executables.

  When a "work that uses the Library" uses material from a header file
that is part of the Library, the object code for the work may be a
derivative work of the Library even though the source code is not.
Whether this is true is especially significant if the work can be
linked without the Library, or if the work is itself a library.  The
threshold for this to be true is not precisely defined by law.

  If such an object file uses only numerical parameters, data
structure layouts and accessors, and small macros and small inline
functions (ten lines or less in length), then the use of the object
file is unrestricted, regardless of whether it is legally a derivative
work.  (Executables containing this object code plus portions of the
Library will still fall under Section 6.)

  Otherwise, if the work is a derivative of the Library, you may
distribute the object code for the work under the terms of Section 6.
Any executables containing that work also fall under Section 6,
whether or not they are linked directly with the Library itself.

  6. As an exception to the Sections above, you may also combine or
link a "work that uses the Library" with the Library to produce a
work containing portions of the Library, and distribute that work
under terms of your choice, provided that the terms permit
modification of the work for the customer's own use and reverse
engineering for debugging such modifications.

  You must give prominent notice with each copy of the work that the
Library is used in it and that the Library and its use are covered by
this License.  You must supply a copy of this License.  If the work
during execution displays copyright notices, you must include the
copyright notice for the Library among them, as well as a reference
directing the user to the copy of this License.  Also, you must do one
of these things:

    a) Accompany the work with the complete corresponding
    machine-readable source code for the Library including whatever
    changes were used in the work (which must be distributed under
    Sections 1 and 2 above); and, if the work is an executable linked
    with the Library, with the complete machine-readable "work that
    uses the Library", as object code and/or source code, so that the
    user can modify the Library and then relink to produce a modified
    executable containing the modified Library.  (It is understood
    that the user who changes the contents of definitions files in the
    Library will not necessarily be able to recompile the application
    to use the modified definitions.)

    b) Use a suitable shared library mechanism for linking with the
    Library.  A suitable mechanism is one that (1) uses at run time a
    copy of the library already present on the user's computer system,
    rather than copying library functions into the executable, and (2)
    will operate properly with a modified version of the library, if
    the user installs one, as long as the modified version is
    interface-compatible with the version that the work was made with.

    c) Accompany the work with a written offer, valid for at
    least three years, to give the same user the materials
    specified in Subsection 6a, above, for a charge no more
    than the cost of performing this distribution.

    d) If distribution of the work is made by offering access to copy
    from a designated place, offer equivalent access to copy the above
    specified materials from the same place.

    e) Verify that the user has already received a copy of these
    materials or that you have already sent this user a copy.

  For an executable, the required form of the "work that uses the
Library" must include any data and utility programs needed for
reproducing the executable from it.  However, as a special exception,
the materials to be distributed need not include anything that is
normally distributed (in either source or binary form) with the major
components (compiler, kernel, and so on) of the operating system on
which the executable runs, unless that component itself accompanies
the executable.

  It may happen that this requirement contradicts the license
restrictions of other proprietary libraries that do not normally
accompany the operating system.  Such a contradiction means you cannot
use both them and the Library together in an executable that you
distribute.

  7. You may place library facilities that are a work based on the
Library side-by-side in a single library together with other library
facilities not covered by this License, and distribute such a combined
library, provided that the separate distribution of the work based on
the Library and of the other library facilities is otherwise
permitted, and provided that you do these two things:

    a) Accompany the combined library with a copy of the same work
    based on the Library, uncombined with any other library
    facilities.  This must be distributed under the terms of the
    Sections above.

    b) Give prominent notice with the combined library of the fact
    that part of it is a work based on the Library, and explaining
    where to find the accompanying uncombined form of the same work.

  8. You may not copy, modify, sublicense, link with, or distribute
the Library except as expressly provided under this License.  Any
attempt otherwise to copy, modify, sublicense, link with, or
distribute the Library is void, and will automatically terminate your
rights under this License.  However, parties who have received copies,
or rights, from you under this License will not have their licenses
terminated so long as such parties remain in full compliance.

  9. You are not required to accept this License, since you have not
signed it.  However, nothing else grants you permission to modify or
distribute the Library or its derivative works.  These actions are
prohibited by law if you do not accept this License.  Therefore, by
modifying or distributing the Library (or any work based on the
Library), you indicate your acceptance of this License to do so, and
all its terms and conditions for copying, distributing or modifying
the Library or works based on it.

  10. Each time you redistribute the Library (or any work based on the
Library), the recipient automatically receives a license from the
original licensor to copy, distribute, link with or modify the Library
subject to these terms and conditions.  You may not impose any further
restrictions on the recipients' exercise of the rights granted herein.
You are not responsible for enforcing compliance by third parties with
this License.

  11. If, as a consequence of a court judgment or allegation of patent
infringement or for any other reason (not limited to patent issues),
conditions are imposed on you (whether by court order, agreement or
otherwise) that contradict the conditions of this License, they do not
excuse you from the conditions of this License.  If you cannot
distribute so as to satisfy simultaneously your obligations under this
License and any other pertinent obligations, then as a consequence you
may not distribute the Library at all.  For example, if a patent
license would not permit royalty-free redistribution of the Library by
all those who receive copies directly or indirectly through you, then
the only way you could satisfy both it and this License would be to
refrain entirely from distribution of the Library.

If any portion of this section is held invalid or unenforceable under any
particular circumstance, the balance of the section is intended to apply,
and the section as a whole is intended to apply in other circumstances.

It is not the purpose of this section to induce you to infringe any
patents or other property right claims or to contest validity of any
such claims; this section has the sole purpose of protecting the
integrity of the free software distribution system which is
implemented by public license practices.  Many people have made
generous contributions to the wide range of software distributed
through that system in reliance on consistent application of that
system; it is up to the author/donor to decide if he or she is willing
to distribute software through any other system and a licensee cannot
impose that choice.

This section is intended to make thoroughly clear what is believed to
be a consequence of the rest of this License.

  12. If the distribution and/or use of the Library is restricted in
certain countries either by patents or by copyrighted interfaces, the
original copyright holder who places the Library under this License may add
an explicit geographical distribution limitation excluding those countries,
so that distribution is permitted only in or among countries not thus
excluded.  In such case, this License incorporates the limitation as if
written in the body of this License.

  13. The Free Software Foundation may publish revised and/or new
versions of the Lesser General Public License from time to time.
Such new versions will be similar in spirit to the present version,
but may differ in detail to address new problems or concerns.

Each version is given a distinguishing version number.  If the Library
specifies a version number of this License which applies to it and
"any later version", you have the option of following the terms and
conditions either of that version or of any later version published by
the Free Software Foundation.  If the Library does not specify a
license version number, you may choose any version ever published by
the Free Software Foundation.

  14. If you wish to incorporate parts of the Library into other free
programs whose distribution conditions are incompatible with these,
write to the author to ask for permission.  For software which is
copyrighted by the Free Software Foundation, write to the Free
Software Foundation; we sometimes make exceptions for this.  Our
decision will be guided by the two goals of preserving the free status
of all derivatives of our free software and of promoting the sharing
and reuse of software generally.

                            NO WARRANTY

  15. BECAUSE THE LIBRARY IS LICENSED FREE OF CHARGE, THERE IS NO
WARRANTY FOR THE LIBRARY, TO THE EXTENT PERMITTED BY APPLICABLE LAW.
EXCEPT WHEN OTHERWISE STATED IN WRITING THE COPYRIGHT HOLDERS AND/OR
OTHER PARTIES PROVIDE THE LIBRARY "AS IS" WITHOUT WARRANTY OF ANY
KIND, EITHER EXPRESSED OR IMPLIED, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE.  THE ENTIRE RISK AS TO THE QUALITY AND PERFORMANCE OF THE
LIBRARY IS WITH YOU.  SHOULD THE LIBRARY PROVE DEFECTIVE, YOU ASSUME
THE COST OF ALL NECESSARY SERVICING, REPAIR OR CORRECTION.

  16. IN NO EVENT UNLESS REQUIRED BY APPLICABLE LAW OR AGREED TO IN
WRITING WILL ANY COPYRIGHT HOLDER, OR ANY OTHER PARTY WHO MAY MODIFY
AND/OR REDISTRIBUTE THE LIBRARY AS PERMITTED ABOVE, BE LIABLE TO YOU
FOR DAMAGES, INCLUDING ANY GENERAL, SPECIAL, INCIDENTAL OR
CONSEQUENTIAL DAMAGES ARISING OUT OF THE USE OR INABILITY TO USE THE
LIBRARY (INCLUDING BUT NOT LIMITED TO LOSS OF DATA OR DATA BEING
RENDERED INACCURATE OR LOSSES SUSTAINED BY YOU OR THIRD PARTIES OR A
FAILURE OF THE LIBRARY TO OPERATE WITH ANY OTHER SOFTWARE), EVEN IF
SUCH HOLDER OR OTHER PARTY HAS BEEN ADVISED OF THE POSSIBILITY OF SUCH
DAMAGES.

                     END OF TERMS AND CONDITIONS

           How to Apply These Terms to Your New Libraries

  If you develop a new library, and you want it to be of the greatest
possible use to the public, we recommend making it free software that
everyone can redistribute and change.  You can do so by permitting
redistribution under these terms (or, alternatively, under the terms of the
ordinary General Public License).

  To apply these terms, attach the following notices to the library.  It is
safest to attach them to the start of each source file to most effectively
convey the exclusion of warranty; and each file should have at least the
"copyright" line and a pointer to where the full notice is found.

    <one line to give the library's name and a brief idea of what it does.>
    Copyright (C) <year>  <name of author>

    This library is free software; you can redistribute it and/or
    modify it under the terms of the GNU Lesser General Public
    License as published by the Free Software Foundation; either
    version 2.1 of the License, or (at your option) any later version.

    This library is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU
    Lesser General Public License for more details.

    You should have received a copy of the GNU Lesser General Public
    License along with this library; if not, see <https://www.gnu.org/licenses/>.

Also add information on how to contact you by electronic and paper mail.

You should also get your employer (if you work as a programmer) or your
school, if any, to sign a "copyright disclaimer" for the library, if
necessary.  Here is a sample; alter the names:

  Yoyodyne, Inc., hereby disclaims all copyright interest in the
  library `Frob' (a library for tweaking knobs) written by James Random Hacker.

  <signature of Moe Ghoul>, 1 April 1990
  Moe Ghoul, President of Vice

That's all there is to it!
```
