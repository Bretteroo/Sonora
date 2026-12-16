import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useHideSoft } from './engine.js'
import { api } from '../../frontend/src/lib/api.js'
import { albumPlayback } from '../../frontend/src/lib/albumPlayback.js'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { readLibraryPrefs } from '../../frontend/src/lib/libraryPrefs.js'
import { isPlayableLeaf } from '../../frontend/src/lib/items.js'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { nav } from './nav.js'
import { menu, msg, busy, keyboard, scrollMenu } from './popups.jsx'
import { Status } from './panels.jsx'
import { usePrefs, writePref } from './prefs.js'
import ListView, { BrowseContext, useBrowse } from './ListView.jsx'
import { useServices, useLibraryPresence, useBrowsePage, useQueueLength, playItems, isQueueable, householdOf } from './house.js'
import NowPlaying from './NowPlaying.jsx'
import QueuePanel from './Queue.jsx'
import RoomMark from './roomicons.jsx'
import { CLOCK_NODES } from './Alarms.jsx'
import { SETTINGS_NODES } from './Settings.jsx'

// The music side: the bar of the rooms in hand over a pale sheet that holds either a list (the
// Music menu and everything under it) or Now Playing. Going into a list, the old one leaves to
// the left as the new one comes in from the right; coming back, the other way.

const byTitle = (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
export const kbWords = (t) => ({ accept: t('c1.accept'), cancel: t('common.cancel'), shift: t('c1.shift'), space: t('c1.space'), backspace: t('c1.backspace'), names: [t('c1.lower'), t('c1.caps'), t('c1.symbols')] })

// --- the Music menu --------------------------------------------------------------------------
function RootNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t, services, hasLibrary, hzone } = ctx
  const rows = useMemo(() => {
    if (!hzone) return []
    const into = (child) => () => ctx.push(child)
    const list = []
    // Listed only where the system has a share to read from.
    if (hasLibrary) list.push({ title: t('desk.browse.library'), more: true, ok: into({ kind: 'library', title: t('desk.browse.library') }) })
    const radio = services.find((s) => s.id === 254)
    const accounts = services.filter((s) => s.id !== 254)
    const many = new Map()
    for (const s of accounts) many.set(s.id, (many.get(s.id) || 0) + 1)
    list.push(...accounts.map((s) => {
      const title = many.get(s.id) > 1 && s.nickname ? `${s.name} (${s.nickname})` : s.name
      return { title, more: true, ok: into({ kind: 'content', id: `svc:${s.id}:${s.account_id ?? ''}`, title, service: s.id, item: 'root', account: s.account_id ?? '', searchable: ((s.capabilities ?? 0) & 1) === 1 }) }
    }).sort(byTitle))
    list.push({ title: t('desk.browse.playlists'), more: true, ok: into({ kind: 'content', id: 'SQ:', title: t('desk.browse.playlists') }) })
    if (radio) list.push({ title: t('c1.radio'), more: true, ok: into({ kind: 'content', id: 'svc:254:', title: t('c1.radio'), service: 254, item: 'root', account: radio.account_id ?? '', radio: true }) })
    list.push({ title: t('desk.browse.lineIn'), more: true, ok: into({ kind: 'linein', title: t('desk.browse.lineIn') }) })
    list.push({ title: t('c1.clockAlarms'), more: true, ok: into({ kind: 'clock', title: t('c1.clockAlarms') }) })
    list.push({ title: t('c1.systemSettings'), more: true, ok: into({ kind: 'settings', title: t('c1.systemSettings') }) })
    return list
  }, [services, hasLibrary, hzone, t]) // eslint-disable-line react-hooks/exhaustive-deps
  return <ListView node={node} title={t('c1.music')} rows={rows} soft1={{ label: t('c1.viewClock'), run: () => nav.clock(true) }} onBack={() => {}} {...view} />
}

