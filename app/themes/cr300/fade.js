// One way of turning a page. Whatever takes the place of what is on the screen (a page of
// Settings, a list gone into, another screen, one window after another, the rows a list waited
// for) comes in under a copy of what was there, and the copy fades from over it. A window opening
// over a page had always faded in; a page that took another's place in the same list had not,
// and was there at once.
//
// The copy is the whole screen, cloned as it stands and laid over the real one, outside it: the
// stylesheet draws it by the same rules, and nothing that reads the screen (the wheel's stops,
// the windows' own lookups) finds it there. It is made at every press that could turn a page,
// before anything answers the press, and kept out of sight: it is put over the screen only once
// the page is seen to have changed, in the same moment and before the new page is drawn, and
// one that is never wanted is thrown away without having been shown.

const OPEN_MS = 140
const CLOSE_MS = 80
// How long a copy waits for its page to change: longer than the slowest answer to a press.
const WAIT_MS = 500
const TITLE = '.c3-header h1, .c3-window-titles h2, .c3-wiz-head h2, .c3-menu-title, .c3-sliderpop-title'
// What a keyframe holds that is not a property.
const NOT_STYLE = new Set(['offset', 'computedOffset', 'easing', 'composite'])

let ready = null   // a copy made and not yet wanted
let live = null    // the copy over the screen

const screen = () => document.querySelector('.c3-oled:not(.c3-ghost)')
const seen = (el) => el.getClientRects().length > 0

// Which page the screen is on: the screen in view, what stands over it, the page's name, and
// whatever a screen that turns its own pages calls the one it is on (data-c3-page, data-c3-at).
function pageOf(oled) {
  const tops = [...(oled.querySelector('.c3-oled-layer')?.children || [])].filter(seen)
  const top = tops[tops.length - 1] || null
  const where = top || oled.querySelector('.c3-main')
  const named = (name) => where?.querySelector(`[${name}]`)?.getAttribute(name) || ''
  return { program: oled.getAttribute('data-program') || '', layers: tops.length, top,
           title: where?.querySelector(TITLE)?.textContent || '', page: named('data-c3-page'), at: named('data-c3-at') }
}
const same = (a, b) => a.program === b.program && a.layers === b.layers && a.top === b.top && a.title === b.title && a.page === b.page && a.at === b.at

function copyOf(oled) {
  const ghost = oled.cloneNode(true)
  // A cover copied is fetched again, and one that waits to be on the screen before it is fetched
  // left its place empty for a moment. The browser has it already: asked for now, it is there.
  for (const picture of ghost.querySelectorAll('img')) { picture.loading = 'eager'; picture.decoding = 'sync' }
  ghost.classList.add('c3-ghost')
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  const from = oled.querySelectorAll('*')
  const to = ghost.querySelectorAll('*')
  // A frame holding another page is emptied: copied whole, it would load that page a second
  // time once the copy is shown, and a game in it would start again beside the first.
  for (const frame of ghost.querySelectorAll('iframe')) frame.removeAttribute('src')
  // Whatever was moving is held where it had got to: begun again in the copy, a window that had
  // faded in would fade in a second time, and one long faded out (the opening screen) would be back.
  const moving = oled.getAnimations({ subtree: true })
  if (moving.length) {
    const place = new Map()
    from.forEach((el, i) => place.set(el, i))
    for (const animation of moving) {
      const effect = animation.effect
      const target = effect?.target
      if (!target || effect.pseudoElement) continue
      const copy = target === oled ? ghost : to[place.get(target)]
      if (!copy) continue
      const now = getComputedStyle(target)
      for (const frame of effect.getKeyframes()) {
        for (const name of Object.keys(frame)) if (!NOT_STYLE.has(name)) copy.style[name] = now[name]
      }
    }
  }
  // A style in motion draws its picture on a canvas, and a copied canvas is blank: the picture
  // as it stands is drawn into the copy (motion.js).
  const picture = oled.querySelector('canvas.c3-motion-now')
  const copied = ghost.querySelector('canvas.c3-motion-now')
  if (picture?.c3snap && copied) picture.c3snap(copied)
  // A list keeps its place only where it is told to: a copy starts at its head.
  const scrolled = []
  from.forEach((el, i) => { if (el.scrollTop || el.scrollLeft) scrolled.push([to[i], el.scrollTop, el.scrollLeft]) })
  ghost.style.left = `${oled.offsetLeft}px`
  ghost.style.top = `${oled.offsetTop}px`
  return { ghost, scrolled, before: pageOf(oled), back: false, changed: false, waiting: false, timer: 0 }
}

