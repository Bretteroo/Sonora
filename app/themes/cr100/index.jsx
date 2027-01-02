import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { useShellSelection } from '../../frontend/src/lib/shellSelection.js'
import { useThemeLanding, useThemeHome, useTheme } from '../../frontend/src/lib/theme.jsx'
import AboutSonora, { useAboutRequest } from '../../frontend/src/components/AboutSonora.jsx'
import { useSunDown } from '../../frontend/src/lib/sun.js'
import { useElapsed } from '../../frontend/src/lib/useElapsed.js'
import { togglePlay, canNext, canPrevious } from './house.js'
import { layoutOf } from './NowPlaying.jsx'
import { press, setGate, useKeys, useSoftKeys, wheelMode } from './engine.js'
import { nav, useNav } from './nav.js'
import { PopupHost, popupCount, closeAllPopups, msg, sayFault, lowBattery, closeLowBattery, menu, keyboard, busy } from './popups.jsx'
import { faultText } from './faults.js'
import { usePrefs, writePref } from './prefs.js'
import { beep, seatSound, dropSound, wakeSound } from './sound.js'
import { loadFaces } from './fonts.js'
import { useSize, useScreenBlock, screenBlock as screenBlockNow, watchScreen, scaleNow, setZoomAt, zoomPlace, boxFilter, setStand, setDockBox, DEVICE_W, DEVICE_H } from './layout.js'
import { CradleBox, CradleCanvas, DOCK_BOX, onPhone, useCradleBattery, useCradleView, useWaitForCradle, cradleMotion, sceneHop } from './dock.jsx'
import { tokens, darkTokens } from './tokens.js'
import RoomsScreen from './Rooms.jsx'
import MusicPanel, { kbWords } from './Music.jsx'
import ClockScreen, { useAlarmWarp } from './Clock.jsx'
import VolumePanel from './Volume.jsx'
import * as G from './glyphs.jsx'
import { BackdropLayer, BackdropButton, useFadeAway, useBackdrop, standFor, tintFor, useSceneReady } from './Backdrop.jsx'
import { glideTo } from './glide.js'
import './cr100.css'
import thumbnail from './thumbnail.webp'
import darkThumbnail from './thumbnail-dark.webp'
import strings from './strings.js'

// CR100: the first Sonos controller, of 2005, as a page. A white case with a metal face, a
// screen of 320 by 240 pixels that is not touched, a wheel with a button in its middle, three
// soft keys under the screen whose jobs the screen names, and nine keys round them. Everything
// is done with the keys and the wheel, as it was; the screen only shows.

const hms = (seconds) => {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

// --- the battery, where the browser will say ----------------------------------------------------
function useBattery() {
  const [state, setState] = useState(null)
  useEffect(() => {
    let battery = null
    let live = true
    const read = () => { if (live && battery) setState({ charging: battery.charging, level: battery.level }) }
    if (typeof navigator !== 'undefined' && navigator.getBattery) {
      navigator.getBattery().then((b) => {
        battery = b; read()
        b.addEventListener('chargingchange', read); b.addEventListener('levelchange', read)
      }).catch(() => {})
    }
    return () => { live = false; battery?.removeEventListener('chargingchange', read); battery?.removeEventListener('levelchange', read) }
  }, [])
  return state
}

// --- the wheel ---------------------------------------------------------------------------------
// A finger drawn round the ring, read as the controller's driver read its wheel: the finger's
// place in whole degrees twenty times a second, and from one reading to the next:
//  - a step when the turn since the last step passes a mark: in a list 5 degrees for the first
//    step after touching or turning back and 18 after it, elsewhere 25; 15 anywhere once the
//    turn is quick;
//  - on a list of more than thirty rows, a long fast turn steps every 10 degrees and each step is
//    worth more rows the faster it goes, up to a limit that grows with the list;
//  - what is left over at a step is dropped; a turn back counts only at its third reading, which
//    also makes the first three readings of a touch count for nothing; a finger at rest loses a
//    degree of its turn each reading; a lift of under half a second keeps what had built up.
// The two speeds are the driver's own running sums, whole numbers and all.
const POLL_MS = 50
const turn = { prev: null, away: 99, acc: 0, fast: 0, slow: 0, first: true, dir: 0, back: 0, lifted: 0 }
function wheelLimit(length) {
  return Math.max(8, Math.min(350, Math.floor(length / (length > 5000 ? 45 : 30))))
}
function readWheel(value) {
  const st = turn
  if (st.prev == null) { st.prev = value; st.away += 1; return 0 }
  if (st.away > 9) { st.acc = 0; st.fast = 0; st.slow = 0; st.first = true; st.dir = 0; st.back = 0 }
  st.away = 0
  let delta = value - st.prev
  st.prev = value
  if (delta < -200) delta += 360
  else if (delta > 200) delta -= 360
  if (delta > 100 && st.dir < 0) delta -= 360
  else if (delta < -100 && st.dir > 0) delta += 360
  st.fast += (delta >> 3) - (st.fast >> 3)
  st.slow += (delta >> 5) - (st.slow >> 5)
  st.acc += delta
  const way = Math.sign(st.acc)
  if (way && way !== st.dir) {
    st.acc = 0
    st.back += 1
    if (st.back >= 3) { st.dir = way; st.fast = 0; st.slow = 0; st.first = true; st.back = 0 }
    return 0
  }
  if (way) st.back = 0
  const mode = wheelMode()
  const length = mode?.list ? (mode.length || 0) : 0
  const fast = Math.abs(st.fast)
  const slow = Math.abs(st.slow)
  let mark = mode?.list ? (st.first ? 5 : 18) : 25
  let rows = 1
  if (fast > 10 && slow > 0) {
    mark = 15
    if (fast + 2 >= slow && slow > 9 && length > 30) {
      const most = wheelLimit(length)
      mark = 10
      rows = Math.min(most, 2 + Math.floor(Math.floor(most * 10000 / 900) * (slow - 10) ** 2 / 10000))
    }
  }
  if (Math.abs(st.acc) > mark) { st.acc = 0; st.first = false; return way * rows }
  if (!st.first && Math.abs(delta) <= 1 && st.acc) st.acc -= Math.sign(st.acc)
  return 0
}
function Wheel({ onOk }) {
  const [okDown, setOkDown] = useState(false)
  const ring = useRef(null)
  const drag = useRef(null)
  const angleOf = (event) => {
    const r = ring.current.getBoundingClientRect()
    return Math.atan2(event.clientY - (r.top + r.height / 2), event.clientX - (r.left + r.width / 2)) * 180 / Math.PI
  }
  // The driver's angle fell as the finger went clockwise, which was down a list.
  const raw = (angle) => ((Math.round(-angle) % 360) + 360) % 360
  const stop = () => {
    if (!drag.current) return
    clearInterval(drag.current.timer)
    drag.current = null
    turn.prev = null
    turn.lifted = performance.now()
  }
  const down = (event) => {
    if (event.target.closest('.c1-ok')) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    stop()
    // The readings missed while the finger was away, as the driver counted them.
    turn.away += Math.floor((performance.now() - turn.lifted) / POLL_MS)
    drag.current = { angle: angleOf(event), timer: setInterval(() => {
      const steps = readWheel(raw(drag.current.angle))
      if (steps) press('wheel', -steps)
    }, POLL_MS) }
  }
  const move = (event) => { if (drag.current) drag.current.angle = angleOf(event) }
  useEffect(() => stop, []) // eslint-disable-line react-hooks/exhaustive-deps
  const up = stop
  return (
    <div className="c1-wheel" ref={ring} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(event) => event.preventDefault()}>
      <button type="button" className="c1-ok" aria-label="OK" data-down={okDown || undefined}
              onPointerDown={(e) => { e.preventDefault(); setOkDown(true); onOk() }} onPointerUp={() => setOkDown(false)} onPointerLeave={() => setOkDown(false)} onPointerCancel={() => setOkDown(false)} />
    </div>
  )
}

