import { useSyncExternalStore } from 'react'
import { detentSound } from './sound.js'
import { isTurned, scaleNow, ZOOM_EVENT } from './layout.js'

// How the wheel reaches the screen.
//
// Everything on the screen that can be chosen is a stop: a row of a list, a button, a slider. The
// wheel walks the stops of whatever is on top (a window or menu over the screen, else the screen
// itself) in the order they are drawn, one stop to a detent, and the key in its middle presses
// the stop it is on. A slider is taken hold of by that key, turned with the wheel, and let go by
// the key again; on a page that is nothing but sliders (the volumes) the wheel moves the slider
// straight away and the key steps to the next. Nothing here knows what a stop does: it is
// pressed as a finger would press it.
//
// A list is drawn as the rim of a drum turned by the wheel (the lens): the row under the focus
// line, half way down, is full size, and the rows above and below fall away round the drum,
// smaller and dimmer and closer together, each starting a little further in, on an arc about the
// wheel's own middle. A list scrolled by a finger or the mouse turns the same drum, and comes to
// rest with a row on the line.

const ROWS = '.c3-row, .c3-li, .c3-setrow, .c3-qrow, .c3-zone, .c3-group-row, .c3-mm-btn, .c3-menu-item, .c3-wiz-option, .c3-choice-list > button, .c3-editrow, .c3-lens-row, .c3-tone'
const PRESSABLE = 'button:not(:disabled), [role="button"][tabindex]:not([aria-disabled="true"]), input:not(:disabled):not([type="hidden"]), a[href]'
const STOPS = `${ROWS}, ${PRESSABLE}`
// What is drawn round the drum: the rows, and a setting that holds its own keys.
// (And a heading among the rows, which goes round with them but is never stopped on.)
const HEADS = '.c3-lens-head, .c3-results-head'
const DRUMMED = `${ROWS}, .c3-setting, .c3-theme-manage, ${HEADS}`
const LENS = '.c3-lens'
// A page that is sliders and nothing else (the volumes; a level on a slider of its own) says so,
// and there the wheel moves the slider it is on without taking hold of it first, and the key in
// its middle steps on to the next slider instead.
const ADJUST = '[data-c3-wheel="adjust"]'
// The drum: its radius, how far the wheel's middle is from where the row on the line starts, and
// how far round the rim a row is still drawn.
const DRUM = 230
const ARC = 640
const EDGE = 1.36

let root = null
let current = null
let auto = true
// A page that has put its list away (Now Playing, with the song across the whole screen) says so
// here: the wheel's next detent, or its key, then only brings the list back, on the row it was
// left on, and does no more.
let veil = null
/** Says the list of the page `el` is in has been put away, and what brings it back (`lift`);
 *  with no `lift`, that it is out again. */
export function setVeil(el, lift = null) { veil = lift ? { el, lift } : null }
const veiled = () => Boolean(veil && veil.el?.isConnected && scope()?.contains(veil.el))
let grabbed = null
let lastScope = null
const kept = new WeakMap()
const listeners = new Set()
let version = 0
// How many times a hand has put the wheel on something, for a page that has to tell a turn of
// the wheel from a list that changed under it (Home).
let placed = 0
const tell = () => { version += 1; listeners.forEach((fn) => fn()) }

const seen = (el) => el.getClientRects().length > 0
const isRow = (el) => el.matches(ROWS)

/** What is on top: the last thing put over the screen, or the screen itself. */
function scope() {
  if (!root) return null
  const layer = root.querySelector('#c3-oled-layer')
  const top = layer ? [...layer.children].reverse().find((el) => seen(el)) : null
  return top || root.querySelector('.c3-main') || root
}

function stopsOf(where) {
  if (!where) return []
  return [...where.querySelectorAll(STOPS)].filter((el) => !el.hasAttribute('data-c3-skip') && !el.closest('[data-c3-skip]')
    && !(el.parentElement?.closest(ROWS)) && seen(el))
}

const lensOf = (el) => el?.closest?.(LENS) || null

// --- the drum ----------------------------------------------------------------------------------
// Each lens's rows and where their middles lie down its content, read once and kept until the
// list changes.
const tables = new WeakMap()
function tableOf(lens) {
  let table = tables.get(lens)
  if (table) return table
  const els = [...lens.querySelectorAll(DRUMMED)].filter((el) => !(el.parentElement?.closest(DRUMMED)) && el.offsetParent)
  const home = lens.offsetParent
  const base = lens.offsetTop
  const mids = els.map((el) => {
    let y = el.offsetHeight / 2
    for (let at = el; at && at !== home; at = at.offsetParent) y += at.offsetTop
    return y - base
  })
  table = { els, mids, heights: els.map((el) => el.offsetHeight), from: 0, to: -1 }
  tables.set(lens, table)
  return table
}

