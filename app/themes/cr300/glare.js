import { GLIDE_EVENT } from './glide.js'
import { ZOOM_EVENT } from './layout.js'

// The glare on the glass: the room's light thrown back by it, a bright bar and a fainter one
// beside it, as a window with a bar down its middle comes back off a black pane. It is drawn by
// the sheet as two bands across the glass (.c3-glare), while the controller stands in its
// cradle; here is where they lie.
//
// The light stays where it is in the room and the eye where it is in front of the window, so
// what the glass throws back depends on where the glass is: moved down or to the right, the
// bands slide up and to the left across it. Their slant is the room's and never changes: tipped
// (as the controller is when it is lifted to change the scene), the glass turns under them, so
// on the glass they turn against it by exactly as much as it has turned, and they slide a good
// deal further across, a pane's reflection being quick to run off it. So
// the glare is read off where the controller is drawn, at every frame while it is moving, and
// left alone while it is still. The slides are several times what a true pane would show: at
// their true size they would not be seen.

// The bands' slant in the room, in degrees, as a CSS gradient counts them.
const SLANT = 118

/**
 * Keeps the glare in step with where the controller is.
 * @param {{device: HTMLElement, glare: HTMLElement, busy: () => boolean}} o the case, the glare
 *   on its glass, and whether the controller is in the middle of a move (so the watch goes on
 *   through the pauses in one)
 * @returns {{kick: () => void, stop: () => void}} `kick` says it may have moved
 */
export function watchGlare({ device, glare, busy }) {
  let frame = 0
  let still = 0
  let shown = ''
  let at = null
  const read = () => {
    const r = device.getBoundingClientRect()
    if (!r.width) return null
    const vw = window.innerWidth
    const vh = window.innerHeight
    // Where its middle is, from the window's middle: -1 at the left and the top, 1 at the right
    // and the foot.
    const x = ((r.left + r.right) / 2 - vw / 2) / (vw / 2)
    const y = ((r.top + r.bottom) / 2 - vh / 2) / (vh / 2)
    // How far it is turned, off its own transform.
    const m = /^matrix\(([^)]+)\)/.exec(getComputedStyle(device).transform)
    const v = m ? m[1].split(',').map(Number) : null
    const turn = v ? (Math.atan2(v[1], v[0]) * 180) / Math.PI : 0
    // And how near it is: how much of the window's width it takes.
    const near = r.width / vw
    return { turn, at: 30 - y * 46 - x * 26 + turn * 5 - (near - 0.6) * 20 }
  }
  const step = () => {
    frame = 0
    const to = read()
    if (to) {
      // Eased toward where it should lie, so a jolt of the controller is a sweep of the glare. The
      // slant is the room's: what the glass is turned by is taken off it as it stands this very
      // frame, not eased, so the bands never turn with the glass.
      at = at === null ? to.at : at + (to.at - at) * 0.35
      const slant = SLANT - to.turn
      const next = `${slant.toFixed(2)}|${at.toFixed(2)}`
      if (next === shown) still += 1
      else {
        shown = next
        still = 0
        glare.style.setProperty('--c3-glare-a', slant.toFixed(2))
        glare.style.setProperty('--c3-glare-p', Math.max(-14, Math.min(114, at)).toFixed(2))
      }
    }
    if (still < 40 || busy()) frame = requestAnimationFrame(step)
  }
  const kick = () => { still = 0; if (!frame) frame = requestAnimationFrame(step) }
  // Tipped and lifted by hand (dock.jsx sceneHop writes its place at every frame), resized, or
  // glided to a new size or place.
  const observer = new MutationObserver(kick)
  observer.observe(device, { attributes: true, attributeFilter: ['style'] })
  const events = ['resize', ZOOM_EVENT, GLIDE_EVENT, 'sonora:c3size']
  events.forEach((name) => window.addEventListener(name, kick))
  kick()
  return {
    kick,
    stop() {
      observer.disconnect()
      events.forEach((name) => window.removeEventListener(name, kick))
      if (frame) cancelAnimationFrame(frame)
      frame = 0
    },
  }
}
