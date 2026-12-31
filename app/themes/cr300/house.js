import { itemAccount } from '../../frontend/src/lib/itemAccount.js'
import { libraryScope } from '../../frontend/src/lib/librarySearch.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SONOS_RADIO } from '../../frontend/src/lib/sonosServices.js'
import { api, browsePages, browseServicePages, followPages } from '../../frontend/src/lib/api.js'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { orderedHouseholds, streamText, streamFileName } from '../../frontend/src/lib/format.js'

// What CR300 knows about the house: the data hooks and the rules for
// playing things. A copy of the rules every modern shell follows, kept here so
// this theme stands on its own (an audiobook is handed to the player whole, a
// station cannot be queued, Play Now on something queueable drops it in
// after the current track), so a room behaves the same whichever theme
// drives it.

import { isLoaded, nextTransport, togglePlay, isFixedSource, canAct, atQueueEnd } from '../../frontend/src/lib/transport.js'
import { useQueue } from '../../frontend/src/lib/useQueue.js'
import { tvSignalLine } from '../../frontend/src/lib/tvFormat.js'
import { updateBuildsLabel } from '../../frontend/src/lib/version.js'

export const PROGRAM_KEY = 'sonora.cr300.program'
const ACCOUNT_CHOICE_KEY = 'sonora.serviceAccounts'
const STATION_URI = /^(x-sonos-htastream|x-rincon-stream|x-sonosapi-radio|x-sonosapi-stream|x-sonosapi-hls|x-rincon-mp3radio):/

export function readStored(key, fallback = null) {
  try { return window.localStorage.getItem(key) ?? fallback } catch { return fallback }
}
export function writeStored(key, value) {
  try { window.localStorage.setItem(key, value) } catch { /* private mode */ }
}

// --- rules -----------------------------------------------------------------

export function isQueueable(item) {
  if (!item || item.item_type === 'audiobook') return false
  return Boolean(item.uri) && !STATION_URI.test(item.uri)
}
export function sidOf(transport, item) {
  const uri = (item ? item.uri : transport?.media_uri) || ''
  const found = /[?&]sid=(\d+)/.exec(uri)
  // An item with no URI (an album opened from Album Info) names its service itself.
  return found ? Number(found[1]) : (item?.service_id || transport?.service_id || 0)
}
export function favoriteKey(uri) {
  if (!uri) return ''
  const [path, query = ''] = String(uri).split('?')
  const sid = /(?:^|&)sid=(\d+)/.exec(query)?.[1] || ''
  return `${path.replace(/%[0-9a-f]{2}/gi, (m) => m.toLowerCase())}|${sid}`
}
export function genericArt(item) {
  const kind = item.item_type || ''
  if (item.playlist || kind === 'playlist' || item.kind === 'playlist') return 'playlist'
  // A Recently Played entry names its kind, not an item type.
  if (kind === 'stream' || kind === 'program' || item.radio || item.kind === 'station' || item.kind === 'stream'
      || /^x-sonosapi-(radio|stream|hls):/.test(item.uri || '')) return 'station'
  if (item.is_container || item.container) {
    if (kind === 'album') return 'disc'
    // The S1 app draws a folder for a bare container, a shelf ("collection",
    // as Apple Music's New and Radio rows are) and a list of albums; any
    // other list gets the multi-track tile.
    return ['container', 'collection', 'albumList'].includes(kind) || !kind ? 'container' : 'multiTrack'
  }
  return kind === 'track' || kind === 'episode' ? 'track' : 'disc'
}
// The second line the S2 Windows app saves with a favorite. An album or a song
// names its artist; an artist, genre, or composer says what it is; anything
// left, an album without an artist included, is "From <Service>". A library
// row says what it is in `kind`, a service's in `item_type`.
export function describeFavorite(item, serviceName) {
  const kind = item.item_type || item.kind || (item.is_container ? 'container' : 'track')
  const uri = item.uri || item.favorite_uri || ''
  if (['program', 'stream', 'station'].includes(kind) || /^x-sonosapi-(radio|stream|hls):/.test(uri)) return serviceName ? `${serviceName} Station` : 'Station'
  if (/^SQ:/.test(item.id || '')) return 'Sonos Playlist'
  if (kind === 'album' && item.artist) return `Album by ${item.artist}`
  if (kind === 'track' && item.artist) return `By ${item.artist}`
  const named = { artist: 'Artist', genre: 'Genre', composer: 'Composer' }[kind]
  if (named) return named
  const from = /^(x-rincon-playlist|x-file-cifs):/.test(uri) ? 'Music Library' : serviceName
  if (['playlist', 'trackList', 'artistTrackList'].includes(kind)) return from ? `${from} Playlist` : 'Playlist'
  return from ? `From ${from}` : ''
}
function bodyFor(item, service) {
  const body = { uri: item.uri, metadata: item.metadata || '', title: item.title || '', kind: item.item_type || '' }
  return service ? { ...body, service } : body
}
export function hasMusic(tr) {
  return Boolean(tr && (tr.title || tr.stream_content || (tr.queue_length ?? 0) > 0
    || ['tv', 'line_in', 'external_session'].includes(tr.source)
    // A stopped station: no track, but the station it will play.
    || (tr.media_uri && tr.container_title && HELD_STATION_SOURCES.includes(tr.source))))
}

