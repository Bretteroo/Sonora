// Thin wrapper over the backend's HTTP API.
//
// The backend distinguishes two kinds of failure and the interface needs to
// tell them apart: a refusal because the speaker's current state does not
// allow the request (409 conflict, carrying the UPnP code), and an actual
// fault. Callers get a typed
// error rather than having to re-parse the response.

import { PAGE_ID } from './base.js'
import { browserSleep } from './browserSleep.js'
import { browserQueue } from './browserQueue.js'
import { browserItem } from './browserItem.js'

// What a speaker's refusal means to a person, by its UPnP error (the i18n
// catalogs' notice.refused.*). One not listed is said generally.
const REFUSALS = {
  701: 'notice.refused.state', 702: 'notice.refused.emptyQueue', 711: 'notice.refused.seek',
  712: 'notice.refused.mode', 714: 'notice.refused.open', 718: 'notice.refused.place', 800: 'notice.refused.unsupported',
}
export function refusalKey(payload) {
  const kind = payload?.error || payload?.kind
  if (!payload?.code || (kind !== 'conflict' && kind !== 'speaker_refused')) return ''
  return REFUSALS[payload.code] || (kind === 'conflict' ? 'notice.refused.busy' : 'notice.refused.failed')
}
// The refusal in plain words, where the backend named the room and there is a translator.
function refusalWords(payload) {
  const key = refusalKey(payload)
  return key && payload.room && translate ? translate(key, { room: payload.room }) : ''
}

export class ApiError extends Error {
  constructor(status, body) {
    // A refusal the backend words itself arrives as an object under `detail`.
    const payload = body?.detail && typeof body.detail === 'object' ? body.detail : body
    super(payload?.error === 'alarm_taken' && translate
      ? translate('win.alarm.taken', { room: payload.room || '' })
      : payload?.error === 'other_account' && translate
        ? translate('services.otherAccount', { service: payload.service || '', account: payload.account || '' })
        : payload?.error === 'speakers_refused' && translate
          ? translate('services.speakersRefused', { service: payload.service || '' })
          : refusalWords(payload) || payload?.message || payload?.detail || `Request failed with ${status}`)
    // What the speaker itself said, for the console: `message` is for a person.
    this.raw = payload?.message || ''
    this.status = status
    this.kind = payload?.error || 'error'
    this.code = payload?.code
    this.service = payload?.service
    this.action = payload?.action
    this.hint = payload?.hint
    this.room = payload?.room || ''
    this.detail = payload || null
  }

  get isConflict() {
    return this.kind === 'conflict'
  }

  /** The speaker stopped answering: its fault, and usually its own to fix. */
  get isSilent() {
    return this.kind === 'speaker_silent'
  }
}

//: The reader's locale, as a BCP 47 tag, sent with every request.
//
// A music service answers in whatever language it is asked for -- its
// presentation map's labels, its strings table, the message after a rating --
// so the backend has to know which one the reader is in, and `Accept-Language`
// is the header that already means exactly this. The i18n layer sets it when
// the locale is chosen or changed; until then the backend's own default
// answers.
let locale = ''

export function setRequestLocale(tag) {
  locale = tag || ''
}

// The reader's translator, set by the i18n layer beside the locale. A few
// answers carry a flag the backend cannot word in the reader's language; they
// are worded here, once, so every theme that shows `error.message` shows it
// translated.
let translate = null

export function setRequestWords(t) {
  translate = t || null
}

// A provider that only answers Sonos' own apps (YouTube Music's "unregistered
// callers" 403) is a refusal, not a failure to retry.
function worded(data) {
  const error = data?.error
  if (error?.refuses_caller && translate) {
    const service = data.service?.name || ''
    error.message = translate('services.refusesSonora', { service })
  }
  if (error?.system_login_refused && translate) {
    const service = data.service?.name || ''
    error.message = translate('services.systemLoginRefused', { service })
  }
  return data
}

// Where a service says only what a row leads to, or what kind of thing an item
// is, the apps have words of their own for it ("Related Artists", "Add Artist to
// Sonos Favorites"). They are put in here, once, for every theme's page.
const RELATED = { BROWSE_ARTIST: 'desk.info.browseArtist', RELATED_ARTISTS: 'desk.info.relatedArtists' }
const FAVORITES = { artist: 'desk.info.addArtistFavorite', playlist: 'desk.info.addPlaylistFavorite' }
// An album or a playlist added whole to one of the service's own playlists, whose name the page puts in.
const PLAYLISTS = { album: 'desk.info.addAlbumToServicePlaylist', playlist: 'desk.favorites.addToServicePlaylist' }
function described(data) {
  if (!data || !translate) return data
  for (const row of data.related || []) if (!row.label && RELATED[row.type]) row.label = translate(RELATED[row.type])
  if (FAVORITES[data.item_type]) data.favorite_label = translate(FAVORITES[data.item_type])
  if (PLAYLISTS[data.item_type]) data.playlist_label = translate(PLAYLISTS[data.item_type])
  return data
}

// Set once a theme's own code runs (lib/themeCode.js): the page may then reach
// no server but Sonora, which has to pass on what it would have fetched itself.
let closed = false
export function setPageClosed() { closed = true }

