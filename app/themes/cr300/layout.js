import { useLayoutEffect, useState } from 'react'

// The controller is drawn at its own size, a case of DEVICE_W by DEVICE_H around a screen of
// SCREEN_W by SCREEN_H, and the whole of it is scaled to the window. Scaled with CSS zoom, which
// lays the text out again at the new size rather than stretching a picture of it (or, in Safari,
// with a transform: see setScale). Its screen is finer than any display it is shown on, so there
// are no steps to the scale: it is whatever fits.
//
// On a phone held upright the case, which is wide, would come out small: there it is turned a
// quarter turn and fills the tall window, to be held as the controller is.

// Where windows, menus, and pages over the screen are drawn: on the controller's screen.
export const onScreen = () => document.getElementById('c3-oled-layer') || document.body

export const DEVICE_W = 1200
export const DEVICE_H = 600
export const SCREEN_W = 800
export const SCREEN_H = 450
const MARGIN = 20
const MAX = 3
// Standing in a room, the case leaves the room in view: at most this share of the window each way.
const ROOM_W = 0.6
const ROOM_H = 0.62

// Standing in its cradle, the case has the cradle round its foot: how far the cradle reaches past
// each side of the case, in the case's own pixels (the sheet gives the rig margins of these sizes).
let dock = { l: 0, r: 0, t: 0, b: 0 }
let standing = false
/** Sets what stands round the case (or nothing), and fits the whole again. */
export function setDockBox(box) {
  standing = Boolean(box)
  dock = box ? { l: box.l || 0, r: box.r || 0, t: box.t || 0, b: box.b || 0 } : { l: 0, r: 0, t: 0, b: 0 }
  apply()
}
const boxW = () => DEVICE_W + dock.l + dock.r
const boxH = () => DEVICE_H + dock.t + dock.b

let current = 1
let turned = false
// Under CSS zoom or the body's transform, the browser measures (getBoundingClientRect, a
// pointer's clientX and clientY, innerWidth and innerHeight) in the window's own pixels, but the
// controller's styles are in its zoomed ones. Whatever the theme measures goes through these.
export const pt = (value) => (value == null ? value : value / current)
export const viewW = () => window.innerWidth / current
export const viewH = () => window.innerHeight / current
/** The scale the case is drawn at now. */
export const scaleNow = () => current
/** Whether the case is turned a quarter turn (an upright phone). */
export const isTurned = () => turned
export function rectOf(el) {
  if (!el) return undefined
  const r = el.getBoundingClientRect()
  const z = current
  if (z === 1) return r
  return { x: r.x / z, y: r.y / z, left: r.left / z, top: r.top / z, right: r.right / z, bottom: r.bottom / z, width: r.width / z, height: r.height / z }
}

/** Whether the window is an upright phone's: taller than wide, narrow, and touched. */
export function isUpright() {
  return typeof window !== 'undefined' && window.innerHeight > window.innerWidth && window.innerWidth < 700
    && Boolean(window.matchMedia?.('(pointer: coarse)').matches)
}


// The size that fits: the whole window out of the cradle; in it, the room is left in view.
function fitScale() {
  if (typeof window === 'undefined') return 1
  const w = window.innerWidth
  const h = window.innerHeight
  if (turned) return Math.max(0.2, Math.min(MAX, w / DEVICE_H, h / DEVICE_W))
  let fit = Math.min((w - MARGIN) / boxW(), (h - MARGIN) / boxH())
  if (standing && stand) fit = Math.min(fit, Math.max((w * ROOM_W) / boxW(), 0.55), Math.max((h * ROOM_H) / boxH(), 0.55), (w - MARGIN) / boxW(), (h - MARGIN) / boxH())
  return Math.max(0.2, Math.min(MAX, fit))
}
// The zoom slider at the bottom right (index.jsx ZoomSlider). In a scene it runs from the size at
// which the scene just covers the window (as much of the room as can be seen with no edge of the
// picture showing) to the size at which the controller fills the window; with no scene, from a
// quarter of that size to it. Its place is kept in this browser as a share of the way from one end
// to the other, so a resized window keeps the view it had.
const ZOOM_KEY = 'sonora.cr300.zoomAt'
let zoomAt = null
try {
  window.localStorage.removeItem('sonora.cr300.zoom')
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
/** The size at which the controller fills the window. */
const fillScale = () => Math.max(0.2, Math.min(MAX, (window.innerWidth - MARGIN) / boxW(), (window.innerHeight - MARGIN) / boxH()))
// The two ends of the slider here. The screen is not drawn as pixel blocks, so the size runs
// smoothly between them, by equal ratios, so that every part of the slider zooms alike.
function zoomEnds() {
  const hi = fillScale()
  const lo = stand && standing && !turned ? sceneFloor() : hi / 4
  return { lo, hi: Math.max(lo, hi) }
}
// Where the slider stands until it is moved: halfway along.
const ZOOM_START = 0.5
// Out of a scene (none chosen, or not docked) the slider is set aside and the controller fills the
// window; the place chosen for scenes is kept for the next.
const inScene = () => Boolean(stand && standing && !turned)
const zoomChosen = () => (inScene() ? zoomAt ?? ZOOM_START : 1)
/** Where the slider stands, as a share of the way along, and how many stops it has: 0 for a
 *  smooth slider, 1 when the two ends meet and there is nothing to move. */
export function zoomPlace() {
  if (!inScene()) return { stops: 1, at: 1, away: true }
  const { lo, hi } = zoomEnds()
  if (hi <= lo * 1.001) return { stops: 1, at: 0 }
  return { stops: 0, at: zoomChosen() }
}
// In a scene the case is never smaller than the scene can cover the window at, the two in their
// proportion (Backdrop.jsx).
const scaleFor = () => {
  const at = zoomChosen()
  if (at != null && !turned) { const { lo, hi } = zoomEnds(); return lo * (hi / lo) ** at }
  const z = fitScale()
  if (!stand || !standing || turned) return z
  return Math.max(z, sceneFloor())
}

/** Whether this is WebKit, known by an interface of its own (GestureEvent, which no other engine
 *  has). Safari keeps zoomed text from going under 9 pixels in some versions and leaves a
 *  gradient's lengths unzoomed in others, so the page is scaled with a transform there. */
const webkit = () => typeof window !== 'undefined' && typeof window.GestureEvent !== 'undefined'

// Two themes that scale the page change places in one render: the theme coming on scales the page
// while the theme going off is still to be taken apart, so that theme's parting would wipe the
// styles the new one had just set. Whoever scales the page writes its name on it, and a theme
// undoes only a page that is still its own.
const SCALER = 'cr300'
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
  const scaled = z !== 1 && webkit()
  // The zoom is the body's, not the root's: Chrome takes a zoom on the root for a change of the
  // frame a view transition is drawn in, and cut the cross-fade into the theme short.
  zoomKeepingScroll(body, z === 1 || scaled ? '' : String(z))
  if (scaled) {
    Object.assign(body.style, { width: `${viewW()}px`, height: `${viewH()}px`, transform: `scale(${z})`, transformOrigin: '0 0', overflow: 'hidden', minHeight: '0' })
  } else {
    for (const name of ['width', 'height', 'transform', 'transformOrigin', 'overflow', 'minHeight']) body.style[name] = ''
  }
  root.dataset.pageScale = SCALER
}