// The same, of the rows alone: a heading among them is never what the list comes to rest on.
// Where a lens's focus line is, from its top: its middle, moved down by half of whatever more
// padding it has above than below (a list that runs up under the status line keeps its line
// level with the rail's mark).
const lifts = new WeakMap()
function focusOf(lens) {
  let lift = lifts.get(lens)
  if (lift === undefined) {
    const style = getComputedStyle(lens)
    lift = ((parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0)) / 2
    lifts.set(lens, lift)
  }
  return lens.clientHeight / 2 + lift
}

const nearestRow = (table, y) => {
  const i = nearest(table, y)
  if (i < 0 || !table.els[i].matches(HEADS)) return i
  const up = i > 0 ? i - 1 : -1
  const down = i < table.els.length - 1 ? i + 1 : -1
  if (up < 0) return down
  if (down < 0) return up
  return Math.abs(table.mids[up] - y) <= Math.abs(table.mids[down] - y) ? up : down
}
const nearest = (table, y) => {
  let lo = 0
  let hi = table.mids.length - 1
  if (hi < 0) return -1
  while (lo < hi) { const m = (lo + hi) >> 1; if (table.mids[m] < y) lo = m + 1; else hi = m }
  return lo > 0 && Math.abs(table.mids[lo - 1] - y) <= Math.abs(table.mids[lo] - y) ? lo - 1 : lo
}