// A key of the case. Held, the keys that repeat do so after four tenths of a second and then
// every tenth; the others only go down and up.
function HardKey({ name, className, label, repeats = false, children }) {
  const timers = useRef(null)
  // Pressed while a finger or the mouse button is down on it, and only then. A phone browser can
  // leave :active on a key after a tap until the next touch somewhere else, so it is not used.
  const [down, setDown] = useState(false)
  const stop = (send) => {
    setDown(false)
    if (!timers.current) return
    clearTimeout(timers.current.first); clearInterval(timers.current.each)
    timers.current = null
    if (send) press(name, 'up')
  }
  const start = (event) => {
    event.preventDefault()
    stop(false)
    setDown(true)
    press(name, 'down')
    timers.current = { first: null, each: null }
    if (repeats) timers.current.first = setTimeout(() => { if (timers.current) { press(name, 'repeat'); timers.current.each = setInterval(() => press(name, 'repeat'), 100) } }, 400)
  }
  useEffect(() => () => stop(false), []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button type="button" className={`c1-key-hw ${className}`} aria-label={label} title={label} data-down={down || undefined}
            onPointerDown={start} onPointerUp={() => stop(true)} onPointerLeave={() => stop(true)} onPointerCancel={() => stop(true)}
            onContextMenu={(e) => e.preventDefault()}>
      {children}
    </button>
  )
}

// The blue bar of soft-key names along the bottom of the screen. Told to hide, the names fade
// and drop away, still reading what they read; told to show, the new names come back the same
// way. Names that change with no hide between simply change.
function SoftBar() {
  const soft = useSoftKeys()
  const [phase, setPhase] = useState('rest')
  const held = useRef(soft.labels)
  const was = useRef(soft.hidden)
  if (!soft.hidden) held.current = soft.labels
  useEffect(() => {
    if (was.current === soft.hidden) return undefined
    was.current = soft.hidden
    setPhase(soft.hidden ? 'out' : 'in')
    const timer = setTimeout(() => setPhase(soft.hidden ? 'gone' : 'rest'), soft.hidden ? 333 : 250)
    return () => clearTimeout(timer)
  }, [soft.hidden])
  if (soft.gray) return null
  // Hidden before the effect has run: the old names stand one more paint, then start to fade.
  const now = soft.hidden && phase === 'rest' ? 'out' : !soft.hidden && phase === 'gone' ? 'in' : phase
  return (
    <div className={`c1-softbar is-${now}`}>
      {held.current.map((label, i) => <span key={i} className="c1-soft-label">{label || ''}</span>)}
    </div>
  )
}