// Moved to lib/transport.js, where every shell reads the same
// rule. The NO_PAUSE list that used to sit here overrode the speaker's own
// can_pause and got http_stream wrong; see that file. Imported rather than
// re-exported straight through, because this file calls them itself and a
// bare `export ... from` gives no local binding, which once emptied a shell
// before the theme sweep caught it.
export { isLoaded, nextTransport, togglePlay, canAct }
function canSkip(tr) {
  // A transport that says it cannot skip means it: the browser room plays a
  // single live stream with nothing on either side of it.
  return isLoaded(tr) && tr?.can_skip !== false && !isFixedSource(tr)
    && !tr?.is_external_session && tr?.state !== 'STOPPED'
}
// Next as well: where the position cannot be moved, the speaker's word on Next decides, as in
// Sonos' own apps. A skip it then refuses (UPnP 800, a skip limit) is said in a notice and the
// key stays live. On the last song of the room's own queue, with nothing to go round to, the
// speaker refuses a Next (lib/transport.js atQueueEnd). Sonos' desktop app keeps its forward
// button lit there because that button also fast-forwards; this key only skips, so it goes
// dark, as Sonora Pocket's does.
// This browser says itself whether a song follows, and its key goes nowhere else.
export function canNext(tr) {
  return canSkip(tr) && ((tr?.can_seek !== false && !tr?.local) || tr?.can_next !== false) && !atQueueEnd(tr)
}
// Previous the same way: a Sonos Radio station offers no Previous and answers it with
// UPnP 701 (2026-10-03). On a queue's first song the key stays live: the speaker refuses
// Previous there, and the backend takes the song back to its start instead.
export function canPrevious(tr) {
  return canSkip(tr) && (tr?.can_seek !== false || tr?.can_previous !== false)
}
// Pause every playing group the way the app's Pause All does: Stop for what
// will not pause, and television rooms left alone.
export function pauseEverything(actions, groups, zones) {
  for (const g of groups) {
    const tr = zones[g.coordinator]?.transport
    if (tr?.state !== 'PLAYING' || tr.source === 'tv') continue
    if (nextTransport(tr) === 'stop') actions.stop(g.coordinator)
    else actions.pause(g.coordinator)
  }
}

// The song a station names, where it names one: a title of its own beside an
// artist, rather than the station's name standing in for a title.
function stationSong(tr) {
  return tr.artist && tr.title && tr.title !== tr.container_title ? tr.title : ''
}