// --- the Music Library's own first list ---------------------------------------------------------
const LIBRARY = [['c1.lib.artists', 'A:ALBUMARTIST'], ['c1.lib.contributing', 'A:ARTIST'], ['c1.lib.albums', 'A:ALBUM'], ['c1.lib.composers', 'A:COMPOSER'], ['c1.lib.genres', 'A:GENRE'],
                 ['c1.lib.tracks', 'A:TRACKS'], ['c1.lib.imported', 'A:PLAYLISTS'], ['c1.search', 'search'], ['c1.lib.folders', 'S:']]
function LibraryNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t } = ctx
  // Contributing Artists is listed only where the library is set to show it (the controller's
  // showContributing; Sonora keeps that preference for every theme).
  const contributing = readLibraryPrefs().contributing
  const rows = LIBRARY.filter(([, id]) => id !== 'A:ARTIST' || contributing).map(([key, id]) => ({
    title: t(key), more: true,
    ok: () => ctx.push(id === 'search'
      ? { kind: 'searchTypes', title: t('c1.search'), types: LIBRARY.filter(([, at]) => ['A:ALBUMARTIST', 'A:ALBUM', 'A:COMPOSER', 'A:TRACKS'].includes(at)).map(([k, at]) => ({ id: at, title: t(k) })) }
      : { kind: 'content', id, title: t(key) }),
  }))
  return <ListView node={node} title={node.title} rows={rows} {...view} />
}

// --- what a row of music can do -----------------------------------------------------------------
const STREAM = /^(x-rincon-stream|x-sonos-htastream|x-sonosapi-stream|x-sonosapi-radio|x-sonosapi-hls|x-rincon-mp3radio|aac):/

/** Plays or queues, with the controller's words while it does and after. `how` is 'now', 'next',
 *  'add', or 'replace'. */
export async function playWith(ctx, item, how, service = null) {
  const { t, actions, coordinator } = ctx
  if (!coordinator || !item?.uri) return false
  const wording = /^(x-sonosapi-stream|x-rincon-mp3radio|aac):/.test(item.uri) ? t('c1.connectingRadio') : STREAM.test(item.uri) ? t('c1.starting') : t('c1.addingTracks')
  // To "This browser", by way of the speaker the listing was read through, whose service login
  // resolves what it plays.
  const done = await busy(wording, playItems(actions, [item], how, { hzone: coordinator.uuid, service, from: coordinator.local ? ctx.hzone : '' }))
  if (!done) return false
  if (how === 'now' || how === 'replace') nav.nowPlaying()
  else msg(t('c1.tracksAdded', { count: item.count || 1 }), { ms: 1000 })
  return true
}

/** OK on something that can be queued: the menu, or straight to it, as Controller Settings says. */
export async function okOn(ctx, item, service, prefs) {
  const { t, coordinator } = ctx
  if (prefs.okButton === 'now') { playWith(ctx, item, 'now', service); return }
  if (prefs.okButton === 'end') { playWith(ctx, item, 'add', service); return }
  const onQueue = (coordinator?.transport?.source || 'queue') === 'queue'
  const choices = onQueue ? [['now', 'c1.playNow'], ['next', 'c1.playNext'], ['add', 'c1.addToEnd'], ['replace', 'c1.replaceQueue']]
    : [['now', 'c1.playNow'], ['add', 'c1.addToEnd'], ['replace', 'c1.replaceQueue']]
  // The menu opens on whatever was chosen from it last.
  const last = Math.max(0, choices.findIndex(([how]) => how === prefs.okLast))
  const pick = await menu({ rows: choices.map(([, key]) => t(key)), initial: last })
  if (pick == null) return
  writePref('okLast', choices[pick][0])
  playWith(ctx, item, choices[pick][0], service)
}

