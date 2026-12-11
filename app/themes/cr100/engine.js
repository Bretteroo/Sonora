import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { click } from './sound.js'

// How a key press reaches the screen. The controller had no touch screen: thirteen keys and a
// wheel, and every screen said what each did while it was up. Screens sat in levels, as in the
// original: 1 the Rooms menu, 2 the music panel, 3 to 5 the panels that slide over it, 8 the
// clock, 9 to 15 pop-ups, 16 the volume panel, 17 and up the few boxes that go over everything.
// A press is offered to the highest level first and falls through the levels until one takes
// it, except OK and Back, which stop at the first screen whether it uses them or not.
//
// Keys: 'ok', 'back', 'soft1', 'soft2', 'soft3', 'rooms', 'music', 'play', 'next', 'prev',
// 'volup', 'voldown', 'mute', and 'wheel'. A handler gets (key, phase): phase is 'down', 'repeat'
// (a held key, every tenth of a second after the first four tenths), or 'up'; for the wheel it is
// the number of steps, positive clockwise (down a list). It returns true when it took the press.

const handlers = []
const listeners = new Set()
let seq = 0
let version = 0
const tell = () => { version += 1; listeners.forEach((fn) => fn()) }

/** Registers a screen's key handler at a level while it is mounted (and `active`).
 *  `soft` is its three soft-key labels (a screen that names none leaves the ones under it);
 *  `gray` marks the gray bar of full-screen boxes; `wheel` is how the wheel should step for it:
 *  { list: true, length } for a list (finer steps, and a run-up on long lists), else coarse. */
export function useKeys(level, handler, { soft = null, gray = false, wheel = null, active = true, hideSoft = false } = {}) {
  const entry = useRef(null)
  if (!entry.current) entry.current = { level, seq: 0, run: null, soft: null, gray: false, wheel: null, hideSoft: false }
  const e = entry.current
  e.level = level
  e.run = handler
  const softKey = soft ? soft.map((s) => s || '').join('\u0001') : null
  const changed = e.softKey !== softKey || e.gray !== gray || e.hideSoft !== hideSoft
  e.soft = soft; e.softKey = softKey; e.gray = gray; e.wheel = wheel; e.hideSoft = hideSoft
  useEffect(() => {
    if (!active) return undefined
    seq += 1; e.seq = seq
    handlers.push(e)
    tell()
    return () => { const at = handlers.indexOf(e); if (at >= 0) handlers.splice(at, 1); tell() }
  }, [active]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (changed) tell() })
}

// The soft-key names hidden for a move that takes no keys of its own.
let hides = 0
export function useHideSoft(active) {
  // Before any screen's own keys are registered, so the old names are the ones that fade.
  useLayoutEffect(() => {
    if (!active) return undefined
    hides += 1; tell()
    return () => { hides -= 1; tell() }
  }, [active])
}

const ordered = () => [...handlers].sort((a, b) => b.level - a.level || b.seq - a.seq)

let asleep = null
/** The shell's say on a press before any screen: waking a dark screen swallows the press. */
export function setGate(fn) { asleep = fn }

// The screen drew twelve frames a second, so however fast the wheel turns, what it moves is seen
// to move at most that often: steps that come within a frame of the last are added up and sent
// together when the frame is due.
const FRAME = 1000 / 12
let lastWheel = 0
let owed = 0
let wheelTimer = null
function wheel(steps) {
  const now = Date.now()
  if (!wheelTimer && now - lastWheel >= FRAME) { lastWheel = now; return dispatch('wheel', steps) }
  // What is owed is held to the driver's limit: one row, or on a long list its top speed.
  const mode = wheelMode()
  const most = mode?.list && (mode.length || 0) > 30 ? Math.max(8, Math.min(350, Math.floor(mode.length / (mode.length > 5000 ? 45 : 30)))) : 1
  owed = Math.max(-most, Math.min(most, owed + steps))
  if (!wheelTimer) {
    wheelTimer = setTimeout(() => {
      wheelTimer = null
      const sum = owed
      owed = 0
      lastWheel = Date.now()
      if (sum) dispatch('wheel', sum)
    }, Math.max(1, FRAME - (now - lastWheel)))
  }
  return true
}

// The keys the controller's driver followed while held: with one of them down it reported no
// other key until that one was let go.
const HOLDS = new Set(['volup', 'voldown', 'prev', 'next', 'mute'])
let holding = ''
if (typeof window !== 'undefined') window.addEventListener('blur', () => { holding = '' })

export function press(key, phase = 'down') {
  if (key === 'wheel') return wheel(phase)
  if (holding && key !== holding) return true
  if (HOLDS.has(key)) holding = phase === 'up' ? '' : key
  return dispatch(key, phase)
}

function dispatch(key, phase) {
  if (asleep && asleep(key, phase)) return true
  // Every key down and every repeat of a held key clicks; the wheel clicks only when it moved
  // something, which the screen that moved says itself.
  if (key !== 'wheel' && (phase === 'down' || phase === 'repeat')) click()
  for (const entry of ordered()) {
    let took = false
    try { took = entry.run?.(key, phase) === true } catch (exc) { console.error(exc) }
    if (took) return true
    if (key === 'ok' || key === 'back') return false
  }
  return false
}

/** How the wheel should step for the screen on top. */
export function wheelMode() {
  // The screen on top says: a list (Browse, the Queue, the long pickers, About) or not.
  return ordered()[0]?.wheel || null
}

function snapshot() {
  const list = ordered()
  const top = list.find((entry) => entry.soft)
  const hidden = hides > 0 || list.some((entry) => entry.hideSoft)
  return { labels: top?.soft || ['', '', ''], gray: Boolean(top?.gray), hidden, top: list[0]?.level || 0 }
}
let cached = { version: -1, value: null }
function read() {
  if (cached.version !== version) cached = { version, value: snapshot() }
  return cached.value
}
const EMPTY = { labels: ['', '', ''], gray: false, hidden: false, top: 0 }
/** What the soft-key bar shows now. */
export function useSoftKeys() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, read, () => EMPTY)
}
