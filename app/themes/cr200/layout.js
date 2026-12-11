import { useEffect, useState } from 'react'

// The controller is drawn at its own size, a case of DEVICE_W by DEVICE_H pixels around a
// screen of 480 by 640, and the whole of it is scaled to the window: the screen keeps its
// 480 by 640 whatever room there is, and on a big enough window shows them as true pixels. Scaled with CSS zoom, which lays the text out again at
// the new size rather than stretching a picture of it (or, where the browser will not zoom
// text that small, with a transform: see setScale).
// Where windows, menus, and pages over the screen are drawn: on the controller's screen.
export const onScreen = () => document.getElementById('cr-lcd-layer') || document.body

const DEVICE_W = 624
const DEVICE_H = 988
const MARGIN = 12

// Standing in its cradle, the case has the cradle round its foot: how far the cradle reaches past
// each side of the case, in the case's own pixels. The whole of it is fitted to the window and set
// in the middle (the sheet gives the case margins of these sizes).
let dock = { l: 0, r: 0, t: 0, b: 0 }
/** Sets what stands round the case (or nothing), and fits the whole again. */
export function setDockBox(box) {
  standing = Boolean(box)
  dock = box ? { l: box.l || 0, r: box.r || 0, t: box.t || 0, b: box.b || 0 } : { l: 0, r: 0, t: 0, b: 0 }
  apply()
}

let current = 1
// Under CSS zoom or the body's transform, the browser measures (getBoundingClientRect, a
// pointer's clientX and clientY, innerWidth and innerHeight) in the window's own pixels, but
// the controller's styles are in its zoomed ones. Whatever the theme measures goes through
// these, so it works in the controller's.
export const pt = (value) => (value == null ? value : value / current)
export const viewW = () => window.innerWidth / current
export const viewH = () => window.innerHeight / current
/** The scale the case is drawn at now. */
export const scaleNow = () => current
export function rectOf(el) {
  if (!el) return undefined
  const r = el.getBoundingClientRect()
  const z = current
  if (z === 1) return r
  return { x: r.x / z, y: r.y / z, left: r.left / z, top: r.top / z, right: r.right / z, bottom: r.bottom / z, width: r.width / z, height: r.height / z }
}

// The screen is 480 by 640 pixels, and each of its pixels is drawn as a whole number of the
// display's own: one, or a square block of two, three, or more (see PixelFilter in index.jsx).
// The scale is the largest at which that holds and the case still fits, up to four times the
// controller's own size, so a window being resized changes the case only as it passes a whole
// step. A window too small for one display pixel a screen pixel gets the case at the size that
// fits, and so does a phone's: there a step can cost a third of the little room there is.
const MAX = 4
let block = 0
// How many of the display's pixels one CSS pixel covers. The browser's own figure to begin with;
// corrected by measuring the screen once it is drawn (see watchScreen), because that figure is
// not always what the browser draws at (a browser that hides it reports 1 or 2).
let density = 0
const dprNow = () => density || window.devicePixelRatio || 1
/** How many of the display's own pixels one pixel of the controller's screen covers, when the
 *  screen is drawn as true pixels (0 when it is too small for that to show). */
export const screenBlock = () => block
// The zoom slider at the bottom right (index.jsx ZoomSlider). In a scene it runs from the size at
// which the scene just covers the window (as much of the room as can be seen with no edge of the
// picture showing) to the size at which the controller fills the window; with no scene, from a
// quarter of that size to it. Its place is kept in this browser as a share of the way from one end
// to the other, so a resized window keeps the view it had.
const ZOOM_KEY = 'sonora.cr200.zoomAt'
let zoomAt = null
try {
  window.localStorage.removeItem('sonora.cr200.zoom')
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
  apply()
}
const sceneFloor = (width, height) => Math.max(height, width / stand.aspect) / (SCENE_H * (stand.scale || 1))
/** The size at which the controller fills the window. */
function fillScale(width, height) {
  return Math.max(0.2, Math.min(MAX, (width - MARGIN) / (DEVICE_W + dock.l + dock.r), (height - MARGIN) / (DEVICE_H + dock.t + dock.b)))
}
/** The sizes the slider stops at here, smallest first, as display pixels per screen pixel: every
 *  whole number of them from the one end to the other, so the screen keeps whole pixel blocks. */
function zoomStops(width, height) {
  const dpr = dprNow()
  const hi = fillScale(width, height)
  const lo = (stand && standing) ? sceneFloor(width, height) : hi / 4
  const a = Math.max(1, Math.ceil(lo * dpr - 0.001))
  const b = Math.max(a, Math.floor(hi * dpr + 0.001))
  return Array.from({ length: b - a + 1 }, (_, i) => a + i)
}
// Whether the slider runs smoothly between its ends rather than stopping at whole display-pixel
// sizes only. Between those sizes the screen cannot keep whole pixel blocks and is drawn smooth;
// a size within 2% of a whole one is drawn at it. Set false for stops only.
const SMOOTH_ZOOM = true
function zoomEnds(width, height) {
  const hi = fillScale(width, height)
  const lo = (stand && standing) ? sceneFloor(width, height) : hi / 4
  return { lo, hi: Math.max(lo, hi) }
}
/** The size the slider at `at` comes to, smooth (SMOOTH_ZOOM): a whole display-pixel size where
 *  one is within 2% and still covers the window, which keeps the screen's pixel blocks. */