export const ZOOM_EVENT = 'sonora:c3zoom'

function apply() {
  if (typeof window === 'undefined') return
  const root = document.documentElement
  turned = isUpright()
  const z = scaleFor()
  const changed = z !== current
  current = z
  setScale(root, z)
  // Viewport units shrink with the zoom too; the sheet's stand-ins for them are the zoomed window's.
  root.style.setProperty('--c3-vw', `${viewW() / 100}px`)
  root.style.setProperty('--c3-vh', `${viewH() / 100}px`)
  // What is drawn at its own size whatever the case's scale (the buttons on the glass of the
  // window, About Sonora) divides by this.
  root.style.setProperty('--c3-zoom', String(z))
  // The rig is centered by the page's grid, its margins the room the cradle takes: standing in a
  // room, the block is moved down to the tabletop by giving the top margin what the bottom gives up.
  const line = footLine()
  const shift = line != null && boxH() < viewH() ? Math.max(0, Math.min(viewH() - boxH() - 8, line - (viewH() + boxH()) / 2)) : 0
  const margins = { ...dock, t: dock.t + shift, b: dock.b - shift }
  for (const side of ['l', 'r', 't', 'b']) root.style.setProperty(`--c3-dock-${side}`, `${margins[side]}px`)
  if (changed) window.dispatchEvent(new Event(ZOOM_EVENT))
  // Every layout, changed or not, for the zoom slider: standing in a scene moves its ends.
  window.dispatchEvent(new Event('sonora:c3place'))
  window.dispatchEvent(new Event('sonora:c3size'))
}

/** How many times its own size the case is drawn now. */

// Standing in a room (Backdrop.jsx): `stand` is the picture's shape. While docked in one, the case
// is set so the cradle's foot is on the line where the scenes' tabletops fall on the whole (their
// own lines run from 0.78 to 0.80 of the picture), the same in every scene: changing the scene
// moves the picture under the cradle, not the controller. Each scene is placed so its own
// tabletop meets the cradle there (Backdrop.jsx).
const STAND_BASE = 0.792
/** How tall a scene is drawn, in page pixels, with the case at a scale of 1 (Backdrop.jsx): 400 mm
 *  at the cradle, as CR100 and CR200 draw it, with the case 7.0 in (177.8 mm) wide in its 1200 pixels. */
export const SCENE_H = 2700
let stand = null
export function setStand(next) {
  stand = next || null
  apply()
  window.dispatchEvent(new Event(ZOOM_EVENT))
}
const footLine = () => {
  if (!stand || !standing || turned) return null
  const wide = (viewW() / viewH()) / stand.aspect
  return viewH() * (1 - (1 - STAND_BASE) * Math.max(1, wide))
}

/** Scales the case to the window. Returns whether it is turned (an upright phone). */
export function useSize() {
  const [side, setSide] = useState(() => { if (typeof window !== 'undefined') apply(); return turned })
  // Before the page is painted, so a turn never shows a frame at the old scale.
  useLayoutEffect(() => {
    const on = () => { apply(); setSide(turned) }
    on()
    window.addEventListener('resize', on)
    // A phone's address bar coming and going changes the room there is without always saying
    // so to the window.
    window.visualViewport?.addEventListener('resize', on)
    return () => {
      window.removeEventListener('resize', on)
      window.visualViewport?.removeEventListener('resize', on)
      current = 1
      turned = false
      dropScale(document.documentElement)
      for (const name of ['--c3-vw', '--c3-vh', '--c3-zoom', '--c3-dock-l', '--c3-dock-r', '--c3-dock-t', '--c3-dock-b']) document.documentElement.style.removeProperty(name)
    }
  }, [])
  return side
}
