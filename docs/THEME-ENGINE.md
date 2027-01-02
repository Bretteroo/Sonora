# Theme engine 1.3: what a theme's code can use

Everything here stays, under the same name, in every 1.x engine. Anything in Sonora that is not here can change at any time, and `theme-kit/build.mjs` refuses it. [THEMES.md](../THEMES.md) explains how to use this. The same list, for a program to read, is [app/backend/theme_engine.json](../app/backend/theme_engine.json).

This page is written from the source by `app/tests/theme_engine_build.py`. Do not edit it by hand.

- [Speaker actions](#speaker-actions): `useSystem().actions`
- [Calls to Sonora](#calls-to-sonora): `api`
- [What a room holds](#what-a-room-holds): the fields of a zone and its transport, and what else `useSystem()` gives
- [Modules](#modules): everything to import
- [Words](#words): text already translated, for `t()`

## Speaker actions

`const { actions } = useSystem()`. Each returns a promise, and shows its own notice when a speaker refuses.

- `addFavorite(uuid)`
- `addFavoriteItem(uuid, body)`
- `addRadioStation(uuid, url, title, kind = 'stations')`
- `addToPlaylist(uuid, id, item, sourceId = '')`
- `clearQueue(uuid)`
- `createPlaylist(uuid, title)`
- `createStereoPair(uuid, rightUuid)`
- `delegate(uuid, heir)`
- `enqueue(uuid, item, position = 0)`<br>An item dropped into the queue. `position` is 1-based; 0 is the end, which is what the apps' "Add to End of Queue" asks for.
- `join(uuid, coordinator)`
- `leave(uuid)`
- `movePlaylistTrack(uuid, id, index, to)`
- `next(uuid)`
- `nudgeVolume(uuid, delta)`
- `pause(uuid)`
- `play(uuid)`<br>A Play that does not start is reported by the speaker itself, in an AVTransport event naming the status and what failed, and the notice is raised from there (see playbackError above). Watching the transport from here could only ever guess: a service resolving a URL of its own sits in STOPPED for seconds and then plays perfectly, which the old check read as a failure and toasted over the top of.
- `previous(uuid)`
- `rateItemById(uuid, sid, itemId, rating)`<br>Every service names its own ratings, in the map that travels with the item: the id to send is the button's. Pandora's thumbs were once a table written out by hand here, because its map uses the newer spelling the reader did not know.
- `refresh()`
- `removeFavorite(uuid, id)`
- `removeFromQueue(uuid, index)`
- `removePlaylist(uuid, id)`
- `removePlaylistTrack(uuid, id, index)`
- `removeRadioStation(uuid, id)`
- `rename(uuid, name)`
- `renameFavorite(uuid, id, current, title)`
- `renamePlaylist(uuid, id, current, title)`
- `reorderQueue(uuid, start, insertBefore, count = 1)`
- `saveQueue(uuid, title, objectId = '')`
- `sceneQuietSeen()`
- `scenesChanged()`<br>A scene was saved, removed, set or ended from this page: every list of scenes reads again now, without waiting on the server's push (which does not arrive while the socket is between connections).
- `seek(uuid, position)`
- `seekTrack(uuid, track)`
- `separateStereoPair(uuid)`
- `serviceAction(uuid, sid, link)`<br>The URL names which of the service's own declared actions to carry out; the method and headers come from what the service declared, not from here, so there is nothing for a caller to point elsewhere.
- `serviceFavorite(sid, body)`
- `setAlbumShuffle(uuid, shuffle)`<br>Before an album replaces a room's queue: its Shuffle key turns shuffle on and its Play key turns it off. The mode is the queue's, so it goes to the room the album goes to, and is kept for the queue where a station is what plays there now.
- `setCrossfade(uuid, enabled)`<br>A source the speaker will not crossfade (a Spotify Connect queue) is not asked: a keyboard shortcut reached it past the dimmed key and the speaker answered UPnP 712.
- `setGroupVolume(uuid, level)`
- `setMute(uuid, muted, group = false)`
- `setPlayMode(uuid, mode, { held = false } = {})`<br>A mode the speaker said it will not take for what it plays is not asked for: the keyboard shortcuts reach past a dimmed key. `held` says the mode is for the room's queue rather than for what plays: a queue waiting beside a station takes it when it next plays (transport.queue_play_mode is what it waits with).
- `setRadioLocation(uuid, node, city)`
- `setSleepTimer(uuid, duration)`
- `setSource(uuid, body)`
- `setStatusLight(uuid, on)`
- `setTone(uuid, patch)`
- `setVolume(uuid, level)`
- `stop(uuid, { tv = false } = {})`<br>Not asked for where the speaker says it will not take it: an S2 soundbar on its TV input lists only "Set, Play" and answers Stop with 701, whichever button, menu or "pause all" reached for it. `tv` asks that a soundbar go back to its television input as it stops; the server decides whether the room is one.

## Calls to Sonora

`import { api } from '.../frontend/src/lib/api.js'`. Each returns a promise of the answer, and throws an `ApiError` when it fails. Where `actions` has the same thing, use that: it updates the page at once and reports failures.

- `addFavorite(uuid)  ->  POST /api/zones/`
- `addFavoriteItem(body)  ->  POST /api/favorites/add`
- `addPin(body)  ->  POST /api/pins`
- `addRadioStation(body)  ->  POST /api/radio`
- `addScene(body)  ->  POST /api/scenes`
- `addToPlaylist(body)  ->  POST /api/playlists/add`
- `addToUserPlaylist(sid, body)  ->  POST /api/services/`
- `advancedSettings(household)  ->  GET /api/households/`
- `alarms(zone)  ->  GET /api/alarms`
- `appUpdate()  ->  GET /api/app-update`
- `applyScene(id)  ->  POST /api/scenes/`
- `applySceneBody(body)  ->  POST /api/scenes/apply`
- `browse(objectId, { zone, start = 0, count = 100, sort = '' } = {})  ->  GET /api/browse`
- `browseService(sid, { zone, item = 'root', count = 100, index = 0, account = '', art = 0 } = {})  ->  GET /api/services/`
- `captureScene(body)  ->  POST /api/scenes/capture`
- `clearQueue(uuid)  ->  DELETE /api/queue/`
- `cloudLogin(email, password)  ->  POST /api/cloud/login`
- `cloudLogout()  ->  POST /api/cloud/logout`
- `cloudStatus()  ->  GET /api/cloud/status`
- `completeLink(sid, body)  ->  POST /api/services/`
- `contentFiltering(zone)  ->  GET /api/content-filtering`
- `createAlarm(body)  ->  POST /api/alarms`
- `createPlaylist(body)  ->  POST /api/playlists`
- `createStereoPair(uuid, rightUuid)  ->  POST /api/zones/`
- `crossfade(uuid, enabled)  ->  POST /api/zones/`
- `delegate(uuid, heir)  ->  POST /api/zones/`
- `deleteAlarm(id, zone)  ->  DELETE /api/alarms/`
- `deleteTheme(id)  ->  DELETE /api/themes/`
- `diagnostics({ household, probe = true, samples = 15 } = {})  ->  GET /api/diagnostics`
- `doomFetch()  ->  POST /api/doom/wad`
- `doomStatus()  ->  GET /api/doom`<br>Doom (a separate program the CR300 theme shows): whether its files and the game's data are here, and the fetch of that data, which the reader has agreed to.
- `dropouts()  ->  GET /api/dropouts`
- `endScene(key)  ->  POST /api/scenes/`
- `errorLog()  ->  GET /api/log`
- `favorites(zone)  ->  GET /api/favorites`
- `health()  ->  GET /api/health`
- `installTheme(file, replace = false)  ->  POST /api/themes`<br>The body is the theme archive itself, posted byte for byte: the server opens the zip, so nothing here reads or repacks it. `replace`: over the copy already installed, which is otherwise a 409 that names both versions.
- `itemMetadata(uuid)  ->  GET /api/zones/`<br>The browser room has no speaker behind it, so its item is asked for by what it plays (browserItem.js), straight from the service; with nothing a service serves playing there, the answer is the empty one, rather than a 404 from the backend for every pane that asks (99 an hour).
- `join(uuid, coordinator)  ->  POST /api/zones/`
- `keepThemeSettings(id, changes)  ->  PUT /api/themes/`
- `labsServices(zone)  ->  GET /api/services/labs`
- `leave(uuid)  ->  DELETE /api/zones/`
- `libraryLetters(objectId, { zone } = {})  ->  GET /api/browse/letters`
- `librarySettings(zone)  ->  GET /api/library`
- `linkService(sid, body)  ->  POST /api/services/`
- `movePlaylistTrack(body)  ->  POST /api/playlists/move-track`
- `mute(uuid, muted, group = false)  ->  POST /api/zones/`
- `nudgeVolume(uuid, delta)  ->  POST /api/zones/`
- `pins(zone)  ->  GET /api/pins`
- `playMode(uuid, mode, held = false)  ->  POST /api/zones/`<br>`held`: the mode is for the room's queue, kept until the queue plays where the room takes none now (a station beside it).
- `playerDetails(uuid)  ->  GET /api/players/`<br>A product's own facts for View System Details (model, color, Max Volume, version), read from the player; its picture at playerIcon.
- `playerIcon(uuid)  ->  GET /api/players/`
- `playlists(zone)  ->  GET /api/playlists`
- `queue(uuid, { start = 0, count = 200 } = {})  ->  GET /api/queue/`
- `radio(zone)  ->  GET /api/radio`
- `radioLocation(zone)  ->  GET /api/radio-location`
- `rateBrowserItem(body)  ->  POST /api/stream/rate`
- `rateItem(sid, body)  ->  POST /api/services/`
- `recent(zone)  ->  GET /api/recent`
- `refresh()  ->  POST /api/refresh`
- `removeFavorite(body)  ->  POST /api/favorites/remove`
- `removeFromQueue(uuid, index)  ->  DELETE /api/queue/`
- `removePin(zone, sid, item)  ->  DELETE /api/pins`
- `removePlaylist(body)  ->  POST /api/playlists/remove`
- `removePlaylistTrack(body)  ->  POST /api/playlists/remove-track`
- `removeRadioStation(body)  ->  POST /api/radio/remove`
- `removeScene(id)  ->  DELETE /api/scenes/`
- `removeService(sid, body)  ->  DELETE /api/services/`
- `renameFavorite(body)  ->  POST /api/favorites/rename`
- `renamePlaylist(body)  ->  POST /api/playlists/rename`
- `renameServiceAccount(sid, body)  ->  POST /api/services/`
- `reorderQueue(uuid, body)  ->  POST /api/queue/`
- `roomSettings(uuid)  ->  GET /api/zones/`<br>A room's settings need a room: an empty id (a pane open before any room is chosen) is answered here instead of as GET /api/zones//settings.
- `saveQueue(uuid, title, objectId = '')  ->  POST /api/queue/`
- `scenes()  ->  GET /api/scenes`<br>Scenes are Sonora's own (backend/sonos/scenes.py): every household's, with the rooms a scene is built from and which are on.
- `searchService(sid, { zone, term, account = '', category = '', count = 10, index = 0 } = {})  ->  GET /api/services/`
- `seek(uuid, body)  ->  POST /api/zones/`
- `separateStereoPair(uuid)  ->  POST /api/zones/`
- `serviceAction(sid, body)  ->  POST /api/services/`
- `serviceExtended(sid, item, zone, account = '')  ->  GET /api/services/`
- `serviceFavorite(sid, body)  ->  POST /api/services/`
- `serviceItem(sid, item, zone, account = '')  ->  GET /api/services/`
- `serviceLetters(sid, { zone, item, account = '' } = {})  ->  GET /api/services/`<br>Where each letter starts in a long list, for an alphabet bar: the service's own count, or the speakers' for their library. Empty when the list has no index.
- `serviceText(sid, item, type, zone, account = '')  ->  GET /api/services/`
- `services(zone)  ->  GET /api/services`
- `setAdvancedSetting(household, key, value)  ->  POST /api/households/`
- `setAlarm(id, body)  ->  POST /api/alarms/`
- `setContentFiltering(body)  ->  POST /api/content-filtering`
- `setLibrary(body)  ->  POST /api/library`
- `setPlayerColor(uuid, color)  ->  POST /api/players/`<br>For a player that names no color of its own; '' is Unknown. Answers with the player's details as they now read.
- `setRadioLocation(body)  ->  POST /api/radio-location`
- `setRoomSettings(uuid, body)  ->  POST /api/zones/`
- `setSleepTimer(uuid, duration)  ->  POST /api/zones/`
- `setSource(uuid, body)  ->  POST /api/zones/`
- `setSystemName(body)  ->  POST /api/system-names`
- `setTime(body)  ->  POST /api/time`
- `settings(uuid, patch)  ->  POST /api/zones/`
- `setupCancel(id)  ->  DELETE /api/setup/`
- `setupFinish(id, body)  ->  POST /api/setup/`
- `setupJoin(id)  ->  POST /api/setup/`
- `setupStart(body)  ->  POST /api/setup`<br>Adding a device to a system: open a session, follow it, then name it.
- `setupStatus(id)  ->  GET /api/setup/`
- `sleepTimer(uuid)  ->  GET /api/zones/`<br>The browser room's timer is the page's own (browserSleep.js); it is answered here in the speakers' shape so every sleep pane reads it the same way, and the all-timers list carries it beside theirs.
- `sleepTimers()  ->  GET /api/sleep`
- `snoozeAlarm(uuid, duration = '0:09:00')  ->  POST /api/zones/`
- `softwareUpdate(household)  ->  GET /api/households/`
- `songbookArtists(tab, zone, start = 0, count = 100)  ->  GET /api/songbook/artists`
- `songbookFavorites(zone)  ->  GET /api/songbook/favorites`
- `songbookFile(tab, id, name, zone)  ->  POST /api/songbook/file`
- `songbookNumber(number, zone)  ->  GET /api/songbook/number/`
- `songbookReserve(tab, id, zone)  ->  POST /api/songbook/reserve`
- `songbookSearch(tab, term, zone, quick)  ->  GET /api/songbook/search`<br>A tab's write-in line: what a name finds, then the artist filed or the song numbered when one is picked. `quick` asks for what the service answers without opening a folder; the answer's `more` says whether asking again without it would find more.
- `songbookSongs(tab, artist, name, zone)  ->  GET /api/songbook/songs`
- `songbookTabs(zone)  ->  GET /api/songbook/tabs`<br>The songbook: the sources that list their artists, an artist's songs, and the number Sonora keeps against each song.
- `startSoftwareUpdate(household, player = '')  ->  POST /api/households/`<br>`player`, a uuid, updates that player alone; without it every player that is behind.
- `state()  ->  GET /api/state`
- `stationPicture(uri, zone = '', account = '')  ->  GET /api/stream/item-metadata`<br>A station's own picture, from its service, for a station playing in the browser room that came with none (localOut.js, lapse).
- `streamFormat(url, duration = 0)  ->  GET /api/stream/format`<br>What a radio stream says is on now (its ICY StreamTitle), read by Sonora.
- `streamJump(session, index, after = null)  ->  POST /api/stream/`<br>One track of the album or playlist the browser room is playing, by its place (from 0) in the list the session answered with. With the places that have their turns after it, one that cannot play here is passed over for them.
- `streamNext(session, { why = '', at = '' } = {})  ->  GET /api/stream/next`<br>The next track of a station the browser room is listening to. A station that says what may be done with its songs is told which of them the room is `at` and `why` another is wanted.
- `streamQueueEdit(session, body)  ->  POST /api/stream/`<br>Its list edited (remove / move / clear, places from 0), or saved as a Sonos playlist through a speaker of its household.
- `streamQueueStart(body)  ->  POST /api/stream/queue`<br>Add to Queue when the room holds no list: one is started, headed by the track playing if there is one, and the answer names its session.
- `streamRebuild(body)  ->  POST /api/stream/rebuild`
- `streamSave(session, body)  ->  POST /api/stream/`
- `streamThrough(url, hls)  ->  GET /api/stream/through`<br>A URL the page itself can play, for the "This browser" room. `zone` is the room the listing was browsed through: which household, and so which service login, resolves the URI. Sonora's own address for a stream it named directly, for a page that may no longer reach the station itself.
- `streamTitle(url, station = '')  ->  GET /api/stream/title`
- `streamUrl(uri, zone = '', start = '')  ->  GET /api/stream`
- `systemNames()  ->  GET /api/system-names`
- `themeSettings(id)  ->  GET /api/themes/`<br>What a theme keeps on the server for every browser that wears it: named values, read whole and written by name (null drops one).
- `themes()  ->  GET /api/themes`
- `timeSettings(zone)  ->  GET /api/time`
- `tone(uuid, patch)  ->  POST /api/zones/`
- `transport(uuid, action)  ->  POST /api/zones/`
- `updateAlarm(id, body)  ->  PUT /api/alarms/`
- `updateScene(id, body)  ->  PUT /api/scenes/`
- `userPlaylists(sid, { zone, account = '', probe = false } = {})  ->  GET /api/services/`<br>The account's own playlists on the service ("Add Song to <service> Playlist"); `probe` only asks whether there are any.
- `volume(uuid, level, group = false)  ->  POST /api/zones/`

## What a room holds

`const { zones, zoneList, groups, households } = useSystem()`. A zone is a room. Fields not listed here are Sonora's own bookkeeping and may change.

### A zone

- `uuid` (str): Names the room in every call.
- `name` (str): The room's name.
- `host` (str): The speaker's address.
- `model` (str)
- `model_number` (str)
- `generation` (str): `S1` or `S2`.
- `display_version` (str)
- `software_version` (str)
- `online` (bool): False for a speaker that is remembered and does not answer.
- `paired` (bool): Whether the room is more than one speaker: a stereo pair, or a home theater.
- `topology_label` (str): The name with what the room is made of, like `Den (L + R)`.
- `room_icon` (str): The household's icon for the room (x-rincon-roomicon:<name>, from the topology), which the 2018 Windows app drew beside the room's name.
- `has_balance` (bool): Whether the apps offer a Balance slider for the room (has_balance()).
- `volume` (int): 0 to 100.
- `muted` (bool)
- `bass` (int): -10 to 10.
- `treble` (int): -10 to 10.
- `loudness` (bool)
- `balance` (int)
- `channel_left` (int): The left and right channel levels (0-100) the balance is made of; set_balance attenuates one side, and the speaker reports both in its RenderingControl events.
- `channel_right` (int)
- `fixed_output` (bool): The volume cannot be changed.
- `speech_max` (bool): Whether speech enhancement offers a Max level beyond High.
- `supports_line_in` (bool)
- `line_in_connected` (bool): Whether something is plugged into that socket, from AudioIn events.
- `group_id` (str): Group identity, and whether this zone leads it.
- `is_coordinator` (bool): Whether the room leads its group.
- `group_members` (list[str]): The uuid of every room in the group, this one included.
- `group_volume` (int): 0 to 100, for the room's whole group.
- `group_muted` (bool)
- `transport` (transport): What the room is doing: the table below.
- `radio` (dict | None)
- `battery` (dict | None): A portable speaker's battery (battery.py): level, charging, power source, health and temperature, the room's lowest when it has several.
- `features` (list[str] | None): What the player declares it can do in its own /info ``deviceFeatures`` (S2 only: HEIGHT_CHANNEL_TUNING, STEREO_PAIR, MONO_SPEAKER, PORTABLE...).

### `zone.transport`

- `state` (str): `PLAYING`, `PAUSED_PLAYBACK`, `STOPPED`, or `TRANSITIONING` (starting, or buffering).
- `status` (str)
- `play_mode` (str): `NORMAL`, `REPEAT_ALL`, `REPEAT_ONE`, `SHUFFLE_NOREPEAT`, `SHUFFLE` (which repeats all), or `SHUFFLE_REPEAT_ONE`.
- `crossfade` (bool)
- `alarm_running` (bool): An alarm is sounding in the group (AVTransport's ``AlarmRunning``), and one is waiting out a snooze (``SnoozeRunning``).
- `snooze_running` (bool)
- `alarm_id` (str): The number of the alarm that is sounding or snoozed (``AlarmIDRunning``).
- `valid_play_modes` (str | None): The play modes the speaker says it will take for what it plays now (AVTransport's ``CurrentValidPlayModes``: "SHUFFLE,REPEAT,REPEATONE, CROSSFADE" for a queue, "CROSSFADE" for a service's radio, "" for a broadcast); None until the first event says.
- `track_number` (int): The place in the queue, from 1.
- `track_duration` (str): `H:MM:SS`.
- `track_uri` (str)
- `rel_time` (str): `H:MM:SS`, as last read.
- `position_exact` (bool): ``rel_time`` was read at the moment the speaker's count of seconds ticked over, so it is the position to a tenth of a second or so, not whole seconds cut short.
- `position_waiting` (bool): The track has just begun and its reading is 0:00, but the speaker's count has not yet been seen to move: a stream can sit at 0:00 for a few seconds while it buffers, reporting PLAYING all the while.
- `title` (str): The song.
- `artist` (str): The artist.
- `album` (str): The album.
- `album_art_uri` (str): Often a path on the speaker.
- `provider_art_uri` (str): The provider's own art URL for a service track, read from its SMAPI metadata after each track change.
- `explicit` (bool | None): Whether the service marks the playing track explicit, where it says so at all -- three-valued, as ``SmapiItem.explicit`` is.
- `audio_mime` (str): What the playing audio is, as far as anything states it (see audiofacts.py): the MIME type of its encoding, a bitrate in kbps, and the bit depth, sample rate in Hz, and lossless flag.
- `audio_codec` (str): The encoding as Sonora read it from the audio's own header (audioheader.py): "flac", "aac", "alac"... It settles what a type leaves open, as an MP4 file's does.
- `audio_bitrate` (int | None)
- `audio_bit_depth` (int | None)
- `audio_sample_rate` (int | None)
- `audio_lossless` (bool | None)
- `audio_variable` (bool | None): Whether a lossy file's bitrate varies (the figure is then its average); None where its header does not say.
- `audio_pending` (bool): True from a track's start until its audio has been read (or found unreadable), so a page can hold what it shows until all of it is in.
- `track_kind` (str): The kind of item playing, from the DIDL class the speaker reports: "track", "podcast", "audiobook", "station"... Now Playing switches its labels on it (Chapter / Author / Narrator for an audiobook).
- `narrator` (str)
- `book` (str)
- `stream_content` (str): What a broadcast says is on.
- `stream_show` (str): The show on air.
- `stream_show_id` (str): The provider's id for the show on air, which is what the apps' "Add to My Radio Shows" saves.
- `can_pause` (bool): Whether the source will take Pause.
- `can_stop` (bool): Whether the player takes Stop for what it plays now (an S2 soundbar on TV does not).
- `can_seek` (bool): Whether the source will take Seek.
- `can_next` (bool): Whether the source offers a next or previous track.
- `can_previous` (bool)
- `queue_length` (int)
- `service_id` (int | None): The music service behind ``track_uri`` (its ``sid``), named from the last catalog read, and the title of the container being played (a station, playlist or album): what the desktop apps print under the art.
- `service_name` (str)
- `container_title` (str)
- `queue_source` (str): The album or playlist the queue holds alone, when Sonora saw it handed over and nothing has been added since; empty otherwise.
- `queue_container` (str): The library object the queue was last filled from (``A:TRACKS``, an album's ``A:ALBUM/...``), read off EnqueuedTransportURI. The web client opens it from the bar's words for a library song, where a service song opens its album (play.sonos.com, 2026-09-30).
- `queue_container_sid` (int | None): The service ``queue_container`` belongs to; None for the library.
- `next_title` (str): The track the speaker says comes next (``NextTrackMetaData``): what the Mac app prints after "Next" when the queue it plays is not the speaker's own, a Spotify Connect session's cloud queue on ``x-rincon-queue:...#vli``, whose tracks Sonora cannot list.
- `next_artist` (str)
- `rating` (int): The speakers' own rating state for the playing item (0 none, 1 thumbs up, 2 thumbs down) and the provider id the item is rated by, so a rating made in any controller shows here.
- `item_id` (str)
- `media_uri` (str): The AVTransport URI itself (what is loaded): the queue, a station, a line-in.
- `position_age`: How many seconds ago `rel_time` was read. `useElapsed` does this sum.
- `source`: What kind of thing is playing: `queue`, `radio`, `service_stream`, `service_radio`, `service_hls`, `service_track`, `library_track`, `line_in`, `tv`, `external_session` (Spotify Connect or AirPlay, from another app), `http_stream`, `grouped` (this room follows another), `idle`, or `unknown`.
- `is_playing`: `state` is `PLAYING` or `TRANSITIONING`.
- `is_external_session`: Another app is in charge of the music. It can be steered and stopped, and not started from here.
- `can_crossfade`: Whether crossfade can be set for what is playing.
- `can_shuffle`: Whether shuffle can be set for what is playing.
- `can_repeat`: Whether repeat all can be set for what is playing.
- `can_repeat_one`: Whether repeat one can be set for what is playing.
- `queue_play_mode`: The mode the queue will play in when it is next the source, and empty while it is.
- `tv_input`: The television input in use, on a soundbar playing TV.
- `tv_signal_text`: What the speaker says of that input's signal. `tvSignalLine` words it.
- `tv_format_code`: The speaker's number for the sound format.
- `tv_signal`: Whether the television input has a signal. Null when it is not known.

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

- `title`: What to call the question.
- `body`: The question itself, which names the folder.
- `keeps`: What Sonora does with the login. Show it where the login is typed.
- `error`: What was wrong with the last login given, and empty until then. Show it in place of `keeps`.
- `username`: What to start the field with: the name Sonora had before, or nothing.
- `busy`: A login is being tried.
- `folder`: The folder, as `//server/share`.
- `server`: The name of its file server.
- `shown`: Call `shown()` as soon as the question is on the screen. A theme that doesn't, within a second and a half, is taken to have none, and the reader is told that it cannot ask.
- `submit`: `submit(username, password)` tries a login. If it opens the folder, `libraryLogin` is null again and the song plays. Returns a promise of `error`.
- `cancel`: `cancel()` leaves the folder's songs out.

## Modules

Import each by a path ending in `frontend/src/` and the name here.

### components/AboutSonora.jsx

- `default: AboutSonora({ onClose })`
- `useAboutRequest(open)`

### components/AlarmEditorPanel.jsx

- `default: AlarmEditorPanel({ alarm = null, rooms, households, onCancel, onSave, busy = false, clock = null, formId = undefined, Select = 'select', TimeInput = TimeField, heading = true, onPicker = null })`<br>The alarm editor every theme but Windows shares (Windows has the app's own dialog): the same fields the Sonos apps offer, drawn with the theme's tokens. "Choose…" swaps the form for a music picker: Sonos Chime, Sonos Playlists, Imported Playlists and each service, browsed in place. `Select` is the dropdown the room is chosen with: the browser's by default, or a theme's own (Material Girl passes its exposed dropdown, which follows its menus). `TimeInput` is the field the alarm's time is set with: Sonora's stepper by default, or a theme's own (Material Girl passes its Material 3 time picker).

### components/AlarmWhere.jsx

- `AlarmWhere({ alarm, t, empty = '' })`
- `RoomSceneHeading({ t })`<br>The alarm tables' "Room / Scene" column: each word with its mark letter in bold, and the mark that leads each row, R for a room and S for a scene (each language names its own letters).

### components/Art.jsx

- `artUrl(host, uri)`<br>Art paths reported by a speaker are relative to that speaker, and begin with a slash (/getaa?...). A path that does not is a music service's own ("images/playlist_legacy.png" is SoundCloud's), and no speaker has it. The backend completes those (backend/sonos/pictures.py).
- `cachedArt(url)`<br>Now-playing pictures come through Sonora's own cache (/api/art): the speakers fetch art from the service on every request and send no cache headers, which left the Mini Controller gray for seconds while the main window already showed the cover (Libby by OverDrive).
- `default: Art({ src, size = 16, alt = '', className, fallback = 'note', vector = false, brokenFallback = 'disc', fade = false })`<br>With `fade`, for a cover drawn large, a change of picture is a crossfade: the last one stays until the next has arrived, then fades across to it.
- `nowPlayingArt(host, transport, { best = false, zone = '' } = {})`<br>Everything known to picture what a room is playing, best source first: the speaker's copy, then the provider's own URL when the backend has read one from the service. With `best`, for a page that draws the cover large (Material Girl's Listen hero), the provider's own URL comes first, since it can be asked for a bigger copy where the speaker's cannot, and each URL asks Sonora for the largest copy its source gives up to the size drawn. Every other caller gets what it always has.

### components/Battery.jsx

- `batteryShown(zone)`
- `default: Battery({ battery, className = '', text = true })`
- `groupBattery(members)`<br>A room or group's battery: the lowest of its members that have one.

### components/Busy.jsx

- `default: Busy({ text = '', percent = null, onCancel = null })`<br>The desktop apps' blocking overlay (main/busyskin.xaml): the window dims under #000 at 50% and a box in the transient-message style holds a 28px #d9d9d9 spinner over the message, with a progress bar and Cancel when the operation reports either. Nothing under it can be clicked while it is up.

### components/CautionBadge.jsx

- `CautionBadge({ kind, size = 'small', title, logo })`<br>The mark itself. Small, a colored disc with a caution triangle overlaying the bottom-right corner of an icon (the parent must be positioned). Large, a colored oval beside the text that explains the state: the service's own logo sits in its left half and the triangle in its right, so the mark names the service it is about. `logo` is { icon, initials } for that.
- `serviceCaution(service)`<br>Every service listed is on the Sonos system. One whose login Sonora can't use is marked 'sonos', in yellow: it can be seen but not browsed until it is linked here. An account-less service on the system needs no Sonora link, so it gets none.

### components/DeviceGlyphs.jsx

- `default: deviceGlyph(model)`

### components/ErrorLog.jsx

- `default: ErrorLog({ className = '' })`<br>The apps' Error Log body: a read-only text with one entry per problem, each dated the app's way ("Saturday, September 5, 2026 - 8:08 AM Pacific Time") over its message, blank lines between. Sonora's entries are its backend's warnings and errors: speaker refusals, services out of reach.

### components/Icons.jsx

- `Alarm(p)`
- `CaretDown(p)`
- `Caution(p)`
- `Check(p)`
- `ChevronDown(p)`
- `ChevronLeft(p)`
- `ChevronRight(p)`
- `ChevronUp(p)`
- `Clef(p)`
- `Close(p)`
- `Coffee(p)`
- `Crossfade(p)`
- `Disc(p)`<br>The app's placeholder for art it could not load (browse_missing_album_art): a gray record on a faint square.
- `Ellipsis(p)`
- `Equalizer(p)`
- `Explicit(p)`
- `ExplicitWin(p)`
- `ExternalLink(p)`
- `Folder(p)`
- `Forward(p)`
- `Gear(p)`
- `GenericContainer(p)`<br>A container that brings no art and no kind: what the app shows for every row of Amazon Music's home and TuneIn's Change Location rows. The app's tile is a folder with notes cut out of it; this is Sonora's own drawing of that idea, a folder with a single note cut out, filling the same 40x32 of a 40px square at #666666.
- `GenericMulti(p)`
- `GenericMultiTrack(p)`<br>A list of tracks with no art of its own, as the Windows app draws it: three squares stepping down to the right, the front one with a pair of notes cut out (every genre under Apple Music's New > Top Songs, measured 2026-11-02: 20px of #666666 ink, squares 14px on a 3px step, in the middle of the 40px tile). Sonora's own drawing on a 20-unit grid inside a 40-unit view, one unit to the pixel at the 40px the Windows theme draws a placeholder.
- `GenericStation(p)`
- `GenericTrack(p)`<br>The app's generic art tiles (assets/browse/browse_generic_*.png), used when an item brings no art of its own: a single note for a track, broadcast waves for a station, a stack of squares with a note for a container of tracks, and a disc for an album. Each is a gray glyph on the same faint square the disc already used.
- `Group(p)`
- `GroupRooms(p)`<br>The Mac app's group button on a room tile: a rounded square left open at its foot, where a filled triangle rises through the gap (drawn to the S1 Mac app's proportions at 2x, 2026-09-23).
- `Headphones(p)`<br>TuneIn's three pinned rows in the app carry a headphone set, a radio and a map pin on its blue tile (2026-09-06). Sonora drew the radio for both of the two rows it had.
- `Heart(p)`
- `Infinity(p)`<br>A scene that plays until it is ended. Material Design Icons' "infinity" (Pictogrammers, Apache-2.0; THIRD-PARTY-NOTICES.md).
- `Info(p)`
- `Library(p)`
- `LineIn(p)`
- `MapPin(p)`
- `Mic(p)`
- `MissingService(p)`<br>The app's mark for a favorite whose service is no longer on the system (icn_missing_music_service): a disc with a slashed service tile.
- `Moon(p)`
- `NetworkShare(p)`<br>A network share, as the Mac lists one: a blue sphere with linked nodes (the Mac app's folder table, 2026-09-29). Sonora's own drawing.
- `Next(p)`
- `NoMusicTile(p)`<br>Group Rooms' picture when there is no music to show yet: Sonora's own tile, a flat blue square with the shared note glyph in white on it.
- `Note(p)`
- `Pause(p)`
- `Pin(p)`
- `Play(p)`
- `Playlist(p)`
- `Plus(p)`
- `Prev(p)`
- `Prohibit(p)`<br>A circle with a bar through it: what a service's "ban this" rating draws.
- `Queue(p)`
- `Radio(p)`
- `Refresh(p)`
- `Repeat(p)`
- `RepeatOne(p)`
- `Replay(p)`<br>Glyphs for the desktop theme, drawn after the S1 controller's own set.
- `Restricted(p)`<br>The mark both S1 desktop apps put where a row's cover would go when the service refuses the item: Assets/Browse/restricted_track_icon (Windows) and Resources/restricted_track_icon.tiff (Mac), which are the same drawing -- a filled circle cut by a diagonal bar that runs past it at both ends. The bitmap is 40x40 with the ink in an 18x18 box, so this is drawn at 18 from primitives: circle r=8 about (9,9), a 2.1-wide bar corner to corner, and a 1.4-wide gap either side of it.
- `RoomSpeaker(p)`
- `Scenes(p)`<br>Material Design Icons' "movie-open" (Pictogrammers, Apache-2.0; THIRD-PARTY-NOTICES.md).
- `Search(p)`
- `Shuffle(p)`
- `Signal(p)`
- `Speaker(p)`
- `Stack(p)`
- `Star(p)`
- `StarOutline(p)`<br>The same star drawn hollow, for a rating not yet given: the web app's own pair is an outline before the press and a filled one after (2026-09-15).
- `Stop(p)`
- `ThumbDown(p)`
- `ThumbUp(p)`
- `TriangleRight(p)`<br>A solid triangle pointing right: between a source and the room it comes from.
- `Tv(p)`
- `Update(p)`<br>"Update Now" in the source list: two arrows side by side pointing in, the left one up to the right and the right one down to the left, with square corners and a gap between them -- the apps' icn_update (Assets/Browse, 72px, measured 2026-09-23).
- `VolumeLow(p)`
- `VolumeOff(p)`
- `VolumeOn(p)`
- `Warning(p)`
- `WinCaretDown(p)`
- `WinChevronLeft(p)`
- `WinCrossfade(p)`
- `WinEqualizer(p)`
- `WinLineIn(p)`
- `WinMiniClose(p)`
- `WinMiniInfo(p)`
- `WinMiniNext(p)`
- `WinMiniPause(p)`
- `WinMiniPlay(p)`<br>The Mini Controller's glyphs (mp_now_playing_*.png, mp_vol_*.png, mp_info/mp_close/mp_resize): the same 44x44 and 34x44 cells with smaller ink; the 22x22 chrome buttons.
- `WinMiniPrev(p)`
- `WinMiniResize(p)`
- `WinMiniStop(p)`
- `WinMiniVolumeOff(p)`
- `WinMiniVolumeOn(p)`
- `WinNext(p)`
- `WinPause(p)`
- `WinPlay(p)`
- `WinPrev(p)`
- `WinRepeat(p)`
- `WinRepeatOne(p)`
- `WinSearch(p)`
- `WinShuffle(p)`
- `WinStop(p)`
- `WinTilePause(p)`
- `WinTilePlay(p)`<br>wdcr_zm_indicator_{play,pause,stop}_enable.png: 8x9 cells whose ink runs x1..6 over rows 0..7, drawn 80% opaque on the room card.
- `WinTileStop(p)`
- `WinVolumeOff(p)`
- `WinVolumeOn(p)`
- `serviceGlyph(sid)`<br>A built-in source's own glyph, for the surfaces that show a service where the cloud has no icon for it (the search scope pill and its menu, the browse rows). Sonos' own ids: 254 is TuneIn, which gets Sonora's radio rather than TuneIn's logo; the app draws TuneIn's mark there, and that is TuneIn's artwork.
- `winBrowseIcons`<br>Glyphs the Windows app draws in the browse pane, kept apart from the transport set so a theme can take one without the other.
- `winTransportIcons`

### components/MoreRows.jsx

- `default: MoreRows({ onMore, count })`<br>The foot of a paged list. When it scrolls into view (or is in view when another page lands, as a short page on a tall window leaves it) it asks for the next page. It takes no room and shows nothing; the list grows.

### components/NetworkMap.jsx

- `HealthDonut({ household })`
- `MeshGuidance()`
- `default: NetworkMap({ data, loading = false, systemFilter = 'all' })`
- `forSystem(data, systemFilter)`<br>Returns `{ ...data, households }`. The diagnostics with only the picked system's speakers, for the donuts and findings a theme draws above the map.

### components/ParentalControls.jsx

- `default: ParentalControls({ shape = 'switch', classes = {}, title = null, showTitle = true, Toggle = null, Row = null, Group = null, system = null, onSystem = null })`

### components/RowWindow.jsx

- `RowGap({ height, rows = 0, lead = false, as: Tag = 'div' })`<br>One of the two gaps: before the rows drawn (`rows` says how many it stands for) or after them. Nothing is drawn for a gap of no height, so a short list has the same children it always had.
- `useRowWindow(holder, count, { rows = '[data-item]', first = 0 } = {})`<br>Returns `{ from, to, scrollTo, ready, lead, tail }`.

### components/S2Upgrade.jsx

- `default: S2Upgrade({ onClose = null })`

### components/SceneEditorPanel.jsx

- `default: SceneEditorPanel({ scene = null, households = [], defaultHousehold = '', onCancel, onSave, onTry = null, onEnd = null, tried = false, busy = false, formId = undefined, Select = 'select', Slider = RangeSlider, ToneSwitch = ToneToggle, ToneGlyph = Icon.Gear, menuClass = '', heading = true })`<br>The scene editor every theme with Scenes shares, drawn with the theme's tokens. A scene is one or more groups: each names the system it is on and gathers rooms that play the same thing, with each room's level and, when asked, its tone and a soundbar's modes; what the group starts; and its shuffle and repeat. The scene as a whole has a sleep timer and whether every other room is paused. Which room leads a group is Sonora's business (the soundbar for the television, otherwise a room already playing, else the first).

### components/SceneTimeLeft.jsx

- `default: SceneTimeLeft({ on, className = '', Glyph = Icon.Infinity })`<br>How long a scene that is on will play, for its row or card: Material Design Icons' infinity for one that plays until it is ended, or the time left, counting down by the second, for one that ends on its own (every group with a play duration). Nothing for a scene that is off. `on` is the scene's entry in the list's `active`; `Glyph` is a theme's own infinity, where it draws one.

### components/SonosAccount.jsx

- `default: SonosAccount({ classes = {}, title = null, Field = null, showTitle = true })`

### components/SpeakerUpdateNotice.jsx

- `default: SpeakerUpdateNotice({ households, pending, one = false, notes = true, className = '' })`

### components/Swirl.jsx

- `default: Swirl({ size = 32, className = '', title = '' })`

### components/ThemeChooser.jsx

- `default: ThemeChooser({ classes = {}, title = null, Field = null, Select = 'select', changed = false, onApply = null, Action = null, Ask = null })`<br>`changed` marks settings of the theme's own beside the chooser that took effect as they were pressed: Apply is offered for them too, since a reader who changed something looks for it, and `onApply` tells the page it was. `Action` draws what can be done as a row of the shell's own, after the still, for one whose still is only to be read (CR300, worked by a wheel that never reaches it): Apply and a waiting update, each while there is one. `Ask` is that shell's own question, for the same reason.

### components/TimeField.jsx

- `default: TimeField({ value, onChange, clock = 24, disabled = false, className = '', label = '' })`

### components/TransientMessage.jsx

- `default: TransientMessage({ text, onDone, duration = 3000 })`<br>The desktop apps' transient message: a translucent dark box centered over the window (TransientMessageBackgroundStyle: #1F1F1F at 95%, 1px #262626, 6px corners, 280-410 wide) that fades after a few seconds. Used for a provider's confirmation after a rating.

### components/UpdateNotice.jsx

- `default: UpdateNotice()`

### i18n/index.jsx

- `LANGUAGES`<br>What the chooser offers, in the registry's order, each under its own name for itself. `code` is the BCP 47 tag, which is what everything stores.
- `useI18n()`

### lib/albumPlayback.js

- `albumPlayback({ actions, activeZone, node, items, offset = 0, checked, whole, queueEdited, setReplaceAsk, onQueueReplaced, onPlayed })`<br>Returns `{ playAlbum, fromTrack }`. The page's Play row and a song's own play gesture load the same queue: the whole album or playlist, started at that song. Both Windows apps do this on every page that carries Play and Shuffle rows, a Sonos playlist included, and ask first when the queue was edited, as the Play row does. The song's menu and checked rows still act on just the selection. ``whole`` is the page's own rule for carrying those rows; without one, an album or a playlist qualifies.

### lib/api.js

- `ApiError`
- `api`
- `browsePages(objectId, { pageSize, ...options } = {})`
- `browseServicePages(sid, { pageSize, ...options } = {})`<br>A service's container, or one of the speakers' own, a page at a time; `pageSize` rows each, 100 unless the theme's reference client asks for another number.
- `followPages(pager, onPage, onError, { remember = null, stamp = '' } = {})`<br>Returns `{ more, earlier, jumpTo, stop, get, get }`.

### lib/audioFormat.js

- `audioFormat(transport)`<br>Returns `{ codec, kbps, variable, bits, khz }`. The facts to badge for what a room plays: `codec` (a name, or ''), `kbps` (with `variable`), and `khz` with `bits` for a lossless track; a lossy one has `khz` only where it has no `kbps`. Null where there is no track or nothing to say: the television, a line-in, and an idle room have no badges.

### lib/base.js

- `withBase(url)`<br>`url` with the base in front, when it names a path on Sonora's root.

### lib/browserRoom.js

- `BROWSER_UUID = 'SONORA_BROWSER'`
- `homeZone(zone)`<br>The speaker that places a room in a household. A speaker is its own; this browser belongs to none, so what it plays is placed by the speaker it was browsed through, which is the household whose service it came from.
- `isBrowserRoom(uuid)`
- `playTarget(activeZone, hzone)`<br>Where a play should land. Browsing and playing are not the same room. A service listing is fetched through a speaker, with the household's own token, so browse requests keep naming a real player; but what the reader presses Play on belongs to the room they have selected, and that can be this browser.
- `withoutBrowserRoom(list)`<br>Drop the browser room from a list of rooms or uuids meant for grouping.

### lib/crossfade.js

- `FADE_MS = 450`
- `useCrossfade(ref, value, on = true)`<br>`value` as it should be drawn on the element `ref` holds: the same value, one step late, so that the element can be copied as it stood before the value changes it. With `on` false it is `value` itself.
- `useFirstPicture(urls)`<br>Of a track's pictures (the speaker's copy first, the service's own after it), the address of whichever arrives first, and the last track's until one has. A speaker starting a track can take seconds over its copy while the service's is there at once, and the two are the same cover. The choice stands for the track, so nothing drawn from it changes twice.

### lib/dragGhost.js

- `useGhostPlace(ghost, list, x, top)`<br>Where a dragged queue row's stand-in is drawn: under the pointer, its middle at `x` and its top at `top` in the window, and kept within the sides of the list it is dragged in. The stand-in is fixed in place, and its rules say the middle of the window, which is nowhere near a list that sits to one side; and an ancestor that contains fixed boxes (a size container, a transformed one) moves a fixed box's left and top to its own corner. So the stand-in is measured as it lands and moved by what it is out by, before it is painted.

### lib/editMenu.js

- `editActions`
- `editState`<br>Each item's disabled state is a function, so the menu bar asks it when the menu opens rather than when the shell last rendered.

### lib/fitMenu.js

- `fitMenu(menu)`

### lib/format.js

- `controllerTitle(households, systemFilter, t)`<br>The window title names the systems in view, as "Sonora S1 Controller", "Sonora S2 Controller" or "Sonora S1 · S2 Controller"; plain "Sonora" until a system is found.
- `describeNowPlaying(transport, t)`<br>Returns `{ primary, secondary, detail }`. What to show as the primary line for whatever a room is doing. A radio stream often has no track title but does have a stream description, and an externally driven session may have neither. `t` is the translator; the source name is the last resort.
- `formatDuration(seconds)`
- `groupName(group, zones)`
- `isLiveStream(duration, uri = '')`
- `logStamp(seconds)`<br>When an entry in Sonora's error log happened: the time of day, then the date as MM/DD/YYYY.
- `metadataLines(transport, t, provider = null)`<br>Returns `{ line1, line2 }`. The two lines the mini controller prints. Its MiniTrack and MiniArtist (nowplaying/minipanel.xaml) bind MetadataLine1.Property and MetadataLine2.Property -- the same first two slots the Now Playing pane captions, with the labels dropped and the third slot left out. A broadcast fills those slots with Station and On Now, so the mini names the station and whatever is on air, and never prints the Information line, which is where the speaker's ZPSTR_ placeholders live and where one leaked into Sonora's mini.
- `orderedHouseholds(households)`<br>Discovery returns households in whatever order the network answered, which reshuffles the page between reloads. Order by generation so the same system is always in the same place, with the older one first since that is the one this project exists to serve.
- `parseDuration(value)`<br>Sonos reports durations as H:MM:SS, sometimes with a leading zero hour and sometimes as NOT_IMPLEMENTED for live streams.
- `positionNow(transport, { exact = false, buffering = false } = {})`<br>Where a track has reached, from the last reading the speakers gave and how long ago it was taken. The position is not evented: a client that renders well after that reading would otherwise start its own clock from a stale figure and stay behind for the whole track (measured 2026-09-14 at a constant 29 seconds behind the speaker). Only a playing room has moved on since; a paused one is exactly where it was left. While the speaker is filling its buffer (TRANSITIONING) the music has not started, so the count waits at the reading until it says PLAYING.
- `sourceKey(source)`<br>The translation key naming a transport source. Kept as a key rather than a string so this module stays language-agnostic and the caller resolves it.
- `streamFileName(uri)`<br>The last path segment of an http(s) URL, query string included, as the apps label a stream that has no title.
- `streamText(value, t)`<br>While a stream is starting the speakers put a placeholder in r:streamContent rather than a track: ZPSTR_CONNECTING, ZPSTR_BUFFERING and the like. The apps print those as ordinary sentences -- measured on the Windows app 2026-09-06, ZPSTR_CONNECTING showed as "Connecting..." in the Information line at the same moment Sonora was showing the raw token. A token with no translation of its own is title-cased and given the same ellipsis, so a new one from the firmware still reads as a sentence.
- `systemChoiceMatters(households)`<br>Whether choosing a system is a choice worth offering. The picker names its options by generation -- "S1", "S2" -- so it only says anything when the systems differ by generation. One system has nothing to choose between; two of the same generation would draw two buttons with the same word on them, which tells a reader nothing and was never useful. A house with only S1 speakers, or only S2, therefore sees no system picker anywhere. Where several same-generation systems do exist, the rooms of all of them are shown rather than hidden behind a control that is not drawn -- see shellSelection.js.
- `twoLineMetadata(transport, t)`<br>Returns `{ line1, line2 }`. The two lines the desktop apps show for what a room is playing (SCLib's getTwoLineMetadata): the room card joins them with " - ", the Group Rooms dialog stacks them under the artwork. A track reads as its title over its artist; a station with no track of its own reads as its source over its name -- "Radio" over "BBC Radio 1", measured on the Windows app 2026-09-07, where Sonora had been printing the station's name alone.

### lib/grouping.js

- `MUSIC_MOVED_EVENT = 'sonora:music-moved'`
- `groupingPlan({ group, zones, candidates, selected, target })`<br>The steps that turn the current grouping into the ticked one, with the music of the group ``target`` leads. Each is [action, ...arguments] for the store's actions: delegate, join or leave.
- `isSounding(tr)`<br>Whether sound is coming out: playing, except a soundbar on its TV input with no signal. The speaker calls that playing (its input stays the source while the TV is off), and play.sonos.com draws no playing bars over it. For the marks that say a room is sounding; play, pause and grouping keep isPlaying.
- `leaderOf(zones, uuid)`<br>Which room leads a room's current group.
- `proposedGroups({ group, zones, candidates, selected })`<br>The leaders of the playing groups the ticked rooms come from, the opening group first.
- `runPlan(steps, actions)`<br>Done closes the dialog at once and the changes run behind it; each takes the speakers a few seconds, and the app does not keep its dialog up for them. Failures surface as notices through the actions.

### lib/groups.js

- `groupLabelFor(zone, members, t)`<br>The same, from a zone and the member zones beside it, which is the shape the web themes' cards already hold. Prefers a speaker's topology label -- the name the household knows it by, when it differs from the room's.
- `groupTitle(group, zones, t)`<br>The label for a group, from the group and the household's zones. `t` is the translator; the string is `web.groupLabel`, which each language arranges for itself.

### lib/itemAccount.js

- `itemAccount(raw, services, sid)`<br>The household account an item's sn= stands for, as the backend reads it (_item_account in backend/main.py): usually the number itself, but a Spotify Connect session's track carries a serial that is none of the household's accounts, and the apps then use the controller's default account for the service -- here the reader's choice on the service row's caret, else the first account Sonora holds a login for, else the first. `services` is the household's in-use list, one entry per account.

### lib/items.js

- `canEnqueue(item)`
- `isPlayableLeaf(item)`
- `providerIdOf(uri)`<br>The provider's own id for an item the speakers are playing or holding in the queue, read out of the URI the way the backend does: x-sonos-http: <escaped id>.<ext>?sid=.. and its relatives carry it percent-encoded with a file extension bolted on. A raw stream names none.

### lib/keptScroll.js

- `useKeptScroll(scrollerOf, page)`

### lib/keys.js

- `isCommand(event)`<br>Whether the platform's command modifier is held.
- `isTyping(event)`<br>Whether the key belongs to what has the focus: a field that takes text, a dropdown, or a box that Space ticks. A slider does not count. It keeps the focus once the mouse has moved it and has no use for a shortcut, only for the arrows, so the shortcuts go on working from there.
- `keyOf(event)`<br>The key, lowercased, so a handler never has to remember to.
- `repeatCycled(mode, transport)`<br>The play mode a repeat press should move to from this one. Where the speaker says it can't repeat one track (transport.can_repeat_one), all goes back to off: asking for one there was refused, and the key stuck at all.
- `shuffleToggled(mode)`<br>The play mode a shuffle toggle should move to from this one.
- `useFullscreen()`<br>Returns `{ isFull, toggle }`. Fullscreen, and whether we are in it. The Windows replica's maximize button and the Mac replica's green stud both mean this, and both kept their own copy of it.

### lib/letterIndex.js

- `LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']`
- `fitLetters(letters, slots)`<br>The letters a bar of `slots` places shows: all of them when they fit, else letters spread evenly from # to Z with a dot in each gap, as a phone's index shortens itself. A dot stands for the letters it hides, and a press or a drag over it goes to the middle one (its `letter`).
- `letterOf(title, skipArticles = false)`<br>The letter a title files under, '#' for anything that is not A to Z.
- `useAlongside(ref, { below = '' } = {})`<br>Where a bar sits beside a list's scroller: the scroller's top, height and inner right edge (clear of its scrollbar) within their positioned parent, kept current as the page above changes height or the window resizes. A bar or header the scroller holds at its top (`below`, a selector) is left uncovered.
- `useKeepPlace(ref, offset)`<br>Keeps the reader's place when rows arrive above the ones showing (a jump's list growing back up): the pane that scrolls the list moves down by what was added, so the row in view stays put. The browser's own scroll anchoring does this only sometimes (not over Liquid Glass's tiles), so it is turned off there and done by hand, which also keeps the two from both moving it. `ref` is the list or anything inside the pane.
- `useLetterDrag(jump)`<br>Returns `{ onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave }`.
- `useLetterIndex({ rows, offset = 0, total = 0, more, done, jumpTo, source, scrollTo, rowsOf })`<br>Returns `{ show, letters, jump, active, pending }`. For one list: whether to show a bar, the letters on it and which of them the list holds, a `jump` that brings a letter's first row into view, and `pending` while a letter asked for is still being read. `rows` are the rows in hand (in the order drawn) and `offset` the place of the first of them in the whole list, `total` the list's length as the service gave it, `more` asks for the next page, `done` says there is none, and `jumpTo(i)` starts the list again at row i.
- `useRailHeight(ref, { reserve = 0, max = 640, min = 160 } = {})`<br>How tall a bar held in view with position: sticky may be: from where the bar starts (or the top of the pane that scrolls it, once it has stuck there) to the foot of that pane, less `reserve` for what sits over the foot, at most `max`. Read on every render, as the pane scrolls and when the window is resized. `reserve` may be a function of the bar's element, for a theme whose foot covers the bar only in some layouts.

### lib/libraryPrefs.js

- `FOLDER_SORTS = ['songName', 'songNumber', 'fileName']`
- `libraryRootRows(rows, prefs, t)`
- `libraryRows(nodeId, rows, prefs, t)`<br>A library node's rows as the app shows them: the root relabeled, a folder in the preferred order, anything else untouched.
- `readLibraryPrefs()`<br>Returns `{ ...DEFAULTS }`.
- `writeLibraryPrefs(patch)`

### lib/librarySearch.js

- `libraryScope(household, hzone, t)`<br>Returns `{ key, id, library, name, nickname, icon, account, hh, hzone, gen }`.
- `searchLibrary({ zone, term, picked = '', count = 100, t })`<br>Returns `{ available, category, categories }`. The categories, in the order and wording the library pane already uses, and the matches for the chosen one. Shaped like a service search's answer so the panes can render either without caring which they asked.

### lib/listMotion.js

- `useListMotion(items, keyOf, { leaveMs = 180, moveMs = 260, enterAfterMove = false } = {})`<br>Returns `{ rows, bind }`.

### lib/localOut.js

- `localOut`

### lib/lyrics.js

- `lyricsSong`
- `useFollowLine(ref, index, { lead } = {})`<br>Keeps line `index` in the middle of the scrolling element `ref` names, each line marked with `data-line`. Scrolling by hand (wheel, touch, keys, the scrollbar) holds the lyrics where they were put for a few seconds, then they return to the line being sung. With `lead`, the line is held that many lines below the top instead: the line `lead` lines earlier sits at the top of the box's content.
- `useLyrics(transport, open)`<br>Returns `{ state, agree }`.
- `useLyricsLine(transport, lines)`
- `useLyricsOpen({ transition = true } = {})`<br>Whether the big player shows lyrics in the art's place: off until the reader turns them on, then remembered across songs and visits. Only this choice is stored; the lyrics themselves never are. `transition: false` leaves the swap to the theme's own animation (Hi-Fi fades its display's lines itself, and a page-wide view transition on top of that flickered).
- `useSeekLines(ref, transport, lines)`<br>Makes each timed line in the scrolling element `ref` names (marked with `data-line`) a way into the song: a press on a line sends the room playing `transport` to where that line begins. Nothing happens where the room cannot be moved through its song (a station, a stopped room), or when the press was the end of selecting words.

### lib/lyricsSong.js

- `lyricsSong(transport)`<br>Returns `{ title, artist, album, duration }`. The song to look up for what a room plays, or null when there is none: a TV or a line-in has no song, and neither has a station between tracks.

### lib/marquee.jsx

- `MarqueeProvider({ enabled, style = 'windows', children })`
- `MarqueeText({ children, className = '' }, outer)`<br>One line of text that takes its turn. Outside a provider, or with the provider off, it is the plain cut text it always was.

### lib/meta.js

- `APP`

### lib/miniWindow.js

- `MINI_CHANNEL = 'sonora-mini'`<br>Both shells' minis talk to the page that opened them over this.
- `MINI_QUERY = 'mini'`
- `isMiniWindow()`<br>Whether this document *is* a mini window.
- `openMiniPip({ side, bodyClass })`<br>Open the mini as a Document Picture-in-Picture window, dressed like this page. Resolves to the window, or null when the browser has no such API -- Firefox has none, which is why the popup above still exists.
- `openMiniWindow({ name, side, resizable = false, position = null })`<br>Open the mini as a popup window. `name` keeps each shell's popup distinct, so switching theme does not reuse a window dressed for the other one.

### lib/myRadio.js

- `stationKey(uri)`<br>A station URI without the parts that differ between two saves of it: the query's flags and serial, and the case of its escapes.
- `useMyRadioStations(zone)`<br>Returns `{ find, reload }`.

### lib/oneAlert.js

- `useOneAlert(items)`

### lib/optimisticRatings.js

- `useOptimisticRatings(ratings, itemKey)`<br>Returns `{ ratings, press }`. `ratings` are the buttons as last read for the item `itemKey` names. Returns the buttons to draw and `press(button, rate)`, where `rate` sends the rating and resolves truthy when the service took it.

### lib/players.js

- `playerLabel(player)`<br>"<room> (L)" for a bonded half, the plain name for a speaker on its own.
- `playersOf(household, zones = [])`

### lib/playlistName.js

- `dayPart(date = new Date())`<br>The part of the day a greeting names ("Good evening"): Sonora's own four, for the rail themes' Home.
- `suggestedQueueName(t, zone = null, date = new Date())`<br>A queue built from one album or playlist is offered under that name, as the app offers it; anything else is "<Weekday> <Part> Mix".

### lib/ratingGlyph.js

- `ratingGlyph(icon)`<br>Returns `{ family, selected }`.

### lib/ratingStencil.js

- `useRatingStencil(url, size, prefix, other = '')`<br>The custom properties a mask is drawn from: --<prefix>-rating-icon, -size, and -pos. `other` is the icon's other state: a service may draw a given rating as a disc with the glyph cut out of it, so both states are drawn at the scale at which the larger fits.

### lib/ratingsSlot.js

- `useRatingsSlot(ratings, pending)`<br>Returns `{ open, shown, buttons }`. ratings: the buttons to show now ([] for none). pending: the lookup for what is playing has not answered yet. open: room is made. shown: the buttons are there to see and press. buttons: what to draw, the unseen stand-ins while the place is held.

### lib/recentSearches.js

- `addRecentSearch(query)`
- `clearRecentSearches()`
- `readRecentSearches()`

### lib/rooms.js

- `canStereoPair(zone)`<br>Whether a room may be offered as half of a stereo pair. An S2 player says so itself, STEREO_PAIR in the features it declares in /info: a Roam 2 does, a Ray or an Arc Ultra does not (measured 2026-10-05). The S1 train declares no features, so there a room is judged by its model alone, as before.
- `membersOf(group, zones)`<br>The zones a group is made of, in the order the group names them.
- `roomRows(options)`<br>The same rooms with the systems flattened away, for a single column.
- `roomSections({ groups = [], zones = {}, households = [], systemFilter = 'all' })`<br>The rooms, in sections by system. A section per household in Sonora's usual order, filtered by the system picker, then one last section holding the browser room, whose `household` is null because it belongs to none and shows whichever system is chosen. Sections with no rooms are kept: a shell that wants to say "no rooms in this system" needs the empty one to say it about, and a shell that does not can drop them.

### lib/scenes.js

- `SCENE_PLAY_MODES = ['NORMAL', 'SHUFFLE_NOREPEAT', 'REPEAT_ALL', 'SHUFFLE', 'REPEAT_ONE', 'SHUFFLE_REPEAT_ONE']`<br>The play modes a group can set, in the order the editor offers them.
- `applyScene(t, scene)`<br>Apply a scene: a saved one by its id, an edited one by its body.
- `blankGroup(householdId = '')`<br>Returns `{ household, rooms, play, play_mode, keep_levels, sleep, delay }`. An empty group on the system named, and an empty scene with one. A new group starts out leaving its rooms' levels alone; a volume is a thing to opt into.
- `blankScene(householdId = '')`<br>Returns `{ id, name, groups, pause_others }`.
- `endSceneTest()`
- `playModeLabel(t, mode)`
- `playTitle(t, play)`<br>A chosen item, named with where it comes from: "SomaFM Radio: Groove Salad", "Sonos Playlists: Dinner", "Music Library: Blue Train". The service name is kept with the scene when the item is chosen, and the list route names it for a scene saved without.
- `reportText(t, scene, report, ended = false)`<br>The report, as one sentence or three: set (or ended), then the rooms not found, then what a speaker refused. Never an error; a scene started with nothing reachable says so.
- `sceneKey(scene)`<br>The key a scene is on under, which its End goes by: a saved scene's id, or "try" for one tried from the editor.
- `sceneName(t, scene)`
- `sceneSummary(t, scene)`
- `sceneSummaryLines(t, scene)`<br>The line under a scene's name. One group reads "Kitchen, Dining Room · Jazz FM"; several read "Living Room, Dining Room: Jazz FM · Kitchen: Line-In", each group with what it plays. Given as lines, one per group, each a list of pieces of text with each room name a piece of its own marked `room`, for a theme that sets the names apart or starts each group on a line of its own. A scene of one group ends its line with its play duration; with several, each group says its own delay and duration: "(after 2 min, for 5 min)".
- `sceneSummaryParts(t, scene)`<br>The same as one run of pieces, the lines joined with " · ".
- `trySceneBody(body)`
- `useScenes(epoch = 0, roomsKey = '')`<br>Returns `{ households, scenes, active, loaded, reload }`.

### lib/searchChips.js

- `kindOf(item, cat, t)`
- `libraryAnswer(prev, { q, scope, picked, result })`<br>Returns `{ term, scopeKey, loading, error, picked, ...result, cache }`. The search state after the library's answer, kept per category.
- `localAnswer(prev, picked, categories)`<br>Returns `{ ...prev, loading, error, picked, categories, category }`. The search state when a chip's rows are already in hand.
- `localCategories(search, scope, picked)`<br>The categories a chip shows without searching again, or null when they must be asked for. `picked` is the chip, '' for none.
- `sameSearch(prev, q, scope)`<br>The same term searched in the same place, whose answers can be reused.
- `serviceAnswer(prev, { q, scope, picked, result })`<br>Returns `{ term, scopeKey, available, loading, category, picked, categories, displayTypes, error, full, cache }`. The search state after a service's answer: the rows shown, plus what is kept for the chips (`full`, the chipless answer; `cache`, each chip's).

### lib/serviceLinkedMessage.js

- `LinkedMessage({ result, onOpen })`<br>Render a linked message. The `{link}` slot (present only with a second system) becomes a control that opens Add Music Services on the other system's tab. A theme with no way to open that view passes no onOpen; the slot then renders as plain text. The whole sentence is one inline span, never loose pieces: a theme that sets the message in a flex row beside an icon (Material Girl's check) otherwise laid out the text, the link and the closing period as three columns side by side.
- `serviceLinkedMessage(t, { name, zone, households, registered })`<br>Returns `{ text, linkText, otherId }`. The message shown once a service has been linked, worded for the household it was linked in, whether the person has a second system, and what kind of link actually happened. A Sonora sign-in is held per household (the token is keyed by household id), so a service linked for S1 covers only S1 devices; using it on S2 means linking it again from the S2 services. Two outcomes read differently: registered it is on the Sonos system itself, so it is already in the official app, nothing more to do there. Every add ends here: one the speakers refuse is an error, not an outcome.

### lib/shellSelection.js

- `GROUP_KEY = 'sonora.desktop.group'`
- `SYSTEM_KEY = 'sonora.system'`
- `chosenHousehold(ordered)`<br>The system the S1 / S2 / All picker has chosen, when it names one of these households: where a page that lists one system at a time -- the services, adding a service -- opens, whatever the theme. With All chosen, or nothing, the first system.
- `useRoomInView(coordinator)`
- `useShellSelection({ onSelect = null, byMember = false, preferAllWhenMany = false, everySystem = false } = {})`<br>Returns `{ activeId, setActiveId, activeGroup, activeZone, visibleGroups, visibleZones, systemFilter, setSystemFilter, chooseSystem, select }`. The room in view and the system filter, persisted. `onSelect` is called after a room is chosen, for a shell that has somewhere to go next — the desktop shells move a narrow window to the Now Playing pane, which is a layout decision and so stays in the layout. `byMember` resolves a room to its group even when the uuid names a member rather than the coordinator. Sonofuture wants that and the desktop shells do not, because there a member's tile is not selectable in the first place.

### lib/sonosServices.js

- `SONOS_RADIO = 303`<br>Sonos Radio. Sonos' own service, which both desktop apps list ahead of everything else in the music pane, with the rest of the catalog A-Z after it (measured 2026-09-09).

### lib/store.jsx

- `useSystem()`

### lib/sun.js

- `useSunDown()`<br>True while the sun is down in this browser's time zone; checked again every minute.

### lib/theme.jsx

- `APPEARANCES = ['light', 'dark', 'system']`
- `fadeThemeChange(change)`
- `holdThemeFade(promise)`
- `thumbnailFor(theme, appearance, systemDark)`<br>The still to show for a theme: the one its variant carries when that variant has its own, else the theme's.
- `useTheme()`
- `useThemeHome(open)`<br>Show this theme's main page, once, when it has just been chosen from the fast theme switch. A theme that remembers which of its pages was open calls it with whatever shows the main one; a theme that always opens on its main page has no need to.
- `useThemeLanding(open)`<br>Open this theme's own theme page, once, when it has just been chosen from the theme chooser. Every theme calls it with whatever opens the page holding its ThemeChooser; a theme put on any other way (a reload, the dev switch) opens as it was left.

### lib/timezones.js

- `zoneLabel(entry)`<br>The label for one entry of the speaker's table, named only when it matches.

### lib/transport.js

- `atQueueEnd(transport)`<br>Whether the room is on the last song of its own queue with nothing to go round to, so the speaker refuses a Next (UPnP 711). Repeat All goes round, and a shuffled order's track number marks no end, so neither counts; nor does a Spotify Connect queue (``#vli``), which is not the room's.
- `canAct(transport)`<br>Whether the button can do anything: false for a playing room that offers neither Pause nor Stop (a soundbar on TV).
- `canPause(transport)`<br>Whether pausing is meaningful here, as the speaker reports it.
- `isConnectSession(transport)`<br>A television or line-in input: never pausable, whatever else is true. A Spotify Connect session: someone's Spotify app is driving the room. On S1 the speaker plays it from a queue of its own, x-rincon-queue:<uuid>#vli (the room's queue is #0); on S2 from an x-sonos-vli: source. Either way the session's queue lives in Spotify's cloud, where no controller can list it, and the speaker reports the track that comes next (next_title). Every theme asks this one question so they treat the session alike.
- `isFixedSource(transport)`
- `isLoaded(transport)`<br>Whether there is anything on the deck to act on at all.
- `nextTransport(transport)`<br>'play', 'pause' or 'stop': what the next press of the button does.
- `togglePlay(actions, zone)`<br>Perform it, on the zone's own coordinator.

### lib/tvFormat.js

- `tvSignalLine(transport, t)`<br>The one line a theme shows under "TV" about the signal: "No Signal" when the input is silent, otherwise the format's name, otherwise the cloud's own description of the stream when signed in.

### lib/useAlarms.js

- `ALARM_DAYS`<br>The editors' form model <-> the speakers' alarm definition.
- `alarmScenes(list)`<br>The alarm music pickers' "Sonora Scenes": every scene, each a choice of its own. The backend saves it as a silent alarm in a room of its choosing; the scene itself may be on any system.
- `alarmToForm(alarm, rooms, defaultRoom = '')`<br>Returns `{ enabled, time, room, musicTitle, scene, programUri, programMetadata, once, days, volume, noLimit, duration, linked, shuffle }`.
- `formToDefinition(form)`<br>Returns `{ start_time, duration, recurrence, enabled, room_uuid, program_uri, program_metadata, play_mode, volume, include_linked_zones, scene }`.
- `recurrenceDays(recurrence)`
- `recurrenceKey(recurrence)`<br>"ONCE", "DAILY", "WEEKDAYS", "WEEKENDS" or "ON_135" (days, 0 = Sunday).
- `recurrenceOf(form)`
- `useAlarms(zoneUuid)`<br>Returns `{ alarms, error, busy, refresh, clock, toggle, remove, create, update }`. The household's alarms (read from any of its speakers), with on/off, delete, create and update. The speakers take a full alarm definition each time, so the editors send the whole thing.

### lib/useBarRatings.js

- `useBarRatings({ zone, provider, refresh, onMessage })`<br>Returns `{ shown, buttons }`. A service's reaction buttons for a playing bar: the same ones, working the same way, as in the theme's full player. `provider` and `refresh` are the theme's own lookup of what plays. Each button comes with `title`, `selected` (the rating is given), and `press`.
- `useWideBar(ref, least)`<br>Whether the bar is wide enough for them. A narrow one keeps its room for the song's name, and the buttons are in the full player.

### lib/useCloudAccount.js

- `useCloudAccount()`<br>Returns `{ status, known, signedIn, email, busy, error, signIn, signOut, refresh }`.

### lib/useContentFiltering.js

- `useContentFiltering()`<br>Returns `{ byHousehold, busy, error, refresh, set }`. Whether each system filters explicit content, and the switch for it. The setting belongs to the household, not to Sonora and not to a speaker: every Sonos controller reads and writes the same one, and Sonora reads it off the speakers with no Sonos account involved. The speakers refuse the write to a controller without a credential of their own (401, `Bearer realm="service"`), so `changeable` comes back false and the switch is shown set the way the household has it and unable to move, with the reason beside it.

### lib/useDiagnostics.js

- `useDiagnostics()`<br>Returns `{ data, loading, error }`.

### lib/useElapsed.js

- `useElapsed(transport)`<br>Returns `{ elapsed, duration, live, playing }`. The position, counted locally between the speaker's reports. Speakers report a position only when something changes, so a progress bar fed purely by events sits still while a track plays. The reported position is the anchor, advanced once a second, and reset whenever the speaker reports again or the track changes. A live broadcast has no position to draw, whatever the speaker reports for one.

### lib/useHeld.js

- `useHeld(value)`

### lib/useLibrarySettings.js

- `useLibrarySettings(households, { section = '', initial = null } = {})`<br>Returns `{ ordered, activeTab, setTab, data, error, busy, selected, setSelected, apply, highlighted, scheduled, scheduleTime, reload, pending, shares, remove, removing, removingPhase }`.

### lib/useNarrow.js

- `SF_NARROW = '(max-width: 900px)'`
- `useNarrow(query = DESKTOP_NARROW)`

### lib/useOnline.js

- `default: useOnline(connected)`<br>Whether this device is on a network, as far as the page can tell. The browser's own word (navigator.onLine) can be trusted when it says yes. Its no is another matter: Chrome for Android called itself offline on a phone that was reaching Sonora through a VPN (seen 2026-11-12), with the page loaded and its socket open. So a no stands only until Sonora answers a request made after it. `connected` is the store's: whether the page's socket to Sonora is open.

### lib/useProviderItem.js

- `useProviderItem(zone, transport, { enabled = true } = {})`<br>Returns `{ provider, ratings, itemId, refresh }`.

### lib/useQueue.js

- `useQueue(zone, { count = 500, onItems = null } = {})`<br>Returns `{ ...state, reload, more, through }`.
- `useQueueLength(zone)`<br>How long the room's queue is, which is not the same as the transport's track count: a room playing a station reports one track while its queue may hold dozens. Asks for a single row and keeps the container's total, and asks again on the same signals as the queue itself.
- `useQueueRows(holder, queue, options)`<br>Returns `{ ...win, show }`. A queue list drawn in part and read as it is scrolled: the row window of components/RowWindow.jsx over the rows held, which asks for the next page when the rows drawn come near the end of those read. `show(n)` brings track n into view, reading as far as it first when it is not yet held.

### lib/useRemoveChoice.js

- `useRemoveChoice({ sid, zone, accountId = '', sonoraLinked, onSystem, sonosLocked = false, onDone })`<br>Returns `{ canSonora, canSonos, sonora, setSonora, sonos, setSonos, busy, error, canConfirm, single, submit }`. State for removing a service: from Sonora alone (its sign-in here), or from Sonos (the account on the household, for every app). Sonora lists what the speakers have, so removing from Sonos takes Sonora's side with it: ticking Sonos ticks Sonora, and unticking Sonora unticks Sonos. Each side is offered only where the service actually lives: `sonoraLinked` gates the Sonora side, `onSystem` gates the Sonos side. Both sides start ticked where they are offered, so a service with a sign-in goes from both unless one is unticked. Confirm is possible only when a box that can do something is ticked.

### lib/useSeekDrag.js

- `useSeekDrag(roomId, onSeek, elapsed = null)`<br>Returns `{ drag, inputProps }`.

### lib/useServiceLink.js

- `useServiceLink({ preset = null, initialTab = null, onLinked, openBrowser = true } = {})`<br>Returns `{ loaded, households, activeTab, setTab, byHousehold, configuredFor, addableFor, zoneForHousehold, chosen, link, status, registered, error, start, reset, refresh }`. `openBrowser`: whether the provider's sign-in page is opened as soon as it is known. A theme that shows the address and the code for the reader to take to a browser of their own choosing turns it off.

### lib/useSleepTimer.js

- `SLEEP_CHOICES = [15, 30, 45, 60, 120]`<br>The choices Sonos' own controllers offer, in minutes. The app's durations: 15, 30 and 45 minutes, then 1 and 2 hours.
- `clockText(seconds)`<br>Seconds as a clock reads them: ``m:ss`` under an hour, ``h:mm:ss`` from there.
- `durationSeconds(text)`<br>``H:MM:SS`` as the speaker reports it, in seconds.
- `sleepClock(remaining)`<br>What is left on a timer as the desktop apps print it, in the popover's title and on the Sleep Timer button: hours and minutes ("0:28"), no seconds. The apps round the minutes up, so a running timer never reads 0:00 (SleepTimerViewModel).
- `sleepLabel(t, minutes)`<br>A duration named the way the app names it: minutes below an hour, hours from there ("1 hour", "2 hours").
- `useSecondsLeft(zoneUuid)`<br>The seconds left on a room's timer, drawn again every second: a countdown that moves, from the readings the page already has (useSleepTimer reads the speakers; this asks them nothing).
- `useSleepTimer(zoneUuid)`<br>Returns `{ remaining, set, refresh }`. The sleep timer of the group a zone belongs to: what remains, and a setter taking minutes (or null to clear). Read once, again whenever a player announces its timer changed (a controller elsewhere set or cleared one, which is what sleepEpoch carries) and every 30 seconds besides, so the countdown on screen stays near the truth. This one once ignored the announcement and could sit half a minute behind while its sibling below, reading the same broadcast, was current.
- `useSleepTimers()`<br>Returns `{ timers, loaded, set, cancel, refresh }`. Every sleep timer set anywhere on the system, ticking. The speakers report a timer only when asked, so the list is read on mount, again whenever a player announces its timer changed (a controller elsewhere set or cleared one), and every thirty seconds besides; between reads each timer counts down locally, one second at a time, so the clock on screen keeps moving.

### lib/version.js

- `speakerUpdateTitle(households, householdId, name)`<br>The title of a single speaker's update question: its name, and its system, "Den (S2)", only where the house has both S1 and S2.
- `updateBuilds(update)`<br>The builds a system's update installs, each with how many speakers take it, the most first. Its players do not all go to one build: S2's legacy players (Play:1, Play:3) stay on a line of their own.
- `updateBuildsLabel(update)`<br>Those builds on one line, for a heading or a source row.
- `updateForPlayer(update, uuid)`<br>The same update narrowed to one player, for updating that player alone.
- `updateNoticeText(t, households, pending, options = {})`<br>The notice as plain text, a blank line between its parts, for the screens that take a string.
- `updateTitle(t, pending)`<br>"Update Available", or "Updates Available" where there is more than one build to install. `pending` is a list of { household, update }.
- `versionLabel(release, build)`<br>A speaker's software as one label: the release, then its build in parentheses, "18.8 (97.1-80312)". The S2 app's update notices name the build, so a release number alone could not be matched against them. Either half alone stands by itself (an UpdateItem carries only the build).

## Words

`const { t } = useI18n()`, then `t('common.play')`, or `t(key, { name: value })` where the text has `{name}`. The text shown here is the US English.

- `about.github`: View on GitHub
- `about.license`: Sonora is free software, released under the {license} license.
- `about.menu`: About Sonora
- `about.thirdParty`: Third-party licenses
- `about.title`: About Sonora
- `about.trademark`: Sonora is not affiliated with or endorsed by Sonos.\nSonos is a trademark of Sonos, Inc.
- `about.updateAvailable`: Sonora {version} is available.
- `account.blurb`: Your already-configured speakers give Sonora everything it needs for everyday control of your Sonos system.
- `account.email`: Email
- `account.optional`: Signing in to your Sonos account is optional. It completes the list of music services set up on your system, brings in the logos for those services, shows any available Sonos Labs services, and lets you rename an S2 system.
- `account.password`: Password
- `account.signIn`: Sign in
- `account.signOut`: Sign out
- `account.signedInAs`: Signed in as: {email}
- `account.signingIn`: Signing in…
- `account.title`: Sonos Account
- `common.appearance`: Appearance
- `common.appearanceDark`: Dark
- `common.appearanceLight`: Light
- `common.appearanceSystem`: System
- `common.apply`: Apply
- `common.back`: Back
- `common.cancel`: Cancel
- `common.close`: Close
- `common.dismiss`: Dismiss
- `common.done`: Done
- `common.explicit`: Explicit
- `common.hide`: Hide
- `common.jumpToLetter`: Jump to a letter
- `common.kind.album`: Album
- `common.kind.playlist`: Playlist
- `common.language`: Language
- `common.live`: Live
- `common.mute`: Mute
- `common.next`: Next
- `common.noMusicSelected`: No Music Selected
- `common.noResults`: No results
- `common.nothingQueued`: Nothing queued
- `common.ok`: OK
- `common.pause`: Pause
- `common.play`: Play
- `common.previous`: Previous
- `common.queue`: Queue
- `common.queueIsEmpty`: Queue is empty
- `common.reconnecting`: reconnecting
- `common.repeat`: Repeat
- `common.restricted`: Restricted
- `common.save`: Save
- `common.search`: Search
- `common.seek`: Seek
- `common.setActive`: Set {room} as active
- `common.settings`: Settings
- `common.show`: Show
- `common.shuffle`: Shuffle
- `common.stop`: Stop
- `common.system`: {generation} system
- `common.theme`: Theme
- `common.themeSwitch`: Fast Theme Switch
- `common.tv`: TV
- `common.unmute`: Unmute
- `common.viewAll`: View All
- `desk.about.address`: Address
- `desk.about.copied`: Copied
- `desk.about.copy`: Copy
- `desk.about.hardware`: Hardware Version
- `desk.about.ip`: IP Address
- `desk.about.model`: Model
- `desk.about.products`: Products
- `desk.about.serial`: Serial Number
- `desk.about.series`: Series ID
- `desk.about.sonosOs`: Sonos OS
- `desk.about.speakers`: Speakers
- `desk.about.system`: System
- `desk.about.systemLine`: Sonos OS {gen}: {count} products
- `desk.about.title`: About My Sonos System
- `desk.about.version`: Version
- `desk.about.wm`: WM
- `desk.actions.addFavorite`: Add to Sonos Favorites
- `desk.actions.addToQueue`: Add to End of Queue
- `desk.actions.playNext`: Play Next
- `desk.actions.playNow`: Play Now
- `desk.actions.replaceQueue`: Replace Queue
- `desk.actions.unselectAll`: Unselect All
- `desk.add.another`: Another account
- `desk.add.appOnly`: Sonos app only
- `desk.add.authorize`: Authorize
- `desk.add.authorizeBody`: Sign in to {service} in your browser to let Sonos use your account.
- `desk.add.authorizeTitle`: Add {service} account
- `desk.add.button`: Add…
- `desk.add.failed`: Could not add {service}: {error}
- `desk.add.instructions`: Go to {url}, sign in, and enter this code:
- `desk.add.instructionsNoCode`: Go to {url} and sign in to authorize Sonos.
- `desk.add.intro`: Select a service to add to your Sonos system.
- `desk.add.linking`: Linking to {service}…
- `desk.add.needsApp`: {service} does not allow signing in from Sonora; its provider only accepts the initial sign-in through the official Sonos apps. Once you add it there, you can use it fully in Sonora.
- `desk.add.open`: Open in browser
- `desk.add.starting`: Asking {service} for a sign-in link…
- `desk.add.title`: Add Music Services
- `desk.add.unpairable`: {service} can only be added with the official Sonos app: its provider will not sign in a non-Sonos controller.
- `desk.add.waiting`: Waiting for {service} to confirm…
- `desk.alarms.currentTime`: Current time: {date} - {time} {zone}
- `desk.alarms.delete`: Delete
- `desk.alarms.deleteBody`: Delete the {time} alarm in {room}?
- `desk.alarms.deleteSceneBody`: Delete the {time} alarm for the “{scene}” scene?
- `desk.alarms.deleteTitle`: Delete Alarm
- `desk.alarms.enabled`: On
- `desk.alarms.none`: No alarms on this system.
- `desk.alarms.recurrence.ONCE`: Once
- `desk.alarms.room`: Room
- `desk.alarms.time`: Time
- `desk.browse.actions`: More options
- `desk.browse.addServices`: Add Music Services
- `desk.browse.addServicesFor`: Add {gen} Music Services
- `desk.browse.alarms`: Alarms
- `desk.browse.alarmsTimers`: Alarms & Timers
- `desk.browse.empty`: No selections are available.
- `desk.browse.favorites`: Sonos Favorites
- `desk.browse.library`: Music Library
- `desk.browse.lineIn`: Line-In
- `desk.browse.lineInNone`: To use Line-In, connect a device to a Line-In capable Sonos product.
- `desk.browse.loading`: Loading…
- `desk.browse.music`: Music
- `desk.browse.needsLink.action`: Link {service} with Sonora
- `desk.browse.needsLink.body`: {service} is linked to your Sonos {gen} system.\nIf you would like to browse and control {service}, you\'ll also need to link it to Sonora. This is a separate sign-in and leaves your Sonos app untouched.
- `desk.browse.noResults`: Search returned no results for ‘{query}’. Please try a different category or a new search term.
- `desk.browse.noSelections`: No selections are available.
- `desk.browse.playlists`: Sonos Playlists
- `desk.browse.results`: Results: {query}
- `desk.browse.root`: Select a Music Source
- `desk.browse.select`: Select
- `desk.browse.selectRoom`: Select a room to browse music for it.
- `desk.browse.sleepTimer`: Sleep Timer
- `desk.browse.switchAccount`: Switch account
- `desk.browse.unableToBrowse`: Unable to browse music
- `desk.browse.updateNow`: Update Now
- `desk.errorLog.empty`: No errors have been recorded in the last seven days.
- `desk.favorites.addToServicePlaylist`: Add to {service} Playlist
- `desk.favorites.addToSonosPlaylist`: Add to Sonos Playlist
- `desk.favorites.remove`: Remove from Sonos Favorites
- `desk.favorites.removed`: “{title}” was removed from Sonos Favorites.
- `desk.favorites.rename`: Rename Sonos Favorite
- `desk.favorites.renameBody`: Enter a new name for this Sonos Favorite:
- `desk.grouping.chooseMusic`: Click Done to choose music
- `desk.grouping.noMusic`: [no music]
- `desk.grouping.noneBody`: This will stop any music that\'s playing. Do you want to continue?
- `desk.grouping.noneTitle`: No Rooms Selected
- `desk.grouping.noneYes`: Yes
- `desk.grouping.partyMode`: Select All - Party Mode
- `desk.grouping.pickHeading`: Choose music to play in selected room
- `desk.grouping.pickTitle`: Choose Music
- `desk.grouping.select`: Select rooms to group:
- `desk.grouping.title`: Group Rooms
- `desk.grouping.unselectAll`: Unselect All
- `desk.grouping.willPlay`: Selected rooms will play:
- `desk.info.actionDone`: Done.
- `desk.info.actionFailed`: The service refused the request.
- `desk.info.addAlbumFavorite`: Add Album to Sonos Favorites
- `desk.info.addAlbumPlaylist`: Add Album to Sonos Playlist
- `desk.info.addBookFavorite`: Add Book to Sonos Favorites
- `desk.info.addEpisodeFavorite`: Add Episode to Sonos Favorites
- `desk.info.addEpisodePlaylist`: Add Episode to Sonos Playlist
- `desk.info.addMyShows`: Add to My Radio Shows
- `desk.info.addMyStations`: Add to My Radio Stations
- `desk.info.addSongFavorite`: Add Song to Sonos Favorites
- `desk.info.addStationFavorite`: Add Station to Sonos Favorites
- `desk.info.addToServicePlaylist`: Add Song to {service} Playlist
- `desk.info.addToSonosPlaylist`: Add Song to Sonos Playlist
- `desk.info.addedFavorite`: “{title}” was added to Sonos Favorites.
- `desk.info.albumInfo`: Album Info
- `desk.info.alreadyFavorite`: “{title}” is already in Sonos Favorites.
- `desk.info.artistInfo`: Artist Info
- `desk.info.duration`: Duration
- `desk.info.podcastInfo`: Podcast Info
- `desk.info.provider`: Provider
- `desk.info.removeFavorite`: Remove from Sonos Favorites
- `desk.info.removeMyStations`: Remove from My Radio Stations
- `desk.info.removedFavorite`: Removed {title} from Sonos Favorites
- `desk.info.room`: Room
- `desk.info.source`: Source
- `desk.info.startRadio`: Start Radio
- `desk.info.station`: Station
- `desk.info.viewAllSongs`: View All Songs on Album
- `desk.lc.noNetwork`: You need to be connected to a wired or wireless network to use Sonora. Check your network settings.
- `desk.lc.noSonora`: This page has lost its connection to Sonora. It will reconnect by itself as soon as Sonora answers.
- `desk.library.add`: Add
- `desk.library.addFailed`: Sonos was unable to add the music folder {path}.
- `desk.library.addFailedWhy`: Please check that the path to the folder, and the username and password if needed, are correct.
- `desk.library.addFolder`: Add…
- `desk.library.addHint`: To add music to Sonos, select {link} from the {menu} menu.
- `desk.library.addedIndexing`: Added. Sonos is updating the music index, which can take several minutes for a large folder.
- `desk.library.adding`: Adding music folder
- `desk.library.addingPath`: {path} — the players are mounting it. This can take several minutes for a large folder.
- `desk.library.advanced`: Advanced
- `desk.library.artists`: Artists
- `desk.library.compilations`: Group Albums using
- `desk.library.compilationsNote`: Changing how compilations are grouped updates the music index.
- `desk.library.credHint`: Leave both blank only if the share allows guests. Many servers no longer do.
- `desk.library.folders`: Folders
- `desk.library.groupBy`: Group compilations using
- `desk.library.indexError`: Sonos could not finish updating the music index: {error}
- `desk.library.indexTitle`: Library Updates
- `desk.library.indexing`: Updating Music Library… Please wait.
- `desk.library.keepsLogin`: Sonora also keeps the username and password, encrypted, to play songs from this folder in a browser.
- `desk.library.mine`: My music folders on Sonos
- `desk.library.noFolders`: You haven\'t added any music folders to your Sonos system yet.
- `desk.library.none`: No music folders have been added to this Sonos system.
- `desk.library.password`: Password
- `desk.library.pathHint`: //nas/Music
- `desk.library.pathNote`: Sonora adds folders by their network path (for example //nas/Music). The folder must already be shared on your network. S1 players can use only SMBv1 shares, and S2 players only SMBv2 and SMBv3.
- `desk.library.remove`: Remove
- `desk.library.removeBody`: Remove {folder} from the music library of your Sonos system? Music in it will no longer appear in Sonos.
- `desk.library.removeTitle`: Remove Music Folder
- `desk.library.removing`: Removing music folder
- `desk.library.schedule`: Update the music index every day at
- `desk.library.showContributing`: Show Contributing Artists in the Music Library. This preference affects only this controller.
- `desk.library.songs`: Songs
- `desk.library.sortFolders`: Sort Folders by
- `desk.library.updateDaily`: Update content every day at:
- `desk.library.updateNow`: Update Music Index Now
- `desk.library.username`: Username
- `desk.library.working`: Updating your music library settings…
- `desk.menu.about`: About My Sonos System
- `desk.menu.addRadioStation`: Add Radio Station…
- `desk.menu.autofill`: AutoFill
- `desk.menu.bringAllToFront`: Bring All to Front
- `desk.menu.center`: Center
- `desk.menu.checkUpdates`: Check for Updates…
- `desk.menu.close`: Close
- `desk.menu.copy`: Copy
- `desk.menu.cut`: Cut
- `desk.menu.delete`: Delete
- `desk.menu.dictation`: Start Dictation…
- `desk.menu.disabledNote`: Grayed items are only available in the Sonos app.
- `desk.menu.edit`: Edit
- `desk.menu.emoji`: Emoji & Symbols
- `desk.menu.errorLog`: Error Log
- `desk.menu.fill`: Fill
- `desk.menu.firewallHelp`: Help Configuring Firewall
- `desk.menu.forget`: Forget Current Sonos System
- `desk.menu.fullScreen`: Enter Full Screen
- `desk.menu.fullScreenTile`: Full Screen Tile
- `desk.menu.help`: Help
- `desk.menu.hideOthers`: Hide Others
- `desk.menu.hideSonos`: Hide Sonos
- `desk.menu.mainWindow`: Sonos Controller
- `desk.menu.manage`: Manage
- `desk.menu.miniController`: Mini Controller
- `desk.menu.minimize`: Minimize
- `desk.menu.moveResize`: Move & Resize
- `desk.menu.musicLibrarySettings`: Music Library Settings…
- `desk.menu.paste`: Paste
- `desk.menu.quit`: Quit Sonos
- `desk.menu.removeFromSet`: Remove Window from Set
- `desk.menu.reset`: Reset Controller
- `desk.menu.selectAll`: Select All
- `desk.menu.serviceSettings`: Service Settings…
- `desk.menu.services`: Services
- `desk.menu.settings`: Settings…
- `desk.menu.shop`: Shop for Sonos Products
- `desk.menu.showAll`: Show All
- `desk.menu.submitDiagnostics`: Submit Diagnostics
- `desk.menu.supportSite`: Technical Support Website
- `desk.menu.systemHelp`: Sonos System Help
- `desk.menu.uninstall`: Uninstall…
- `desk.menu.updateLibrary`: Update Music Library Now
- `desk.menu.view`: View
- `desk.menu.window`: Window
- `desk.menu.zoom`: Zoom
- `desk.now.album`: Album
- `desk.now.artist`: Artist
- `desk.now.author`: Author
- `desk.now.book`: Book
- `desk.now.chapter`: Chapter
- `desk.now.episode`: Episode
- `desk.now.infoOptions`: Info & Options
- `desk.now.information`: Information
- `desk.now.narrator`: Narrator
- `desk.now.next`: Next
- `desk.now.noMusic`: [No music selected]
- `desk.now.onNow`: On Now
- `desk.now.podcast`: Podcast
- `desk.now.releaseDate`: Release Date
- `desk.now.song`: Song [{n}/{total}]
- `desk.now.songLabel`: Song
- `desk.now.station`: Station
- `desk.now.title`: Now Playing
- `desk.now.tvFormat`: Format
- `desk.now.tvInput`: Input
- `desk.parental.off`: Content filters off
- `desk.parental.on`: Content filters on
- `desk.parental.reading`: Reading the setting…
- `desk.parental.unknown`: Content filters could not be read
- `desk.playlists.addTitle`: Add Song to Playlist
- `desk.playlists.added`: Added {title} to {playlist}.
- `desk.playlists.addedMany`: Added {count} songs to {playlist}.
- `desk.playlists.delete`: Delete Playlist
- `desk.playlists.deleted`: “{title}” was deleted.
- `desk.playlists.nameBody`: Name this playlist:
- `desk.playlists.nameTitle`: Name this Playlist
- `desk.playlists.new`: New Playlist
- `desk.playlists.removeSong`: Remove Song
- `desk.playlists.removedSong`: Removed {title} from the playlist.
- `desk.playlists.rename`: Rename Playlist
- `desk.playlists.renameBody`: Enter a new name for this playlist:
- `desk.prefs.anonymous`: <Anonymous>
- `desk.prefs.apply`: Apply
- `desk.prefs.balance`: Balance
- `desk.prefs.basic`: Basic
- `desk.prefs.bass`: Bass
- `desk.prefs.changeName`: Change Name
- `desk.prefs.dateTime`: Date and Time Settings
- `desk.prefs.dateTimeShort`: Date and Time
- `desk.prefs.device`: Device
- `desk.prefs.eqCaption`: Adjust treble and bass to your taste.
- `desk.prefs.eqFixed`: Equalization settings are not available while a Sonos speaker’s Line-Out level is set to Fixed.
- `desk.prefs.eqFor`: Music EQ Settings for
- `desk.prefs.eqSettings`: EQ Settings
- `desk.prefs.folderCol`: Folder
- `desk.prefs.getMobileApp`: Get the mobile app
- `desk.prefs.left`: L
- `desk.prefs.loginCol`: Account Login
- `desk.prefs.loudness`: Loudness
- `desk.prefs.mobileNote`: Open the Sonos app on a mobile device to manage your system.
- `desk.prefs.musicEq`: Music EQ
- `desk.prefs.musicLibrary`: Music Library Settings
- `desk.prefs.musicLibraryShort`: Music Library
- `desk.prefs.nameCol`: Name
- `desk.prefs.noRooms`: No Sonos rooms were found.
- `desk.prefs.off`: Off
- `desk.prefs.on`: On
- `desk.prefs.parental`: Parental Controls
- `desk.prefs.pathCol`: Path
- `desk.prefs.reauthorize`: Reauthorize Account
- `desk.prefs.reset`: Reset
- `desk.prefs.right`: R
- `desk.prefs.roomFor`: Room Settings for
- `desk.prefs.roomName`: Room Name
- `desk.prefs.roomSettings`: Room Settings
- `desk.prefs.serviceNameCol`: Service Name
- `desk.prefs.services`: Service Settings
- `desk.prefs.servicesShort`: Services
- `desk.prefs.servicesSignIn`: No configured services are listed. Sonora reads them from the speakers themselves, so this usually means none could be reached.
- `desk.prefs.servicesTitle`: My Service Accounts on Sonos
- `desk.prefs.settingsFor`: Settings for {room}
- `desk.prefs.sonora`: Sonora
- `desk.prefs.statusLight`: Status Light
- `desk.prefs.themeNoShot`: No preview for this theme.
- `desk.prefs.title`: Preferences
- `desk.prefs.treble`: Treble
- `desk.prefs.visitLabs`: Visit Sonos Labs
- `desk.queue.clear`: Clear Queue
- `desk.queue.clearBody`: Are you sure you want to clear the Queue?
- `desk.queue.collapse`: Show Now Playing
- `desk.queue.confirmClear`: Clear the Queue
- `desk.queue.confirmTitle`: Confirm
- `desk.queue.editedBody`: Playing this will replace the queue.
- `desk.queue.editedTitle`: The Queue Has Been Edited
- `desk.queue.empty`: The Queue is empty
- `desk.queue.enterName`: Enter a new playlist name:
- `desk.queue.expand`: Expand the queue
- `desk.queue.notInUse`: (Not in Use)
- `desk.queue.orReplace`: Or select an existing Sonos Playlist to replace:
- `desk.queue.playAnyway`: Play Anyway
- `desk.queue.playEpisode`: Play Episode
- `desk.queue.playSong`: Play Song
- `desk.queue.playTrack`: Play track {n}
- `desk.queue.removeEpisode`: Remove Episode
- `desk.queue.removeSong`: Remove Song
- `desk.queue.save`: Save Queue
- `desk.queue.saveBody`: The Queue will be saved as a Sonos Playlist.
- `desk.queue.saveHint`: Playlist name
- `desk.queue.saveTitle`: Save Queue
- `desk.queue.title`: Queue
- `desk.radio.addNew`: Add New Radio Station
- `desk.radio.added`: “{title}” was added to My Radio Stations.
- `desk.radio.addedMine`: Added {title} to My Radio Stations
- `desk.radio.addedShow`: Added {title} to My Radio Shows
- `desk.radio.alreadyMine`: {title} is already in My Radio Stations
- `desk.radio.alreadyShow`: {title} is already in My Radio Shows
- `desk.radio.changeLocation`: Change Location
- `desk.radio.enterZip`: Enter ZIP Code
- `desk.radio.exists`: “{title}” is already in My Radio Stations.
- `desk.radio.intro`: Enter information for the new radio station.
- `desk.radio.localRadio`: Local Radio
- `desk.radio.localRadioIn`: Local Radio ({city})
- `desk.radio.locationSet`: Local radio is now {city}.
- `desk.radio.myShows`: My Radio Shows
- `desk.radio.myStations`: My Radio Stations
- `desk.radio.name`: Station Name
- `desk.radio.pickCity`: Pick a City
- `desk.radio.removedMine`: Removed {title} from My Radio Stations
- `desk.radio.title`: Add a Radio Station
- `desk.radio.url`: Streaming URL
- `desk.radio.where`: The new radio station will be added to TuneIn > My Radio Stations.
- `desk.radio.zipBody`: Please enter your ZIP Code:
- `desk.room.audioDelay`: Audio Delay (Lip Sync)
- `desk.room.autoplayLinked`: Include Grouped Rooms
- `desk.room.autoplayOff`: Off
- `desk.room.autoplayRoom`: Autoplay Room
- `desk.room.autoplayUseVolume`: Use Autoplay Volume
- `desk.room.autoplayVolume`: Autoplay Volume
- `desk.room.createPair`: Create Stereo Pair
- `desk.room.distanceFar`: More than 10 ft
- `desk.room.distanceMid`: 2 to 10 ft
- `desk.room.distanceNear`: Less than 2 ft
- `desk.room.heightLevel`: Height Level
- `desk.room.irLight`: IR Signal Light
- `desk.room.irRepeater`: IR Repeater
- `desk.room.levelHigh`: High
- `desk.room.levelLow`: Low
- `desk.room.levelMax`: Max
- `desk.room.levelMedium`: Medium
- `desk.room.lineInLevel`: Line-In Source Level
- `desk.room.lineInName`: Line-In Source Name
- `desk.room.musicSurroundLevel`: Music Level
- `desk.room.nightSound`: Night Sound
- `desk.room.pairBody`: Make “{left}” the left channel and “{right}” the right channel of one stereo pair? The pair keeps the name “{left}”; playback stops while the speakers re-form.
- `desk.room.pairWith`: Choose the right speaker…
- `desk.room.separate`: Separate Stereo Pair
- `desk.room.separateBody`: Separate the stereo pair “{room}” back into two rooms? Playback stops while the speakers re-form.
- `desk.room.speech`: Speech Enhancement
- `desk.room.speechLevel`: Speech Enhancement Level
- `desk.room.stereoPair`: Stereo Pair
- `desk.room.sub`: Sub
- `desk.room.subLevel`: Sub Level
- `desk.room.subPhase`: Sub Phase
- `desk.room.surround`: Surround
- `desk.room.surroundDistanceLeft`: Left Surround Distance
- `desk.room.surroundDistanceRight`: Right Surround Distance
- `desk.room.surroundLevel`: TV Level
- `desk.room.touchControls`: Touch Controls
- `desk.room.trueplay`: Trueplay
- `desk.room.tvAutoplay`: TV Autoplay
- `desk.room.tvUngroup`: Ungroup on Autoplay
- `desk.rooms.allSystems`: All
- `desk.rooms.confirmPauseAll`: Are you sure you want to pause the music playing in all rooms?
- `desk.rooms.menu.eq`: {name} EQ…
- `desk.rooms.menu.group`: Group
- `desk.rooms.menu.mute`: Mute {name}
- `desk.rooms.menu.pause`: Pause {name}
- `desk.rooms.menu.play`: Play {name}
- `desk.rooms.menu.stop`: Stop {name}
- `desk.rooms.menu.unmute`: Unmute {name}
- `desk.rooms.notConnected`: Not connected
- `desk.rooms.offline`: Offline
- `desk.rooms.pause`: Pause
- `desk.rooms.pauseAll`: Pause All
- `desk.rooms.showLess`: Show Less…
- `desk.rooms.showMore`: Show {n} More…
- `desk.rooms.system`: System
- `desk.rooms.title`: Rooms
- `desk.search.clear`: Clear search
- `desk.search.clearRecent`: Clear Recent Searches
- `desk.search.in`: Search {service}
- `desk.search.recent`: Recent Searches
- `desk.search.scope`: Choose what to search
- `desk.services.tab`: {system} Services
- `desk.shareWizard.adding`: Adding share information to the Sonos system.
- `desk.shareWizard.done`: "{path}" is now set up on your Sonos system. Its music is being added to the library.
- `desk.shareWizard.failedTitle`: Sonos was unable to add the music folder
- `desk.shareWizard.fieldLabel`: {label}:
- `desk.shareWizard.loginPrompt`: Enter the username and password for the network drive holding your music. Leave both empty for a share that asks for none.
- `desk.shareWizard.loginTitle`: Username and password
- `desk.shareWizard.myMusic`: My Music folder
- `desk.shareWizard.network`: Networked device (ex. NAS drive)
- `desk.shareWizard.otherFolder`: Another folder or a drive connected to my computer
- `desk.shareWizard.pathExamples`: Examples:\n\\\\MyOtherComputer\\Shared\\Music\n\\\\MyNetworkedStorage\\Shared\\Music
- `desk.shareWizard.pathPrompt`: Type the path to your networked share:
- `desk.shareWizard.pathTitle`: Add music from your networked share
- `desk.shareWizard.serverNote`: Sonora runs on a server, so the folders on this computer are out of its reach: it can add a folder shared on your network.
- `desk.shareWizard.wherePrompt`: Where is the music you\'d like to play on Sonos?
- `desk.shareWizard.whereTitle`: Add music folder
- `desk.shareWizard.windowTitle`: Sonora setup
- `desk.shortcuts.mute`: Mute/Unmute Current Room/Group
- `desk.shortcuts.nextZone`: Select Next Room Group
- `desk.shortcuts.playPause`: Play/Pause
- `desk.shortcuts.prevZone`: Select Previous Room Group
- `desk.shortcuts.title`: Keyboard Shortcuts
- `desk.shortcuts.volDown`: Decrease Volume
- `desk.shortcuts.volUp`: Increase Volume
- `desk.showSystem`: Show system
- `desk.sleep.elsewhere`: Also running elsewhere
- `desk.sleep.minutes`: {count} minutes
- `desk.sleep.none`: No sleep timer set.
- `desk.sleep.off`: Off
- `desk.sleep.remaining`: Sleep timer: {time} remaining
- `desk.time.autoDst`: Automatically adjust for daylight saving time
- `desk.time.date`: Date
- `desk.time.dateFormat`: Date Format
- `desk.time.internet`: Set the date and time from the Internet
- `desk.time.loading`: Reading the time settings…
- `desk.time.notSet`: Not set
- `desk.time.server`: Time server: {server}
- `desk.time.setNow`: Set
- `desk.time.time`: Time
- `desk.time.timeFormat`: Time Format
- `desk.time.timeZone`: Time Zone
- `desk.transport.back30`: Back 30 seconds
- `desk.transport.crossfade`: Crossfade
- `desk.transport.forward30`: Forward 30 seconds
- `desk.transport.groupVolume`: Group Volume
- `desk.transport.repeatAll`: Repeat all
- `desk.transport.repeatOff`: Repeat is off
- `desk.transport.repeatOne`: Repeat song
- `desk.update.all`: Update All
- `desk.update.interrupt`: Playback will be temporarily interrupted in each room as it is updated. This process may take several minutes.
- `desk.update.notNow`: Not Now
- `desk.update.start`: Update
- `desk.update.started`: The update has started. Each room restarts when it finishes.
- `desk.update.title`: Update Available
- `local.cannotGroup.detail`: Grouping keeps speakers on a shared clock over their own network. A browser has no part in that, so it plays on its own.
- `local.cannotGroup.title`: This browser cannot be grouped
- `lyrics.agree`: I understand. Proceed.
- `lyrics.credit`: Lyrics from LRCLIB
- `lyrics.error`: The lyrics library could not be reached. Try again later.
- `lyrics.instrumental`: This song is instrumental.
- `lyrics.loading`: Looking for lyrics…
- `lyrics.none`: No lyrics found for this song.
- `lyrics.notice`: Lyrics come from LRCLIB (lrclib.net), a free, community-run library. These lyrics are never placed on your Sonora server, and your browser - not the Sonora server - requests them from LRCLIB directly.\n\nBy proceeding, you understand that your browser will send LRCLIB each song\'s title, artist, album, and length, and LRCLIB will see your IP address. Nothing is sent until you turn lyrics on, and nothing is sent once you turn them off.
- `lyrics.show`: Lyrics
- `lyrics.untimed`: These lyrics are not timed to this recording.
- `net.live`: live
- `net.probing`: Probing speakers. Standby...
- `net.rescan`: Rescan network
- `net.scanDone`: Found {rooms} in {systems}
- `net.scanning`: Scanning the network…
- `notice.error.title`: Something went wrong
- `rating.cannotUndo`: {service} has no way to undo this
- `s2.title`: Sonos Upgrade Advisor
- `scenes.add`: Add Scene
- `scenes.addGroup`: Add another group
- `scenes.addGroupHint`: Rooms in another group play something else.
- `scenes.addTitle`: New Scene
- `scenes.apply`: Set
- `scenes.applying`: Setting the scene…
- `scenes.capture`: Don’t change volume or tone
- `scenes.choose`: Choose…
- `scenes.chooseTitle`: Choose Music
- `scenes.delay`: Start delay
- `scenes.delete`: Delete
- `scenes.deleteBody`: Are you sure you want to delete the “{name}” scene? Any alarms that start this scene will be deleted too.
- `scenes.deleteTitle`: Delete Scene?
- `scenes.edit`: Edit
- `scenes.editTitle`: Edit Scene
- `scenes.end`: End
- `scenes.endScene`: End Scene
- `scenes.endTest`: End test
- `scenes.ending`: Ending…
- `scenes.group`: Group {n}
- `scenes.hours`: hours
- `scenes.inGroup`: In Group {n}
- `scenes.mode`: Shuffle and repeat
- `scenes.mode.REPEAT_ONE`: Repeat one
- `scenes.music`: Music
- `scenes.name`: Name
- `scenes.nightMode`: Night Mode
- `scenes.noMusic`: Nothing to choose from yet. Add a Sonos Favorite or a Sonos Playlist first.
- `scenes.none`: No Scenes yet
- `scenes.noneBody`: Add one to get started.
- `scenes.on`: On
- `scenes.pauseOthers`: Pause Other Rooms
- `scenes.play.favorite`: A Sonos Favorite
- `scenes.play.keep`: Leave what is playing alone
- `scenes.play.playlist`: A Sonos Playlist
- `scenes.play.silence`: Silence
- `scenes.quiet.body`: You’ve silenced audio in every room controlled by the “{name}” scene. Would you like Sonora to end {name} now?
- `scenes.quiet.no`: No
- `scenes.quiet.yes`: Yes
- `scenes.removeGroup`: Remove group
- `scenes.roomMissing`: Not on the network
- `scenes.rooms`: Rooms
- `scenes.saveNeedsBoth`: Give the Scene a name and tick at least one room before saving.
- `scenes.saveNeedsName`: Give the Scene a name before saving.
- `scenes.saveNeedsRooms`: Tick at least one room before saving.
- `scenes.sleep`: Play duration
- `scenes.speech`: Speech Enhancement
- `scenes.startScene`: Start Scene
- `scenes.title`: Scenes
- `scenes.tone`: Tone
- `scenes.try`: Test scene now
- `services.caution.sonos`: Linked to Sonos {gen}, not yet to Sonora
- `services.confirmRemove`: Remove
- `services.needsAccount`: {service} will not list anything without your account’s login token. That token is held by the speakers and never exposed on the network, so its catalog cannot be browsed here; anything from it saved in Sonos Favorites or Sonos Playlists still plays.
- `services.needsSignIn`: {service} needs a sign-in before it will list anything. Link it with Sonora to browse it here; anything from it saved in Sonos Favorites or Sonos Playlists still plays.
- `services.needsSonora.title`: Sonora Link Required
- `services.remove`: Remove
- `services.removeChoose`: Where would you like to remove {service}?
- `services.removeFailed`: Could not remove {service}: {error}
- `services.removeFromSonos`: Remove from Sonos
- `services.removeHint`: Remove the highlighted service
- `services.removeSonora`: Sonora
- `services.removeSonoraBody`: Remove {service} from Sonora? Sonora forgets its sign-in.
- `services.removeSonoraSub`: its sign-in and listing here
- `services.removeSonos`: Sonos {gen}
- `services.removeSonosBody`: This will remove it from Sonora and every Sonos app on your system.
- `services.removeSonosSub`: the account on your Sonos system
- `services.removeTitle`: Remove {service}?
- `services.removing`: Removing {service}…
- `services.rename`: Rename
- `services.renameTitle`: Rename {service} account
- `services.renamed`: {service} account renamed to {name}
- `source.line_in`: Line-in
- `source.tv`: TV
- `win.about.associated`: Associated Product:
- `win.about.hardware`: Hardware Version
- `win.about.ip`: IP Address
- `win.about.license`: License:
- `win.about.os`: Sonos OS:
- `win.about.serial`: Serial Number
- `win.about.series`: Series ID
- `win.about.title`: About
- `win.about.version`: Version:
- `win.about.wm`: WM
- `win.addService.heading`: Available services
- `win.addService.intro`: Select the service you would like to add to your Sonos system.
- `win.addService.title`: Add a service
- `win.alarm.addTitle`: Add Alarm
- `win.alarm.alarm`: Alarm
- `win.alarm.alarmMusic`: Alarm Music
- `win.alarm.browseTitle`: Browse to alarm music
- `win.alarm.chime`: Sonos Chime
- `win.alarm.duration`: Duration
- `win.alarm.editTitle`: Edit Alarm
- `win.alarm.importedPlaylists`: Imported Playlists
- `win.alarm.linked`: Include grouped rooms
- `win.alarm.music`: Music
- `win.alarm.noLimit`: No Limit
- `win.alarm.notSaved`: Alarm Not Saved
- `win.alarm.off`: Off
- `win.alarm.on`: On
- `win.alarm.onceOnly`: Once Only
- `win.alarm.sceneMusic`: Scene: {name}
- `win.alarm.schedule`: Schedule
- `win.alarm.select`: Select…
- `win.alarm.setMusic`: Set Alarm Music
- `win.alarm.shuffle`: Shuffle music
- `win.alarm.sonoraScenes`: Sonora Scenes
- `win.alarm.volume`: Volume
- `win.alarms.add`: Add
- `win.alarms.currentTime`: Current Time: {time}
- `win.alarms.deleteConfirm`: Are you sure you want to delete this alarm?
- `win.alarms.edit`: Edit
- `win.alarms.help1`: Click 'Add' to add a new Alarm.
- `win.alarms.help2`: Click 'Remove' to remove the selected Alarm.
- `win.alarms.manage`: Manage Sonos Alarms
- `win.alarms.on`: ON
- `win.alarms.remove`: Remove
- `win.alarms.scene`: Scene
- `win.alarms.when`: When
- `win.eq.intro`: Adjust treble and bass to your taste.
- `win.eq.tab`: EQ
- `win.errorLog.title`: Sonora System Error Log
- `win.library.addHint`: Click ‘Add’ to add a new music folder to your Sonos system.
- `win.library.indexing1`: Updating Music Library…
- `win.library.indexing2`: Please wait.
- `win.library.name`: Name
- `win.library.path`: Path
- `win.library.removeHint`: Click ‘Remove’ to remove the highlighted folder.
- `win.library.title`: My Music Folders on Sonos
- `win.maximize`: Maximize
- `win.menu.changeLanguage`: Change Language…
- `win.menu.checkUpdates`: Check for Software Updates…
- `win.menu.exit`: Exit
- `win.menu.file`: File
- `win.menu.settings`: Settings…
- `win.menu.showMini`: Show Mini Controller
- `win.mini.larger`: Larger
- `win.mini.noMusic`: [no music]
- `win.mini.smaller`: Smaller
- `win.mini.volume`: Volume
- `win.parental.title`: Parental Controls
- `win.queue.clearAction`: Clear
- `win.queue.confirmClear`: Are you sure you want to clear the queue?
- `win.queue.confirmTitle`: Confirm
- `win.restore`: Restore Down
- `win.saveQueue.name`: Enter a new playlist name:
- `win.saveQueue.replace`: Or select an existing Sonos Playlist to replace:
- `win.services.add`: Add
- `win.services.addHint`: Click ‘Add’ to add a new service to your Sonos system.
- `win.services.addTitle`: Add a service
- `win.services.anonymous`: <Anonymous>
- `win.services.edit`: Edit
- `win.services.editHeading`: Edit {service} account
- `win.services.editName`: Name:
- `win.services.editPrompt`: Please enter an account name:
- `win.services.editTitle`: Edit service
- `win.services.labs`: Sonos Labs
- `win.services.labsFailed`: The list of Sonos Labs services could not be fetched: {error}
- `win.services.labsHint`: Click ‘Sonos Labs’ to try out upcoming services on your Sonos system.
- `win.services.labsPrompt`: Select the Sonos Labs service you would like to add:
- `win.services.labsSignedOut`: Sign in to your Sonos account to see Sonos Labs services.
- `win.services.labsTitle`: Welcome to Sonos Labs
- `win.services.login`: Account Login
- `win.services.name`: Name
- `win.services.reauthorize`: Reauthorize
- `win.services.removeBody`: Are you sure you want to remove this {service} account from your Sonos system?
- `win.services.removeTitle`: Remove Account
- `win.services.replace`: Replace
- `win.services.serviceName`: Service Name
- `win.services.signInWith`: Sign in with {service}
- `win.settings.eq`: EQ Settings
- `win.settings.eqFor`: EQ Settings for
- `win.settings.getApp`: Get the mobile app
- `win.settings.library`: Music Library
- `win.settings.mobileNote`: Open the Sonos app on a mobile device to manage your system.
- `win.settings.services`: Services
- `win.settings.sonora`: Sonora
- `win.settings.title`: Settings
- `win.setup.lib.adding`: Adding music folder
- `win.setup.lib.browse`: Browse
- `win.setup.lib.credText`: Please enter the username and password, if any, for the network drive containing your music:
- `win.setup.lib.credTitle`: Username and password
- `win.setup.lib.doneAdding`: Your music is now being added to your Sonos system. This may take several minutes to complete.
- `win.setup.lib.doneNotice`: You can add music to Sonos in the future from “Manage Music Library” in Settings.
- `win.setup.lib.doneSetUp`: “{folder}” is now set up on your Sonos system.
- `win.setup.lib.doneTitle`: Music library setup
- `win.setup.lib.errorDetails`: Please check that the path to the folder, and the username and password if needed, are correct.
- `win.setup.lib.errorMessage`: Sonos was unable to add the music folder
- `win.setup.lib.errorReason`: Reason: {reason}
- `win.setup.lib.errorTitle`: Error adding music
- `win.setup.lib.examples`: Examples:
- `win.setup.lib.password`: Password:
- `win.setup.lib.pathText`: Type the path to your networked share:
- `win.setup.lib.pathTitle`: Add music from your networked share
- `win.setup.lib.username`: Username:
- `win.setup.title`: Sonora setup
- `win.shortcuts.browserNote`: Three of these differ from the Sonos app: a browser keeps Ctrl+T, Ctrl+L and Ctrl+W for itself.
- `win.shortcuts.closeWindow`: Close Active Window
- `win.shortcuts.favorites`: Go to Favorites
- `win.shortcuts.function`: Function
- `win.shortcuts.intro`: The following keyboard shortcuts are supported by Sonora:
- `win.shortcuts.jumpSearch`: Jump to Search Box
- `win.shortcuts.muteAll`: Mute All
- `win.shortcuts.nextTrack`: Next Track
- `win.shortcuts.playLater`: Play Selection Later
- `win.shortcuts.playNext`: Play Selected Track Next
- `win.shortcuts.prevTrack`: Previous Track
- `win.shortcuts.replaceQueue`: Replace Queue with Selection
- `win.shortcuts.resizeQueue`: Resize Queue
- `win.shortcuts.scrollCurrent`: Scroll to Current Track in Queue
- `win.shortcuts.shortcut`: Shortcut
- `win.shortcuts.showShortcuts`: Display Keyboard Shortcut List
- `win.shortcuts.toggleCrossfade`: Toggle Crossfade
- `win.shortcuts.toggleMini`: Toggle Mini Controller
- `win.shortcuts.toggleRepeat`: Toggle Repeat
- `win.shortcuts.toggleShuffle`: Toggle Shuffle
- `win.shortcuts.topMenu`: Return to Top Level Music Menu
- `win.sleep.choose`: Choose a sleep timer duration for "{room}":
- `win.sleep.title`: Sleep Timer ({state})
