import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { searchLibrary } from '../../frontend/src/lib/librarySearch.js'
import { sameSearch, localCategories, localAnswer, serviceAnswer, libraryAnswer } from '../../frontend/src/lib/searchChips.js'
import { albumPlayback } from '../../frontend/src/lib/albumPlayback.js'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { api } from '../../frontend/src/lib/api.js'
import { useKeptScroll } from '../../frontend/src/lib/keptScroll.js'
import { isPlayableLeaf } from '../../frontend/src/lib/items.js'
import { playTarget, isBrowserRoom } from '../../frontend/src/lib/browserRoom.js'
import { readLibraryPrefs, libraryRows } from '../../frontend/src/lib/libraryPrefs.js'
import Art from '../../frontend/src/components/Art.jsx'
import MoreRows from '../../frontend/src/components/MoreRows.jsx'
import { useRowWindow, RowGap } from '../../frontend/src/components/RowWindow.jsx'
import { useLetterIndex, useLetterDrag, useKeepPlace, useRailHeight, fitLetters, letterOf, LETTERS } from '../../frontend/src/lib/letterIndex.js'
import { onFastTurn } from './focus.js'
import * as G from './glyphs.jsx'
import { pt, viewW, viewH } from './layout.js'
import Keyboard from './Keyboard.jsx'
import { IconBtn, Menu, MenuItem, Confirm, ChoiceBox, Busy, Window, WindowBar, Row, SvcImg, cx } from './kit.jsx'
import { ServiceRows } from './Setup.jsx'
import { useBrowsePage, useSources, searchScopesOf, playItems, isQueueable, genericArt, describeFavorite, serviceLabelFor,
         householdOf, useSpeakerUpdates, favoriteTarget } from './house.js'
import { updateTitle } from '../../frontend/src/lib/version.js'
import SpeakerUpdateNotice from '../../frontend/src/components/SpeakerUpdateNotice.jsx'

// The Library: every source of music the systems hold.
//
// At its root it is the Music menu, a list on the lens: the sources of the
// room in hand's system (Sonos Favorites, the Music Library, the services,
// Sonos Playlists, Line-In), then whatever the shell adds. A source opens into
// a list of its own, and the case's Back key steps back up the path. The whole
// of an album or a playlist is its first row. Search puts what is typed at the
// left and the keyboard across the foot of the screen, and searches whichever
// service its scope names.

const ROOT = { root: true, title: '' }
const GLYPHS = { star: G.Star, library: G.Folder, playlist: G.Playlist, tv: G.Tv, linein: G.LineIn, note: G.Note, tunein: G.Radio, plus: G.Plus, update: G.Update }

function categoryLabel(cat, t) {
  if (cat.custom && cat.title) return cat.title
  const key = `search.category.${(cat.id || '').toLowerCase()}`
  const label = t(key)
  return label && label !== key ? label : (cat.title || cat.id || '')
}

