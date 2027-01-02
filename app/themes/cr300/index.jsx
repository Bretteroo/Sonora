import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import RoomMark from './roomicons.jsx'
import { flushSync } from 'react-dom'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { homeZone } from '../../frontend/src/lib/browserRoom.js'
import { APP } from '../../frontend/src/lib/meta.js'
import { useOneAlert } from '../../frontend/src/lib/oneAlert.js'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { useSleepTimer, useSecondsLeft, clockText } from '../../frontend/src/lib/useSleepTimer.js'
import AboutSonora, { useAboutRequest } from '../../frontend/src/components/AboutSonora.jsx'
import { CodeQuestion } from '../../frontend/src/components/ThemeCodeAsk.jsx'
import { useAlarms } from '../../frontend/src/lib/useAlarms.js'
import { useScenes } from '../../frontend/src/lib/scenes.js'
import { api } from '../../frontend/src/lib/api.js'
import { useShellSelection } from '../../frontend/src/lib/shellSelection.js'
import { useThemeLanding, useThemeHome, useTheme } from '../../frontend/src/lib/theme.jsx'
import { nowPlayingArt } from '../../frontend/src/components/Art.jsx'
import { MarqueeProvider, MarqueeText } from '../../frontend/src/lib/marquee.jsx'
import * as G from './glyphs.jsx'
import { BackdropLayer, BackdropButton, useFadeAway, useBackdrop, standFor, tintFor, useSceneReady } from './Backdrop.jsx'
import { glideTo } from './glide.js'
import { Ticker, Confirm } from './kit.jsx'
import { KeyboardPage } from './Keyboard.jsx'
import { canGoBack, goBack, useBack } from './back.js'
import { PROGRAM_KEY, readStored, writeStored, useServices, useLibraryPresence, useAccountChoice,
         useQueue, householdOf, groupTitle, nextTransport, togglePlay, canAct, canNext, canPrevious,
         isLoaded, usePrefetchProviders, nowSummary, serviceIcon } from './house.js'
import { PlayerProgram, RestStage, VolumesWindow } from './Player.jsx'
import { QueueProgram } from './Queue.jsx'
import Library, { AddToPlaylistWindow } from './Library.jsx'
import HomeProgram, { useArtColor, leaveForStage } from './Home.jsx'
import { GroupWindow } from './Rooms.jsx'
import ClockProgram from './Clock.jsx'
import ClockFace from './ClockFace.jsx'
import SetupProgram, { LinkServiceWindow, RemoveService, forgetSettingsRow } from './Setup.jsx'
import InfoWindow, { ProseWindow } from './Info.jsx'
import ScenesProgram, { SceneQuietAsk, LibraryLoginAsk } from './Scenes.jsx'
import { keySound, seatSound, dropSound, wakeSound, bootSound } from './sound.js'
import { usePrefs, readPrefs, showsClock, writePref, useTriedStyle } from './prefs.js'
import { styleFor, styleOf, paintOf } from './styles.js'
import { fetchPicture } from './pictures.js'
import MotionWall from './MotionWall.jsx'
import { attachFade, crossfade, noFade } from './fade.js'
import { loadFaces } from './fonts.js'
import { useSize, setZoomAt, zoomPlace, setStand, setDockBox, scaleNow, DEVICE_W, DEVICE_H, ZOOM_EVENT } from './layout.js'
import { CradleBox, CradleCanvas, DOCK_BOX, DOCK_DROP, LOWER_MS, onPhone, useCradleBattery, useCradleView, useWaitForCradle, cradleMotion, sceneHop } from './dock.jsx'
import { DoomProgram, DOOM_TITLE } from './Doom.jsx'
import { attachFocus, turn, turnTo, roll, ok, letGo, useFocus, wheelCounter, onSlider, nudgeRow, openerRow } from './focus.js'
import { watchGlare } from './glare.js'
import { useSunDown } from '../../frontend/src/lib/sun.js'
import { tokens } from './tokens.js'
import './cr300.css'
import thumbnail from './thumbnail.webp'
import lightThumbnail from './thumbnail-light.webp'
import strings from './strings.js'

// CR300: Sonora as a handheld controller that was never made, as one might be in 2030.
//
// A wide slab, held in two hands. At its left a pane of black glass over an OLED screen of 800
// by 450; at its right a wheel of knurled metal with a key in its middle and a ring of light
// round it that shows the volume; under the glass six keys (Back, Home, Music, and the
// transport), and under the wheel three more (the volume down, Mute, and up). Everything can be
// done with the wheel and the keys alone, and the screen answers a finger besides (focus.js).
//
// The screen shows one thing at a time, in two halves. The left is what is in view: the rooms on
// their ring, the cover of what plays, or the picture and the full name of whatever the wheel is
// on. The right is the lens: the list of what can be chosen, drawn as the rim of a drum the wheel
// turns. The screen takes its one color from the cover of what is playing.

// The style kept in this browser: its picture may have to be fetched (pictures.js), and is asked
// for as the page opens, so that it is here when the screen is. The screen would otherwise open on
// the style's still picture.
const keptPicture = paintOf(styleOf(readPrefs().style))?.picture
if (keptPicture) fetchPicture(keptPicture)

const DOOM_VOLUME_KEY = 'sonora.cr300.doomVolume'
const PROGRAMS = ['home', 'player', 'queue', 'library', 'scenes', 'clock', 'alarms', 'setup']

// How fast the controller goes into its cradle and comes out, against the times dock.jsx is
// written in: twice as fast.
const DOCK_PACE = 0.5

// What is left on the room's sleep timer, counting down by the second. On its own so that the
// second's turn draws only the figure, not the whole screen.
function SleepLeft({ zone }) {
  const left = useSecondsLeft(zone)
  return left ? clockText(left) : null
}

// The zoom (layout.js zoomPlace), at the window's bottom right: a round button with a magnifying
// glass, which opens a slider out to its left, from the whole scene at the left end, marked by a
// landscape, to the controller filling the window at the right, marked by the controller.
// Not drawn as pixel blocks, the screen can be any size, so the slider runs smoothly, with no stops. Moved, it says above its knob how far along it is,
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
    window.addEventListener('sonora:c3size', on)
    window.addEventListener('sonora:c3zoom', on)
    window.addEventListener('sonora:c3place', on)
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('sonora:c3size', on); window.removeEventListener('sonora:c3zoom', on); window.removeEventListener('sonora:c3place', on); window.removeEventListener('resize', on) }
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
    else if (event.key === 'Escape') { shut(); boxRef.current?.querySelector('.c3-zoomer')?.focus() }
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
  const label = t('c3.zoom')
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
    <div ref={boxRef} className="c3-zoom" data-open={open || undefined} data-told={(open && told) || undefined} data-off={off || undefined} data-away={away || undefined} aria-hidden={away || undefined} inert={away || undefined}
         style={{ '--c3-zoom-at': share }} onPointerEnter={() => clearTimeout(shutRef.current)} onPointerLeave={leave}
         onBlur={(event) => { if (openNow.current && !boxRef.current?.contains(event.relatedTarget)) shut() }}>
      <span className="c3-zoom-n" aria-hidden="true">{percent}</span>
      <div className="c3-zoom-pane" id="c3-zoom-pane">
        {/* The controller small at this end and big at the other. */}
        <svg className="c3-zoom-end" viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
          <rect x="4" y="1.5" width="8" height="13" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
          <rect x="5.6" y="3.4" width="4.8" height="3.8" fill="currentColor" opacity="0.7" />
        </svg>
        <div ref={trackRef} className="c3-zoom-range" role="slider" tabIndex={off || !open ? -1 : 0} aria-label={label} aria-disabled={off || undefined}
             aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-valuetext={percent}
             onPointerDown={down} onPointerMove={(event) => { if (event.buttons & 1) at(event, false) }} onKeyDown={key}>
          <span className="c3-zoom-track" aria-hidden="true"><span className="c3-zoom-fill" style={{ width: `${share * 100}%` }} /></span>
          <span className="c3-zoom-thumb" aria-hidden="true" style={{ left: `calc(8px + (100% - 16px) * ${share})` }} />
        </div>
        <svg className="c3-zoom-end" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <rect x="4" y="1.5" width="8" height="13" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <rect x="5.6" y="3.4" width="4.8" height="3.8" fill="currentColor" opacity="0.7" />
        </svg>
      </div>
      <button type="button" className="c3-zoomer" aria-label={label} title={label} aria-expanded={open} aria-controls="c3-zoom-pane"
              onClick={() => { if (open) shut(); else { clearTimeout(shutRef.current); setOpen(true) } }}>
        <G.Zoom />
      </button>
    </div>
  )
}



