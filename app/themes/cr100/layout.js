import { useEffect, useLayoutEffect, useState } from 'react'

// The controller is drawn at its own size, a case of DEVICE_W by DEVICE_H pixels around a screen
// of 320 by 240, and the whole of it is scaled to the window, up to four times: the screen keeps
// its 320 by 240 whatever room there is. Scaled with CSS zoom, which lays the text out again at
// the new size rather than stretching a picture of it (or, where the browser will not zoom text
// that small, with a transform: see setScale).
//
// On a phone held upright the case, which is wide, would come out small: there it is turned a
// quarter turn so it fills the tall window.
export const DEVICE_W = 727
export const DEVICE_H = 427
const MARGIN = 10
const MAX = 4

// Standing in its cradle, the case has the cradle round its foot: how far the cradle reaches past
// each side of the case, in the case's own pixels. The whole of it is fitted to the window and
// set in the middle, the case where it sits in it.
let dock = { l: 0, r: 0, t: 0, b: 0 }
/** Sets what stands round the case (or nothing), and fits the whole again. */
export function setDockBox(box) {
  standing = Boolean(box)
  dock = box ? { l: box.l || 0, r: box.r || 0, t: box.t || 0, b: box.b || 0 } : { l: 0, r: 0, t: 0, b: 0 }
  apply(lastTurned)
}
const boxW = () => DEVICE_W + dock.l + dock.r
const boxH = () => DEVICE_H + dock.t + dock.b

let current = 1
let block = 0
// How many of the display's pixels one CSS pixel covers. The browser's own figure to begin
// with; corrected by measuring the screen once it is drawn (see watchScreen), because that
// figure is not always what the browser draws at (a browser that hides it reports 1 or 2).
let density = 0
const dprNow = () => density || window.devicePixelRatio || 1
/** How many of the display's own pixels one pixel of the controller's screen covers, when the
 *  screen is drawn as true pixels (0 when it is too small for that to show). */
export const screenBlock = () => block
// Between whole sizes the screen keeps its pixels too, each a block of a fraction more or less than
// a whole number of the display's (PixelFilter): drawn smooth instead, its type and pictures came
// out at the display's own fineness, far sharper than a screen of 320 by 240. Under a pixel and a
// half of the display's a screen pixel, there is too little room for a block to show.
const between = (n) => (n >= 1.5 ? n : 0)
/** The scale the case is drawn at now. */
export const scaleNow = () => current
export const viewW = () => window.innerWidth / current
export const viewH = () => window.innerHeight / current

/** Whether the window is one the turn button is for: taller than wide, and narrow. */
export function isUpright() {
  return typeof window !== 'undefined' && window.innerHeight > window.innerWidth && window.innerWidth < 700
}


// The zoom slider at the bottom right (index.jsx ZoomSlider). In a scene it runs from the size at
// which the scene just covers the window (as much of the room as can be seen with no edge of the
// picture showing) to the size at which the controller fills the window; with no scene, from a
// quarter of that size to it. Its place is kept in this browser as a share of the way from one end
// to the other, so a resized window keeps the view it had.
const ZOOM_KEY = 'sonora.cr100.zoomAt'
let zoomAt = null
try {
  window.localStorage.removeItem('sonora.cr100.zoom')
  const kept = window.localStorage.getItem(ZOOM_KEY)
  if (kept != null && kept !== '' && Number.isFinite(Number(kept))) zoomAt = Math.min(1, Math.max(0, Number(kept)))
} catch { /* private mode */ }
function dropZoom() {
  zoomAt = null
  try { window.localStorage.removeItem(ZOOM_KEY) } catch { /* private mode */ }
}
export function setZoomAt(at) {
  zoomAt = Math.min(1, Math.max(0, at))
  try { window.localStorage.setItem(ZOOM_KEY, String(zoomAt)) } catch { /* private mode */ }
  apply(lastTurned)
}
/** The size at which the controller fills the window. */
function fillScale(turned) {
  return Math.max(0.2, Math.min(MAX, turned ? Math.min((window.innerWidth - MARGIN) / DEVICE_H, (window.innerHeight - MARGIN) / DEVICE_W) : Math.min((window.innerWidth - MARGIN) / boxW(), (window.innerHeight - MARGIN) / boxH())))
}
/** The sizes the slider stops at here, smallest first, as display pixels per screen pixel: every
 *  whole number of them from the one end to the other, so the screen keeps whole pixel blocks. */
