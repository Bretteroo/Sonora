// "This browser": a room that is not a speaker.
//
// It looks like a room everywhere a room is drawn -- a tile in the room list,
// a transport, a volume -- but nothing about it reaches Sonos. It is built
// here in the shape the panes already read, so no pane needs to know it is
// different, with two exceptions it must know about:
//
//   * `local: true` marks it, so the household filters can let it through
//     whichever system is being shown. It belongs to no household: a browser
//     cannot join one.
//   * it can never be grouped. Sonos grouping is speakers keeping a shared
//     clock over their own network; a page has neither the clock nor a way to
//     be told about one, so a group containing it would drift immediately and
//     mean nothing. The store refuses join and leave for it, and the grouping
//     pickers leave it out.

import { listZone, rowItem } from './browserQueue.js'

export const BROWSER_UUID = 'SONORA_BROWSER'
export const BROWSER_GROUP_ID = 'SONORA_BROWSER:0'

export function isBrowserRoom(uuid) {
  return uuid === BROWSER_UUID
}

/** Drop the browser room from a list of rooms or uuids meant for grouping. */
export function withoutBrowserRoom(list) {
  return (list || []).filter((entry) => {
    const uuid = typeof entry === 'string' ? entry : entry?.uuid
    return uuid !== BROWSER_UUID
  })
}

/**
 * The speaker that places a room in a household. A speaker is its own; this
 * browser belongs to none, so what it plays is placed by the speaker it was
 * browsed through, which is the household whose service it came from.
 */
export function homeZone(zone) {
  return zone?.local ? zone.transport?.from_zone || '' : zone?.uuid
}

/**
 * Where a play should land.
 *
 * Browsing and playing are not the same room. A service listing is fetched
 * through a speaker, with the household's own token, so browse requests keep
 * naming a real player; but what the reader presses Play on belongs to the
 * room they have selected, and that can be this browser.
 */
export function playTarget(activeZone, hzone) {
  if (activeZone?.local) return BROWSER_UUID
  // The room a listing was opened from is kept with it, and the reader may
  // have chosen another room since: browsed while this browser was selected,
  // Apple Music's listing held East Bedroom (the household's first room), and
  // Play still went there after Office + Kitchen was chosen (2026-11-02). The
  // room selected now takes it whenever it is in the same household, whose
  // account the content belongs to.
  if (activeZone?.uuid && hzone && sameHousehold(activeZone.uuid, hzone)) return activeZone.uuid
  return hzone
}

// Which household each speaker is in, from the store's latest picture.
let householdByZone = new Map()

/** Called by the store whenever the households change. */
export function noteHouseholds(households) {
  const next = new Map()
  for (const household of households || []) {
    for (const uuid of household.zone_uuids || []) next.set(uuid, household.id)
  }
  householdByZone = next
}

function sameHousehold(a, b) {
  const one = householdByZone.get(a)
  return Boolean(one) && one === householdByZone.get(b)
}

/**
 * The virtual zone, filled in from the page's own output.
 *
 * `out` is localOut's state. `name` comes from the interface so the room is
 * named in the reader's language. `system` is S1 or S2 where both are found:
 * the system whose account the music comes from, which the service's name
 * then carries ("SoundCloud (S2)"), since a service can be signed in to a
 * different account on each.
 */
export function browserZone(out, name, system = '') {
  const playing = out.state === 'PLAYING'
  return {
    uuid: BROWSER_UUID,
    name,
    host: '',
    model: 'Sonora',
    generation: '',
    display_version: '',
    online: true,
    paired: false,
    local: true,
    topology_label: name,
    volume: out.volume,
    muted: out.muted,
    bass: 0,
    treble: 0,
    loudness: false,
    balance: 0,
    fixed_output: false,
    supports_line_in: false,
    line_in_connected: false,
    group_id: BROWSER_GROUP_ID,
    is_coordinator: true,
    group_members: [BROWSER_UUID],
    group_volume: out.volume,
    group_muted: out.muted,
    transport: browserTransport(out, system),
    radio: {},
    ht_audio_in: 0,
    last_play_state: `${out.state},,,`,
    ht_input: '',
    ht_signal: null,
    // No speaker to ask, so nothing to poll or diagnose.
    diagnostics: null,
  }
}

/** Seconds as the players report time: ``H:MM:SS``. */
function hms(seconds) {
  const whole = Math.max(0, Math.floor(seconds || 0))
  const two = (n) => String(n).padStart(2, '0')
  return `${Math.floor(whole / 3600)}:${two(Math.floor(whole / 60) % 60)}:${two(whole % 60)}`
}

// A song of the music library, which is no service's.
const LIBRARY = /^x-file-cifs:/i
// A song's own address, as against a station's or a list's.
const SONG = /^x-(?:sonos-http|sonosprog-http|sonosapi-hls-static|sonos-spotify|file-cifs):/i
// The length of a song that hasn't said it yet. No length at all is a broadcast's, and reads "Live";
// so does a song whose station never says one, as it does on a speaker.
const UNSAID = '-:--:--'

