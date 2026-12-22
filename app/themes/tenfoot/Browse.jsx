import { usePanelNavigation } from './panelNavigation.js'
import { usePanelListNavigation } from './usePanelListNavigation.js'
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useRowWindow, RowGap } from '../../frontend/src/components/RowWindow.jsx'
import { kindOf } from '../../frontend/src/lib/searchChips.js'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { api } from '../../frontend/src/lib/api.js'
import { useKeptScroll } from '../../frontend/src/lib/keptScroll.js'
import { formatDuration, parseDuration } from '../../frontend/src/lib/format.js'
import { stationKey } from '../../frontend/src/lib/myRadio.js'
import { isPlayableLeaf } from '../../frontend/src/lib/items.js'
import { playTarget } from '../../frontend/src/lib/browserRoom.js'
import PlayIn, { playInTargets } from './PlayIn.jsx'
import { readLibraryPrefs, libraryRows } from '../../frontend/src/lib/libraryPrefs.js'
import Art from '../../frontend/src/components/Art.jsx'
import MoreRows from '../../frontend/src/components/MoreRows.jsx'
import { useLetterIndex, useLetterDrag, useKeepPlace } from '../../frontend/src/lib/letterIndex.js'
import { CautionBadge } from '../../frontend/src/components/CautionBadge.jsx'
import * as I from './icons.jsx'
import { IconButton, Button, SplitButton, Menu, MenuItem, MenuSep, Confirm, Empty, Sheet, Chip, SearchBar,
         TextField, ListItem, ShapeArt, SystemPicker, cx, Skeleton } from './m3.jsx'
import { StandardPanelTitle, StandardSelectionBar, StandardRowStart, StandardRowOptions, panelEntryHeaderRow, movePanelFocus, StandardRowMoveButton, preferredVisiblePanelRow, finishPendingRowFocus, revealPanelRow } from './StandardPanel.jsx'
import { KIND_SHAPES, SHAPES } from './shapes.js'
import { shuffleToggled } from '../../frontend/src/lib/keys.js'
import { useBrowsePage, useRecent, useSources, playItems, isQueueable, genericArt, describeFavorite, serviceLabelFor,
         householdOf, useSpeakerUpdates, favoriteTarget } from './data.js'
import SpeakerUpdateNotice from '../../frontend/src/components/SpeakerUpdateNotice.jsx'
import Scrollbar from './Scrollbar.jsx'
import { isTenfootTextEntry } from './navigation.js'
import { ServiceCatalog, ServiceFilter } from './ServiceCatalog.jsx'
import { useBrowseSearch } from './useBrowseSearch.js'
import { browseRowActions, canOpenBrowseItem, canOpenSearchResult, canPlayBrowseItem,
         isUsableSearchResult, LIBRARY_PLAYABLE_CATEGORIES } from './browseRowActions.js'

// Browse destination: source selection, scoped search, and source contents.
// Shell supplies room/system context and callbacks; this module requests data,
// maintains the browse stack, and renders source cards, lists, and item actions.
// Its panel layout is in tf.css; shared controls are in m3.jsx.

// --- browse labels and source-specific helpers --------------------------------
const ROOT = { root: true, title: '' }

const ROW_ACTION_BUTTONS = {
  now: ['common.play', I.Play],
  next: ['desk.actions.playNext', I.Next],
  add: ['desk.actions.addToQueue', I.Queue],
  replace: ['desk.actions.replaceQueue', I.Refresh],
  favorite: ['desk.actions.addFavorite', I.Star],
  unfavorite: ['desk.favorites.remove', I.Star],
  addToPlaylist: ['desk.favorites.addToSonosPlaylist', I.Playlist],
  playIn: ['tf.playIn', I.Speaker],
  rename: ['desk.favorites.rename', I.Edit],
  remove: ['desk.favorites.remove', I.Trash],
  renamePlaylist: ['desk.playlists.rename', I.Edit],
  deletePlaylist: ['desk.playlists.delete', I.Trash],
  moveDown: ['tf.moveDown', I.Down],
  moveUp: ['tf.moveUp', I.Up],
  removeFromPlaylist: ['desk.playlists.removeSong', I.Trash],
}
const ROW_REMOVALS = ['remove', 'deletePlaylist', 'removeFromPlaylist', 'unfavorite']
const LIBRARY_SELECTION_ACTIONS = [
  ['unselect', 'desk.actions.unselectAll', I.Close],
  ['now', 'desk.actions.playNow', I.Play],
  ...['next', 'add', 'addToPlaylist'].map((id) => [id, ...ROW_ACTION_BUTTONS[id]]),
]
const LIBRARY_ALPHABET_LISTS = new Set([...LIBRARY_PLAYABLE_CATEGORIES, 'A:PLAYLISTS'])
const libraryCategorySelectable = (item) => item.id !== 'A:PLAYLISTS' && item.id !== 'S:'

const GLYPHS = { clock: I.Clock, star: I.Star, library: I.Library, playlist: I.Playlist, tv: I.Tv, linein: I.LineIn, note: I.Note, tunein: I.Radio, plus: I.Plus, update: I.Update }

function categoryLabel(cat, t) {
  if (cat.custom && cat.title) return cat.title
  const key = `search.category.${(cat.id || '').toLowerCase()}`
  const label = t(key)
  return label && label !== key ? label : (cat.title || cat.id || '')
}