// --- a list the speakers or a service fill --------------------------------------------------------
function ContentNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t, hzone, actions } = ctx
  const prefs = usePrefs()
  const [version, setVersion] = useState(0)
  const browse = useMemo(() => ({ ...node, hzone }), [node, hzone])
  const page = useBrowsePage(browse, node.account || '', version)
  const picking = ctx.alarmPick
  // The top of Radio: the household's own favorites and its local radio, then the service's lists.
  const radioRoot = Boolean(node.radio && node.item === 'root')
  const location = useRadioLocation(radioRoot ? hzone : '')
  const rows = useMemo(() => {
    const items = page.items || []
    const { fromTrack } = albumPlayback({
      actions, activeZone: ctx.coordinator, items, offset: page.offset,
      node: { ...browse, kind: node.contentKind }, onPlayed: () => nav.nowPlaying(),
    })
    const list = items.map((item) => {
      // A station or program a service files as a list is played, not opened, as every theme does.
      const container = Boolean(item.is_container) && !isPlayableLeaf(item)
      const station = !container && item.uri && !isQueueable(item)
      const playable = Boolean(item.uri)
      const row = { title: item.title || '', item, kind: container ? '' : item.available === false ? 'noplay' : 'track', more: container }
      if (!container && (item.artist || item.album)) row.info = { art: item.art || '', artist: item.artist || '', album: item.album || '' }
      if (picking) {
        // Choosing an alarm's music: a row that could be played is the choice, and nothing plays.
        if (playable && (picking.depth === 'any' || !container || picking.leaves)) row.ok = () => picking.choose(item)
        else if (container) row.ok = () => ctx.push({ kind: 'content', id: item.id, title: item.title, service: node.service, item: item.id, account: node.account })
        return row
      }
      const start = !container && ctx.coordinator && fromTrack(item)
      if (container) {
        row.ok = () => ctx.push({ kind: 'content', id: item.id, title: item.title, service: node.service, item: item.id, account: node.account, contentKind: item.item_type || item.kind, uri: item.uri, metadata: item.metadata || '', radio: node.radio, playlist: node.id === 'SQ:' })
      } else if (station) {
        row.ok = () => playWith(ctx, item, 'now', node.service)
      } else if (playable) {
        row.ok = start && prefs.okButton === 'now' ? start : () => okOn(ctx, item, node.service, prefs)
      }
      if (playable) {
        row.play = start || (() => playWith(ctx, item, 'now', node.service))
        if (isQueueable(item)) row.queue = () => playWith(ctx, item, 'add', node.service)
      }
      return row
    })
    // A list of tracks leads with a row that stands for all of them.
    if (!picking && node.uri && isQueueable(node) && items.length > 1 && !items[0].is_container) {
      const whole = { uri: node.uri, metadata: node.metadata, title: node.title, count: page.total || items.length }
      list.unshift({ title: t('c1.allTracks'), kind: 'all', ok: () => okOn(ctx, whole, node.service, prefs), play: () => playWith(ctx, whole, 'now', node.service), queue: () => playWith(ctx, whole, 'add', node.service) })
    }
    if (node.searchable && node.item === 'root' && !picking) list.push({ title: t('c1.search'), more: true, ok: () => openServiceSearch(ctx, node) })
    if (node.pickCity) {
      // Setting the local radio location: a place opens onto the places in it, and a place whose
      // lists hold stations rather than places is the one chosen.
      return items.filter((item) => item.is_container).map((item) => ({ title: item.title || '', more: true, ok: () => pickPlace(ctx, node, item) }))
    }
    if (radioRoot) {
      const local = location.node
        ? { title: t('desk.radio.localRadioIn', { city: location.city || '' }), more: true, localRadio: true,
            ok: () => ctx.push({ kind: 'content', id: `svc:254:${location.node}`, title: t('desk.radio.localRadioIn', { city: location.city || '' }), service: 254, item: location.node, account: node.account, radio: true }) }
        : { title: t('desk.radio.localRadio'), more: true, localRadio: true, ok: () => setRadioLocation(ctx, node) }
      list.unshift(
        { title: t('desk.radio.myStations'), more: true, ok: () => ctx.push({ kind: 'content', id: 'R:0/0', title: t('desk.radio.myStations'), item: 'R:0/0', radio: true }) },
        { title: t('desk.radio.myShows'), more: true, ok: () => ctx.push({ kind: 'content', id: 'R:0/1', title: t('desk.radio.myShows'), item: 'R:0/1', radio: true }) },
        local,
      )
    }
    return list
  }, [page.items, page.total, page.offset, node, hzone, ctx.coordinator?.uuid, prefs.okButton, prefs.okLast, picking, location.node, location.city]) // eslint-disable-line react-hooks/exhaustive-deps

  // Power Scroll: a letter, and the list goes to the first row under it.
  const [want, setWant] = useState(-1)
  useEffect(() => {
    if (want < 0) return
    if (want < rows.length || page.done) { node.moveTo?.(Math.min(want, rows.length - 1), true); setWant(-1) } else page.more()
  }, [want, rows.length, page.done]) // eslint-disable-line react-hooks/exhaustive-deps
  const total = page.total || rows.length
  const powerScroll = async () => {
    const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
    const first = (rows[node.sel]?.title || 'A').replace(/^(the|a|an)\s+/i, '').charAt(0).toUpperCase()
    const pick = await scrollMenu({ rows: letters, initial: Math.max(0, letters.indexOf(first)), softKey: 1 })
    if (pick == null) return
    const letter = letters[pick]
    let found = null
    try {
      const r = node.service ? await api.serviceLetters(node.service, { zone: hzone, item: node.item, account: node.account || '' }) : await api.libraryLetters(node.id, { zone: hzone })
      const hit = (r?.letters || []).filter((l) => String(l.letter).toUpperCase() >= letter).sort((a, b) => a.index - b.index)[0]
      if (hit) found = hit.index
    } catch { /* fall back to the rows themselves */ }
    if (found == null) {
      const at = rows.findIndex((r) => (r.title || '').replace(/^(the|a|an)\s+/i, '').toUpperCase() >= letter)
      found = at < 0 ? total - 1 : at
    } else if (rows[0]?.kind === 'all') found += 1
    setWant(found)
  }

  let soft1 = total > 20 && !node.radio ? { label: t('c1.powerScroll'), run: powerScroll } : null
  let soft2 = null
  if (node.id === 'SQ:' && rows.length && !picking) {
    soft1 = (row) => ({ label: t('c1.renameDelete'), run: () => renameOrDelete(ctx, row?.item, () => setVersion((v) => v + 1)) })
  }
  if (node.radio && !picking) {
    const fav = /^R:0\//.test(String(node.item))
    soft1 = (row) => {
      const station = row?.item && isPlayableLeaf(row.item)
      if (fav && rows.length) return { label: t('c1.delete'), run: () => deleteStation(ctx, row?.item, () => setVersion((v) => v + 1)) }
      if (station) return { label: t('c1.addToFavorites'), run: () => addStation(ctx, row.item) }
      return null
    }
    // On the Local Radio row, the second key sets where that is.
    if (radioRoot) soft2 = (row) => (row?.localRadio ? { label: t('desk.radio.changeLocation'), run: () => setRadioLocation(ctx, node) } : null)
  }
  if (node.pickCity) { soft1 = null; soft2 = { label: '', run: null } }
  if (picking) soft2 = { label: '', run: null }
  const title = picking && node.title ? t('c1.alarmHdr', { name: node.title }).slice(0, 30) : node.title
  const empty = page.error || (page.needsLink ? t('c1.needsLink') : node.empty || t('c1.noSelections'))
  return (
    <ListView node={node} title={title} rows={rows} total={total} loading={page.loading} empty={empty} soft1={soft1} soft2={soft2}
              soft3={picking ? picking.soft3 : node.pickCity ? null : undefined} hideQueue={Boolean(picking || node.pickCity)} more={page.done ? null : page.more} {...view} />
  )
}