function forget() {
  if (!ready) return
  clearTimeout(ready.timer)
  ready = null
}

function drop() {
  if (!live) return
  clearTimeout(live.timer)
  live.ghost.remove()
  live = null
}

// The copy begins to fade two frames on: the fade is timed from when it is asked for, so one
// asked for before the new page was drawn went by, on a page that took a tenth of a second to
// draw, before that page was there to be seen under it.
function begin(entry) {
  entry.waiting = false
  let frames = 2
  const step = () => {
    if (live !== entry) return
    frames -= 1
    if (frames > 0) { requestAnimationFrame(step); return }
    const oled = screen()
    const now = oled ? pageOf(oled) : null
    const ms = entry.back || (now && now.layers < entry.before.layers) ? CLOSE_MS : OPEN_MS
    entry.ghost.style.animationDuration = `${ms}ms`
    entry.ghost.setAttribute('data-fading', '')
    clearTimeout(entry.timer)
    entry.timer = setTimeout(() => { if (live === entry) drop() }, ms + 200)
  }
  requestAnimationFrame(step)
}

// Puts a copy over the screen. `changed`: the page under it is the new one already; otherwise
// the fade waits for the screen to change (heard below), since what asked may be a moment
// ahead of the page it is turning.
function show(entry, changed) {
  drop()
  const oled = screen()
  if (!oled) return
  if (ready === entry) forget()
  live = entry
  oled.after(entry.ghost)
  for (const [el, top, left] of entry.scrolled) { el.scrollTop = top; el.scrollLeft = left }
  entry.ghost.addEventListener('animationend', (event) => { if (event.target === entry.ghost && live === entry) drop() })
  entry.timer = setTimeout(() => { if (live === entry) drop() }, 1500)
  entry.waiting = !changed
  if (changed) { begin(entry); return }
  // Nothing heard in three frames: whatever asked was not of this screen, and the copy goes
  // from over a page that is as it was.
  let frames = 3
  const wait = () => {
    if (live !== entry || !entry.waiting) return
    frames -= 1
    if (frames > 0) requestAnimationFrame(wait); else begin(entry)
  }
  requestAnimationFrame(wait)
}

// Every change to the screen is heard here, as it is made and before it is drawn.
function heard() {
  if (live?.waiting) begin(live)
  if (!ready) return
  ready.changed = true
  const oled = screen()
  if (oled && !same(ready.before, pageOf(oled))) show(ready, true)
}

/** Call before the page changes. `back`: this is a step back, which goes quicker, as a window
 *  closing always has. `sure`: the page is changing for certain, now, though it may keep its
 *  name (a list's rows arriving; a window being taken away), so the copy goes over the screen at
 *  once instead of waiting to see. */
export function crossfade({ back = false, sure = false } = {}) {
  const oled = screen()
  if (!oled || oled.hasAttribute('data-dark')) return
  if (sure) {
    // Under a copy already there, whatever arrives is part of the page it fades to.
    if (live) { live.back = live.back || back; return }
    // The copy made at the press that led here is the page as it was before any of this; one
    // the screen has changed under since is of an older page, and a new one is made.
    const entry = ready && !ready.changed ? ready : copyOf(oled)
    entry.back = entry.back || back
    show(entry, false)
    return
  }
  // One press, one copy: whatever else the same press does adds to it.
  if (ready && !ready.changed) { ready.back = ready.back || back; return }
  forget()
  const entry = copyOf(oled)
  entry.back = back
  entry.timer = setTimeout(() => { if (ready === entry) forget() }, WAIT_MS)
  ready = entry
}

/** The page about to change has been seen going by its own movement: no copy of how it stood
 *  before is laid over what comes next. */
export function noFade() { forget(); drop() }

/** Whether a page is being turned: what opens meanwhile is there at once under the copy, and
 *  does not fade in a second time beneath the fade. */
export const fading = () => Boolean(live || ready)

/** Listens to the screen. Returns what stops it. */
export function attachFade() {
  // Heard at the window, on the way down: before the row or the key itself hears it.
  const click = (event) => {
    const el = event.target instanceof Element ? event.target : null
    if (!el || !el.closest('.c3-oled') || el.closest('.c3-ghost')) return
    crossfade({ back: Boolean(el.closest('[data-c3-back], .c3-window-back')) })
  }
  window.addEventListener('click', click, true)
  const oled = screen()
  const watch = new MutationObserver(heard)
  if (oled) watch.observe(oled, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-program', 'data-c3-page', 'data-c3-at', 'hidden'] })
  return () => { window.removeEventListener('click', click, true); watch.disconnect(); forget(); drop() }
}