// --- browse stack, search, data requests, and page rendering -------------------
export default function Browse({ households, zones, groups = [], systemFilter, onSystem, activeZone, roomChosen, servicesByHh, servicesRaw, libraryByHh,
                                 accountChoice, pickAccount, request, onMessage, onLinkService, onAddRadio, favoritesEpoch,
                                 onFavoritesChanged, servicesVersion, queueEdited, onQueueReplaced, compact, recentZone, recentEpoch, onClose, onRequestHandled }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const [stack, setStack] = useState([ROOT])
  const entry = stack[stack.length - 1]
  const historyZone = entry.virtual === 'recent' ? (recentZone ?? activeZone?.uuid ?? '') : ''
  const node = useMemo(() => entry.virtual === 'recent'
    ? { ...entry, hzone: historyZone } : entry, [entry, historyZone])
  const panel = useRef(null)
  const addingServices = node.virtual === 'addServices'
  const [serviceFilter, setServiceFilter] = useState('')
  const atLibrary = !node.service && node.id === 'A:'
  const libraryListId = React.useId()
  const atLibraryArtists = !node.service && node.id === 'A:ALBUMARTIST'
  const browseSubpage = !node.root
  const atLibraryAlphabetList = !node.service && LIBRARY_ALPHABET_LISTS.has(node.id)
  const inLibraryArtistPath = !node.service && stack[1]?.id === 'A:' && stack[2]?.id === 'A:ALBUMARTIST'
  const atLibraryArtistSongs = inLibraryArtistPath && stack.length === 5 && node.kind !== 'album'
  const atLibraryAlbumTracks = !node.service && stack[1]?.id === 'A:' &&
    stack[2]?.id === 'A:ALBUM' && stack.length === 4
  const atRecentlyPlayed = node.virtual === 'recent'
  const libraryTrackList = atLibraryArtistSongs || atLibraryAlbumTracks || (atLibraryAlphabetList && node.id === 'A:TRACKS')
  const libraryHeaderControl = useRef(null)
  const alphabetJump = useRef(null)
  const previousLibraryRow = useRef(null)
  const alphabetLetterByPage = useRef(new WeakMap())
  const [libraryMenuAnchor, setLibraryMenuAnchor] = useState(null)
  const focusByPage = useRef(new WeakMap())
  const rowActionByPage = useRef(new WeakMap())
  const pendingFocus = useRef(null)
  const linkedFocus = useRef(null)
  const scroller = useRef(null)
  // Which way the reader just went, for the page's transition: one level deeper slides in from the
  // right, back from the left (motion: transitions, Forward and backward).
  const depth = useRef(stack.length)
  const [motion, setMotion] = useState('')
  useLayoutEffect(() => {
    if (stack.length !== depth.current) setMotion(stack.length > depth.current ? 'forward' : 'back')
    depth.current = stack.length
  }, [stack])
  const [menu, setMenu] = useState(null)
  const [accountMenu, setAccountMenu] = useState(null)
  const [checked, setChecked] = useState(() => new Map())
  const [confirmRemoval, setConfirmRemoval] = useState(null)
  const mutationFocus = useRef(null)
  const playlistFocus = useRef(null)
  const playlistHolder = useRef(null)
  const [naming, setNaming] = useState(null)
  const [addTo, setAddTo] = useState(null)
  const [playIn, setPlayIn] = useState(null)
  const [replaceAsk, setReplaceAsk] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [openedOther, setOpenOther] = useState(() => new Set())
  const toggleOther = (id) => setOpenOther((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  useEffect(() => { setChecked(new Map()); setMenu(null); setLibraryMenuAnchor(null) }, [node])
  // A page opened starts at its top; one gone back to opens where it was left.
  useKeptScroll(() => scroller.current, node)

  const speakerUpdates = useSpeakerUpdates(households)
  const [updateAsk, setUpdateAsk] = useState(null)
  const sections = useSources({ households, systemFilter, zones, activeZone, servicesByHh, libraryByHh, accountChoice, roomChosen, updates: speakerUpdates.updates, t })
  const sameService = node.service != null ? (servicesByHh[node.hh] || []).filter((s) => s.id === node.service) : []
  const liveRow = sameService.find((s) => (s.account_id ?? '') === (node.account ?? '')) ?? (!node.account && sameService.length === 1 ? sameService[0] : null)
  const liveAccount = liveRow?.account_id ?? node.account ?? ''
  const browsePage = useBrowsePage(node, liveAccount, servicesVersion + refresh + (node.id === 'FV:2' ? favoritesEpoch : 0))
  const recent = useRecent(historyZone, recentEpoch)
  const page = node.virtual === 'recent'
    ? { items: recent.items, displayTypes: {}, offset: 0, total: recent.items.length, loading: !recent.loaded, done: true }
    : browsePage
  useLayoutEffect(() => {
    pendingFocus.current = entry
    panel.current?.querySelector('[data-browse-back]')?.focus({ preventScroll: true })
  }, [entry])
  useLayoutEffect(() => {
    if ((pendingFocus.current !== entry && !(entry === ROOT && linkedFocus.current)) || page.loading) return undefined
    const frame = requestAnimationFrame(() => {
      const root = panel.current
      const backButton = root?.querySelector('[data-browse-back]')
      const key = focusByPage.current.get(entry)
      const returningFromLink = entry === ROOT && key && linkedFocus.current === key
      if (document.activeElement !== backButton && !(returningFromLink && document.activeElement?.matches('[data-browse-add]'))) {
        linkedFocus.current = null
        pendingFocus.current = null
        return
      }
      const rows = browseRows(root)
      if (!rows.length) return
      if (key === 'add-service') {
        root.querySelector('[data-browse-add]')?.focus()
        pendingFocus.current = null
        return
      }
      const remembered = rows.find((row) => row.dataset.browseKey === key)
      if (returningFromLink && !remembered) {
        root.querySelector('[data-browse-add]')?.focus()
        return
      }
      linkedFocus.current = null
      pendingFocus.current = null
      browseRowEntry(remembered || rows[0], rowActionByPage.current.get(entry)).focus({ preventScroll: Boolean(remembered) })
    })
    return () => cancelAnimationFrame(frame)
  }, [entry, page.items, page.loading, servicesByHh, servicesRaw])
  const recentRow = (recentZone ?? activeZone?.uuid) ? {
    id: 'recent', title: t('tf.recent'), glyph: 'clock', container: true,
    hzone: recentZone ?? activeZone?.uuid,
  } : null
  const firstSource = sections.find((section) => !section.otherSystem)
  const sourceSections = !recentRow ? sections : firstSource
    ? sections.map((section) => section === firstSource ? { ...section, rows: [recentRow, ...section.rows] } : section)
    : [{ household: { id: 'recent' }, rows: [recentRow] }, ...sections]
  useEffect(() => {
    if (node.service == null) return
    const list = servicesByHh[node.hh]
    if (!list || list.some((s) => s.id === node.service)) return
    setStack([ROOT])
  }, [node, servicesByHh])

  // --- search ------------------------------------------------------------
  const [libraryPrefs, setLibraryPrefs] = useState(readLibraryPrefs)
  useEffect(() => {
    const onPrefs = (event) => setLibraryPrefs(event.detail || readLibraryPrefs())
    window.addEventListener('sonora:libraryprefs', onPrefs)
    return () => window.removeEventListener('sonora:libraryprefs', onPrefs)
  }, [])

  const {
    activeHousehold, allLabel, scopes, searchScopes, scope, selectScope, term, setTerm, search, searching,
    libraryCategories, selectedLibraryCategories, toggleLibraryCategory,
    pickedCategory, serviceSearchCategories, toggleServiceCategory, captureSearch, restoreSearch,
  } = useBrowseSearch({
    node, atLibrary, households, systemFilter, zones, activeZone, servicesByHh, libraryByHh,
    sections, recentZone, libraryPrefs, t,
  })
  const returnToResults = useRef(null)
  const [scopeMenu, setScopeMenu] = useState(null)
  const searchRef = useRef(null)
  useLayoutEffect(() => {
    const saved = returnToResults.current
    if (!searching) return
    const list = scroller.current
    if (saved?.entry !== entry) {
      // A refreshed answer can remove the focused result after Back restores it.
      if (document.activeElement !== document.body) return
      const row = browseRows(list).find((element) => element.dataset.browseKey === focusByPage.current.get(entry))
      ;(browseRowEntry(row) || searchRef.current)?.focus({ preventScroll: true })
      return
    }
    const row = browseRows(list).find((element) => element.dataset.browseKey === saved.key)
    if (!row && search.loading) return
    returnToResults.current = null
    pendingFocus.current = null
    list.scrollTop = saved.top
    ;(browseRowEntry(row) || searchRef.current)?.focus({ preventScroll: true })
  }, [entry, searching, search])

  // --- requests from the shell ---------------------------------------------
  useEffect(() => {
    if (!request) return
    if (request.kind === 'home') { setStack([ROOT]); setTerm('') }
    else if (request.kind === 'focus') { setTimeout(() => { searchRef.current?.focus(); searchRef.current?.select() }, 0) }
    else if (request.kind === 'linked') {
      linkedFocus.current = `${request.householdId}:svc:${request.sid}`
      focusByPage.current.set(ROOT, linkedFocus.current)
      setStack([ROOT])
      pendingFocus.current = ROOT
    }
    else if (request.kind === 'source') {
      setTerm('')
      const row = sections.flatMap((s) => s.rows).find((r) => r.id === request.id &&
        (!request.scope || r.hh === request.scope.hh))
      if (!row) return
      openRoot(request.scope?.account ? { ...row, account: request.scope.account } : row, true)
    }
    onRequestHandled?.(null)
  }, [request, sections]) // eslint-disable-line react-hooks/exhaustive-deps

  // --- opening --------------------------------------------------------------
  const push = (next) => setStack((prev) => [...prev, next])
  const openRoot = (item, force = false, event = null) => {
    if (item.disabled && !force) return
    const row = event?.currentTarget?.closest('[data-browse-key]')
    if (row) focusByPage.current.set(entry, row.dataset.browseKey)
    if (item.id === 'update') { setUpdateAsk({ hh: item.hh, update: speakerUpdates.updates[item.hh] }); return }
    if (!item.hzone) return
    if (item.playable) {
      event?.preventDefault?.()
      event?.stopPropagation?.()
      const anchor = event && event.type !== 'contextmenu' ? event.currentTarget : null
      setMenu({ item: { ...item, root: true }, anchor, x: event?.clientX ?? window.innerWidth / 2, y: event?.clientY ?? window.innerHeight / 2 })
      return
    }
    setTerm('')
    if (item.id === 'recent') {
      setStack([ROOT, { id: 'recent', virtual: 'recent', title: item.title, glyph: item.glyph }])
      return
    }
    if (item.id === 'linein') { setStack([ROOT, { id: 'linein', virtual: 'lineIn', title: item.title, glyph: 'linein', hzone: item.hzone, hh: item.hh }]); return }
    const title = item.sub && item.sub !== item.title ? `${item.title} (${item.sub})` : item.title
    setStack([ROOT, { id: item.id, title, service: item.service, item: 'root', hzone: item.hzone, hh: item.hh, gen: item.gen,
                      glyph: item.glyph, icon: item.icon, initials: item.initials, account: item.account, serviceName: item.title }])
  }
  const browseInto = (item, extra = {}) => push({
    id: item.id, title: item.title, service: node.service, item: item.id, hzone: node.hzone, hh: node.hh, account: node.account,
    icon: node.icon, glyph: node.glyph, kind: item.item_type || (node.id === 'SQ:' ? 'playlist' : undefined), displayType: item.display_type || '', uri: item.uri, metadata: item.metadata || '',
    art: item.art, artist: item.artist, serviceName: node.serviceName, pickCity: node.pickCity, ...extra })
  const open = (item, event) => {
    if (node.root) { openRoot(item, false, event); return }
    if (!node.hzone || item.available === false) return
    if (node.virtual === 'recent') {
      if (item.uri) openMenu(item, event, { recent: true })
      return
    }
    if (node.id === 'FV:2' && item.browse_id && item.service_id) {
      const { svc, account, kind } = favoriteTarget((servicesByHh[node.hh] || []).filter((s) => s.id === item.service_id), item,
                                                    accountChoice[`${node.hh}:${item.service_id}`])
      push({ id: `${item.service_id}:${item.browse_id}`, title: item.title, service: item.service_id, item: item.browse_id, hzone: node.hzone, hh: node.hh,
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
  useEffect(() => {
    const hzone = sections[0]?.hzone || ''
    if (!hzone) return undefined
    let canceled = false
    api.radioLocation(hzone).then((r) => { if (!canceled) setRadioLocation(r || { node: '', city: '' }) }).catch(() => {})
    return () => { canceled = true }
  }, [sections[0]?.household?.id, locationEpoch]) // eslint-disable-line react-hooks/exhaustive-deps
  // Each row of the location tree is looked at one level down: more places
  // under it and it opens; stations under it and it is a place to live,
  // chosen on a press; nothing under it and it is not shown.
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
    setMenu({ item: { ...item, ...extra }, x: event?.clientX, y: event?.clientY,
              anchor: button || (pointed ? null : row), align: button ? 'right' : 'left' })
  }
  const serviceOf = (item) => item.service ?? node.service ?? (node.virtual === 'recent' ? null : scope?.id) ?? null
  const [menuFavorites, setMenuFavorites] = useState({ hzone: '', items: [] })
  const [menuFavoritesVersion, setMenuFavoritesVersion] = useState(0)
  const menuZone = node.virtual === 'recent' ? '' : (menu?.item?.hzone || node.hzone || scope?.hzone || '')
  useEffect(() => {
    if (!menuZone) return undefined
    let canceled = false
    api.favorites(menuZone).then((r) => { if (!canceled) setMenuFavorites({ hzone: menuZone, items: r?.items || [] }) }).catch(() => {})
    return () => { canceled = true }
  }, [menuZone, menuFavoritesVersion, favoritesEpoch])
  const favoriteKeys = useMemo(() => new Map(menuFavorites.items.map((item) => [stationKey(item.uri), item])), [menuFavorites.items])
  const favoriteFor = (item) => {
    if (!item || item.favorite || item.root || menuFavorites.hzone !== (item.hzone || node.hzone || menuZone)) return null
    const key = stationKey(item.uri || item.favorite_uri || '')
    return key ? favoriteKeys.get(key) || null : null
  }
  const savedFavorite = favoriteFor(menu?.item)
  const playbackPick = (item) => ({
    ...item, hzone: item.hzone || node.hzone, hh: item.hh || node.hh,
    service: item.service ?? item.service_id ?? node.service,
    uri: item.uri || item.favorite_uri || (isLibraryObject && item.is_container
      ? `x-rincon-playlist:${node.hzone}#${item.id}` : ''),
    metadata: item.metadata || item.favorite_metadata || '',
  })
  const destinations = (request) => playInTargets({ ...request, groups, zones, households, activeZone })
  const canPlayIn = (item, sourceZone = item.hzone || node.hzone || scope?.hzone, directZone) =>
    destinations({ items: [playbackPick(item)], sourceZone, directZone }).some((target) => !target.direct)
  const openPlayIn = (request) => {
    if (!destinations(request).some((target) => !target.direct)) return
    const origin = request.origin || document.activeElement
    if (panel.current.contains(origin)) origin.focus({ preventScroll: true })
    else focusVisibleBrowseRow()
    setPlayIn({ ...request, origin: document.activeElement })
  }
  const playInRoom = async ({ zone }) => {
    if (!destinations(playIn).some((target) => target.zone.uuid === zone.uuid)) return false
    const done = await playItems(actions, playIn.items, 'now', {
      hzone: zone.uuid, service: playIn.service, from: zone.local ? playIn.sourceZone : '',
    })
    if (!done) return false
    if (zone.uuid === activeZone?.uuid || groups.some((group) =>
      group.coordinator === zone.uuid && group.members?.includes(activeZone?.uuid))) onQueueReplaced?.()
    onMessage?.(t('tf.playingNow', { title: playIn.title }))
    return true
  }
  const closePlayIn = () => {
    setPlayIn((current) => current === playIn ? null : current)
    if (!playIn.origin?.isConnected) requestAnimationFrame(() => {
      if (scroller.current && document.activeElement === document.body) focusVisibleBrowseRow()
    })
  }
  const act = async (item, how, categoryPicks = null, origin) => {
    const saved = how === 'unfavorite' ? favoriteFor(item) : null
    menu?.anchor?.focus({ preventScroll: true })
    setMenu(null)
    const hzone = item.hzone || node.hzone || scope?.hzone
    if (!hzone || (node.virtual === 'recent' && hzone !== historyZone)) return
    if (how === 'unfavorite' && saved) {
      const done = await actions.removeFavorite(hzone, saved.id)
      if (done) { onMessage?.(t('desk.info.removedFavorite', { title: saved.title || item.title })); onFavoritesChanged?.() }
      setMenuFavoritesVersion((v) => v + 1)
      return
    }
    const service = categoryPicks ? (item.service ?? item.service_id ?? node.service ?? null) : serviceOf(item)
    const serviceName = (servicesByHh[item.hh || node.hh] || []).find((svc) => svc.id === service)?.name || node.serviceName || scope?.name || ''
    const group = categoryPicks ?? (checked.has(item.id)
      ? selectedLibraryRows.filter((i) => i.uri || i.favorite_uri)
      : [item])
    if (how === 'playIn') {
      openPlayIn({ items: group.map(playbackPick), sourceZone: hzone, service: categoryPicks ? null : service,
        title: group.length > 1 ? t.plural('common.items', group.length) : item.title, origin: origin || menu?.anchor })
      return
    }
    if (how === 'favorite') {
      const result = await actions.addFavoriteItem(hzone, { uri: item.uri || item.favorite_uri || '', metadata: item.metadata || item.favorite_metadata || '',
                                                            title: item.title, art: item.art || '', description: describeFavorite(item, serviceName) })
      if (result) { onMessage?.(t(result.exists ? 'desk.info.alreadyFavorite' : 'desk.info.addedFavorite', { title: item.title })); onFavoritesChanged?.() }
      setMenuFavoritesVersion((v) => v + 1)
      return
    }
    if (how === 'rename') { setNaming({ kind: 'favorite', item, origin: document.activeElement }); return }
    if (how === 'remove') {
      const done = await actions.removeFavorite(hzone, item.id)
      if (done) { setRefresh((v) => v + 1); onFavoritesChanged?.(); onMessage?.(t('desk.favorites.removed', { title: item.title })) }
      return
    }
    if (how === 'removeFromPlaylist') {
      return editPlaylist(
        () => actions.removePlaylistTrack(hzone, item.inPlaylist, item.position),
        { index: item.position - 1, action: 'options', origin: origin || menu?.anchor },
        () => onMessage?.(t('desk.playlists.removedSong', { title: item.title })),
      )
    }
    if (how === 'unselect') { setChecked(new Map()); return }
    if (how === 'addToPlaylist') {
      const asPick = (i) => (i.uri ? i : { ...i, uri: i.favorite_uri || '', metadata: i.favorite_metadata || '' })
      setAddTo({ picks: group.map(asPick), source: node.id, hzone })
      return
    }
    if (how === 'renamePlaylist') { setNaming({ kind: 'playlist', item, origin: document.activeElement }); return }
    if (how === 'deletePlaylist') {
      const done = await actions.removePlaylist(hzone, item.id)
      if (done) { setRefresh((v) => v + 1); onMessage?.(t('desk.playlists.deleted', { title: item.title })) }
      return
    }
    // Content from the other system cannot play in the room in view: its
    // speakers would not know the account.
    const itemHousehold = householdOf(households, hzone)?.id
    if (!activeZone?.local && activeHousehold && itemHousehold && itemHousehold !== activeHousehold) {
      onMessage?.(t('tf.playOtherSystem', { gen: households.find((h) => h.id === itemHousehold)?.generation || '' }))
      return
    }
    if (!categoryPicks && (how === 'now' || how === 'replace')) onQueueReplaced?.()
    const done = await playItems(actions, group.filter((i) => i.uri), how,
                                 { hzone: playTarget(activeZone, hzone), service: categoryPicks ? null : service, from: activeZone?.local ? hzone : '' })
    if (done) {
      if (categoryPicks && (how === 'now' || how === 'replace')) onQueueReplaced?.()
      if (!categoryPicks) setChecked(new Map())
      onMessage?.(t(how === 'now' ? 'tf.playingNow' : how === 'next' ? 'tf.queuedNext' : how === 'replace' ? 'tf.replacedQueue' : 'tf.addedToQueue',
                    { title: group.length > 1 ? t.plural('common.items', group.length) : group[0].title }))
    }
  }
  const playAlbum = async (shuffle, force = false) => {
    if (!node.hzone || !node.uri) return
    if (queueEdited && !force) { setReplaceAsk({ shuffle }); return }
    onQueueReplaced?.()
    await actions.setAlbumShuffle(playTarget(activeZone, node.hzone), shuffle)
    await actions.setSource(playTarget(activeZone, node.hzone),
                            { uri: node.uri, metadata: node.metadata || '', service: node.service,
                              ...(activeZone?.local ? { from_zone: node.hzone } : {}), replace: true })
  }
  // The page's shuffle key only turns the room's shuffle on or off, as the
  // player's does; playing the album shuffled is Shuffle under Play.
  const playMode = activeZone?.transport?.play_mode || 'NORMAL'
  const shuffled = playMode.startsWith('SHUFFLE')
  const canShuffle = Boolean(activeZone) && activeZone.transport?.can_shuffle !== false
  const toggleShuffle = () => actions.setPlayMode(activeZone.uuid, shuffleToggled(playMode))
  const albumItem = () => ({ id: `${node.id}#album`, title: node.title, uri: node.uri, metadata: node.metadata || '', art: node.art, artist: node.artist,
                             is_container: true, item_type: node.kind, hzone: node.hzone, service: node.service })
  const toggleCheck = (item, position) => setChecked((previous) => {
    const next = new Map(previous)
    if (next.has(item.id)) next.delete(item.id)
    else next.set(item.id, { item, position })
    return next
  })
  const focusLastSelectedBrowseRow = () => {
    const selected = [...checked.values()].at(-1)
    const list = scroller.current
    const rows = browseRows(list)
    const row = rows.find((element) => element.dataset.browseKey === selected?.item.id) ||
      rows[Math.max(0, Math.min(rows.length - 1, (selected?.position ?? page.offset) - page.offset))]
    if (row) revealPanelRow(list, row)
    const target = browseRowEntry(row, rowActionByPage.current.get(entry)) ||
      panel.current?.querySelector('[data-browse-back]')
    target?.focus({ preventScroll: true })
    return target
  }
  const clearBrowseSelection = () => {
    focusLastSelectedBrowseRow()
    setLibraryMenuAnchor(null)
    setChecked(new Map())
  }

  // --- what to show -----------------------------------------------------------
  const items = libraryRows(node.id, page.items, libraryPrefs, t).filter((item) => !(node.pickCity && peek[item.id] === 'empty'))
  const isCollection = (node.kind === 'album' || node.kind === 'playlist') && !page.loading && !page.error && items.length > 0
  const showLibraryRows = !searching && !page.loading && !page.error && !page.needsLink
  const isLibraryObject = !node.service && /^[AS]:/.test(node.id)
  const canSelectLibraryRow = (item) => libraryCategorySelectable(item) && item.available !== false &&
    item.can_play !== false && (isQueueable(item) || (isLibraryObject && item.is_container))
  const selectedLibraryRows = [...checked.values()].sort((a, b) => a.position - b.position).map(({ item }) => item)
  const selectedCategories = selectedLibraryRows.length
  const runCategoryAction = (how, rows, origin) => {
    if (how === 'unselect') {
      setChecked(new Map())
      return
    }
    if (!node.hzone || !rows.length) return
    const picks = rows.map(playbackPick)
    return act(picks[0], how, picks, origin)
  }
  const rowsHolder = useRef(null)
  const lettered = !searching && !node.root && !isCollection && !/^SQ:\d/.test(node.id) && !node.virtual && !node.preset &&
    !items.some((item) => item.children?.length)
  const letterSource = !lettered ? null
    : node.service ? { sid: node.service, item: node.item ?? 'root', account: liveAccount, zone: node.hzone }
      : { library: node.id, zone: node.hzone }
  const rowsOf = React.useCallback(() => rowsHolder.current?.querySelectorAll(':scope > [data-item]'), [])
  const scrollToRow = React.useCallback((i) => {
    const rows = Array.from(rowsOf() || [])
    const row = rows.slice(i).find((element) => !element.hidden) ||
      rows.slice(0, i).findLast((element) => !element.hidden)
    const anchor = alphabetJump.current
    alphabetJump.current = null
    if (anchor && document.activeElement !== anchor) return
    row?.scrollIntoView({ block: 'start' })
    if (anchor) browseRowEntry(row)?.focus({ preventScroll: true })
  }, [rowsOf])
  const letterIndex = useLetterIndex({ rows: lettered ? items : [], offset: page.offset, total: page.total, more: page.more,
                                       done: page.done, jumpTo: page.jumpTo, source: letterSource, scrollTo: scrollToRow, rowsOf })
  const alphabetSection = lettered && letterIndex.show
  const alphabetEntry = () => {
    const letters = Array.from(panel.current?.querySelectorAll('.tf-letters-section button:not(:disabled)') || [])
    const previous = alphabetLetterByPage.current.get(entry)
    return letters.find((button) => button.dataset.letter === previous) || letters[0]
  }
  useKeepPlace(scroller, page.offset)
  useLayoutEffect(() => {
    const pending = previousLibraryRow.current
    if (!pending) return
    if (pending.entry !== entry || document.activeElement !== pending.control) {
      previousLibraryRow.current = null
      return
    }
    const rows = browseRows(scroller.current)
    const previous = rows[rows.indexOf(pending.row) - 1]
    if (previous) {
      previousLibraryRow.current = null
      libraryRowTarget(previous, pending.row, pending.control).focus()
    } else if (page.offset > 0) {
      // The pager ignores an earlier request while another page is in flight.
      // Try again when that page lands, as long as focus is still at the boundary.
      page.earlier?.()
    } else {
      previousLibraryRow.current = null
    }
  }, [entry, page.items, page.offset, page.earlier])
  const addSection = sections.find((section) => section.household.id === activeHousehold) || sections[0]
  const addService = () => {
    setServiceFilter('')
    focusByPage.current.set(entry, 'add-service')
    push({ id: '__addsvc', virtual: 'addServices', title: t('desk.browse.addServices'), glyph: 'plus',
           hh: addSection.household.id, hzone: addSection.hzone })
  }
  const atRoot = node.root && !searching
  const removal = node.id === 'FV:2' ? 'remove' : node.id === 'SQ:' ? 'deletePlaylist' : /^SQ:\d/.test(node.id || '') ? 'removeFromPlaylist' : null
  // A track dragged within a Sonos Playlist's page moves there.
  const playlistEditPending = useRef(null)
  const [plDrag, setPlDrag] = useState(null)
  const [plDrop, setPlDrop] = useState(null)
  const reorderable = /^SQ:\d+$/.test(node.id || '') && !searching
  const playlistTrackCount = reorderable && !page.loading && !page.error ? page.total : undefined
  const currentPlaylistDrag = () => !playlistEditPending.current &&
    plDrag?.entry === entry && plDrag.snapshot === page.items
  const reorderFor = (index, count) => (reorderable ? {
    mark: currentPlaylistDrag() ? (plDrop === index ? 'before' : plDrop === count && index === count - 1 ? 'after' : '') : '',
    onStart: (event) => {
      if (playlistEditPending.current) {
        event.preventDefault()
        return
      }
      event.dataTransfer.setData('text/plain', '')
      event.dataTransfer.effectAllowed = 'move'
      setPlDrag({ index, entry, snapshot: page.items })
      setPlDrop(null)
    },
    onOver: (event) => {
      if (!currentPlaylistDrag()) return
      event.preventDefault()
      const box = event.currentTarget.getBoundingClientRect()
      setPlDrop(event.clientY < box.top + box.height / 2 ? index : index + 1)
    },
    onDrop: async (event) => {
      if (!currentPlaylistDrag() || plDrop == null) return
      event.preventDefault()
      const from = plDrag.index
      const landing = plDrop > from ? plDrop - 1 : plDrop
      setPlDrag(null); setPlDrop(null)
      if (landing === from) return
      await movePlaylistRow(page.offset + from + 1, page.offset + landing + 1)
    },
    onEnd: () => { setPlDrag(null); setPlDrop(null) },
  } : null)
  const rowExtras = (item, index) => ({
    hzone: node.hzone, hh: node.hh, recent: node.virtual === 'recent', favorite: node.id === 'FV:2', radio: node.id === 'R:0/0' || node.id === 'R:0/1', playlist: node.id === 'SQ:',
    inPlaylist: /^SQ:\d/.test(node.id) ? node.id : '', position: index + 1,
    serviceLabel: item.service_label || item.service_name || serviceLabelFor(item, servicesByHh[node.hh]),
  })
  const openRow = (item, event) => {
    if (item.children?.length) browseInto(item, { preset: item.children })
    else open(item, event)
  }
  const canOpenRow = (item) => !libraryTrackList && !atRecentlyPlayed && item.available !== false && Boolean(
    (node.pickCity && peek[item.id] === 'final') || item.children?.length ||
    canOpenBrowseItem(item) || (node.id === 'FV:2' && item.browse_id && item.service_id))
  const listRows = showLibraryRows ? items.map((item, index) => {
    const canOpen = canOpenRow(item)
    const playable = canPlayBrowseItem(item, isLibraryObject)
    return { item, index, canOpen, hidden: !canOpen && !playable }
  }) : []
  const withRowActions = (row) => {
    if (row.hidden) return row
    const { item, index } = row
    return {
      ...row, canCheck: canSelectLibraryRow(item),
      actions: node.hzone ? browseRowActions(item, {
        atLibrary, isLibraryObject, atRecentlyPlayed, queueable: isQueueable(item),
        canPlayIn, isSavedFavorite: favoriteFor, removal,
        position: reorderable ? page.offset + index + 1 : undefined, total: page.total,
      }) : [],
    }
  }

  // Keep the full position index for focus and reordering. Resolve actions only for the rows we draw.
  const playlistRows = reorderable ? listRows.filter((row) => !row.hidden) : []
  const drawn = useRowWindow(playlistHolder, playlistRows.length)
  const renderedRows = (reorderable ? playlistRows.slice(drawn.from, drawn.to) : listRows).map(withRowActions)
  const visibleRowCount = reorderable ? playlistRows.length : listRows.filter((row) => !row.hidden).length
  const openRowsDirectly = !reorderable && !atLibrary && !atLibraryArtists &&
    Boolean(node.preset || (page.done && !page.offset)) && visibleRowCount > 0 &&
    renderedRows.every(({ hidden, canOpen, canCheck, actions }) =>
      hidden || (canOpen && !canCheck && !actions.length))

  const RowHolder = reorderable ? 'div' : React.Fragment
  const rowHolderProps = reorderable ? { ref: playlistHolder, className: 'tf-playlist-window' } : {}

  const focusPlaylistRow = (position, action, origin, step = 1) => {
    playlistFocus.current = { entry, position, action, origin, step }
    resolvePlaylistFocus()
  }
  const resolvePlaylistFocus = () => {
    const request = playlistFocus.current
    if (!request) return
    const index = request.step < 0
      ? playlistRows.findLastIndex((row) => page.offset + row.index <= request.position)
      : playlistRows.findIndex((row) => page.offset + row.index >= request.position)
    const before = request.position < page.offset
    const candidate = before ? null : playlistRows[index]
    const row = candidate && playlistHolder.current?.querySelector(`[data-playlist-position="${page.offset + candidate.index}"]`)
    if (finishPendingRowFocus(request, row, {
      valid: request.entry === entry && reorderable,
      allowDetached: true,
      cancel: () => { playlistFocus.current = null },
      focus: (row, action) => {
        revealPanelRow(scroller.current, row)
        browseRowEntry(row, action)?.focus({ preventScroll: true })
      },
    })) return
    if (before || index < 0) {
      if (before ? page.offset > 0 : !page.done) {
        if (before) page.earlier?.()
        else page.more?.()
      } else playlistFocus.current = null
    } else if (drawn.ready) drawn.scrollTo(index, 'center')
  }
  useLayoutEffect(resolvePlaylistFocus)

  const editPlaylist = async (write, focus, onSuccess) => {
    if (playlistEditPending.current) return
    const request = { entry, items: page.items, token: Symbol(), ...focus }
    playlistEditPending.current = request
    let refreshing = false
    try {
      if (await write()) {
        refreshing = true
        mutationFocus.current = request
        page.reload(request.token)
        onSuccess?.()
      } else onMessage?.(t('notice.error.title'))
    } finally {
      if (!refreshing) playlistEditPending.current = null
    }
  }
  const movePlaylistRow = (position, to, focus) => editPlaylist(
    () => actions.movePlaylistTrack(node.hzone, node.id, position, to),
    { index: to - 1, ...focus },
  )
  const rememberRemovalFocus = (item, origin) => {
    const rows = browseRows(scroller.current)
    mutationFocus.current = {
      entry, items: page.items, action: 'options', origin,
      index: reorderable ? item.position - 1 : Math.max(0, rows.findIndex((row) => row.dataset.browseKey === item.id)),
    }
  }
  const actOnRow = (item, index, action, origin) => {
    const pick = { ...item, ...rowExtras(item, page.offset + index) }
    if (action === 'moveUp' || action === 'moveDown') {
      const up = action === 'moveUp'
      const to = pick.position + (up ? -1 : 1)
      if (to >= 1 && to <= page.total) return movePlaylistRow(pick.position, to, { action, origin })
    } else if (ROW_REMOVALS.includes(action)) {
      if (action === 'removeFromPlaylist' && playlistEditPending.current) return
      setConfirmRemoval({ item: pick, action, origin, entry, snapshot: page.items })
    } else {
      runCategoryAction(action, [pick], origin)
    }
  }
  const closeNaming = () => {
    const origin = naming?.origin
    setNaming(null)
    if (origin) requestAnimationFrame(() => { if (origin.isConnected) origin.focus({ preventScroll: true }) })
  }
  useLayoutEffect(() => {
    const pending = mutationFocus.current
    // A paged read already in flight can update items before the edit refresh arrives.
    const playlistEdit = playlistEditPending.current
    if (playlistEdit && browsePage.reloadToken === playlistEdit.token) playlistEditPending.current = null
    if (!pending || pending === playlistEditPending.current ||
        (pending.entry === entry && (page.loading || page.items === pending.items))) return
    mutationFocus.current = null
    if (pending.entry !== entry || !showLibraryRows || !pending.origin) return
    const active = document.activeElement
    if (active !== pending.origin && !(active === document.body && !pending.origin?.isConnected)) return
    if (reorderable) {
      if (!page.items.length) {
        panel.current?.querySelector('[data-browse-back]')?.focus()
        return
      }
      const index = pending.action === 'options' ? Math.min(pending.index, page.offset + page.items.length - 1) : pending.index
      focusPlaylistRow(index, pending.action, active)
      return
    }
    const list = scroller.current
    const rows = browseRows(list)
    const row = rows[Math.min(pending.index, rows.length - 1)]
    if (row) revealPanelRow(list, row)
    ;(browseRowEntry(row, pending.action) || panel.current?.querySelector('[data-browse-back]'))?.focus({ preventScroll: true })
  }, [entry, page.items, showLibraryRows, browsePage.reloadToken])

  const returnToPage = (index) => {
    panel.current?.querySelector('[data-browse-back]')?.focus({ preventScroll: true })
    // The first page being removed holds the search that opened it.
    const saved = stack[index + 1].searchReturn
    returnToResults.current = saved ?? null
    if (saved) restoreSearch(saved.search)
    setStack(stack.slice(0, index + 1))
  }
  const back = () => {
    if (searching) {
      setTerm('')
      searchRef.current?.focus()
    } else if (stack.length > 1) {
      returnToPage(stack.length - 2)
    } else onClose?.()
  }
  const focusVisibleBrowseRow = (action = rowActionByPage.current.get(entry)) => {
    const list = scroller.current
    if (!list) return
    const row = preferredVisiblePanelRow(list, browseRows(list),
      (row) => row.dataset.browseKey === focusByPage.current.get(entry))
    ;(browseRowEntry(row, action) || panel.current?.querySelector('[data-browse-back]'))?.focus({ preventScroll: true })
  }
  usePanelNavigation(panel, {
    focusEntry: () => focusVisibleBrowseRow(),
    back,
  })
  const browseSearchControls = () => [...panel.current.querySelectorAll(
    '.tf-browse-search-row :is(button, input):not(:disabled)'
  )].filter((control) => control.tabIndex >= 0)
  const browseTopControls = () => [...panel.current.querySelectorAll('.tf-appbar-browse .tf-appbar-row button:not(:disabled)')]
  const browseCategoryControls = () => [...panel.current.querySelectorAll('[data-browse-search-categories] button:not(:disabled)')]
  const collectionActions = isCollection && !searching && (
    <CollectionActions t={t} playlist={node.kind === 'playlist'} onPlay={() => playAlbum(false)} onShuffle={() => playAlbum(true)}
      onAct={(how, origin) => runCategoryAction(how, [albumItem()], origin)} shuffled={shuffled} canShuffle={canShuffle}
      onToggleShuffle={toggleShuffle} />
  )
  const serviceFilterControls = () => [...panel.current.querySelectorAll('[data-service-filter] input')]
  const browseHeaderRows = () => [
    browseTopControls(), browseSearchControls(), browseCategoryControls(), serviceFilterControls(),
    [...panel.current.querySelectorAll('.tf-standard-selection-bar button')].filter((button) => button.getClientRects().length),
  ]
  const browseEntryHeaderRow = () => panelEntryHeaderRow(browseHeaderRows())
  const browseThumb = () => panel.current.querySelector('.tf-scrollbar:not([inert]) .tf-scroll-thumb')
  const browseCircuitAlphabet = () => browseSubpage ? alphabetEntry() : null
  const onBrowseKey = (event) => {
    if (event.defaultPrevented || !event.currentTarget.contains(event.target)) return
    const { target, key } = event
    if (key === 'Backspace' && !isTenfootTextEntry(target)) {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) back()
      return
    }
    const name = target.closest('[data-tenfoot-queue-section]')?.dataset.tenfootQueueSection
    if (!name && !target.matches('.tf-scroll-thumb')) return
    const row = target.closest('[data-browse-key]')
    const list = scroller.current
    const header = panel.current.querySelector('.tf-appbar-browse')
    const rows = () => browseRows(list)
    const pageControls = () => [...list.querySelectorAll('[data-browse-page-control] button:not(:disabled), [data-browse-page-control] input:not(:disabled)')]
    const listTarget = (action = rowActionByPage.current.get(entry)) => {
      const available = rows()
      const remembered = available.find((element) => element.dataset.browseKey === focusByPage.current.get(entry))
      return browseRowEntry(remembered || available[0], action) || pageControls()[0] || headerTarget()
    }
    const enterList = (preferred) => {
      if (!preferred && reorderable) {
        const remembered = playlistRows.find((candidate) => candidate.item.id === focusByPage.current.get(entry))
        if (remembered) {
          focusPlaylistRow(page.offset + remembered.index, rowActionByPage.current.get(entry), target)
          return
        }
      }
      ;(preferred || listTarget())?.focus()
    }
    const controls = (container) => [...container.querySelectorAll('button:not(:disabled), input:not(:disabled)')]
      .filter((control) => control.tabIndex >= 0)
    const rowControl = (element, action) => controls(element).find((control) =>
      (control.dataset.libraryAction) === action)
    const headerTarget = () => {
      const available = controls(header)
      return available.includes(libraryHeaderControl.current) ? libraryHeaderControl.current : available[0]
    }
    const focus = (element) => {
      event.preventDefault()
      event.stopPropagation()
      element?.focus()
    }
    const cycle = (elements, delta) => focus(elements[(elements.indexOf(target) + delta + elements.length) % elements.length])
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const vertical = key === 'ArrowUp' || key === 'ArrowDown'
    const delta = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1
    const moveFocus = (options = {}) => {
      focus()
      movePanelFocus({
        key, target, headerRows: browseHeaderRows(),
        thumb: browseThumb(), alphabet: browseCircuitAlphabet(), enterList,
        ...options,
      })
    }
    const inCategoryRow = target.closest('[data-browse-search-categories]')
    if (key === 'ArrowDown' && target.matches('[data-service-filter] input')) {
      focus(browseRowEntry(rows()[0]))
    } else if (name === 'header' && key === 'ArrowDown' && target.closest('.tf-browse-search-row') && browseCategoryControls().length) {
      const categories = browseCategoryControls()
      focus(categories.find((button) => button.getAttribute('aria-pressed') === 'true') || categories[0])
    } else if (target === searchRef.current && key === 'ArrowDown') {
      focus(serviceFilterControls()[0] || browseRowEntry(rows()[0]) || pageControls()[0] || list)
    } else if (target === list && vertical) {
      const categories = browseCategoryControls()
      focus(key === 'ArrowUp' ? categories.find((button) => button.getAttribute('aria-pressed') === 'true') ||
        categories[0] || searchRef.current : browseRowEntry(rows()[0]) || pageControls()[0])
    } else if (name === 'header' && key === 'ArrowUp' && inCategoryRow) {
      focus(searchRef.current)
    } else if (name === 'header' && key === 'ArrowDown' && inCategoryRow) {
      focus(browseHeaderRows().at(-1)[0] || browseRowEntry(rows()[0]) || pageControls()[0])
    } else if (name === 'header' && (horizontal || vertical) &&
               target.closest('.tf-appbar-row, .tf-browse-search-row, [data-browse-search-categories], .tf-collection-actions, [data-service-filter], .tf-standard-selection-bar')) {
      moveFocus()
    } else if (name === 'header' && key === 'ArrowDown') {
      focus(listTarget())
    } else if (key === ' ' && target.matches('input[type="checkbox"]')) {
      event.stopPropagation()
    } else if (name === 'alphabet' && vertical) {
      cycle(controls(target.closest('.tf-letters-section')), delta)
    } else if (name === 'alphabet' && key === 'Enter' && target.dataset.letter) {
      focus()
      if (event.repeat) return
      alphabetJump.current = target
      letterIndex.jump(target.dataset.letter)
    } else if (name === 'alphabet' && horizontal) {
      focus(key === 'ArrowLeft' ? browseThumb() || listTarget() : browseEntryHeaderRow()[0])
    } else if (row && target === row && key === 'Enter' && row.hasAttribute('data-item')) {
      if (row.hasAttribute('data-browse-direct-open') && !event.repeat) return
      focus(!event.repeat && (rowControl(row, 'open') || rowControl(row, 'now') || rowControl(row, 'checkbox') || controls(row)[0]))
    } else if (row?.dataset.playlistPosition !== undefined && vertical) {
      focus()
      const position = Number(row.dataset.playlistPosition)
      if (page.offset === 0 && position === playlistRows[0]?.index && key === 'ArrowUp') {
        movePanelFocus({ key, target, headerRows: browseHeaderRows(), rowControls: [target], firstRow: true })
      }
      else focusPlaylistRow(position + delta, target.dataset.libraryAction || (target.type === 'checkbox' ? 'checkbox' : undefined), target, delta)
    } else if (row && vertical) {
      const available = rows()
      const index = available.indexOf(row)
      if (index < 0) return
      const next = available[index + delta]
      if (!searching && !next && index === 0 && key === 'ArrowUp' && page.offset > 0) {
        focus()
        previousLibraryRow.current = { entry, row, control: target }
        page.earlier?.()
      } else {
        previousLibraryRow.current = null
        moveFocus({
          rowControls: [target], firstRow: index === 0,
          moveRow: () => { if (next) libraryRowTarget(next, row, target)?.focus() },
        })
      }
    } else if (horizontal && target.closest('.tf-collection-actions')) {
      moveFocus({ headerRows: [controls(target.closest('.tf-collection-actions')), []] })
    } else if (target.closest('[data-browse-page-control]') && (vertical || (horizontal && !isTenfootTextEntry(target)))) {
      const available = pageControls()
      const next = available[available.indexOf(target) + delta]
      focus(next || (delta > 0 ? listTarget() : headerTarget()))
    } else if (row && horizontal) {
      if (key === 'ArrowLeft' && target.type === 'checkbox' && target.checked) {
        focus(panel.current.querySelector('[data-selection-actions]') || headerTarget())
      } else {
        const rowControls = controls(row)
        moveFocus({ rowControls: rowControls.includes(target) ? rowControls : [] })
      }
    } else if (name === 'header' && !isTenfootTextEntry(target) && (horizontal || vertical)) {
      if (horizontal && target.matches('[role="radio"]')) return
      cycle(controls(header), delta)
    }
  }

  return (
    <div className="tf-page tf-browse" ref={panel} onKeyDownCapture={onBrowseKey} onFocus={(event) => {
      const row = event.target.closest('[data-browse-key]')
      if (!event.currentTarget.contains(event.target)) return
      if (previousLibraryRow.current?.control !== event.target) previousLibraryRow.current = null
      if (row) {
        focusByPage.current.set(entry, row.dataset.browseKey)
        if (row.hasAttribute('data-browse-buttons-only')) {
          rowActionByPage.current.set(entry, event.target.dataset.libraryAction || 'checkbox')
        }
      }
      if (event.target.dataset.letter && event.target.closest('.tf-letters-section')) {
        alphabetLetterByPage.current.set(entry, event.target.dataset.letter)
      }
      if (event.target.matches('.tf-appbar-browse button, .tf-appbar-browse input') &&
          !(pendingFocus.current === entry && event.target.hasAttribute('data-browse-back'))) {
        libraryHeaderControl.current = event.target
      }
    }}>
      <div className="tf-browse-page" data-library-search={scope?.library || undefined}>
        <header className="tf-appbar tf-appbar-browse" data-tenfoot-queue-section="header" aria-label={node.title || t('tf.nav.browse')}>
          <StandardPanelTitle className="tf-appbar-row tf-browse-title-row"
            title={playlistTrackCount !== undefined ? (
              <h2>{node.title} <span className="tf-browse-track-count">({t.plural('common.tracks', playlistTrackCount)})</span></h2>
            ) : !atRoot && !searching ? node.title || t('tf.nav.browse') : t('tf.nav.browse')}
            start={<IconButton data-browse-back label={t('common.back')} onClick={back}><I.Back /></IconButton>}
            supporting={!atRoot && !searching && stack.length > 2 && (
              <div className="tf-crumbs">
                {stack.slice(1, -1).map((entry, i) => (
                  <Button key={`${entry.id}-${i}`} variant="tonal" size="xs" className="tf-crumb" onClick={() => returnToPage(i + 1)}>{entry.title}</Button>
                ))}
              </div>
            )}
            end={(
              <div className="tf-browse-title-actions">
                {!atRoot && !searching && (
                  <>
                    {node.id === 'SQ:' && <IconButton label={t('desk.playlists.new')} onClick={() => setNaming({ kind: 'newPlaylist', origin: document.activeElement })}><I.Plus /></IconButton>}
                    {node.id === 'R:0/0' && <IconButton label={t('desk.radio.addNew')} onClick={onAddRadio}><I.Plus /></IconButton>}
                    {node.localRadio && <IconButton label={t('desk.radio.changeLocation')} onClick={() =>
                      push({ id: '__changeloc', virtual: 'changeLocation', title: t('desk.radio.changeLocation'),
                             service: node.service, hzone: node.hzone, hh: node.hh, icon: node.icon, serviceName: node.serviceName })}><I.Pin /></IconButton>}
                  </>
                )}
                <IconButton className="tf-browse-close" label={t('common.close')} onClick={() => onClose?.()}><I.Close /></IconButton>
              </div>
            )} />
          <div className="tf-browse-search-row">
            {node.kind === 'playlist' && collectionActions}
            {scope && (
              <Button className="tf-scope tf-browse-scope" variant="outlined" title={t('desk.search.scope')}
                      aria-label={t('desk.search.scope')} aria-haspopup="menu" aria-expanded={Boolean(scopeMenu)}
                      icon={scope.all ? <I.BrowseLine /> : scope.icon ? <img src={scope.icon} alt="" /> : scope.library ? <I.Library /> : localSearchIcon(scope)}
                      trailing={<I.Chevron />} onClick={(event) => setScopeMenu(event.currentTarget)}>
                {scope.all ? scope.name : null}
              </Button>
            )}
            <SearchBar ref={searchRef} value={term} onChange={setTerm} label={t('common.search')}
                     placeholder={scope && !scope.all ? t('desk.search.in', { service: scope.name }) : t('common.search')}
                     trailing={term ? <IconButton label={t('common.close')} onClick={() => setTerm('')}><I.Close /></IconButton> : null} />
            {atRoot && addSection && <Button data-browse-add variant="tonal" icon={<I.Plus />} aria-label={t('desk.browse.addServices')} onClick={addService}>{t('desk.browse.addServices')}</Button>}
          </div>
          {libraryCategories?.length > 0 && (
            <div className="tf-chips tf-library-search-categories" data-browse-search-categories>
              {libraryCategories.map((category) => (
                <Chip key={category.id} selected={selectedLibraryCategories.some(({ id }) => id === category.id)}
                      onClick={() => toggleLibraryCategory(category.id)}>{categoryLabel(category, t)}</Chip>
              ))}
            </div>
          )}
          {serviceSearchCategories.length > 0 && (
            <div className="tf-chips tf-service-search-categories" data-browse-search-categories>
              {serviceSearchCategories.map((category) => (
                <Chip key={category.id} selected={category.id === pickedCategory}
                      onClick={() => toggleServiceCategory(category.id)}>{categoryLabel(category, t)}</Chip>
              ))}
            </div>
          )}
          {addingServices && !searching && (
            <ServiceFilter value={serviceFilter} onChange={setServiceFilter} />
          )}
          {atRoot && !compact && (
            <SystemPicker households={households} value={systemFilter} onChange={onSystem} />
          )}
          {!searching && <StandardSelectionBar count={selectedCategories}
            open={Boolean(libraryMenuAnchor)}
            onOpen={setLibraryMenuAnchor} onClear={clearBrowseSelection} />}
        </header>

        <div className="tf-browse-list-area">
        <div className="tf-browse-viewport" ref={scroller} id={libraryListId} tabIndex={-1}
          role="group"
          aria-label={node.title || t('tf.nav.browse')}
          data-tenfoot-queue-section="queue">
        <div className="tf-browse-body" key={`${stack.length}:${node.id}`} data-motion={motion || undefined}>
          {searching ? (
            <SearchResults groupLibrary={selectedLibraryCategories.length > 1} allLabel={allLabel} search={search} scope={scope} pickedCategory={pickedCategory}
                           canPlayIn={(item, from = scope) => canPlayIn(item, from.hzone)}
                           onOpen={(item, from = scope) => {
                             if (!canOpenSearchResult(item)) return
                             const saved = item.kind === 'favorite'
                               ? favoriteTarget((servicesByHh[from.hh] || []).filter((service) => service.id === item.service_id),
                                   item, accountChoice[`${from.hh}:${item.service_id}`]) : null
                             const searchReturn = {
                               entry, search: captureSearch(),
                               top: scroller.current.scrollTop, key: item.id,
                             }
                             setTerm('')
                             push({ searchReturn, id: saved ? `${item.service_id}:${item.browse_id}` : item.id, title: item.title,
                                         service: saved ? item.service_id : from.library || from.local ? undefined : from.id,
                                         item: saved ? item.browse_id : item.id, hzone: from.hzone, hh: from.hh,
                                         account: saved?.account ?? from.account, gen: from.gen, icon: saved?.svc?.icon || from.icon,
                                         kind: saved?.kind || item.item_type, displayType: item.display_type || '', uri: item.uri, metadata: item.metadata, art: item.art, artist: item.artist, serviceName: from.name })
                           }}
                           onAct={(action, item, from = scope, origin) => {
                             const pick = { ...item, hzone: from.hzone, service: from.id, hh: from.hh }
                             act(pick, action, [pick], origin)
                           }} />
          ) : node.root ? (
            <SourceCards sections={sourceSections} t={t} opened={openedOther} onFold={toggleOther}
                         onOpen={(row, event) => openRoot(row, false, event)}
                         onAccounts={(row, event) => { event.preventDefault(); event.stopPropagation(); setAccountMenu({ row, anchor: event.currentTarget, x: event.clientX, y: event.clientY }) }} />
          ) : node.virtual === 'lineIn' ? (
            <LineInPage node={node} zones={zones} households={households} t={t}
                        canPlayIn={(item, zone) => canPlayIn(item, zone.uuid, zone.uuid)}
                        onPlayIn={(item, zone, origin) => openPlayIn({ items: [item], sourceZone: zone.uuid,
                          directZone: zone.uuid, title: item.title, origin })}
                        onPlay={(zone, item) => actions.setSource(zone.uuid, { uri: item.uri, metadata: '' })} />
          ) : addingServices ? (
            <AddServicesPage node={node} servicesRaw={servicesRaw} filter={serviceFilter} t={t}
              systemName={households.length > 1 ? households.find((household) => household.id === node.hh)?.generation : ''}
              onPick={(preset) => onLinkService?.({ ...preset, fromBrowse: true })} />
          ) : node.virtual === 'changeLocation' ? (
            <div className="tf-card tf-card-filled tf-list" data-browse-page-control>
              <ListItem leading={<span className="tf-li-glyph"><I.Pin /></span>} headline={t('desk.radio.enterZip')} onClick={() => setNaming({ kind: 'zip', origin: document.activeElement })} />
              <ListItem leading={<span className="tf-li-glyph"><I.Folder /></span>} headline={t('desk.radio.pickCity')} trailing={<I.Chevron />}
                        onClick={() => push({ id: 'r0', item: 'r0', service: node.service, title: t('desk.radio.pickCity'), hzone: node.hzone, hh: node.hh, icon: node.icon, pickCity: true, serviceName: node.serviceName })} />
            </div>
          ) : (
            <>
              {((isCollection && !reorderable) || page.needsLink) &&
                <PageHead node={node} liveAccount={liveAccount} page={page} t={t} onLinkService={onLinkService}
                  isCollection={isCollection && !reorderable} actions={collectionActions} count={items.length} />}
              <div className="tf-rows" ref={rowsHolder}>
                {atRecentlyPlayed && zones[historyZone]?.name &&
                  <p className="tf-muted">{t('tf.forRoom', { room: zones[historyZone].name })}</p>}
                {page.loading && <Skeleton label={t('desk.browse.loading')} kind="list" rows={6} />}
                {page.error && <p className="tf-error">{page.error}</p>}
                {showLibraryRows && node.service === 254 && node.item === 'root' && [
                  ['R:0/0', t('desk.radio.myStations'), false],
                  ['R:0/1', t('desk.radio.myShows'), false],
                  [radioLocation.node || 'local', radioLocation.city ? t('desk.radio.localRadioIn', { city: radioLocation.city }) : t('desk.radio.localRadio'), true],
                ].map(([id, title, viaService]) => (
                  <Button key={id} data-browse-key={id} variant="tonal" icon={<I.Radio />}
                    onClick={() => push(viaService
                      ? { id, title, item: id, service: node.service, hzone: node.hzone, hh: node.hh, icon: node.icon, serviceName: node.serviceName, localRadio: true }
                      : { id, title, hzone: node.hzone, hh: node.hh, glyph: 'tunein' })}>{title}</Button>
                ))}
                {page.offset > 0 && <MoreRows onMore={page.earlier} count={page.items.length} />}
                {showLibraryRows && !visibleRowCount && node.service !== 254 && <Empty icon={<I.Folder />} title={t('desk.browse.empty')} />}
                {/* Preserve source positions for alphabet jumps without rendering inert rows. */}
                <RowHolder {...rowHolderProps}>
                  {reorderable && <RowGap lead height={drawn.lead} rows={drawn.from} />}
                  {renderedRows.map(({ item, index, hidden, canOpen, canCheck, actions: rowActions }) => hidden ? (
                    <span key={item.id} data-item hidden />
                  ) : (
                    <ItemRow key={item.id} item={item} node={node} t={t} categoryOpen={canOpen}
                      directOpen={openRowsDirectly} buttonsOnly={browseSubpage && !openRowsDirectly} displayTypes={page.displayTypes} checked={checked.has(item.id)}
                      onCheck={canCheck ? () => toggleCheck(item, page.offset + index) : undefined}
                      onOpen={canOpen ? (event) => openRow(item, event) : undefined}
                      categoryActions={rowActions}
                      onCategoryAction={node.hzone ? (action, origin) => actOnRow(item, index, action, origin) : undefined}
                      playlistPosition={reorderable ? page.offset + index : undefined} reorder={reorderFor(index, items.length)} />
                  ))}
                  {reorderable && <RowGap height={drawn.tail} />}
                </RowHolder>
                <MoreRows onMore={page.more} count={page.items.length} />
              </div>
            </>
          )}
        </div>
        </div>
        <Scrollbar key={stack.length + ":" + node.id} viewportRef={scroller} viewportId={libraryListId}
          label={searching ? t('common.search') : node.title || t('tf.nav.browse')} content={searching ? search : node.root ? sourceSections.reduce((count, section) => count + section.rows.length, 0) : showLibraryRows ? items.length : 0}
          onReturn={() => focusVisibleBrowseRow(browseSubpage ? 'last' : undefined)}
          onArrowRight={() => (browseCircuitAlphabet() || browseEntryHeaderRow()[0])?.focus()} />
        {alphabetSection && <LetterBar index={letterIndex} label={t('common.jumpToLetter')} loading={t('desk.browse.loading')} />}
        </div>
      </div>

      {!searching && libraryMenuAnchor && selectedCategories > 0 && (
        <Menu className="tf-standard-selection-menu" anchor={libraryMenuAnchor} onClose={() => setLibraryMenuAnchor(null)}>
          {LIBRARY_SELECTION_ACTIONS.map(([action, label, Icon]) => (
            <MenuItem key={action} icon={<Icon />} disabled={action !== 'unselect' && !node.hzone}
              onSelect={() => {
                if (action === 'unselect') {
                  clearBrowseSelection()
                  return
                }
                const origin = focusLastSelectedBrowseRow()
                setLibraryMenuAnchor(null)
                runCategoryAction(action, selectedLibraryRows, origin)
              }}>{t(label)}</MenuItem>
          ))}
        </Menu>
      )}

      {scopeMenu && (
        <Menu anchor={scopeMenu} onClose={() => setScopeMenu(null)} title={t('desk.search.scope')}>
          <div className="tf-menu-scroll">
            {searchScopes.map((s) => (
              <MenuItem key={s.key} checked={scope?.key === s.key} icon={s.all ? <I.BrowseLine /> : s.icon ? <img src={s.icon} alt="" className="tf-menu-img" /> : localSearchIcon(s)}
                        onSelect={() => {
                          selectScope(s)
                          setScopeMenu(null)
                          searchRef.current?.focus()
                        }}>
                {s.all ? s.name : <>{(s.accounts > 1 || scopes.filter((o) => o.id === s.id).length > 1) && s.nickname ? `${s.name} (${s.nickname})` : s.name}{scopes.some((o) => !o.all && o.hh !== s.hh) ? ` · ${s.gen}` : ''}</>}
              </MenuItem>
            ))}
          </div>
        </Menu>
      )}
      {accountMenu && (
        <Menu anchor={accountMenu.anchor} x={accountMenu.x} y={accountMenu.y} align="right" onClose={() => setAccountMenu(null)} title={accountMenu.row.title}>
          {[...accountMenu.row.accounts].sort((a, b) => (a.nickname || '').localeCompare(b.nickname || '', undefined, { sensitivity: 'base' })).map((account) => (
            <MenuItem key={`${account.account_id ?? ''}`} icon={<I.Person />} checked={(account.account_id ?? '') === accountMenu.row.account}
                      onSelect={() => { accountMenu.anchor?.focus(); pickAccount(`${accountMenu.row.hh}:${accountMenu.row.service}`, account.account_id ?? ''); setAccountMenu(null) }}>
              {account.nickname || accountMenu.row.title}
            </MenuItem>
          ))}
        </Menu>
      )}
      {menu && <ActionMenu item={menu.item} x={menu.x} y={menu.y} anchor={menu.anchor} align={menu.align} onClose={() => setMenu(null)} onAct={(how) => {
        if (menu.anchor && how !== 'removeFromPlaylist' && ROW_REMOVALS.includes(how)) rememberRemovalFocus(menu.item, menu.anchor)
        act(menu.item, how)
      }}
                           canUnselect={checked.size > 0} playInAvailable={canPlayIn(menu.item)} saved={savedFavorite} t={t} />}
      {playIn && <PlayIn title={playIn.title} targets={destinations(playIn)} zones={zones} onPlay={playInRoom} onClose={closePlayIn} />}
      {addTo && <AddToPlaylistSheet {...addTo} onClose={() => setAddTo(null)}
        onExit={() => { setAddTo(null); onClose?.() }} onMessage={onMessage} />}
      {confirmRemoval && (() => {
        const { item, action, origin } = confirmRemoval
        const title = t(action === 'deletePlaylist' ? 'desk.playlists.delete' :
          action === 'removeFromPlaylist' ? 'desk.playlists.removeSong' : 'desk.favorites.remove')
        return <Confirm title={title} body={item.title} action={title} danger icon={<I.Trash />} focusCancel
          onClose={() => setConfirmRemoval(null)} onConfirm={() => {
            setConfirmRemoval(null)
            if (action === 'removeFromPlaylist') {
              if (playlistEditPending.current || entry !== confirmRemoval.entry || page.items !== confirmRemoval.snapshot) return
            } else rememberRemovalFocus(item, origin)
            act(item, action, null, origin)
          }} />
      })()}
      {naming?.kind === 'favorite' && (
        <Confirm title={t('desk.favorites.rename')} body={t('desk.favorites.renameBody')} action={t('common.ok')} icon={<I.Edit />}
                 input={{ initial: naming.item.title || '', explicitEdit: true, label: t('desk.favorites.rename') }} onClose={closeNaming}
                 onConfirm={async (title) => { const target = naming.item; closeNaming(); const done = await actions.renameFavorite(target.hzone || node.hzone, target.id, target.title, title); if (done) { setRefresh((v) => v + 1); onFavoritesChanged?.() } }} />
      )}
      {(naming?.kind === 'playlist' || naming?.kind === 'newPlaylist') && (
        <Confirm title={naming.kind === 'newPlaylist' ? t('desk.playlists.nameTitle') : t('desk.playlists.rename')} icon={<I.Playlist />}
                 body={naming.kind === 'newPlaylist' ? undefined : t('desk.playlists.renameBody')} action={t('common.ok')}
                 input={{ initial: naming.kind === 'newPlaylist' ? '' : naming.item.title, label: t('desk.playlists.nameTitle'), hideLabel: naming.kind === 'newPlaylist', explicitEdit: naming.kind !== 'newPlaylist' }} onClose={closeNaming}
                 onConfirm={async (title) => {
                   const target = naming; closeNaming()
                   const done = target.kind === 'newPlaylist' ? await actions.createPlaylist(node.hzone, title) : await actions.renamePlaylist(target.item.hzone || node.hzone, target.item.id, target.item.title, title)
                   if (done) setRefresh((v) => v + 1)
                 }} />
      )}
      {naming?.kind === 'zip' && (
        <Confirm title={t('desk.radio.enterZip')} body={t('desk.radio.zipBody')} action={t('common.ok')} icon={<I.Pin />} input={{ initial: '', label: t('desk.radio.enterZip') }} onClose={closeNaming}
                 onConfirm={async (zip) => {
                   closeNaming()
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
        <Confirm title={t('desk.update.title')} body={<SpeakerUpdateNotice households={households} pending={[{ household: updateAsk.hh, update: updateAsk.update }]} />} icon={<I.Update />}
                 action={t('desk.update.start')} cancelLabel={t('desk.update.notNow')} onClose={() => setUpdateAsk(null)}
                 onConfirm={async () => {
                   const ask = updateAsk
                   setUpdateAsk(null)
                   const done = await api.startSoftwareUpdate(ask.hh).catch(() => null)
                   if (done?.started?.length) { onMessage?.(t('desk.update.started')); speakerUpdates.clear(ask.hh) }
                 }} />
      )}
      {replaceAsk && (
        <Confirm title={t('desk.queue.editedTitle')} body={t('desk.queue.editedBody')} action={t('desk.queue.playAnyway')} icon={<I.Queue />} onClose={() => setReplaceAsk(null)}
                 onConfirm={() => { const ask = replaceAsk; setReplaceAsk(null); playAlbum(ask.shuffle, true) }} />
      )}
    </div>
  )
}

// The root: every source as a card, one block per system. A system whose
// rooms are not the one in view folds away until opened.
function browseRowEntry(row, action) {
  const options = action === 'options' && row?.querySelector('[data-row-options]:not(:disabled)')
  if (options) return options
  if (!row?.hasAttribute('data-browse-buttons-only')) return row
  const controls = [...row.querySelectorAll('button:not(:disabled), input:not(:disabled)')]
  if (row.hasAttribute('data-browse-search-result')) action = undefined
  if (action === 'first') return controls[0]
  if (action === 'last') return controls.at(-1)
  return controls.find((control) => (control.dataset.libraryAction || 'checkbox') === action) ||
    controls.find((control) => control.dataset.libraryAction === 'open') ||
    controls.find((control) => control.dataset.libraryAction === 'now') || controls[0]
}

function libraryRowTarget(next, row, control) {
  if (control === row || next.hasAttribute('data-browse-search-result')) return browseRowEntry(next)
  const action = control.dataset.libraryAction
  const matching = action ? next.querySelector(`[data-library-action="${action}"]:not(:disabled)`)
    : next.querySelector('input[type="checkbox"]:not(:disabled)')
  return matching || next.querySelector('[data-library-action="open"]:not(:disabled)') || browseRowEntry(next)
}

function browseRows(root) {
  return Array.from(root?.querySelectorAll('[data-browse-key]') || []).filter((row) =>
    (row.tabIndex >= 0 || (row.hasAttribute('data-browse-buttons-only') && browseRowEntry(row))) && !row.matches(':disabled') && row.getAttribute('aria-disabled') !== 'true' && row.getClientRects().length > 0)
}

function SourceCards({ sections, onOpen, onAccounts, opened, onFold, t }) {
  const sources = sections.flatMap((section) => section.rows)
  const openRowsDirectly = sources.length > 0 && sources.every((row) => !row.playable && !row.accounts)
  return (
    <div className="tf-sourcecards">
      {sections.map((section) => {
        const shut = section.otherSystem && !opened.has(section.household.id)
        return (
          <section key={section.household.id} className="tf-sourcecards-system" data-dim={section.otherSystem || undefined}>
            {section.header && (
              <header className="tf-sourcecards-head">
                <h2 className="tf-title-l">{section.header}</h2>
                {section.otherSystem && (
                  <>
                    <span className="tf-muted">{t('tf.otherSystem', { gen: section.header })}</span>
                    <IconButton data-browse-key={section.household.id + ':system'} aria-expanded={!shut}
                      label={t(shut ? 'desk.queue.expand' : 'desk.queue.collapse')} onClick={() => onFold(section.household.id)}>
                      {shut ? <I.ChevronDown /> : <I.ChevronUp />}
                    </IconButton>
                  </>
                )}
              </header>
            )}
            {!shut && (
              <div className="tf-sourcecards-grid">
                {section.rows.map((row) => {
                  const Glyph = GLYPHS[row.glyph] || I.Note
                  return (
                    <div key={row.id} className="tf-sourcecard" data-item data-browse-key={section.household.id + ':' + row.id}
                         role={openRowsDirectly ? 'button' : 'group'} aria-label={row.title}
                         tabIndex={row.disabled ? -1 : 0} aria-disabled={row.disabled || undefined}
                         data-browse-direct-open={openRowsDirectly || undefined}
                         onClick={(event) => onOpen(row, event)}
                         onKeyDown={(event) => {
                           if (!openRowsDirectly || event.target !== event.currentTarget || event.key !== 'Enter') return
                           event.preventDefault()
                           if (!event.repeat) onOpen(row, event)
                         }}
                         onContextMenu={row.disabled ? undefined : row.playable ? (event) => onOpen(row, event) : row.accounts ? (event) => onAccounts(row, event) : undefined}>
                      <span className="tf-state" aria-hidden="true" />
                      {!openRowsDirectly && <StandardRowStart action={
                        <IconButton size="xs" disabled={row.disabled}
                          label={row.playable ? t('common.play') : row.title}
                          data-library-action={row.playable ? 'now' : 'open'} onClick={(event) => { event.stopPropagation(); onOpen(row, event) }}>
                          {row.playable ? <I.Play /> : <I.Chevron />}
                        </IconButton>
                      } />}
                      <span className="tf-caution-anchor">
                        <span className="tf-sourcecard-icon" style={{ clipPath: KIND_SHAPES.service }}>
                          {row.icon ? <img src={row.icon} alt="" /> : <Glyph />}
                        </span>
                        {row.caution && <CautionBadge kind={row.caution} title={t(`services.caution.${row.caution}`, { gen: row.gen ?? 'S1' })} />}
                      </span>
                      <span className="tf-sourcecard-title">{row.title}</span>
                      {row.sub && <span className="tf-sourcecard-sub">{row.sub}</span>}
                      {!openRowsDirectly && row.accounts && !row.disabled && <div className="tf-sourcecard-controls" onClick={(event) => event.stopPropagation()}>
                        <IconButton size="xs" label={t('desk.browse.switchAccount')} data-library-action="account"
                                    onClick={(event) => onAccounts(row, event)}><I.Person /></IconButton>
                      </div>}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

function CollectionActions({ t, playlist, onPlay, onShuffle, onAct, shuffled, canShuffle, onToggleShuffle }) {
  const options = ['next', 'add', 'replace'].map((id) => {
    const [label, Icon] = ROW_ACTION_BUTTONS[id]
    return { id, label: t(label), icon: <Icon />, select: (origin) => onAct(id, origin) }
  })
  if (playlist) {
    return (
      <>
        <IconButton size="xs" label={t('common.play')} onClick={onPlay}><I.Play /></IconButton>
        <StandardRowOptions actions={options} />
      </>
    )
  }
  return (
    <div className="tf-collection-actions" data-browse-page-control>
      <SplitButton label={t('common.play')} icon={<I.Play />} onClick={onPlay} menuLabel={t('desk.browse.actions')} size="m">
        {(close) => (
          <>
            <MenuItem icon={<I.Shuffle />} onSelect={() => { close(); onShuffle() }}>{t('common.shuffle')}</MenuItem>
            {options.map(({ id, label, icon, select }) => (
              <MenuItem key={id} icon={icon} onSelect={() => { close(); select() }}>{label}</MenuItem>
            ))}
          </>
        )}
      </SplitButton>
      <IconButton variant="toggle" size="m" label={t('common.shuffle')} selected={shuffled}
        disabled={!canShuffle} onClick={onToggleShuffle}><I.Shuffle /></IconButton>
    </div>
  )
}

function PageHead({ node, liveAccount, page, t, onLinkService, isCollection, actions, count }) {
  return (
    <>
      {isCollection ? (
        <header className="tf-collection">
          {node.kind !== 'playlist' && <ShapeArt src={node.art} shape={node.kind === 'album' ? SHAPES.softSquare : SHAPES.cookie12} size={220} fallback={node.kind === 'album' ? 'disc' : 'playlist'} className="tf-collection-art" />}
          <div className="tf-collection-text">
            <p className="tf-overline">{t(node.kind === 'album' ? 'common.kind.album' : 'common.kind.playlist')}</p>
            <h1 className="tf-display-s">{node.title}</h1>
            <p className="tf-muted">{[node.artist, t.plural('common.tracks', count)].filter(Boolean).join(' · ')}</p>
            {node.kind !== 'playlist' && actions}
          </div>
        </header>
      ) : null}
      {page.needsLink && (
        <div className="tf-banner" data-browse-page-control>
          <CautionBadge kind="sonos" size="large" logo={node} title={t('services.caution.sonos', { gen: node.gen ?? 'S1' })} />
          <div>
            <strong>{t('services.needsSonora.title')}</strong>
            <p>{t('desk.browse.needsLink.body', { service: node.serviceName || node.title, gen: node.gen ?? 'S1' })}</p>
            <Button variant="filled" size="xs" icon={<I.Link />} onClick={() => onLinkService?.({ sid: node.service, householdId: node.hh, name: node.serviceName || node.title, account: liveAccount })}>
              {t('desk.browse.needsLink.action', { service: node.serviceName || node.title })}
            </Button>
          </div>
        </div>
      )}
    </>
  )
}

// The service's DisplayType decides what a row says beyond its title: its
// Lines name the fields. A row naming no display type shows its title alone
// whatever summary it carries. A container whose type has lines but no
// DisplayMode reads them on one line; a playable row reads them under the
// title. Tracks and albums keep the artist line without any map.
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
  // A track on such a page reads by its title alone too: Plex's copies of a song, each an artist-typed
  // "Music / on <server>" container, show it so in both S1 apps (2026-10-02, 2026-10-03).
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

function LetterBar({ index, label, loading }) {
  const drag = useLetterDrag(index.jump)
  return (
    <div className="tf-letters-section" role="group" aria-label={label} data-tenfoot-queue-section="alphabet">
      <nav className="tf-letters" aria-label={label} aria-busy={index.pending || undefined} {...drag}>
        {index.letters.map(({ letter, present }) => (
          <button key={letter} type="button" data-letter={letter} data-loading={(index.pending && index.active === letter) || undefined}
            data-dim={!present || undefined} disabled={!present} aria-current={(index.active === letter) || undefined}
            onClick={(event) => { if (!event.detail) index.jump(letter) }}>{letter}</button>
        ))}
        {index.pending && <span className="tf-letter-hud" role="status" aria-label={label + ' ' + loading}>{index.active}</span>}
      </nav>
    </div>
  )
}

function BrowseRowText({ title, subtitle, explicit, t }) {
  return (
    <span className="tf-row-text">
      <span className="tf-row-title">
        <span>{title}</span>
        {explicit && <I.Explicit className="tf-explicit" role="img" aria-label={t('common.explicit')} />}
      </span>
      {subtitle && <span className="tf-row-sub">{subtitle}</span>}
    </span>
  )
}

function ItemRow({ item, node, t, displayTypes = {}, checked, onCheck, onOpen, reorder = null, kindLabel = '', categoryOpen = true, directOpen = false, categoryActions = [], onCategoryAction, buttonsOnly = false, playlistPosition }) {
  const favorite = item.kind === 'favorite'
  const unavailable = favorite && item.available === false
  const restricted = !favorite && !item.is_container && item.can_play === false
  const radio = node.id === 'R:0/0' || node.id === 'R:0/1'
  const playlist = node.id === 'SQ:'
  const sub = [kindLabel, subtitleOf(item, node, t, displayTypes)].filter(Boolean).join(' · ')
  const typed = linesOf(item, displayTypes)
  const titleText = typed?.inline ? `${item.title} / ${typed.second}` : item.title
  const seconds = typeof item.duration === 'number' ? item.duration : parseDuration(item.duration)
  const duration = Number.isFinite(seconds) && seconds >= 1 ? formatDuration(seconds) : ''
  const rowDisabled = !categoryOpen && !onCheck && !(onCategoryAction && categoryActions.some(({ disabled }) => !disabled))
  const selection = onCheck && (
    <label className="tf-check" title={t('desk.browse.select')}>
      <input type="checkbox" checked={checked} onChange={onCheck} onKeyDown={(event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        if (!event.repeat) onCheck()
      }} aria-label={`${t('desk.browse.select')}: ${item.title}`} />
      <span aria-hidden="true"><I.Check /></span>
    </label>
  )
  const openButton = categoryOpen && !directOpen && (
    <IconButton size="xs" label={item.title}
      data-library-action="open" onClick={onOpen}><I.Chevron /></IconButton>
  )
  const primaryAction = !openButton && onCategoryAction && categoryActions.find(({ id, disabled }) => id === 'now' && !disabled)
  const moveActions = onCategoryAction && playlistPosition !== undefined
    ? categoryActions.filter(({ id }) => id === 'moveUp' || id === 'moveDown') : []
  const additionalActions = onCategoryAction
    ? categoryActions.filter((action) => action !== primaryAction && !moveActions.includes(action)) : []
  const actionButton = ({ id, disabled }) => {
    const [label, Icon] = ROW_ACTION_BUTTONS[id]
    return (
      <IconButton key={id} size="xs" label={t(label)} data-library-action={id} disabled={disabled}
        onClick={(event) => onCategoryAction(id, event.currentTarget)}><Icon /></IconButton>
    )
  }
  return (
    <div className="tf-row" data-item data-browse-key={item.id} data-playlist-position={playlistPosition} data-browse-search-result={node.id === 'search' || undefined} data-browse-direct-open={directOpen || undefined} data-browse-buttons-only={buttonsOnly || undefined} role={buttonsOnly ? undefined : 'button'} tabIndex={buttonsOnly ? undefined : 0} data-checked={checked || undefined}
         data-restricted={restricted || undefined}
         draggable={Boolean(reorder) || undefined} onDragStart={reorder?.onStart} onDragOver={reorder?.onOver}
         onDrop={reorder?.onDrop} onDragEnd={reorder?.onEnd} data-drop={reorder?.mark || undefined}
         aria-disabled={rowDisabled || undefined} title={item.stream_show || (!item.is_container && item.album) || undefined}
         onClick={rowDisabled ? undefined : (event) => {
           if (event.target.closest('.tf-standard-row-start')) return
           if (onOpen) onOpen(event)
           else browseRowEntry(event.currentTarget)?.focus({ preventScroll: true })
         }}
         onKeyDown={(event) => {
           if (event.key === 'Enter' && event.target === event.currentTarget) { event.preventDefault(); onOpen?.(event) }
         }}>
      <span className="tf-state" aria-hidden="true" />
      <StandardRowStart selection={selection} action={openButton || (primaryAction && actionButton(primaryAction))} />
      <span className={cx('tf-row-art', item.item_type === 'artist' && 'tf-row-art-round')}>
        {restricted ? <I.Prohibit role="img" aria-label={t('common.restricted')} />
          : unavailable ? <I.Warning />
          : (favorite && !item.uri && !item.art) ? <I.Folder />
          : radio && !item.art ? <I.Radio />
          : playlist ? <I.Playlist />
          : <Art src={item.art} size={48} fallback={genericArt(item)} />}
      </span>
      <BrowseRowText title={titleText} subtitle={sub} explicit={item.explicit} t={t} />
      {duration && <span className="tf-row-dur">{duration}</span>}
      <span className="tf-row-tools" onClick={(event) => event.stopPropagation()}>
        {moveActions.map(({ id, disabled: unavailable }) => (
          <StandardRowMoveButton key={id} direction={id === 'moveUp' ? -1 : 1}
            unavailable={unavailable} data-library-action={id}
            onMove={(origin) => onCategoryAction(id, origin)} />
        ))}
        {additionalActions.length > 0 && (
          <StandardRowOptions data-library-action="options" actions={additionalActions.map(({ id, disabled }) => {
            const [label, Icon] = ROW_ACTION_BUTTONS[id]
            return {
              id, label: t(label), icon: <Icon />, disabled, buttonProps: { 'data-library-action': id },
              select: (origin) => onCategoryAction(id, origin),
            }
          })} />
        )}
      </span>
    </div>
  )
}

function SearchResultRow({ item, t, displayTypes, kindLabel, directOpen, onOpen, onAct, playInAvailable }) {
  const opens = Boolean(canOpenSearchResult(item))
  const rowActions = browseRowActions(item, { search: true, queueable: isQueueable(item), canPlayIn: () => playInAvailable })
  return <ItemRow item={item} node={{ id: 'search' }} t={t} displayTypes={displayTypes} kindLabel={kindLabel}
                  categoryOpen={opens} directOpen={directOpen} buttonsOnly={!directOpen && (opens || rowActions.length > 0)}
                  onOpen={opens ? onOpen : undefined} categoryActions={rowActions} onCategoryAction={onAct} />
}

function localSearchIcon(source) {
  if (source.local === 'playlists') return <I.Playlist />
  if (source.local === 'favorites') return <I.Star />
  if (source.local === 'recent') return <I.Clock />
  return <I.Search />
}

function SearchResults({ search, scope, pickedCategory, canPlayIn, onOpen, onAct, allLabel, groupLibrary }) {
  const { t } = useI18n()
  const canOnlyOpen = (item) => canOpenSearchResult(item) && !canPlayBrowseItem(item) && !item.favorite_uri
  if (scope?.all) {
    const byKey = new Map((search.sections || []).map((section) =>
      [section.scope.key, { ...section, items: section.items.filter(isUsableSearchResult) }]))
    const order = (search.order || [])
    const shown = [...byKey.values()].filter((section) => section.items.length).sort((a, b) => order.indexOf(a.scope.key) - order.indexOf(b.scope.key))
    const multi = new Set(shown.map((section) => section.scope.hh)).size > 1
    const directOpen = shown.every(({ items }) => items.slice(0, 6).every(canOnlyOpen))
    return (
      <div className="tf-results">
        <p className="tf-overline">{allLabel}</p>
        <h1 className="tf-headline">{t('desk.browse.results', { query: search.term })}</h1>
        {shown.map(({ scope: from, items, displayTypes }) => (
          <section key={from.key} className="tf-results-service">
            <h2 className="tf-results-head">
              <span className="tf-results-icon">{from.icon ? <img src={from.icon} alt="" /> : <I.Radio />}</span>
              <span>{from.nickname && from.nickname !== from.name ? `${from.name} (${from.nickname})` : from.name}{multi ? ` · ${from.gen}` : ''}</span>
            </h2>
            <div className="tf-rows">
              {items.slice(0, 6).map((item, index) => (
                <SearchResultRow key={`${from.key}-${item.id}-${index}`} item={item} t={t} displayTypes={displayTypes}
                                 directOpen={directOpen} kindLabel={kindOf(item, item.searchCategory, t)} onOpen={() => onOpen(item, from)}
                                 playInAvailable={canPlayIn(item, from)} onAct={(action, origin) => onAct(action, item, from, origin)} />
              ))}
            </div>
          </section>
        ))}
        {search.loading && <Skeleton label={t('desk.browse.loading')} kind="list" rows={6} />}
        {!search.loading && !shown.length && search.term && (
          <Empty icon={<I.Search />} title={(search.sections?.length && search.sections.every((section) => section.error)
            ? search.sections[0].error : '') || t('desk.browse.noResults', { query: search.term })} />
        )}
      </div>
    )
  }
  const categories = search.categories.map((cat) => ({
    ...cat,
    items: cat.items.filter(isUsableSearchResult).map((item) => {
      if (!scope?.library || !scope.hzone || item.uri || !item.is_container ||
          item.can_play === false || !/^[AS]:/.test(item.id)) return item
      return { ...item, uri: `x-rincon-playlist:${scope.hzone}#${item.id}` }
    }),
  }))
    .filter((cat) => cat.items.length)
  const directOpen = categories.every(({ items }) => items.every(canOnlyOpen))
  return (
    <div className="tf-results">
      <p className="tf-overline">{t('desk.search.in', { service: scope?.name || '' })}</p>
      <h1 className="tf-headline">{t('desk.browse.results', { query: search.term })}</h1>
      {search.loading && <Skeleton label={t('desk.browse.loading')} kind="list" rows={6} />}
      {search.error && <p className="tf-error">{search.error}</p>}
      {!search.loading && !search.error && categories.length === 0 && search.term && <Empty icon={<I.Search />} title={t('desk.browse.noResults', { query: search.term })} />}
      {categories.map((cat) => {
        const rows = (
          <div key={cat.id} className="tf-rows">
            {cat.items.map((item, index) => (
              <SearchResultRow key={`${cat.id}-${item.id}-${index}`} item={item} t={t} displayTypes={search.displayTypes}
                               directOpen={directOpen} kindLabel={scope?.library || pickedCategory ? '' : kindOf(item, cat, t)}
                               onOpen={() => onOpen(item)} playInAvailable={canPlayIn(item)} onAct={(action, origin) => onAct(action, item, scope, origin)} />
            ))}
          </div>
        )
        return groupLibrary ? (
          <section key={cat.id} className="tf-results-service">
            <h2 className="tf-results-head">{categoryLabel(cat, t)}</h2>
            {rows}
          </section>
        ) : rows
      })}
    </div>
  )
}

function LineInPage({ node, zones, households, onPlay, canPlayIn, onPlayIn, t }) {
  const household = households.find((h) => h.id === node.hh)
  const mine = (household?.zone_uuids || []).map((uuid) => zones[uuid]).filter(Boolean)
  const connected = mine.filter((zone) => zone.line_in_connected)
  if (!connected.length) return <Empty icon={<I.LineIn />} title={t('desk.browse.lineInNone')} />
  return (
    <div className="tf-card tf-card-filled tf-list">
      {connected.map((zone) => {
        const item = { uri: `x-rincon-stream:${zone.uuid}`, title: zone.line_in_name || zone.name }
        return (
          <div className="tf-browse-line-in-row" key={zone.uuid} data-browse-key={zone.uuid} data-browse-buttons-only>
            <ListItem leading={<span className="tf-li-glyph"><I.LineIn /></span>} headline={item.title} supporting={zone.name}
                      data-library-action="now" trailing={<I.Play />} onClick={() => onPlay(zone, item)} />
            {canPlayIn(item, zone) && (
              <StandardRowOptions actions={[{
                id: 'playIn', label: t('tf.playIn'), icon: <I.Speaker />, buttonProps: { 'data-library-action': 'playIn' },
                select: (origin) => onPlayIn(item, zone, origin),
              }]} />
            )}
          </div>
        )
      })}
    </div>
  )
}

function AddServicesPage({ node, servicesRaw, filter, t, onPick, systemName }) {
  const rows = useMemo(() => {
    const all = servicesRaw || []
    const logos = {}
    for (const hh of all) for (const svc of hh.in_use || []) if (svc.icon && svc.id != null) logos[svc.id] = svc.icon
    const hh = all.find((h) => h.household === node.hh)
    const used = new Set((hh?.in_use || []).map((s) => s.id))
    return (hh?.available || []).filter((s) => !used.has(s.id) || s.auth !== 'Anonymous')
      .map((s) => ({ ...s, in_use: used.has(s.id), icon: s.icon || logos[s.id] || '' })).sort((a, b) => a.name.localeCompare(b.name))
  }, [servicesRaw, node.hh])
  return (
    <ServiceCatalog services={servicesRaw ? rows : null} filter={filter}
                    onPick={(svc) => onPick?.({ sid: svc.id, name: svc.name, householdId: node.hh, auth: svc.auth })}>
      {systemName && <p className="tf-muted">{t('desk.browse.addServicesFor', { gen: systemName })}</p>}
    </ServiceCatalog>
  )
}

// The row menu, shaped by what the row is: a track offers the queue and the
// adds; a station only Play Now and the favorite; a Sonos Favorite its
// rename and removal; a Sonos Playlist its rename and deletion.
function ActionMenu({ item, x, y, anchor, align, onClose, onAct, canUnselect, playInAvailable, saved = null, t }) {
  const playIn = playInAvailable && <MenuItem icon={<I.Speaker />} onSelect={() => onAct('playIn')}>{t('tf.playIn')}</MenuItem>
  if (item.root) {
    return (
      <Menu x={x} y={y} anchor={anchor} align={align} onClose={onClose}>
        <MenuItem icon={<I.Play />} onSelect={() => onAct('now')}>{t('desk.actions.playNow')}</MenuItem>
        {playIn}
      </Menu>
    )
  }
  const playable = Boolean(item.uri)
  const queueable = isQueueable(item)
  const usable = item.available !== false && playable
  const title = item.title
  const queueRows = (
    <>
      <MenuItem icon={<I.Next />} onSelect={() => onAct('next')}>{t('desk.actions.playNext')}</MenuItem>
      <MenuItem icon={<I.Queue />} onSelect={() => onAct('add')}>{t('desk.actions.addToQueue')}</MenuItem>
      <MenuItem icon={<I.Refresh />} onSelect={() => onAct('replace')}>{t('desk.actions.replaceQueue')}</MenuItem>
    </>
  )
  if (item.recent) {
    return (
      <Menu x={x} y={y} anchor={anchor} align={align} onClose={onClose} title={title}>
        {usable && <MenuItem icon={<I.Play />} onSelect={() => onAct('now')}>{t('desk.actions.playNow')}</MenuItem>}
        {usable && playIn}
        {usable && queueable && queueRows}
      </Menu>
    )
  }
  if (item.playlist) {
    return (
      <Menu x={x} y={y} anchor={anchor} align={align} onClose={onClose} title={title}>
        <MenuItem icon={<I.Play />} onSelect={() => onAct('now')}>{t('desk.actions.playNow')}</MenuItem>
        {playIn}
        {queueRows}
        <MenuSep />
        <MenuItem icon={<I.Edit />} onSelect={() => onAct('renamePlaylist')}>{t('desk.playlists.rename')}</MenuItem>
        <MenuItem icon={<I.Trash />} danger onSelect={() => onAct('deletePlaylist')}>{t('desk.playlists.delete')}</MenuItem>
        <MenuSep />
        <MenuItem icon={<I.Star />} onSelect={() => onAct(saved ? 'unfavorite' : 'favorite')}>{t(saved ? 'desk.favorites.remove' : 'desk.actions.addFavorite')}</MenuItem>
        <MenuItem icon={<I.Playlist />} onSelect={() => onAct('addToPlaylist')}>{t('desk.favorites.addToSonosPlaylist')}</MenuItem>
        {canUnselect && <><MenuSep /><MenuItem icon={<I.Close />} onSelect={() => onAct('unselect')}>{t('desk.actions.unselectAll')}</MenuItem></>}
      </Menu>
    )
  }
  if (item.favorite) {
    return (
      <Menu x={x} y={y} anchor={anchor} align={align} onClose={onClose} title={title}>
        {usable && <MenuItem icon={<I.Play />} onSelect={() => onAct('now')}>{t('desk.actions.playNow')}</MenuItem>}
        {usable && playIn}
        {usable && queueable && queueRows}
        {usable && <MenuSep />}
        <MenuItem icon={<I.Edit />} onSelect={() => onAct('rename')}>{t('desk.favorites.rename')}</MenuItem>
        <MenuItem icon={<I.Trash />} danger onSelect={() => onAct('remove')}>{t('desk.favorites.remove')}</MenuItem>
        {usable && queueable && (
          <>
            <MenuSep />
            <MenuItem icon={<I.Playlist />} onSelect={() => onAct('addToPlaylist')}>{t('desk.favorites.addToSonosPlaylist')}</MenuItem>
          </>
        )}
      </Menu>
    )
  }
  return (
    <Menu x={x} y={y} anchor={anchor} align={align} onClose={onClose} title={title}>
      {playable && <MenuItem icon={<I.Play />} onSelect={() => onAct('now')}>{t('desk.actions.playNow')}</MenuItem>}
      {playable && playIn}
      {playable && queueable && queueRows}
      {item.inPlaylist && <><MenuSep /><MenuItem icon={<I.Trash />} danger onSelect={() => onAct('removeFromPlaylist')}>{t('desk.playlists.removeSong')}</MenuItem></>}
      {playable && <MenuSep />}
      <MenuItem icon={<I.Star />} disabled={!playable && !item.favorite_uri} note={playable || item.favorite_uri ? '' : t('desk.menu.disabledNote')} onSelect={() => onAct(saved ? 'unfavorite' : 'favorite')}>{t(saved ? 'desk.favorites.remove' : 'desk.actions.addFavorite')}</MenuItem>
      {(playable && queueable) || (!playable && item.is_container && item.playlist_policy) ? (
        <MenuItem icon={<I.Playlist />} disabled={!playable && !item.favorite_uri} onSelect={() => onAct('addToPlaylist')}>{t('desk.favorites.addToSonosPlaylist')}</MenuItem>
      ) : null}
      {canUnselect && <><MenuSep /><MenuItem icon={<I.Close />} onSelect={() => onAct('unselect')}>{t('desk.actions.unselectAll')}</MenuItem></>}
    </Menu>
  )
}

// "Add to Sonos Playlist": the household's playlists and a new one.
function AddToPlaylistPanel({ picks, source, hzone, onClose, onExit = onClose, onMessage }) {
  const { t } = useI18n()
  const { actions } = useSystem()
  const [playlists, setPlaylists] = useState(null)
  const [naming, setNaming] = useState(false)
  const [busy, setBusy] = useState(false)
  const header = useRef(null)
  const list = useRef(null)
  const title = t('desk.playlists.addTitle')
  const items = (picks || []).filter((item) => item.uri)
  const singleItem = items.length === 1 ? items[0] : null
  const { panel, listId, rows, headerRows, focusVisible, focusHeader, onFocus, onKeyDown } =
    usePanelListNavigation({
      header, list, rowSelector: 'button[data-playlist-choice]:not(:disabled)',
      rowKey: (row) => row.dataset.playlistChoice,
      rowControls: (row) => row ? [row] : [], onClose,
    })

  useEffect(() => {
    let canceled = false
    setPlaylists(null)
    if (!hzone) { setPlaylists([]); return }
    api.playlists(hzone).then((result) => {
      if (!canceled) setPlaylists(result.items || [])
    }).catch(() => { if (!canceled) setPlaylists([]) })
    return () => { canceled = true }
  }, [hzone])
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement
      const first = headerRows()[0][0]
      if (!panel.current.contains(active) || (playlists && active === first)) {
        ;(rows()[0] || first)?.focus()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [playlists])

  const addAll = async (id, name) => {
    let added = 0
    for (const item of items) {
      if (await actions.addToPlaylist(hzone, id, item, source || '')) added += 1
    }
    if (!panel.current || !added) return
    onMessage?.(added === 1 ? t('desk.playlists.added', { title: items[0].title, playlist: name }) :
      t('desk.playlists.addedMany', { count: added, playlist: name }))
    onClose()
  }
  const save = async (action) => {
    if (busy) return
    setBusy(true)
    try { await action() } finally { if (panel.current) setBusy(false) }
  }
  return (
    <div className="tf-add-playlist-panel" ref={panel} onKeyDown={(event) => {
      if (event.currentTarget.contains(event.target) && event.key === ' ') event.stopPropagation()
      onKeyDown(event)
    }} onFocus={onFocus}>
      <header ref={header}>
        <StandardPanelTitle title={title}
          start={<IconButton label={t('common.back')} onClick={onClose} data-autofocus><I.Back /></IconButton>}
          end={<IconButton label={t('common.close')} onClick={onExit}><I.Close /></IconButton>} />
        <div className="tf-add-playlist-actions" data-panel-secondary>
          {singleItem ? (
            <div className="tf-add-playlist-track">
              <span className="tf-row-art"><Art src={singleItem.art} size={48} fallback={genericArt(singleItem)} /></span>
              <BrowseRowText title={singleItem.title} subtitle={subtitleOf(singleItem, null, t)} explicit={singleItem.explicit} t={t} />
            </div>
          ) : <span className="tf-standard-panel-supporting">{t.plural('common.items', items.length)}</span>}
          <Button variant="tonal" icon={<I.Plus />} aria-disabled={busy || !hzone || !items.length || undefined}
            onClick={() => { if (!busy && hzone && items.length) setNaming(true) }}>{t('desk.playlists.new')}</Button>
        </div>
      </header>
      <div className="tf-add-playlist-list-area">
        <div className="tf-add-playlist-list" ref={list} id={listId}>
          <div className="tf-list">
            {playlists === null ? <Skeleton label={t('desk.browse.loading')} kind="list" rows={6} /> : playlists.map((item) => (
              <ListItem key={item.id} data-playlist-choice={item.id} aria-disabled={busy || !items.length || undefined}
                leading={<span className="tf-li-glyph" style={{ clipPath: KIND_SHAPES.playlist }}><I.Playlist /></span>}
                headline={item.title} onClick={() => { if (items.length) save(() => addAll(item.id, item.title)) }} />
            ))}
          </div>
        </div>
        <Scrollbar viewportRef={list} viewportId={listId} label={title} content={playlists}
          onReturn={focusVisible} onArrowRight={focusHeader} />
      </div>
      {naming && (
        <Confirm title={t('desk.playlists.nameTitle')} action={t('common.ok')} icon={<I.Playlist />}
          input={{ initial: '', label: t('desk.playlists.nameTitle'), hideLabel: true }}
          onClose={() => setNaming(false)} onConfirm={(name) => {
            setNaming(false)
            save(async () => {
              const made = await actions.createPlaylist(hzone, name)
              if (made?.id) await addAll(made.id, name)
            })
          }} />
      )}
    </div>
  )
}

export function AddToPlaylistSheet(props) {
  const { t } = useI18n()
  return (
    <Sheet kind="side" title={t('desk.playlists.addTitle')} onClose={props.onClose} className="tf-player-popup tf-add-playlist-sheet">
      <AddToPlaylistPanel {...props} />
    </Sheet>
  )
}

// A radio station by its stream URL, saved to My Radio Stations.
export function AddRadioSheet({ zone, onClose, onAdded }) {
  const { t } = useI18n()
  const { actions } = useSystem()
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const urlOk = /^(https?|x-rincon-mp3radio):\/\/\S+$/i.test(url.trim())
  const nameOk = name.trim().length > 0
  const submit = async () => {
    if (!urlOk || !nameOk || !zone) return
    setBusy(true)
    const result = await actions.addRadioStation(zone.uuid, url.trim(), name.trim())
    setBusy(false)
    if (result) { onAdded?.(result); onClose() }
  }
  return (
    <Sheet kind="dialog" title={t('desk.radio.title')} onClose={onClose}>
      <span className="tf-dialog-icon" aria-hidden="true"><I.Radio /></span>
      <h2 className="tf-dialog-headline" data-centered="">{t('desk.radio.title')}</h2>
      <div className="tf-dialog-body tf-stack">
        <p>{t('desk.radio.intro')} {t('desk.radio.where')}</p>
        <TextField label={t('desk.radio.url')} type="url" value={url} placeholder="http://" autoFocus onChange={setUrl} onEnter={submit} />
        <TextField label={t('desk.radio.name')} value={name} onChange={setName} onEnter={submit} />
      </div>
      <footer className="tf-dialog-actions">
        <Button variant="text" onClick={onClose}>{t('common.cancel')}</Button>
        <Button variant="text" disabled={!urlOk || !nameOk || busy || !zone} onClick={submit}>{t('common.ok')}</Button>
      </footer>
    </Sheet>
  )
}