function smoothScale(at, width, height) {
  const { lo, hi } = zoomEnds(width, height)
  const dpr = dprNow()
  const z = lo * (hi / lo) ** at
  const n = Math.round(z * dpr)
  if (n >= 1 && Math.abs(z * dpr - n) / n < 0.02 && n / dpr >= lo - 0.0001) { block = n >= 2 ? n : 0; return n / dpr }
  block = 0
  return z
}
// Where the slider stands until it is moved: halfway along.
const ZOOM_START = 0.5
// Out of a scene (none chosen, or not docked) the slider is set aside and the controller fills the
// window; the place chosen for scenes is kept for the next.
const inScene = () => Boolean(stand && standing)
const zoomChosen = (width, height) => (inScene() ? zoomAt ?? ZOOM_START : 1)
/** Where the slider stands, as a share of the way along, and how many stops it has (1: the two
 *  ends meet, and there is nothing to move). */
export function zoomPlace() {
  if (!inScene()) return { stops: 1, at: 1, away: true }
  if (SMOOTH_ZOOM) {
    const { lo, hi } = zoomEnds(window.innerWidth, window.innerHeight)
    if (hi <= lo * 1.001) return { stops: 1, at: 0 }
    return { stops: 0, at: zoomChosen(window.innerWidth, window.innerHeight) }
  }
  const stops = zoomStops(window.innerWidth, window.innerHeight)
  const last = stops.length - 1
  if (!last) return { stops: 1, at: 0 }
  return { stops: stops.length, at: Math.round(zoomChosen(window.innerWidth, window.innerHeight) * last) / last }
}

function scaleFor(width, height) {
  const at = zoomChosen(width, height)
  if (at != null) {
    if (SMOOTH_ZOOM) return smoothScale(at, width, height)
    // The slider's place, at the whole display-pixel size nearest it.
    const stops = zoomStops(width, height)
    const n = stops[Math.round(at * (stops.length - 1))]
    block = n >= 2 ? n : 0
    return n / dprNow()
  }
  const z = chosenScale(width, height)
  if (!stand || !standing) return z
  // In a scene the case is never smaller than the scene can cover the window at, the two in their
  // proportion (Backdrop.jsx): a smaller size is raised to the next whole display pixel per screen
  // pixel that does, so the screen keeps its whole pixel blocks.
  const floor = sceneFloor(width, height)
  if (z >= floor - 0.0001) return z
  const dpr = dprNow()
  const n = Math.max(1, Math.ceil(floor * dpr - 0.001))
  block = n >= 2 ? n : 0
  return n / dpr
}
function chosenScale(width, height) {
  if (typeof window === 'undefined') return 1
  const fit = Math.max(0.2, Math.min(MAX, (width - MARGIN) / (DEVICE_W + dock.l + dock.r), (height - MARGIN) / (DEVICE_H + dock.t + dock.b)))
  const dpr = dprNow()
  const whole = Math.floor(fit * dpr + 0.001)
  const phone = window.matchMedia?.('(pointer: coarse)').matches
  if (whole >= 1 && !phone) { block = whole >= 2 ? whole : 0; return whole / dpr }
  if (whole >= 2) { block = whole; return whole / dpr }
  block = 0
  return fit
}

// Drawn as blocks, the screen is set down on a whole display pixel, so that each block is a whole
// square of them and not split across two: the case is nudged by the part of a pixel it was off.
function settle() {
  const root = document.documentElement
  root.style.setProperty('--cr-nudge-x', '0px')
  root.style.setProperty('--cr-nudge-y', '0px')
  if (!block) return
  requestAnimationFrame(() => {
    const lcd = document.querySelector('.cr-lcd')
    if (!lcd) return
    const dpr = dprNow()
    const r = lcd.getBoundingClientRect()
    const off = (v) => v * dpr - Math.round(v * dpr)
    root.style.setProperty('--cr-nudge-x', `${-off(r.left) / (dpr * current)}px`)
    root.style.setProperty('--cr-nudge-y', `${-off(r.top) / (dpr * current)}px`)
  })
}

// Safari will not draw text zoomed below 9 pixels. There the controller is scaled with a
// transform on the body instead, which keeps the same sizes in the same proportion. Asked of
// the browser, not guessed from its name: a 10px line zoomed by half comes out at 5 pixels, or
// at that floor.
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
const SCALER = 'cr200'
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

// The pixel block last announced, so a change to it alone is announced too.
let shownBlock = -1