// The lines under a piece of music, captioned the way the source calls
// for: a queue track is Song / Artist / Album, a broadcast Station / On Now
// / Information, a chapter Chapter / Author / Narrator, a podcast Episode /
// Podcast / Release date. `provider` is the service's own metadata when read.
export function nowLines(transport, provider, t) {
  const tr = transport || {}
  const broadcast = /^x-sonosapi-stream:/.test(tr.media_uri || '')
  const episode = provider && /^episode\./.test(provider.semantic_type || '')
  const audiobook = tr.source !== 'queue' && Boolean(provider?.author || provider?.narrator || tr.narrator || tr.track_kind === 'audiobook')
  // A soundbar on TV: the input when the cloud names it, then "No Signal" or the format the speaker
  // reports receiving (lib/tvFormat.js).
  if (tr.source === 'tv') {
    const signal = tvSignalLine(tr, t)
    return [[t('source.tv'), tr.tv_input || t('source.tv')],
      ...(signal ? [[tr.tv_signal === false ? t('desk.now.information') : t('desk.now.tvFormat'), signal]] : [])]
  }
  if (audiobook) {
    return [[t('desk.now.chapter'), provider?.title || tr.title || ''], [t('desk.now.author'), provider?.author || tr.artist || ''],
      [t('desk.now.narrator'), provider?.narrator || tr.narrator || ''], [t('desk.now.book'), provider?.book || tr.book || tr.container_title || '']].filter(([, v]) => v)
  }
  if (episode) {
    const date = provider.release_date && !/^0001/.test(provider.release_date) ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(provider.release_date)) : ''
    return [[t('desk.now.episode'), provider.title || tr.title || ''], [t('desk.now.podcast'), provider.podcast || provider.artist || ''],
      [t('desk.now.releaseDate'), date]].filter(([, v]) => v)
  }
  if (broadcast) {
    const raw = tr.stream_content || ''
    const info = /^ZPSTR_/.test(raw.trim()) ? '' : streamText(raw, t)
    // A station that names its song (keyed stream text, read by the backend) shows it too.
    const song = stationSong(tr)
    return [[t('desk.now.station'), tr.container_title || tr.title || ''], [t('desk.now.onNow'), tr.stream_show || ''],
      [t('desk.now.songLabel'), song], [t('desk.now.artist'), song ? tr.artist : ''], [t('desk.now.information'), info]].filter(([, v]) => v)
  }
  const title = tr.title || streamFileName(tr.track_uri) || ''
  return [[t('desk.now.songLabel'), title], [t('desk.now.artist'), tr.artist || ''], [t('desk.now.album'), tr.album || '']].filter(([, v]) => v)
}
const HELD_STATION_SOURCES = ['radio', 'service_radio', 'service_stream', 'service_hls']
// One line naming what plays and one naming who, for the Rooms cards and the command line.
export function nowSummary(transport, t) {
  const tr = transport || {}
  if (tr.source === 'tv') return { title: t('source.tv'), sub: [tr.tv_input, tvSignalLine(tr, t)].filter(Boolean).join(' · ') }
  if (tr.source === 'line_in') return { title: t('source.line_in'), sub: tr.container_title || '' }
  // A stopped station has no track, only the station it will play: it reads
  // as the station over its service, as on play.sonos.com. It used to read
  // "No Music Selected" here.
  if (!tr.track_uri && tr.media_uri && HELD_STATION_SOURCES.includes(tr.source) && tr.container_title) {
    return { title: tr.container_title, sub: tr.service_name || '' }
  }
  const broadcast = /^x-sonosapi-stream:/.test(tr.media_uri || '')
  if (broadcast) {
    const raw = tr.stream_content || ''
    // The speaker's "Connecting..." is not on air: the official apps never
    // print it on a card or in the bar, and an S2 speaker can go on
    // reporting it long after the station plays (2026-09-28).
    const info = /^ZPSTR_/.test(raw.trim()) ? '' : streamText(raw, t)
    const song = stationSong(tr)
    return { title: tr.container_title || tr.title || '', sub: tr.stream_show || (song ? [song, tr.artist].join(' · ') : '') || info || '' }
  }
  const title = tr.title || streamFileName(tr.track_uri) || (tr.stream_content ? streamText(tr.stream_content, t) : '')
  const sub = [tr.artist, tr.album].filter(Boolean).join(' · ')
  return { title, sub }
}

// --- households ------------------------------------------------------------

export function householdOf(households, uuid) {
  return households.find((h) => h.zone_uuids.includes(uuid)) || null
}
// The room a household's sources browse and play through: the room in view
// when it belongs to that household, otherwise the household's first room.
function zoneForHousehold(households, zones, activeZone, hid) {
  const household = households.find((h) => h.id === hid)
  if (!household) return null
  if (activeZone && household.zone_uuids.includes(activeZone.uuid)) return activeZone
  for (const uuid of household.zone_uuids) if (zones[uuid]) return zones[uuid]
  return null
}
/** What a group of rooms is called here: every room in it by name, its leader first and the
 *  rest in the order of their names, where Sonora's other shells say "Kitchen + 1". A name too
 *  long for its place is scrolled to and fro where it is shown (lib/marquee.jsx). */