function zoomStops(turned) {
  const dpr = dprNow()
  const hi = fillScale(turned)
  const lo = (stand && standing && !turned) ? sceneFloor() : hi / 4
  const a = Math.max(1, Math.ceil(lo * dpr - 0.001))
  const b = Math.max(a, Math.floor(hi * dpr + 0.001))
  return Array.from({ length: b - a + 1 }, (_, i) => a + i)
}
// Whether the slider runs smoothly between its ends rather than stopping at whole display-pixel
// sizes only. Between those sizes the screen cannot keep whole pixel blocks and is drawn smooth;
// a size within 2% of a whole one is drawn at it. Set false for stops only.
const SMOOTH_ZOOM = true
function zoomEnds(turned) {
  const hi = fillScale(turned)
  const lo = (stand && standing && !turned) ? sceneFloor() : hi / 4
  return { lo, hi: Math.max(lo, hi) }
}
/** The size the slider at `at` comes to, smooth (SMOOTH_ZOOM): a whole display-pixel size where
 *  one is within 2% and still covers the window, which keeps the screen's pixel blocks. */
function smoothScale(at, turned) {
  const { lo, hi } = zoomEnds(turned)
  const dpr = dprNow()
  const z = lo * (hi / lo) ** at
  const n = Math.round(z * dpr)
  if (n >= 1 && Math.abs(z * dpr - n) / n < 0.02 && n / dpr >= lo - 0.0001) { block = n >= 2 ? n : 0; return n / dpr }
  block = between(z * dpr)
  return z
}
// Where the slider stands until it is moved: halfway along.
const ZOOM_START = 0.5
// Out of a scene (none chosen, or not docked) the slider is set aside and the controller fills the
// window; the place chosen for scenes is kept for the next.
const inScene = (turned) => Boolean(stand && standing && !turned)
const zoomChosen = (turned) => (inScene(turned) ? zoomAt ?? ZOOM_START : 1)
/** Where the slider stands, as a share of the way along, and how many stops it has (1: the two
 *  ends meet, and there is nothing to move). */
export function zoomPlace() {
  if (!inScene(lastTurned)) return { stops: 1, at: 1, away: true }
  if (SMOOTH_ZOOM) {
    const { lo, hi } = zoomEnds(lastTurned)
    if (hi <= lo * 1.001) return { stops: 1, at: 0 }
    return { stops: 0, at: zoomChosen(lastTurned) }
  }
  const stops = zoomStops(lastTurned)
  const last = stops.length - 1
  if (!last) return { stops: 1, at: 0 }
  return { stops: stops.length, at: Math.round(zoomChosen(lastTurned) * last) / last }
}

function scaleFor(turned) {
  const at = zoomChosen(turned)
  if (at != null && !turned) {
    if (SMOOTH_ZOOM) return smoothScale(at, turned)
    // The slider's place, at the whole display-pixel size nearest it.
    const stops = zoomStops(turned)
    const n = stops[Math.round(at * (stops.length - 1))]
    block = n >= 2 ? n : 0
    return n / dprNow()
  }
  const z = chosenScale(turned)
  if (!stand || !standing || turned) return z
  // In a scene the case is never smaller than the scene can cover the window at, the two in their
  // proportion (Backdrop.jsx): a smaller size is raised to the next whole display pixel per screen
  // pixel that does, so the screen keeps its whole pixel blocks.
  const floor = sceneFloor()
  if (z >= floor - 0.0001) return z
  const dpr = dprNow()
  const n = Math.max(1, Math.ceil(floor * dpr - 0.001))
  block = n >= 2 ? n : 0
  return n / dpr
}
function chosenScale(turned) {
  if (typeof window === 'undefined') return 1
  const w = window.innerWidth - MARGIN
  const h = window.innerHeight - MARGIN
  const fit = Math.max(0.2, Math.min(MAX, turned ? Math.min(w / DEVICE_H, h / DEVICE_W) : Math.min(w / boxW(), h / boxH())))
  // The screen is 320 by 240 pixels and is drawn as that: each of its pixels a whole number of
  // the display's own, one, or a square block of two, three, or more. The scale is the largest at
  // which that holds and the case still fits, so a window being resized changes the case only as
  // it passes a whole step. A window too small for one display pixel a screen pixel gets the
  // case at the size that fits, and so does a phone's, where a step can cost a third of the
  // little room there is: upright, it is stepped only to whole blocks of two or more, and turned,
  // it fills the window.
  const dpr = dprNow()
  const whole = Math.floor(fit * dpr + 0.001)
  const phone = window.matchMedia?.('(pointer: coarse)').matches
  if (whole >= 1 && !turned && !phone) { block = whole >= 2 ? whole : 0; return whole / dpr }
  if (whole >= 2 && !turned) { block = whole; return whole / dpr }
  block = between(fit * dpr)
  return fit
}