function apply() {
  const root = document.documentElement
  const z = scaleFor(window.innerWidth, window.innerHeight)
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
  const changed = z !== current || block !== shownBlock
  shownBlock = block
  current = z
  setScale(root, z)
  // Viewport units shrink with the zoom too; the sheet's stand-ins for them are the zoomed window's.
  root.style.setProperty('--cr-vw', `${viewW() / 100}px`)
  root.style.setProperty('--cr-vh', `${viewH() / 100}px`)
  // What is drawn at its own size whatever the case's scale (About Sonora) divides by this.
  root.style.setProperty('--cr-zoom', String(z))
  // The rig is centered by the page's grid, its margins the room the cradle takes: standing, the
  // block is moved down by giving the top margin what the bottom one gives up.
  const blockH = DEVICE_H + dock.t + dock.b
  const line = footLine()
  // The CR200 is tall: stood on the picture's line it sat high in the window. It is moved down to
  // the line when that is lower than the middle, and otherwise stays in the middle, the scene then
  // drawn lower so its tabletop is still under the cradle (Backdrop.jsx).
  const shift = line != null && blockH < viewH() ? Math.max(0, line - (viewH() + blockH) / 2) : 0
  const margins = { ...dock, t: dock.t + shift, b: dock.b - shift }
  for (const side of ['l', 'r', 't', 'b']) root.style.setProperty(`--cr-dock-${side}`, `${margins[side]}px`)
  settle()
  if (changed) window.dispatchEvent(new Event('sonora:crzoom'))
  window.dispatchEvent(new Event('sonora:crblock'))
}

/** Watches the screen's true width in display pixels. Where that is not 480 times the scale
 *  and the density, the density the scale was worked out from was wrong: the true one is taken
 *  from the measurement and the case is scaled again. */
export function watchScreen(el) {
  if (!el || typeof ResizeObserver === 'undefined') return () => {}
  let tries = 0
  const observer = new ResizeObserver((entries) => {
    const size = entries[0]?.devicePixelContentBoxSize?.[0]
    if (!size) return
    let real = size.inlineSize / (480 * current)
    // The width is in whole display pixels, so the figure is a little off; densities are almost
    // always a sixtieth-fraction (1.25, 1.5, 2...), and the nearest of those is taken.
    const neat = 60 / Math.round(60 / real)
    if (Math.abs(neat - real) < 0.012) real = neat
    if (!(real > 0.2) || Math.abs(real - dprNow()) < 0.01 || tries > 6) return
    tries += 1
    density = real
    apply()
  })
  try { observer.observe(el, { box: 'device-pixel-content-box' }) } catch { return () => {} }
  const reset = () => { tries = 0 }
  window.addEventListener('resize', reset)
  return () => { observer.disconnect(); window.removeEventListener('resize', reset) }
}


// Standing in a room (Backdrop.jsx): `stand` is the scene's tabletop line (`base`, as a share of
// the picture's height) and the picture's shape. While docked in one, the case is set so the
// cradle's foot is on that line as it falls with the whole picture filling the window, rather
// than centered, and each size up grows from there, the room with it. Where the case is too tall
// for the room above the line, it stands as high as the window lets it.
let stand = null
let standing = false
/** How tall a scene is drawn, in page pixels, with the case at a scale of 1 (Backdrop.jsx): 400 mm
 *  at the cradle, at the case's 624 pixels for its 72.9 mm, so the controller is its real size beside
 *  the cups, books and bowls on the tables (CR100's layout.js uses the same 400 mm). */
export const SCENE_H = 3424
export function setStand(next) {
  stand = next || null
  apply()
  window.dispatchEvent(new Event('sonora:crzoom'))
}
const footLine = () => {
  if (!stand || !standing) return null
  const wide = (viewW() / viewH()) / stand.aspect
  return viewH() * (1 - (1 - stand.base) * Math.max(1, wide))
}

/** The size of a screen pixel in display pixels, kept current as the window changes. */
export function useScreenBlock() {
  const [n, setN] = useState(block)
  useEffect(() => {
    const on = () => setN(block)
    on()
    window.addEventListener('sonora:crblock', on)
    return () => window.removeEventListener('sonora:crblock', on)
  }, [])
  return n
}

export function useSize() {
  const [size, setSize] = useState(() => { if (typeof window !== 'undefined') apply(); return 'compact' })
  useEffect(() => {
    let seen = window.devicePixelRatio
    const on = () => {
      // The browser's own figure changing (another display, the page zoomed) starts the measuring over.
      if (window.devicePixelRatio !== seen) { seen = window.devicePixelRatio; density = 0 }
      apply(); setSize('compact')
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
      document.documentElement.style.removeProperty('--cr-vw')
      document.documentElement.style.removeProperty('--cr-vh')
      document.documentElement.style.removeProperty('--cr-zoom')
      document.documentElement.style.removeProperty('--cr-nudge-x')
      document.documentElement.style.removeProperty('--cr-nudge-y')
      block = 0
    }
  }, [])
  return size
}