async function renameOrDelete(ctx, item, refresh) {
  const { t, actions, hzone } = ctx
  if (!item) return
  const pick = await menu({ rows: [t('c1.renamePlaylist'), t('c1.deletePlaylist')], softKey: 1 })
  if (pick === 0) {
    const name = await keyboard({ prompt: t('c1.playlistNamePrompt'), initial: item.title, max: 60, words: kbWords(t) })
    if (!name || name.trim() === item.title) return
    // A name another playlist already has: replace that one, or keep both and do nothing.
    let others = []
    try { others = ((await api.browse('SQ:', { zone: hzone, count: 500 })).items || []).filter((p) => p.id !== item.id) } catch { others = [] }
    const same = others.find((p) => p.title === name.trim())
    if (same) {
      const over = await menu({ prompt: t('c1.playlistExists', { name: name.trim() }), rows: [t('c1.yes'), t('c1.no')], initial: 1 })
      if (over !== 0) return
      if (!(await actions.removePlaylist(hzone, same.id))) return
    }
    if (await actions.renamePlaylist(hzone, item.id, item.title, name.trim())) { msg(t('c1.playlistRenamed', { name: name.trim() }), { ms: 2000 }); refresh() }
  }
  if (pick === 1) {
    const sure = await menu({ prompt: t('c1.confirmDeletePlaylist', { name: item.title }), rows: [t('c1.yes'), t('c1.no')] })
    if (sure !== 0) return
    if (await actions.removePlaylist(hzone, item.id)) { msg(t('c1.playlistDeleted'), { ms: 2000 }); refresh() }
  }
}
// --- local radio --------------------------------------------------------------------------------
const LOCATION_EVENT = 'sonora:c1radiolocation'
function useRadioLocation(hzone) {
  const [location, setLocation] = useState({ node: '', city: '' })
  const [epoch, setEpoch] = useState(0)
  useEffect(() => { const on = () => setEpoch((v) => v + 1); window.addEventListener(LOCATION_EVENT, on); return () => window.removeEventListener(LOCATION_EVENT, on) }, [])
  useEffect(() => {
    if (!hzone) return undefined
    let live = true
    api.radioLocation(hzone).then((r) => { if (live) setLocation({ node: r?.node || '', city: r?.city || '' }) }).catch(() => {})
    return () => { live = false }
  }, [hzone, epoch])
  return location
}
/** Change Location, or OK on Local Radio before one is set: by ZIP Code or from a list of cities
 *  where the household reads American English, else from the cities straight away. */