export function groupTitle(group, zones) {
  const lead = zones[group?.coordinator]?.name || ''
  const rest = (group?.members || []).filter((uuid) => uuid !== group.coordinator).map((uuid) => zones[uuid]?.name).filter(Boolean)
    .sort((x, y) => x.localeCompare(y))
  return [lead, ...rest].filter(Boolean).join(' + ') || group?.name || ''
}

// --- services ---------------------------------------------------------------

// Every household's services, keyed by household id. TuneIn is built into
// every household and needs no account, so it is listed whether or not the
// household saved anything from it.
export function useServices(version = 0) {
  const [byHousehold, setByHousehold] = useState({})
  const [raw, setRaw] = useState(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let canceled = false
    api.services().then((result) => {
      if (canceled) return
      const map = {}
      for (const hh of result.households || []) {
        const list = [...(hh.in_use || [])]
        // Built into an S1 household and needing no account, so it is listed
        // whether or not anything from it has been saved. Not on S2, where
        // Sonos Radio and "TuneIn (New)" replaced it and the app's own source
        // list has no TuneIn row (2026-09-11).
        const tunein = hh.generation === 'S1' ? (hh.available || []).find((svc) => svc.id === 254) : null
        if (tunein && !list.some((svc) => svc.id === 254)) list.push({ ...tunein, in_use: true })
        map[hh.household] = list
      }
      setByHousehold(map); setRaw(result.households || [])
    }).catch(() => { if (!canceled) { setByHousehold({}); setRaw([]) } })
    return () => { canceled = true }
  }, [version, tick])
  return { byHousehold, raw, loaded: raw !== null, reload: () => setTick((v) => v + 1) }
}

// Which households have a music library share, and which are rebuilding their music index
// (the Music Menu button then says so). Read again whenever the speakers announce a change
// to the library.
export function useLibraryPresence(households, version = 0) {
  const [map, setMap] = useState({})
  const [indexing, setIndexing] = useState({})
  useEffect(() => {
    let canceled = false
    for (const h of households) {
      const zone = h.zone_uuids?.[0]
      if (!zone) continue
      api.librarySettings(zone).then((r) => {
        if (canceled) return
        setMap((prev) => ({ ...prev, [h.id]: (r.shares || []).length > 0 }))
        setIndexing((prev) => ({ ...prev, [h.id]: Boolean(r.indexing) }))
      }).catch(() => {})
    }
    return () => { canceled = true }
  }, [households, version])
  return { has: map, indexing }
}

// Where a Sonos Favorite that is a playlist or album opens. It remembers the
// account it was saved under, which may since have left the system while the
// service stayed: Hamilton was saved under Spotify account 9, and the S1 Mac
// app opens it with the household's Spotify of today (2026-09-23). So the
// account is the favorite's own if it is still there, else the one the
// source list would take. Album or playlist comes from the DIDL's class,
// which says album in any language; the description is the saving app's
// words ("Album by Various Artists").
export function favoriteTarget(accounts, item, chosen) {
  const svc = accounts.find((s) => (s.account_id ?? '') === (item.account || ''))
    || accounts.find((s) => (s.account_id ?? '') === chosen)
    || accounts.find((s) => s.sonora_token || s.sonora_linked)
    || accounts[0]
  const album = /<upnp:class>object\.container\.album/.test(item.metadata || '') || /album/i.test(item.description || '')
  return { svc, account: svc ? (svc.account_id ?? '') : (item.account || ''), kind: album ? 'album' : 'playlist' }
}

// The account chosen per "<household>:<service>", kept in this browser.
export function useAccountChoice() {
  const [choice, setChoice] = useState(() => {
    try { return JSON.parse(readStored(ACCOUNT_CHOICE_KEY, '{}') || '{}') || {} } catch { return {} }
  })
  const pick = useCallback((key, account) => {
    setChoice((prev) => {
      const next = { ...prev, [key]: account }
      writeStored(ACCOUNT_CHOICE_KEY, JSON.stringify(next))
      return next
    })
  }, [])
  return [choice, pick]
}

