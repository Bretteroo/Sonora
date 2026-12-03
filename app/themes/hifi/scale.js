// How much the rack is zoomed, and measuring through it.
//
// The rack is zoomed in two cases (index.jsx, useDesktopMode): a phone's
// browser asking for the desktop site, and a window too short for the rack,
// where the control amplifier takes most of the height and the bay under it
// shrinks to a strip. There, driven by a mouse or trackpad, the rack is drawn
// at TALL pixels high and scaled down to the window, so the amplifier takes
// the share of it that it does in a window TALL high. Only in a window wider
// than WIDE: below it hifi.css's width steps restack the amplifier, and they
// read the window's own width, so they would take the zoomed rack for a
// narrow one. Between WIDE and the widest step they repeat the full layout.

// Under CSS zoom, or the body's transform where it is used instead, the
// browser measures (getBoundingClientRect, a pointer's clientX and clientY,
// innerWidth and innerHeight) in the window's own pixels while the rack's
// styles are in its zoomed ones. Whatever Hi-Fi measures to place something
// goes through these.

const TALL = 830
const WIDE = 1200
const LEAST = 0.6

let current = 1
export const zoom = () => current
export const pt = (value) => (value == null ? value : value / current)
export const viewW = () => window.innerWidth / current
export const viewH = () => window.innerHeight / current
export function rectOf(el) {
  if (!el) return undefined
  const r = el.getBoundingClientRect()
  const z = current
  if (z === 1) return r
  return { x: r.x / z, y: r.y / z, left: r.left / z, top: r.top / z, right: r.right / z, bottom: r.bottom / z, width: r.width / z, height: r.height / z }
}

// The short-window case: how far the window is scaled, or 0.
export function shortScreenZoom() {
  if (typeof window === 'undefined') return 0
  const height = window.innerHeight
  if (height >= TALL || window.innerWidth <= WIDE) return 0
  if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return 0
  return Math.max(LEAST, height / TALL)
}

// Safari will not draw text zoomed below 9 pixels: a 9px label at 0.7 stays 9
// pixels on the screen and outgrows its box. There the rack is scaled with a
// transform on the body instead, the same sizes in the same proportion. Asked
// of the browser rather than guessed from its name.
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

// Two themes that scale the page change places in one render: the theme coming on scales the
// page while the theme going off is still to be taken apart, so that theme's parting would wipe
// the styles the new one had just set, leaving it drawn at its own size and out of place.
// Whoever scales the page writes its name on it, and a theme undoes only a page that is still
// its own.
const SCALER = 'hifi'

// Puts the zoom on the page (1 takes it off), with the zoomed window's size
// for the sheet's stand-ins for viewport units (--hf-vw, --hf-vh).
export function applyZoom(z) {
  const root = document.documentElement
  const body = document.body
  current = z || 1
  const scaled = current !== 1 && textHasFloor()
  // The zoom is the body's, not the root's: Chrome takes a zoom on the root for a change of the
  // frame a view transition is drawn in, and cut the cross-fade into the theme short.
  body.style.zoom = current === 1 || scaled ? '' : String(current)
  if (scaled) {
    // As tall as the scaled window, not the base sheet's minimum of 100%: the window's fixed
    // controls are placed in it, and at its full height they sat below the window's foot.
    Object.assign(body.style, { width: `${viewW()}px`, height: `${viewH()}px`, transform: `scale(${current})`, transformOrigin: '0 0', overflow: 'hidden', minHeight: '0' })
  } else {
    for (const name of ['width', 'height', 'transform', 'transformOrigin', 'overflow', 'minHeight']) body.style[name] = ''
  }
  if (current === 1) { root.style.removeProperty('--hf-vw'); root.style.removeProperty('--hf-vh') }
  else { root.style.setProperty('--hf-vw', `${viewW() / 100}px`); root.style.setProperty('--hf-vh', `${viewH() / 100}px`) }
  root.dataset.pageScale = SCALER
}

/** The rack is taken off the page: the zoom goes with it, unless another theme has the page. */
export function releaseZoom() {
  const root = document.documentElement
  current = 1
  root.style.removeProperty('--hf-vw')
  root.style.removeProperty('--hf-vh')
  if (root.dataset.pageScale !== SCALER) return
  applyZoom(0)
  delete root.dataset.pageScale
}