// The screen's 320 by 240 pixels, made real. The page draws the screen's contents as finely as
// the display allows; this filter then keeps one point of each screen pixel and spreads it over
// that pixel's whole square, so type and pictures come out in blocks as they did on the panel.
// `n` is the square's side in display pixels. A slight blur first makes the point kept an
// average of its square, which is how the controller's own outline type was smoothed.
// One filter for the screen's own block size, and one for each smaller block it passes through as
// the view draws back and closes in again (going into the cradle and out): drawn smaller than its
// own size, a block filter made for a bigger block samples a spot too small for the display, and
// the screen comes out dim and gapped. The motion picks the one that fits each frame (onZoom).
// How far the blocks' edges are softened, in screen pixels (PixelFilter, BetweenFilter). A third
// of a pixel read as a blur on a dense display, a whole display pixel and more.
const SOFT_EDGE = 0.15
function PixelFilter({ n, screen }) {
  if (!n) return null
  const box = boxFilter()
  const whole = Math.abs(n - Math.round(n)) < 0.001
  const one = (n, id) => {
    const u = 1 / n
    const c = Math.floor(n / 2)
    const steps = Array.from({ length: n }, (_, i) => i - c)
    // In screen pixels, or, in Safari (boxFilter), in fractions of the screen.
    const X = box ? (v) => v / 320 : (v) => v
    const Y = box ? (v) => v / 240 : (v) => v
    const units = box
      ? { x: 0, y: 0, width: 1, height: 1, primitiveUnits: 'objectBoundingBox' }
      : { x: 0, y: 0, width: 320, height: 240, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse' }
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
          {/* The edges of the blocks are softened by about a sixth of a screen pixel, as a panel's
              own pixels were never knife-edged. It also keeps the screen even on a display whose
              desktop resizes the browser's picture (a laptop set to 125 percent, say): there a
              hard-edged block lands across a fraction of a pixel, and thin strokes come out some
              wider than others; a soft one does not show it. The page cannot tell which kind of
              display it is on, so the screen is drawn this one way for both. */}
          {box ? <feOffset in="blocks" /> : <feGaussianBlur in="blocks" stdDeviation={SOFT_EDGE} />}
        </filter>
    )
  }
  return (
    <svg className="c1-pixelfilter" width="0" height="0" aria-hidden="true">
      {whole || box ? one(Math.round(n), 'c1-px') : <BetweenFilter n={n} screen={screen} />}
      {Array.from({ length: Math.max(0, Math.ceil(n - 0.01) - 2) }, (_, i) => one(i + 2, `c1-px-${i + 2}`))}
    </svg>
  )
}

/** BetweenFilter's grid of samples, as a picture the size of the screen in display pixels. */
function sampleGrid(n, phase) {
  const W = Math.ceil(320 * n + 2)
  const H = Math.ceil(240 * n + 2)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(W, H)
  const xs = Array.from({ length: 320 }, (_, i) => Math.floor(phase.x + (i + 0.5) * n))
  const ys = Array.from({ length: 240 }, (_, j) => Math.floor(phase.y + (j + 0.5) * n))
  // Two display pixels square, so a sample lands whole even where the browser places the grid
  // a fraction off the display's pixels (a one-pixel sample came out half seen, and the
  // blocks with a faint grid between them).
  for (const y of ys) for (const x of xs) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) img.data[((y + dy) * W + x + dx) * 4 + 3] = 255
  ctx.putImageData(img, 0, 0)
  return { url: canvas.toDataURL(), W, H, n, phase }
}

/** The screen's pixels between whole sizes (`n` display pixels to a screen pixel, not a whole
 *  number). A block made by copying a sampled display pixel out across it, as at whole sizes, only
 *  works where the sampling repeats every whole display pixel: a grid of samples one screen pixel
 *  apart, tiled, was rounded to whole display pixels and drifted off the screen's pixels, and rows
 *  and columns of the type went missing. Here the grid is drawn whole, at the display's own
 *  pixels: one sample at the middle of each screen pixel, wherever on the display that falls.
 *  Every display pixel then takes the color of the sample nearest it, each screen pixel coming out
 *  a block a display pixel wider or narrower than its neighbor, as the size asks. */
function BetweenFilter({ n, screen }) {
  // Where the screen's top left falls inside a display pixel, which the samples are counted from.
  const [phase, setPhase] = useState({ x: 0, y: 0 })
  useLayoutEffect(() => {
    const measure = () => {
      const r = screen.current?.getBoundingClientRect()
      if (!r) return
      const dpr = n / scaleNow()
      const frac = (v) => { const d = v * dpr; return Math.round((d - Math.floor(d)) * 1000) / 1000 }
      setPhase((was) => { const x = frac(r.left), y = frac(r.top); return was.x === x && was.y === y ? was : { x, y } })
    }
    measure()
    window.addEventListener('sonora:c1zoom', measure)
    window.addEventListener('resize', measure)
    return () => { window.removeEventListener('sonora:c1zoom', measure); window.removeEventListener('resize', measure) }
  }, [n, screen])
  // Drawn afresh for each size and place (about 20 ms at the larger sizes), so while the size is
  // being changed (the zoom slider dragged) at most every tenth of a second, and once more when it
  // comes to rest.
  const [grid, setGrid] = useState(() => sampleGrid(n, phase))
  const drawnAt = useRef(performance.now())
  useEffect(() => {
    const draw = () => {
      drawnAt.current = performance.now()
      setGrid(sampleGrid(n, phase))
    }
    const since = performance.now() - drawnAt.current
    if (since >= 100) { draw(); return undefined }
    const timer = setTimeout(draw, 100 - since)
    return () => clearTimeout(timer)
  }, [n, phase])
  // The copies reach past half the widest gap between samples each way; nearer ones are laid on top.
  const reach = Math.ceil(grid.n / 2) + 1
  const order = [...Array.from({ length: reach }, (_, i) => reach - i).flatMap((d) => [d, -d]), 0]
  const u = 1 / grid.n
  return (
    <filter id="c1-px" x="0" y="0" width="320" height="240" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation={0.2} result="soft" />
      <feImage href={grid.url} x={-grid.phase.x * u} y={-grid.phase.y * u} width={grid.W * u} height={grid.H * u} preserveAspectRatio="none" result="grid" />
      <feComposite in="soft" in2="grid" operator="in" result="kept" />
      {order.map((d) => <feOffset key={`x${d}`} in="kept" dx={d * u} dy="0" result={`x${d}`} />)}
      <feMerge result="rows">{order.map((d) => <feMergeNode key={d} in={`x${d}`} />)}</feMerge>
      {order.map((d) => <feOffset key={`y${d}`} in="rows" dx="0" dy={d * u} result={`y${d}`} />)}
      <feMerge result="blocks">{order.map((d) => <feMergeNode key={d} in={`y${d}`} />)}</feMerge>
      <feGaussianBlur in="blocks" stdDeviation={SOFT_EDGE} />
    </filter>
  )
}

