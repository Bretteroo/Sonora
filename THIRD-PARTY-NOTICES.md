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
| [three](https://threejs.org/) | 0.187.0 | MIT | Renders CR100's, CR200's, and CR300's cradles in 3D, lit and shaded, with its room environment, rounded box geometry, and creased-normals helper; loaded only when a cradle is shown. |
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
| [fastapi](https://github.com/fastapi/fastapi) | 0.168.4 | MIT |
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

### three 0.187.0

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

The license of hls.js, of Material Color Utilities, of Material Design Icons and of Permanent Marker.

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
