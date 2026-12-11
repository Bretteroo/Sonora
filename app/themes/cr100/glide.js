// A change of size zoomed to rather than put in place at once. The new size is laid out in one go,
// and then the case and its rig are drawn from where and how big they were back to where they now
// are with a transform, which needs no new layout: laid out afresh at every frame, the bigger
// controller's page managed a few frames a second. The transform is set by the page at each frame
// rather than run by the browser on its own, so that the cradle (cradle3d.js), told by GLIDE_FRAME
// in that same frame, is drawn under the case where the case then is: a cradle drawn by the page
// beside a case moved by the browser trailed it, and a canvas moved with the case could not hold
// a cradle that reached past the window. The scene behind (Backdrop.jsx) glides between its two
// placings meanwhile, told by GLIDE_EVENT before the change.
export const GLIDE_MS = 420
export const GLIDE_EVENT = 'sonora:c1glide'
export const GLIDE_EASE = 'cubic-bezier(0.4, 0, 0.2, 1)'
/** Sent at every frame of a glide, once the case is where that frame has it. */
export const GLIDE_FRAME = `${GLIDE_EVENT}:frame`
const MOVED = '.c1-rig'
/** Sent at every frame of a change of scene while the view is drawn back for it (dock.jsx,
 *  sceneHop): `detail` is { k, x, y }, how small everything is drawn and the point in the window
 *  it is drawn small about, or null once the view is back. The room behind
 *  (Backdrop.jsx) draws back by the same, so the controller is seen to rise in the room and not
 *  to shrink where it stands. */
export const HOP_EVENT = 'sonora:c1hop'

// GLIDE_EASE worked out for a time t from 0 to 1: the curve's x solved for t, then its y.
const ease = (t) => {
  const [x1, y1, x2, y2] = [0.4, 0, 0.2, 1]
  const at = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3
  let lo = 0
  let hi = 1
  for (let i = 0; i < 24; i += 1) { const mid = (lo + hi) / 2; if (at(x1, x2, mid) < t) lo = mid; else hi = mid }
  return at(y1, y2, (lo + hi) / 2)
}

/** Puts a new size or place in with `change`, and zooms or moves the view from the old one to it. */
export function glideTo(root, caseSelector, change, instant = false) {
  // `instant`: put in at once, any glide under way stopped (a slider being dragged).
  const still = instant || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const caseEl = root?.querySelector(caseSelector)
  // A glide still on its way is stopped where it is: the new one sets off from there.
  const moved = [...(root?.querySelectorAll(`:scope > :is(${MOVED})`) || [])]
  const before = caseEl?.getBoundingClientRect()
  if (root?.__glide) { cancelAnimationFrame(root.__glide.frame); root.__glide = null }
  for (const el of moved) el.style.transform = ''
  window.dispatchEvent(new CustomEvent(GLIDE_EVENT, { detail: { ms: still ? 0 : GLIDE_MS } }))
  // The screen's pixel-block filter is set aside while the view moves: the browser runs it again
  // at every frame of a transform, and on the bigger screen that held a frame for most of a second.
  if (!still && root) {
    clearTimeout(root.__glideTimer)
    root.dataset.gliding = ''
    root.__glideTimer = setTimeout(() => { delete root.dataset.gliding }, GLIDE_MS + 40)
  }
  change()
  // `left` is how much of the way back to the old size a frame draws: null here, where the new
  // size is laid out and not yet drawn back.
  window.dispatchEvent(new CustomEvent(GLIDE_FRAME, { detail: { left: null } }))
  if (still || !caseEl || !before?.width) return
  const after = caseEl.getBoundingClientRect()
  const s = before.width / after.width
  // A change that moves the case without resizing it (standing it in a room or not) glides too.
  if (!after.width || (Math.abs(s - 1) < 0.001 && Math.abs(after.left - before.left) < 0.5 && Math.abs(after.top - before.top) < 0.5)) return
  const plans = []
  for (const el of moved) {
    const r = el.getBoundingClientRect()
    if (!el.offsetWidth || !r.width) continue
    // The transform is in the element's own pixels, which the page's zoom scales; its origin is
    // its top left. It takes the case where it now is to where it was.
    const k = r.width / el.offsetWidth
    plans.push({ el, tx: (before.left - s * after.left - r.left * (1 - s)) / k, ty: (before.top - s * after.top - r.top * (1 - s)) / k })
  }
  // Drawn once and scaled as a picture, not drawn again at every scale on the way: coming down
  // from twice the size, the bigger controller was drawn afresh at each frame and stalled.
  const set = (p) => {
    const left = 1 - ease(Math.min(1, p))
    const scale = 1 + (s - 1) * left
    for (const { el, tx, ty } of plans) {
      el.style.transformOrigin = '0 0'
      el.style.transform = left > 0 ? `translate(${tx * left}px, ${ty * left}px) scale(${scale})` : ''
    }
    window.dispatchEvent(new CustomEvent(GLIDE_FRAME, { detail: { left } }))
  }
  for (const { el } of plans) el.style.willChange = 'transform'
  set(0)
  const glide = { frame: 0 }
  root.__glide = glide
  const t0 = performance.now()
  const step = (now) => {
    if (root.__glide !== glide) return
    const p = (now - t0) / GLIDE_MS
    set(p)
    if (p < 1) { glide.frame = requestAnimationFrame(step); return }
    root.__glide = null
    for (const { el } of plans) { el.style.willChange = ''; el.style.transformOrigin = '' }
  }
  glide.frame = requestAnimationFrame(step)
}