export default function Library({ households, zones, systemFilter, activeZone, roomChosen, servicesByHh, servicesRaw, libraryByHh,
                                  accountChoice, pickAccount, request, onMessage, onInfo, onLinkService, onRemoveService, favoritesEpoch,
                                  onFavoritesChanged, servicesVersion, queueEdited, onQueueReplaced, onDepth, onPlayedOnly, extras = [], firsts = [] }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const [stack, setStack] = useState([ROOT])
  const node = stack[stack.length - 1]
  const [menu, setMenu] = useState(null)
  // Edit, on the lists that can be edited: a touch on a row then offers to rename or delete it.
  const [editing, setEditing] = useState(false)
  const [editPick, setEditPick] = useState(null)
  const [deleteAsk, setDeleteAsk] = useState(null)
  const [naming, setNaming] = useState(null)
  const [addTo, setAddTo] = useState(null)
  const [replaceAsk, setReplaceAsk] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const changes = useRef({ waiting: 0, last: Promise.resolve() })
  const top = useRef(null)
  useEffect(() => { setMenu(null); setEditing(false); setEditPick(null) }, [node])
  // A page opened starts at its top; one gone back to opens where it was left.
  useKeptScroll(() => top.current?.closest('.c3-body'), node)
  // The search field is put away until Search is chosen from the Music Menu.
  const [searchOpen, setSearchOpen] = useState(false)
  const [kbOpen, setKbOpen] = useState(true)
  // The Back button on the screen steps back up the path, and first out of a search.
  const leaving = useRef(null)
  useEffect(() => {
    const back = () => { if (leaving.current?.()) return; setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev)) }
    window.addEventListener('sonora:c3back', back)
    return () => window.removeEventListener('sonora:c3back', back)
  }, [])

  const speakerUpdates = useSpeakerUpdates(households)
  const [updateAsk, setUpdateAsk] = useState(null)
  const sections = useSources({ households, systemFilter, zones, activeZone, servicesByHh, libraryByHh, accountChoice, roomChosen, updates: speakerUpdates.updates, t })
  const activeHousehold = activeZone ? householdOf(households, activeZone.uuid)?.id ?? null : null
  const scopes = useMemo(() => {
    const every = searchScopesOf({ households, systemFilter, zones, activeZone, servicesByHh, libraryByHh, t })
    const list = activeHousehold ? every.filter((s) => s.hh === activeHousehold) : every
    return list
  }, [households, systemFilter, zones, activeZone, activeHousehold, servicesByHh, libraryByHh, t])

  const sameService = node.service != null ? (servicesByHh[node.hh] || []).filter((s) => s.id === node.service) : []
  const liveRow = sameService.find((s) => (s.account_id ?? '') === (node.account ?? '')) ?? (!node.account && sameService.length === 1 ? sameService[0] : null)
  const liveAccount = liveRow?.account_id ?? node.account ?? ''
  const page = useBrowsePage(node, liveAccount, servicesVersion + refresh + (node.id === 'FV:2' ? favoritesEpoch : 0))
  const ended = Boolean(page.error && liveRow?.ended && liveRow.on_system)
  useEffect(() => {
    if (node.service == null) return
    const list = servicesByHh[node.hh]
    if (!list || list.some((s) => s.id === node.service)) return
    setStack([ROOT])
  }, [node, servicesByHh])

  // --- search ------------------------------------------------------------
  const [term, setTerm] = useState('')
  const [scope, setScope] = useState(null)
  // Search All Services: every service of the room's system asked at once, as the Sonos web app
  // searches (and Sonofuture beside it). Each answers on its own; a service that found nothing
  // is left out of the results.
  const [everywhere, setEverywhere] = useState(false)
  const everyScope = useMemo(() => scopes.filter((s) => !s.library), [scopes])
  const [pickedCategory, setPickedCategory] = useState('')
  const [search, setSearch] = useState({ term: '', available: [], category: '', categories: [], loading: false, error: '' })
  // What a search can be by (artists, albums, and so on), asked of the source before a word is
  // typed; null while it is being asked.
  const [criteria, setCriteria] = useState(null)
  useEffect(() => {
    if (scopes.length && (!scope || !scopes.some((s) => s.key === scope.key))) setScope(scopes[0])
  }, [scopes]) // eslint-disable-line react-hooks/exhaustive-deps
  const playingSid = activeZone?.transport?.service_id ?? null
  useEffect(() => {
    if (!playingSid) return
    const match = scopes.find((s) => s.id === playingSid && s.hh === activeHousehold) || scopes.find((s) => s.id === playingSid)
    if (match) setScope(match)
  }, [playingSid, activeZone?.uuid]) // eslint-disable-line react-hooks/exhaustive-deps
  // The Music Library is entered the same way, though it is no service.
  const atLibrary = !node.service && node.id === 'A:'
  useEffect(() => {
    if (atLibrary) {
      const match = scopes.find((s) => s.library && s.hh === node.hh)
      if (match) setScope(match)
      return
    }
    if (!node.service) return
    const match = scopes.find((s) => s.id === node.service && String(s.account) === String(node.account ?? '') && s.hh === node.hh) || scopes.find((s) => s.id === node.service)
    if (match) setScope(match)
  }, [node.service, node.account, atLibrary]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const q = term.trim()
    if (everywhere) {
      if (!q) { setSearch({ term: '', available: [], category: '', categories: [], loading: false, error: '' }); return undefined }
      let canceled = false
      setSearch((prev) => ({ ...prev, loading: true, error: '' }))
      const timer = setTimeout(() => {
        const targets = everyScope
        setSearch({ term: q, available: [], category: '', categories: [], sections: [], order: targets.map((x) => x.key), loading: targets.length > 0, error: '' })
        let waiting = targets.length
        for (const target of targets) {
          api.searchService(target.id, { zone: target.hzone, term: q, account: target.account, count: 6 })
            .then((result) => {
              if (canceled) return
              setSearch((prev) => ({ ...prev, sections: [...(prev.sections || []), {
                scope: target, items: interleaveCategories(result.categories || []).slice(0, 5), displayTypes: result.display_types || {} }] }))
            })
            .catch(() => {})
            .finally(() => { waiting -= 1; if (!canceled && waiting <= 0) setSearch((prev) => ({ ...prev, loading: false })) })
        }
      }, 450)
      return () => { canceled = true; clearTimeout(timer) }
    }
    if (!scope || !q) { setSearch({ term: '', available: [], category: '', categories: [], loading: false, error: '' }); return undefined }
    let canceled = false
    // A chip filters what the search already found (lib/searchChips.js).
    const local = sameSearch(search, q, scope) && localCategories(search, scope, pickedCategory)
    if (local) { setSearch((prev) => localAnswer(prev, pickedCategory, local)); return undefined }
    // Another chip picked drops the last answer at once: left in place while
    // the new one loads, a song and its album stood under Albums, unlabeled,
    // and read as one album twice. A changed term keeps it, as typing does.
    setSearch((prev) => ({ ...prev, loading: true, error: '', ...(prev.picked === pickedCategory ? {} : { categories: [] }) }))
    const timer = setTimeout(() => {
      if (scope.library) {
        searchLibrary({ zone: scope.hzone, term: q, picked: pickedCategory, count: 30, t })
          .then((result) => { if (!canceled) setSearch((prev) => libraryAnswer(prev, { q, scope, picked: pickedCategory, result })) })
          .catch((exc) => { if (!canceled) setSearch({ term: q, available: [], category: '', categories: [], loading: false, error: exc?.message || '' }) })
        return
      }
      api.searchService(scope.id, { zone: scope.hzone, term: q, account: scope.account, category: pickedCategory, count: 30 })
        .then((result) => {
          if (canceled) return
          setSearch((prev) => serviceAnswer(prev, { q, scope, picked: pickedCategory, result }))
        })
        .catch((exc) => { if (!canceled) setSearch({ term: q, available: [], category: '', categories: [], loading: false, error: exc?.message || '' }) })
    }, 450)
    return () => { canceled = true; clearTimeout(timer) }
  }, [term, scope, pickedCategory, everywhere]) // eslint-disable-line react-hooks/exhaustive-deps
  // A search is on from the first key typed until the term is cleared.
  const searching = Boolean((scope || everywhere) && term.trim())
  // Search, from a source's own list: first what to search by, then the keyboard.
  const beginSearch = () => {
    setEverywhere(false); setSearchOpen(true); setKbOpen(false); setPickedCategory(''); setTerm(''); setCriteria(null)
    const asked = scope
    const done = (list) => {
      setCriteria(list)
      // A source with nothing to choose between goes straight to the keyboard.
      if (list.length <= 1) { setPickedCategory(list[0]?.id || ''); setKbOpen(true) }
    }
    if (!asked) { done([]); return }
    if (asked.library) {
      api.browse('A:', { zone: asked.hzone, count: 20 })
        .then((r) => done((r.items || []).filter((row) => /^A:(ALBUMARTIST|ARTIST|ALBUM|COMPOSER|GENRE|TRACKS)$/.test(row.id))
          .filter((row, _i, all) => row.id !== 'A:ARTIST' || !all.some((other) => other.id === 'A:ALBUMARTIST'))
          .map((row) => ({ id: row.id, title: libraryRows('A:', [row], libraryPrefs, t)[0]?.title || row.title }))))
        .catch(() => done([]))
      return
    }
    api.searchService(asked.id, { zone: asked.hzone, term: '', account: asked.account })
      .then((r) => { const seen = new Set(); done((r.available || []).filter((cat) => cat.id !== 'all' && !seen.has(cat.id) && seen.add(cat.id))) })
      .catch(() => done([]))
  }
  // Search All Services goes straight to the keyboard: there is no one list of kinds to choose from.
  const beginSearchAll = () => {
    setEverywhere(true); setSearchOpen(true); setKbOpen(true); setPickedCategory(''); setTerm(''); setCriteria([])
  }
  // More from one service: the same words, searched in that service alone.
  const searchOnlyIn = (target) => {
    setEverywhere(false); setScope(target); setPickedCategory(''); setCriteria([])
  }
  const criterion = (criteria || []).find((cat) => cat.id === pickedCategory) || null
  const choosing = searchOpen && !kbOpen && !searching

  // --- requests from the shell ---------------------------------------------
  useEffect(() => {
    if (!request) return
    if (request.kind === 'home' || request.kind === 'root') { setStack([ROOT]); setTerm(''); setSearchOpen(false); setEverywhere(false) }
    else if (request.kind === 'node') { setTerm(''); setStack([ROOT, ...(request.path || []), request.node]) }
    else if (request.kind === 'source') {
      setTerm('')
      const row = sections.flatMap((s) => s.rows).find((r) => r.id === request.id)
      if (row) openRoot(row, true)
    }
  }, [request?.n]) // eslint-disable-line react-hooks/exhaustive-deps

  // --- opening --------------------------------------------------------------
  const push = (next) => setStack((prev) => [...prev, next])
  const openRoot = (item, force = false, event = null) => {
    if (item.disabled && !force) return
    if (item.id === 'update') { setUpdateAsk({ hh: item.hh, update: speakerUpdates.updates[item.hh] }); return }
    if (!item.hzone) return
    if (item.playable) {
      event?.preventDefault?.()
      event?.stopPropagation?.()
      const anchor = event && event.type !== 'contextmenu' ? event.currentTarget : null
      setMenu({ item: { ...item, root: true }, anchor, x: pt(event?.clientX) ?? viewW() / 2, y: pt(event?.clientY) ?? viewH() / 2 })
      return
    }
    setTerm('')
    if (item.id === 'linein') { setStack([ROOT, { id: 'linein', virtual: 'lineIn', title: item.title, glyph: 'linein', hzone: item.hzone, hh: item.hh, gen: item.gen }]); return }
    const title = item.title
    setStack([ROOT, { id: item.id, title, service: item.service, item: 'root', hzone: item.hzone, hh: item.hh, caution: item.caution, gen: item.gen,
                      glyph: item.glyph, icon: item.icon, initials: item.initials, account: item.account, serviceName: item.title }])
  }
  const browseInto = (item, extra = {}) => push({
    id: item.id, title: item.title, service: node.service, item: item.id, hzone: node.hzone, hh: node.hh, account: node.account, gen: node.gen,
    icon: node.icon, glyph: node.glyph, kind: item.item_type || item.kind || (node.id === 'SQ:' ? 'playlist' : undefined), displayType: item.display_type || '', uri: item.uri, metadata: item.metadata || '',
    art: item.art, artist: item.artist, serviceName: node.serviceName, pickCity: node.pickCity, ...extra })
  const open = (item, event) => {
    if (node.root) { openRoot(item, false, event); return }
    if (editing) { setEditPick(item); return }
    if (!node.hzone || item.available === false) return
    if (node.id === 'FV:2' && item.browse_id && item.service_id) {
      const { svc, account, kind } = favoriteTarget((servicesByHh[node.hh] || []).filter((s) => s.id === item.service_id), item,
                                                    accountChoice[`${node.hh}:${item.service_id}`])
      push({ id: `${item.service_id}:${item.browse_id}`, title: item.title, service: item.service_id, item: item.browse_id, hzone: node.hzone, hh: node.hh, gen: node.gen,
             account, icon: svc?.icon || '', kind, uri: item.uri, metadata: item.metadata, art: item.art, serviceName: svc?.name || '' })
      return
    }
    if (isPlayableLeaf(item) || (node.id === 'FV:2' && item.uri)) { openMenu(item, event); return }
    if (node.pickCity && peek[item.id] === 'final') { chooseCity(item); return }
    if (item.is_container) browseInto(item)
  }
  // Picking a city for local radio.
  const [locationEpoch, setLocationEpoch] = useState(0)
  const [radioLocation, setRadioLocation] = useState({ node: '', city: '' })
  // Read from the system whose radio is open, where a city is saved: with every system's sources
  // in the menu that need not be the first.
  const radioHzone = (node.service === 254 && node.hzone) || sections[0]?.hzone || ''
  useEffect(() => {
    if (!radioHzone) return undefined
    let canceled = false
    api.radioLocation(radioHzone).then((r) => { if (!canceled) setRadioLocation(r || { node: '', city: '' }) }).catch(() => {})
    return () => { canceled = true }
  }, [radioHzone, locationEpoch])
  // Each row of the location tree is looked at one level down: more places under it and it
  // opens; stations under it and it is a place to live, chosen on a press; nothing under it and
  // it is not shown.
  const [peek, setPeek] = useState({})
  useEffect(() => {
    if (!node.pickCity || page.loading || !page.items.length) return undefined
    let canceled = false
    page.items.filter((entry) => entry.is_container && !(entry.id in peek)).forEach((entry) => {
      api.browseService(node.service, { zone: node.hzone, item: entry.id, count: 1, account: node.account })
        .then((data) => {
          if (canceled) return
          const first = (data.items ?? [])[0]
          setPeek((prev) => ({ ...prev, [entry.id]: !first ? 'empty' : first.is_container ? 'place' : 'final' }))
        })
        .catch(() => { if (!canceled) setPeek((prev) => ({ ...prev, [entry.id]: 'place' })) })
    })
    return () => { canceled = true }
  }, [node.pickCity, node.item, page.loading, page.items]) // eslint-disable-line react-hooks/exhaustive-deps
  const chooseCity = async (item) => {
    const done = await actions.setRadioLocation(node.hzone, item.id, item.title)
    setLocationEpoch((v) => v + 1)
    onMessage?.(t('desk.radio.locationSet', { city: done?.city || item.title }))
    const home = stack.findIndex((entry) => entry.service === node.service && entry.item === 'root')
    setStack(home >= 0 ? stack.slice(0, home + 1) : stack.slice(0, 1))
  }

  // --- acting ---------------------------------------------------------------
  const openMenu = (item, event, extra = {}) => {
    event?.stopPropagation?.()
    // A "..." button holds the menu under itself, its right edge on the
    // button's; a right-click opens it at the pointer, and a row opened from
    // the keyboard under the row. Anchored to the row from its button, the
    // menu opened at the row's far left, away from what was pressed.
    const target = event?.currentTarget
    const row = target?.closest?.('[data-item]') || null
    const button = target?.matches?.('button') && target !== row && event?.type !== 'contextmenu' ? target : null
    const pointed = Boolean(event?.clientX || event?.clientY)
    setMenu({ item: { ...item, ...extra }, x: pt(event?.clientX), y: pt(event?.clientY),
              anchor: button || (pointed ? null : row), align: button ? 'right' : 'left' })
  }
  const serviceOf = (item) => item.service ?? node.service ?? scope?.id ?? null
  const starting = useRef(new Set())
  const act = async (item, how) => {
    setMenu(null)
    const hzone = item.hzone || node.hzone || scope?.hzone
    if (!hzone) return
    const service = serviceOf(item)
    const serviceName = (servicesByHh[item.hh || node.hh] || []).find((svc) => svc.id === service)?.name || node.serviceName || scope?.name || ''
    // A playlist the service gives no address for the whole of is played by its songs.
    const group = item.songs?.length ? item.songs : [item]
    if (how === 'info') { onInfo?.({ ...item, serviceName, favoriteDescription: describeFavorite(item, serviceName) }, { hzone, serviceName, source: node.id }); return }
    if (how === 'remove') {
      const done = await actions.removeFavorite(hzone, item.id)
      if (done) { setRefresh((v) => v + 1); onFavoritesChanged?.(); onMessage?.(t('desk.favorites.removed', { title: item.title })) }
      return
    }
    if (how === 'removeFromPlaylist') {
      const done = await changePlaylist((rows) => rows.filter((_, i) => i !== item.position - 1),
                                        () => actions.removePlaylistTrack(hzone, item.inPlaylist, item.position))
      if (done) onMessage?.(t('desk.playlists.removedSong', { title: item.title }))
      return
    }
    if (how === 'addToPlaylist') {
      const asPick = (i) => (i.uri ? i : { ...i, uri: i.favorite_uri || '', metadata: i.favorite_metadata || '' })
      setAddTo({ picks: group.map(asPick), source: node.id, hzone })
      return
    }
    if (how === 'deletePlaylist') {
      const done = await actions.removePlaylist(hzone, item.id)
      if (done) { setRefresh((v) => v + 1); onMessage?.(t('desk.playlists.deleted', { title: item.title })) }
      return
    }
    // Content from the other system cannot play in the room in view: its speakers would not know
    // the account.
    const itemHousehold = householdOf(households, hzone)?.id
    if (!activeZone?.local && activeHousehold && itemHousehold && itemHousehold !== activeHousehold) {
      onMessage?.(t('c3.playOtherSystem', { gen: households.find((h) => h.id === itemHousehold)?.generation || '' }))
      return
    }
    // A second press on the same row while its source is still starting is the same
    // request, not another.
    const key = `${hzone}|${how}|${group.map((i) => i.uri || i.id).join(',')}`
    if (starting.current.has(key)) return
    starting.current.add(key)
    try {
      if (how === 'now' || how === 'replace') onQueueReplaced?.()
      const said = t(how === 'now' ? 'c3.playingNow' : how === 'next' ? 'c3.queuedNext' : how === 'replace' ? 'c3.replacedQueue' : 'c3.addedToQueue',
                     { title: group.length > 1 && !item.songs ? t.plural('common.items', group.length) : item.songs ? item.title : group[0].title })
      // Playing is said the moment it is asked for, since a stream can take seconds to start, and
      // taken down if the speakers refuse it. Queueing is said once it is done.
      const early = how === 'now' || how === 'replace'
      const withdraw = early ? onMessage?.(said) : null
      // Something that only plays (a station, a line-in, a book: Play Now is all its menu has)
      // leaves no queue to go on making here, so the screen goes on to Now Playing at once. So
      // does a whole playlist or album set playing: it is a queue already. A single song stays
      // on this page: there may be more to add after it.
      const whole = Boolean(item.is_container) || item.item_type === 'playlist' || /^SQ:\d+/.test(item.id || '')
      if (how === 'now' && (item.root || item.lineIn || whole || !isQueueable(item))) onPlayedOnly?.(stack)
      const done = await playItems(actions, group.filter((i) => i.uri), how,
                                   { hzone: playTarget(activeZone, hzone), service, from: activeZone?.local ? hzone : '' })
      if (!done) withdraw?.()
      else if (!early) onMessage?.(said)
    } finally {
      starting.current.delete(key)
    }
  }
  const { fromTrack } = albumPlayback({
    actions, activeZone, node, items: page.items, offset: page.offset,
    queueEdited, setReplaceAsk, onQueueReplaced,
  })
  const albumItem = () => ({ id: `${node.id}#album`, title: node.title, uri: node.uri, metadata: node.metadata || '', art: node.art, artist: node.artist,
                             is_container: true, item_type: node.kind, hzone: node.hzone, service: node.service,
                             ...(node.uri ? {} : { songs: items.filter((i) => i.uri && isQueueable(i)) }) })

  // --- what to show -----------------------------------------------------------
  const [libraryPrefs, setLibraryPrefs] = useState(readLibraryPrefs)
  useEffect(() => {
    const onPrefs = (event) => setLibraryPrefs(event.detail || readLibraryPrefs())
    window.addEventListener('sonora:libraryprefs', onPrefs)
    return () => window.removeEventListener('sonora:libraryprefs', onPrefs)
  }, [])
  // Nothing of a list is shown before its first rows come: the library's Folders row, added
  // here, stood alone on the screen for a moment while the rest was on its way.
  const items = (page.loading && !page.items.length ? [] : libraryRows(node.id, page.items, libraryPrefs, t)).filter((item) => !(node.pickCity && peek[item.id] === 'empty'))
  const isCollection = (node.kind === 'album' || node.kind === 'playlist') && !page.loading && !page.error && items.length > 0
  // A service's home that arrives as shelves is drawn shelf by shelf, each under its name with
  // View All at its end.
  const shelves = !isCollection ? items.filter((item) => (item.children || []).length > 0) : []
  const loose = shelves.length ? items.filter((item) => !(item.children || []).length) : items
  // The alphabet beside a long list in letter order (letterIndex.js): Plex
  // says where its letters start, the library the same, and any other
  // service's list has its letters read off its rows when they are in order.
  const rowsHolder = useRef(null)
  const listBody = useRef(null)
  const lettered = !node.root && !isCollection && !shelves.length && !node.virtual
  const letterSource = !lettered ? null
    : node.service ? { sid: node.service, item: node.item ?? 'root', account: liveAccount, zone: node.hzone }
      : /^A:./.test(node.id || '') ? { library: node.id, zone: node.hzone } : null
  const rowsOf = React.useCallback(() => rowsHolder.current?.querySelectorAll(':scope > [data-item]'), [])
  // A long list is drawn in part: the rows near the ones on screen.
  const drawn = useRowWindow(rowsHolder, loose.length)
  const scrollToRow = React.useCallback((i) => drawn.scrollTo(i, 'center'), [drawn.scrollTo])
  const letterIndex = useLetterIndex({ rows: lettered ? loose : [], offset: page.offset, total: page.total, more: page.more,
                                       done: page.done, jumpTo: page.jumpTo, source: letterSource, scrollTo: scrollToRow, rowsOf })
  useKeepPlace(listBody, page.offset)
  const addHouseholdId = (() => {
    const visible = sections.map((sec) => sec.household.id)
    if (activeHousehold && visible.includes(activeHousehold)) return activeHousehold
    return visible[0] || null
  })()
  const atRoot = node.root && !searching
  leaving.current = () => {
    if (editing) { setEditing(false); return true }
    // Back from the results the search key showed whole goes back to the keyboard and the words.
    if (searchOpen && !kbOpen && term.trim()) { setKbOpen(true); return true }
    if (searchOpen && kbOpen && (criteria || []).length > 1) { setTerm(''); setKbOpen(false); setPickedCategory(''); return true }
    if (searchOpen || term) { setTerm(''); setSearchOpen(false); setEverywhere(false); return true }
    return false
  }
  // How far in the screen is, for the Back button: the Music Menu is the root.
  useEffect(() => { onDepth?.((searchOpen || searching || editing ? 1 : 0) + stack.length - 1) }, [stack.length, searching, searchOpen, editing]) // eslint-disable-line react-hooks/exhaustive-deps
  const removal = node.id === 'FV:2' ? 'remove' : node.id === 'SQ:' ? 'deletePlaylist' : /^SQ:\d/.test(node.id || '') ? 'removeFromPlaylist' : null
  // Which lists carry Edit: Sonos Favorites, Sonos Playlists and each playlist, and the radio
  // stations and shows that were kept.
  const inPlaylist = /^SQ:\d+$/.test(node.id || '')
  const editable = !searching && !searchOpen && !page.loading && items.length > 0 && (['FV:2', 'SQ:', 'R:0/0', 'R:0/1'].includes(node.id) || inPlaylist)
  // A change to a playlist shows at once, and is made one at a time in the order pressed, since each
  // names its song by its place among the rest. The list is read again once the last is made.
  const changePlaylist = (rows, send) => {
    const all = changes.current
    page.edit(rows)
    all.waiting += 1
    all.last = all.last.then(send).catch(() => false).then((done) => {
      all.waiting -= 1
      if (!all.waiting) setRefresh((v) => v + 1)
      return done
    })
    return all.last
  }
  const movePlaylistRow = async (from, to) => {
    const done = await changePlaylist((rows) => { const next = [...rows]; next.splice(to - 1, 0, ...next.splice(from - 1, 1)); return next },
                                      () => actions.movePlaylistTrack(node.hzone, node.id, from, to))
    if (!done) onMessage?.(t('notice.error.title'))
  }
  const rowExtras = (item, index) => ({
    hzone: node.hzone, hh: node.hh, favorite: node.id === 'FV:2', radio: node.id === 'R:0/0' || node.id === 'R:0/1', playlist: node.id === 'SQ:',
    inPlaylist: /^SQ:\d/.test(node.id) ? node.id : '', position: index + 1,
    serviceLabel: item.service_label || item.service_name || serviceLabelFor(item, servicesByHh[node.hh]),
  })

  const editTitle = t('c3.lib.editTitle', { name: node.title })
  const nameOf = (item) => item?.title || ''
  return (
    <div className={'c3-library'} ref={top} data-c3-page={[stack.map((n) => (n.root ? 'root' : String(n.id ?? n.title))).join('>'), searchOpen ? 'search' : '', editing ? 'edit' : ''].filter(Boolean).join(':')} data-search={(searchOpen && kbOpen) || undefined} data-kb={(searchOpen && kbOpen) || undefined} data-edit={editing || undefined}>
      <header className="c3-header">
        <h1>{everywhere && searchOpen ? t('c3.search.all') : searching && !kbOpen && scope ? t('desk.search.in', { service: scope.name }) : choosing ? t('common.search') : editing ? editTitle : atRoot ? t('desk.browse.music') : node.title}</h1>
      </header>
      {searchOpen && kbOpen && (
        <div className="c3-library-head">
          <div className="c3-prompt" role="search" aria-label={t('common.search')}>
            <span className="c3-prompt-text" data-hint={!term || undefined}>{term || (everywhere ? t('c3.search.all') : criterion ? t('c3.lib.searchFor', { category: categoryLabel(criterion, t) }) : scope ? t('desk.search.in', { service: scope.name }) : t('common.search'))}</span>
            {term && <IconBtn size="s" label={t('common.close')} onClick={() => setTerm('')}><G.Close size={12} /></IconBtn>}
          </div>
        </div>
      )}

      {/* While a search is being typed the controller's keyboard stands under the list. */}
      {searchOpen && kbOpen && (
        <Keyboard value={term} onChange={setTerm} spaceLabel={t('c3.space')} backLabel={t('common.back')} doneLabel={t('common.search')}
                  onBack={() => leaving.current?.()} onDone={() => { if (term.trim()) setKbOpen(false) }} />
      )}
      <div className="c3-library-body" key={`${stack.length}:${node.id}`} data-c3-at={`${stack.length}:${node.id}`} ref={listBody}
           data-letters={(letterIndex.show && !searching && !searchOpen) || undefined}>
        {letterIndex.show && !searching && !searchOpen && <LetterColumn index={letterIndex} label={t('common.jumpToLetter')} loading={t('desk.browse.loading')} />}
        {letterIndex.show && !searching && !searchOpen && <SpinLetters index={letterIndex} />}
        {choosing ? (
          // What to search by, before a word is typed.
          <div className="c3-listing">
            {criteria === null ? <Busy label={t('desk.browse.loading')} />
              : criteria.map((cat) => <Row key={cat.id} title={categoryLabel(cat, t)} trail={<span className="c3-dirtag">›</span>} onClick={() => { setPickedCategory(cat.id); setKbOpen(true) }} />)}
          </div>
        ) : searchOpen && !searching ? null : searching ? (
          <SearchResults search={search} scope={scope} everywhere={everywhere} onOnly={searchOnlyIn} place={criterion ? categoryLabel(criterion, t) : scope?.name || ''}
                         onOpen={(item, from = scope) => {
                           if (isPlayableLeaf(item) || !item.is_container) return
                           setTerm(''); setSearchOpen(false); setEverywhere(false)
                           // The library is no service (its scope carries 0): its result opens
                           // under the library's own page, and neither claims a service id, or
                           // the pane took them for a removed service and went back to the root.
                           setStack([ROOT, from.library
                             ? { id: 'A:', title: from.name, item: 'root', hzone: from.hzone, hh: from.hh, gen: from.gen, glyph: 'library', serviceName: from.name }
                             : { id: `svc:${from.id}`, title: from.name, service: from.id, item: 'root', hzone: from.hzone, hh: from.hh, account: from.account, icon: from.icon, serviceName: from.name, gen: from.gen },
                                     { id: item.id, title: item.title, service: from.library ? undefined : from.id, item: item.id, hzone: from.hzone, hh: from.hh, account: from.account, gen: from.gen, icon: from.icon,
                                       kind: item.item_type, displayType: item.display_type || '', uri: item.uri, metadata: item.metadata, art: item.art, artist: item.artist, serviceName: from.name }])
                         }}
                         onMenu={(item, event, from = scope) => openMenu(item, event, { hzone: from.hzone, service: from.id, hh: from.hh })} />
        ) : node.root ? (
          <Directory sections={sections} everySystem={isBrowserRoom(activeZone?.uuid)} t={t} extras={extras} firsts={firsts} addHouseholdId={addHouseholdId}
                     onSearchAll={everyScope.length ? beginSearchAll : null}
                     onOpen={(row, event) => openRoot(row, false, event)}
                     onAdd={(section) => push({ id: '__addsvc', virtual: 'addServices', title: t('desk.browse.addServices'), glyph: 'plus', hh: section.household.id, hzone: section.hzone, gen: section.household.generation })} />
        ) : node.virtual === 'lineIn' ? (
          <LineInPage node={node} zones={zones} households={households} t={t}
                      onPick={(zone, event) => openMenu({ id: `linein:${zone.uuid}`, title: zone.line_in_name || zone.name, uri: `x-rincon-stream:${zone.uuid}`, metadata: '', lineIn: true }, event, { hzone: zone.uuid })} />
        ) : node.virtual === 'addServices' ? (
          <AddServicesPage node={node} servicesRaw={servicesRaw} t={t} onPick={onLinkService} />
        ) : node.virtual === 'changeLocation' ? (
          <div className="c3-listing">
            <Row title={t('desk.radio.enterZip')} onClick={() => setNaming({ kind: 'zip' })} />
            <Row title={t('desk.radio.pickCity')} trail={<span className="c3-dirtag">›</span>}
                 onClick={() => push({ id: 'r0', item: 'r0', service: node.service, title: t('desk.radio.pickCity'), hzone: node.hzone, hh: node.hh, gen: node.gen, icon: node.icon, pickCity: true, serviceName: node.serviceName })} />
          </div>
        ) : (
          <>
            {/* Search is a row at the head of a source's own list, and searches that source. One that can't be searched has none. */}
            {stack.length === 2 && scope && (node.id === 'A:' || (node.service != null && node.item === 'root' && scopes.some((s) => s.id === node.service))) && !page.loading && !page.needsLink && !ended && !editing && (
              <button type="button" className="c3-row" onClick={beginSearch}>
                <span className="c3-row-text"><span className="c3-row-title">{t('common.search')}</span></span>
                <span className="c3-dirtag">›</span>
              </button>
            )}
            <PageHead node={node} page={page} t={t} isCollection={isCollection && !editing} onMenu={(event) => openMenu(albumItem(), event)} count={items.length} />
            {page.needsLink && (
              <>
                <p className="c3-announce c3-announce-top">{t('desk.browse.needsLink.body', { service: node.serviceName || node.title, gen: node.gen ?? 'S1' })}</p>
                <Row title={t('c3.link.setUp', { service: node.serviceName || node.title })} trail={<span className="c3-dirtag">›</span>}
                     onClick={() => onLinkService?.({ sid: node.service, householdId: node.hh, name: node.serviceName || node.title, account: liveAccount, icon: node.icon })} />
              </>
            )}
            {/* A service that has closed down: what it says, and the way to take it off the system. */}
            {ended ? (
              <>
                <p className="c3-announce c3-announce-top">{page.error}</p>
                <Row title={t('services.removeFromSonos')} trail={<span className="c3-dirtag">›</span>} onClick={() => onRemoveService?.({ service: liveRow, zone: node.hzone, hh: node.hh })} />
              </>
            ) : page.error && <p className="c3-error">{page.error}</p>}
            {page.loading && <Busy label={t('desk.browse.loading')} />}
            {!page.loading && !page.error && !page.needsLink && items.length === 0 && node.service !== 254 && <p className="c3-announce">{t('desk.browse.noSelections')}</p>}
            {/* Radio's own rows lead its list: the stations and shows kept, and the radio nearby. */}
            {node.service === 254 && node.item === 'root' && !page.loading && (
              <div className="c3-listing">
                {[['R:0/0', t('desk.radio.myStations'), false],
                  ['R:0/1', t('desk.radio.myShows'), false],
                  [radioLocation.node || 'local', radioLocation.city ? t('desk.radio.localRadioIn', { city: radioLocation.city }) : t('desk.radio.localRadio'), true]].map(([id, title, viaService]) => (
                  <Row key={id} title={title} trail={<span className="c3-dirtag">›</span>}
                       onClick={() => push(viaService
                         ? { id, title, item: id, service: node.service, hzone: node.hzone, hh: node.hh, gen: node.gen, icon: node.icon, serviceName: node.serviceName, localRadio: true }
                         : { id, title, item: 'root', hzone: node.hzone, hh: node.hh, gen: node.gen, icon: node.icon, glyph: 'tunein' })} />
                ))}
              </div>
            )}
            {node.localRadio && !page.loading && (
              <Row title={t('desk.radio.changeLocation')} trail={<span className="c3-dirtag">›</span>}
                   onClick={() => push({ id: '__changeloc', virtual: 'changeLocation', title: t('desk.radio.changeLocation'), service: node.service, hzone: node.hzone, hh: node.hh, gen: node.gen, icon: node.icon, serviceName: node.serviceName })} />
            )}
            {/* A service's shelves are rows here, as every list on this screen is: a shelf that can
                be opened is one row that leads into it, and one that cannot lists what it holds. */}
            {shelves.map((shelf, si) => (shelf.id ? (
              <button key={`${shelf.id}-${si}`} type="button" className="c3-row" onClick={() => browseInto(shelf, { preset: shelf.children })}>
                <span className="c3-row-art"><RowPicture item={shelf} node={node} /></span>
                <span className="c3-row-text"><span className="c3-row-title">{shelf.title}</span></span>
                <span className="c3-dirtag">›</span>
              </button>
            ) : (
              <div key={`shelf-${si}`} className="c3-listing">
                {shelf.children.map((item, index) => (
                  <ItemRow key={`${item.id}-${index}`} item={item} node={node} t={t} displayTypes={page.displayTypes}
                           onOpen={(event) => open({ ...item, ...rowExtras(item, index) }, event)} />
                ))}
              </div>
            )))}
            {/* A jump started the list part way down: the rows above it
                come as the reader scrolls back up. */}
            {page.offset > 0 && <MoreRows onMore={page.earlier} count={page.items.length} />}
            {shelves.length > 0 && loose.length === 0 ? null : editing && inPlaylist ? (
              <EditRows items={loose} t={t} onRemove={(item, index) => act({ ...item, ...rowExtras(item, index) }, 'removeFromPlaylist')} onMove={movePlaylistRow} />
            ) : (
              <div className="c3-listing" ref={rowsHolder}>
                <RowGap lead height={drawn.lead} rows={drawn.from} />
                {loose.slice(drawn.from, drawn.to).map((item, at) => { const index = drawn.from + at; return (
                  <ItemRow key={`${item.id}-${index}`} item={item} node={node} t={t} displayTypes={page.displayTypes}
                           place={node.pickCity && peek[item.id] === 'final'} number={isCollection && node.kind === 'album' && !item.is_container ? index + 1 : 0}
                           selected={menu?.item?.id === item.id || editPick?.id === item.id}
                           onOpen={(event) => open({ ...item, ...rowExtras(item, index) }, event)} />
                ) })}
                <RowGap height={drawn.tail} />
              </div>
            )}
            <MoreRows onMore={page.more} count={page.items.length} />
            {/* A list that can be edited has Edit as its last row (Done while editing). */}
            {editable && (
              <>
                <p className="c3-lens-head c3-lens-rule" aria-hidden="true" />
                <button type="button" className="c3-lens-row c3-queue-do" onClick={() => { setEditing((v) => !v); setEditPick(null) }}>
                  <span className="c3-row-lead" aria-hidden="true">{editing ? <G.Check size={22} /> : <G.Edit size={22} />}</span>
                  <span className="c3-row-text"><span className="c3-row-title">{editing ? t('common.done') : t('desk.menu.edit')}</span></span>
                </button>
              </>
            )}
          </>
        )}
      </div>

      {editPick && (
        <ChoiceBox title={nameOf(editPick)} value="" onClose={() => setEditPick(null)}
                   options={[
                     node.id === 'FV:2' && { value: 'rename', label: t('c3.lib.renameFavorite') },
                     node.id === 'SQ:' && { value: 'rename', label: t('c3.lib.rename') },
                     { value: 'delete', label: node.id === 'FV:2' ? t('c3.lib.deleteFavorite') : t('desk.alarms.delete') },
                   ].filter(Boolean)}
                   onPick={(what) => {
                     const item = editPick
                     setEditPick(null)
                     if (what === 'delete') setDeleteAsk(item)
                     else setNaming({ kind: node.id === 'FV:2' ? 'favorite' : 'playlist', item })
                   }} />
      )}
      {deleteAsk && (
        <Confirm title={t('c3.lib.deleteAsk', { name: nameOf(deleteAsk) })} action={t('desk.alarms.delete')} onClose={() => setDeleteAsk(null)}
                 onConfirm={() => {
                   const item = deleteAsk
                   setDeleteAsk(null)
                   if (node.id === 'R:0/0' || node.id === 'R:0/1') { actions.removeRadioStation(node.hzone, item.id).then((done) => { if (done) setRefresh((v) => v + 1) }); return }
                   act(item, removal)
                 }} />
      )}
      {menu && <ActionMenu key={menu.item.id} item={menu.item} onClose={() => setMenu(null)} onAct={(how) => act(menu.item, how)}
                            onStart={fromTrack(menu.item, (menu.item.position || 0) - 1)} t={t} />}
      {addTo && <AddToPlaylistWindow picks={addTo.picks} source={addTo.source} hzone={addTo.hzone} onClose={() => setAddTo(null)} onMessage={onMessage} />}
      {naming?.kind === 'favorite' && (
        <Confirm title={t('desk.favorites.rename')} body={t('desk.favorites.renameBody')} action={t('common.ok')}
                 input={{ initial: naming.item.title || '', label: t('desk.favorites.rename') }} onClose={() => setNaming(null)}
                 onConfirm={async (title) => { const target = naming.item; setNaming(null); const done = await actions.renameFavorite(target.hzone || node.hzone, target.id, target.title, title); if (done) { setRefresh((v) => v + 1); onFavoritesChanged?.() } }} />
      )}
      {naming?.kind === 'playlist' && (
        <Confirm title={t('desk.playlists.rename')} body={t('desk.playlists.renameBody')} action={t('common.ok')}
                 input={{ initial: naming.item.title, label: t('desk.playlists.nameTitle') }} onClose={() => setNaming(null)}
                 onConfirm={async (title) => {
                   const target = naming; setNaming(null)
                   const done = await actions.renamePlaylist(target.item.hzone || node.hzone, target.item.id, target.item.title, title)
                   if (done) setRefresh((v) => v + 1)
                 }} />
      )}
      {naming?.kind === 'zip' && (
        <Confirm title={t('desk.radio.enterZip')} body={t('desk.radio.zipBody')} action={t('common.ok')} input={{ initial: '', label: t('desk.radio.enterZip') }} onClose={() => setNaming(null)}
                 onConfirm={async (zip) => {
                   setNaming(null)
                   const place = zip.replace(/\s+/g, '')
                   let city = ''
                   try { const found = await api.serviceItem(node.service, `z${place}`, node.hzone); city = String(found?.title || '').split(',')[0].trim() } catch { city = '' }
                   const done = await actions.setRadioLocation(node.hzone, `z${place}`, city)
                   if (done) {
                     setLocationEpoch((v) => v + 1)
                     onMessage?.(t('desk.radio.locationSet', { city: done.city || place }))
                     const backTo = stack.findIndex((entry) => entry.localRadio)
                     if (backTo >= 0) setStack([...stack.slice(0, backTo), { ...stack[backTo], id: `z${place}`, item: `z${place}`, title: done.city ? t('desk.radio.localRadioIn', { city: done.city }) : t('desk.radio.localRadio') }])
                     else setStack(stack.slice(0, 1))
                   }
                 }} />
      )}
      {updateAsk && (
        <Confirm title={updateTitle(t, [{ household: updateAsk.hh, update: updateAsk.update }])}
                 action={t('desk.update.all')} cancelLabel={t('desk.update.notNow')} onClose={() => setUpdateAsk(null)}
                 onConfirm={async () => {
                   const ask = updateAsk
                   setUpdateAsk(null)
                   const done = await api.startSoftwareUpdate(ask.hh).catch(() => null)
                   if (done?.started?.length) { onMessage?.(t('desk.update.started')); speakerUpdates.clear(ask.hh) }
                 }}>
          <SpeakerUpdateNotice households={households} pending={[{ household: updateAsk.hh, update: updateAsk.update }]} notes={false} />
        </Confirm>
      )}
      {replaceAsk && (
        <Confirm title={t('desk.queue.editedTitle')} body={t('desk.queue.editedBody')} action={t('desk.queue.playAnyway')} onClose={() => setReplaceAsk(null)}
                 onConfirm={() => { setReplaceAsk(null); replaceAsk.play() }} />
      )}
    </div>
  )
}