// Whether each system's speakers have a software update waiting (never the
// app's own): read with the page, again whenever the speakers announce a change
// (an update found, or the players running it), and every ten minutes behind
// that. ``clear`` drops a system's row once its update started.
export function useSpeakerUpdates(households) {
  const { updatesEpoch } = useSystem()
  const [updates, setUpdates] = useState({})
  const ids = households.map((h) => h.id).join(',')
  useEffect(() => {
    let canceled = false
    const read = () => {
      for (const h of households) {
        api.softwareUpdate(h.id)
          .then((r) => { if (!canceled) setUpdates((prev) => ({ ...prev, [h.id]: r })) })
          .catch(() => {})
      }
    }
    read()
    const timer = setInterval(read, 600000)
    return () => { canceled = true; clearInterval(timer) }
  }, [ids, updatesEpoch]) // eslint-disable-line react-hooks/exhaustive-deps
  const clear = (hh) => setUpdates((prev) => ({ ...prev, [hh]: { ...prev[hh], pending: false } }))
  return { updates, clear }
}

// The sources of every system in view, one section per household: Sonos
// Favorites, the room's television input, the Music Library where there is one, the
// services (Radio first, then A-Z), Sonos Playlists, Line-In.
export function useSources({ households, systemFilter, zones, activeZone, servicesByHh, libraryByHh, accountChoice, roomChosen, updates = {}, t }) {
  return useMemo(() => {
    const visible = orderedHouseholds(households).filter((h) => !systemFilter || systemFilter === 'all' || h.id === systemFilter)
    const showHeaders = visible.length > 1
    const activeHousehold = activeZone ? householdOf(households, activeZone.uuid)?.id ?? null : null
    return visible.map((h) => {
      const hzone = zoneForHousehold(households, zones, activeZone, h.id)
      const rows = []
      // "Update Now" heads the list while the speakers have an update waiting.
      if (updates[h.id]?.pending) rows.push({ id: 'update', title: t('desk.browse.updateNow'), glyph: 'update', version: updateBuildsLabel(updates[h.id]) })
      // Sonos Playlists stand ahead of Sonos Favorites, right under the Queue.
      rows.push({ id: 'SQ:', title: t('desk.browse.playlists'), glyph: 'playlist', container: true })
      rows.push({ id: 'FV:2', title: t('desk.browse.favorites'), glyph: 'star', container: true })
      // The television input sits directly under Sonos Favorites and above
      // Music Library, where the app puts it (2026-09-11).
      if (h.id === activeHousehold && activeZone && /arc|beam|ray|playbar|playbase|amp/i.test(activeZone.model || '')) {
        rows.push({ id: 'tv', title: t('common.tv'), glyph: 'tv', playable: true, uri: `x-sonos-htastream:${activeZone.uuid}:spdif` })
      }
      // Music Library only where the system has a share to read from, and says when it is indexing.
      if (libraryByHh.has?.[h.id] !== false) rows.push({ id: 'A:', title: libraryByHh.indexing?.[h.id] ? t('c3.libIndexing') : t('desk.browse.library'), glyph: 'library', container: true })
      // Each account of a service is a button of its own, with the account's name under the
      // service's where there are several, so each person goes into their own.
      const counts = new Map()
      for (const service of servicesByHh[h.id] || []) counts.set(service.id, (counts.get(service.id) || 0) + 1)
      const services = (servicesByHh[h.id] || []).map((service) => ({
        id: `svc:${service.id}:${service.account_id ?? ''}`, title: service.id === 254 && h.generation === 'S1' ? t('c3.radioTuneIn') : service.name, sub: counts.get(service.id) > 1 ? (service.nickname || '') : '',
        icon: service.icon, glyph: service.id === 254 ? 'tunein' : 'note',
        container: true, service: service.id, gen: h.generation,
        initials: service.initials, account: service.account_id ?? '', capabilities: service.capabilities ?? 0,
      }))
      // Radio leads the services, as it led the controller's menu.
      services.sort((a, b) => ((a.service === 254 ? 0 : 1) - (b.service === 254 ? 0 : 1))
        || a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) || a.sub.localeCompare(b.sub))
      rows.push(...services)
      // Only where a player could take a cable at all.
      if ((h.zone_uuids || []).some((uuid) => zones[uuid]?.supports_line_in)) {
        rows.push({ id: 'linein', title: t('desk.browse.lineIn'), glyph: 'linein', container: true })
      }
      for (const row of rows) { row.hzone = hzone?.uuid || null; row.hh = h.id; row.gen = h.generation }
      // With both systems in view, the sources of the system the chosen room
      // is not in are dimmed and inert, as the Windows theme has them: an S1
      // room cannot play an S2 system's services, nor the other way round.
      // With no room chosen every row stays live.
      const otherSystem = showHeaders && roomChosen && activeHousehold && h.id !== activeHousehold
      if (otherSystem) for (const row of rows) row.disabled = true
      return { household: h, header: showHeaders ? h.generation : '', rows, otherSystem, hzone: hzone?.uuid || null }
    })
  }, [households, systemFilter, zones, activeZone, servicesByHh, libraryByHh, accountChoice, roomChosen, updates, t])
}