async function setRadioLocation(ctx, radioNode) {
  const { t, common } = ctx
  let how = 1
  if ((common.language || '') === 'en-US') {
    how = await menu({ prompt: t('c1.zipCityPrompt'), rows: [t('desk.radio.enterZip'), t('desk.radio.pickCity')] })
    if (how == null) return
  }
  if (how === 0) {
    const zip = await keyboard({ prompt: t('c1.enterPostal'), max: 10, words: kbWords(t) })
    if (!zip) return
    const place = zip.replace(/\s+/g, '')
    let city = ''
    try { const found = await api.serviceItem(254, `z${place}`, ctx.hzone); city = String(found?.title || '').split(',')[0].trim() } catch { city = '' }
    const done = await ctx.actions.setRadioLocation(ctx.hzone, `z${place}`, city)
    if (done) { window.dispatchEvent(new Event(LOCATION_EVENT)); msg(t('desk.radio.locationSet', { city: done.city || city || place }), { ms: 2000 }) }
    return
  }
  ctx.push({ kind: 'content', id: 'svc:254:r0', title: t('c1.setLocationHdr'), service: 254, item: 'r0', account: radioNode.account, pickCity: true, home: radioNode.key })
}
async function pickPlace(ctx, node, item) {
  const { t, hzone, actions } = ctx
  let first = null
  try { first = ((await api.browseService(254, { zone: hzone, item: item.id, count: 1, account: node.account || '' })).items || [])[0] || null } catch { first = null }
  if (first?.is_container) { ctx.push({ ...node, id: `svc:254:${item.id}`, title: t('c1.setLocationHdr'), item: item.id }); return }
  const done = await actions.setRadioLocation(hzone, item.id, item.title)
  if (!done) return
  window.dispatchEvent(new Event(LOCATION_EVENT))
  msg(t('desk.radio.locationSet', { city: done.city || item.title }), { ms: 2000 })
  ctx.popToKey(node.home)
}

async function addStation(ctx, item) {
  const { t, actions, hzone } = ctx
  const done = await actions.addRadioStation(hzone, item.uri, item.title)
  msg(done ? t('c1.stationAdded') : t('c1.genericError'), { ms: 2000 })
}
async function deleteStation(ctx, item, refresh) {
  const { t, actions, hzone } = ctx
  if (!item) return
  const sure = await menu({ prompt: t('c1.confirmDeleteFavorite', { name: item.title }), rows: [t('c1.yes'), t('c1.no')] })
  if (sure !== 0) return
  if (await actions.removeRadioStation(hzone, item.id)) { msg(t('c1.stationDeleted'), { ms: 2000 }); refresh() }
}