// --- the wheel ----------------------------------------------------------------------------------
// A ring of metal that turns under a finger drawn round it, a detent every fifteen degrees, and
// under the mouse's own wheel a detent a notch (focus.js wheelCounter). The key in its middle presses whatever the wheel
// is on. Round it, let into the case, a ring of light: lit from seven o'clock as far round as the
// volume of the room in hand, in the screen's color, and dim while the room is muted.
const DETENT = 15
function Wheel({ onTurn, onOk, onOkUp = null, level, muted, label, flash = '' }) {
  const grooves = useGrooves()
  const ring = useRef(null)
  const face = useRef(null)
  const drag = useRef(null)
  const spun = useRef(0)
  const [okDown, setOkDown] = useState(false)
  // The key let go, for whatever goes on for as long as it is held.
  const okUp = () => { setOkDown((was) => { if (was) onOkUp?.(); return false }) }
  const spin = (deg) => { spun.current += deg; if (face.current) face.current.style.transform = `rotate(${spun.current.toFixed(2)}deg)` }
  const angleOf = (event) => {
    const r = ring.current.getBoundingClientRect()
    return Math.atan2(event.clientY - (r.top + r.height / 2), event.clientX - (r.left + r.width / 2)) * 180 / Math.PI
  }
  const down = (event) => {
    if (event.target.closest('.c3-ok')) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drag.current = { angle: angleOf(event), acc: 0 }
  }
  const move = (event) => {
    const d = drag.current
    if (!d) return
    const angle = angleOf(event)
    let delta = angle - d.angle
    if (delta > 180) delta -= 360
    if (delta < -180) delta += 360
    d.angle = angle
    if (!delta) return
    spin(delta)
    d.acc += delta
    if (Math.abs(d.acc) < DETENT) return
    // One detent to a move, and what is left over dropped: a jerk of the hand cannot skip a row.
    const step = Math.sign(d.acc)
    d.acc = 0
    onTurn(step, true)
  }
  const up = () => { drag.current = null }
  useEffect(() => {
    const el = ring.current
    if (!el) return undefined
    // The mouse's wheel says down or up for itself, and the ring is shown turning with it:
    // rolled up, clockwise; rolled down, the other way.
    const count = wheelCounter((steps) => { spin(-steps * DETENT); onTurnRef.current(steps, false) })
    const onWheel = (event) => { event.preventDefault(); count(event) }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])
  const onTurnRef = useRef(onTurn)
  onTurnRef.current = onTurn
  // The ring of light: 280 degrees of it, from seven o'clock round to five.
  const R = 150
  const at = (deg) => [160 + R * Math.cos((deg * Math.PI) / 180), 160 + R * Math.sin((deg * Math.PI) / 180)]
  const arc = (from, to) => { const [x0, y0] = at(from); const [x1, y1] = at(to); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}` }
  const shown = Math.max(0, Math.min(100, level ?? 0))
  return (
    <div className="c3-wheel" ref={ring} data-muted={muted || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(event) => event.preventDefault()}>
      <svg className="c3-wheel-light" viewBox="0 0 320 320" aria-hidden="true">
        <path className="c3-wheel-light-track" d={arc(130, 410)} />
        {/* The whole track, dashed as far as the level: a dash eases smoothly where a new path swung free of the track. */}
        {level != null && shown > 0 && <path className="c3-wheel-light-level" d={arc(130, 410)} pathLength="100" style={{ strokeDasharray: `${shown} 200` }} />}
        {/* A message on the screen: the whole ring lights once and dies away. */}
        {flash && <path key={flash} className="c3-wheel-light-flash" data-kind={flash.startsWith('warn') ? 'warn' : undefined} d={arc(130, 410)} />}
      </svg>
      <span className="c3-wheel-well" aria-hidden="true" />
      <span className="c3-wheel-ring" aria-hidden="true" style={{ '--c3-groove': `${360 / grooves}deg` }}><span className="c3-wheel-face" ref={face}><i /></span></span>
      <button type="button" className="c3-ok" aria-label={label} title={label} data-down={okDown || undefined}
              onPointerDown={(event) => { event.preventDefault(); setOkDown(true); onOk() }} onPointerUp={okUp} onPointerLeave={okUp} onPointerCancel={okUp}
              onKeyDown={(event) => { if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) { event.preventDefault(); onOk(); onOkUp?.() } }} />
    </div>
  )
}

// How many grooves the wheel's knurling has: three hundred at its own fineness, or as many as
// leave each groove three of the display's pixels wide where the knurling is narrowest, at the
// size the case is drawn. Finer than that, the grooves and the display's pixels fall in and out
// of step round the wheel, and rings of false pattern show in it.
const KNURL_FROM = 108
function countGrooves() {
  if (typeof window === 'undefined') return 300
  const pixels = 2 * Math.PI * KNURL_FROM * scaleNow() * (window.devicePixelRatio || 1)
  return Math.max(48, Math.min(300, Math.floor(pixels / 3)))
}
function useGrooves() {
  const [n, setN] = useState(countGrooves)
  useEffect(() => {
    const on = () => setN(countGrooves())
    on()
    window.addEventListener('sonora:c3size', on)
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('sonora:c3size', on); window.removeEventListener('resize', on) }
  }, [])
  return n
}

// A key of the case: down while a finger or the mouse button is on it. `onDown` at the press,
// `onUp` at its end, told whether it was a whole press: it was not where the pointer slid off the
// key, and then only what the press began (a wait, a key held down in a game) is ended. `onHeld`
// once, when it has been down for a moment; one that `repeats` goes on while it is held.
const HELD_MS = 650
function HardKey({ className = '', label, onDown, onUp = null, onHeld = null, repeats = false, disabled = false, pressed = null, act = null, children }) {
  const timers = useRef(null)
  const [down, setDown] = useState(false)
  const fn = useRef({})
  fn.current = { onDown, onUp, onHeld }
  const stop = (whole) => {
    setDown(false)
    if (!timers.current) return
    clearTimeout(timers.current.first); clearInterval(timers.current.each); clearTimeout(timers.current.held)
    timers.current = null
    if (!fn.current.onUp) return
    if (whole) crossfade()
    fn.current.onUp(whole)
  }
  const start = (event) => {
    event.preventDefault()
    if (disabled) return
    stop(false)
    setDown(true)
    keySound('down', 1)
    crossfade()
    fn.current.onDown?.()
    timers.current = { first: null, each: null, held: onHeld ? setTimeout(() => fn.current.onHeld?.(), HELD_MS) : null }
    if (repeats) timers.current.first = setTimeout(() => { if (timers.current) timers.current.each = setInterval(() => fn.current.onDown?.(true), 140) }, 420)
  }
  useEffect(() => () => stop(false), []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button type="button" className={`c3-key ${className}`} aria-label={label} title={label} data-act={act || undefined} data-down={down || undefined} aria-disabled={disabled || undefined}
            aria-pressed={pressed === null ? undefined : Boolean(pressed)}
            onPointerDown={start} onPointerUp={() => stop(true)} onPointerLeave={() => stop(false)} onPointerCancel={() => stop(false)}
            onKeyDown={(event) => { if ((event.key === 'Enter' || event.key === ' ') && !event.repeat && !disabled) { event.preventDefault(); crossfade(); onDown?.(); onUp?.(true) } }}
            onContextMenu={(event) => event.preventDefault()}>
      {children}
    </button>
  )
}

// What the wheel is on, drawn large in the left half of the screen: its picture (or its mark),
// and its name and what is under its name in full, where the list has room for one line of each.
function Preview() {
  const { el } = useFocus()
  const host = useRef(null)
  const lastPage = useRef(null)
  useEffect(() => {
    const box = host.current
    if (!box) return undefined
    // Choices for one thing (a song's Remove and Move, the ways to play an album): that thing
    // stays up whichever of them the wheel is on, as the row they came from had it here. Its name
    // is the page's own by then, and is not said again.
    const about = el?.closest?.('[data-c3-from]') ? openerRow() : null
    const run = () => {
      // Its page has gone this moment, and the wheel is about to be on something else: what is up
      // stays until then. Cleared here, a cover both pages show went and faded in again.
      if (el && !el.isConnected) return
      const row = el
      // A setting that says what it does (and may show it in a picture of its own): the words,
      // and the picture under them, only while its row is on the line, the row that is marked.
      const say = row?.getAttribute('data-c3-say') || ''
      const pictured = row?.querySelector('[data-c3-picture] svg') || null
      if (say || pictured) {
        const near = row.hasAttribute('data-near')
        const sayKey = near ? `say|${say}|${pictured ? pictured.outerHTML : ''}` : 'say|'
        if (box.dataset.key === sayKey) return
        box.dataset.key = sayKey
        delete box.dataset.pic; delete box.dataset.parts; delete box.dataset.over
        box.replaceChildren()
        if (!near) return
        if (say) { const p = document.createElement('p'); p.className = 'c3-preview-say'; p.textContent = say; box.append(p) }
        if (pictured) {
          const pic = document.createElement('span')
          pic.className = 'c3-preview-pic'
          pic.dataset.picture = ''
          const mark = pictured.cloneNode(true)
          mark.removeAttribute('width'); mark.removeAttribute('height')
          pic.append(mark)
          box.append(pic)
        }
        return
      }
      const from = row && (about || row)
      // Its own picture, or, for a row with none (a song of an album, shown by its number), the
      // picture of the page it is on: an album's cover stays up while any of its songs is chosen,
      // and so does the record drawn for an album that has no cover.
      const art = from && !from.querySelector('img, svg') ? from.closest('.c3-lens')?.querySelector('[data-page-art]') : from
      const img = art?.querySelector('img') || null
      const src = img?.currentSrc || img?.getAttribute('src') || ''
      // A picture that would not load shows its stand-in over the row's tile: the stand-in is
      // what the row shows, so it is what is drawn here, not the tile under it.
      const stand = !src ? art?.querySelector('.c3-row-art svg[data-fallback], .c3-art-row svg[data-fallback]') : null
      const svg = !src ? stand || art?.querySelector('.c3-row-lead svg, .c3-mm-icon svg, .c3-li-lead svg, .c3-zone-icon svg, svg.c3-defart, .c3-row-art svg, .c3-art-row svg') : null
      const sub = from?.querySelector('.c3-row-sub, .c3-li-sub, .c3-qrow-sub, .c3-mm-title small')?.textContent || about?.getAttribute('data-c3-by') || ''
      // The name alone: a row may hold its second line inside its name.
      const named = about ? null : row?.querySelector('.c3-row-title, .c3-li-title, .c3-mm-title, .c3-qrow-title, .c3-setrow-text, .c3-group-name')
      const title = named ? [...named.childNodes].filter((n) => !(n.nodeType === 1 && n.matches('small'))).map((n) => n.textContent).join('') : ''
      // A row may say what is under its name in parts (a scene's groups of rooms, each with
      // what it plays): each is then set down by itself, a line's space between it and the next.
      let parts = []
      try { parts = JSON.parse(from?.getAttribute('data-c3-parts') || '[]') } catch { parts = [] }
      const key = `${src}|${svg ? svg.outerHTML.length : 0}|${title}|${sub}|${parts.join('\n')}`
      if (box.dataset.key === key) return
      box.dataset.key = key
      delete box.dataset.parts
      delete box.dataset.over
      // The same picture as the row before (every scene's star) stays up as it is: only the words
      // under it change.
      const picKey = src ? `src:${src}` : svg ? `svg:${svg.outerHTML}` : ''
      const held = box.querySelector('.c3-preview-pic')
      const keep = held && picKey && box.dataset.pic === picKey ? held : null
      for (const child of [...box.children]) if (child !== keep) child.remove()
      box.dataset.pic = ''
      // Only where the left half is free: a page that draws something of its own there keeps it.
      const page = row?.closest('.c3-layer, .c3-menu, .c3-kbpage, .c3-main')
      if (!row || !row.matches('.c3-lens *') || !page || (page.matches('.c3-layer-dialog') && !about)
        || page.querySelector('.c3-info-head, .c3-picker, .c3-group-head, .c3-wiz-body:not([data-list]), .c3-np-stage, .c3-orbit, .c3-clock, .c3-theme-preview, .c3-library[data-kb], .c3-window-say, .c3-room-pic, .c3-updates-say, .c3-side-say')) { keep?.remove(); return }
      if (keep) box.dataset.pic = picKey
      else {
        const pic = document.createElement('span')
        pic.className = 'c3-preview-pic'
        if (src) {
          const big = new Image()
          // Sonora's own picture, asked for at the size it is drawn here.
          big.src = src.startsWith('/api/art?') ? src.replace(/&s=\d+/, '&s=256') : src
          big.alt = ''
          if (img.closest('.c3-row-art-round')) pic.dataset.round = ''
          if (img.closest('.c3-svcimg')) pic.dataset.logo = ''
          // Until it has come, what the row shows under its picture meanwhile (a playlist's tile)
          // is shown here as well, so the two never differ while it loads; it is covered when the
          // picture arrives.
          const tile = img.closest('.c3-art-over')?.querySelector(':scope > svg.c3-defart')?.cloneNode(true)
          if (tile) {
            tile.removeAttribute('width'); tile.removeAttribute('height')
            pic.append(tile)
            big.dataset.wait = ''
            big.onload = () => { delete big.dataset.wait; tile.remove() }
          }
          // A picture that will not load is not drawn as the browser's broken-image glyph: the row's
          // own stand-in takes its place, as it does in the row. The row may be between tries of
          // its picture just then, holding the picture rather than its stand-in, so the stand-in is
          // waited for and copied when it comes.
          big.onerror = () => {
            if (!big.isConnected) return
            const swap = () => {
              const glyph = art.querySelector('svg[data-fallback]')
              if (!glyph || !big.isConnected) return Boolean(glyph) || !big.isConnected
              const stand = glyph.cloneNode(true)
              stand.removeAttribute('width'); stand.removeAttribute('height')
              delete pic.dataset.round
              delete pic.dataset.logo
              pic.dataset.stand = ''
              tile?.remove()
              big.replaceWith(stand)
              return true
            }
            if (swap()) return
            big.style.visibility = 'hidden'
            const watch = new MutationObserver(() => { if (swap()) watch.disconnect() })
            watch.observe(art, { childList: true, subtree: true })
          }
          pic.append(big)
        } else if (svg) {
          const mark = svg.cloneNode(true)
          mark.removeAttribute('width'); mark.removeAttribute('height')
          if (svg === stand) pic.dataset.stand = ''
          else pic.dataset.mark = ''
          pic.append(mark)
        }
        if (pic.firstChild) { box.append(pic); box.dataset.pic = picKey }
      }
      if (title && (src || svg)) { const h = document.createElement('p'); h.className = 'c3-preview-title'; h.textContent = title; box.append(h) }
      if (parts.length > 1 && (src || svg)) {
        box.dataset.parts = String(parts.length)
        for (const text of parts) { const p = document.createElement('p'); p.className = 'c3-preview-sub'; p.textContent = text; box.append(p) }
        // More of them than there is room for: the last in sight fades out at the foot.
        if (box.scrollHeight > box.clientHeight + 1) box.dataset.over = ''
      } else if (sub && (src || svg)) { const p = document.createElement('p'); p.className = 'c3-preview-sub'; p.textContent = sub; box.append(p) }
    }
    // Moving along a list, the preview follows a moment behind, so a wheel spun through it does
    // not redraw at every row. A page just opened is followed at once: the page before's picture
    // stayed up beside the new page's first row for a few frames.
    const page = el?.closest?.('.c3-lens') || null
    const opened = page !== lastPage.current
    lastPage.current = page
    // The row changing under the wheel (a setting turned, and the picture it hands over with it)
    // is followed too, and so is a cover given its address only now: a list's covers wait their
    // turn (frontend/src/lib/artTurns.js), and for one whose turn came after this had looked, the
    // plain mark the row had until then stayed up here beside the cover.
    const watch = el?.isConnected ? new MutationObserver(run) : null
    for (const at of [el, about, (about || el)?.closest?.('.c3-lens')?.querySelector('[data-page-art]')]) {
      if (at) watch?.observe(at, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-near', 'data-c3-say', 'src'] })
    }
    if (opened) { run(); return () => watch?.disconnect() }
    const id = setTimeout(run, 110)
    return () => { clearTimeout(id); watch?.disconnect() }
  }, [el])
  return <div className="c3-preview" ref={host} aria-hidden="true" />
}

// Whether something no longer wanted is still on the page: for "ms" more, the time it takes to
// fade out.
function useLinger(wanted, ms) {
  const [here, setHere] = useState(wanted)
  useEffect(() => {
    if (wanted) { setHere(true); return undefined }
    const timer = setTimeout(() => setHere(false), ms)
    return () => clearTimeout(timer)
  }, [wanted, ms])
  return wanted || here
}
const HUD_OUT_MS = 220

// The volume, shown over the screen for a moment when a key changes it: the gauge of the Home
// ring, on the ring's own middle and at its own size, so that at Home it is the ring's gauge lit
// up, with the figure in its middle.
// The first of `urls` that loads as a picture: the first of them until that is known, and the
// next where it fails.
function useFirstThatLoads(urls) {
  const key = urls.filter(Boolean).join('\n')
  const [found, setFound] = useState({ key, url: urls[0] || '' })
  useEffect(() => {
    let off = false
    const list = key ? key.split('\n') : []
    const tryAt = (i) => {
      if (off || i >= list.length) return
      const img = new Image()
      img.onload = () => { if (!off) setFound({ key, url: list[i] }) }
      img.onerror = () => tryAt(i + 1)
      img.src = list[i]
    }
    tryAt(0)
    return () => { off = true }
  }, [key])
  return found.key === key ? found.url : (urls[0] || '')
}

function VolumeHud({ level, muted, name, more = '', onMore = null, leaving = false }) {
  const R = 104
  const at = (deg) => [120 + R * Math.cos((deg * Math.PI) / 180), 120 + R * Math.sin((deg * Math.PI) / 180)]
  const arc = (from, to) => { const [x0, y0] = at(from); const [x1, y1] = at(to); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}` }
  return (
    <div className="c3-volhud" data-muted={muted || undefined} data-out={leaving || undefined} role="status">
      <svg viewBox="0 0 240 240" width="240" height="240" aria-hidden="true">
        <path className="c3-volhud-track" d={arc(130, 410)} />
        {level > 0 && <path className="c3-volhud-level" d={arc(130, 410)} pathLength="100" style={{ strokeDasharray: `${Math.min(100, level)} 200` }} />}
      </svg>
      {/* The level and the muted mark, one over the other: one fades out as the other fades in. */}
      <span className="c3-volhud-n"><span>{Math.round(level)}</span><G.Muted size={52} strokeWidth="1.3" /></span>
      <span className="c3-volhud-name">{name}</span>
      {/* Rooms playing together: the wheel's key goes on to each room's own volume. */}
      {more && <button type="button" className="c3-volhud-more" data-c3-skip onClick={onMore}>{more}</button>}
    </div>
  )
}