// What the search box may search: the household's own music library, then every account of every service on the systems in view whose
// capabilities carry the search bit. Both desktop apps lead with the library
// (lib/librarySearch.js).
export function searchScopesOf({ households, systemFilter, zones, activeZone, servicesByHh, libraryByHh = {}, t = null }) {
  const list = []
  for (const h of orderedHouseholds(households)) {
    if (systemFilter && systemFilter !== 'all' && h.id !== systemFilter) continue
    const hzone = zoneForHousehold(households, zones, activeZone, h.id)
    if (t && libraryByHh.has?.[h.id] !== false) list.push(libraryScope(h, hzone?.uuid, t))
    // One entry per service, for the account this browser uses with it, as
    // both S1 apps list a service once, named for their chosen account
    // (2026-10-02): the service row's caret, else the account Sonora holds a
    // login for, else the first (lib/itemAccount.js).
    const all = (servicesByHh[h.id] || []).filter((svc) => ((svc.capabilities ?? 0) & 1) === 1)
    const searchable = all
      .filter((svc) => {
        const same = all.filter((other) => other.id === svc.id)
        if (same.length < 2) return true
        const pick = itemAccount('-', same, svc.id)
        return same.find((o) => String(o.account_id ?? '') === pick) === svc
      })
      .sort((a, b) => (a.id === SONOS_RADIO ? 0 : 1) - (b.id === SONOS_RADIO ? 0 : 1) || (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }))
    for (const svc of searchable) {
      list.push({ key: `${h.id}:${svc.id}:${svc.account_id ?? ''}`, id: svc.id, name: svc.name, nickname: svc.nickname || '',
                  accounts: all.filter((other) => other.id === svc.id).length,
                  icon: svc.icon, account: svc.account_id ?? '', hh: h.id, hzone: hzone?.uuid || null, gen: h.generation })
    }
  }
  return list
}

// --- lists -------------------------------------------------------------------
// The queue of a room, re-read when the speaker says its length or track
// changed, or when asked.
// Moved to lib/useQueue.js, where every shell fetches it the same way.
export { useQueue }

// What each room's service last said about the item it plays, by room and track, so a room
// chosen after another shows its rating buttons at once.
const PROVIDERS = new Map()
// Reads under way, by room and track: a second asker waits on the first read.
const READING = new Map()
function readProvider(uuid, key) {
  if (!READING.has(key)) {
    READING.set(key, api.itemMetadata(uuid)
      .then((r) => { rememberProvider(key, r || null); return r || null })
      .finally(() => READING.delete(key)))
  }
  return READING.get(key)
}
function rememberProvider(key, provider) {
  PROVIDERS.delete(key)
  PROVIDERS.set(key, { provider, at: Date.now() })
  if (PROVIDERS.size > 48) PROVIDERS.delete(PROVIDERS.keys().next().value)
}

// Reads ahead, once a track, what the service says about the item each playing room plays, one
// room at a time; the room on show reads its own as before.
export function usePrefetchProviders(zones, coordinators) {
  const playing = coordinators.map((u) => zones[u]).filter((z) => z && !z.local && z.transport?.service_id && z.transport?.track_uri && z.transport.state === 'PLAYING')
  const wanted = playing.map((z) => [z.uuid, `${z.uuid}|${z.transport.track_uri}`])
  const sig = wanted.map(([, key]) => key).join(' ')
  useEffect(() => {
    let canceled = false
    const todo = wanted.filter(([, key]) => !PROVIDERS.has(key) && !READING.has(key))
    ;(async () => {
      for (const [uuid, key] of todo) {
        if (canceled) return
        if (PROVIDERS.has(key) || READING.has(key)) continue
        try { await readProvider(uuid, key) } catch { /* read again when shown */ }
      }
    })()
    return () => { canceled = true }
  }, [sig]) // eslint-disable-line react-hooks/exhaustive-deps
}

