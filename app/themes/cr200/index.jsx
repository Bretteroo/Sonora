import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { homeZone } from '../../frontend/src/lib/browserRoom.js'
import { useOneAlert } from '../../frontend/src/lib/oneAlert.js'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { useSleepTimer } from '../../frontend/src/lib/useSleepTimer.js'
import AboutSonora, { useAboutRequest } from '../../frontend/src/components/AboutSonora.jsx'
import { useAlarms } from '../../frontend/src/lib/useAlarms.js'
import { api } from '../../frontend/src/lib/api.js'
import { useShellSelection } from '../../frontend/src/lib/shellSelection.js'
import { useThemeLanding, useThemeHome, useTheme } from '../../frontend/src/lib/theme.jsx'
import RoomMark from './roomicons.jsx'
import * as G from './glyphs.jsx'
import { BackdropLayer, BackdropButton, useFadeAway, useBackdrop, standFor, tintFor, useSceneReady } from './Backdrop.jsx'
import { glideTo } from './glide.js'
import { Ticker, Confirm } from './kit.jsx'
import { goBack, useBackDepth, useBack } from './back.js'
import { PROGRAM_KEY, readStored, writeStored, useServices, useLibraryPresence, useAccountChoice,
         useQueue, householdOf, pauseEverything, groupTitle, nextTransport,
         isLoaded, usePrefetchProviders } from './house.js'
import { PlayerProgram, Volumes } from './Player.jsx'
import { QueueProgram } from './Queue.jsx'
import Library, { AddToPlaylistWindow } from './Library.jsx'
import RoomsProgram, { GroupWindow } from './Rooms.jsx'
import ClockProgram from './Clock.jsx'
import ClockFace from './ClockFace.jsx'
import SetupProgram, { LibraryLoginAsk, LinkServiceWindow } from './Setup.jsx'
import InfoWindow, { ProseWindow } from './Info.jsx'
import { keySound, seatSound, dropSound, wakeSound } from './sound.js'
import { usePrefs, showsClock, writePref } from './prefs.js'
import { loadFaces } from './fonts.js'
import { useSize, useScreenBlock, screenBlock as screenBlockNow, watchScreen, setZoomAt, zoomPlace, boxFilter, setStand, setDockBox, scaleNow } from './layout.js'
import { CradleBox, CradleCanvas, DOCK_BOX, onPhone, useCradleBattery, useCradleView, useWaitForCradle, cradleMotion, sceneHop } from './dock.jsx'
import { useSunDown } from '../../frontend/src/lib/sun.js'
import { tokens } from './tokens.js'
import './cr200.css'
import thumbnail from './thumbnail.webp'
import lightThumbnail from './thumbnail-light.webp'
import strings from './strings.js'

// CR200: Sonora as a handheld touch-screen controller of 2009.
//
// An aluminum case with a glass face. Behind the glass is a screen of 480 by
// 640 pixels, and everything the controller shows is laid out on that grid:
// a status bar (24 pixels), the bar naming the room in hand (44), the body
// (506), and a gray bar of soft buttons along the foot (66) whose buttons
// change with what the body shows. Under the glass, three keys of the case's
// own: Mute, a rocker for the volume, and Rooms.
//
// One thing is on the screen at a time. Rooms lists every room and what it
// plays; the Music Menu is a grid of everything there is to play, and opens
// into lists; Now Playing and the Queue follow the room in hand. The screen
// keeps its 480 by 640 whatever the window's size: the whole controller is
// scaled to fit.

const PROGRAMS = ['library', 'player', 'queue', 'rooms', 'clock', 'alarms', 'setup']