function liveActions(out, song) {
  const live = /^x-sonosapi-stream:/i.test(out.mediaUri || '')
    || (out.state === 'PLAYING' && !(out.duration > 0) && !song)
  return {
    can_pause: !live,
    // A service may keep a song of its station from being skipped, or gone back in.
    can_next: Boolean(out.hasNext) && out.program?.skip !== false,
    // Previous here goes back to the top of what is playing, which a live
    // stream does not have. A list remembered or played to its end has no
    // stream until something is played, and still has a track before this one.
    can_previous: !live && out.program?.back !== false
      && (Boolean(out.url) || (Array.isArray(out.queue) && out.inList && out.queueIndex > 0)),
  }
}

// The song the room is on, as the item of its service it is: its row of the list, or the song by
// itself where it was started alone. The room's own addresses are the stream's, which names no
// song, and the list's, so this is what Info & Options goes by. A song of the music library goes by
// where its file is. Null for a station, which has a page of its own, and where no service is known.
function songItem(out, viaList) {
  const row = viaList ? out.queue[out.queueIndex] : null
  if (row) return rowItem(row, out.serviceId, out.fromZone)
  if (!viaList && !SONG.test(out.mediaUri || '')) return null
  const at = out.itemId || (viaList ? '' : out.mediaUri)
  if (!at || !(out.serviceId || LIBRARY.test(at))) return null
  return rowItem({ id: out.itemId, uri: at, sid: out.serviceId, sn: out.account, title: out.title, artist: out.artist,
                   album: out.album, art: out.art, kind: 'track', is_container: false }, 0, out.fromZone)
}

// A station whose song was let go in a long pause (localOut.js, `lapsed`), in the form a speaker
// reports one: the station's name and picture, stopped, and no track.
const stationAlone = (out) => ({
  state: out.state === 'TRANSITIONING' ? out.state : 'STOPPED',
  track_number: 0, track_uri: '', track_duration: '0:00:00', rel_time: '0:00:00', position: 0, position_exact: false, song_before: null,
  title: out.station || '', artist: '', album: '', stream_show: '', stream_content: '', item_id: '', item: null,
  album_art: out.stationArt || '', album_art_uri: out.stationArt || '', provider_art_uri: out.stationArt || '',
  audio_mime: '', audio_bitrate: null, audio_pending: false, audio_codec: '', audio_variable: null, audio_sample_rate: null, audio_bit_depth: null, audio_lossless: null,
  can_next: false, can_previous: false, can_skip: false, can_seek: false,
})