// Coming on: the name written across the screen a letter at a time, a ring drawn round it, and
// the whole of it gone again, in step with the sound (sound.js bootSound).
const BOOT_MS = 3400
function Boot() {
  return (
    <div className="c3-boot" role="presentation" data-c3-skip>
      <svg viewBox="0 0 800 450" aria-hidden="true">
        <circle className="c3-boot-ring" cx="400" cy="225" r="150" pathLength="100" />
        <circle className="c3-boot-ring c3-boot-ring-2" cx="400" cy="225" r="172" pathLength="100" />
        {/* The name as the case has it printed: the same letters, as outlines. */}
        <g className="c3-boot-name">
          {G.NAME_LETTERS.map((d, i) => <path key={i} className="c3-boot-letter" d={d} style={{ animationDelay: `${300 + i * 150}ms` }} />)}
        </g>
        <text className="c3-boot-version" x="400" y="286" textAnchor="middle">{APP.version}</text>
      </svg>
    </div>
  )
}

export function Shell() {
  const { zones, groups, households, connected, actions, notices, dismiss, servicesEpoch, libraryEpoch, favoritesEpoch: savedEpoch, scenesEpoch } = useSystem()
  // Scenes has a row at Home only once there is a scene to start; it is always in Settings.
  const { scenes: sceneList } = useScenes(scenesEpoch)
  const { t, language } = useI18n()
  const turned = useSize()
  // The scene the docked controller stands in (Backdrop.jsx), or none.
  const [backdrop, setBackdrop] = useBackdrop()
  const compact = true
  const [program, setProgramState] = useState(() => (PROGRAMS.includes(readStored(PROGRAM_KEY)) ? readStored(PROGRAM_KEY) : 'home'))
  // What was on the screen before, for the Back key: each change of screen is remembered, and
  // Back returns to the last one that is not the screen it is leaving.
  const trail = useRef([])
  const setProgram = useCallback((id) => {
    crossfade()
    setProgramState((was) => {
      if (was !== id) trail.current = [...trail.current.filter((p) => p !== id), was].slice(-8)
      return id
    })
    writeStored(PROGRAM_KEY, id)
  }, [])
  const go = setProgram
  const { activeId, activeGroup, activeZone, select } = useShellSelection({ byMember: true, preferAllWhenMany: true, everySystem: true })
  // One controller for every system in the house. The room in hand says which system the Music
  // menu, the queue, and the alarms are of. "This browser", the page's own room for sound, is
  // listed after every system's rooms.
  const systemFilter = 'all'
  const shownGroups = groups
  // Every list of rooms puts the groups of two or more before the rooms playing alone.
  const visibleGroups = useMemo(() => [
    ...shownGroups.filter((g) => (g.members?.length || 0) > 1),
    ...shownGroups.filter((g) => (g.members?.length || 0) <= 1),
  ], [shownGroups])
  const [setupPage, setSetupPage] = useState('')
  // Doom (Doom.jsx): while a game is on the screen the wheel and the keys of the case are the
  // game's, reached through `doom`, and the volume keys set the game's own sound.
  const doom = useRef(null)
  const [doomOn, setDoomOn] = useState(false)
  const [doomVol, setDoomVol] = useState(() => { const kept = Number(readStored(DOOM_VOLUME_KEY)); return kept > 0 && kept <= 100 ? kept : 70 })
  const [doomMuted, setDoomMuted] = useState(false)
  // Home, in a game, asks before leaving it. While it asks, the game is held and the wheel and
  // the keys are the controller's again, to answer with.
  const [doomAsk, setDoomAsk] = useState(false)
  const doomAskNow = useRef(false)
  // A saved game being named is typed on the controller's keyboard: the name as the game has
  // it, or null while none is being typed. The keys are the controller's for that too.
  const [doomName, setDoomName] = useState(null)
  const endDoomName = (text) => { doom.current?.name(text); setDoomName(null) }
  doomAskNow.current = doomAsk || doomName !== null
  const game = () => (doomAskNow.current ? null : doom.current)
  useEffect(() => { if (doomOn) doom.current?.hold(doomAsk) }, [doomAsk, doomOn])
  useEffect(() => { if (!doomOn) { setDoomAsk(false); setDoomName(null) } }, [doomOn])
  // Coming on: just chosen as the theme, or restarted from Controller Settings. The name is
  // drawn on the screen and a rising note sounds (Boot, below); 0 is not coming on.
  const [boot, setBoot] = useState(0)
  useEffect(() => {
    if (!boot) return undefined
    bootSound()
    const id = setTimeout(() => setBoot(0), BOOT_MS)
    return () => clearTimeout(id)
  }, [boot])
  // Chosen just now from the theme chooser: open on this theme's own theme page.
  useThemeLanding(() => { forgetSettingsRow(); setProgram('setup'); setSetupPage('appearance'); setBoot((n) => n + 1) })
  // Chosen from the fast theme switch: open on the main page.
  useThemeHome(() => { setProgram('home'); setBoot((n) => n + 1) })
  const [groupWindow, setGroupWindow] = useState(null)
  // Alarms opened from Now Playing is the room's own (its sleep timer); from Settings or the clock,
  // the whole house's: every room's timer.
  const [alarmsAll, setAlarmsAll] = useState(false)
  const [info, setInfo] = useState(null)
  const [prose, setProse] = useState(null)
  const [linking, setLinking] = useState(null)
  const [removingService, setRemovingService] = useState(null)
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
  // About Sonora, from the name on the case or asked for from outside the theme.
  useAboutRequest(() => setAbout(true))
  const [libraryRequest, setLibraryRequest] = useState(null)
  const [messages, setMessages] = useState([])
  // One message at a time, whether Sonora's notice or the controller's own word.
  const alerts = useOneAlert([
    ...notices.map((notice) => ({ id: `n-${notice.id}`, noticeId: notice.id, dismissible: true, title: t(notice.titleKey),
                                  text: notice.detail || (notice.detailKey ? t(notice.detailKey, notice.detailParams) : '') })),
    ...messages.map((message) => ({ ...message, dismissible: true, timed: true })),
  ])
  // Bumped when this theme saves or removes a favorite; savedEpoch is the store's, bumped when
  // the speakers announce a change made anywhere (another app included).
  const [favoritesEpoch, setFavoritesEpoch] = useState(0)
  const [servicesVersion, setServicesVersion] = useState(0)
  const [queueEdited, setQueueEdited] = useState(false)
  const screenRef = useRef(null)
  const oledRef = useRef(null)
  // The queue's keys: Edit puts a way out and a handle on every row; Clear and Save ask first.
  const [queueEdit, setQueueEdit] = useState(false)
  const [queueAsk, setQueueAsk] = useState(null)
  // The Library at its root is the Music menu; deeper, a list with a way back.
  const [libraryDepth, setLibraryDepth] = useState(0)

  useEffect(() => { loadFaces() }, [])
  useEffect(() => attachFocus(oledRef.current), [])
  useEffect(() => attachFade(), [])

  // --- the data every screen shares ------------------------------------------
  const services = useServices(servicesVersion + servicesEpoch)
  const libraryByHh = useLibraryPresence(households, servicesVersion + libraryEpoch)
  const [accountChoice, pickAccount] = useAccountChoice()
  const activeHousehold = activeZone ? householdOf(households, activeZone.uuid) : null
  const queue = useQueue(activeZone)
  const sleep = useSleepTimer(activeZone?.uuid)
  // A bell stands on the status line while any alarm of the system in hand is set.
  const { alarms } = useAlarms(activeZone?.uuid || '')
  const armed = (alarms || []).some((a) => a.Enabled === '1')
  useEffect(() => { setQueueEdited(false); setQueueEdit(false) }, [activeZone?.uuid])

  // Hands back a way to take the message down early, for one said before the speakers have
  // answered and then refused.
  const say = useCallback((text) => {
    if (!text) return () => {}
    const id = Date.now() + Math.random()
    const withdraw = () => setMessages((prev) => prev.filter((x) => x.id !== id))
    setMessages((prev) => [...prev.slice(-1), { id, text }])
    setTimeout(withdraw, 4500)
    return withdraw
  }, [])

  const serviceNameOf = useCallback((uri, sidFallback = null) => {
    const sid = Number((/[?&]sid=(\d+)/.exec(uri || '') || [])[1]) || sidFallback
    if (!sid || !activeHousehold) return ''
    return (services.byHousehold[activeHousehold.id] || []).find((s) => s.id === sid)?.name || ''
  }, [services.byHousehold, activeHousehold])

  // A queue song's own service, by its address or by what the row says of it. This browser is in
  // no household, so its songs go by the speaker they were browsed through.
  const serviceOf = (item) => {
    const sid = Number((/[?&]sid=(\d+)/.exec(item.uri || '') || [])[1]) || Number(item.service_id) || null
    const house = householdOf(households, item.from_zone || activeZone?.uuid)
    return { service_id: sid, service_name: (services.byHousehold[house?.id] || []).find((s) => s.id === sid)?.name || '' }
  }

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

  // What each playing room's service says about its item is read ahead, so a room just chosen
  // shows its rating buttons at once.
  usePrefetchProviders(zones, groups.map((g) => g.coordinator))

  const grouped = (activeGroup?.members?.length || 1) > 1
  const tr = activeZone?.transport || {}
  const muted = activeZone ? (grouped ? activeZone.group_muted : activeZone.muted) : false
  const level = activeZone ? ((grouped ? activeZone.group_volume : activeZone.volume) ?? 0) : null
  const groupLabel = activeGroup ? groupTitle(activeGroup, zones, t) : ''
  const common = { households, zones, activeZone, activeGroup, systemFilter, onMessage: say, compact }
  const volumeBy = (delta) => {
    if (!activeZone) return
    const next = Math.max(0, Math.min(100, (level ?? 0) + delta))
    if (grouped) actions.setGroupVolume(activeZone.uuid, next)
    else actions.setVolume(activeZone.uuid, next)
  }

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

  // The room the wheel is on at Home (the screen takes its color from it, below).
  const [peek, setPeek] = useState('')

  // --- the screen in view -------------------------------------------------------------
  const openMusic = () => { setLibraryRequest({ n: Date.now(), kind: 'root' }); go('library') }
  // Play Now on something that only plays (Library.jsx): on to Now Playing with its list put
  // away. The Music page's place is kept, so Back returns to the list the station was chosen from.
  const [arriveStaged, setArriveStaged] = useState(false)
  // The song just chosen in the queue, for the player to show until the room is on it.
  const [picked, setPicked] = useState(null)
  const playedOnly = (stack) => {
    if (stack?.length > 1) setLibraryRequest({ n: Date.now(), kind: 'node', path: stack.slice(1, -1), node: stack[stack.length - 1] })
    setArriveStaged(true)
    go('player')
  }
  const playingNow = (uuid) => ['PLAYING', 'TRANSITIONING'].includes(zones[uuid]?.transport?.state)
  // A room pressed at Home: its Now Playing. A playing room: Home is seen going, and the big
  // player takes its place as it stands.
  const openRoom = (group) => {
    if (!playingNow(group?.coordinator)) { setArriveStaged(false); go('player'); return }
    leaveForStage(oledRef.current, () => { noFade(); setArriveStaged(true); go('player') })
  }
  const sleepText = sleep.remaining ? <SleepLeft zone={activeZone?.uuid} /> : ''
  // A service's logo, for the room it plays in.
  const serviceLogo = (sid, uuid) => serviceIcon(services.raw, sid, householdOf(households, uuid)?.id || '')
  const page = program === 'doom' ? (
    <DoomProgram bridge={doom} level={doomVol} muted={doomMuted} onRunning={setDoomOn} onName={setDoomName} covered={doomAsk || doomName !== null}
                 onLeave={() => go(trail.current[trail.current.length - 1] === 'setup' ? 'setup' : 'home')} />
  ) : program === 'player' ? (
    <PlayerProgram zone={activeZone} serviceLogo={serviceLogo} group={activeGroup} zones={zones} queue={queue} onMessage={say}
                   onGroup={(g) => g && setGroupWindow(g)} onInfo={openInfoForNow} onClock={() => { setAlarmsAll(false); go('alarms') }} onMusic={openMusic}
                   ringing={Boolean(alarmOf(activeZone))} onStopAlarm={stopAlarm} sleeping={sleepText}
                   arriveStaged={arriveStaged} onArrived={() => setArriveStaged(false)} picked={picked && picked.uuid === activeZone?.uuid ? picked : null} onPickedDone={() => setPicked(null)}
                   onRoomSettings={() => {
                     // One room: its settings. Several playing together: the rooms, to choose one.
                     const members = activeGroup?.members || (activeZone ? [activeZone.uuid] : [])
                     if (!members.length) return
                     forgetSettingsRow()
                     setSetupPage(members.length > 1 ? { rooms: members } : { room: members[0] })
                     go('setup')
                   }} />
  ) : program === 'queue' ? (
    <QueueProgram zone={activeZone} serviceLogo={serviceLogo} queue={queue} onMessage={say} onEdited={() => setQueueEdited(true)} edit={queueEdit} ask={queueAsk} onAsk={setQueueAsk} onEdit={() => setQueueEdit((v) => !v)}
                  onInfo={(item) => openInfoForItem(item, { hzone: activeZone?.uuid })} onPlayed={(n, item) => { setPicked(item && activeZone ? { uuid: activeZone.uuid, n, item, at: performance.now(), ...serviceOf(item) } : null); setArriveStaged(true); go('player') }} />
  ) : program === 'library' ? (
    <Library {...common} roomChosen={Boolean(activeId)}
             servicesByHh={services.byHousehold} servicesRaw={services.raw} libraryByHh={libraryByHh} accountChoice={accountChoice} pickAccount={pickAccount}
             request={libraryRequest} onInfo={openInfoForItem} onLinkService={setLinking} onRemoveService={setRemovingService}
             favoritesEpoch={favoritesEpoch + savedEpoch} onFavoritesChanged={() => setFavoritesEpoch((v) => v + 1)} servicesVersion={servicesVersion + servicesEpoch}
             queueEdited={queueEdited} onQueueReplaced={() => setQueueEdited(false)}
             onDepth={setLibraryDepth} onPlayedOnly={playedOnly} extras={[]}
             firsts={activeZone ? [{ id: 'queue', title: t('desk.queue.title'), glyph: 'Queue', sub: [groupLabel, queue.items.length ? String(queue.items.length) : ''].filter(Boolean).join(' · '), onOpen: () => go('queue') }] : []} />
  ) : program === 'clock' ? (
    <ClockFace armed={armed} snoozed={Boolean(ringing?.transport?.snooze_running || tr.snooze_running)}
               onSnooze={ringing?.transport?.alarm_running ? () => api.snoozeAlarm(ringing.uuid).catch(() => {}) : null} />
  ) : program === 'alarms' ? (
    <ClockProgram {...common} everyRoom={alarmsAll} onClock={() => go('clock')} />
  ) : program === 'scenes' ? (
    <ScenesProgram zones={zones} onMessage={say} />
  ) : program === 'setup' ? (
    <SetupProgram {...common} page={setupPage} setPage={setSetupPage} onLinkService={setLinking}
                  servicesVersion={servicesVersion + servicesEpoch} onServicesChanged={() => setServicesVersion((v) => v + 1)}
                  onLock={() => setLocked(true)} onTurnOff={() => setOff(true)}
                  onRestart={() => { clearScreen(); go('home'); setBoot((n) => n + 1) }}
                  onAlarms={() => { setAlarmsAll(true); go('alarms') }} onScenes={() => go('scenes')} onDoom={() => go('doom')} />
  ) : (
    <HomeProgram groups={visibleGroups} zones={zones} households={households} activeId={activeGroup?.coordinator} onSelect={select} onPeek={setPeek}
                 onOpen={openRoom}
                 extras={sceneList.length ? [{ id: 'scenes', title: t('scenes.title'), glyph: 'Sparkle', onOpen: () => go('scenes') }] : []} />
  )

  // --- the keys of the case -------------------------------------------------------------
  // Display Off, from the Clock: the screen goes dark until it is touched.
  const [asleep, setAsleep] = useState(false)
  // Turned off, from Controller Settings: dark until a key of the case is pressed.
  const [off, setOff] = useState(false)
  // Held for two seconds, the Home key locks the controller, and held again unlocks it. Locked,
  // the screen and the other keys answer nothing.
  const [locked, setLocked] = useState(false)
  const prefs = usePrefs()
  // Most styles have a picture drawn behind everything (MotionWall.jsx), one that moves or one that
  // is drawn once. Until it is on the screen, and wherever none can be drawn, a plain ground is worn.
  const [pictured, setPictured] = useState(false)
  // The keys' legends light after sunset whatever the appearance, and under the Dark appearance by day.
  const night = useSunDown()
  const dark = useTheme().resolvedAppearance === 'dark'
  // Lit for a moment by the Button Brightness setting (see Setup.jsx).
  const [showKeys, setShowKeys] = useState(false)
  useEffect(() => {
    const on = (event) => setShowKeys(Boolean(event.detail))
    window.addEventListener('sonora:c3keys', on)
    return () => window.removeEventListener('sonora:c3keys', on)
  }, [])
  useEffect(() => {
    const lock = () => setLocked(true)
    window.addEventListener('sonora:c3lock', lock)
    return () => window.removeEventListener('sonora:c3lock', lock)
  }, [])
  // In its cradle or out, never on a phone. `docked` is what is shown and in force; it follows the
  // setting once the controller has gone in or come out. In the cradle it charges.
  const [phone] = useState(onPhone)
  const dockWanted = prefs.docked && !phone
  const [docked, setDocked] = useState(dockWanted)
  const [cradle, setCradle] = useState(dockWanted ? 'on' : 'off')
  // Charging from the moment it seats on the cradle's contacts to the moment it lifts off them.
  const [contact, setContact] = useState(dockWanted)
  // In the cradle or on its way down into it: the shadow the controller throws while it is held
  // up in the air goes as it comes down (over the time that takes) and comes back as it lifts,
  // where it used to stay to the end of the move and then go all at once.
  const [low, setLow] = useState(dockWanted)
  // Whether the controller is going into the cradle or coming out: the scene waits for the end.
  const [inMotion, setInMotion] = useState(false)
  const charge = useCradleBattery(contact, null)
  // At rest: gone dim while the room in hand plays. The screen then keeps what plays, across the
  // whole of it and dimmed, where it would keep the time (RestStage, Player.jsx), for as long as
  // Keep Now Playing On says for a controller in its cradle or out of it.
  const keepFor = docked ? prefs.keepDocked : prefs.keepUndocked
  const [kept, setKept] = useState(false)
  // The dimmed clock's own time (Player Sleep) is up: the screen is black until it is woken.
  const [black, setBlack] = useState(false)
  const resting = asleep && !off && !black && !kept && keepFor !== 0 && docked === contact && Boolean(activeZone) && isLoaded(tr) && (tr.state === 'PLAYING' || tr.state === 'TRANSITIONING')
  useEffect(() => {
    setKept(false)
    if (!asleep || keepFor <= 0) return undefined
    const id = setTimeout(() => setKept(true), keepFor * 1000)
    return () => clearTimeout(id)
  }, [asleep, keepFor])
  useEffect(() => { if (!asleep) setBlack(false) }, [asleep])
  useEffect(() => {
    if (!asleep || off || resting || prefs.playerSleep === 0) return undefined
    const id = setTimeout(() => setBlack(true), prefs.playerSleep * 1000)
    return () => clearTimeout(id)
  }, [asleep, off, resting, prefs.playerSleep])

  // --- the screen's color -------------------------------------------------------------
  // Taken from the cover of what the room in view plays: the room the wheel is on at Home, else
  // the room in hand (and at rest, always the room in hand: it is that room's song on the screen).
  const colorZone = (!resting && program === 'home' && zones[peek]) || activeZone
  // Of the addresses a cover has (the speaker's, the service's), the first that loads: the
  // speaker's own is the first of them and is not always there (a station whose art the speaker
  // answers 404 for), and the styles then drew as if nothing played beside a cover in plain sight.
  const colorArt = useFirstThatLoads(colorZone && colorZone.transport?.source !== 'tv' && isLoaded(colorZone.transport || {})
    ? nowPlayingArt(colorZone.host, colorZone.transport, { zone: colorZone.uuid }) : [])
  const accent = useArtColor(colorArt)
  // The style the screen wears (styles.js): the one kept, or one being tried on in Settings. Its
  // colors go on the screen; its highlight, as light, on the case. Basic Black is neither.
  const tried = useTriedStyle()
  const worn = styleFor(tried || prefs.style, accent)
  // Left alone for the time set (one time for a controller on its cradle, one for a controller in
  // the hand; none for Never), the screen dims to the clock. Anything that moves wakes it. Lyrics on the screen
  // are being read, with nothing touched, and keep it lit.
  const sleepAfter = (docked ? prefs.sleepDocked : prefs.sleepUndocked) * 1000
  useEffect(() => {
    // A game is played from the keyboard as much as from the case, and its keys are not heard here.
    if (asleep || off || program === 'doom' || !sleepAfter) return undefined
    let timer = 0
    const stir = () => {
      clearTimeout(timer)
      timer = setTimeout(() => { if (oledRef.current?.querySelector('.c3-lyrics')) stir(); else setAsleep(true) }, sleepAfter)
    }
    stir()
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']
    events.forEach((name) => document.addEventListener(name, stir, { passive: true, capture: true }))
    return () => { clearTimeout(timer); events.forEach((name) => document.removeEventListener(name, stir, { capture: true })) }
  }, [asleep, off, sleepAfter, program])
  const motion = prefs.motion === 'on' || (prefs.motion === 'charge' && !docked)
  useEffect(() => {
    if (!asleep) return undefined
    const wake = () => setAsleep(false)
    const events = motion ? ['pointermove', 'keydown', 'wheel'] : ['keydown', 'wheel']
    const id = setTimeout(() => events.forEach((name) => document.addEventListener(name, wake, { passive: true, capture: true })), 400)
    return () => { clearTimeout(id); events.forEach((name) => document.removeEventListener(name, wake, { capture: true })) }
  }, [asleep, motion])
  // A key pressed on a dark screen lights it and does no more; on a locked one, nothing.
  const gate = () => {
    if (off) { setOff(false); return true }
    if (asleep) { setAsleep(false); return true }
    return locked
  }
  const [hud, setHud] = useState(false)
  const hudTimer = useRef(null)
  // Rooms playing together: while the gauge is up, the wheel's key (or a touch on the gauge's
  // own key) goes on to every room's volume with the group's, the page Now Playing has, so that
  // one room can be turned up or down there and then. Back leaves it.
  const [quickMix, setQuickMix] = useState(false)
  const showVolume = useCallback(() => {
    setHud(true)
    clearTimeout(hudTimer.current)
    hudTimer.current = setTimeout(() => setHud(false), 2200)
  }, [])
  const openMix = () => { clearTimeout(hudTimer.current); setHud(false); if (!document.querySelector('.c3-oled:not(.c3-ghost) .c3-volumes')) setQuickMix(true) }
  useEffect(() => () => clearTimeout(hudTimer.current), [])
  // The gauge fades out as it faded in, and so stays that much longer than it is wanted; it goes
  // at once where every room's volume opens in its place.
  const hudWanted = hud && Boolean(activeZone || doomOn) && !asleep && !off
  const hudHere = useLinger(hudWanted, quickMix ? 0 : HUD_OUT_MS)
  const volumeByRef = useRef(volumeBy)
  volumeByRef.current = volumeBy
  // On the page of every room's volume the keys move the row the wheel is on, a room at a time.
  const mixRow = () => document.querySelector('.c3-oled:not(.c3-ghost) .c3-volumes .c3-mixer-row[data-c3-focus]')
  const rock = (delta, again) => {
    if (!again && gate()) return
    if (game()) {
      setDoomMuted(false)
      setDoomVol((was) => { const next = Math.max(0, Math.min(100, was + Math.sign(delta) * 5)); writeStored(DOOM_VOLUME_KEY, String(next)); return next })
      showVolume()
      return
    }
    if (!activeZone) return
    if (mixRow() && nudgeRow(Math.sign(delta))) return
    volumeByRef.current(delta); showVolume()
  }
  // The mouse's own wheel over the three keys of the volume, or the gaps between them, turns the
  // volume as the keys do: up is louder, a notch a press.
  const volRef = useRef(null)
  const rockNow = useRef(rock)
  rockNow.current = rock
  useEffect(() => {
    const el = volRef.current
    if (!el) return undefined
    const count = wheelCounter((steps) => rockNow.current(-2 * steps, false))
    const onWheel = (event) => { event.preventDefault(); count(event) }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])
  // Mute held for three seconds mutes every room, or unmutes them; let go sooner, it is the
  // room in hand's.
  const muteHold = useRef(null)
  const muteDown = () => {
    if (gate()) return
    if (game()) { setDoomMuted((v) => !v); showVolume(); return }
    muteHold.current = setTimeout(() => {
      muteHold.current = null
      const all = groups.every((g) => zones[g.coordinator]?.group_muted)
      groups.forEach((g) => actions.setMute(g.coordinator, !all, true))
    }, 3000)
  }
  const muteUp = (whole) => {
    if (!muteHold.current) return
    clearTimeout(muteHold.current)
    muteHold.current = null
    if (!whole) return
    // On the page of every room's volume, Mute is the row's: that room alone, or the group.
    const row = mixRow()
    if (row) { row.querySelector('.c3-ibtn')?.click(); return }
    if (activeZone) { actions.setMute(activeZone.uuid, !muted, grouped); showVolume() }
  }
  // Everything over the screen is put away: one Escape closes each of them.
  const clearScreen = () => {
    setInfo(null); setProse(null); setGroupWindow(null); setAddTo(null); setLinking(null); setRemovingService(null); setQuickMix(false)
    if (document.getElementById('c3-oled-layer')?.childElementCount) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  }
  // Whether Home is on the screen with nothing over it.
  const bareHome = () => {
    const layer = document.getElementById('c3-oled-layer')
    const over = Boolean(info || prose || groupWindow || addTo || linking || removingService || quickMix)
      || Boolean(layer && [...layer.children].some((el) => el.getClientRects().length))
    return program === 'home' && !over
  }
  const homeHold = useRef(null)
  const homeHeld = useRef(false)
  const homeDown = () => {
    if (off) { setOff(false); return }
    if (asleep) setAsleep(false)
    homeHeld.current = false
    clearTimeout(homeHold.current)
    homeHold.current = setTimeout(() => { homeHold.current = null; setLocked((v) => !v) }, 2000)
  }
  // Held for a moment at Home, the Home key turns the wheel to the first room or group of the list
  // that plays, which is then the one in hand. Where none plays, or the wheel is on it already,
  // nothing happens. Letting go does no more; held on, the key locks the controller.
  const homeStay = () => {
    if (!homeHold.current || locked || !bareHome()) return
    homeHeld.current = true
    const row = oledRef.current?.querySelector('.c3-home-row[data-playing]')
    if (!turnTo(row)) return
    select(row.getAttribute('data-group'))
    // A volume still on the screen is that of the room before.
    clearTimeout(hudTimer.current); setHud(false)
  }
  const homeUp = (whole) => {
    if (!homeHold.current) return
    clearTimeout(homeHold.current)
    homeHold.current = null
    if (!whole || locked || homeHeld.current) return
    // In a game, Home asks first.
    if (doom.current) { if (doomName !== null) endDoomName(null); setDoomAsk(true); return }
    // At Home with nothing over it, Home is the Now Playing of the room the wheel is on (else the
    // room in hand), if that room is playing; if it is not, the key does nothing.
    if (bareHome()) {
      const group = visibleGroups.find((g) => g.coordinator === peek) || activeGroup
      if (!group || !playingNow(group.coordinator)) return
      if (group.coordinator !== activeGroup?.coordinator) select(group.coordinator)
      openRoom(group)
      return
    }
    clearScreen(); go('home')
  }
  // Back steps out of whatever was gone into last: a slider held by the wheel, what is on top of
  // the screen, a list gone into, and then the screen itself, though never out of Home.
  const back = () => {
    if (gate()) return
    // In a game, Back is the game's own menu; Home leaves it.
    if (game()) { game().pad('menu', true); return }
    if (letGo()) return
    // A message that waits to be put away is put away first: nothing asks for a touch.
    const waiting = document.querySelector('.c3-oled:not(.c3-ghost) .c3-ticker-line[data-dismissible]:not([data-leaving])')
    if (waiting) { waiting.click(); return }
    const layer = document.getElementById('c3-oled-layer')
    const top = layer ? [...layer.children].reverse().find((el) => el.getClientRects().length) : null
    // Home is as far up as there is to go: with nothing over it, Back does nothing.
    if (program === 'home' && !top && !canGoBack()) return
    crossfade({ back: true })
    if (top) {
      const way = top.querySelector('[data-c3-back]')
      if (way) way.click()
      else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      return
    }
    if (goBack()) return
    if (program === 'library' && libraryDepth > 0) { window.dispatchEvent(new Event('sonora:c3back')); return }
    if (program === 'queue' && queueEdit) { setQueueEdit(false); return }
    const last = trail.current.pop()
    setProgramState(last || 'home')
    writeStored(PROGRAM_KEY, last || 'home')
  }
  // Info & Options stands over the screen: Back puts it away.
  useBack(() => { if (prose) setProse(null); else setInfo(null) }, Boolean(info || prose))
  // The gear key opens Settings at its first page, from anywhere.
  const settingsKey = () => { if (gate()) return; if (game()) { game().pad('weapon', true); return } if (doom.current) return; clearScreen(); forgetSettingsRow(); setSetupPage('root'); go('setup') }
  // The wheel turned by hand goes down a list to the right, or to the left where the reader has
  // turned it about (Invert Scroll Wheel); a slider is always more to the right. The arrow keys
  // and the mouse's own wheel say down or up themselves, and on a slider up is more (focus.js).
  const wheelTurn = (steps, byHand = false) => {
    if (gate()) return
    if (game()) { game().turn(steps); return }
    if (byHand) turn(prefs.invertWheel && !onSlider() ? -steps : steps)
    else roll(steps)
  }
  const wheelOk = () => { if (gate()) return; if (game()) { game().pad('ok', true); return } keySound('down', 1); if (hud && grouped) { openMix(); return } if (program === 'clock' && !chips.length && !document.querySelector('.c3-oled:not(.c3-ghost) .c3-clock-snooze')) { back(); return } ok() }
  const wheelOkUp = () => { game()?.pad('ok', false) }
  // The three keys under the screen, in a game: back up, forward, and open, each for as long as it is held.
  const gameKey = (name) => ({ onDown: () => { if (!gate()) game()?.pad(name, true) }, onUp: () => game()?.pad(name, false) })
  const what = nextTransport(tr)
  const play = () => { if (gate()) return; if (activeZone && isLoaded(tr) && canAct(tr)) togglePlay(actions, activeZone) }
  const skip = (dir) => () => {
    if (gate() || !activeZone) return
    if (dir > 0 ? canNext(tr) : canPrevious(tr)) (dir > 0 ? actions.next : actions.previous)(activeZone.uuid)
  }
  // The keyboard on the desk: the arrows turn the wheel, Enter is the key in its middle, and
  // Escape (or Backspace) is the case's Back key, wherever nothing is being typed. Heard before
  // anything on the screen hears it, and kept from it: each window would otherwise answer Escape
  // by itself, every one of them at once, where Back steps out of one thing at a time. Sonora's
  // own window, the buttons at the window's corner, and the keyboard on the screen keep their
  // own keys.
  const keysNow = useRef({})
  const doomNow = doom
  keysNow.current = { wheelTurn, wheelOk, back }
  useEffect(() => {
    // In a game the desk's keyboard is the game's, every key the game had on a PC: the function
    // keys, Ctrl to fire and Alt to step aside with whatever is held beside them, Tab, and the
    // rest. Sonora's own keys and the browser's (reload on F5, full screen on F11, back on Alt
    // and an arrow) give way for as long as the game is on the screen. Heard at the window,
    // ahead of every other listener on the page.
    const forGame = (event) => {
      if (!doomNow.current || doomAskNow.current || event.metaKey || event.code === 'F12') return false
      const on = event.target instanceof Element ? event.target : null
      if (on?.closest('input, textarea, select, [contenteditable], .c3-about-host, .c3-corner') || document.querySelector('.c3-about-host, .c3-size-menu, .c3-scene-menu')) return false
      event.preventDefault(); event.stopImmediatePropagation()
      if (!event.repeat) doomNow.current.key(event.code, event.type === 'keydown')
      return true
    }
    const keyUp = (event) => { forGame(event) }
    const key = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      const on = event.target instanceof Element ? event.target : null
      if (on?.closest('input:not([type="range"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable], .c3-about-host, .c3-corner')
        || document.querySelector('.c3-kbpage:not(.c3-ghost *), .c3-kb:not(.c3-ghost *), .c3-about-host, .c3-size-menu, .c3-scene-menu')) return
      const by = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[event.key]
      const take = () => { event.preventDefault(); event.stopPropagation() }
      if (by) { take(); keysNow.current.wheelTurn(by) }
      // Enter is the wheel's key wherever the keyboard's own focus lies on the screen: a list that
      // opens with its answer in force focused would otherwise have Enter press that answer and
      // not the row the wheel had been turned to. A button off the screen keeps its own Enter.
      else if (event.key === 'Enter' && (!on?.closest('button, a, [role="button"]') || on.closest('.c3-oled'))) { take(); keysNow.current.wheelOk() }
      else if (event.key === 'Escape' || event.key === 'Backspace') { take(); keysNow.current.back() }
    }
    const gameDown = (event) => { forGame(event) }
    window.addEventListener('keydown', gameDown, true)
    window.addEventListener('keyup', keyUp, true)
    document.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('keydown', gameDown, true); window.removeEventListener('keyup', keyUp, true); document.removeEventListener('keydown', key, true) }
  }, [])

  // --- the cradle ------------------------------------------------------------------------
  const rootRef = useRef(null)
  const deviceRef = useRef(null)
  const rigRef = useRef(null)
  const cradleRef = useRef(null)
  const cradleCanvasRef = useRef(null)
  const glareRef = useRef(null)
  const cradleView = useCradleView({ canvasRef: cradleCanvasRef, boxRef: cradleRef, state: cradle, drop: DOCK_DROP, zoomEvent: ZOOM_EVENT })
  // Standing in a scene: the room's light on the cradle (cradle3d.js) and on the case (the ambient
  // layer), and the cradle's shadows on the tabletop, once the scene's picture has come and the
  // controller has come to rest in it: they fade in with the scene, not ahead of it.
  const sceneReady = useSceneReady(backdrop)
  const sceneTint = backdrop && docked && contact && !inMotion && sceneReady === backdrop ? tintFor(backdrop) : null
  useEffect(() => { cradleView.room(sceneTint) }, [cradleView, sceneTint])
  useEffect(() => { cradleView.finish?.(dark) }, [cradleView, dark])
  // From one scene to another, or to or from none, the docked controller and cradle rise into the
  // air, the scenes crossfade under them, and they come back down (dock.jsx sceneHop).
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
    glideTo(rootRef.current, '.c3-device', () => setStand(next))
  }, [backdrop])
  const holding = useWaitForCradle(cradleView, dockWanted)
  const moving = useRef(false)
  const [recheck, setRecheck] = useState(0)
  useLayoutEffect(() => { setDockBox(docked ? DOCK_BOX : null) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (moving.current || dockWanted === docked) return
    const root = rootRef.current
    const el = deviceRef.current
    const to = dockWanted
    const commit = () => {
      flushSync(() => { setDocked(to); setCradle(to ? 'on' : 'off'); setContact(to); setLow(to) })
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
          toDocked: to, root, stage: rigRef.current || root, caseEl: el, cradle: cradleView, drop: DOCK_DROP, lift: 40, pace: DOCK_PACE,
          box: { w: DEVICE_W + DOCK_BOX.l + DOCK_BOX.r, h: DEVICE_H + DOCK_BOX.t + DOCK_BOX.b }, zoom: scaleNow,
          reduced: Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
          commit, onLower: () => setLow(true), onSeat: () => { setContact(true); seatSound() }, onLift: () => { flushSync(() => { setContact(false); setLow(false) }); seatSound(true) },
        })
      } catch (exc) { console.warn('cradle', exc); commit() }
      moving.current = false
      setInMotion(false)
      // Now that the view has eased back to rest, what is placed by where the cradle stands (the
      // scene behind it) is placed again: measured during the motion, it was off.
      window.dispatchEvent(new Event(ZOOM_EVENT))
      setRecheck((v) => v + 1)
    })()
  }, [dockWanted, docked, recheck]) // eslint-disable-line react-hooks/exhaustive-deps

  // The glare on the glass, there while the controller stands in its cradle, follows it wherever
  // it goes (glare.js): through the pauses of a move too, and looked at again whenever something
  // has put it somewhere new.
  const glare = useRef(null)
  useEffect(() => {
    glare.current = watchGlare({ device: deviceRef.current, glare: glareRef.current, busy: () => moving.current || hopping.current })
    return () => { glare.current?.stop(); glare.current = null }
  }, [])
  useEffect(() => { glare.current?.kick() }, [inMotion, docked, contact, cradle, backdrop, turned])
  // What the ring of light round the wheel flashes for: each message as it comes up on the screen
  // (amber for the one that says the house cannot be reached).
  const flashKey = !connected ? 'warn-offline' : alerts[0] && !alerts[0].leaving ? `note-${alerts[0].id}` : ''
  const clock = useClock(language)
  // The clock's one key, under it, while an alarm sounds. Otherwise the clock has none, and the
  // wheel's middle key goes back to where it was opened from.
  const chips = (program === 'clock' ? [
    ringing && { id: 'stop', text: t('c3.alarm.stop'), onPress: stopAlarm },
  ] : []).filter(Boolean)
  const nowIdle = nowSummary(tr, t)
  const lit = night || dark || showKeys

  return (
    <div className="c3-root" ref={rootRef} style={holding ? { visibility: 'hidden' } : undefined} data-docked={docked || undefined} data-low={low || undefined} data-program={program}
         data-connected={connected || undefined} data-turned={turned || undefined}>
      {!phone && <BackdropLayer id={backdrop} shown={docked && contact && !inMotion} boxRef={cradleRef} zoomEvent={ZOOM_EVENT} />}
      {/* The cradle, rendered over the whole window under everything else (dock.jsx); kept, unseen
          while the controller is out of it, so going in never waits for it. Never on a phone. */}
      {!phone && <CradleCanvas ref={cradleCanvasRef} />}
      <div className="c3-rig" ref={rigRef}>
        {!phone && <CradleBox ref={cradleRef} state={cradle} />}
        <div className="c3-device" ref={deviceRef} data-lit={lit || undefined} style={{ '--c3-accent': worn.lamp || undefined, '--c3-lit-level': prefs.buttonBrightness / 100, '--c3-lit-hot': Math.max(0, (prefs.buttonBrightness - 60) / 40).toFixed(3), '--c3-lower': `${Math.round(LOWER_MS * DOCK_PACE)}ms` }}>
          <span className="c3-ambient" data-on={sceneTint ? '' : undefined} aria-hidden="true" />
          <span className="c3-grille" aria-hidden="true" />
          <div className="c3-glass">
            <div className="c3-oled" ref={oledRef} data-program={program} data-dark={(asleep && !resting) || off || undefined} data-rest={resting || undefined}
                 data-screen-style={worn.vars ? worn.style.id : undefined} data-tone={worn.vars ? worn.style.tone : undefined}
                 data-motion={paintOf(worn.style) && pictured ? (worn.style.motion ? '' : 'still') : undefined}
                 style={{ '--c3-screen': 0.35 + 0.65 * (prefs.screenBrightness / 100), ...worn.vars }}>
              {paintOf(worn.style) && (!doomOn || doomAsk || doomName !== null) && <MotionWall style={worn.style} cover={colorArt} transport={colorZone?.transport} hand={activeZone?.transport} room={colorZone?.uuid || ''} onLive={setPictured} />}
              <header className="c3-status">
                <button type="button" className="c3-status-room" data-c3-skip onClick={() => { clearScreen(); go('home') }} aria-label={t('c3.home')}>
                  {activeZone ? <RoomMark uri={activeZone.room_icon} size={22} /> : <G.Rooms size={15} />}<span><MarqueeProvider enabled style="bounce"><MarqueeText>{activeZone ? groupLabel : t('desk.browse.selectRoom')}</MarqueeText></MarqueeProvider></span>
                </button>
                <span className="c3-status-marks" aria-hidden="true">
                  {!connected && <span className="c3-status-off"><G.Warning size={15} /></span>}
                  {locked && <G.Lock size={15} />}
                  {armed && <G.Alarm size={15} />}
                  {sleep.remaining ? <G.Moon size={15} /> : null}
                  <span className="c3-status-battery" data-charging={charge?.charging || undefined}><i style={{ width: `${Math.round((charge?.level ?? 0.8) * 100)}%` }} />{contact && <G.Bolt size={11} />}</span>
                  <span className="c3-status-clock">{clock}</span>
                </span>
              </header>
              <div className="c3-main" data-c3-page={program}>
                {chips.length > 0 && (
                  <div className="c3-chips">
                    {chips.map((chip) => <button key={chip.id} type="button" className="c3-chip" disabled={chip.disabled || undefined} aria-pressed={chip.on ? true : undefined} onClick={chip.onPress}>{chip.text}</button>)}
                  </div>
                )}
                <div id="c3-chips" className="c3-chips c3-chips-own" />
                <div className="c3-body c3-lens" ref={screenRef}>
                  <main className="c3-program" key={program}>{page}</main>
                </div>
              </div>
              {/* Windows, menus, and pages are drawn here, on the screen, over all of the above. */}
              <div id="c3-oled-layer" className="c3-oled-layer" />
              <div className="c3-ticker-host" data-c3-skip>
                <Ticker onDismiss={(item) => (item.noticeId ? dismiss(item.noticeId) : setMessages((prev) => prev.filter((x) => x.id !== item.id)))} items={[
                  ...(!connected ? [{ id: 'offline', kind: 'warn', text: t('common.reconnecting') }] : []),
                  ...alerts,
                ]} />
              </div>
              {/* The arc the lens's rows start on, about the wheel's middle, and the mark at the line. */}
              <svg className="c3-rail" viewBox="0 0 800 450" aria-hidden="true">
                <circle cx="984" cy="243" r="652" />
                <path d="M332 231v24" />
              </svg>
              <Preview />
              {boot > 0 && <Boot key={boot} />}
              {hudHere && doomOn && <VolumeHud level={doomVol} muted={doomMuted} name={DOOM_TITLE} more="" onMore={() => {}} leaving={!hudWanted} />}
              {hudHere && !doomOn && activeZone && <VolumeHud level={level ?? 0} muted={muted} name={groupLabel} more={grouped ? t('c3.volumeEach') : ''} onMore={openMix} leaving={!hudWanted} />}
              {locked && (
                <div className="c3-locked" role="alertdialog" aria-label={t('c3.locked')}>
                  <G.Lock size={40} />
                  <p className="c3-locked-head">{t('c3.locked')}</p>
                  <p className="c3-locked-hint">{t('c3.unlockHint')}</p>
                </div>
              )}
              {/* Dim, the screen keeps the time and what plays, faintly; off, nothing. In its cradle
                  with music playing it keeps the song across the whole screen, and the time over it,
                  as it does out of the cradle where that is asked for. */}
              {resting ? (
                <div className="c3-asleep" data-rest="" role="button" tabIndex={-1} aria-label={clock} onClick={() => setAsleep(false)}>
                  <span className="c3-rest-room"><RoomMark uri={activeZone?.room_icon} size={22} /><span>{groupLabel}</span></span>
                  <span className="c3-rest-clock">{clock}</span>
                  <RestStage zone={activeZone} serviceLogo={serviceLogo} />
                </div>
              ) : (asleep || off) && (
                <button type="button" className="c3-asleep" data-off={off || undefined} aria-label={clock} onClick={() => { if (!off) setAsleep(false) }}>
                  {!off && !black && <span className="c3-asleep-time">{clock}</span>}
                  {!off && !black && isLoaded(tr) && <span className="c3-asleep-now">{[nowIdle.title, nowIdle.sub].filter(Boolean).join(' · ')}</span>}
                </button>
              )}
            </div>
            {/* The screen's corners, painted over it from outside it: see the sheet. */}
            <i className="c3-oled-corners" aria-hidden="true" />
            <span className="c3-glare" ref={glareRef} data-on={contact || undefined} aria-hidden="true" />
          </div>
          <div className="c3-keys" role="group">
            <HardKey className="c3-key-back" label={t('common.back')} onDown={back}><G.Back size={22} /></HardKey>
            <HardKey className="c3-key-home" label={t('c3.home')} onDown={homeDown} onUp={homeUp} onHeld={homeStay}><G.Home size={22} /></HardKey>
            <HardKey className="c3-key-settings" label={t('common.settings')} onDown={settingsKey}><G.Gear size={22} /></HardKey>
            <span className="c3-keys-gap" aria-hidden="true" />
            <HardKey className="c3-key-prev" label={doomOn ? t('c3.doom.back') : t('common.previous')} {...(doomOn ? gameKey('back') : { onDown: skip(-1) })} disabled={!doomOn && (!activeZone || !canPrevious(tr))}><G.Previous size={22} /></HardKey>
            <HardKey className="c3-key-play" label={doomOn ? t('c3.doom.forward') : what === 'play' ? t('common.play') : what === 'stop' ? t('common.stop') : t('common.pause')} {...(doomOn ? gameKey('forward') : { onDown: play })} disabled={!doomOn && (!activeZone || !isLoaded(tr) || !canAct(tr))}
                     act={doomOn ? null : what === 'play' ? 'play' : 'pause'}>
              <G.PlayPause size={24} />
            </HardKey>
            <HardKey className="c3-key-next" label={doomOn ? t('c3.doom.use') : t('common.next')} {...(doomOn ? gameKey('use') : { onDown: skip(1) })} disabled={!doomOn && (!activeZone || !canNext(tr))}><G.Next size={22} /></HardKey>
          </div>
          <div className="c3-side">
            <button type="button" className="c3-logo" onClick={() => { if (!locked && !off) { setAsleep(false); setAbout(true) } }} title={t('about.menu')} aria-label={t('about.menu')}><G.Wordmark /></button>
            <Wheel onTurn={wheelTurn} onOk={wheelOk} onOkUp={wheelOkUp} level={doomOn ? doomVol : level} muted={doomOn ? doomMuted : muted} label={t('common.ok')} flash={asleep || off ? '' : flashKey} />
            <div className="c3-vol" role="group" ref={volRef}>
              <HardKey className="c3-key-down" label={t('desk.shortcuts.volDown')} onDown={(again) => rock(-2, again)} repeats disabled={!activeZone && !doomOn}><G.Minus size={22} /></HardKey>
              <HardKey className="c3-key-mute" label={muted ? t('common.unmute') : t('common.mute')} onDown={muteDown} onUp={muteUp} disabled={!activeZone && !doomOn} pressed={Boolean(doomOn ? doomMuted : muted)}><G.Muted size={22} /></HardKey>
              <HardKey className="c3-key-up" label={t('desk.shortcuts.volUp')} onDown={(again) => rock(2, again)} repeats disabled={!activeZone && !doomOn}><G.Plus size={22} /></HardKey>
            </div>
          </div>
          <span className="c3-led" data-charging={charge?.charging || undefined} data-on={contact || undefined} aria-hidden="true" />
        </div>
      </div>
      <div className="c3-corner">
        {/* From the top: the zoom (only in a scene), the scenes, into the cradle and out. */}
        {!turned && <ZoomSlider t={t} gone={!prefs.docked} onPick={(at, glide) => { glideTo(rootRef.current, '.c3-device', () => setZoomAt(at), !glide); }} />}
        {!phone && <BackdropButton value={backdrop} onPick={pickScene} t={t} away={!(docked && prefs.docked)} />}
        {/* Into the cradle and out, above full screen where that shows. Not on a phone. */}
        {!phone && (
          <button type="button" className="c3-full c3-dock" aria-label={t('c3.controllerMode')} title={`${t('c3.controllerMode')}: ${prefs.docked ? t('c3.docked') : t('c3.undocked')}`} aria-pressed={prefs.docked} onClick={() => writePref('docked', prefs.docked ? '0' : '1')}>
            {prefs.docked ? <G.Undock /> : <G.Dock />}
          </button>
        )}
        {canFull && (
          <button type="button" className="c3-full" aria-label={t('c3.fullScreen')} title={t('c3.fullScreen')} aria-pressed={full} onClick={toggleFull}>
            {full ? <G.FullScreenOff /> : <G.FullScreen />}
          </button>
        )}
      </div>
      {/* Sonora's own window, above the case at its own size, as in every other theme. */}
      {about && <div className="c3-about-host"><AboutSonora onClose={() => setAbout(false)} /></div>}
      {groupWindow && <GroupWindow group={groups.find((g) => g.id === groupWindow.id) || groupWindow} zones={zones} households={households} onClose={() => setGroupWindow(null)} />}
      {info && !prose && (
        <InfoWindow zone={info.now ? activeZone : null} item={info.now ? null : info.item} hzone={infoZone} room={activeZone}
                    serviceName={info.now ? (activeZone?.transport?.service_name || serviceNameOf(activeZone?.transport?.media_uri, activeZone?.transport?.service_id)) : info.serviceName}
                    onClose={() => setInfo(null)} onMessage={say} onOpen={infoOpen} onFavoritesChanged={() => setFavoritesEpoch((v) => v + 1)}
                    onAddToPlaylist={(pick, source) => setAddTo({ picks: [pick], source: source || info.source || '', hzone: infoZone })}
                    services={services.byHousehold?.[householdOf(households, infoZone)?.id] || Object.values(services.byHousehold || {}).flat()} />
      )}
      {quickMix && activeZone && grouped && (
        <VolumesWindow zone={activeZone} group={activeGroup} zones={zones} onClose={() => setQuickMix(false)} />
      )}
      {prose && <ProseWindow node={prose} onClose={() => { setProse(null); setInfo(null) }} onBack={() => setProse(null)} />}
      {addTo && <AddToPlaylistWindow picks={addTo.picks} source={addTo.source} hzone={addTo.hzone} onClose={() => setAddTo(null)} onMessage={say} />}
      {linking && <LinkServiceWindow households={households} preset={linking} onClose={() => setLinking(null)} onLinked={() => setServicesVersion((v) => v + 1)} />}
      {removingService && (
        <RemoveService service={removingService.service} zone={removingService.zone} gen={households.find((h) => h.id === removingService.hh)?.generation} onClose={() => setRemovingService(null)}
                       onDone={() => { setServicesVersion((v) => v + 1); say(t('c3.serviceRemoved', { service: removingService.service.name })) }} />
      )}
      <SceneQuietAsk onMessage={say} />
      <LibraryLoginAsk />
      {doomName !== null && doomOn && !doomAsk && (
        <KeyboardPage fields={[{ prompt: t('c3.doom.saveName'), initial: doomName }]} doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('c3.space')}
                      onBack={() => endDoomName(null)} onDone={([typed]) => endDoomName(typed)} />
      )}
      <CodeQuestion Ask={Confirm} />
      {doomAsk && doomOn && (
        <Confirm title={t('c3.doom.leaveAsk')} body={t('c3.doom.leaveMore')} action={t('desk.grouping.noneYes')} cancelLabel={t('scenes.quiet.no')} onClose={() => setDoomAsk(false)}
                 onConfirm={() => { setDoomAsk(false); go('home') }} />
      )}
    </div>
  )
}

