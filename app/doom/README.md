# Doom, for Sonora's CR300 theme

This folder is a separate program from Sonora. It is licensed under the GNU General Public
License, version 2 or (at your option) any later version; the license text is in `LICENSE`.
Sonora itself is under a different license (AGPL-3.0-only) and shares no code with this
program. Sonora shows it in a frame on the CR300 theme's screen and exchanges messages with it
(keys, turns of the wheel, the volume; "ready", "quit", "failed").

## What is here

- `engine/` is [doomgeneric](https://github.com/ozkl/doomgeneric) by ozkl, a portable Doom
  engine derived from Chocolate Doom, unchanged, at commit
  `e257a09527062bfb986b6e5e0780839b6cbd5b71`. Its source files carry the GNU GPL notice
  ("either version 2 of the License, or (at your option) any later version"), with copyright
  by id Software, Inc. and Simon Howard. `engine/LICENSE` and `engine/README.md` are its own.
- `sonora/` is the platform layer written for this use, under the same license:
  `doomgeneric_sonora.c` (picture, keys, files, and its own `I_Quit`, which the `Makefile` puts
  in place of the engine's so that quitting ends the program), `i_websound.c` (sound and music handed to
  the page), and the `Makefile`.
- `web/` is the page the engine runs in, under the same license: `index.html` and `player.js`
  (drawing, keyboard, sound effects through Web Audio, and a small synthesizer that plays the
  game's music scores with oscillators and noise; it uses no instrument samples).
- `dist/` is the program as built from the above: `doom.js` and `doom.wasm` from the C
  sources, and copies of the two files in `web/`. This is what Sonora serves at `/doom/`.

The complete corresponding source of what is in `dist/` is this folder.

## The game's data is not here

No part of the game itself is in this folder or anywhere in Sonora: no levels, graphics,
sounds, or music. The engine needs the data file of Doom's shareware release, `DOOM1.WAD`
(version 1.9). The first time someone opens Doom in the CR300 theme, Sonora asks whether to
download it. If they agree, the Sonora server fetches
<https://archive.org/download/DoomsharewareEpisode/doom.ZIP> once, takes `DOOM1.WAD` out of
it, checks it against the file's known SHA-1 digest, and keeps it in its data folder
(`doom/doom1.wad`). That file belongs to its owners and is not covered by either license here.

## Building

```sh
./build.sh
```

This needs Docker. It compiles the engine with Emscripten 4.0.10 in the `emscripten/emsdk`
image and copies the page beside the result in `dist/`.