// Safari will not draw text zoomed below 9 pixels. There the controller is scaled down with a
// transform on the body instead; scaled up it keeps the zoom, under which Safari draws the
// screen's pixel blocks (a filter under a transform is drawn at the unscaled size and smoothed
// up). Asked of the browser, not guessed from its name: a 10px line zoomed by half comes out at
// 5 pixels, or at that floor.
let floored = null
function textHasFloor() {
  if (floored === null) {
    const probe = document.createElement('div')
    probe.style.cssText = 'position:absolute;visibility:hidden;zoom:0.5;font-size:10px'
    document.body.appendChild(probe)
    floored = parseFloat(getComputedStyle(probe).fontSize) > 10.5
    probe.remove()
  }
  return floored
}

/** Whether the screen's block filter is laid out in fractions of the screen's own box. Safari
 *  draws nothing for a filter whose steps are a fraction of a pixel of user space, and the screen
 *  came out black; in fractions of the box it draws the blocks, under zoom (see setScale).
 *  Firefox rounds those fractions of a zoomed screen into gaps, and Chrome draws user space
 *  right, so both keep it. What a filter drew cannot be read back from the page, so WebKit is
 *  known by an interface of its own (GestureEvent, which no other engine has); the zoomed-text
 *  floor does not tell it, as Safari 26 has none. */
export const boxFilter = () => typeof window !== 'undefined' && typeof window.GestureEvent !== 'undefined'

// Two themes that scale the page change places in one render: the theme coming on scales the
// page while the theme going off is still to be taken apart, so that theme's parting would wipe
// the styles the new one had just set, leaving the case at its own size and out of place. Whoever scales the
// page writes its name on it, and a theme undoes only a page that is still its own.
const SCALER = 'cr100'
function dropScale(root) {
  if (root.dataset.pageScale !== SCALER) return
  setScale(root, 1)
  delete root.dataset.pageScale
}

// Firefox keeps a scrolled box's place in the display's own pixels, so a change of zoom slid every
// scrolled list on the screen up or down by as much as the zoom changed. Each is put back where it
// was in the page's pixels; the place it was put at is kept, so that Firefox rounding it to the
// display's pixels at every step of a slider being dragged does not add up.
const scrollKept = new WeakMap()
// The boxes that have scrolled, as the browser tells of each: looking through the whole page for
// them at every step of a drag cost frames.
const scrolledBoxes = new Set()
if (typeof document !== 'undefined') {
  document.addEventListener('scroll', (event) => { if (event.target instanceof Element) scrolledBoxes.add(event.target) }, { capture: true, passive: true })
}
function zoomKeepingScroll(body, zoom) {
  if (body.style.zoom === zoom) return
  const kept = []
  for (const el of scrolledBoxes) {
    if (!el.isConnected) { scrolledBoxes.delete(el); continue }
    const top = el.scrollTop
    const left = el.scrollLeft
    if (!top && !left) continue
    const was = scrollKept.get(el)
    kept.push(was && Math.abs(was[1] - top) < 1.5 && Math.abs(was[2] - left) < 1.5 ? was : [el, top, left])
  }
  body.style.zoom = zoom
  for (const entry of kept) {
    const [el, top, left] = entry
    el.scrollTop = top
    el.scrollLeft = left
    scrollKept.set(el, entry)
  }
}