// --- search ------------------------------------------------------------------------------------
async function openServiceSearch(ctx, node) {
  const { t, hzone } = ctx
  let types = []
  try { types = ((await busy(t('c1.loading'), api.searchService(node.service, { zone: hzone, term: '', account: node.account || '' }))).available || []).filter((c) => c.id !== 'all') } catch { types = [] }
  // Each category once, and named: one the service leaves untitled takes Sonora's word for it.
  const seen = new Set()
  types = types.filter((c) => c.id && !seen.has(c.id) && seen.add(c.id)).map((c) => {
    if (c.title) return c
    const key = `search.category.${c.id.toLowerCase()}`
    return { ...c, title: t(key) !== key ? t(key) : c.id }
  })
  if (!types.length) { msg(t('c1.noSelections')); return }
  ctx.push({ kind: 'searchTypes', title: t('c1.search'), types, service: node.service, account: node.account })
}
function SearchTypesNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t } = ctx
  const ask = async (type, initial = '') => {
    const term = await keyboard({ prompt: t('c1.searchHdr', { what: type.title }), initial: initial || node.terms?.[type.id] || '', max: 100, words: { ...kbWords(t), accept: t('c1.search') } })
    if (!term) return
    node.terms = { ...(node.terms || {}), [type.id]: term }
    ctx.push({ kind: 'results', title: t('c1.resultHdr', { what: type.title }), type, term, service: node.service, account: node.account, again: () => { ctx.pop(); ask(type, term) } })
  }
  const rows = node.types.map((type) => ({ title: type.title, more: true, ok: () => ask(type) }))
  return <ListView node={node} title={node.title} rows={rows} {...view} />
}
function ResultsNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t, hzone } = ctx
  const prefs = usePrefs()
  const [state, setState] = useState({ items: null, error: '' })
  useEffect(() => {
    let live = true
    const read = node.service
      ? api.searchService(node.service, { zone: hzone, term: node.term, account: node.account || '', category: node.type.id, count: 50 }).then((r) => (r.categories || []).flatMap((c) => c.items || []))
      : api.browse(`${node.type.id}:${node.term}`, { zone: hzone, count: 100 }).then((r) => r.items || [])
    read.then((items) => { if (live) setState({ items, error: '' }) }).catch((exc) => { if (live) setState({ items: [], error: exc?.message || '' }) })
    return () => { live = false }
  }, [node, hzone])
  const rows = (state.items || []).map((item) => {
    const container = Boolean(item.is_container) && !isPlayableLeaf(item)
    const title = item.artist && !container ? `${item.title} - ${item.artist}` : item.title
    const row = { title, kind: container ? '' : 'track', more: container, halves: item.artist && !container ? [item.title, item.artist] : null }
    if (container) row.ok = () => ctx.push({ kind: 'content', id: item.id, title: item.title, service: node.service, item: item.id, account: node.account, contentKind: item.item_type || item.kind, uri: item.uri, metadata: item.metadata || '' })
    else if (item.uri) row.ok = () => okOn(ctx, item, node.service, prefs)
    if (item.uri) { row.play = () => playWith(ctx, item, 'now', node.service); if (isQueueable(item)) row.queue = () => playWith(ctx, item, 'add', node.service) }
    return row
  })
  // Back from the results is back to the keyboard, with what was typed still there.
  return <ListView node={node} title={node.title} rows={rows} loading={state.items === null} empty={state.error || t('c1.noResults')} onBack={node.again} {...view} />
}

// --- line-in -----------------------------------------------------------------------------------
function LineInNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t, zones, household } = ctx
  const rows = (household?.zone_uuids || []).map((u) => zones[u]).filter((z) => z && z.supports_line_in && z.line_in_connected !== false)
    .map((z) => {
      const item = { uri: `x-rincon-stream:${z.uuid}`, metadata: '', title: z.line_in_name || t('desk.browse.lineIn') }
      return { title: `${z.line_in_name || t('desk.browse.lineIn')}: ${z.name}`, ok: () => playWith(ctx, item, 'now'), play: () => playWith(ctx, item, 'now') }
    }).sort(byTitle)
  return <ListView node={node} title={node.title} rows={rows} empty={t('c1.noSelections')} {...view} />
}