function Directory({ sections, everySystem = false, onOpen, onAdd, onSearchAll, addHouseholdId, extras = [], firsts = [], t }) {
  // The Music menu: what the shell puts first (the queue of the room in hand), then everything
  // that room can play, a row to each with its mark at the left, and after them whatever else
  // the shell adds.
  const more = (extra) => {
    const Glyph = GLYPHS[extra.glyph] || G[extra.glyph] || G.Note
    return (
      <button key={extra.id} type="button" className="c3-mm-btn" disabled={extra.disabled || undefined} onClick={extra.onOpen}>
        <span className="c3-mm-icon"><Glyph size={24} /></span>
        <span className="c3-mm-title">{extra.title}{extra.sub && <small>{extra.sub}</small>}</span>
      </button>
    )
  }
  // One system's sources at a time: those of the room in hand, or of the first system until a
  // room is. This browser belongs to no system and plays from any, so it lists every system's,
  // each under its S1 or S2 heading.
  const shown = everySystem ? sections : sections.filter((section) => !section.otherSystem).slice(0, 1)
  return (
    <section className="c3-mm" aria-label={t('c3.sources')}>
      {firsts.map(more)}
      {shown.map((section, at) => (
        <React.Fragment key={section.household.id}>
          {shown.length > 1 && section.header && <p className="c3-results-head c3-mm-head">{section.header}</p>}
          {section.rows.map((row, index) => {
            const Glyph = GLYPHS[row.glyph] || G.Note
            // Search All Services, once, searches every system shown: under the first system's
            // Sonos Favorites, or first when there are none.
            const searchAll = onSearchAll && at === 0 && (row.id === 'FV:2' || (index === 0 && !section.rows.some((r) => r.id === 'FV:2')))
              ? (
                <button key="searchall" type="button" className="c3-mm-btn" data-item onClick={onSearchAll}>
                  <span className="c3-mm-icon"><G.Search size={24} /></span>
                  <span className="c3-mm-title">{t('c3.search.all')}</span>
                </button>
              ) : null
            const before = searchAll && row.id !== 'FV:2'
            return (
              <React.Fragment key={`${section.household.id}:${row.id}`}>
              {before && searchAll}
              <div className="c3-mm-btn" role="button" tabIndex={row.disabled ? -1 : 0} aria-disabled={row.disabled || undefined} data-item
                   onClick={(event) => onOpen(row, event)} onKeyDown={(event) => { if (event.key === 'Enter') onOpen(row, event) }}>
                <span className="c3-mm-icon">{row.icon ? <SvcImg src={row.icon} /> : <Glyph size={24} />}</span>
                <span className="c3-mm-title">{row.title}{row.sub && <small>{row.sub}</small>}</span>
              </div>
              {!before && searchAll}
              </React.Fragment>
            )
          })}
          {(everySystem || addHouseholdId === section.household.id) && (
            <button type="button" className="c3-mm-btn" onClick={() => onAdd(section)}>
              <span className="c3-mm-icon"><G.Plus size={24} /></span>
              <span className="c3-mm-title">{t('desk.browse.addServices')}</span>
            </button>
          )}
        </React.Fragment>
      ))}
      {extras.map(more)}
    </section>
  )
}