function setScale(root, z) {
  const body = document.body
  // Safari is scaled with a transform: its text has a floor under zoom, and Safari 26.6 leaves a
  // gradient's lengths unzoomed while the box grows (the Rooms title bar ended a third of the way
  // up its title). Only the screen's pixel blocks want the zoom, as Safari draws a filter under a
  // transform at the unscaled size; where those are drawn (a 1x display) it keeps the zoom.
  const scaled = z !== 1 && (textHasFloor() || (boxFilter() && !block))
  // The zoom is the body's, not the root's: Chrome takes a zoom on the root for a change of the
  // frame a view transition is drawn in, and cut the cross-fade into the theme short.
  zoomKeepingScroll(body, z === 1 || scaled ? '' : String(z))
  if (scaled) {
    // As tall as the scaled window, not the base sheet's minimum of 100%: the window's fixed
    // controls are placed in it, and at its full height they sat below the window's foot.
    Object.assign(body.style, { width: `${viewW()}px`, height: `${viewH()}px`, transform: `scale(${z})`, transformOrigin: '0 0', overflow: 'hidden', minHeight: '0' })
  } else {
    for (const name of ['width', 'height', 'transform', 'transformOrigin', 'overflow', 'minHeight']) body.style[name] = ''
  }
  root.dataset.pageScale = SCALER
}

function apply(turned) {
  lastTurned = Boolean(turned)
  const root = document.documentElement
  current = scaleFor(turned)
  // A browser showing the page shrunk below its own size (a phone's desktop mode, or the page
  // pinched smaller) puts fewer of the display's pixels under each of the screen's than the
  // density says, too few for the pixel blocks, which then come out dark and spaced: the screen
  // is drawn smooth there instead.
  if ((window.visualViewport?.scale ?? 1) < 0.99) block = 0
  // Safari on a display of more than one device pixel to the CSS pixel works the block filter out
  // coarser than the display: each screen pixel's sample is smaller than a pixel of its buffer,
  // and thin strokes came out broken and half drawn. There the screen is drawn smooth. At one
  // to one (an ordinary monitor) its blocks are whole and kept.
  if (boxFilter() && dprNow() > 1) block = 0
  setScale(root, current)
  // Viewport units shrink with the zoom too; the sheet's stand-ins for them are the zoomed window's.
  root.style.setProperty('--c1-vw', `${viewW() / 100}px`)
  root.style.setProperty('--c1-vh', `${viewH() / 100}px`)
  // What is scaled back to a fixed size on the glass (the turn button) divides by this.
  root.style.setProperty('--c1-zoom', String(current))
  // Upright, the case is set down on a whole display pixel, so that every pixel of its screen
  // is a whole block of them (turned on a phone, it is centered by its middle instead).
  const dpr = dprNow()
  // The grain on the face is drawn at one texture pixel to one display pixel, however big the case.
  root.style.setProperty('--c1-dpr', String(dpr))
  const snap = (v) => Math.round(v * current * dpr) / (current * dpr)
  root.style.setProperty('--c1-left', `${snap((viewW() - boxW()) / 2 + dock.l)}px`)
  const line = footLine()
  // Stood on the picture's line in a wide window, the case sat high in it. It is moved down to
  // the line when that is lower than the middle, and otherwise stays in the middle, the scene
  // then drawn lower so its tabletop is still under the cradle (Backdrop.jsx).
  const slack = viewH() - boxH()
  const top = line != null && slack > 0 ? Math.max(slack / 2, line - boxH()) : slack / 2
  root.style.setProperty('--c1-top', `${snap(top) + dock.t}px`)
  window.dispatchEvent(new Event('sonora:c1zoom'))
}

let lastTurned = false
/** Watches the screen's true width in display pixels. Where that is not a whole multiple of its
 *  320, the density the scale was worked out from was wrong: the true one is taken from the
 *  measurement and the case is scaled again, so each screen pixel is a whole block after all. */
