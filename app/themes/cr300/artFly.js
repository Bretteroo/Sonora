// A cover that is on both sides of a page turn moves between them. The fade that turns a page
// (fade.js) lays a copy of the old screen over the new one, and the cover there and the cover
// here are two pictures at two sizes, so it jumped from one to the other. The cover on the page
// now is started where and as large as the one it follows was, and goes to its own place; the
// copy's cover is hidden by the stylesheet meanwhile, so there is only the one.

// The move between Now Playing's two states (Player.jsx), every part of it over the same time.
// A cover moving between pages goes at the same pace.
export const STAGE_MOVE = { duration: 320, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' }
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Where an element is on the page, or null where it is not drawn. */
export function placeOf(el) {
  if (!el || !el.isConnected) return null
  const r = el.getBoundingClientRect()
  return r.width && r.height ? { left: r.left, top: r.top, width: r.width, height: r.height } : null
}

/** Moves `el` from `from` (placeOf another element) to where it stands. */
export function flyFrom(el, from) {
  if (!el || !from || still() || typeof el.animate !== 'function') return
  const to = placeOf(el)
  if (!to) return
  // The screen may be drawn scaled, and a transform is in the element's own units.
  const scale = el.offsetWidth ? to.width / el.offsetWidth || 1 : 1
  const start = `translate(${(from.left - to.left) / scale}px, ${(from.top - to.top) / scale}px) scale(${from.width / to.width}, ${from.height / to.height})`
  el.animate([{ transformOrigin: '0 0', transform: start }, { transformOrigin: '0 0', transform: 'none' }],
    STAGE_MOVE)
}

/** Now Playing's cover, on the screen in view (not the copy fading over it). */
export const playerCover = () => document.querySelector('.c3-oled:not(.c3-ghost) .c3-np-art')