// The whole album or playlist is its first row; a press brings up how to play it, and its Info &
// Options. Its cover is the page's own (data-page-art): the left half goes on showing it while
// the wheel is on a row that has no picture of its own, as an album's songs have not.
function PageHead({ node, page, t, isCollection, onMenu, count }) {
  if (!isCollection || page.loading || count === 0) return null
  return (
    <div className="c3-row" role="button" tabIndex={0} data-item data-page-art="" onClick={onMenu} onKeyDown={(event) => { if (event.key === 'Enter') onMenu(event) }}>
      <span className="c3-row-art"><span className="c3-art"><Art src={node.art} size={67} fallback={node.kind === 'album' ? 'disc' : 'playlist'} /></span></span>
      <span className="c3-row-text">
        <span className="c3-row-title">{node.kind === 'album' ? `${t('c3.completeAlbum')} (${t.plural('c3.songs', count)})` : t('c3.allSongs')}</span>
      </span>
    </div>
  )
}

// The service's DisplayType decides what a row says beyond its title: its Lines name the
// fields. A row naming no display type shows its title alone whatever summary it carries. A
// container whose type has lines but no DisplayMode reads them on one line; a playable row
// reads them under the title. Tracks and albums keep the artist line without any map.
function linesOf(item, displayTypes) {
  const declared = displayTypes?.[item.display_type || item.item_type || ''] || null
  const typed = declared && (!declared.mode || ['LIST', 'EDITORIAL'].includes(declared.mode)) ? declared : null
  if (!typed) return null
  const lineOf = (token) => (token === 'title' ? item.title
    : token === 'artist' ? (item.artist || item.author || '')
    : token === 'album' ? (item.album || '')
    : token === 'summary' ? (item.summary || '') : '')
  const second = (typed.lines || []).slice(1).map(lineOf).filter(Boolean).join(' · ')
  return { second, inline: Boolean(second) && !item.can_play && !typed.mode }
}