// Whether this browser leaves an HLS stream to the page, which then fetches it by script, piece by
// piece (hls.js, lib/localOut.js). Firefox on a computer does, and a browser tells whoever a script
// asks for something where its page is open, so there Sonora fetches the pieces.
let byPieces = null
function inPieces() {
  try { byPieces ??= !new Audio().canPlayType('application/vnd.apple.mpegurl') } catch { byPieces = false }
  return byPieces
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = {}
  if (closed) headers['X-Sonora-Closed'] = '1'
  if (path.startsWith('/api/stream') && inPieces()) headers['X-Sonora-Pieces'] = '1'
  if (body) headers['Content-Type'] = 'application/json'
  if (locale) headers['Accept-Language'] = locale
  // The reader's default account per service (a service row's account
  // caret), which the backend needs where an item names an account the
  // household does not have: a Spotify Connect session's track.
  try {
    const accounts = localStorage.getItem('sonora.serviceAccounts')
    if (accounts && accounts !== '{}') headers['X-Sonora-Accounts'] = accounts
  } catch { /* no storage: the backend's own default answers */ }
  const response = await fetch(path, {
    method,
    headers: Object.keys(headers).length ? headers : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    let payload = null
    try {
      payload = await response.json()
    } catch {
      // A non-JSON error body still needs to surface as an ApiError.
    }
    throw new ApiError(response.status, payload)
  }
  if (response.status === 204) return null
  return response.json()
}

export const api = {
  state: () => request('/api/state'),
  health: () => request('/api/health'),
  refresh: () => request('/api/refresh', { method: 'POST' }),
  // Doom (a separate program the CR300 theme shows): whether its files and the game's data are
  // here, and the fetch of that data, which the reader has agreed to.
  doomStatus: () => request('/api/doom'),
  doomFetch: () => request('/api/doom/wad', { method: 'POST' }),
  // A URL the page itself can play, for the "This browser" room.
  // `zone` is the room the listing was browsed through: which household,
  // and so which service login, resolves the URI.
  // Sonora's own address for a stream it named directly, for a page that may
  // no longer reach the station itself.
  streamThrough: (url, hls) => request(`/api/stream/through?url=${encodeURIComponent(url)}&hls=${hls ? 1 : 0}`),
  streamUrl: (uri, zone = '', start = '') => request(
    `/api/stream?uri=${encodeURIComponent(uri)}${zone ? `&zone=${encodeURIComponent(zone)}` : ''}${start ? `&start=${encodeURIComponent(start)}` : ''}`),
  // The next track of a station the browser room is listening to. A station that says what may be
  // done with its songs is told which of them the room is `at` and `why` another is wanted.
  streamNext: (session, { why = '', at = '' } = {}) => request(
    `/api/stream/next?session=${encodeURIComponent(session)}${at ? `&why=${encodeURIComponent(why || 'next')}&at=${encodeURIComponent(at)}` : ''}`),
  // One track of the album or playlist the browser room is playing, by its
  // place (from 0) in the list the session answered with. With the places that have
  // their turns after it, one that cannot play here is passed over for them.
  streamJump: (session, index, after = null) => (after
    ? request(`/api/stream/${encodeURIComponent(session)}/turn`, { method: 'POST', body: { turns: [index, ...after] } })
    : request(`/api/stream/jump?session=${encodeURIComponent(session)}&index=${index}`)),
  // Its list edited (remove / move / clear, places from 0), or saved as a
  // Sonos playlist through a speaker of its household.
  streamQueueEdit: (session, body) => request(`/api/stream/${encodeURIComponent(session)}/queue`, { method: 'POST', body }),
  // Add to Queue when the room holds no list: one is started, headed by
  // the track playing if there is one, and the answer names its session.
  streamQueueStart: (body) => request('/api/stream/queue', { method: 'POST', body }),
  streamRebuild: (body) => request('/api/stream/rebuild', { method: 'POST', body }),
  streamSave: (session, body) => request(`/api/stream/${encodeURIComponent(session)}/save`, { method: 'POST', body }),
  // What a radio stream says is on now (its ICY StreamTitle), read by Sonora.
  streamFormat: (url, duration = 0) => request(`/api/stream/format?url=${encodeURIComponent(url)}&duration=${encodeURIComponent(duration || 0)}`),
  streamTitle: (url, station = '') => request(`/api/stream/title?url=${encodeURIComponent(url)}&station=${encodeURIComponent(station)}`),

  volume: (uuid, level, group = false) =>
    request(`/api/zones/${uuid}/volume`, {
      method: 'POST',
      body: { level, group },
    }),
  nudgeVolume: (uuid, delta) =>
    request(`/api/zones/${uuid}/volume`, { method: 'POST', body: { delta } }),
  mute: (uuid, muted, group = false) =>
    request(`/api/zones/${uuid}/mute`, {
      method: 'POST',
      body: { muted, group },
    }),
  transport: (uuid, action) =>
    request(`/api/zones/${uuid}/transport/${action}`, { method: 'POST' }),
  seek: (uuid, body) =>
    request(`/api/zones/${uuid}/seek`, { method: 'POST', body }),
  // `held`: the mode is for the room's queue, kept until the queue plays
  // where the room takes none now (a station beside it).
  playMode: (uuid, mode, held = false) =>
    request(`/api/zones/${uuid}/playmode`, { method: 'POST', body: held ? { mode, held: true } : { mode } }),
  createStereoPair: (uuid, rightUuid) => request(`/api/zones/${uuid}/stereo-pair`, { method: 'POST', body: { right_uuid: rightUuid } }),
  separateStereoPair: (uuid) => request(`/api/zones/${uuid}/separate`, { method: 'POST' }),
  // A room's settings need a room: an empty id (a pane open before any room
  // is chosen) is answered here instead of as GET /api/zones//settings.
  roomSettings: (uuid) => (!uuid || uuid === 'SONORA_BROWSER' ? Promise.resolve({ eq: {} }) : request(`/api/zones/${uuid}/settings`)),
  setRoomSettings: (uuid, body) => request(`/api/zones/${uuid}/settings`, { method: 'POST', body }),
  tone: (uuid, patch) =>
    request(`/api/zones/${uuid}/tone`, { method: 'POST', body: patch }),
  settings: (uuid, patch) =>
    request(`/api/zones/${uuid}/settings`, { method: 'POST', body: patch }),

  join: (uuid, coordinator) =>
    request(`/api/zones/${uuid}/group`, {
      method: 'POST',
      body: { coordinator },
    }),
  leave: (uuid) => request(`/api/zones/${uuid}/group`, { method: 'DELETE' }),
  delegate: (uuid, heir) =>
    request(`/api/zones/${uuid}/delegate`, { method: 'POST', body: { heir } }),

  browse: (objectId, { zone, start = 0, count = 100, sort = '' } = {}) => {
    const params = new URLSearchParams({
      object_id: objectId,
      start: String(start),
      count: String(count),
    })
    if (zone) params.set('zone', zone)
    if (sort) params.set('sort', sort)
    return request(`/api/browse?${params}`)
  },
  queue: (uuid, { start = 0, count = 200 } = {}) =>
    // The browser room has no speaker to ask: its queue is the album or
    // playlist the page is playing, which localOut hands over (see
    // browserQueue.js), and empty for a station.
    uuid === 'SONORA_BROWSER'
      ? Promise.resolve(browserQueue(start, count))
      : request(`/api/queue/${uuid}?start=${start}&count=${count}`),
  clearQueue: (uuid) => request(`/api/queue/${uuid}`, { method: 'DELETE' }),
  reorderQueue: (uuid, body) => request(`/api/queue/${uuid}/reorder`, { method: 'POST', body }),
  removeFromQueue: (uuid, index) => request(`/api/queue/${uuid}/${index}`, { method: 'DELETE' }),
  saveQueue: (uuid, title, objectId = '') =>
    request(`/api/queue/${uuid}/save`, { method: 'POST', body: { title, object_id: objectId } }),
  crossfade: (uuid, enabled) => request(`/api/zones/${uuid}/crossfade`, { method: 'POST', body: { enabled } }),
  // The browser room's timer is the page's own (browserSleep.js); it is
  // answered here in the speakers' shape so every sleep pane reads it the
  // same way, and the all-timers list carries it beside theirs.
  sleepTimer: (uuid) => (uuid === 'SONORA_BROWSER'
    ? Promise.resolve({ remaining: browserSleep.remaining() })
    : request(`/api/zones/${uuid}/sleep`)),
  sleepTimers: () => request('/api/sleep').then((r) => {
    const left = browserSleep.remaining()
    return left ? { ...r, items: [...(r?.items ?? []), { zone: 'SONORA_BROWSER', remaining: left }] } : r
  }),
  setSleepTimer: (uuid, duration) => (uuid === 'SONORA_BROWSER'
    ? Promise.resolve({ remaining: browserSleep.set(duration) })
    : request(`/api/zones/${uuid}/sleep`, { method: 'POST', body: { duration } })),
  snoozeAlarm: (uuid, duration = '0:09:00') => request(`/api/zones/${uuid}/alarm/snooze`, { method: 'POST', body: { duration } }),
  errorLog: () => request('/api/log'),
  dropouts: () => request('/api/dropouts'),
  alarms: (zone) => request(`/api/alarms?zone=${encodeURIComponent(zone)}`),
  // What a theme keeps on the server for every browser that wears it: named
  // values, read whole and written by name (null drops one).
  themeSettings: (id) => request(`/api/themes/${encodeURIComponent(id)}/settings`),
  keepThemeSettings: (id, changes) => request(`/api/themes/${encodeURIComponent(id)}/settings`, { method: 'PUT', body: changes }),
  // Scenes are Sonora's own (backend/sonos/scenes.py): every household's,
  // with the rooms a scene is built from and which are on.
  scenes: () => request('/api/scenes'),
  addScene: (body) => request('/api/scenes', { method: 'POST', body }),
  updateScene: (id, body) => request(`/api/scenes/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  removeScene: (id) => request(`/api/scenes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  applyScene: (id) => request(`/api/scenes/${encodeURIComponent(id)}/apply`, { method: 'POST' }),
  applySceneBody: (body) => request(`/api/scenes/apply?page=${PAGE_ID}`, { method: 'POST', body }),
  endScene: (key) => request(`/api/scenes/${encodeURIComponent(key)}/end`, { method: 'POST' }),
  captureScene: (body) => request('/api/scenes/capture', { method: 'POST', body }),
  createAlarm: (body) => request('/api/alarms', { method: 'POST', body }),
  updateAlarm: (id, body) => request(`/api/alarms/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  setAlarm: (id, body) => request(`/api/alarms/${encodeURIComponent(id)}`, { method: 'POST', body }),
  deleteAlarm: (id, zone) => request(`/api/alarms/${encodeURIComponent(id)}?zone=${encodeURIComponent(zone)}`, { method: 'DELETE' }),
  addRadioStation: (body) => request('/api/radio', { method: 'POST', body }),
  removeRadioStation: (body) => request('/api/radio/remove', { method: 'POST', body }),
  addFavoriteItem: (body) => request('/api/favorites/add', { method: 'POST', body }),
  renameFavorite: (body) => request('/api/favorites/rename', { method: 'POST', body }),
  removeFavorite: (body) => request('/api/favorites/remove', { method: 'POST', body }),
  addFavorite: (uuid) => request(`/api/zones/${uuid}/favorite`, { method: 'POST' }),
  serviceFavorite: (sid, body) =>
    request(`/api/services/${sid}/favorite`, { method: 'POST', body }),
  serviceText: (sid, item, type, zone, account = '') =>
    request(`/api/services/${sid}/text?item=${encodeURIComponent(item)}&type=${encodeURIComponent(type)}${zone ? `&zone=${zone}` : ''}${account ? `&account=${encodeURIComponent(account)}` : ''}`),
  serviceExtended: (sid, item, zone, account = '') =>
    request(`/api/services/${sid}/extended?item=${encodeURIComponent(item)}${zone ? `&zone=${zone}` : ''}${account ? `&account=${encodeURIComponent(account)}` : ''}`).then(described),
  serviceAction: (sid, body) => request(`/api/services/${sid}/action`, { method: 'POST', body }),
  // The account's own playlists on the service ("Add Song to <service>
  // Playlist"); `probe` only asks whether there are any.
  userPlaylists: (sid, { zone, account = '', probe = false } = {}) => {
    const params = new URLSearchParams()
    if (zone) params.set('zone', zone)
    if (account) params.set('account', account)
    if (probe) params.set('probe', '1')
    return request(`/api/services/${sid}/user-playlists?${params}`)
  },
  addToUserPlaylist: (sid, body) => request(`/api/services/${sid}/user-playlists/add`, { method: 'POST', body }),
  serviceItem: (sid, item, zone, account = '') =>
    request(`/api/services/${sid}/item?item=${encodeURIComponent(item)}${zone ? `&zone=${zone}` : ''}${account ? `&account=${encodeURIComponent(account)}` : ''}`).then(described),
  // The browser room has no speaker behind it, so its item is asked for by
  // what it plays (browserItem.js), straight from the service; with nothing
  // a service serves playing there, the answer is the empty one, rather than
  // a 404 from the backend for every pane that asks (99 an hour).
  itemMetadata: (uuid) => {
    if (uuid !== 'SONORA_BROWSER') return request(`/api/zones/${uuid}/item-metadata`)
    const { sid, item, zone, account } = browserItem()
    if (!sid || !item) return Promise.resolve(null)
    return request(`/api/stream/item-metadata?sid=${sid}&item=${encodeURIComponent(item)}${zone ? `&zone=${encodeURIComponent(zone)}` : ''}${account ? `&account=${encodeURIComponent(account)}` : ''}`)
  },
  // A station's own picture, from its service, for a station playing in the browser room that came
  // with none (localOut.js, lapse).
  stationPicture: (uri, zone = '', account = '') => {
    const [, id, sid] = /^[\w-]+:([^?]+)\?(?:.*&)?sid=(\d+)/.exec(uri || '') || []
    if (!sid) return Promise.resolve('')
    return request(`/api/stream/item-metadata?sid=${sid}&item=${encodeURIComponent(decodeURIComponent(id))}${zone ? `&zone=${encodeURIComponent(zone)}` : ''}${account ? `&account=${encodeURIComponent(account)}` : ''}`)
      .then((said) => said?.art || '')
  },
  rateBrowserItem: (body) => request('/api/stream/rate', { method: 'POST', body }),
  radioLocation: (zone) => request(`/api/radio-location${zone ? `?zone=${zone}` : ''}`),
  setRadioLocation: (body) => request('/api/radio-location', { method: 'POST', body }),
  favorites: (zone) => (zone === 'SONORA_BROWSER' ? Promise.resolve({ items: [] })
    : request(`/api/favorites${zone ? `?zone=${zone}` : ''}`)),
  createPlaylist: (body) => request('/api/playlists', { method: 'POST', body }),
  // The songbook: the sources that list their artists, an artist's songs, and
  // the number Sonora keeps against each song.
  songbookTabs: (zone) => request(`/api/songbook/tabs${zone ? `?zone=${encodeURIComponent(zone)}` : ''}`),
  songbookArtists: (tab, zone, start = 0, count = 100) => request(
    `/api/songbook/artists?tab=${encodeURIComponent(tab)}&start=${start}&count=${count}${zone ? `&zone=${encodeURIComponent(zone)}` : ''}`),
  songbookSongs: (tab, artist, name, zone) => request(
    `/api/songbook/songs?tab=${encodeURIComponent(tab)}&artist=${encodeURIComponent(artist)}&name=${encodeURIComponent(name || '')}${zone ? `&zone=${encodeURIComponent(zone)}` : ''}`),
  // A tab's write-in line: what a name finds, then the artist filed or the
  // song numbered when one is picked.
  // `quick` asks for what the service answers without opening a folder; the
  // answer's `more` says whether asking again without it would find more.
  songbookSearch: (tab, term, zone, quick) => request(
    `/api/songbook/search?tab=${encodeURIComponent(tab)}&term=${encodeURIComponent(term)}${zone ? `&zone=${encodeURIComponent(zone)}` : ''}${quick ? '&quick=1' : ''}`),
  songbookFile: (tab, id, name, zone) => request('/api/songbook/file', {
    method: 'POST', body: { tab, id, name, zone: zone || null } }),
  songbookReserve: (tab, id, zone) => request('/api/songbook/reserve', {
    method: 'POST', body: { tab, id, zone: zone || null } }),
  songbookFavorites: (zone) => request(`/api/songbook/favorites${zone ? `?zone=${encodeURIComponent(zone)}` : ''}`),
  songbookNumber: (number, zone) => request(`/api/songbook/number/${Number(number)}${zone ? `?zone=${encodeURIComponent(zone)}` : ''}`),
  addToPlaylist: (body) => request('/api/playlists/add', { method: 'POST', body }),
  removePlaylistTrack: (body) => request('/api/playlists/remove-track', { method: 'POST', body }),
  movePlaylistTrack: (body) => request('/api/playlists/move-track', { method: 'POST', body }),
  renamePlaylist: (body) => request('/api/playlists/rename', { method: 'POST', body }),
  removePlaylist: (body) => request('/api/playlists/remove', { method: 'POST', body }),
  playlists: (zone) => (zone === 'SONORA_BROWSER' ? Promise.resolve({ items: [] })
    : request(`/api/playlists${zone ? `?zone=${zone}` : ''}`)),
  radio: (zone) => (zone === 'SONORA_BROWSER' ? Promise.resolve({ items: [] }) : request(`/api/radio${zone ? `?zone=${zone}` : ''}`)),
  // A product's own facts for View System Details (model, color, Max
  // Volume, version), read from the player; its picture at playerIcon.
  playerDetails: (uuid) => request(`/api/players/${encodeURIComponent(uuid)}/details`),
  appUpdate: () => request('/api/app-update'),
  playerIcon: (uuid) => `/api/players/${encodeURIComponent(uuid)}/icon`,
  // For a player that names no color of its own; '' is Unknown. Answers
  // with the player's details as they now read.
  setPlayerColor: (uuid, color) =>
    request(`/api/players/${encodeURIComponent(uuid)}/color`, { method: 'POST', body: { color } }),
  softwareUpdate: (household) => request(`/api/households/${encodeURIComponent(household)}/software-update`),
  advancedSettings: (household) => request(`/api/households/${encodeURIComponent(household)}/advanced`),
  setAdvancedSetting: (household, key, value) =>
    request(`/api/households/${encodeURIComponent(household)}/advanced`, { method: 'POST', body: { key, value } }),
  // `player`, a uuid, updates that player alone; without it every player that is behind.
  startSoftwareUpdate: (household, player = '') =>
    request(`/api/households/${encodeURIComponent(household)}/software-update`, { method: 'POST', body: { player } }),
  recent: (zone) => (zone === 'SONORA_BROWSER' ? Promise.resolve({ items: [] }) : request(`/api/recent?zone=${encodeURIComponent(zone)}`)),
  cloudStatus: () => request('/api/cloud/status'),
  cloudLogin: (email, password) =>
    request('/api/cloud/login', { method: 'POST', body: { email, password } }),
  cloudLogout: () => request('/api/cloud/logout', { method: 'POST' }),

  services: (zone) => request(`/api/services${zone ? `?zone=${zone}` : ''}`),
  labsServices: (zone) => request(`/api/services/labs${zone ? `?zone=${zone}` : ''}`),
  themes: () => request('/api/themes'),
  // The body is the theme archive itself, posted byte for byte: the server
  // opens the zip, so nothing here reads or repacks it.
  // `replace`: over the copy already installed, which is otherwise a 409 that
  // names both versions.
  installTheme: (file, replace = false) => fetch(`/api/themes${replace ? '' : '?ask=1'}`, {
    method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: file,
  }).then(async (response) => {
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new ApiError(response.status, payload)
    return payload
  }),
  deleteTheme: (id) => request(`/api/themes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  contentFiltering: (zone) => request(`/api/content-filtering?zone=${encodeURIComponent(zone)}`),
  setContentFiltering: (body) => request('/api/content-filtering', { method: 'POST', body }),
  // Adding a device to a system: open a session, follow it, then name it.
  setupStart: (body) => request('/api/setup', { method: 'POST', body }),
  setupStatus: (id) => request(`/api/setup/${encodeURIComponent(id)}`),
  setupJoin: (id) => request(`/api/setup/${encodeURIComponent(id)}/join`, { method: 'POST', body: {} }),
  setupFinish: (id, body) => request(`/api/setup/${encodeURIComponent(id)}/finish`, { method: 'POST', body }),
  setupCancel: (id) => request(`/api/setup/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  timeSettings: (zone) => request(`/api/time?zone=${encodeURIComponent(zone)}`),
  setTime: (body) => request('/api/time', { method: 'POST', body }),
  librarySettings: (zone) => request(`/api/library?zone=${encodeURIComponent(zone)}`),
  setLibrary: (body) => request('/api/library', { method: 'POST', body }),
  browseService: (sid, { zone, item = 'root', count = 100, index = 0, account = '', art = 0 } = {}) => {
    const params = new URLSearchParams({ item, count: String(count), index: String(index) })
    if (zone) params.set('zone', zone)
    if (account) params.set('account', account)
    // The size the caller draws art at, where the service publishes sizes;
    // omitted, the provider's own default comes back, as the apps get it.
    if (art) params.set('art', String(art))
    return request(`/api/services/${sid}/browse?${params}`).then(worded)
  },
  // Where each letter starts in a long list, for an alphabet bar: the
  // service's own count, or the speakers' for their library. Empty when
  // the list has no index.
  serviceLetters: (sid, { zone, item, account = '' } = {}) => {
    const params = new URLSearchParams({ item })
    if (zone) params.set('zone', zone)
    if (account) params.set('account', account)
    return request(`/api/services/${sid}/letters?${params}`)
  },
  libraryLetters: (objectId, { zone } = {}) => {
    const params = new URLSearchParams({ object_id: objectId })
    if (zone) params.set('zone', zone)
    return request(`/api/browse/letters?${params}`)
  },
  searchService: (sid, { zone, term, account = '', category = '', count = 10, index = 0 } = {}) => {
    const params = new URLSearchParams({ term, count: String(count) })
    if (index) params.set('index', String(index))
    if (zone) params.set('zone', zone)
    if (account) params.set('account', account)
    // Named, only that category is searched, as the apps' scope bar does.
    if (category) params.set('category', category)
    return request(`/api/services/${sid}/search?${params}`).then(worded)
  },
  rateItem: (sid, body) => request(`/api/services/${sid}/rate`, { method: 'POST', body }),
  linkService: (sid, body) =>
    request(`/api/services/${sid}/link`, { method: 'POST', body }),
  completeLink: (sid, body) =>
    request(`/api/services/${sid}/link/complete`, { method: 'POST', body }),
  removeService: (sid, body) =>
    request(`/api/services/${sid}`, { method: 'DELETE', body }),
  pins: (zone) => request(`/api/pins?zone=${encodeURIComponent(zone)}`),
  addPin: (body) => request('/api/pins', { method: 'POST', body }),
  removePin: (zone, sid, item) => request(`/api/pins?zone=${encodeURIComponent(zone)}&sid=${sid}&item=${encodeURIComponent(item)}`, { method: 'DELETE' }),
  systemNames: () => request('/api/system-names'),
  setSystemName: (body) => request('/api/system-names', { method: 'POST', body }),
  renameServiceAccount: (sid, body) =>
    request(`/api/services/${sid}/nickname`, { method: 'POST', body }),
  setSource: (uuid, body) =>
    request(`/api/zones/${uuid}/source`, { method: 'POST', body }),

  diagnostics: ({ household, probe = true, samples = 15 } = {}) => {
    const params = new URLSearchParams({
      probe: String(probe),
      samples: String(samples),
    })
    if (household) params.set('household', household)
    return request(`/api/diagnostics?${params}`)
  },
}

// A listing a page at a time, each asked for only when it is wanted: the
// first at once, the next when the reader scrolls to the end of what is
// showing, so a service is never asked for rows nobody looks at. A jump
// (an alphabet bar's) starts it again further down, at the row asked for,
// and then the rows above come a page at a time as the reader scrolls up.
// A page that brings nothing new ends that direction, so a service that
// ignores the index and answers its first page again cannot loop, and an
// error ends it with that page. Each page carries `offset`, the place of its
// first row in the whole list.
//
// A list may hold a song more than once, and every row of it stays: playing
// from a song, moving it, and taking it out all go by its place, which one
// row left out put off by one for all below it. `repeats` is for the
// speakers' own lists, whose index can be relied on: a page of nothing but
// songs met before is as good as any other there.
//
// An answer still on its way when the pager is sent elsewhere counts for
// nothing. `of` says whose list it is, for changes to it (changeList).
const PAGE = 100
function pages(fetchPage, size = PAGE, repeats = false, of = '') {
  const key = (row) => row.id ?? row.uri
  let seen = new Set()
  let top = 0
  let got = 0
  let done = false
  let era = 0
  const news = (rows) => {
    const any = repeats ? rows.length > 0 : rows.some((row) => key(row) == null || !seen.has(key(row)))
    for (const row of rows) if (key(row) != null) seen.add(key(row))
    return any
  }
  return {
    of,
    get done() { return done },
    get top() { return top },
    // The next page, or null when the listing has no more.
    async next() {
      if (done) return null
      const mine = era
      const result = await fetchPage(got, size)
      if (mine !== era) return null
      const rows = result?.items || []
      const first = got === top && !seen.size
      if (!news(rows) && !first) { done = true; return null }
      const at = got
      got += rows.length
      if (result?.error || !rows.length || got >= (result.total ?? got)) done = true
      return { ...result, items: rows, offset: at }
    },
    // The page just above the rows in hand, or null at the top.
    async previous() {
      if (top <= 0) return null
      const mine = era
      const from = Math.max(0, top - size)
      const result = await fetchPage(from, top - from)
      if (mine !== era) return null
      const rows = result?.items || []
      const any = news(rows)
      top = any ? from : 0
      return { ...result, items: any ? rows : [], offset: from }
    },
    // Start again at row `at`, forgetting the rows read so far.
    restart(at) {
      era += 1
      seen = new Set()
      top = Math.max(0, at)
      got = top
      done = false
    },
    // Carry on from a run of rows read before, rows `from` to `from` +
    // rows.length, as though they had just been read.
    resume(from, rows, total, ended = null) {
      era += 1
      seen = new Set(rows.map(key).filter((k) => k != null))
      top = from
      got = from + rows.length
      done = ended ?? got >= total
    },
  }
}

const listOf = (zone, objectId) => `${zone}|${objectId}`

// A service's container, or one of the speakers' own, a page at a time;
// `pageSize` rows each, 100 unless the theme's reference client asks for
// another number.
export const browseServicePages = (sid, { pageSize, ...options } = {}) =>
  pages((index, count) => api.browseService(sid, { ...options, index, count }), pageSize)
export const browsePages = (objectId, { pageSize, ...options } = {}) =>
  pages((start, count) => api.browse(objectId, { ...options, start, count }), pageSize, true, listOf(options.zone, objectId))

// Follows a listing: its first page now, the next each time `more` is called
// (a MoreRows at the foot of the list calls it), the one above it each time
// `earlier` is (a MoreRows at the head, once a jump has started the list part
// way down), and a fresh start at a row with `jumpTo`. `onPage` gets each
// page, whether it replaces the rows (the first page, and a jump's), and
// 'before' for a page that goes above them; `onError` an error and whether
// it was a replacing page. Nothing is delivered after `stop`, and a call in
// either direction while a page is on its way is ignored, so a scroll that
// fires many times asks once.
//
// Every run of rows read is kept, so a jump back into one is served at once
// from what is in hand, with no request (`jumpTo` answers true then, and the
// page has been delivered before it returns), and a run that grows into
// another takes the other's rows on with it.
//
// Given `remember` (the page being shown: its node, or a string naming it)
// and a `stamp` (whatever would make the page worth reading again: an
// account, a refresh count), what was read is kept, and a page returned to
// with the same stamp is handed over at once from what is in hand, with no
// request, and goes on paging from where it stopped. Going back to a page
// asked the service for it all over again.
//
// With another stamp the page is read again. If it is on show meanwhile, it is
// read as far as it had been before any of it is handed over: its first page
// alone cut the list short under a reader further down, who lost their place.
const keptByNode = new WeakMap()
const keptByName = new Map()
const KEEP_NAMED = 40
function keptFor(remember) {
  if (remember == null) return null
  return typeof remember === 'object' ? keptByNode.get(remember) : keptByName.get(remember)
}
function keepFor(remember, kept) {
  if (typeof remember === 'object') { keptByNode.set(remember, kept); return }
  keptByName.delete(remember)
  keptByName.set(remember, kept)
  if (keptByName.size > KEEP_NAMED) keptByName.delete(keptByName.keys().next().value)
}

// The lists on show, and the changes on their way to the speakers, each by
// the list it is of.
const onShow = new Set()
const changing = new Map()
const changesMade = async (of) => { while (changing.has(of)) await changing.get(of).last }
// What the follower stopped this moment was showing. The next one started, if
// it is for the same page, reads over a page that is still on show.
let leaving = null

// A song of a Sonos playlist moved to place `to`, or taken out where `to` is
// not given; `index` and `to` count from one. Every list of it on show has the
// change at once, so the next press counts its places right, and `send` asks
// the speaker for it. They are asked for one at a time, in the order made,
// since each counts the ones before it as done. So when one fails, the ones
// waiting behind it are let go of and answer null, as a failure does; the rows
// go back to what they were without it, and the list is read again. Until it
// has been, no change is taken from what is on show: a speaker that was only
// slow to answer may have made the one that failed, and the places would be
// wrong. A list left meanwhile is read afresh when it is come back to.
const inDoubt = new Set()
export function changeList(zone, id, { index, to = null }, send) {
  const of = listOf(zone, id)
  const shows = () => [...onShow].filter((list) => list.of === of)
  if (inDoubt.has(of) && shows().length) return Promise.resolve(null)
  const change = (rows, first) => {
    const at = index - 1 - first
    const next = [...rows]
    const taken = at >= 0 ? next.splice(at, 1) : []
    if (to != null) next.splice(Math.max(0, to - 1 - first), 0, ...taken)
    return next
  }
  const line = changing.get(of) || { waiting: 0, made: [], were: new Map(), failed: false, last: Promise.resolve() }
  changing.set(of, line)
  line.waiting += 1
  for (const list of shows()) list.edit(change, line.were)
  const answer = line.last.then(() => (line.failed ? null : send()))
  line.last = answer.then(Boolean, () => false).then((done) => {
    if (done) line.made.push(change)
    else line.failed = true
    line.waiting -= 1
    if (line.waiting) return
    changing.delete(of)
    if (!line.failed) return
    inDoubt.add(of)
    for (const list of shows()) list.putBack(line)
  })
  return answer
}

export function followPages(pager, onPage, onError, { remember = null, stamp = '' } = {}) {
  let stopped = false
  let busy = false
  // Reading over what is on show, and whether the next page was wanted meanwhile.
  let over = false
  let owed = false
  let fresh = true
  let turn = 0
  let total = 0
  // Runs of rows read, each { from, rows }, and the one being shown; and the
  // rest of the first page (the service's display types and the like), which
  // a jump back hands over with its rows.
  const runs = []
  let shown = null
  let about = {}
  const keep = (page, replacing, where) => {
    total = page.total ?? total
    if (replacing) { const { items: _rows, offset: _at, ...rest } = page; about = rest }
    const rows = page.items || []
    if (replacing || !shown) {
      shown = { from: page.offset || 0, rows: [...rows] }
      runs.push(shown)
    } else if (where === 'before') {
      shown.from = page.offset
      shown.rows = [...rows, ...shown.rows]
    } else {
      shown.rows.push(...rows)
    }
    // A run now touching another is joined to it, and its rows go to the
    // reader as though they had just been read.
    const end = shown.from + shown.rows.length
    const after = runs.find((r) => r !== shown && r.from <= end && r.from + r.rows.length > end)
    const before = runs.find((r) => r !== shown && r.from < shown.from && r.from + r.rows.length >= shown.from)
    for (const other of [after, before]) {
      if (!other) continue
      runs.splice(runs.indexOf(other), 1)
      if (other === after) {
        const extra = other.rows.slice(end - other.from)
        shown.rows.push(...extra)
        if (extra.length) onPage({ ...page, items: extra, offset: end }, false, 'after')
      } else {
        const extra = other.rows.slice(0, shown.from - other.from)
        shown.from = other.from
        shown.rows = [...extra, ...shown.rows]
        if (extra.length) onPage({ ...page, items: extra, offset: other.from }, false, 'before')
      }
      pager.resume(shown.from, shown.rows, total)
    }
    // A page that failed is read again next time, not remembered.
    if (!(replacing && page.error)) note()
  }
  const note = () => {
    if (remember != null) keepFor(remember, { stamp, runs, shown, about, total, done: pager.done })
  }
  const run = (ask, where) => {
    busy = true
    const mine = ++turn
    const replacing = fresh
    fresh = false
    const still = () => mine === turn && !stopped
    // A page is asked for by its place, so not before the changes to the list are made.
    changesMade(pager.of).then(() => (still() ? ask(still) : null)).then((page) => {
      if (mine !== turn) return
      busy = false
      over = false
      if (stopped || !page) return
      if (replacing) inDoubt.delete(pager.of)
      onPage(page, replacing, where)
      keep(page, replacing, where)
      if (owed) { owed = false; more() }
    }, (exc) => {
      if (mine !== turn) return
      busy = false
      over = false
      if (replacing) inDoubt.delete(pager.of)
      if (!stopped) onError?.(exc, replacing)
    })
  }
  const more = () => {
    if (stopped) return
    if (busy) { owed = over; return }
    if (!pager.done) run(() => pager.next(), 'after')
  }
  const earlier = () => {
    if (stopped || busy || pager.top <= 0) return
    run(() => pager.previous(), 'before')
  }
  const again = () => {
    const { from, rows } = shown
    runs.length = 0
    fresh = true
    over = true
    run(async (still) => {
      pager.restart(from)
      const page = await pager.next()
      while (page?.items && !page.error && page.items.length < rows.length && !pager.done && still()) {
        // One that fails is asked for again when the list is scrolled to its end.
        const next = await pager.next().catch(() => null)
        if (!next) break
        page.items = [...page.items, ...next.items]
      }
      return page
    }, 'after')
  }
  // The rows in hand changed where they stand. A page on its way was asked for
  // by the places of before, and is let go of.
  const change = (rows) => {
    turn += 1
    busy = false
    over = false
    fresh = false
    total += rows.length - shown.rows.length
    shown.rows = rows
    runs.splice(0, runs.length, shown)
    pager.resume(shown.from, rows, total)
    note()
    onPage({ ...about, items: [...rows], offset: shown.from, total }, true, 'after')
  }
  // A jump wins over a page on its way: that page's answer is dropped. A
  // jump into rows read before shows them straight away.
  const jumpTo = (at) => {
    if (stopped) return false
    const known = runs.find((r) => at >= r.from && at < r.from + r.rows.length)
    if (known) {
      turn++
      busy = false
      over = false
      fresh = false
      shown = known
      pager.resume(known.from, known.rows, total)
      onPage({ ...about, items: [...known.rows], offset: known.from, total }, true, 'after')
      return true
    }
    pager.restart(at)
    fresh = true
    over = false
    run(() => pager.next(), 'after')
    return false
  }
  const list = {
    of: pager.of,
    edit: (how, were) => {
      if (!shown) return
      if (!were.has(shown)) were.set(shown, shown.rows)
      change(how(shown.rows, shown.from))
    },
    putBack: ({ made, were }) => {
      if (!shown) return
      if (were.has(shown)) change(made.reduce((rows, how) => how(rows, shown.from), were.get(shown)))
      again()
    },
  }
  if (list.of) onShow.add(list)
  const kept = keptFor(remember)
  if (kept && kept.stamp === stamp && kept.shown && !inDoubt.has(pager.of)) {
    runs.push(...kept.runs)
    shown = kept.shown
    about = kept.about
    total = kept.total
    fresh = false
    pager.resume(shown.from, shown.rows, total, kept.done)
    onPage({ ...about, items: [...shown.rows], offset: shown.from, total }, true, 'after')
  } else if (kept?.shown && remember === leaving) {
    ({ shown, about, total } = kept)
    again()
  } else {
    more()
  }
  return {
    more, earlier, jumpTo,
    stop: () => {
      stopped = true
      onShow.delete(list)
      leaving = remember
      queueMicrotask(() => { if (leaving === remember) leaving = null })
    },
    get done() { return pager.done }, get top() { return pager.top },
  }
}