const NODES = { root: RootNode, library: LibraryNode, content: ContentNode, searchTypes: SearchTypesNode, results: ResultsNode, linein: LineInNode, ...CLOCK_NODES, ...SETTINGS_NODES }

// --- the stack of lists --------------------------------------------------------------------------
let nodeKeys = 1
function Browse({ common, active }) {
  const { zones, households, actions, coordinator, t, rootEpoch, servicesEpoch } = common
  const [stack, setStack] = useState(() => [{ kind: 'root', key: 0 }])
  const [motion, setMotion] = useState(null)
  const timer = useRef(null)
  // "This browser" is of no system: its music is browsed through a speaker of the first.
  const household = coordinator?.local ? households[0] || null : coordinator ? householdOf(households, coordinator.uuid) : null
  const browseZone = coordinator?.local ? (household?.zone_uuids || []).map((u) => zones[u]).find(Boolean) || null : coordinator
  const { byHousehold } = useServices(servicesEpoch)
  const { libraryEpoch } = useSystem()
  const library = useLibraryPresence(households, libraryEpoch)
  // The count under the lists is the queue's own length, not the transport's
  // track count: on a station the transport reports one track whatever the
  // queue holds.
  const queueLength = useQueueLength(coordinator)
  // `dir` null is the controller's jump with no move at all, as into System Settings.
  const go = (next, dir) => {
    clearTimeout(timer.current)
    setStack(next)
    if (!dir) { setMotion(null); return }
    setMotion({ from: stack[stack.length - 1], dir })
    timer.current = setTimeout(() => setMotion(null), 583)
  }
  // The soft-key names go as the old list leaves and come back when the new one is in place.
  useHideSoft(Boolean(motion))
  // The music key from the Rooms menu, or from Now Playing, starts the menu again at its top.
  const seen = useRef(rootEpoch)
  useEffect(() => { if (seen.current !== rootEpoch) { seen.current = rootEpoch; clearTimeout(timer.current); setMotion(null); setStack([{ kind: 'root', key: 0 }]) } }, [rootEpoch])
  useEffect(() => () => clearTimeout(timer.current), [])
  const top = stack[stack.length - 1]
  const ctx = useMemo(() => ({
    t, zones, households, household, actions, coordinator, hzone: browseZone?.uuid || '',
    services: (household && byHousehold[household.id]) || [], hasLibrary: household ? library.has[household.id] !== false : false, indexing: household ? Boolean(library.indexing[household.id]) : false,
    words: { addToQueue: t('c1.addToQueue'), inQueue: t('c1.inQueue'), indexing: t('c1.indexing') },
    queueLength,
    viewQueue: { label: t('c1.viewQueue'), run: () => nav.slide('queue') },
    // A list opened while an alarm's music is being chosen is part of that choosing.
    push: (node) => go([...stack, { ...node, key: nodeKeys++, pick: node.pick ?? top.pick }], node.kind === 'settings' ? null : 'right'),
    pop: () => { if (stack.length > 1) go(stack.slice(0, -1), 'left') },
    popTo: (kind) => { const at = stack.map((n) => n.kind).lastIndexOf(kind); if (at >= 0 && at < stack.length - 1) go(stack.slice(0, at + 1), 'left') },
    popToKey: (key) => { const at = stack.findIndex((n) => n.key === key); if (at >= 0 && at < stack.length - 1) go(stack.slice(0, at + 1), 'left') },
    // Back past a node, not to it: a saved alarm closes its editor as well as
    // whatever was opened under it.
    popBefore: (key) => { const at = stack.findIndex((n) => n.key === key); if (at > 0) go(stack.slice(0, at), 'left') },
    // What is asked before the controller leaves the lists: the alarm being edited, if one is.
    guard: stack.some((n) => n.kind === 'alarm'),
    leave: (then) => { const editor = [...stack].reverse().find((n) => n.kind === 'alarm'); if (editor?.guard) editor.guard(then); else then() },
    alarmPick: top.pick || null,
    common,
  }), [stack, t, zones, households, household, actions, coordinator, byHousehold, library, queueLength, common]) // eslint-disable-line react-hooks/exhaustive-deps
  const Top = NODES[top.kind] || RootNode
  const From = motion ? NODES[motion.from.kind] || RootNode : null
  return (
    <BrowseContext.Provider value={ctx}>
      {/* The list being left keeps its key, so it is the same list sliding away, with what it
          had loaded, rather than a new one that starts empty and fills in mid-slide. */}
      {From && motion.from.key !== top.key && <From key={motion.from.key} node={motion.from} active={false} motion={`out-${motion.dir}`} />}
      <Top key={top.key} node={top} active={active} motion={motion ? `in-${motion.dir}` : ''} />
    </BrowseContext.Provider>
  )
}