// The service's own metadata for what a room plays: the rating buttons it
// declares, the author and narrator of a chapter, the show of an episode.
// Re-read every ten seconds while an item with rating buttons plays, so a
// rating made in another controller shows here.
export function useProviderMetadata(zone) {
  const [read, setRead] = useState({ key: '', provider: null })
  const [epoch, setEpoch] = useState(0)
  const tr = zone?.transport || {}
  const key = `${zone?.uuid || ''}|${tr.track_uri || ''}`
  // What was read belongs to the room and track it was read for: on the render that brings
  // another room, the last room's answer is not this one's.
  const remembered = read.key !== key && PROVIDERS.has(key)
  const provider = read.key === key ? read.provider : remembered ? PROVIDERS.get(key).provider : null
  useEffect(() => { setEpoch(0) }, [key])
  useEffect(() => {
    if (!zone?.uuid || !tr.service_id || !tr.track_uri) { setRead({ key, provider: null }); return undefined }
    // An answer read in the last ten seconds stands until the next reading round.
    if (epoch === 0 && Date.now() - (PROVIDERS.get(key)?.at || 0) < 10000) return undefined
    let canceled = false
    readProvider(zone.uuid, key).then((r) => { if (!canceled) setRead({ key, provider: r }) }).catch(() => {})
    return () => { canceled = true }
  }, [key, epoch]) // eslint-disable-line react-hooks/exhaustive-deps
  const hasRatings = Boolean(provider?.ratings?.length)
  useEffect(() => {
    if (!hasRatings || tr.state !== 'PLAYING') return undefined
    const timer = setInterval(() => setEpoch((v) => v + 1), 10000)
    return () => clearInterval(timer)
  }, [hasRatings, tr.state, key])
  // `known`: this room's item has been answered for, with reactions or without; until then a
  // null provider means only that nothing is read yet.
  return { provider, known: read.key === key || remembered, refresh: () => setEpoch((v) => v + 1) }
}

// A list read again after something in it changed, as far as it had been read (`reach` rows) before
// any of it is handed over. Given its first page alone, a list was cut short under a reader who was
// far down it, and the wheel lost its place.
function readAsFar(pager, reach, wanted) {
  let first = true
  return {
    get done() { return pager.done },
    get top() { return pager.top },
    previous: () => pager.previous(),
    restart: (at) => { first = false; pager.restart(at) },
    resume: (...run) => pager.resume(...run),
    async next() {
      const page = await pager.next()
      const again = first
      first = false
      while (again && page?.items && !page.error && !pager.done && page.items.length < reach && wanted()) {
        // One that fails is asked for again when the list is scrolled to its end.
        const more = await pager.next().catch(() => null)
        if (!more) break
        page.items = [...page.items, ...more.items]
      }
      return page
    },
  }
}