/** Draws the lens's rows round the drum for where it is scrolled to. */
function layout(lens) {
  const table = tableOf(lens)
  const focus = focusOf(lens)
  table.top = lens.scrollTop
  const line = table.top + focus
  const at = nearest(table, line)
  const from = Math.max(0, at - 9)
  const to = Math.min(table.els.length - 1, at + 9)
  // Rows that have gone round the back since the last drawing.
  for (let i = table.from; i <= table.to; i += 1) if ((i < from || i > to) && table.els[i]) { table.els[i].style.opacity = '0'; table.els[i].removeAttribute('data-near') }
  for (let i = from; i <= to; i += 1) {
    const el = table.els[i]
    const turn = (table.mids[i] - line) / DRUM
    if (Math.abs(turn) >= EDGE) { el.style.opacity = '0'; el.style.transform = ''; el.removeAttribute('data-near'); continue }
    const y = DRUM * Math.sin(turn)
    const k = Math.cos(turn)
    const x = ARC - Math.sqrt(ARC * ARC - y * y)
    const scale = 0.36 + 0.64 * k
    el.style.transform = `translate3d(${x.toFixed(2)}px, ${(y - (table.mids[i] - line)).toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
    // A row round the back reaches the list's top or bottom edge, which would cut it across: it
    // fades out over the last pixels before the edge instead.
    const half = (table.heights[i] * scale) / 2
    const edge = Math.min(focus + y - half, lens.clientHeight - (focus + y) - half)
    el.style.opacity = ((k ** 1.7) * Math.max(0, Math.min(1, edge / 16))).toFixed(3)
    if (i === at) el.setAttribute('data-near', ''); else el.removeAttribute('data-near')
  }
  table.from = from
  table.to = to
  return at
}

// Read again after its rows have changed. Where some came or went above the one the wheel is on
// (rooms grouped from another app), the list is moved by as much as that row was, so the row
// stays where it was on the screen: left where it was scrolled to, the list had another row on
// the line.
function reread(lens) {
  const was = tables.get(lens)
  tables.delete(lens)
  const place = (table) => table.mids[table.els.findIndex((row) => row.contains(current))]
  const by = was && current && lens.contains(current) ? place(tableOf(lens)) - place(was) : 0
  if (by) {
    const g = glides.get(lens)
    if (g) { g.at += by; g.want += by }
    put(lens, was.top + by)
  }
  layout(lens)
}

// A lens brought to rest with a row on the line, or moved there by the wheel: eased, a fixed
// share of what is left at each frame, so a fast turn runs into the next step without a stop.
const glides = new WeakMap()
// Where each lens was last put from here, so its own scrolling is told from a hand's.
const owns = new WeakMap()
const put = (lens, top) => { lens.scrollTop = top; owns.set(lens, lens.scrollTop) }
function glideTo(lens, top, now = false) {
  const max = Math.max(0, lens.scrollHeight - lens.clientHeight)
  const want = Math.max(0, Math.min(max, top))
  const still = now || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  let g = glides.get(lens)
  if (still) {
    if (g) { cancelAnimationFrame(g.frame); glides.delete(lens) }
    put(lens, want)
    layout(lens)
    return
  }
  if (g) { g.want = want; return }
  g = { want, at: lens.scrollTop, frame: 0 }
  glides.set(lens, g)
  const step = () => {
    g.at += (g.want - g.at) * 0.3
    if (Math.abs(g.want - g.at) < 0.6) g.at = g.want
    put(lens, g.at)
    layout(lens)
    if (g.at === g.want || !lens.isConnected) { glides.delete(lens); return }
    g.frame = requestAnimationFrame(step)
  }
  g.frame = requestAnimationFrame(step)
}
const center = (el, now = false) => {
  const lens = lensOf(el)
  if (!lens) { el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); return }
  const table = tableOf(lens)
  const i = table.els.indexOf(el.closest(DRUMMED) || el)
  if (i >= 0) { glideTo(lens, table.mids[i] - focusOf(lens), now); return }
  // A stop in a list that is no row of it (a key standing among the rows): brought to the line
  // by its own middle.
  if (!el.offsetParent) return
  const home = lens.offsetParent
  let y = el.offsetHeight / 2 - lens.offsetTop
  for (let at = el; at && at !== home; at = at.offsetParent) y += at.offsetTop
  glideTo(lens, y - focusOf(lens), now)
}

// --- what the wheel is on ----------------------------------------------------------------------
let handTime = 0
function set(el, { scroll = true, now = false, byHand = false } = {}) {
  if (byHand) { auto = false; handTime = performance.now() }
  if (el === current) { if (el && scroll) center(el, now); return }
  if (byHand) placed += 1
  const left = current
  current?.removeAttribute('data-c3-focus')
  current = el
  // On something that is no row of the list (the place in a song, a key at the left): the row
  // on the line is then not what the wheel is on, and is not drawn as if it were.
  const lens = lensOf(el)
  root?.toggleAttribute('data-c3-off', Boolean(el && !(lens && tableOf(lens).els.includes(el.closest(DRUMMED) || el))))
  if (grabbed && grabbed !== el) release()
  if (el) {
    el.setAttribute('data-c3-focus', '')
    // How many rows of its list have gone by under the hand, for a picture that moves with them (motion.js).
    if (byHand && lens && left) {
      const [from, to] = [left, el].map((stop) => tableOf(lens).els.indexOf(stop.closest(DRUMMED) || stop))
      if (from >= 0 && to >= 0 && to !== from) window.dispatchEvent(new CustomEvent('sonora:c3rows', { detail: to - from }))
    }
    if (scroll) center(el, now)
    // How far down its page, for when the page is come back to.
    const where = scope()
    const trail = where && trails.get(where)
    if (trail) { const i = stopsOf(where).filter(isRow).indexOf(el); if (i >= 0) { const here = trail[trail.length - 1]; here.at = i; here.name = nameOf(el); if (byHand) delete here.went } }
  }
  tell()
}

// The row a press brought choices up from, for the page of them to show what they are for
// (index.jsx's Preview). One of the choices pressed is not such a row.
let opener = null
export const openerRow = () => opener

// The row just pressed, wherever down its list it was: if the page is left for another now,
// that row is the one it is come back to on.
function pressed(row) {
  if (isRow(row) && !row.closest('[data-c3-from]')) opener = row
  const where = scope()
  const trail = where && trails.get(where)
  if (!trail || !isRow(row)) return
  const i = stopsOf(where).filter(isRow).indexOf(row)
  if (i >= 0) trail[trail.length - 1].went = { i, name: nameOf(row), when: performance.now() }
}
const WENT_MS = 4000
// A row is known again by what it says, and by how far down it was where two say the same or
// what it says has changed (a clock, a setting's answer). A list that is fetched arrives in
// pieces, so the count alone would land on whatever stood there for the moment.
const nameOf = (el) => (el.textContent || '').trim().slice(0, 80)
function rowAgain(rows, mark) {
  if (!mark) return null
  if (rows[mark.i] && nameOf(rows[mark.i]) === mark.name) return rows[mark.i]
  let best = null
  rows.forEach((el, i) => { if (nameOf(el) === mark.name && (best === null || Math.abs(i - mark.i) < Math.abs(best - mark.i))) best = i })
  return best === null ? null : rows[best]
}
const AWAIT_MS = 1200
// A list put back on the row it was left on is held there for a moment: as its rows are drawn
// again the browser moves the list by itself, and its word of that reads as a hand's scrolling,
// which took the wheel to whatever row was then on the line. A hand on the list ends the hold.
let steadyUntil = 0
const STEADY_MS = 700
const steady = () => { steadyUntil = performance.now() + STEADY_MS }

// The rooms at Home. The wheel is on the room in hand there, which the page marks: where a room's
// row is gone, or is no longer where it was left, the wheel goes to that one and not to
// whichever row now stands in its place.
const ROOM = '.c3-home-row'
const inHand = (rows) => rows.find((el) => el.matches(`${ROOM}[data-autofocus]`)) || null

function first(stops) {
  // The first row, unless the page marks another as where to begin (the answer in force, in a
  // list of answers; the room in hand; the song that plays).
  return stops.find((el) => el.matches('[data-autofocus]')) || stops.find((el) => isRow(el) && !el.matches(':disabled, [aria-disabled="true"]')) || stops.find(isRow) || null
}

// Looked over again whenever the screen changes: a new window on top, a list arriving, the stop
// the wheel was on taken away.
// A screen that turns its pages without a window opening (Settings) names each page, and a page
// arrived at is begun at its first row; a page gone back to, where it was left. React keeps the
// rows of one page for the next, so without this the wheel stayed as many rows down the new
// page as it had been down the old. The screen names what it shows as well (Now Playing, Music,
// Home), each page of it adding its own name, so one of those gone back to is begun where it
// was left in the same way.
// A page gone back to whose rows have not all arrived yet (a list that is fetched) waits here
// for the row it was left on.
const trails = new WeakMap()
let awaited = null
let checking = false
function check() {
  checking = false
  if (!root) return
  const where = scope()
  const stops = stopsOf(where)
  const page = [where?.getAttribute?.('data-c3-page'), where?.querySelector?.('[data-c3-page]')?.getAttribute('data-c3-page')].filter(Boolean).join('/')
  let trail = where ? trails.get(where) : null
  if (where && !trail) { trail = [{ page, at: 0 }]; trails.set(where, trail) }
  if (trail && page !== trail[trail.length - 1].page) {
    const back = trail.length > 1 && trail[trail.length - 2].page === page
    if (back) trail.pop()
    else if (!page) trail.splice(0, trail.length, { page, at: 0 })
    else {
      const left = trail[trail.length - 1]
      if (left.went && performance.now() - left.went.when > WENT_MS) delete left.went
      trail.push({ page, at: 0 })
      if (trail.length > 24) trail.shift()
    }
    if (lastScope && lastScope !== where && current) kept.set(lastScope, current)
    lastScope = where
    for (const lens of where.querySelectorAll(LENS)) { tables.delete(lens); layout(lens) }
    const rows = stops.filter(isRow)
    const here = trail[trail.length - 1]
    const mark = back ? here.went || { i: here.at, name: here.name ?? '' } : null
    delete here.went
    let to = rowAgain(rows, mark)
    if (mark && (!to || to.matches(ROOM))) to = inHand(rows) || to
    awaited = back && !to ? { where, page, mark, since: performance.now() } : null
    if (awaited) setTimeout(recheck, AWAIT_MS + 60)
    if (to) steady()
    auto = !to
    current?.removeAttribute('data-c3-focus')
    current = null
    set(to || first(stops) || stops[0] || null, { now: true })
    return
  }
  if (where !== lastScope) {
    if (lastScope && current) kept.set(lastScope, current)
    lastScope = where
    // Come back to from a window a row of it opened: that row, wherever down the list it was
    // pressed, else the one the wheel was left on.
    const here = trails.get(where)?.at(-1)
    const from = here?.went ? rowAgain(stops.filter(isRow), here.went) : null
    if (here) delete here.went
    const back = from || kept.get(where)
    if (from) steady()
    auto = !(back && stops.includes(back))
    for (const lens of where.querySelectorAll(LENS)) { tables.delete(lens); layout(lens) }
    if (where.matches?.(LENS)) { tables.delete(where); layout(where) }
    set(auto ? first(stops) || stops[0] || null : back, { now: true })
    return
  }
  for (const lens of root.querySelectorAll(LENS)) if (seen(lens)) reread(lens)
  if (awaited) {
    if (awaited.where !== where || awaited.page !== page || !auto) awaited = null
    else {
      const rows = stops.filter(isRow)
      const late = performance.now() - awaited.since > AWAIT_MS
      const to = rowAgain(rows, awaited.mark) || (late && rows.length ? rows[Math.min(rows.length - 1, awaited.mark.i)] : null)
      if (to || late) awaited = null
      if (to) { auto = false; steady(); set(to, { now: true }); return }
    }
  }
  if (current && stops.includes(current) && !(auto && !isRow(current) && first(stops))) { if (auto) center(current, true); return }
  // A row the wheel was put on that is gone (one pressed and drawn anew as its opposite, one
  // taken out of the list): the wheel stays as far down the list as it was, and does not go
  // back to the top.
  const rows = stops.filter(isRow)
  const gone = !auto && current && !current.isConnected && isRow(current)
  const room = gone && current.matches(ROOM) ? inHand(rows) : null
  const stay = room || (gone && trail && rows.length ? rows[Math.min(rows.length - 1, trail[trail.length - 1].at)] : null)
  set(stay || first(stops) || stops[0] || null, { now: !room })
  auto = !stay
}
/** Draws the list `el` is in round its drum again, after rows in it changed size (opening or
 *  closing under a switch). */
export function redraw(el) {
  const lens = lensOf(el)
  if (!lens) return
  tables.delete(lens)
  layout(lens)
}
const recheck = () => { if (!checking) { checking = true; queueMicrotask(check) } }

// A long list in letter order hands the wheel over to its letters when the wheel is spun fast:
// a notch is then a letter, not a row, and once the wheel rests (or its key is pressed) the list
// goes to the letter it stopped on. The list says it can (`onFastTurn`) while it is shown.
const FAST_NOTCHES = 7
const FAST_MS = 500
const LETTER_REST_MS = 650
let fast = null
let spun = []
let lettering = false
let letterRest = 0
/** Lets the list `handler.el` take fast turns as letters: `start()` as they begin, `step(n)` a
 *  notch at a time and saying whether the letter changed, `done()` when the wheel rests. Returns
 *  what takes it back. */
export function onFastTurn(handler) {
  fast = handler
  return () => { if (fast === handler) { fast = null; clearTimeout(letterRest); lettering = false; spun = [] } }
}
// 'moved' or 'still' when the turn went to the letters, false when it is for the rows.
function letters(n) {
  if (!fast || !fast.el?.isConnected || !scope()?.contains(fast.el)) return false
  const now = performance.now()
  const way = Math.sign(n)
  spun = spun.filter(([at, w]) => now - at < FAST_MS && w === way)
  for (let i = 0; i < Math.abs(n); i += 1) spun.push([now, way])
  if (!lettering && spun.length < FAST_NOTCHES) return false
  const began = !lettering
  if (began) { lettering = true; fast.start?.() }
  const changed = fast.step(n)
  clearTimeout(letterRest)
  letterRest = setTimeout(endLetters, LETTER_REST_MS)
  return began || changed ? 'moved' : 'still'
}
function endLetters() {
  clearTimeout(letterRest)
  if (!lettering) return false
  lettering = false
  spun = []
  fast?.done()
  return true
}

/** Walks the wheel `n` stops (positive is clockwise, down a list). It ticks for what it moved and
 *  is silent where there was nothing to move: past either end of a list, a slider, or a page of
 *  words, and on a page the wheel does nothing on. */
export function turn(n) {
  if (!n || !root) return
  handTime = performance.now()
  // A style in motion stirs when the wheel turns (motion.js).
  window.dispatchEvent(new CustomEvent('sonora:c3turn', { detail: n }))
  if (moves(n)) detentSound()
}

/** Turns the wheel to `el`, however many stops away that is, as a hand would. Returns whether it
 *  turned: it does not where it is on `el` already. */
export function turnTo(el) {
  const stops = stopsOf(scope())
  const to = stops.indexOf(el)
  if (to < 0 || el === current) return false
  turn(to - stops.indexOf(current))
  return true
}

// What a turn of the wheel does, and whether it did anything.
function moves(n) {
  if (veiled()) { veil.lift(); return true }
  if (grabbed) return nudge(grabbed, n)
  const direct = current?.isConnected && current.closest(ADJUST) ? rangeOf(current) : null
  if (direct) return nudge(direct, n)
  const letter = letters(n)
  if (letter) return letter === 'moved'
  const where = scope()
  const stops = stopsOf(where)
  if (!stops.length) {
    // Nothing to stop on: a page of words is rolled by.
    return rollBy(where?.querySelector('.c3-scroll') || where, n * 70)
  }
  const at = stops.indexOf(current)
  const next = stops[Math.max(0, Math.min(stops.length - 1, (at < 0 ? (n > 0 ? -1 : stops.length) : at) + n))]
  if (next === current) return false
  set(next, { byHand: true })
  return true
}

// Where a page of words is on its way to: it glides there, so where it is now does not say
// whether it has further to go.
const GLIDE_MS = 600
let gliding = { pane: null, to: 0, at: 0 }
function rollBy(pane, by) {
  if (!pane?.scrollTo) return false
  const now = performance.now()
  const from = gliding.pane === pane && now - gliding.at < GLIDE_MS ? gliding.to : pane.scrollTop
  const to = Math.max(0, Math.min(pane.scrollHeight - pane.clientHeight, from + by))
  if (Math.abs(to - from) < 1) return false
  gliding = { pane, to, at: now }
  pane.scrollTo({ top: to, behavior: 'smooth' })
  return true
}

/** The mouse's own wheel and the arrow keys, which say up or down themselves: down a list is
 *  down, and on a slider up is more (a song is jogged on by rolling up, back by rolling down). */
export function roll(n) { turn(onSlider() ? -n : n) }

// Pressed as a finger presses: the press that some keys act on (a stepper steps as it goes
// down), and the click the rest do.
function press(el) {
  const target = el.matches(PRESSABLE) ? el : (el.querySelector(PRESSABLE) || el)
  const opts = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true }
  try { target.dispatchEvent(new PointerEvent('pointerdown', opts)); target.dispatchEvent(new PointerEvent('pointerup', opts)) } catch { /* no PointerEvent */ }
  if (target.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="range"])')) { target.focus(); return }
  target.click()
}

// How long the wheel must be still for a slider it was turning to count as let go.
const SETTLE_MS = 280
const settling = new WeakMap()
// A row may stand for a slider drawn somewhere else (the place in the song, at the left of Now
// Playing): it names it, and the wheel then turns that slider while the row is held.
const rangeOf = (el) => {
  if (el?.dataset?.c3Range) { const far = root?.querySelector(el.dataset.c3Range); return far && !far.disabled ? far : null }
  return el?.matches?.('input[type="range"]') ? el : el?.querySelector?.('input[type="range"]:not(:disabled)') || null
}
let heldMark = null
function release() {
  if (!grabbed) return
  const el = grabbed
  grabbed = null
  heldMark?.removeAttribute('data-c3-held')
  heldMark = null
  el.closest('[data-c3-focus], .c3-bar')?.removeAttribute('data-c3-held')
  try { el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })) } catch { /* no PointerEvent */ }
  tell()
}
/** Moves a slider `n` steps. Returns whether it moved: it does not past either end. */
function nudge(input, n) {
  const min = Number(input.min || 0)
  const max = Number(input.max || 100)
  const step = Number(input.dataset.wheelStep) || Math.max(Number(input.step) || 1, (max - min) / 50)
  const next = Math.max(min, Math.min(max, Number(input.value) + n * step))
  if (next === Number(input.value)) return false
  // Set as the browser sets it, so the page hears of it.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(next))
  input.dispatchEvent(new Event('input', { bubbles: true }))
  // The moment the wheel stops, what it has been turned to takes effect, as a finger lifting off
  // the slider would make it: a place in a song is played from there and then (it is only sent
  // when the slider is let go), with no press of the key to say so. A slider that is held stays
  // held, to be turned again.
  clearTimeout(settling.get(input))
  settling.set(input, setTimeout(() => { try { input.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })) } catch { /* no PointerEvent */ } }, SETTLE_MS))
  return true
}

function hold(el, range) {
  grabbed = range
  heldMark = el.matches('input') ? el.closest('.c3-bar') || el : el
  heldMark.setAttribute('data-c3-held', '')
  tell()
}

/** The key in the wheel's middle. Returns whether there was anything to press. */
export function ok() {
  if (veiled()) { veil.lift(); return true }
  if (grabbed) { release(); return true }
  if (endLetters()) return true
  if (!current || !current.isConnected) return false
  // On a page of sliders, the key goes on from one to the next; on anything else there (Done
  // under a picker's columns) it presses it.
  if (current.closest(ADJUST) && rangeOf(current)) {
    const stops = stopsOf(scope()).filter((el) => el.closest(ADJUST))
    const next = stops[(stops.indexOf(current) + 1) % stops.length]
    if (next && next !== current) set(next, { byHand: true })
    return true
  }
  const range = rangeOf(current)
  // A row that is a slider and nothing else is taken hold of.
  if (range && (current.dataset.c3Range || !(current.matches(PRESSABLE) && !current.matches('input')))) {
    hold(current, range)
    return true
  }
  press(current)
  return true
}

/** Whether the wheel is turning a slider now (one it holds, or the one it is on on a page of
 *  sliders) and not walking a list: to the right is always more there, whichever way round the
 *  wheel has been set to go down a list. */
/** The slider of the row the wheel is on, moved `n` steps without being taken hold of: for the
 *  case's own keys (the volume keys, on the page of every room's volume). Returns whether the
 *  row had one. */
export function nudgeRow(n) {
  const range = current?.isConnected ? rangeOf(current) : null
  if (!range) return false
  nudge(range, n)
  return true
}

export const onSlider = () => Boolean(grabbed || (current?.isConnected && current.closest(ADJUST) && rangeOf(current)))

/** Lets go of a slider held by the wheel. Returns whether one was held (Back then does no more). */
export function letGo() {
  if (!grabbed) return false
  release()
  return true
}

// --- the screen --------------------------------------------------------------------------------
/** Watches the controller's screen. Returns what stops it. */
export function attachFocus(el) {
  root = el
  lastScope = null
  const observer = new MutationObserver(recheck)
  observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'data-shown', 'aria-disabled', 'data-selected', 'aria-checked'] })
  const settle = new WeakMap()
  const onScroll = (event) => {
    const lens = event.target
    if (!(lens instanceof Element) || !lens.matches(LENS)) return
    if (Math.abs(lens.scrollTop - (owns.get(lens) ?? -1e9)) < 1.5) { if (!glides.has(lens)) layout(lens); return }
    if (performance.now() - sizedAt < 600 || performance.now() < steadyUntil) { again(); return }
    // A hand on it takes it from the wheel.
    const g = glides.get(lens)
    if (g) { cancelAnimationFrame(g.frame); glides.delete(lens) }
    const at = layout(lens)
    // Scrolled by hand: the wheel is now on whatever is on the line, and when the list stops
    // moving it is brought to rest there.
    const table = tableOf(lens)
    const on = at >= 0 && scope()?.contains(lens) ? table.els[at] : null
    const stop = on && stopsOf(scope()).find((s) => s === on || on.contains(s))
    if (stop && !(current && on.contains(current))) set(stop, { scroll: false, byHand: true })
    clearTimeout(settle.get(lens))
    settle.set(lens, setTimeout(() => { const t = tableOf(lens); const i = nearestRow(t, lens.scrollTop + focusOf(lens)); if (i >= 0) glideTo(lens, t.mids[i] - focusOf(lens)) }, 110))
  }
  el.addEventListener('scroll', onScroll, true)
  // The case drawn at another size: the browser keeps a list where it was in the window's own
  // pixels, which is another place in the list's (Firefox, a change of zoom), and its word of
  // that reads as a hand's scrolling. Each list is put back on the row it was resting on, and
  // drawn round its drum again; scrolling in the moments after is the browser's, and is undone.
  let resized = 0
  let sizedAt = -1e9
  const again = () => {
    for (const lens of el.querySelectorAll(LENS)) {
      if (glides.has(lens)) continue
      clearTimeout(settle.get(lens))
      const held = rests.get(lens)
      tables.delete(lens)
      lifts.delete(lens)
      const table = tableOf(lens)
      const on = lens.querySelector('[data-c3-focus]')
      let i = on ? table.els.findIndex((row) => row === on || row.contains(on)) : -1
      if (i < 0 && held && table.els.includes(held)) i = table.els.indexOf(held)
      if (i >= 0) { rests.set(lens, table.els[i]); put(lens, Math.max(0, table.mids[i] - focusOf(lens))) }
      layout(lens)
    }
  }
  const rests = new WeakMap()
  const onZoom = () => {
    if (performance.now() - sizedAt > 600) for (const lens of el.querySelectorAll(LENS)) { const t = tableOf(lens); const k = nearestRow(t, (owns.get(lens) ?? lens.scrollTop) + focusOf(lens)); if (k >= 0) rests.set(lens, t.els[k]) }
    sizedAt = performance.now()
    again(); cancelAnimationFrame(resized); resized = requestAnimationFrame(again)
  }
  window.addEventListener(ZOOM_EVENT, onZoom)
  // The mouse's own wheel anywhere on the screen turns the list a row to a notch, as the
  // controller's does (a page of words is left to scroll by itself).
  const count = wheelCounter((steps) => roll(steps))
  const onWheel = (event) => {
    steadyUntil = 0
    const on = event.target instanceof Element ? event.target : null
    // Over a slider too: left to the browser, the mouse's wheel moved the slider under it while
    // the list was only being rolled past.
    if (!on || event.ctrlKey || on.closest('.c3-scroll')) return
    event.preventDefault()
    count(event)
  }
  el.addEventListener('wheel', onWheel, { passive: false })
  // Turned a quarter (an upright phone), a finger drawn down the list as the controller is held
  // moves across the window, which the browser will not scroll the list by: it is scrolled here.
  let drag = null
  const down = (event) => {
    steadyUntil = 0
    if (!isTurned() || event.pointerType === 'mouse') return
    const lens = event.target instanceof Element ? event.target.closest(LENS) : null
    if (lens) drag = { lens, x: event.clientX, top: lens.scrollTop, moved: false, v: 0, at: performance.now() }
  }
  const move = (event) => {
    if (!drag) return
    const by = (drag.x - event.clientX) / scaleNow()
    if (!drag.moved && Math.abs(by) < 6) return
    drag.moved = true
    const now = performance.now()
    const top = drag.top - by
    drag.v = (top - drag.lens.scrollTop) / Math.max(1, now - drag.at)
    drag.at = now
    drag.lens.scrollTop = top
  }
  const up = () => {
    if (!drag) return
    const d = drag
    drag = null
    if (!d.moved) return
    // Let go moving, it runs on a little.
    const t = tableOf(d.lens)
    const i = nearestRow(t, d.lens.scrollTop + d.v * 180 + focusOf(d.lens))
    if (i >= 0) glideTo(d.lens, t.mids[i] - focusOf(d.lens))
    const drop = (e) => { e.stopPropagation(); e.preventDefault() }
    el.addEventListener('click', drop, { capture: true, once: true })
    setTimeout(() => el.removeEventListener('click', drop, { capture: true }), 80)
  }
  el.addEventListener('pointerdown', down, true)
  el.addEventListener('pointermove', move, true)
  el.addEventListener('pointerup', up, true)
  el.addEventListener('pointercancel', up, true)
  // A stop touched or clicked is where the wheel now is (a row of a list only where it is on the
  // line). One the wheel passes over (data-c3-skip:
  // a picker's arrows, the ratings at the left of Now Playing) gives way to the stop it sits in,
  // and where there is none the wheel stays where it was.
  const touched = (event) => {
    let stop = event.target instanceof Element ? event.target.closest(STOPS) : null
    while (stop && stop.closest('[data-c3-skip]')) stop = stop.parentElement?.closest(STOPS) || null
    if (!stop || !scope()?.contains(stop)) return
    const outer = stop.closest(ROWS) || stop
    // A row of a list clicked away from the line does what it does, and the wheel stays on the
    // row on the line: that row is the one marked, and the next turn goes on from it.
    const drummed = outer.closest(DRUMMED) || outer
    if (lensOf(outer) && drummed.matches(DRUMMED) && !drummed.hasAttribute('data-near')) { pressed(outer); return }
    if (outer !== current) set(outer, { scroll: false, byHand: true })
    pressed(outer)
    // A row that is a slider answers a touch as it answers the wheel's key: the first takes hold
    // of it, and only then does the slider move under a finger; a touch on the row beside the
    // slider lets go again.
    const range = !outer.dataset.c3Range && !outer.closest(ADJUST) && !(outer.matches(PRESSABLE) && !outer.matches('input')) ? rangeOf(outer) : null
    if (range && !event.target.closest('button')) {
      if (grabbed !== range) { if (grabbed) release(); hold(outer, range) }
      else if (event.target !== range) release()
    }
  }
  el.addEventListener('click', touched, true)
  recheck()
  return () => {
    observer.disconnect()
    el.removeEventListener('scroll', onScroll, true)
    window.removeEventListener(ZOOM_EVENT, onZoom)
    cancelAnimationFrame(resized)
    el.removeEventListener('wheel', onWheel)
    el.removeEventListener('pointerdown', down, true)
    el.removeEventListener('pointermove', move, true)
    el.removeEventListener('pointerup', up, true)
    el.removeEventListener('pointercancel', up, true)
    el.removeEventListener('click', touched, true)
    current?.removeAttribute('data-c3-focus')
    root = null; current = null; grabbed = null; lastScope = null; veil = null
  }
}

/**
 * Counts a mouse's wheel (or a stroke on a trackpad) in rows: returns what to hand each wheel
 * event to, which calls `onSteps` with how many rows it was worth, positive down the list.
 *
 * A wheel with detents is a row to a notch, however far the browser says a notch scrolls: that
 * distance is the reader's own setting, and counted out in pixels it came to a row and a bit, so
 * every few notches skipped a row. A notch is known by its size: counted in lines (Firefox,
 * which says so only to a page that asks for the mode before the distance), or a whole stride of
 * pixels at once (Chromium), or the browser's own count of notches beside a small distance
 * (wheelDelta, 120 to a notch: a mouse on a Mac, whose slow notches are a few pixels). Anything
 * finer is a trackpad, or a wheel with no detents: a row for each row's height it travels, and a
 * stroke too short for that is still worth one row once it has stopped.
 */
const ROW = 56
export function wheelCounter(onSteps) {
  let carry = 0
  let last = 0
  let stepped = false
  let lone = 0
  return (event) => {
    const mode = event.deltaMode
    const by = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX
    if (!by) return
    const now = performance.now()
    // What was left over from an earlier turn is not owed to this one.
    if (now - last > 180) { carry = 0; stepped = false }
    last = now
    clearTimeout(lone)
    const way = Math.sign(by)
    const size = Math.abs(by)
    const notches = Math.abs(event.wheelDeltaY || event.wheelDelta || 0)
    const notch = mode !== 0 ? size >= 1 : size >= 40 || (notches >= 120 && notches % 120 === 0)
    if (notch) { carry = 0; stepped = true; onSteps(way); return }
    // In lines, three to a notch; in pixels, a row's height to a row.
    carry += by
    const per = mode !== 0 ? 3 : ROW
    const steps = Math.trunc(carry / per)
    if (steps) { carry -= steps * per; stepped = true; onSteps(steps); return }
    if (!stepped) lone = setTimeout(() => { if (!stepped) { carry = 0; stepped = true; onSteps(way) } }, 90)
  }
}

/** Puts the wheel on `el` and brings it to the line, as the page's own doing and not a hand's:
 *  for a list that follows something (the words of a song, the line being sung). */
export function focusOn(el) {
  if (el?.isConnected && scope()?.contains(el)) set(el)
}

/** When a hand last moved the wheel or a list (as performance.now() counts), for a list that
 *  follows something to leave it where it was put for a while. */
export const handAt = () => handTime

/** Asks for the screen to be looked over again (a list that changed without the page changing). */
export const refocus = recheck

/** What the wheel is on, for whatever shows it: the element, whether a slider is held, and how
 *  many times a hand has put the wheel somewhere (the same number: it was not a hand). */
export function useFocus() {
  useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => version, () => 0)
  return { el: current, held: Boolean(grabbed), placed }
}