export function watchScreen(el) {
  if (!el || typeof ResizeObserver === 'undefined') return () => {}
  let tries = 0
  const observer = new ResizeObserver((entries) => {
    const size = entries[0]?.devicePixelContentBoxSize?.[0]
    if (!size || lastTurned) return
    let real = size.inlineSize / (320 * current)
    // The width is in whole display pixels, so the figure is a little off; densities are almost
    // always a sixtieth-fraction (1.25, 1.5, 2...), and the nearest of those is taken.
    const neat = 60 / Math.round(60 / real)
    if (Math.abs(neat - real) < 0.012) real = neat
    if (!(real > 0.2) || Math.abs(real - dprNow()) < 0.01 || tries > 6) return
    tries += 1
    density = real
    apply(lastTurned)
  })
  try { observer.observe(el, { box: 'device-pixel-content-box' }) } catch { return () => {} }
  const reset = () => { tries = 0 }
  window.addEventListener('resize', reset)
  return () => { observer.disconnect(); window.removeEventListener('resize', reset) }
}


// Standing in a room (Backdrop.jsx): `stand` is the picture's shape. While docked in one, the case
// is set so the cradle's foot is on the line where a tabletop falls with the picture filling the
// window, rather than centered. Where the case is too tall for the room above the line, it stands
// as high as the window lets it.
let stand = null
let standing = false
export function setStand(next) {
  stand = next || null
  apply(lastTurned)
  // (apply tells everyone; the scene places itself on its event.)
}
/** How tall a scene is drawn, in page pixels, with the case at a scale of 1 (Backdrop.jsx): 400 mm
 *  at the cradle, at the case's 727 pixels for its 165 mm, so the controller is its real size beside
 *  the cups, books and bowls on the tables (CR200's layout.js uses the same 400 mm). */
export const SCENE_H = 1762
/** The smallest scale at which the scene, in its proportion to the case, fills the window. */
const sceneFloor = () => {
  const w = window.innerWidth
  const h = window.innerHeight
  // The cradle's foot stands on one line in every scene (footLine), and each scene is drawn so its
  // own tabletop meets it: a table well above or below that line needs the picture taller to reach
  // the window's top or bottom from there (Backdrop.jsx). Left out, the smallest sizes shrank the
  // controller with the picture held still at that height.
  const foot = 1 - (1 - STAND_BASE) * Math.max(1, (w / h) / stand.aspect)
  const base = stand.base || STAND_BASE
  return Math.max(h, w / stand.aspect, (h * foot) / base, (h * (1 - foot)) / (1 - base)) / (SCENE_H * (stand.scale || 1))
}
// The case stands at the same height in every scene, on a line where the scenes' tabletops fall on
// the whole (their own lines run from 0.78 to 0.81 of the picture): changing the scene then moves
// the picture under the cradle, not the controller. Each scene is placed so its own tabletop meets
// the cradle there (Backdrop.jsx).
const STAND_BASE = 0.792
const footLine = () => {
  if (!stand || !standing) return null
  const wide = (viewW() / viewH()) / stand.aspect
  return viewH() * (1 - (1 - STAND_BASE) * Math.max(1, wide))
}

/** The size of a screen pixel in display pixels, kept current as the window changes. */
export function useScreenBlock() {
  const [n, setN] = useState(block)
  useEffect(() => {
    const on = () => setN(block)
    on()
    window.addEventListener('sonora:c1zoom', on)
    return () => window.removeEventListener('sonora:c1zoom', on)
  }, [])
  return n
}

/** Scales the case to the window. Returns whether the window is an upright phone's. */
export function useSize(turned) {
  const [upright, setUpright] = useState(isUpright)
  // Before the page is painted, so a turn never shows a frame at the old scale.
  useLayoutEffect(() => {
    let seen = window.devicePixelRatio
    const on = () => {
      // The browser's own figure changing (another display, the page zoomed) starts the measuring over.
      if (window.devicePixelRatio !== seen) { seen = window.devicePixelRatio; density = 0 }
      const up = isUpright(); apply(turned && up); setUpright(up)
    }
    on()
    window.addEventListener('resize', on)
    // A phone's address bar coming and going changes the room there is without always saying
    // so to the window.
    window.visualViewport?.addEventListener('resize', on)
    return () => {
      window.removeEventListener('resize', on)
      window.visualViewport?.removeEventListener('resize', on)
      current = 1
      dropScale(document.documentElement)
      document.documentElement.style.removeProperty('--c1-vw')
      document.documentElement.style.removeProperty('--c1-vh')
      for (const name of ['--c1-zoom', '--c1-dpr', '--c1-left', '--c1-top']) document.documentElement.style.removeProperty(name)
    }
  }, [turned])
  return upright
}