export function browserTransport(out, system = '') {
  // Whether the room is playing through its list. A station or a stream
  // playing beside the list leaves it held and out of use, which is the
  // shape a speaker reports with radio on and a queue waiting: the source is
  // the radio, and the queue's length is still there.
  const viaList = Boolean(out.queue) && (out.inList || (!out.url && !out.restored))
  const song = viaList || SONG.test(out.mediaUri || '') || Boolean(out.url && out.program)
  const can = liveActions(out, song)
  return {
    state: out.state,
    status: out.error ? 'ERROR' : 'OK',
    play_mode: out.playMode || 'NORMAL',
    // The modes are the list's: offered while the room plays through it, and
    // not for a station beside it or an empty room, as a speaker reports them.
    can_shuffle: viaList,
    can_repeat: viaList,
    can_repeat_one: viaList,
    // A list held beside a station keeps its mode for when it next plays.
    queue_play_mode: !viaList && Array.isArray(out.queue) && out.queue.length ? (out.playMode || 'NORMAL') : '',
    // Crossfade, as a speaker reports it: the room's own setting, offered
    // where there is a next track to fade into, which a station and a live
    // stream do not have.
    crossfade: Boolean(out.crossfade),
    can_crossfade: viaList,
    // An album or playlist counts its tracks as a speaker's queue does.
    track_number: viaList ? out.queueIndex + 1 : (out.url ? 1 : 0),
    // A remembered item has no stream yet; its service URI stands in, so the
    // panes count the room as loaded and offer Play, which resolves it again.
    track_uri: out.url || (out.restored ? out.mediaUri : ''),
    // The service URI, as a speaker reports it. The panes classify from this:
    // x-sonosapi-stream: is a broadcast and gets Station / On Now.
    media_uri: out.mediaUri || '',
    // A live stream has no duration and the panes read that as "Live"; a
    // track from a station or a book has one, and can be moved within.
    track_duration: out.duration ? hms(out.duration) : song && !out.program?.unsaid ? UNSAID : '0:00:00',
    rel_time: hms(out.position),
    position: out.position,
    // When that second began, as a speaker's report carries when it was read: the place in the
    // song is then exact between reports, not half a second either way.
    ...(out.positionAt != null ? { received_at: out.positionAt, position_age: 0, position_exact: true } : {}),
    // How much of the song was in pieces before this one, where no length is stated for it.
    song_before: out.url && out.program?.unsaid ? out.offset || 0 : null,
    title: out.title,
    // A live stream, presented the way a station is everywhere else: the name
    // on the station line, with the host it comes from as the stream's own
    // text rather than as an artist.
    artist: out.artist,
    album: out.album,
    // Both names: the panes read album_art_uri, and provider_art_uri is the
    // fallback they try when a speaker's own copy fails. There is no speaker
    // here, so the service's URL is both.
    album_art: out.art,
    album_art_uri: out.art,
    provider_art_uri: out.art,
    // The station's own name where it has one apart from what plays on it
    // (a service's station hands back a song at a time); otherwise the
    // title, which for a plain broadcast is the station.
    container_title: out.station ?? out.title,
    // What the service said the audio is, as a speaker's report carries it.
    audio_mime: out.url ? (out.audioMime || '') : '',
    audio_bitrate: out.url && out.audioBitrate ? out.audioBitrate : null,
    // And what Sonora read from the stream itself, once it has.
    audio_pending: Boolean(out.url && out.audioPending),
    audio_codec: out.url ? (out.audioCodec || '') : '',
    audio_variable: out.url ? (out.audioVariable ?? null) : null,
    audio_sample_rate: out.url && out.audioSampleRate ? out.audioSampleRate : null,
    audio_bit_depth: out.url && out.audioBitDepth ? out.audioBitDepth : null,
    audio_lossless: out.url ? (out.audioLossless ?? null) : null,
    // The show on air, which is what the Station pane's second line reads.
    stream_show: out.sub,
    // What is on now: the stream's own title where Sonora could read one, as
    // a speaker prints it on the Information line, and the show otherwise.
    stream_content: out.streamText || out.sub,
    // Playing through an album or playlist is playing from a queue, which is
    // what puts the panes' queue in use with the playing track marked.
    // A remembered album's list counts too, stopped, with its track marked.
    // A song of the music library by itself is called what a speaker calls one.
    source: viaList ? 'queue' : !out.url ? 'idle' : LIBRARY.test(out.mediaUri || '') ? 'library_track' : 'radio',
    service: out.service,
    // The service's name under the key a speaker's transport uses, which is
    // what every theme reads; without it Hi-Fi's display read "Radio" over
    // AccuRadio. `service` keeps the bare name for whatever matches on it.
    service_name: out.service && system ? `${out.service} (${system})` : out.service || '',
    // The service's id and the item's, as a speaker's transport gives them:
    // the panes ask for the item's rating buttons by these, and api.js
    // answers for this room from the service itself (browserItem.js). Null
    // where nothing a service serves is playing, as on a speaker. An item
    // that came back with the page keeps its service's id, stopped.
    service_id: (out.url || out.restored) && out.serviceId ? out.serviceId : null,
    item_id: out.url ? out.itemId || '' : '',
    // The speaker the item was browsed through, which homeZone reads.
    from_zone: out.url || out.restored ? out.fromZone || '' : '',
    item: songItem(out, viaList),
    // Radio does not fill a queue, here or on a speaker; an album does, and
    // the list is still counted while radio plays beside it.
    queue_length: out.queue ? out.queue.length : 0,
    // Where Save Queue looks for the playlists it may save over.
    queue_zone: out.queue?.length ? listZone(out.queue, out.fromZone) : '',
    // A station or a book has a next track to ask the service for; a live
    // stream has nowhere to go, either way. Seeking works wherever there is a
    // duration.
    can_skip: can.can_next || can.can_previous,
    // This room's own word on Next is all there is to it: a speaker's key stays
    // lit at the end of a queue, since the apps' fast-forwards there.
    local: true,
    // A remembered item has a length but no stream yet, and a stopped one has
    // none any more, so there is nothing to move in.
    can_seek: out.duration > 0 && Boolean(out.url) && out.state !== 'STOPPED' && out.program?.seek !== false,
    // What a speaker would say it can do, which is what every pane reads.
    // A live stream stops rather than pausing, as a speaker's broadcast does
    // ("Set, Stop, Play"): the source is a broadcast, or it plays and has no
    // length. Unset, the panes took it as pausable and drew pause bars over
    // 80s80s Reggae playing here.
    ...can,
    ...(out.lapsed ? stationAlone(out) : {}),
  }
}

export function browserGroup(out, name, system = '') {
  return {
    id: BROWSER_GROUP_ID,
    household: '',
    local: true,
    coordinator: BROWSER_UUID,
    members: [BROWSER_UUID],
    name,
    transport: browserTransport(out, system),
  }
}
