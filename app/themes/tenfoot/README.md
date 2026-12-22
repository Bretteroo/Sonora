# Tenfoot

Tenfoot is Sonora's TV-first theme. It opens directly to Now Playing and is designed to be used from across the room with a directional remote or keyboard. No mouse or touchscreen required.

Tenfoot uses **1280 × 720** as its full-screen TV design reference and adapts to larger displays.

On a TV, Queue and Lyrics open beside the player. Open Browse, Alarms, Scenes, Room Groups, Rooms, and Settings from Menu. On a portrait phone, Menu also contains Lyrics and Queue. A focus outline shows which control Enter will activate.

## Navigation

- **Arrow keys** move focus between controls.
- **Enter** activates the focused control or opens the on-screen keyboard from a text field.
- **Backspace** goes back or dismisses a menu. While editing text, it deletes characters.
- **Escape** dismisses the active popup or returns focus to the player, depending on the panel.

See **Settings → Keyboard Shortcuts** for playback and navigation shortcuts.

## How the theme is organized

- [Player.jsx](Player.jsx) renders Now Playing and opens the panels.
- [StandardPanel.jsx](StandardPanel.jsx) provides shared panel headers, row controls, and directional traversal.
- [usePanelListNavigation.js](usePanelListNavigation.js) handles focus within standard lists. [panelNavigation.js](panelNavigation.js) connects panel entry and Back to the player.
- [m3.jsx](m3.jsx) provides buttons, fields, menus, and dialogs. [tf.css](tf.css) defines their appearance.
- [index.jsx](index.jsx) connects the theme to Sonora's shared state and handles global shortcuts.

## Testing

Review layout, readability, and remote navigation at 1280 × 720 from your usual viewing distance. Most automated browser scenarios use 1280 × 720. The portrait Queue shortcut case uses 390 × 844. Run these commands from the repository root.

The standalone Node check covers which Browse row actions are offered, their order, and when they are disabled.

```sh
node app/themes/tenfoot/browseRowActions.check.mjs
```

The pytest wrapper runs thirteen Firefox scenarios covering message access and dismissal, bulk action focus return in Browse and Queue, nested Browse return, scene and alarm durations, Backspace handling, Escape dismissal and focus return, and Queue reordering across a page boundary. It also checks that the player ignores a delayed queue response from the previous room, shares its startup request with the Queue panel, and jumps directly to a distant track. It covers playlist removal during a delayed reorder refresh and Queue shortcut focus return in phone portrait. It uses the frontend npm dependencies and mocks Sonora's API, so no running Sonora server or speaker is required.

```sh
python -m pytest -q app/themes/tenfoot/tests/test_browser_regressions.py
```

If pytest skips the scenarios because it cannot find Playwright or Firefox, set `PLAYWRIGHT_CORE` to the path to `playwright-core/index.mjs` and `PLAYWRIGHT_FIREFOX` to the Playwright Firefox executable. Then rerun the command.

The on-screen keyboard smoke test uses a running Sonora instance that serves Tenfoot. It checks Done, Cancel, and focus return from Browse search, plus text entry on touchscreens. With those same paths set, run the following command. The Sonora URL defaults to `http://localhost:50205/` and can be overridden with a third argument.

```sh
node app/themes/tenfoot/tests/osk-edit.mjs "$PLAYWRIGHT_CORE" "$PLAYWRIGHT_FIREFOX"
```