// What the screen shows as the controller starts: this theme's own card, not the original's.
function Splash() {
  return (
    <div className="c1-splash">
      <span className="c1-splash-mark"><G.ScreenWordmark /></span>
      <span className="c1-splash-line">sonoracontroller.com</span>
    </div>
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
    window.addEventListener('sonora:c1zoom', on)
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('sonora:c1zoom', on); window.removeEventListener('resize', on) }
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
    else if (event.key === 'Escape') { shut(); boxRef.current?.querySelector('.c1-zoomer')?.focus() }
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
  const label = t('c1.zoom')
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
    <div ref={boxRef} className="c1-zoom" data-open={open || undefined} data-told={(open && told) || undefined} data-off={off || undefined} data-away={away || undefined} aria-hidden={away || undefined} inert={away || undefined}
         style={{ '--c1-zoom-at': share }} onPointerEnter={() => clearTimeout(shutRef.current)} onPointerLeave={leave}
         onBlur={(event) => { if (openNow.current && !boxRef.current?.contains(event.relatedTarget)) shut() }}>
      <span className="c1-zoom-n" aria-hidden="true">{percent}</span>
      <div className="c1-zoom-pane" id="c1-zoom-pane">
        {/* The controller small at this end and big at the other. */}
        <svg className="c1-zoom-end" viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
          <rect x="4" y="1.5" width="8" height="13" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
          <rect x="5.6" y="3.4" width="4.8" height="3.8" fill="currentColor" opacity="0.7" />
        </svg>
        <div ref={trackRef} className="c1-zoom-range" role="slider" tabIndex={off || !open ? -1 : 0} aria-label={label} aria-disabled={off || undefined}
             aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-valuetext={percent}
             onPointerDown={down} onPointerMove={(event) => { if (event.buttons & 1) at(event, place.stops > 1) }} onKeyDown={key}>
          <span className="c1-zoom-track" aria-hidden="true"><span className="c1-zoom-fill" style={{ width: `${share * 100}%` }} /></span>
          <span className="c1-zoom-thumb" aria-hidden="true" style={{ left: `calc(8px + (100% - 16px) * ${share})` }} />
        </div>
        <svg className="c1-zoom-end" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <rect x="4" y="1.5" width="8" height="13" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <rect x="5.6" y="3.4" width="4.8" height="3.8" fill="currentColor" opacity="0.7" />
        </svg>
      </div>
      <button type="button" className="c1-zoomer" aria-label={label} title={label} aria-expanded={open} aria-controls="c1-zoom-pane"
              onClick={() => { if (open) shut(); else { clearTimeout(shutRef.current); setOpen(true) } }}>
        <G.Zoom />
      </button>
    </div>
  )
}