// A finger gets the same pressed look as a mouse button. Phone browsers show :active late or
// not at all for a quick tap, so a touch marks what it is on, and everything round it, as
// :active would (data-press, styled alongside :active): after a moment, so that a list being
// scrolled does not flash, and held a little after a quick tap so that the tap shows. Moving
// off to scroll lets go.
function useTouchPress() {
  useEffect(() => {
    let marked = []
    let timer = null
    let pressedAt = 0
    let pending = null
    const clear = () => { clearTimeout(timer); timer = null; marked.forEach((el) => el.removeAttribute('data-press')); marked = [] }
    const mark = (target) => {
      clear()
      for (let el = target; el && el !== document.body; el = el.parentElement) { el.setAttribute('data-press', ''); marked.push(el) }
      pressedAt = Date.now()
    }
    const down = (event) => {
      if (event.pointerType === 'mouse' || !event.isPrimary) return
      const target = event.target instanceof Element ? event.target : null
      if (!target || !target.closest('.cr-root, .cr-lcd-layer')) return
      // A form control shows its own press, and marking it mid-tap made Firefox on Android open a
      // dropdown's list twice.
      if (target.closest('select, input, textarea, .cr-size')) return
      clear()
      pending = target
      timer = setTimeout(() => { timer = null; if (pending) mark(pending) }, 70)
    }
    const up = (event) => {
      if (event.pointerType === 'mouse' || (!pending && !marked.length)) return
      if (!marked.length && pending) mark(pending)
      pending = null
      clearTimeout(timer)
      timer = setTimeout(clear, Math.max(0, 140 - (Date.now() - pressedAt)))
    }
    const cancel = () => { pending = null; clear() }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('pointerup', up, true)
    document.addEventListener('pointercancel', cancel, true)
    return () => { clear(); document.removeEventListener('pointerdown', down, true); document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', cancel, true) }
  }, [])
}

// The screen as the panel drew it: 480 by 640 pixels, each a square block of the display's own
// once the controller is big enough for that to show. One sample from the middle of each block
// of display pixels is spread across the block.
// One filter for the screen's own block size, and one for each smaller block it passes through as
// the view draws back and closes in again (going into the cradle and out): drawn smaller than its
// own size, a block filter made for a bigger block samples a spot too small for the display, and
// the screen comes out dim and gapped. The motion picks the one that fits each frame (onZoom).
function PixelFilter({ n }) {
  if (!n) return null
  const box = boxFilter()
  const one = (n, id) => {
    const u = 1 / n
    const c = Math.floor(n / 2)
    const steps = Array.from({ length: n }, (_, i) => i - c)
    // In screen pixels, or, in Safari (boxFilter), in fractions of the screen.
    const X = box ? (v) => v / 480 : (v) => v
    const Y = box ? (v) => v / 640 : (v) => v
    const units = box
      ? { x: 0, y: 0, width: 1, height: 1, primitiveUnits: 'objectBoundingBox' }
      : { x: 0, y: 0, width: 480, height: 640, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse' }
    return (
        <filter key={id} id={id} {...units} colorInterpolationFilters="sRGB">
          {/* Safari draws a blur given in fractions of the box many times too wide: the sample is taken unsoftened there. */}
          {box ? <feOffset in="SourceGraphic" result="soft" /> : <feGaussianBlur in="SourceGraphic" stdDeviation={0.2} result="soft" />}
          <feFlood x={X(c * u)} y={Y(c * u)} width={X(u)} height={Y(u)} floodColor="#000" result="dot" />
          <feComposite in="dot" in2="dot" operator="over" x="0" y="0" width={X(1)} height={Y(1)} result="cell" />
          <feTile in="cell" result="grid" />
          <feComposite in="soft" in2="grid" operator="in" result="kept" />
          {steps.map((i) => <feOffset key={`x${i}`} in="kept" dx={X(i * u)} dy="0" result={`x${i}`} />)}
          <feMerge result="rows">{steps.map((i) => <feMergeNode key={i} in={`x${i}`} />)}</feMerge>
          {steps.map((i) => <feOffset key={`y${i}`} in="rows" dx="0" dy={Y(i * u)} result={`y${i}`} />)}
          <feMerge result="blocks">{steps.map((i) => <feMergeNode key={i} in={`y${i}`} />)}</feMerge>
          {/* The blocks' edges softened by about a third of a screen pixel: a panel's own pixels
              were never knife-edged, and on a display whose desktop resizes the browser's picture
              a hard edge lands across a fraction of a pixel, making some strokes wider than others. */}
          {box ? <feOffset in="blocks" /> : <feGaussianBlur in="blocks" stdDeviation={0.3} />}
        </filter>
    )
  }
  return (
    <svg className="cr-pixelfilter" width="0" height="0" aria-hidden="true">
      {one(n, 'cr-px')}
      {Array.from({ length: Math.max(0, n - 2) }, (_, i) => one(i + 2, `cr-px-${i + 2}`))}
    </svg>
  )
}

// The zoom (layout.js zoomPlace), at the window's bottom right: a round button with a magnifying
// glass, which opens a slider out to its left, from the whole scene at the left end, marked by a
// landscape, to the controller filling the window at the right, marked by the controller.
// Where the slider stops only at whole display-pixel sizes (layout.js SMOOTH_ZOOM off), it has one stop for every such size between the two ends. Moved, it says above its knob how far along it is,
// 0% to 100%; left by the pointer (or by the keyboard's focus), it closes again by itself.
function ZoomSlider({ t, onPick, gone = false }) {
  const [place, setPlace] = useState(zoomPlace)
  const [open, setOpen] = useState(false)
  // Whether it has been moved since it opened: only then is how far along it is shown.
  const [told, setTold] = useState(false)
  const boxRef = useRef(null)
  const trackRef = useRef(null)
  const shutRef = useRef(0)
  const pick = useRef(onPick)
  pick.current = onPick
  const now = useRef(place)
  now.current = place
  const openNow = useRef(open)
  openNow.current = open
  const shut = () => { clearTimeout(shutRef.current); setOpen(false); setTold(false) }
  // Moves the slider to a share of the way along, snapped to a stop where it has them; `glide`
  // eases the view there.
  const go = (at, glide = true) => {
    now.current = zoomPlace()
    const { stops } = now.current
    if (stops === 1) return
    let to = Math.min(1, Math.max(0, at))
    if (stops > 1) to = Math.round(to * (stops - 1)) / (stops - 1)
    setTold(true)
    if (Math.abs(to - now.current.at) < 0.0005) return
    now.current = { stops, at: to }
    setPlace(now.current)
    pick.current(to, glide)
  }
  // One stop along, or on a smooth slider, the share given.
  const step = (dir, share) => { const { stops, at } = zoomPlace(); go(at + dir * (stops > 1 ? 1 / (stops - 1) : share)) }
  // The mouse wheel over it opens it and steps it: up for bigger, down for smaller. Listened to
  // directly, not passively, so the page does not scroll as well. The slider is drawn by the
  // theme, not the browser: Firefox moves a native range on the wheel by itself, past the one step
  // wanted.
  useEffect(() => {
    const el = boxRef.current
    if (!el) return undefined
    const wheel = (event) => {
      if (!event.deltaY) return
      event.preventDefault()
      setOpen(true)
      step(event.deltaY < 0 ? 1 : -1, 0.1)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  useEffect(() => {
    const on = () => setPlace(zoomPlace())
    on()
    window.addEventListener('sonora:crblock', on)
    window.addEventListener('sonora:crzoom', on)
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('sonora:crblock', on); window.removeEventListener('sonora:crzoom', on); window.removeEventListener('resize', on) }
  }, [])
  // Open, a press anywhere else closes it: a finger has no pointer to move away.
  useEffect(() => {
    if (!open) return undefined
    const away = (event) => { if (!boxRef.current?.contains(event.target)) shut() }
    document.addEventListener('pointerdown', away, true)
    return () => document.removeEventListener('pointerdown', away, true)
  }, [open])
  useEffect(() => () => clearTimeout(shutRef.current), [])
  // A press on the track goes to the pointer; a drag follows it.
  const at = (event, glide) => {
    const r = trackRef.current.getBoundingClientRect()
    // The track runs 8 pixels in from each end, at whatever scale the page draws the slider.
    const inset = (8 * r.width) / trackRef.current.offsetWidth
    go((event.clientX - r.left - inset) / (r.width - 2 * inset), glide)
  }
  const down = (event) => {
    if (event.button !== 0) return
    event.preventDefault()
    trackRef.current.focus()
    trackRef.current.setPointerCapture(event.pointerId)
    at(event, true)
  }
  const key = (event) => {
    const moves = { ArrowRight: [1, 0.05], ArrowUp: [1, 0.05], PageUp: [1, 0.2], ArrowLeft: [-1, 0.05], ArrowDown: [-1, 0.05], PageDown: [-1, 0.2] }
    if (moves[event.key]) step(...moves[event.key])
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(1)
    else if (event.key === 'Escape') { shut(); boxRef.current?.querySelector('.cr-zoomer')?.focus() }
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  // The pointer gone off it, it closes after a moment; back on it in that moment, it stays.
  const leave = (event) => {
    if (event.pointerType === 'touch') return
    clearTimeout(shutRef.current)
    shutRef.current = setTimeout(shut, 600)
  }
  const label = t('cr.zoom')
  const off = place.stops === 1
  // Out of a scene it fades away (layout.js zoomPlace), and an open slider closes.
  // Away as soon as the controller is set to leave its cradle (`gone`), not once it has.
  const away = Boolean(place.away) || gone
  useEffect(() => { if (away) shut() }, [away]) // eslint-disable-line react-hooks/exhaustive-deps
  // After the scenes' button when they come, before it when they go.
  useFadeAway(boxRef, away, { inDelay: 300 })
  const share = place.at
  const percent = `${Math.round(share * 100)}%`
  return (
    <div ref={boxRef} className="cr-zoom" data-open={open || undefined} data-told={(open && told) || undefined} data-off={off || undefined} data-away={away || undefined} aria-hidden={away || undefined} inert={away || undefined}
         style={{ '--cr-zoom-at': share }} onPointerEnter={() => clearTimeout(shutRef.current)} onPointerLeave={leave}
         onBlur={(event) => { if (openNow.current && !boxRef.current?.contains(event.relatedTarget)) shut() }}>
      <span className="cr-zoom-n" aria-hidden="true">{percent}</span>
      <div className="cr-zoom-pane" id="cr-zoom-pane">
        {/* The controller small at this end and big at the other. */}
        <svg className="cr-zoom-end" viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
          <rect x="4" y="1.5" width="8" height="13" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
          <rect x="5.6" y="3.4" width="4.8" height="3.8" fill="currentColor" opacity="0.7" />
        </svg>
        <div ref={trackRef} className="cr-zoom-range" role="slider" tabIndex={off || !open ? -1 : 0} aria-label={label} aria-disabled={off || undefined}
             aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-valuetext={percent}
             onPointerDown={down} onPointerMove={(event) => { if (event.buttons & 1) at(event, place.stops > 1) }} onKeyDown={key}>
          <span className="cr-zoom-track" aria-hidden="true"><span className="cr-zoom-fill" style={{ width: `${share * 100}%` }} /></span>
          <span className="cr-zoom-thumb" aria-hidden="true" style={{ left: `calc(8px + (100% - 16px) * ${share})` }} />
        </div>
        <svg className="cr-zoom-end" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <rect x="4" y="1.5" width="8" height="13" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <rect x="5.6" y="3.4" width="4.8" height="3.8" fill="currentColor" opacity="0.7" />
        </svg>
      </div>
      <button type="button" className="cr-zoomer" aria-label={label} title={label} aria-expanded={open} aria-controls="cr-zoom-pane"
              onClick={() => { if (open) shut(); else { clearTimeout(shutRef.current); setOpen(true) } }}>
        <G.Zoom />
      </button>
    </div>
  )
}




export function Shell() {
  const { zones, groups, households, connected, actions, notices, dismiss, servicesEpoch, libraryEpoch, favoritesEpoch: savedEpoch } = useSystem()
  const { t } = useI18n()
  useSize()
  const block = useScreenBlock()
  // The scene the docked controller stands in (Backdrop.jsx), or none.
  const [backdrop, setBackdrop] = useBackdrop()
  useEffect(() => watchScreen(document.querySelector('.cr-lcd')), [])
  useTouchPress()
  const compact = true
  const [program, setProgramState] = useState(() => (PROGRAMS.includes(readStored(PROGRAM_KEY)) ? readStored(PROGRAM_KEY) : 'library'))
  // What was on the screen before, for the Back button: each change of screen is remembered,
  // and Back returns to the last one that is not the screen it is leaving.
  const trail = useRef([])
  const setProgram = useCallback((id) => {
    setProgramState((was) => {
      if (was !== id) trail.current = [...trail.current.filter((p) => p !== id), was].slice(-8)
      return id
    })
    writeStored(PROGRAM_KEY, id)
  }, [])
  const go = setProgram
  const { activeId, activeGroup, activeZone, select } = useShellSelection({ byMember: true, preferAllWhenMany: true, everySystem: true })
  // One controller for every system in the house. The original knew a single system and so
  // drew no switch between them; a choice of system made in another theme is not followed
  // here, where there would be no way to undo it. The room in hand says which system the
  // Music Menu, the queue, and the alarms are of.
  // "This browser", the page's own room for sound, is listed after every system's rooms.
  const systemFilter = 'all'
  const shownGroups = groups
  // Every list of rooms puts the groups of two or more before the rooms playing alone.
  const visibleGroups = useMemo(() => [
    ...shownGroups.filter((g) => (g.members?.length || 0) > 1),
    ...shownGroups.filter((g) => (g.members?.length || 0) <= 1),
  ], [shownGroups])
  const [setupPage, setSetupPage] = useState('')
  // Chosen just now from the theme chooser: open on this theme's own theme page.
  useThemeLanding(() => { setProgram('setup'); setSetupPage('appearance') })
  // Chosen from the fast theme switch: open on the main page.
  useThemeHome(() => setProgram('player'))
  const [groupWindow, setGroupWindow] = useState(null)
  const [info, setInfo] = useState(null)
  const [prose, setProse] = useState(null)
  const [linking, setLinking] = useState(null)
  const [addTo, setAddTo] = useState(null)
  const [about, setAbout] = useState(false)
  // On a phone, the page can be shown full screen, without the browser's address bar and the
  // phone's own bars. Asked for from a tap, as the browser requires; Back or an edge swipe leaves it.
  const [canFull] = useState(() => typeof document !== 'undefined' && Boolean(document.fullscreenEnabled) && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
  const [full, setFull] = useState(() => typeof document !== 'undefined' && Boolean(document.fullscreenElement))
  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {})
  }
  // About Sonora, from the name on the case or asked for from outside the theme, comes up on
  // the controller's screen. (About My Sonos System, in Settings, is the controller's own.)
  useAboutRequest(() => setAbout(true))
  const [pauseAsk, setPauseAsk] = useState(false)
  const [libraryRequest, setLibraryRequest] = useState(null)
  const [messages, setMessages] = useState([])
  // One message at a time, whether Sonora's notice or the controller's own word.
  const alerts = useOneAlert([
    ...notices.map((notice) => ({ id: `n-${notice.id}`, noticeId: notice.id, dismissible: true, title: t(notice.titleKey),
                                  text: notice.detail || (notice.detailKey ? t(notice.detailKey, notice.detailParams) : '') })),
    ...messages.map((message) => ({ ...message, dismissible: true })),
  ])
  // Bumped when this theme saves or removes a favorite; savedEpoch is the store's, bumped when
  // the speakers announce a change made anywhere (another app included).
  const [favoritesEpoch, setFavoritesEpoch] = useState(0)
  const [servicesVersion, setServicesVersion] = useState(0)
  const [queueEdited, setQueueEdited] = useState(false)
  const screenRef = useRef(null)
  // The queue's soft buttons: Edit puts a way out and a handle on every row; Clear and Save ask first.
  const [queueEdit, setQueueEdit] = useState(false)
  const [queueAsk, setQueueAsk] = useState(null)
  // The Library at its root is the Music Menu; deeper, a list with a way back.
  const [libraryDepth, setLibraryDepth] = useState(0)

  useEffect(() => { loadFaces() }, [])
  // A new screen starts at its top.
  useEffect(() => { screenRef.current?.scrollTo?.({ top: 0 }) }, [program, setupPage])

  // --- the data every screen shares ------------------------------------------
  const services = useServices(servicesVersion + servicesEpoch)
  const libraryByHh = useLibraryPresence(households, servicesVersion + libraryEpoch)
  const [accountChoice, pickAccount] = useAccountChoice()
  const activeHousehold = activeZone ? householdOf(households, activeZone.uuid) : null
  const queue = useQueue(activeZone)
  const sleep = useSleepTimer(activeZone?.uuid)
  // A bell stands on the status bar while any alarm of the system in hand is set.
  const { alarms } = useAlarms(activeZone?.uuid || '')
  const armed = (alarms || []).some((a) => a.Enabled === '1')
  useEffect(() => { setQueueEdited(false) }, [activeZone?.uuid])

  const say = useCallback((text) => {
    if (!text) return
    const id = Date.now() + Math.random()
    setMessages((prev) => [...prev.slice(-1), { id, text }])
    setTimeout(() => setMessages((prev) => prev.filter((x) => x.id !== id)), 4500)
  }, [])

  const serviceNameOf = useCallback((uri, sidFallback = null) => {
    const sid = Number((/[?&]sid=(\d+)/.exec(uri || '') || [])[1]) || sidFallback
    if (!sid || !activeHousehold) return ''
    return (services.byHousehold[activeHousehold.id] || []).find((s) => s.id === sid)?.name || ''
  }, [services.byHousehold, activeHousehold])

  // --- info, and the paths out of it -------------------------------------------
  const openInfoForNow = () => { if (activeZone && isLoaded(activeZone.transport || {})) setInfo({ now: true }) }
  const openInfoForItem = (item, ctx = {}) => setInfo({ item, hzone: ctx.hzone || activeZone?.uuid, serviceName: ctx.serviceName || serviceNameOf(item.uri, item.service_id), source: ctx.source || '' })
  // This browser belongs to no household, so what it plays is asked about, and kept, through the
  // speaker it was browsed by.
  const infoZone = (info?.now ? activeZone?.transport?.item?.from_zone || homeZone(activeZone) : info?.item?.from_zone || info?.hzone) || activeZone?.uuid
  const infoOpen = (node) => {
    if (node.prose) { setProse({ ...node, hzone: infoZone }); return }
    // Album Info and its kind open the item's own Info & Options, as the desktop apps' do.
    if (node.info) { setProse(null); setInfo({ item: node.item, hzone: infoZone, serviceName: node.serviceName || '' }); return }
    const hh = activeHousehold?.id
    setInfo(null); setProse(null)
    setLibraryRequest({ n: Date.now(), kind: 'node', node: { ...node, hzone: infoZone, hh, gen: activeHousehold?.generation, icon: node.icon || '' } })
    setProgram('library')
  }

  const anyPlaying = groups.some((g) => zones[g.coordinator]?.transport?.state === 'PLAYING')
  // What each playing room's service says about its item is read ahead, so a room just chosen
  // shows its rating buttons at once.
  usePrefetchProviders(zones, groups.map((g) => g.coordinator))

  const volumeBy = (delta) => {
    if (!activeZone) return
    const grouped = (activeGroup?.members?.length || 1) > 1
    const level = (grouped ? activeZone.group_volume : activeZone.volume) ?? 0
    const next = Math.max(0, Math.min(100, level + delta))
    if (grouped) actions.setGroupVolume(activeZone.uuid, next)
    else actions.setVolume(activeZone.uuid, next)
  }

  // --- keyboard ---------------------------------------------------------------------
  const groupLabel = activeGroup ? groupTitle(activeGroup, zones, t) : ''
  const grouped = (activeGroup?.members?.length || 1) > 1
  const tr = activeZone?.transport || {}
  const muted = activeZone ? (grouped ? activeZone.group_muted : activeZone.muted) : false
  const common = { households, zones, activeZone, activeGroup, systemFilter, onMessage: say, compact }

  // --- an alarm sounding ----------------------------------------------------------------
  // The room an alarm is sounding in (or snoozed in): the room in hand first, then any other.
  const alarmOf = (zone) => zone?.transport?.alarm_running || zone?.transport?.snooze_running
  const ringing = alarmOf(activeZone) ? activeZone
    : shownGroups.map((g) => zones[g.coordinator]).find((zone) => zone?.transport?.alarm_running) || null
  const stopAlarm = () => {
    if (!ringing) return
    if (nextTransport(ringing.transport) === 'stop' || ringing.transport?.snooze_running) actions.stop(ringing.uuid)
    else actions.pause(ringing.uuid)
  }
  // When an alarm set to show the clock here begins to sound, the clock comes up, in the room
  // it sounds in, on a screen that is lit.
  const rang = useRef('')
  useEffect(() => {
    const sounding = shownGroups.map((g) => zones[g.coordinator]).find((zone) => zone?.transport?.alarm_running)
    const key = sounding ? `${sounding.uuid}|${sounding.transport.alarm_id || ''}` : ''
    if (key && key !== rang.current && showsClock(sounding.transport.alarm_id || '')) {
      select(sounding.uuid)
      setAsleep(false)
      setProgram('clock')
    }
    rang.current = key
  }, [zones, shownGroups]) // eslint-disable-line react-hooks/exhaustive-deps

  // --- the screen in view -------------------------------------------------------------
  const page = program === 'player' ? (
    <PlayerProgram zone={activeZone} group={activeGroup} zones={zones} queue={queue} onMessage={say} />
  ) : program === 'queue' ? (
    <QueueProgram zone={activeZone} queue={queue} onMessage={say} onEdited={() => setQueueEdited(true)} edit={queueEdit} ask={queueAsk} onAsk={setQueueAsk}
                  onInfo={(item) => openInfoForItem(item, { hzone: activeZone?.uuid })} />
  ) : program === 'library' ? (
    <Library {...common} roomChosen={Boolean(activeId)}
             servicesByHh={services.byHousehold} servicesRaw={services.raw} libraryByHh={libraryByHh} accountChoice={accountChoice} pickAccount={pickAccount}
             request={libraryRequest} onInfo={openInfoForItem} onLinkService={setLinking}
             favoritesEpoch={favoritesEpoch + savedEpoch} onFavoritesChanged={() => setFavoritesEpoch((v) => v + 1)} servicesVersion={servicesVersion + servicesEpoch}
             queueEdited={queueEdited} onQueueReplaced={() => setQueueEdited(false)}
             onDepth={setLibraryDepth} extras={[
               { id: 'clock', title: t('desk.browse.alarms'), glyph: 'Alarm', onOpen: () => go('alarms') },
               { id: 'setup', title: t('common.settings'), glyph: 'Settings', onOpen: () => go('setup') },
             ]} />
  ) : program === 'rooms' ? (
    <RoomsProgram {...common} groups={visibleGroups} activeId={activeGroup?.coordinator} onSelect={select}
                  onGroup={setGroupWindow} onChosen={() => { setLibraryRequest({ n: Date.now(), kind: 'root' }); setProgram('library') }} />
  ) : program === 'clock' ? (
    <ClockFace armed={armed} snoozed={Boolean(ringing?.transport?.snooze_running || tr.snooze_running)}
               onSnooze={ringing?.transport?.alarm_running ? () => api.snoozeAlarm(ringing.uuid).catch(() => {}) : null} />
  ) : program === 'alarms' ? (
    <ClockProgram {...common} onClock={() => go('clock')} />
  ) : (
    <SetupProgram {...common} page={setupPage} setPage={setSetupPage} onLinkService={setLinking}
                  servicesVersion={servicesVersion + servicesEpoch} onServicesChanged={() => setServicesVersion((v) => v + 1)}
                  onLock={() => setLocked(true)} onTurnOff={() => setOff(true)} />
  )

  // --- the screen's own furniture -----------------------------------------------------
  const depth = useBackDepth()
  const back = () => {
    if (goBack()) return
    if (program === 'library' && libraryDepth > 0) { window.dispatchEvent(new Event('sonora:crback')); return }
    const last = trail.current.pop()
    setProgramState(last || 'library')
    writeStored(PROGRAM_KEY, last || 'library')
  }
  const canBack = depth > 0 || !(program === 'library' && libraryDepth === 0)
  // Info & Options stands over the body with the button bar still under it: Back puts it away.
  useBack(() => { if (prose) setProse(null); else setInfo(null) }, Boolean(info || prose))
  // The soft buttons along the foot of the screen, by what the body shows: a narrow one at
  // each end and two wide ones between, or one across the middle.
  const nowButton = { pos: 'r', icon: <NoteMark />, label: t('desk.now.title'), onPress: () => go('player') }
  const backButton = canBack ? { pos: 'l', icon: <BackMark />, label: t('common.back'), onPress: back } : null
  const musicButton = { pos: 'lm', text: t('desk.browse.music'), onPress: () => { setLibraryRequest({ n: Date.now(), kind: 'root' }); go('library') } }
  // "This browser" has no queue of its own.
  const queueButton = { pos: 'rm', text: t('cr.nav.viewQueue'), onPress: () => go('queue'), disabled: Boolean(activeZone?.local) }
  const nav = (program === 'library' && libraryDepth === 0 ? [{ pos: 'lm', text: t('cr.prog.clock'), onPress: () => go('clock') }, queueButton, nowButton]
    : program === 'library' ? [backButton, musicButton, queueButton, nowButton]
    : program === 'player' ? [backButton, alarmOf(activeZone) ? { pos: 'lm', text: t('cr.alarm.stop'), onPress: stopAlarm } : musicButton, queueButton,
        { pos: 'r', icon: <InfoMark />, label: t('desk.now.infoOptions'), onPress: openInfoForNow, disabled: !activeZone || !isLoaded(tr) }]
    : program === 'queue' ? [backButton,
        { pos: 'lm', text: t('win.queue.clearAction'), onPress: () => setQueueAsk('clear'), disabled: !queue.items.length },
        { pos: 'rm', text: queueEdit ? t('common.done') : t('desk.menu.edit'), onPress: () => setQueueEdit((v) => !v), disabled: !queue.items.length },
        { pos: 'r', text: t('common.save'), onPress: () => setQueueAsk('save'), disabled: !queue.items.length }]
    // Stop Alarm belongs to an alarm that is sounding: with nothing ringing the clock keeps
    // Display Off by itself and the slot stays empty, as it does on the controller with the wheel.
    : program === 'clock' ? [backButton, ringing && { pos: 'lm', text: t('cr.alarm.stop'), onPress: stopAlarm },
        { pos: 'rm', text: t('cr.displayOff'), onPress: () => setAsleep(true) }, nowButton]
    : program === 'rooms' ? [backButton, { pos: 'm', text: t('desk.rooms.pauseAll'), onPress: () => setPauseAsk(true), disabled: !anyPlaying }]
    : [backButton, musicButton, queueButton, nowButton]).filter(Boolean)

  // --- the case's three keys ------------------------------------------------------------
  // The volume keys bring up the volume over the screen, which stays while it is in use.
  // Display Off, from the Clock: the screen goes dark until it is touched.
  const [asleep, setAsleep] = useState(false)
  // Turned off, from Controller Settings: dark until a key of the case is pressed.
  const [off, setOff] = useState(false)
  const prefs = usePrefs()
  // The keys light after sunset whatever the appearance, and under the Dark appearance by day.
  const night = useSunDown()
  const dark = useTheme().resolvedAppearance === 'dark'
  // Lit for a moment by the Button Brightness setting (see Setup.jsx).
  const [showKeys, setShowKeys] = useState(false)
  useEffect(() => {
    const on = (event) => setShowKeys(Boolean(event.detail))
    window.addEventListener('sonora:crkeys', on)
    return () => window.removeEventListener('sonora:crkeys', on)
  }, [])
  // In its cradle or out (the Theme page), never on a phone. `docked` is what is shown and in
  // force; it follows the setting once the controller has gone in or come out. In the cradle it
  // charges (the battery shows the plug), and the screen keeps the docked controller's timer.
  const [phone] = useState(onPhone)
  const dockWanted = prefs.docked && !phone
  const [docked, setDocked] = useState(dockWanted)
  const [cradle, setCradle] = useState(dockWanted ? 'on' : 'off')
  // Charging from the moment it seats on the cradle's contacts to the moment it lifts off them.
  const [contact, setContact] = useState(dockWanted)
  const charge = useCradleBattery(contact, null)
  // Light sleep: left alone for the time set (one time for a controller on its cradle, one for a
  // controller in the hand), the screen goes dark. Anything that moves wakes it.
  const sleepAfter = (docked ? prefs.sleepDocked : prefs.sleepUndocked) * 1000
  useEffect(() => {
    if (asleep || off) return undefined
    let timer = setTimeout(() => setAsleep(true), sleepAfter)
    const stir = () => { clearTimeout(timer); timer = setTimeout(() => setAsleep(true), sleepAfter) }
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']
    events.forEach((name) => document.addEventListener(name, stir, { passive: true, capture: true }))
    return () => { clearTimeout(timer); events.forEach((name) => document.removeEventListener(name, stir, { capture: true })) }
  }, [asleep, off, sleepAfter])
  // Asleep, the same things wake it: a touch, a key, or the pointer moved, which is the
  // controller picked up, where the Motion Sensor is on (or off only while it charges, and it is
  // not charging).
  const motion = prefs.motion === 'on' || (prefs.motion === 'charge' && !docked)
  useEffect(() => {
    if (!asleep) return undefined
    const wake = () => setAsleep(false)
    const events = motion ? ['pointermove', 'keydown', 'wheel'] : ['keydown', 'wheel']
    const id = setTimeout(() => events.forEach((name) => document.addEventListener(name, wake, { passive: true, capture: true })), 400)
    return () => { clearTimeout(id); events.forEach((name) => document.removeEventListener(name, wake, { capture: true })) }
  }, [asleep, motion])
  const [volumeOpen, setVolumeOpen] = useState(false)
  const volumeTimer = useRef(null)
  const showVolume = useCallback(() => {
    setVolumeOpen(true)
    clearTimeout(volumeTimer.current)
    volumeTimer.current = setTimeout(() => setVolumeOpen(false), 4000)
  }, [])
  useEffect(() => () => clearTimeout(volumeTimer.current), [])
  // A key held goes on stepping the volume, as the rocker does, until it is let go or the pointer
  // slides off it.
  const rocking = useRef(null)
  const rockEnd = () => { clearTimeout(rocking.current?.wait); clearInterval(rocking.current?.run); rocking.current = null }
  useEffect(() => rockEnd, [])
  const rock = (delta) => {
    rockEnd()
    if (off) { setOff(false); return }
    if (locked) return
    if (!activeZone) return
    keySound('down', 1)
    volumeBy(delta)
    showVolume()
    const again = () => {
      const now = wheelState.current
      if (now.off || now.locked || !now.activeZone) { rockEnd(); return }
      volumeByRef.current(delta)
      showVolume()
    }
    rocking.current = { wait: setTimeout(() => { rocking.current.run = setInterval(again, 140) }, 420) }
  }
  const volumeByRef = useRef(volumeBy)
  volumeByRef.current = volumeBy
  // The mouse wheel over the rocker steps the volume as its keys do: up raises, a notch a press.
  // A wheel that counts in pixels (trackpads, and Chromium's mouse wheel) gives a notch per 100.
  const rockerRef = useRef(null)
  const wheelState = useRef(null)
  useEffect(() => {
    const el = rockerRef.current
    if (!el) return undefined
    let carry = 0
    const onWheel = (event) => {
      event.preventDefault()
      const mode = event.deltaMode
      const along = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? -event.deltaY : event.deltaX
      if (!along) return
      let notches
      if (mode === 0) { carry += along; notches = Math.trunc(carry / 100); carry -= notches * 100 } else notches = Math.sign(along)
      if (!notches) return
      const now = wheelState.current
      if (now.off) { setOff(false); return }
      if (now.locked || !now.activeZone) return
      volumeByRef.current(notches * 2)
      now.showVolume()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])
  // Mute held for three seconds mutes every room, or unmutes them; let go sooner, it is the
  // room in hand's.
  // The Rooms key: a press goes to Rooms; held for two seconds it locks the controller, and
  // held again it unlocks it. Locked, the screen answers nothing.
  const [locked, setLocked] = useState(false)
  wheelState.current = { off, locked, activeZone, showVolume }
  const roomsHold = useRef(null)
  // Lock Controller, in Controller Settings, asks for the same thing.
  useEffect(() => {
    const lock = () => setLocked(true)
    window.addEventListener('sonora:cr200:lock', lock)
    return () => window.removeEventListener('sonora:cr200:lock', lock)
  }, [])
  const roomsDown = () => {
    if (off) { setOff(false); return }
    keySound('down', 1)
    clearTimeout(roomsHold.current)
    roomsHold.current = setTimeout(() => { roomsHold.current = null; setLocked((v) => !v) }, 2000)
  }
  const roomsUp = () => {
    if (!roomsHold.current) return
    clearTimeout(roomsHold.current)
    roomsHold.current = null
    if (!locked) go('rooms')
  }
  const muteHold = useRef(null)
  const muteDown = () => {
    if (off) { setOff(false); return }
    if (locked) return
    keySound('down', 1)
    muteHold.current = setTimeout(() => {
      muteHold.current = null
      const all = groups.every((g) => zones[g.coordinator]?.group_muted)
      groups.forEach((g) => actions.setMute(g.coordinator, !all, true))
    }, 3000)
  }
  const muteUp = () => {
    if (!muteHold.current) return
    clearTimeout(muteHold.current)
    muteHold.current = null
    if (activeZone) { actions.setMute(activeZone.uuid, !muted, grouped); showVolume() }
  }
  // Into the cradle and out of it, when the setting changes (dock.jsx draws and moves it).
  const rootRef = useRef(null)
  const deviceRef = useRef(null)
  const rigRef = useRef(null)
  const cradleRef = useRef(null)
  const cradleCanvasRef = useRef(null)
  const lcdRef = useRef(null)
  const cradleView = useCradleView({ canvasRef: cradleCanvasRef, boxRef: cradleRef, state: cradle, drop: 520, zoomEvent: 'sonora:crzoom' })
  // The cradle's shadows laid on the room's tabletop while it stands in one.
  // Standing in a scene: the room's light on the cradle (cradle3d.js) and on the case (the ambient layer).
  const sceneReady = useSceneReady(backdrop)
  const sceneTint = backdrop && docked && contact && sceneReady === backdrop ? tintFor(backdrop) : null
  useEffect(() => { cradleView.room(sceneTint) }, [cradleView, sceneTint])
  // Docked in a scene, the case stands on its tabletop (layout.js), and moves there, or back to the
  // middle, in a glide when the scene is changed.
  // From one scene to another, or to or from none, the docked controller and cradle rise into the
  // air, the scenes crossfade under them (gliding to their new place meanwhile, where that changes),
  // and they come back down (dock.jsx sceneHop).
  const hopping = useRef(false)
  const pickScene = (next) => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (hopping.current || still || next === backdrop || !(docked && contact)) { if (!hopping.current) setBackdrop(next); return }
    hopping.current = true
    wakeSound()
    sceneHop({ caseEl: deviceRef.current, cradle: cradleView, change: () => setBackdrop(next), hold: 600, onLand: dropSound, zoom: scaleNow }).finally(() => { hopping.current = false })
  }
  const stoodOn = useRef(null)
  useLayoutEffect(() => {
    const next = standFor(backdrop)
    const first = stoodOn.current === null
    stoodOn.current = backdrop
    if (first) { setStand(next); return }
    glideTo(rootRef.current, '.cr-device', () => setStand(next))
  }, [backdrop])
  const holding = useWaitForCradle(cradleView, dockWanted)
  const moving = useRef(false)
  // Whether the controller is going into the cradle or coming out: the scene waits for the end.
  const [inMotion, setInMotion] = useState(false)
  const [recheck, setRecheck] = useState(0)
  useLayoutEffect(() => { setDockBox(docked ? DOCK_BOX : null) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (moving.current || dockWanted === docked) return
    const root = rootRef.current
    const el = deviceRef.current
    const to = dockWanted
    const commit = () => {
      flushSync(() => { setDocked(to); setCradle(to ? 'on' : 'off'); setContact(to) })
      setDockBox(to ? DOCK_BOX : null)
    }
    if (!root || !el?.animate) { commit(); return }
    moving.current = true
    setInMotion(true)
    ;(async () => {
      // Out of the effect first: React draws nothing while one runs.
      await new Promise((resolve) => { requestAnimationFrame(resolve) })
      if (to) flushSync(() => setCradle('coming'))
      try {
        await cradleMotion({
          toDocked: to, root, stage: rigRef.current || root, caseEl: el, cradle: cradleView, drop: 520, lift: 60, pace: 0.5,
          // The screen's pixel blocks drawn at the size each frame draws them (PixelFilter).
          onZoom: (k) => {
            const lcd = lcdRef.current
            const n = screenBlockNow()
            if (!lcd || !n) return
            const base = 'brightness(var(--cr-screen, 1))'
            // The full block's filter only at full size: a hair smaller, its spot is under a display pixel.
            const m = k == null || k >= 0.999 ? n : Math.min(n - 1, Math.floor(n * k + 0.02))
            lcd.style.filter = k == null || m >= n ? `url(#cr-px) ${base}` : m >= 2 ? `url(#cr-px-${m}) ${base}` : base
          },
          box: { w: 624 + DOCK_BOX.l + DOCK_BOX.r, h: 988 + DOCK_BOX.t + DOCK_BOX.b }, zoom: scaleNow,
          reduced: Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
          commit, onSeat: () => { setContact(true); seatSound() }, onLift: () => { flushSync(() => setContact(false)); seatSound(true) },
        })
      } catch (exc) { console.warn('cradle', exc); commit() }
      moving.current = false
      setInMotion(false)
      // Now that the view has eased back to rest, what is placed by where the cradle stands (the
      // scene behind it) is placed again: measured during the motion, it was off.
      window.dispatchEvent(new Event('sonora:crzoom'))
      setRecheck((v) => v + 1)
    })()
  }, [dockWanted, docked, recheck]) // eslint-disable-line react-hooks/exhaustive-deps
  const clock = useClock()
  const members = (activeGroup?.members || []).map((uuid) => zones[uuid]).filter(Boolean)
  // The body runs up under the room bar on the screens that name no one room.
  const tall = program === 'rooms'

  return (
    <div className="cr-root" ref={rootRef} style={holding ? { visibility: 'hidden' } : undefined} data-docked={docked || undefined} data-program={program} data-connected={connected || undefined}>
      {!phone && <BackdropLayer id={backdrop} shown={docked && contact && !inMotion} boxRef={cradleRef} zoomEvent="sonora:crzoom" />}
      {/* The cradle, rendered over the whole window under everything else (dock.jsx); kept, unseen
          while the controller is out of it, so going in never waits for it. Never on a phone. */}
      {!phone && <CradleCanvas ref={cradleCanvasRef} />}
      <div className="cr-rig" ref={rigRef}>
      {!phone && <CradleBox ref={cradleRef} state={cradle} />}
      <div className="cr-device" ref={deviceRef}>
        <span className="cr-ambient" data-on={sceneTint ? '' : undefined} aria-hidden="true" />
        <span className="cr-ambient cr-ambient-hi" data-on={sceneTint ? '' : undefined} aria-hidden="true" />
        <span className="cr-sensor" aria-hidden="true" />
        <button type="button" className="cr-logo" onClick={() => { if (!locked && !off) { setAsleep(false); setAbout(true) } }} title={t('about.menu')} aria-label={t('about.menu')}><G.Wordmark /></button>
        <div className="cr-glass">
          <div className="cr-lcd" ref={lcdRef} data-tall={tall || undefined} style={{ '--cr-screen': 0.3 + 0.7 * (prefs.screenBrightness / 100), ...(block ? { filter: 'url(#cr-px) brightness(var(--cr-screen, 1))' } : {}) }}>
            <div className="cr-annunciator" aria-hidden="true">
              <span className="cr-ann-wifi" data-on={connected || undefined}><i /><i /><i /><i /></span>
              <span className="cr-ann-clock">{clock}</span>
              {armed && <span className="cr-ann-alarm"><svg viewBox="0 0 17 24" width="17" height="24" aria-hidden="true" fill="currentColor"><path d="M8.500 4.500c3 0 5 2.300 5 5.500 0 3 .700 4.800 2 6.500h-14c1.300-1.700 2-3.500 2-6.500 0-3.200 2-5.500 5-5.500zM6.700 18h3.600a1.800 1.800 0 0 1-3.600 0z" /></svg></span>}
              {sleep.remaining ? <span className="cr-ann-sleep"><G.Moon size={14} /></span> : null}
              <span className="cr-ann-battery" data-charging={charge?.charging || undefined}>{charge?.charging ? <G.Plug /> : <i />}</span>
            </div>
            {!tall && (
              <div className="cr-zonebar" style={{ '--cr-icons': Math.min(3, Math.max(1, members.length)) }}>
                <span className="cr-zonebar-icons" aria-hidden="true">
                  {(members.length ? members : [null]).slice(0, 3).map((m, i) => <span key={m?.uuid || i} className="cr-zonebar-icon"><RoomMark uri={m?.room_icon} size={26} /></span>)}
                </span>
                <span className="cr-zonebar-names">{activeZone ? groupLabel : t('desk.browse.selectRoom')}</span>
                {members.length > 3 && <span className="cr-zonebar-count">{`+${members.length - 3}`}</span>}
              </div>
            )}
            <div className="cr-body" ref={screenRef}>
              <Ticker onDismiss={(item) => (item.noticeId ? dismiss(item.noticeId) : setMessages((prev) => prev.filter((x) => x.id !== item.id)))} items={[
                ...(!connected ? [{ id: 'offline', kind: 'warn', text: t('common.reconnecting') }] : []),
                ...alerts,
              ]} />
              <main className="cr-program" key={program}>{page}</main>
            </div>
            <nav className="cr-navbar">
              {nav.map((b) => (
                <button key={b.pos} type="button" className="cr-nav" data-pos={b.pos} disabled={b.disabled || undefined}
                        aria-label={b.label || b.text} title={b.label || undefined}
                        onPointerDown={() => keySound('down', 0.8)} onClick={b.onPress}>
                  {b.icon || <span>{b.text}</span>}
                </button>
              ))}
            </nav>
            {/* Windows, menus, and the volume are drawn here, on the screen, over all of the above. */}
            <div id="cr-lcd-layer" className="cr-lcd-layer" />
            {locked && (
              <div className="cr-locked" role="alertdialog" aria-label={t('cr.locked')}>
                <span className="cr-locked-mark" aria-hidden="true">Sonora</span>
                <p className="cr-locked-head">{t('cr.locked')}</p>
                <p className="cr-locked-hint">{t('cr.unlockHint')}</p>
                {/* An arrow above the Rooms key, sinking and turning blue, over and over. */}
                <svg className="cr-locked-arrow" viewBox="0 0 90 100" width="90" height="100" aria-hidden="true"><path d="M36 29h20v16h10L46 70 24 45h12z" /></svg>
              </div>
            )}
            {(asleep || off) && <button type="button" className="cr-asleep" aria-label={t('cr.prog.clock')} onClick={() => { if (!off) setAsleep(false) }} />}
            {volumeOpen && activeZone && (
              <div className="cr-volpop" onPointerDown={showVolume} onPointerMove={showVolume}>
                <p className="cr-volpop-title">{t('cr.volume')}</p>
                <Volumes zone={activeZone} group={activeGroup} zones={zones} />
              </div>
            )}
          </div>
        </div>
        {/* A key pressed with the mouse's other button is a key pressed. The browser's own menu would
            open there, and where it takes the release (Chromium, on Linux) the key stayed down. */}
        <div className="cr-keys" role="group" onContextMenu={(event) => event.preventDefault()} data-night={night || dark ? '' : undefined} data-preview={showKeys ? '' : undefined} style={{ '--cr-lit-level': prefs.buttonBrightness / 100 }}>
          <button type="button" className="cr-hkey cr-hkey-mute" aria-pressed={Boolean(muted)} aria-label={muted ? t('common.unmute') : t('common.mute')} title={muted ? t('common.unmute') : t('common.mute')}
                  disabled={!activeZone} onPointerDown={muteDown} onPointerUp={muteUp} onPointerLeave={() => { clearTimeout(muteHold.current); muteHold.current = null }}
                  onKeyDown={(event) => { if ((event.key === 'Enter' || event.key === ' ') && !event.repeat && activeZone) actions.setMute(activeZone.uuid, !muted, grouped) }}>
            <MuteMark />
          </button>
          <span className="cr-hkey cr-hkey-rocker" ref={rockerRef}>
            <button type="button" aria-label={t('desk.shortcuts.volDown')} title={t('desk.shortcuts.volDown')} disabled={!activeZone} onPointerDown={() => rock(-2)} onPointerUp={rockEnd} onPointerLeave={rockEnd} onPointerCancel={rockEnd}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { volumeBy(-2); showVolume() } }}><MinusMark /></button>
            <WedgeMark />
            <button type="button" aria-label={t('desk.shortcuts.volUp')} title={t('desk.shortcuts.volUp')} disabled={!activeZone} onPointerDown={() => rock(2)} onPointerUp={rockEnd} onPointerLeave={rockEnd} onPointerCancel={rockEnd}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { volumeBy(2); showVolume() } }}><PlusMark /></button>
          </span>
          <button type="button" className="cr-hkey cr-hkey-rooms" aria-label={t('cr.prog.rooms')} title={t('cr.prog.rooms')}
                  onPointerDown={roomsDown} onPointerUp={roomsUp} onPointerLeave={() => { clearTimeout(roomsHold.current); roomsHold.current = null }}>
            <RoomsMark />
          </button>
        </div>
      </div>
      </div>
      <div className="cr-corner">
        {/* From the top: the zoom (only in a scene), the scenes, into the cradle and out. */}
        <ZoomSlider t={t} gone={!prefs.docked} onPick={(at, glide) => { glideTo(rootRef.current, '.cr-device', () => setZoomAt(at), !glide); }} />
        {!phone && <BackdropButton value={backdrop} onPick={pickScene} t={t} away={!(docked && prefs.docked)} />}
        {/* Into the cradle and out, above full screen where that shows. Not on a phone. */}
        {!phone && (
          <button type="button" className="cr-full cr-dock" aria-label={t('cr.controllerMode')} title={`${t('cr.controllerMode')}: ${prefs.docked ? t('cr.docked') : t('cr.undocked')}`} aria-pressed={prefs.docked} onClick={() => writePref('docked', prefs.docked ? '0' : '1')}>
            {prefs.docked ? <G.Undock /> : <G.Dock />}
          </button>
        )}
        {canFull && (
          <button type="button" className="cr-full" aria-label={t('cr.fullScreen')} title={t('cr.fullScreen')} aria-pressed={full} onClick={toggleFull}>
            {full ? <G.FullScreenOff /> : <G.FullScreen />}
          </button>
        )}
      </div>
      <PixelFilter n={block} />
      {/* Sonora's own window, above the case at its own size, as in every other theme. */}
      {about && <div className="cr-about-host"><AboutSonora onClose={() => setAbout(false)} /></div>}
      {groupWindow && <GroupWindow group={groups.find((g) => g.id === groupWindow.id) || groupWindow} zones={zones} households={households} onClose={() => setGroupWindow(null)} />}
      {info && !prose && (
        <InfoWindow zone={info.now ? activeZone : null} item={info.now ? null : info.item} hzone={infoZone} room={activeZone}
                    serviceName={info.now ? (activeZone?.transport?.service_name || serviceNameOf(activeZone?.transport?.media_uri, activeZone?.transport?.service_id)) : info.serviceName}
                    onClose={() => setInfo(null)} onMessage={say} onOpen={infoOpen} onFavoritesChanged={() => setFavoritesEpoch((v) => v + 1)}
                    onAddToPlaylist={(pick, source) => setAddTo({ picks: [pick], source: source || info.source || '', hzone: infoZone })}
                    services={services.byHousehold?.[householdOf(households, infoZone)?.id] || Object.values(services.byHousehold || {}).flat()} />
      )}
      {prose && <ProseWindow node={prose} onClose={() => { setProse(null); setInfo(null) }} onBack={() => setProse(null)} />}
      {addTo && <AddToPlaylistWindow picks={addTo.picks} source={addTo.source} hzone={addTo.hzone} onClose={() => setAddTo(null)} onMessage={say} />}
      {linking && <LinkServiceWindow households={households} preset={linking} onClose={() => setLinking(null)} onLinked={() => setServicesVersion((v) => v + 1)} />}
      <LibraryLoginAsk />
      {pauseAsk && (
        <Confirm title={t('cr.pauseAllAsk')} action={t('desk.grouping.noneYes')} cancelLabel={t('scenes.quiet.no')} onClose={() => setPauseAsk(false)}
                 onConfirm={() => { setPauseAsk(false); pauseEverything(actions, shownGroups, zones) }} />
      )}
    </div>
  )
}
// The time on the status bar, in the reader's own form, kept to the minute.
function useClock() {
  const { language } = useI18n()
  const read = () => new Date().toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })
  const [now, setNow] = useState(read)
  useEffect(() => {
    const id = setInterval(() => setNow(read()), 15000)
    return () => clearInterval(id)
  }, [language]) // eslint-disable-line react-hooks/exhaustive-deps
  return now
}