// --- the panel -----------------------------------------------------------------------------------
export default function MusicPanel(props) {
  const { zones, activeGroup, coordinator, bars, t, shown, where } = props
  const i18n = useI18n()
  // Rising, up, falling, or gone (styles: the two stages each way, 917 and 833 ms).
  const [phase, setPhase] = useState(shown ? 'up' : 'gone')
  const wasShown = useRef(shown)
  useEffect(() => {
    if (wasShown.current === shown) return undefined
    wasShown.current = shown
    setPhase(shown ? 'in' : 'out')
    const timer = setTimeout(() => setPhase(shown ? 'up' : 'gone'), shown ? 917 : 833)
    return () => clearTimeout(timer)
  }, [shown])
  const now = shown ? (phase === 'gone' || phase === 'out' ? 'in' : phase) : (phase === 'up' || phase === 'in' ? 'out' : phase)
  // The lists and Now Playing change places with a slide, when the panel is already up: to
  // Now Playing the lists leave to the left, and back the other way.
  const content = where.content
  // Worked out as the change is drawn, not after it, so the soft-key names are told to go before
  // the screen coming in has named its own.
  const [track, setTrack] = useState({ content, up: shown, swap: null })
  if (track.content !== content || track.up !== shown) {
    setTrack({ content, up: shown, swap: track.content !== content && track.up && shown ? { from: track.content } : null })
  }
  const swap = track.swap
  useEffect(() => {
    if (!swap) return undefined
    const timer = setTimeout(() => setTrack((now) => (now.swap === swap ? { ...now, swap: null } : now)), 583)
    return () => clearTimeout(timer)
  }, [swap])
  useHideSoft(Boolean(swap))
  const rooms = (activeGroup?.members || []).map((u) => zones[u]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  const common = { ...props, rootEpoch: where.root, language: i18n.language }
  if (now === 'gone') return null
  const leaving = swap && swap.from !== content ? swap.from : ''
  return (
    <div className={`c1-music is-${now}`}>
      <div className="c1-roombar">
        {rooms.slice(0, 3).map((z) => (
          <span key={z.uuid} className="c1-roombar-room"><RoomMark uri={z.room_icon} width={28} /><span>{z.name}</span></span>
        ))}
        {rooms.length > 3 && <span className="c1-roombar-more">{`[+${rooms.length - 3}]`}</span>}
        <Status bars={bars} />
      </div>
      <div className="c1-sheet">
        <div className="c1-holder">
          <div className={`c1-swap${leaving === 'browse' ? ' is-out-right' : swap && content === 'browse' ? ' is-in-left' : ''}`} hidden={content !== 'browse' && leaving !== 'browse'}>
            <Browse common={common} active={shown && content === 'browse' && !where.slide} />
          </div>
          {(content === 'np' || leaving === 'np') && coordinator && (
            <NowPlaying {...props} active={shown && content === 'np' && !where.slide} motion={leaving === 'np' ? 'out-left' : swap ? 'in-right' : ''} />
          )}
        </div>
      </div>
      {where.slide === 'queue' && coordinator && <QueuePanel {...props} onClosed={() => nav.slide('')} />}
    </div>
  )
}