function subtitleOf(item, node, t, displayTypes = {}) {
  if (item.kind === 'favorite') return item.description || ''
  const parentLines = displayTypes?.[node?.displayType || '']?.lines
  const pageDropsArtist = node?.kind === 'artist' || (Array.isArray(parentLines) && !parentLines.includes('artist'))
  if (pageDropsArtist && (item.item_type || item.kind) === 'album') return ''
  // A track on such a page reads by its title alone too: Plex's copies of a song, each an
  // artist-typed "Music / on <server>" container, show it so in both S1 apps.
  if ((node?.kind === 'artist' || (Array.isArray(parentLines) && parentLines.length > 0 && !parentLines.includes('artist')))
    && !item.is_container && (item.item_type || 'track') === 'track') return ''
  const typed = linesOf(item, displayTypes)
  if (typed) return typed.inline ? '' : typed.second
  if (/^episode\./.test(item.semantic_type || '') && item.release_date) {
    const when = new Date(item.release_date)
    if (!Number.isNaN(when.getTime())) return when.toLocaleDateString(undefined, { year: 'numeric', month: 'numeric', day: 'numeric' })
  }
  const container = item.is_container && !isPlayableLeaf(item)
  return ((!container || ['album', 'playlist'].includes(item.item_type || item.kind)) && [item.artist || item.author, item.album].filter(Boolean).join(' · '))
    || (item.child_count ? t.plural('common.items', item.child_count) : '')
}