function Shell() {
  const { zones, groups, households, actions, servicesEpoch, notices, dismiss, libraryLogin } = useSystem()
  const { t } = useI18n()
  const prefs = usePrefs()
  const where = useNav()
  // The Rooms menu stays underneath while the music panel rises over it (917 ms), and its list
  // stays away until the panel has gone back down (833 ms): only the title shows meanwhile.
  const [under, setUnder] = useState(false)
  const [bare, setBare] = useState(false)
  const lastView = useRef(where.view)
  useLayoutEffect(() => {
    const from = lastView.current
    lastView.current = where.view
    if (where.view === 'music') {
      setBare(false); setUnder(true)
      const timer = setTimeout(() => setUnder(false), 917)
      return () => clearTimeout(timer)
    }
    setUnder(false)
    if (where.view !== 'rooms' || from !== 'music') { setBare(false); return undefined }
    setBare(true)
    const timer = setTimeout(() => setBare(false), 833)
    return () => clearTimeout(timer)
  }, [where.view])
  const night = useSunDown()
  const dark = useTheme().resolvedAppearance === 'dark'
  // In its cradle or out (Controller Settings), never on a phone. `docked` is what is shown and
  // in force; it follows the setting once the controller has gone in or come out.
  const [phone] = useState(onPhone)
  const dockWanted = prefs.docked && !phone
  const [docked, setDocked] = useState(dockWanted)
  const [cradle, setCradle] = useState(dockWanted ? 'on' : 'off')
  // Touching the cradle's contacts it charges, from the moment it seats to the moment it lifts: the
  // battery shows it, and the charge light is amber until full.
  const [contact, setContact] = useState(dockWanted)
  const battery = useCradleBattery(contact, useBattery())
  // Where the page can go full screen (a phone whose browser allows it), a button does so.
  const [canFull] = useState(() => typeof document !== 'undefined' && Boolean(document.fullscreenEnabled) && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
  // On a phone held upright the case is always turned a quarter turn, to fill the tall window.
  const upright = useSize(true)
  const block = useScreenBlock()
  // The scene the docked controller stands in (Backdrop.jsx), or none.
  const [backdrop, setBackdrop] = useBackdrop()
  const { activeId, activeGroup, activeZone, select } = useShellSelection({ byMember: true, preferAllWhenMany: true, everySystem: true })
  const [about, setAbout] = useState(false)
  // 'on', 'dim' (the screen dark, a key or a movement away), 'off' (shut down: only a key
  // starts it again, from the beginning), or 'starting'.
  const [power, setPower] = useState('starting')
  const [volume, setVolume] = useState(null)
  const [brightKeys, setBrightKeys] = useState(false)
  useEffect(() => { loadFaces() }, [])
  const lcd = useRef(null)
  useEffect(() => watchScreen(lcd.current), [])
  useEffect(() => {
    if (power !== 'starting') return undefined
    const timer = setTimeout(() => setPower('on'), 1600)
    return () => clearTimeout(timer)
  }, [power])
  useAboutRequest(() => setAbout(true))
  useThemeLanding(() => {})
  useThemeHome(() => nav.rooms())

  const coordinator = activeGroup ? zones[activeGroup.coordinator] : null
  const tr = coordinator?.transport || {}
  const { elapsed, duration } = useElapsed(tr)
  const live = useRef({})
  live.current = { coordinator, tr, elapsed, duration, power, volume, groups, zones }

  // --- what went wrong -------------------------------------------------------------------------
  // A room's playback error, or Sonora's word that something could not be done, for the five
  // seconds the controller gave that. The room is named where every room's errors show (Rooms),
  // and where it is not the one in hand.
  const notice = notices[0]
  useEffect(() => {
    if (!notice) return
    if (live.current.power === 'off') { dismiss(notice.id); return }
    const inHand = activeGroup?.members?.includes(notice.zone)
    const play = Boolean(notice.status) || /cannotPlay/.test(notice.titleKey || '')
    sayFault(faultText(t, notice, where.view === 'rooms' || !inHand), play ? {} : { ms: 5000, least: 0 })
      .then(() => dismiss(notice.id))
  }, [notice?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // A song from a music folder is to play in This browser, and Sonora has no login for the folder
  // (lib/libraryLogin.js). It is asked for as the controller asked for one: in words first, then a
  // line at a time on its keyboard. Back, Cancel, or no answer leaves the folder's songs out.
  useEffect(() => {
    if (!libraryLogin) return undefined
    const { body, keeps, submit, cancel } = libraryLogin
    let over = false
    libraryLogin.shown()
    const ask = async () => {
      let say = `${body} ${keeps}`
      let user = libraryLogin.username
      while (!over) {
        if (await menu({ prompt: say, rows: [t('common.ok'), t('common.cancel')], ms: 120000 }) !== 0) break
        user = (await keyboard({ prompt: t('desk.library.username'), initial: user, words: kbWords(t) }))?.trim()
        const pass = user && await keyboard({ prompt: t('desk.library.password'), password: true, words: kbWords(t) })
        if (pass == null || !user) break
        say = await busy(t('c1.loading'), submit(user, pass))
        if (!say) return
      }
      if (!over) cancel()
    }
    ask()
    return () => { over = true }
  }, [libraryLogin?.folder]) // eslint-disable-line react-hooks/exhaustive-deps

  // --- sleep ---------------------------------------------------------------------------------
  const idle = useRef(Date.now())
  const slept = useRef(0)
  const wake = useCallback(() => {
    idle.current = Date.now()
    if (live.current.power === 'dim') {
      // Asleep past the Deep Sleep Timer, it had shut down, and starts again from the top.
      if (Date.now() - slept.current > prefs.deepSleep * 1000) { nav.rooms(); setPower('starting'); beep() } else setPower('on')
      return true
    }
    return false
  }, [prefs.deepSleep])
  useEffect(() => {
    const limit = (docked ? prefs.sleepDocked : prefs.sleepUndocked) * 1000
    const timer = setInterval(() => {
      if (live.current.power === 'on' && Date.now() - idle.current > limit) { slept.current = Date.now(); setPower('dim') }
    }, 1000)
    return () => clearInterval(timer)
  }, [docked, prefs.sleepDocked, prefs.sleepUndocked])
  // Moving the pointer is the controller being picked up, where the Motion Sensor is on.
  const motion = prefs.motion === 'on' || (prefs.motion === 'charge' && !docked)
  useEffect(() => {
    if (!motion) return undefined
    const on = () => { if (live.current.power === 'dim') wake(); else idle.current = Date.now() }
    window.addEventListener('pointermove', on)
    return () => window.removeEventListener('pointermove', on)
  }, [motion, wake])
  useEffect(() => {
    setGate((key, phase) => {
      const p = live.current.power
      if (p === 'starting') return true
      if (p === 'off') { if (phase === 'down') { nav.rooms(); setPower('starting'); beep() } return true }
      // The press that wakes the screen does nothing else.
      if (p === 'dim') { if (phase === 'down' || key === 'wheel') wake(); return true }
      idle.current = Date.now()
      return false
    })
    return () => setGate(null)
  }, [wake])
  useEffect(() => {
    const off = () => { nav.rooms(); setPower('off') }
    const dim = () => { slept.current = Date.now(); setPower('dim') }
    const keys = (event) => setBrightKeys(Boolean(event.detail))
    window.addEventListener('sonora:c1off', off)
    window.addEventListener('sonora:c1dim', dim)
    window.addEventListener('sonora:c1keys', keys)
    return () => { window.removeEventListener('sonora:c1off', off); window.removeEventListener('sonora:c1dim', dim); window.removeEventListener('sonora:c1keys', keys) }
  }, [])

  // --- what every screen leaves to the controller itself ---------------------------------------
  const seeking = useRef(null)
  const [seekAt, setSeekAt] = useState(null)
  useKeys(0, (key, phase) => {
    const { coordinator: zone, tr: now } = live.current
    if (key === 'rooms') { if (phase === 'down') nav.rooms(); return true }
    // With a box or a slide-in panel up, the music key only closes it, and goes nowhere.
    if (key === 'music') {
      if (phase !== 'down' || !zone) return true
      if (popupCount() > 0 || nav.get().slide) { closeAllPopups(); nav.slide(''); return true }
      nav.musicRoot()
      return true
    }
    if (!zone) return false
    if (key === 'play') { if (phase === 'down') togglePlay(actions, zone); return true }
    if (key === 'next' || key === 'prev') {
      const dir = key === 'next' ? 1 : -1
      const can = dir > 0 ? canNext(now) : canPrevious(now)
      // Programmed radio says why a key it refuses does nothing, for two seconds.
      const service = now.service_name || ''
      const refuse = (key2) => { if (layoutOf(now) === 'direct' && service) msg(t(key2, { service }), { ms: 2000 }) }
      if (phase === 'down') {
        seeking.current = can ? { ticks: 0, at: null, uri: now.track_uri } : null
        if (!can) refuse(dir > 0 ? 'c1.noSkipForward' : 'c1.noSkipBack')
        return true
      }
      const s = seeking.current
      if (!s) return true
      if (phase === 'repeat') {
        // Held past four tenths of a second, the key winds through the track: two seconds a
        // tick, then five, thirty, and three minutes as the hold goes on.
        if (!live.current.duration || now.can_seek === false) {
          if (!s.warned) { s.warned = true; refuse(dir > 0 ? 'c1.noFastForward' : 'c1.noSkipBack') }
          return true
        }
        if (s.at === null) s.at = live.current.elapsed
        s.ticks += 1
        const step = s.ticks > 150 ? 180 : s.ticks > 90 ? 30 : s.ticks > 30 ? 5 : 2
        s.at = Math.max(0, Math.min(live.current.duration, s.at + dir * step))
        setSeekAt(s.at)
        return true
      }
      seeking.current = null
      setSeekAt(null)
      if (s.at !== null) { if (s.uri === now.track_uri) actions.seek(zone.uuid, hms(s.at)); return true }
      if (dir > 0) actions.next(zone.uuid)
      else if (live.current.elapsed > 3 && now.can_seek !== false) actions.seek(zone.uuid, hms(0))
      else actions.previous(zone.uuid)
      return true
    }
    if (key === 'volup' || key === 'voldown' || key === 'mute') {
      if (phase === 'down' && !live.current.volume) setVolume({ opener: key })
      return true
    }
    return false
  })

  // --- the keyboard and the mouse wheel, for a desk ------------------------------------------
  useEffect(() => {
    const MAP = { Enter: 'ok', o: 'ok', Escape: 'back', b: 'back', Backspace: 'back', m: 'music', r: 'rooms', z: 'rooms', p: 'play', ' ': 'play',
                  1: 'soft1', 2: 'soft2', 3: 'soft3', '<': 'prev', ',': 'prev', '>': 'next', '.': 'next', V: 'volup', '+': 'volup', '=': 'volup', v: 'voldown', '-': 'voldown', x: 'mute' }
    // Held on a desk keyboard, a key does what it did on the case: volume and skip repeat after
    // four tenths of a second and then every tenth, by this clock and not the keyboard's own; the
    // rest go down once however long they are held.
    const REPEATS = new Set(['volup', 'voldown', 'prev', 'next'])
    const held = new Map()
    const down = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
      if (event.target.closest?.('input, textarea, select, [contenteditable], dialog, .about-backdrop')) return
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') { press('wheel', 1); event.preventDefault(); return }
      if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') { press('wheel', -1); event.preventDefault(); return }
      const key = MAP[event.key]
      if (!key) return
      event.preventDefault()
      if (held.has(key)) return
      const timers = { first: null, each: null }
      held.set(key, timers)
      press(key, 'down')
      if (REPEATS.has(key)) timers.first = setTimeout(() => { press(key, 'repeat'); timers.each = setInterval(() => press(key, 'repeat'), 100) }, 400)
    }
    const release = (key) => {
      const timers = held.get(key)
      if (!timers) return
      held.delete(key)
      clearTimeout(timers.first); clearInterval(timers.each)
      press(key, 'up')
    }
    const up = (event) => { const key = MAP[event.key]; if (key) release(key) }
    const blur = () => { for (const key of [...held.keys()]) release(key) }
    let turn = 0
    const wheel = (event) => {
      // Only over the controller itself: elsewhere in the window (the corner's zoom slider and
      // background list, the room behind) the wheel is not the controller's.
      if (!event.target.closest?.('.c1-case') || event.target.closest('dialog, .about-backdrop')) return
      // One notch of a mouse wheel is one step of the ring, however far the browser says it went:
      // three lines or six, a hundred pixels or more, depending on the system's scroll settings.
      // Smaller moves (a trackpad, or a wheel that reports half notches) add up to a step every
      // three lines or fifty pixels.
      const unit = event.deltaMode === 1 ? 3 : event.deltaMode === 2 ? 1 : 50
      const whole = Math.abs(event.deltaY) >= unit
      if (whole && Math.sign(turn) !== Math.sign(event.deltaY)) turn = 0
      const notches = whole ? Math.sign(event.deltaY) : event.deltaY / unit
      turn += notches
      // Over the volume rocker the wheel presses it: up for louder, down for quieter, a notch a press.
      const rocker = Boolean(event.target.closest?.('.c1-rocker'))
      while (Math.abs(turn) >= 1) {
        if (rocker) { const key = turn < 0 ? 'volup' : 'voldown'; press(key, 'down'); press(key, 'up') } else press('wheel', Math.sign(turn))
        turn -= Math.sign(turn)
      }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    window.addEventListener('wheel', wheel, { passive: true })
    return () => { blur(); window.removeEventListener('blur', blur); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('wheel', wheel) }
  }, [])

  const lit = power === 'on' || power === 'starting'
  // The light in the rim, by the battery of the computer the page is on: red when it is low and
  // not charging, amber while it charges and is not yet full, and otherwise out (full, or simply
  // in use). The controller called its battery low just under the last of its six bars, about
  // 3.6 volts of a lithium cell, which is near fifteen parts in a hundred; and let go of "low" a
  // little above where it took hold, so the light does not flicker at the edge. Out where the
  // browser will not say: Firefox and Safari never do, Brave always says full, and Chrome and
  // Edge say only to a page served over HTTPS (or on the same machine), not to Sonora at its
  // plain http:// address on the network.
  const wasLow = useRef(false)
  if (battery) wasLow.current = !battery.charging && battery.level <= (wasLow.current ? 0.17 : 0.15)
  // Going low brings up the Low Battery card, as the controller did; charging takes it away.
  // The controller brought it back now and then while the battery stayed low, at an interval
  // its native code held and the script does not say, so here it comes once each time.
  const low = wasLow.current
  useEffect(() => {
    if (low && lit) lowBattery(t('c1.lowBattery'), t('c1.lowBatteryMsg'))
    else closeLowBattery()
  }, [low, lit]) // eslint-disable-line react-hooks/exhaustive-deps
  const lamp = !battery ? '' : battery.charging ? (battery.level >= 0.995 ? '' : 'amber') : wasLow.current ? 'red' : ''
  const bars = !battery ? 6 : battery.charging && battery.level < 0.995 ? 'charging' : Math.max(0, Math.min(6, Math.round(battery.level * 6)))
  // On a phone, the page can be shown full screen, without the browser's address bar and the
  // phone's own bars. Asked for from a tap, as the browser requires; Back or an edge swipe leaves it.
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
  const caseRef = useRef(null)
  // Into the cradle and out of it, when the setting changes (dock.jsx draws and moves it).
  const rootRef = useRef(null)
  const rigRef = useRef(null)
  const cradleRef = useRef(null)
  const cradleCanvasRef = useRef(null)
  const screenRef = useRef(null)
  const cradleView = useCradleView({ canvasRef: cradleCanvasRef, boxRef: cradleRef, state: cradle, drop: 300, zoomEvent: 'sonora:c1zoom' })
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
    sceneHop({ caseEl: caseRef.current, cradle: cradleView, change: () => setBackdrop(next), hold: 600, onLand: dropSound, zoom: scaleNow }).finally(() => { hopping.current = false })
  }
  const stoodOn = useRef(null)
  useLayoutEffect(() => {
    const next = standFor(backdrop)
    const first = stoodOn.current === null
    stoodOn.current = backdrop
    if (first) { setStand(next); return }
    glideTo(rootRef.current, '.c1-case', () => setStand(next))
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
    const el = caseRef.current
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
          toDocked: to, root, stage: rigRef.current || root, caseEl: el, cradle: cradleView, drop: 300, pace: 0.5,
          // The screen's pixel blocks drawn at the size each frame draws them (PixelFilter).
          onZoom: (k) => {
            const lcd = screenRef.current
            const n = screenBlockNow()
            if (!lcd || !n) return
            const base = 'brightness(var(--c1-screen, 1))'
            // The full block's filter only at full size: a hair smaller, its spot is under a display pixel.
            const m = k == null || k >= 0.999 ? n : Math.min(n - 1, Math.floor(n * k + 0.02))
            lcd.style.filter = k == null || m >= n ? `url(#c1-px) ${base}` : m >= 2 ? `url(#c1-px-${m}) ${base}` : base
          },
          box: { w: DEVICE_W + DOCK_BOX.l + DOCK_BOX.r, h: DEVICE_H + DOCK_BOX.t + DOCK_BOX.b }, zoom: scaleNow,
          reduced: Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
          commit,
          // Seated, the case casts no shadow on the cradle's front: its face is flush with it.
          onSeat: () => { el.setAttribute('data-seated', ''); setContact(true); seatSound() },
          onLift: () => { el.removeAttribute('data-seated'); flushSync(() => setContact(false)); seatSound(true) },
        })
      } catch (exc) { console.warn('cradle', exc); commit() }
      moving.current = false
      setInMotion(false)
      // Now that the view has eased back to rest, what is placed by where the cradle stands (the
      // scene behind it) is placed again: measured during the motion, it was off.
      window.dispatchEvent(new Event('sonora:c1zoom'))
      setRecheck((v) => v + 1)
    })()
  }, [dockWanted, docked, recheck]) // eslint-disable-line react-hooks/exhaustive-deps
  // Lit after sunset whatever the appearance, and under the Dark appearance by day.
  // The Button Brightness slider at its lowest turns the keys' light off altogether.
  const keysOn = prefs.buttonBrightness > 0
  const keysLit = keysOn && lit && (night || dark || brightKeys)
  useAlarmWarp(zones, groups, select)
  const common = { zones, groups, households, actions, servicesEpoch, activeId, activeGroup, activeZone, coordinator, select, bars, t, seekAt }

  return (
    <div ref={rootRef} data-docked={docked || undefined} className={`c1-root${upright ? ' is-turned' : ''}`} style={{ '--c1-screen': 0.35 + 0.65 * (prefs.screenBrightness / 39), '--c1-lit-level': 0.25 + 0.75 * (prefs.buttonBrightness / 39), visibility: holding ? 'hidden' : undefined }}>
      {!phone && <BackdropLayer id={backdrop} shown={docked && contact && !inMotion} boxRef={cradleRef} zoomEvent="sonora:c1zoom" />}
      {/* The cradle, rendered over the whole window under everything else (dock.jsx); kept, unseen
          while the controller is out of it, so going in never waits for it. Never on a phone. */}
      {!phone && <CradleCanvas ref={cradleCanvasRef} />}
      {/* The controller and its cradle, which the view draws back from and closes in on as the
          controller goes in or comes out; the buttons round them keep their size and place. */}
      <div className="c1-rig" ref={rigRef}>
      {!phone && <CradleBox ref={cradleRef} state={cradle} />}
      <div className="c1-case" ref={caseRef} style={{ width: DEVICE_W, height: DEVICE_H }} data-night={keysLit ? '' : undefined} data-bright={keysOn && lit && brightKeys ? '' : undefined} data-lit={lit ? '' : undefined}>
        <span className="c1-ambient" data-on={sceneTint ? '' : undefined} aria-hidden="true" />
        <span className="c1-ambient c1-ambient-hi" data-on={sceneTint ? '' : undefined} aria-hidden="true" />
        <span className="c1-lamp" data-color={lamp || undefined} aria-hidden="true" />
        <div className="c1-plate">
          <span className="c1-sensor" aria-hidden="true" />
          <button type="button" className="c1-logo" aria-label={t('about.title')} title={t('about.title')} onClick={() => setAbout(true)}><G.Wordmark /></button>
          <HardKey name="mute" className="c1-k-mute" label={t('common.mute')}><G.KeyMute /></HardKey>
          <div className="c1-rocker">
            <HardKey name="volup" className="c1-k-volup" label={t('c1.volumeUp')} repeats><G.KeyPlus /></HardKey>
            <span className="c1-rocker-word" aria-hidden="true">vol</span>
            <HardKey name="voldown" className="c1-k-voldown" label={t('c1.volumeDown')} repeats><G.KeyMinus /></HardKey>
          </div>
          <div className="c1-bezel">
            <div className="c1-lcd" id="c1-lcd" ref={lcd}>
              {power !== 'off' && (
                <div className="c1-stage" ref={screenRef} style={block ? { filter: 'url(#c1-px) brightness(var(--c1-screen, 1))' } : undefined}>
                  <RoomsScreen {...common} shown={where.view === 'rooms'} under={under} bare={bare} />
                  <MusicPanel {...common} shown={where.view === 'music'} where={where} />
                  <SoftBar />
                  {where.clock && <ClockScreen {...common} />}
                  <PopupHost />
                  {volume && <VolumePanel {...common} opener={volume.opener} onClose={() => setVolume(null)} />}
                  {power === 'starting' && <Splash />}
                </div>
              )}
              {!lit && <span className="c1-dark" aria-hidden="true" />}
            </div>
          </div>
          <div className="c1-softkeys">
            <HardKey name="soft1" className="c1-k-soft" label={t('c1.softKey', { n: 1 })} />
            <HardKey name="soft2" className="c1-k-soft" label={t('c1.softKey', { n: 2 })} />
            <HardKey name="soft3" className="c1-k-soft" label={t('c1.softKey', { n: 3 })} />
          </div>
          <HardKey name="rooms" className="c1-k-zones" label={t('c1.rooms')}><span className="c1-key-word">zones</span></HardKey>
          <HardKey name="back" className="c1-k-back" label={t('common.back')}><G.KeyBack /></HardKey>
          <HardKey name="music" className="c1-k-music" label={t('c1.music')}><span className="c1-key-word">music</span></HardKey>
          <Wheel onOk={() => { press('ok', 'down'); press('ok', 'up') }} />
          <HardKey name="prev" className="c1-k-prev" label={t('common.previous')} repeats><G.KeyPrev /></HardKey>
          <HardKey name="play" className="c1-k-play" label={t('c1.playPause')}><G.KeyPlay /></HardKey>
          <HardKey name="next" className="c1-k-next" label={t('common.next')} repeats><G.KeyNext /></HardKey>
        </div>
      </div>
      <PixelFilter n={block} screen={screenRef} />
      </div>
      <div className="c1-corner">
        {/* From the top: the zoom (only in a scene), the scenes, into the cradle and out. */}
        {!upright && <ZoomSlider t={t} gone={!prefs.docked} onPick={(at, glide) => { glideTo(rootRef.current, '.c1-case', () => setZoomAt(at), !glide); }} />}
        {!phone && <BackdropButton value={backdrop} onPick={pickScene} t={t} away={!(docked && prefs.docked)} />}
        {/* Into the cradle and out, above full screen where that shows. Not on a phone. */}
        {!phone && <button type="button" className="c1-dock" aria-label={t('c1.controllerModeRow', { v: prefs.docked ? t('c1.docked') : t('c1.undocked') })} title={t('c1.controllerModeRow', { v: prefs.docked ? t('c1.docked') : t('c1.undocked') })} aria-pressed={prefs.docked} onClick={() => writePref('docked', prefs.docked ? '0' : '1')}>{prefs.docked ? <G.Undock /> : <G.Dock />}</button>}
        {canFull && <button type="button" className="c1-full" aria-label={t('c1.fullScreen')} title={t('c1.fullScreen')} aria-pressed={full} onClick={toggleFull}>{full ? <G.FullScreenOff /> : <G.FullScreen />}</button>}
      </div>
      {/* Sonora's own window, at its own size whatever the case is scaled by. */}
      {about && <div className="c1-about-host"><AboutSonora onClose={() => setAbout(false)} /></div>}
    </div>
  )
}

export default {
  id: 'cr100',
  name: 'CR100',
  thumbnail,
  description: 'Available 2005-2009. The original hardware controller. A plastic body with backlit buttons and a touch-sensitive scroll wheel. 3.5" 320x240 screen. Much loved by all who used it. Reconstructed from artifacts online.',
  colorScheme: 'light',
  strings,
  tokens,
  // The controller is the same in both; the room it is in is not. Light is a lit room; Dark is
  // a dim one, the case in shadow and its keys lit. Declaring both draws the chooser's Light,
  // Dark, and System.
  variants: {
    light: { tokens: {}, colorScheme: 'light', thumbnail },
    dark: { tokens: darkTokens, colorScheme: 'dark', thumbnail: darkThumbnail },
  },
  Shell,
}