// The time on the status line, in the reader's own form. It goes over as the minute does, since a
// style may be telling the time beside it; and it looks again every fifteen seconds in any case,
// for a computer that has been asleep.
function useClock(language) {
  const read = () => new Date().toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })
  const [now, setNow] = useState(read)
  useEffect(() => {
    let id = 0
    const look = () => { setNow(read()); id = setTimeout(look, Math.min(15000, 60020 - (Date.now() % 60000))) }
    look()
    return () => clearTimeout(id)
  }, [language]) // eslint-disable-line react-hooks/exhaustive-deps
  return now
}

export default {
  id: 'cr300',
  ownQuestions: true,
  name: 'CR300',
  thumbnail,
  description: 'The future we deserve. A virtual controller representing what dedicated, handheld Sonos control could look like today. Equally functional via touchscreen actions alone or through physical button and clickwheel control.',
  colorScheme: 'dark',
  strings,
  tokens,
  // The screen is the same in both; the case and the room it is in are not. Dark is a black case
  // in a dim room with its keys lit; Light is a white one in a lit room. Declaring both draws the
  // chooser's Light, Dark, and System.
  variants: {
    dark: { tokens: {}, colorScheme: 'dark', thumbnail },
    light: { tokens: {}, colorScheme: 'dark', thumbnail: lightThumbnail },
  },
  Shell,
}