// The column is held a little way down the list, so what it has to fill is
// the pane below that offset, less the room kept clear at the foot. Reading
// the offset off the column rather than naming it again keeps the last
// letters from hanging below the screen.
const railReserve = (el) => 28 + (parseFloat(getComputedStyle(el.firstElementChild || el).top) || 0)

// The wheel spun fast down a long list in letter order goes by letters (focus.js onFastTurn):
// the letter it is on stands large at the left with its neighbors above and below, as the rows
// do on the lens, and when the wheel rests the list goes to it.
function SpinLetters({ index }) {
  const mark = useRef(null)
  const latest = useRef(index)
  latest.current = index
  const [on, setOn] = useState('')
  const at = useRef('')
  useEffect(() => {
    const el = mark.current?.parentElement
    if (!el) return undefined
    const present = () => latest.current.letters.filter((l) => l.present).map((l) => l.letter)
    return onFastTurn({
      el,
      start: () => {
        const row = el.querySelector('[data-c3-focus]')
        const title = row?.querySelector('.c3-li-title, .c3-row-title')?.textContent || ''
        const letter = letterOf(title, true)
        const list = present()
        // The letter of the row the wheel was on, or the nearest one the list has.
        el.closest('.c3-oled')?.setAttribute('data-spinning', '')
        at.current = list.includes(letter) ? letter : list.find((l) => LETTERS.indexOf(l) >= LETTERS.indexOf(letter)) || list[list.length - 1] || ''
        setOn(at.current)
      },
      step: (n) => {
        const list = present()
        const was = at.current
        const i = Math.max(0, Math.min(list.length - 1, list.indexOf(at.current) + n))
        at.current = list[i] || at.current
        setOn(at.current)
        return at.current !== was
      },
      done: () => {
        el.closest('.c3-oled')?.removeAttribute('data-spinning')
        if (at.current) latest.current.jump(at.current)
        setOn('')
      },
    })
  }, [])
  useEffect(() => { const screen = mark.current?.closest('.c3-oled'); return () => screen?.removeAttribute('data-spinning') }, [])
  const list = index.letters.filter((l) => l.present).map((l) => l.letter)
  const i = list.indexOf(on)
  // Drawn on the screen itself, over the left half.
  const screen = mark.current?.closest('.c3-oled')
  return (
    <span ref={mark} className="c3-spin" aria-hidden="true">
      {on && screen && createPortal(
        <span className="c3-spin-letters">
          <span className="c3-spin-near">{list[i - 1] || ''}</span>
          <span className="c3-spin-now" key={on}>{on}</span>
          <span className="c3-spin-near">{list[i + 1] || ''}</span>
        </span>,
        screen,
      )}
    </span>
  )
}