// A page of a source: the speakers' own containers (favorites, playlists,
// the library, saved radio) or a service's, browsed through the household's
// room. A service that needs an account comes back `needsLink`.
export function useBrowsePage(node, account, version = 0) {
  const [state, setState] = useState({ items: [], displayTypes: {}, loading: false, error: '', needsLink: false })
  const [tick, setTick] = useState(0)
  const last = useRef(null)
  const following = useRef(null)
  const held = useRef(0)
  held.current = state.items.length
  useEffect(() => {
    if (!node || node.root || !node.hzone || node.virtual) { setState({ items: [], loading: false, error: '', needsLink: false }); return undefined }
    // A shelf opened from a service's home carries its rows with it: they came
    // inline with the home, and the service need not answer for the shelf's
    // own id (TuneIn's do not). The rows in hand are the page.
    if (node.preset) { last.current = node; setState({ items: node.preset, displayTypes: {}, loading: false, error: '', needsLink: false }); return undefined }
    let canceled = false
    const fresh = last.current !== node
    last.current = node
    if (fresh) setState({ items: [], loading: true, error: '', needsLink: false })
    // The first page shows at once; each next one is asked for when the list
    // is scrolled to its end (`more`, called by the list's MoreRows).
    const pager = readAsFar(node.service
      ? browseServicePages(node.service, { zone: node.hzone, item: node.item ?? 'root', account: account || '' })
      : browsePages(node.id, { zone: node.hzone }), fresh ? 0 : held.current, () => !canceled)
    const follow = followPages(pager, (result, first, where) => {
      if (canceled) return
      if (where === 'before') { setState((prev) => ({ ...prev, items: [...(result.items || []), ...prev.items], offset: pager.top })); return }
      if (!first) { setState((prev) => ({ ...prev, items: [...prev.items, ...(result.items || [])], done: pager.done })); return }
      const err = result.error
      setState({ items: result.items || [], displayTypes: result.display_types || {}, loading: false,
                 total: result.total || 0, done: pager.done, offset: result.offset || 0,
                 needsLink: Boolean(err?.needs_auth && node.service),
                 error: err && !(err.needs_auth && node.service) ? (err.ended || err.message || '') : '' })
    }, (exc, first) => {
      // A later page that fails leaves the rows already shown.
      if (!canceled && first) setState({ items: [], loading: false, error: exc?.message || 'Error', needsLink: false })
    }, { remember: node, stamp: `${account}|${version}|${tick}` })
    following.current = follow
    return () => { canceled = true; follow.stop() }
  }, [node, account, version, tick])
  const more = useCallback(() => following.current?.more(), [])
  const earlier = useCallback(() => following.current?.earlier(), [])
  const jumpTo = useCallback((at) => following.current?.jumpTo(at), [])
  // A change made here is shown at once. The list has to be read again after it, and whatever was
  // on its way from before it is let go of.
  const edit = useCallback((change) => {
    following.current?.stop()
    setState((prev) => ({ ...prev, items: change(prev.items) }))
  }, [])
  return { offset: 0, ...state, more, earlier, jumpTo, edit, reload: () => setTick((v) => v + 1) }
}

// --- playing -----------------------------------------------------------------

// Play, queue or replace with one or more items, the way the app does it:
// Play Now on something queueable drops it after the current track and jumps
// to it; a station or an audiobook takes over the transport; Play Next and
// Add to End queue in order.
export async function playItems(actions, items, how, { hzone, service = null, from = '' } = {}) {
  const group = items.filter((i) => i && i.uri)
  if (!group.length || !hzone) return false
  // `from` is the room the listing was browsed through, which only the
  // browser room needs: it is how the backend knows whose service login
  // resolves the URI.
  const body = (i) => (from ? { ...bodyFor(i, service), from_zone: from } : bodyFor(i, service))
  // The first call is the one that says whether this worked: a refusal there
  // (a speaker's, or the browser room's for a source it cannot fetch) means
  // nothing started, so the caller must take back any word that it did.
  if (how === 'now' && group.every(isQueueable)) {
    if (!await actions.setSource(hzone, body(group[0]))) return false
    for (const i of group.slice(1).reverse()) await actions.setSource(hzone, { ...body(i), enqueue: true, next: true })
  } else if (how === 'now' || how === 'replace') {
    if (!await actions.setSource(hzone, { ...body(group[0]), ...(how === 'replace' ? { replace: true } : {}) })) return false
    for (const i of group.slice(1)) await actions.setSource(hzone, { ...body(i), enqueue: true })
  } else if (how === 'next') {
    for (const i of [...group].reverse()) if (!await actions.setSource(hzone, { ...body(i), enqueue: true, next: true })) return false
  } else {
    for (const i of group) if (!await actions.setSource(hzone, { ...body(i), enqueue: true })) return false
  }
  return true
}

// The service a row belongs to, by the sid in its URI, named as the app names
// it: "Spotify (nickname)" when the account matters.
export function serviceLabelFor(item, services) {
  const sid = Number((/[?&]sid=(\d+)/.exec(item?.uri || '') || [])[1])
  if (!sid || !services) return ''
  const svc = services.find((s) => s.id === sid)
  if (!svc) return ''
  return svc.nickname && svc.nickname !== svc.name ? `${svc.name} (${svc.nickname})` : svc.name
}

// A service's logo, as the services list gives it: the one of the room's own system first (a
// service can carry a different one on S1 and on S2), else any system's.
export function serviceIcon(raw, sid, householdId = '') {
  if (sid == null || !raw) return ''
  const icons = (hh) => [...(hh.in_use || []), ...(hh.available || [])].filter((svc) => svc.id === sid && svc.icon).map((svc) => svc.icon)
  const own = raw.find((hh) => hh.household === householdId)
  return (own && icons(own)[0]) || raw.flatMap(icons)[0] || ''
}