// The legends on the case's keys and the marks on the soft buttons, drawn here.
const mark = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
function MuteMark() {
  return <svg viewBox="0 0 32 32" width="30" height="30" {...mark}><path d="M6 12.5h5l7-6v19l-7-6H6z" /><path d="M5 27 27 5" /></svg>
}
function MinusMark() { return <svg viewBox="0 0 24 24" width="24" height="24" {...mark}><path d="M4 12h16" /></svg> }
function PlusMark() { return <svg viewBox="0 0 24 24" width="24" height="24" {...mark}><path d="M4 12h16M12 4v16" /></svg> }
function WedgeMark() { return <svg className="cr-hkey-wedge" viewBox="0 0 32 16" width="30" height="15" aria-hidden="true"><path d="M2 14 30 2v12z" fill="currentColor" /></svg> }
// A house, solid, with a music note cut out of it.
function RoomsMark() {
  return (
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d="M16 3.5 2.5 15.2l1.7 2 2.3-2V27h19V15.2l2.3 2 1.7-2-5-4.3V5.5h-3.2v2.6zM14.4 12.6l5.2-1.5v8.6a2.3 2.3 0 1 1-1.5-2.1v-3.6l-2.2.7v6.3a2.3 2.3 0 1 1-1.5-2.1z" />
    </svg>
  )
}
// Back: a solid arrow, dark at its foot. Information: a plain letter i.
function BackMark() {
  return (
    <svg viewBox="0 0 41 35" width="41" height="35" aria-hidden="true">
      <defs><linearGradient id="cr-nav-ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6e6e6e" /><stop offset="1" stopColor="#262626" /></linearGradient></defs>
      <path d="M0 17.5 18 0v10.5h23v14H18V35z" fill="url(#cr-nav-ink)" />
    </svg>
  )
}
function InfoMark() {
  return (
    <svg viewBox="0 0 8 32" width="8" height="32" aria-hidden="true">
      <defs><linearGradient id="cr-nav-ink-i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7a7a7a" /><stop offset="1" stopColor="#2a2a2a" /></linearGradient></defs>
      <circle cx="4.5" cy="3" r="3" fill="url(#cr-nav-ink-i)" /><path d="M0.5 9.5h6.5V32H2V12H0.5z" fill="url(#cr-nav-ink-i)" />
    </svg>
  )
}
function NoteMark() {
  return (
    <svg className="cr-nav-note" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="2" fill="#5a5d60" />
      <path d="M17 27V12l10-2.4v14" fill="none" stroke="#e9eaeb" strokeWidth="2.4" strokeLinejoin="round" />
      <ellipse cx="14.2" cy="27.2" rx="3.4" ry="2.6" fill="#e9eaeb" /><ellipse cx="24.2" cy="23.8" rx="3.4" ry="2.6" fill="#e9eaeb" />
    </svg>
  )
}

export default {
  id: 'cr200',
  name: 'CR200',
  thumbnail,
  description: 'Available 2009-2012. An aluminum body paired a vertical 3.5" 640x480 touchscreen with physical buttons. Mostly loved by all who used it. Reconstructed from artifacts online.',
  colorScheme: 'dark',
  strings,
  tokens,
  // The controller is the same in both; the room it is in is not. Dark is a dim room with the
  // keys lit; Light is a lit one. Declaring both draws the chooser's Light, Dark, and System.
  variants: {
    dark: { tokens: {}, colorScheme: 'dark', thumbnail },
    light: { tokens: {}, colorScheme: 'dark', thumbnail: lightThumbnail },
  },
  Shell,
}