// The letters down the right edge of a long list, one column held in view as
// the list scrolls. A press jumps to the letter and a drag runs down the
// column. The letter jumped to is marked aria-current, and a letter the list
// is known not to hold is marked data-dim.
function LetterColumn({ index, label, loading }) {
  const drag = useLetterDrag(index.jump)
  const rail = useRef(null)
  const height = useRailHeight(rail, { reserve: railReserve })
  return (
    <div className="c3-letters-rail" ref={rail}>
      <nav className="c3-letters" data-c3-skip aria-label={label} aria-busy={index.pending || undefined} style={height ? { height } : undefined} {...drag}>
        {/* Under 15px a character is too small to aim at: a short screen
            gets every other one, with a colon between. */}
        {fitLetters(index.letters, Math.floor(height / 15)).map(({ letter, present, dot }) => (
          <button key={dot ? `dot-${letter}` : letter} type="button" data-letter={letter} data-loading={(!dot && index.pending && index.active === letter) || undefined} data-dim={!present || undefined}
                  data-dot={dot || undefined} aria-label={dot ? letter : undefined}
                  aria-current={(!dot && index.active === letter) || undefined} onClick={(event) => { if (!event.detail) index.jump(letter) }}>{dot ? ':' : letter}</button>
        ))}
        {/* The letter asked for, large, while its rows are read: the press was
            taken, and the list is on its way there. */}
        {index.pending && <span className="c3-letter-hud" role="status" aria-label={`${index.active}, ${loading}`}>{index.active}</span>}
      </nav>
    </div>
  )
}

// A row of a list: its picture, its name, and a second line where it has one. A press opens
// what leads further and brings up the ways to play what plays.
// The controller's own pictures for a row that brings none: a folder for a category, an album, a
// composer or a folder of files; two notes for a playlist or any other list of songs; a signal
// for a station; and for anything else the plain pale square it shows before a cover loads.
function defaultArtOf(item, node) {
  // The library's own categories (Songs among them) and a share's folders are folders.
  if (/^(A:[A-Z]+|S:.*)$/.test(item.id || '')) return 'folder'
  const kind = genericArt(item)
  if (kind === 'station') return 'station'
  if (kind === 'playlist' || kind === 'multiTrack' || node.id === 'SQ:') return item.is_container || node.id === 'SQ:' ? 'multitrack' : 'album'
  if (item.is_container || item.container) return 'folder'
  return 'album'
}
function DefaultArt({ kind }) {
  return (
    <svg className="c3-defart" data-kind={kind} viewBox="0 0 66 66" width="66" height="66" aria-hidden="true">
      {kind === 'album' ? <rect x="1.5" y="1.5" width="63" height="63" fill="#84c0e9" stroke="#fff" strokeWidth="3" />
        : <rect width="66" height="66" fill={kind === 'folder' ? '#091b2e' : '#07253c'} />}
      {kind === 'folder' && <path fill="#22609e" fillRule="evenodd" d="M17 17h32v32H17zM33 24a9 9 0 1 0 .01 0zM33 30.5a2.5 2.5 0 1 1-.01 0z" />}
      {kind === 'station' && <g fill="none" stroke="#2970a6" strokeWidth="3.4" strokeLinecap="round"><path d="M22 23a16 16 0 0 0 0 20M44 23a16 16 0 0 1 0 20M27 27a9 9 0 0 0 0 12M39 27a9 9 0 0 1 0 12" /><circle cx="33" cy="33" r="3.2" fill="#2970a6" stroke="none" /></g>}
      {kind === 'multitrack' && <path fill="#2970a6" d="M27 19l20-4v27a6.5 5.5 0 1 1-4-5V24l-12 2.4V45a6.5 5.5 0 1 1-4-5z" />}
    </svg>
  )
}

// A row's picture over the controller's own, or that alone where the row brings none.
function RowPicture({ item, node }) {
  const own = <DefaultArt kind={defaultArtOf(item, node)} />
  return item.art ? <span className="c3-art c3-art-over">{own}<Art src={item.art} size={36} fallback={genericArt(item)} /></span> : own
}

function ItemRow({ item, node, t, displayTypes = {}, place = false, number = 0, selected, onOpen, kindLabel = '' }) {
  const favorite = item.kind === 'favorite'
  const unavailable = favorite && item.available === false
  const container = item.is_container && !isPlayableLeaf(item)
  const dead = !favorite && item.is_container && item.can_enumerate === false && !item.can_play && item.origin !== 'browse'
  const restricted = !favorite && !item.is_container && item.can_play === false
  const opens = ((container && !dead) || (favorite && Boolean(item.browse_id) && !unavailable)) && !place
  const sub = number ? '' : [kindLabel, subtitleOf(item, node, t, displayTypes)].filter(Boolean).join(' · ')
  const typed = number ? null : linesOf(item, displayTypes)
  const titleText = typed?.inline ? `${item.title} / ${typed.second}` : item.title
  return (
    <div className="c3-row" data-item role="button" tabIndex={0} data-selected={selected || undefined}
         data-restricted={restricted || undefined} data-dead={dead || undefined}
         aria-disabled={unavailable || dead || restricted || undefined}
         onClick={dead ? undefined : (event) => onOpen(event)}
         onKeyDown={(event) => { if (event.key === 'Enter') onOpen(event) }}>
      <span className={cx('c3-row-art', item.item_type === 'artist' && item.art && 'c3-row-art-round')}>
        {number ? <span className="c3-row-num">{String(number).padStart(2, '0')}</span>
          : restricted ? <G.Prohibit size={24} role="img" aria-label={t('common.restricted')} />
          : unavailable ? <G.Warning size={24} />
          : <RowPicture item={item} node={node} />}
      </span>
      <span className="c3-row-text">
        <span className="c3-row-title"><span>{titleText}</span></span>
        {sub && <span className="c3-row-sub">{sub}</span>}
      </span>
      <span className="c3-dirtag">{opens ? t('c3.dir') : ''}</span>
    </div>
  )
}

// A playlist being edited: each row has a key at its left that takes the song out and two at its
// right that move it up or down a place. Pressed with the wheel's key, a row asks which. A long
// one is drawn in part, as every list here is: the wheel goes through all the rows there are at
// each notch, and a thousand songs drawn whole left it crawling.
function EditRows({ items, onRemove, onMove, t }) {
  const [pick, setPick] = useState(null)
  const holder = useRef(null)
  // Edit stands at the list's foot, and what it opens begins at the first song.
  useLayoutEffect(() => { const pane = holder.current?.closest('.c3-lens'); if (pane) pane.scrollTop = 0 }, [])
  const drawn = useRowWindow(holder, items.length, { rows: '.c3-editrow', first: 40 })
  // A row goes by its song and not by its place, so the wheel stays with a song that is moved. One
  // that is in the list twice has the same id both times.
  const names = useMemo(() => {
    const seen = new Map()
    return items.map(({ id }) => { const nth = (seen.get(id) || 0) + 1; seen.set(id, nth); return `${id}-${nth}` })
  }, [items])
  // To the place before `insertBefore`, counted from one, as the queue is moved.
  const up = (n) => { if (n > 1) onMove(n, n - 1) }
  const down = (n) => { if (n < items.length) onMove(n, n + 1) }
  const picked = pick ? items[pick - 1] : null
  return (
    <div className="c3-listing c3-editrows" ref={holder}>
      <RowGap lead height={drawn.lead} rows={drawn.from} />
      {items.slice(drawn.from, drawn.to).map((item, at) => {
        const index = drawn.from + at
        const n = index + 1
        return (
          <div key={names[index]} className="c3-row c3-editrow" role="button" tabIndex={0} onClick={() => setPick(n)} onKeyDown={(event) => { if (event.key === 'Enter') setPick(n) }}>
            <button type="button" className="c3-qrow-del" aria-label={t('desk.playlists.removeSong')} onClick={(event) => { event.stopPropagation(); onRemove(item, index) }}><G.Close size={16} /></button>
            <span className="c3-row-text">
              <span className="c3-row-title"><span>{item.title}</span></span>
              {item.artist && <span className="c3-row-sub">{item.artist}</span>}
            </span>
            <span className="c3-qrow-move">
              <button type="button" aria-label={t('c3.queue.moveUp')} disabled={n === 1} onClick={(event) => { event.stopPropagation(); up(n) }}><G.ChevronUp size={18} /></button>
              <button type="button" aria-label={t('c3.queue.moveDown')} disabled={n === items.length} onClick={(event) => { event.stopPropagation(); down(n) }}><G.ChevronDown size={18} /></button>
            </span>
          </div>
        )
      })}
      <RowGap height={drawn.tail} />
      {picked && (
        <ChoiceBox title={picked.title} value="" onClose={() => setPick(null)}
                   options={[
                     { value: 'remove', label: t('desk.playlists.removeSong') },
                     { value: 'up', label: t('c3.queue.moveUp'), disabled: pick === 1 },
                     { value: 'down', label: t('c3.queue.moveDown'), disabled: pick === items.length },
                   ]}
                   onPick={(what) => {
                     const n = pick
                     setPick(null)
                     if (what === 'remove') onRemove(items[n - 1], n - 1)
                     else if (what === 'up') up(n)
                     else down(n)
                   }} />
      )}
    </div>
  )
}

// What a search found: a list, as any other, or a line saying nothing was found where it looked.
// A service answers one category at a time; one of each is taken in turn, so a service's first
// rows show what kinds of thing it found (as Sonofuture does).
function interleaveCategories(categories) {
  const lists = categories.map((c) => (c.items || []).map((item) => ({ ...item, searchCategory: { id: c.id, title: c.title } })))
  const out = []
  for (let i = 0; lists.some((l) => i < l.length); i += 1) for (const l of lists) if (i < l.length) out.push(l[i])
  return out
}

function SearchResults({ search, place, everywhere, onOnly, onOpen, onMenu }) {
  const { t } = useI18n()
  if (everywhere) {
    // One group per service, in the order the Music menu lists them, each as it answers: the
    // service's name over its first few finds, and a row to search that service alone.
    const order = search.order || []
    const shown = (search.sections || []).filter((section) => section.items.length)
      .sort((a, b) => order.indexOf(a.scope.key) - order.indexOf(b.scope.key))
    return (
      <div className="c3-results">
        {shown.map((section) => (
          <div key={section.scope.key} className="c3-listing">
            <p className="c3-results-head">{section.scope.name}</p>
            {section.items.map((item, index) => (
              <ItemRow key={`${section.scope.key}-${item.id}-${index}`} item={item} node={{ id: 'search' }} t={t} displayTypes={section.displayTypes}
                       onOpen={(event) => (isPlayableLeaf(item) || !item.is_container ? onMenu(item, event, section.scope) : onOpen(item, section.scope))} />
            ))}
            <Row title={t('c3.search.moreFrom', { service: section.scope.name })} trail={<span className="c3-dirtag">›</span>} onClick={() => onOnly(section.scope)} />
          </div>
        ))}
        {search.loading && <Busy label={t('desk.browse.loading')} />}
        {!search.loading && !shown.length && search.term && <p className="c3-announce c3-announce-top">{t('c3.search.allNone')}</p>}
      </div>
    )
  }
  return (
    <div className="c3-results">
      {search.loading && <Busy label={t('desk.browse.loading')} />}
      {search.error && <p className="c3-error">{search.error}</p>}
      {!search.loading && !search.error && search.categories.length === 0 && search.term && <p className="c3-announce c3-announce-top">{t('c3.lib.noResults', { category: place })}</p>}
      {search.categories.map((cat) => (
        <div key={cat.id} className="c3-listing">
          {cat.items.map((item, index) => (
            <ItemRow key={`${cat.id}-${item.id}-${index}`} item={item} node={{ id: 'search' }} t={t} displayTypes={search.displayTypes}
                     onOpen={(event) => (isPlayableLeaf(item) || !item.is_container ? onMenu(item, event) : onOpen(item))} />
          ))}
        </div>
      ))}
    </div>
  )
}

// Line-In: the rooms that have something plugged in. A touch on one brings up Play Now.
function LineInPage({ node, zones, households, onPick, t }) {
  const household = households.find((h) => h.id === node.hh)
  const mine = (household?.zone_uuids || []).map((uuid) => zones[uuid]).filter(Boolean)
  const connected = mine.filter((z) => z.line_in_connected)
  if (!connected.length) return <p className="c3-announce">{t('desk.browse.lineInNone')}</p>
  return (
    <div className="c3-listing">
      {connected.map((zone) => (
        <Row key={zone.uuid} title={zone.line_in_name || zone.name} sub={zone.line_in_name ? zone.name : ''} onClick={(event) => onPick(zone, event)} />
      ))}
    </div>
  )
}

// Add Music Services: the services the system does not have yet, each a row.
function AddServicesPage({ node, servicesRaw, t, onPick }) {
  const rows = useMemo(() => {
    const all = servicesRaw || []
    const logos = {}
    for (const hh of all) for (const svc of hh.in_use || []) if (svc.icon && svc.id != null) logos[svc.id] = svc.icon
    const hh = all.find((h) => h.household === node.hh) || all[0]
    const used = new Set((hh?.in_use || []).map((s) => s.id))
    return (hh?.available || []).filter((s) => !used.has(s.id) || s.auth !== 'Anonymous')
      .map((s) => ({ ...s, icon: s.icon || logos[s.id] || '', in_use: used.has(s.id) })).sort((a, b) => a.name.localeCompare(b.name))
  }, [servicesRaw, node.hh])
  if (!servicesRaw) return <Busy label={t('desk.browse.loading')} />
  return <div className="c3-listing"><ServiceRows services={rows} t={t} onPick={(svc) => onPick?.({ sid: svc.id, name: svc.name, householdId: node.hh, auth: svc.auth, icon: svc.icon })} /></div>
}

// What a press on something playable brings up: its name at the left, and on the lens the ways
// to play it (Play Now, Play Next, Add to Queue, Replace Queue) and its Info & Options. A
// station, a line-in, or a source plays and nothing else: only Play Now can be pressed. A song
// on an album or playlist page adds Play from Here: the whole page replaces the queue and plays
// from that song, as a song's double-click does in the Windows apps.
function ActionMenu({ item, onClose, onAct, onStart = null, t }) {
  const songs = Boolean(item.songs?.length)
  const playable = Boolean(item.uri) || songs
  const queueable = !item.root && !item.lineIn && (isQueueable(item) || songs)
  const usable = item.available !== false && playable
  const canPlay = item.root ? true : item.favorite ? usable : playable
  const info = !item.root && !item.lineIn && (playable || item.favorite_uri || (item.is_container && ['playlist', 'album', 'artist', 'show'].includes(item.item_type)))
  if (!canPlay) return null
  return (
    <Menu onClose={onClose} title={item.title} kind={queueable ? 'play' : 'play-one'}>
      <MenuItem place="now" onSelect={() => onAct('now')}>{t('desk.actions.playNow')}</MenuItem>
      {onStart && <MenuItem place="from" onSelect={() => { onClose(); onStart() }}>{t('c3.playFromHere')}</MenuItem>}
      {queueable && <MenuItem place="next" onSelect={() => onAct('next')}>{t('desk.actions.playNext')}</MenuItem>}
      {queueable && <MenuItem place="add" onSelect={() => onAct('add')}>{t('c3.addToQueue')}</MenuItem>}
      {queueable && <MenuItem place="replace" onSelect={() => onAct('replace')}>{t('desk.actions.replaceQueue')}</MenuItem>}
      {info && <MenuItem onSelect={() => onAct('info')}>{t('desk.now.infoOptions')}</MenuItem>}
    </Menu>
  )
}

// "Add to Sonos Playlist": the household's playlists and a new one.
export function AddToPlaylistWindow({ picks, source, hzone, onClose, onMessage }) {
  const { t } = useI18n()
  const { actions } = useSystem()
  const [playlists, setPlaylists] = useState(null)
  const [naming, setNaming] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!hzone) return
    api.playlists(hzone).then((r) => setPlaylists(r.items || [])).catch(() => setPlaylists([]))
  }, [hzone])
  const items = (picks || []).filter((item) => item.uri)
  const addAll = async (id, title) => {
    setBusy(true)
    let added = 0
    for (const item of items) { const done = await actions.addToPlaylist(hzone, id, item, source || ''); if (done) added += 1 }
    setBusy(false)
    if (added) {
      onMessage?.(added === 1 ? t('desk.playlists.added', { title: items[0].title, playlist: title }) : t('desk.playlists.addedMany', { count: added, playlist: title }))
      onClose()
    }
  }
  return (
    <Window kind="panel" title={t('desk.playlists.addTitle')} onClose={onClose}>
      <WindowBar title={t('desk.playlists.addTitle')} sub={items.length === 1 ? items[0].title : t.plural('common.items', items.length)} onClose={onClose} />
      <div className="c3-window-body c3-lens">
        {playlists === null ? <Busy label={t('desk.browse.loading')} /> : (
          <div className="c3-listing">
            <Row lead={<G.Plus size={24} />} title={t('desk.playlists.new')} onClick={() => setNaming(true)} />
            {playlists.map((item) => (
              <Row key={item.id} lead={<G.Playlist size={24} />} title={item.title} disabled={busy} onClick={() => { if (!busy) addAll(item.id, item.title) }} />
            ))}
          </div>
        )}
      </div>
      {naming && (
        <Confirm title={t('desk.playlists.nameTitle')} body={t('desk.playlists.nameBody')} action={t('common.ok')} icon={<G.Playlist size={48} />} input={{ initial: '', label: t('desk.playlists.nameTitle') }}
                 onClose={() => setNaming(false)}
                 onConfirm={async (title) => { setNaming(false); const made = await actions.createPlaylist(hzone, title); if (made?.id) await addAll(made.id, title) }} />
      )}
    </Window>
  )
}
