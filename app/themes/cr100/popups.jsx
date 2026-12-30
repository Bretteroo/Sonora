import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useKeys } from './engine.js'
import { click } from './sound.js'

// The controller's boxes: everything that comes up over a screen and goes away again. Each is
// opened by a call that answers with a promise, settled when the box closes: a menu with the row
// chosen (or null for Back), the keyboard with the text, and so on. They stack in the order
// opened, each a level above the last, so the newest takes the keys.

let boxes = []
let nextId = 1
const listeners = new Set()
const tell = () => listeners.forEach((fn) => fn())

function open(render, { top = false } = {}) {
  const id = nextId
  nextId += 1
  const close = () => { const before = boxes.length; boxes = boxes.filter((b) => b.id !== id); if (boxes.length !== before) tell() }
  boxes = [...boxes, { id, top, render, close }]
  tell()
  return close
}
/** Closes every box, as going to another screen did. Each settles as if Back were pressed. */
export function closeAllPopups() {
  const all = boxes
  boxes = []
  for (const b of all) b.cancel?.()
  if (all.length) tell()
}
export function popupCount() { return boxes.length }

function ask(Component, props, options) {
  return new Promise((resolve) => {
    let settled = false
    let close = () => {}
    const done = (value) => { if (settled) return; settled = true; close(); resolve(value) }
    close = open((level) => <Component {...props} level={level} done={done} />, options)
    const mine = boxes[boxes.length - 1]
    if (mine) mine.cancel = () => { if (!settled) { settled = true; resolve(null) } }
  })
}

export function PopupHost() {
  const list = useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => boxes, () => boxes)
  let ordinary = 0
  let topmost = 0
  return list.map((b) => {
    const level = b.top ? 17 + Math.min(3, topmost++) : 9 + Math.min(6, ordinary++)
    return <React.Fragment key={b.id}>{b.render(level)}</React.Fragment>
  })
}

// --- pieces ---------------------------------------------------------------------------------

/** Centers a box on the 320 by 240 screen on whole pixels, rounding down as the controller does,
 *  and keeps it there as it changes size. */
export function useScreenCenter() {
  const watch = useRef(null)
  return useCallback((el) => {
    watch.current?.disconnect()
    watch.current = null
    if (!el) return
    const place = () => {
      el.style.left = `${Math.floor((320 - el.offsetWidth) / 2)}px`
      el.style.top = `${Math.floor((240 - el.offsetHeight) / 2)}px`
    }
    place()
    watch.current = new ResizeObserver(place)
    watch.current.observe(el)
  }, [])
}

/** The gray box with its white edge, sized to what is in it and centered on the screen, or
 *  filling the screen. */
function Frame({ full = false, className = '', style, children }) {
  const ref = useScreenCenter()
  return (
    <div className={`c1-pop-layer${full ? ' c1-full' : ''}`}>
      <div ref={full ? undefined : ref} className={`c1-pop ${className}`} style={style}>{children}</div>
    </div>
  )
}

/** The gray soft-key bar the full-screen boxes carry in place of the blue one. */
export function GrayKeys({ labels }) {
  return (
    <div className="c1-softbar c1-softbar-gray">
      {labels.map((label, i) => <span key={i} className="c1-soft-label">{label || ''}</span>)}
    </div>
  )
}

/** A scroll bar: a dark track with a pale thumb whose length is the share of the rows in view. */
export function ScrollBar({ total, visible, top, style, className = '' }) {
  if (total <= visible) return null
  const size = Math.max(0.08, visible / total)
  const at = (top / (total - visible)) * (1 - size)
  return (
    <div className={`c1-scroll ${className}`} style={style} aria-hidden="true">
      {/* The handle keeps four pixels clear of each end of its track, as the controller's did. */}
      <span className="c1-scroll-thumb" style={{ top: `calc(4px + ${at} * (100% - 8px))`, height: `calc(${size} * (100% - 8px))` }} />
    </div>
  )
}

/** Keeps a selected row inside a window of `visible` rows; returns the window's first row. */
export function windowFor(selected, top, visible, total) {
  let next = top
  if (selected < next) next = selected
  if (selected > next + visible - 1) next = selected - visible + 1
  return Math.max(0, Math.min(next, Math.max(0, total - visible)))
}
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

function useTimeout(ms, fn) {
  const latest = useRef(fn)
  latest.current = fn
  const [bump, setBump] = useState(0)
  useEffect(() => {
    if (!ms) return undefined
    const timer = setTimeout(() => latest.current(), ms)
    return () => clearTimeout(timer)
  }, [ms, bump])
  return () => setBump((v) => v + 1)
}

// --- message --------------------------------------------------------------------------------

function MsgBox({ text, ms, dismissOnKey, level, done }) {
  useTimeout(ms, () => done(null))
  useKeys(level, (key, phase) => {
    if (phase !== 'down' && key !== 'wheel') return false
    if (!dismissOnKey) return key === 'ok' || key === 'back' ? (done(key), true) : false
    // Any key closes it, and the key then does what it would have done underneath.
    done(key)
    return key === 'ok' || key === 'back'
  })
  return <Frame className="c1-msg"><p className="c1-pop-text">{text}</p></Frame>
}
/** A plain message: five seconds unless told otherwise (0 stays), closed by any key. */
export function msg(text, { ms = 5000, dismissOnKey = true, top = false } = {}) {
  return ask(MsgBox, { text, ms, dismissOnKey }, { top })
}

// --- what went wrong --------------------------------------------------------------------------
// The firmware has one box for a room's playback error. It stays ten seconds, and in the first of
// them no key closes it. A newer error takes the place of the one it holds, and its time starts
// over. Any other key closes it and then does its own work underneath; the wheel does nothing
// while it is up. It comes and goes between one frame and the next: its clip has a single frame,
// and no script moves or fades it.
let fault = { text: '', ms: 0, least: 0 }
let faultUp = null
const faultListeners = new Set()

function FaultBox({ level, done }) {
  const now = useSyncExternalStore((fn) => { faultListeners.add(fn); return () => faultListeners.delete(fn) }, () => fault, () => fault)
  const held = useRef(true)
  useEffect(() => {
    held.current = now.least > 0
    const least = setTimeout(() => { held.current = false }, now.least)
    const out = setTimeout(() => done(null), now.ms)
    return () => { clearTimeout(least); clearTimeout(out) }
  }, [now, done])
  useKeys(level, (key, phase) => {
    if (key === 'wheel') return true
    if (phase !== 'down') return false
    // Not to be closed yet: a soft key does nothing, and any other still does its work.
    if (held.current) return key.startsWith('soft')
    done(key)
    return false
  })
  return <Frame className="c1-msg"><p className="c1-pop-text" role="alert">{now.text}</p></Frame>
}
/** Says what went wrong, in the box already up if there is one. Settles when the box is gone. */
export function sayFault(text, { ms = 10000, least = 1000 } = {}) {
  fault = { text, ms, least }
  if (faultUp) faultListeners.forEach((fn) => fn())
  else faultUp = ask(FaultBox, {}).then(() => { faultUp = null })
  return faultUp
}
// --- online update ----------------------------------------------------------------------------

/** The firmware's Sonos Update panel: full screen, a page at a time. `run` drives it with
 *  `show(page)`, which answers at once for a page that only reports, and when the page is
 *  answered for one that asks: `wait` pages take OK (Back too where `back` is set), a page with
 *  `menu` rows answers the row chosen, or null for Back. */
function UpdatePanel({ run, level, done }) {
  const [page, setPage] = useState({ kind: 'progress', header: '' })
  const [at, setAt] = useState(0)
  const answer = useRef(null)
  const live = useRef(true)
  useEffect(() => {
    const show = (next) => {
      if (!live.current) return Promise.resolve(null)
      setAt(next.initial || 0)
      setPage(next)
      if (!next.wait && !next.menu) return Promise.resolve(true)
      return new Promise((resolve) => { answer.current = resolve })
    }
    run({ show, alive: () => live.current }).finally(() => { if (live.current) done(null) })
    return () => { live.current = false; answer.current?.(null) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const reply = (value) => { const fn = answer.current; answer.current = null; fn?.(value) }
  useKeys(level, (key, phase) => {
    if (page.menu && key === 'wheel') {
      const next = clamp(at + Math.sign(phase), 0, page.menu.length - 1)
      if (next !== at) { setAt(next); click() }
      return true
    }
    if (phase !== 'down') return true
    if (page.menu) { if (key === 'ok') reply(at); else if (key === 'back') reply(null) }
    else if (page.wait) { if (key === 'ok') reply(true); else if (key === 'back' && page.back) reply(null) }
    // The panel covers the screen: nothing underneath takes a key while it is up.
    return true
  })
  const p = page
  return (
    <Frame full className="c1-update">
      <p className="c1-ou-header">{p.header}</p>
      {p.kind === 'progress' ? (
        <>
          <p className="c1-ou-prompt">{p.prompt}</p>
          <span className="c1-ou-trough" aria-hidden="true"><span className="c1-ou-bar" style={{ width: `${(p.bar || 0) * 237 / 100}px` }} /></span>
          <p className="c1-ou-sub">{p.sub}</p>
          <p className="c1-ou-caution">{p.caution}</p>
        </>
      ) : p.kind === 'confirm' ? (
        <>
          <p className="c1-ou-message">{p.message}</p>
          <ul className="c1-menu-rows c1-ou-menu" role="listbox">
            {p.menu.map((row, i) => <li key={i} role="option" aria-selected={i === at} className={i === at ? 'is-on' : ''}>{row}</li>)}
          </ul>
        </>
      ) : p.kind === 'complete' ? (
        <>
          <p className="c1-ou-done">{p.title}</p>
          <p className="c1-ou-then">{p.prompt}</p>
        </>
      ) : p.kind === 'error' ? (
        <>
          <p className="c1-ou-errtitle">{p.title}</p>
          <p className="c1-ou-errtext">{p.message}</p>
        </>
      ) : (
        <p className="c1-ou-info">{p.message}</p>
      )}
    </Frame>
  )
}
/** Opens the Sonos Update panel and runs `run` in it; settles when the panel closes. */
export function updatePanel(run) {
  return ask(UpdatePanel, { run })
}

// --- low battery ------------------------------------------------------------------------------

/** The battery card's picture: a gray cell with a red sliver of charge left at its left end. */
function LowCell() {
  return (
    <svg className="c1-lowcell" viewBox="0 0 60 25" width="60" height="25" aria-hidden="true">
      <defs>
        <linearGradient id="c1-cell-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e2e2e2" /><stop offset="1" stopColor="#a3a3a3" /></linearGradient>
        <linearGradient id="c1-cell-red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff9c80" /><stop offset="1" stopColor="#ff2d00" /></linearGradient>
        <linearGradient id="c1-cell-tip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8a8a8a" /><stop offset="1" stopColor="#e0e0e0" /></linearGradient>
      </defs>
      <rect x="50.5" y="7.5" width="6" height="9" fill="#d6d6d6" stroke="#a0a0a0" />
      <rect x="51" y="9" width="4" height="6" fill="url(#c1-cell-tip)" />
      <rect x="0.5" y="0.5" width="50" height="24" fill="url(#c1-cell-body)" stroke="#9d9d9d" />
      <rect x="1" y="1" width="7" height="23" fill="url(#c1-cell-red)" />
      <path d="M3.5 4.5V3.5H47.5V4.5" fill="none" stroke="#fff" strokeOpacity="0.6" />
      <path d="M14.5 10V16M27.5 10V16M40.5 10V16" stroke="#8c8c8c" strokeOpacity="0.35" />
    </svg>
  )
}

function BatteryCard({ header, text, hold, level, done }) {
  hold.close = () => done(null)
  useTimeout(10000, () => done(null))
  useKeys(level, (key, phase) => {
    // OK and Back close it; the soft keys do nothing while it is up; the rest go underneath.
    if (/^soft/.test(key)) return true
    if (key !== 'ok' && key !== 'back') return false
    if (phase === 'down') done(null)
    return true
  })
  return (
    <Frame className="c1-battcard">
      <LowCell />
      <p className="c1-battcard-header">{header}</p>
      <span className="c1-battcard-rule" aria-hidden="true" />
      <p className="c1-battcard-text">{text}</p>
    </Frame>
  )
}
let lowCard = null
/** The Low Battery card: ten seconds, or until OK or Back, or until the battery is charging again. */
export function lowBattery(header, text) {
  if (lowCard) return
  const hold = { close: () => {} }
  lowCard = hold
  ask(BatteryCard, { header, text, hold }, { top: true }).then(() => { if (lowCard === hold) lowCard = null })
}
export function closeLowBattery() { lowCard?.close() }

/** A message that stays while something is done, shown only if that takes a second. */
export async function busy(text, work) {
  let close = null
  const timer = setTimeout(() => { close = open((level) => <Still text={text} level={level} />) }, 1000)
  try { return await work } finally { clearTimeout(timer); close?.() }
}
function Still({ text, level }) {
  useKeys(level, () => true)
  return <Frame className="c1-msg"><p className="c1-pop-text">{text}</p></Frame>
}

// --- menus ----------------------------------------------------------------------------------

/** Centers a shrunk list under its question on a whole pixel. */
function wholePixel(el) {
  const box = el?.parentElement
  if (!box) return
  const pad = getComputedStyle(box)
  const room = box.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight)
  el.style.setProperty('margin-left', `${Math.floor((room - el.offsetWidth) / 2)}px`, 'important')
}

function MenuBox({ prompt, save, rows, initial, softKey, ms, level, done }) {
  const [at, setAt] = useState(clamp(initial, 0, rows.length - 1))
  const again = useTimeout(ms, () => done(null))
  useKeys(level, (key, phase) => {
    if (key === 'wheel') {
      const next = clamp(at + Math.sign(phase), 0, rows.length - 1)
      if (next !== at) { setAt(next); click() }
      again()
      return true
    }
    if (phase !== 'down') return key === 'ok' || key === 'back'
    if (key === 'ok') { done(at); return true }
    if (key === 'back') { done(null); return true }
    if (/^soft/.test(key)) {
      // The soft key that opened the menu takes the highlighted row; another closes the menu
      // and then does its own job on the screen underneath.
      if (softKey && key === `soft${softKey}`) { done(at); return true }
      done(null)
      return false
    }
    return false
  })
  if (save) {
    // The firmware's own Save Queue dialog: a title, the line under it, the name, then the choices.
    return (
      <Frame className="c1-menu c1-saveas">
        <p className="c1-saveas-title">{save.title}</p>
        <p className="c1-saveas-sub">{save.sub}</p>
        <p className="c1-saveas-name">{save.name}</p>
        <ul className="c1-menu-rows" role="listbox">
          {rows.map((row, i) => <li key={i} role="option" aria-selected={i === at} className={i === at ? 'is-on' : ''}>{row}</li>)}
        </ul>
      </Frame>
    )
  }
  return (
    <Frame className={`c1-menu${prompt ? ' c1-ask' : ''}`}>
      {prompt ? <p className="c1-pop-prompt">{prompt}</p> : null}
      {/* Centered on a whole pixel, as the firmware's int() places it. */}
      <ul ref={prompt ? wholePixel : undefined} className="c1-menu-rows" role="listbox">
        {rows.map((row, i) => <li key={i} role="option" aria-selected={i === at} className={i === at ? 'is-on' : ''}>{row}</li>)}
      </ul>
    </Frame>
  )
}
/** A small menu, with a question over it or without. Answers the row's index, or null.
 *  `save` ({ title, sub, name }) lays it out as the Save Queue dialog. */
export function menu({ prompt = '', save = null, rows, initial = 0, softKey = 0, ms = 0 }) {
  if (!rows.length) return Promise.resolve(null)
  return ask(MenuBox, { prompt, save, rows, initial, softKey, ms: prompt || save ? (ms || 30000) : ms })
}

function ScrollMenu({ rows, initial, softKey, level, done }) {
  const VISIBLE = 8
  const [at, setAt] = useState(clamp(initial, 0, rows.length - 1))
  const [top, setTop] = useState(() => windowFor(clamp(initial, 0, rows.length - 1), 0, VISIBLE, rows.length))
  useKeys(level, (key, phase) => {
    if (key === 'wheel') {
      const next = clamp(at + Math.sign(phase), 0, rows.length - 1)
      if (next !== at) { setAt(next); setTop((t) => windowFor(next, t, VISIBLE, rows.length)); click() }
      return true
    }
    if (phase !== 'down') return key === 'ok' || key === 'back'
    if (key === 'ok' || key === `soft${softKey}`) { done(at); return true }
    if (key === 'back' || /^soft/.test(key)) { done(null); return true }
    return false
  })
  return (
    <div className="c1-pop-layer">
      <div className="c1-pop c1-scrollmenu">
        <span className={`c1-arrow c1-arrow-up${top > 0 ? '' : ' is-off'}`} aria-hidden="true" />
        <ul className="c1-menu-rows c1-bold" role="listbox">
          {rows.slice(top, top + VISIBLE).map((row, i) => <li key={top + i} role="option" aria-selected={top + i === at} className={top + i === at ? 'is-on' : ''}>{row}</li>)}
        </ul>
        <span className={`c1-arrow c1-arrow-down${top + VISIBLE < rows.length ? '' : ' is-off'}`} aria-hidden="true" />
      </div>
    </div>
  )
}
/** The tall letter menu that hangs over the first soft key. */
export function scrollMenu({ rows, initial = 0, softKey = 1 }) {
  return ask(ScrollMenu, { rows, initial, softKey })
}

// --- slider ---------------------------------------------------------------------------------

function Slider({ title, min, max, value, minLabel, maxLabel, centered, onChange, level, done }) {
  const [v, setV] = useState(clamp(value, min, max))
  const move = (by) => {
    const next = clamp(v + by, min, max)
    if (next === v) return
    setV(next); click(); onChange?.(next)
  }
  useKeys(level, (key, phase) => {
    if (key === 'wheel') { move(phase); return true }
    if (phase !== 'down') return true
    if (key === 'ok') { done(v); return true }
    if (key === 'back') { done(null); return true }
    // The soft keys do nothing while a slider is up.
    return /^soft/.test(key)
  })
  const share = max === min ? 0 : (v - min) / (max - min)
  return (
    <Frame className={`c1-slider${centered ? ' is-centered' : ''}`}>
      <p className="c1-slider-title">{title}</p>
      <div className="c1-slider-track" role="slider" aria-valuemin={min} aria-valuemax={max} aria-valuenow={v} aria-label={title}>
        <span className="c1-slider-knob" style={{ left: `${share * 113}px` }} />
      </div>
      <div className="c1-slider-ends"><span>{minLabel}</span><span>{maxLabel}</span></div>
    </Frame>
  )
}
/** A slider the wheel moves; each move is told at once. Answers when closed (OK the value, Back null). */
export function slider(props) { return ask(Slider, props) }

// --- full-screen pickers --------------------------------------------------------------------

function Picker({ title, rows, initial, empty, soft, still = null, stillEmpty = '', zone = false, level, done }) {
  const VISIBLE = 8
  const [at, setAt] = useState(clamp(initial, 0, Math.max(0, rows.length - 1)))
  const [top, setTop] = useState(() => windowFor(clamp(initial, 0, Math.max(0, rows.length - 1)), 0, VISIBLE, rows.length))
  const labels = soft || ['', '', '']
  useKeys(level, (key, phase) => {
    if (key === 'wheel') {
      const next = clamp(at + phase, 0, Math.max(0, rows.length - 1))
      if (next !== at) { setAt(next); setTop((t) => windowFor(next, t, VISIBLE, rows.length)); click() }
      return true
    }
    if (phase !== 'down') return true
    if (key === 'ok') { if (rows.length) done({ index: at }); return true }
    if (key === 'back') { done(null); return true }
    const n = /^soft(\d)$/.exec(key)
    if (n && labels[n[1] - 1]) { done({ soft: Number(n[1]), index: at }); return true }
    return true
  }, { soft: labels, gray: true, wheel: { list: true, length: rows.length } })
  // The box carries the list alone, as the device's picker does. Where the caller
  // gives a still it is split: the list keeps the left, and the right holds the
  // picture of whichever row the wheel is on.
  const shot = still ? still(at) : ''
  return (
    <Frame full className={`c1-picker${zone ? ' is-zone' : ''}`}>
      <p className="c1-picker-title">{title}</p>
      <div className={`c1-picker-box${still ? ' has-still' : ''}`}>
        {rows.length ? (
          <>
            <ul role="listbox">
              {rows.slice(top, top + VISIBLE).map((row, i) => (
                <li key={top + i} role="option" aria-selected={top + i === at} className={top + i === at ? 'is-on' : ''}><span>{row}</span></li>
              ))}
            </ul>
            {still && (
              <div className="c1-picker-still">
                {shot ? <img src={shot} alt={rows[at] || ''} /> : <p>{stillEmpty}</p>}
              </div>
            )}
          </>
        ) : <p className="c1-picker-empty">{empty}</p>}
      </div>
      <ScrollBar total={rows.length} visible={VISIBLE} top={top} className="c1-picker-scroll" />
      <GrayKeys labels={labels} />
    </Frame>
  )
}
/** A full-screen list to pick one row from. Answers { index }, { soft, index } for a soft key
 *  that has a label, or null. `still` is asked for the picture of the row the wheel is on.
 *  `zone` takes the time zone and room choosers' layout, which sits lower and further left. */
export function picker({ title, rows, initial = 0, empty = '', soft = null, still = null, stillEmpty = '', zone = false }) {
  return ask(Picker, { title, rows, initial, empty, soft, still, stillEmpty, zone })
}

function CheckList({ title, rows, checked, toggle, cancel, accept, level, done }) {
  const VISIBLE = 8
  const [marks, setMarks] = useState(checked)
  const [at, setAt] = useState(0)
  const [top, setTop] = useState(0)
  const labels = ['', cancel, accept]
  useKeys(level, (key, phase) => {
    if (key === 'wheel') {
      const next = clamp(at + phase, 0, rows.length - 1)
      if (next !== at) { setAt(next); setTop((t) => windowFor(next, t, VISIBLE, rows.length)); click() }
      return true
    }
    if (phase !== 'down') return true
    if (key === 'ok') { setMarks((prev) => toggle(prev, at)); return true }
    if (key === 'back' || key === 'soft2') { done(null); return true }
    if (key === 'soft3') { done(marks); return true }
    return true
  }, { soft: labels, gray: true })
  return (
    <Frame full className="c1-picker c1-checks">
      <p className="c1-picker-title">{title}</p>
      <div className="c1-picker-box">
        <ul role="listbox" aria-multiselectable="true">
          {rows.slice(top, top + VISIBLE).map((row, i) => (
            <li key={top + i} role="option" aria-selected={Boolean(marks[top + i])} className={top + i === at ? 'is-on' : ''}>
              <span className={`c1-check${marks[top + i] ? ' is-checked' : ''}`} aria-hidden="true" /><span>{row}</span>
            </li>
          ))}
        </ul>
      </div>
      <ScrollBar total={rows.length} visible={VISIBLE} top={top} className="c1-picker-scroll" />
      <GrayKeys labels={labels} />
    </Frame>
  )
}
/** A full-screen list of check boxes: OK ticks, the third soft key accepts. `toggle(marks, index)`
 *  answers the new marks, so the caller's own rules hold. Answers the marks, or null. */
export function checklist(props) { return ask(CheckList, props) }

// --- the time and date setter ---------------------------------------------------------------

/** Where each spinner's field starts inside the frame, with all three in use. */
const SPIN_X = [21, 49, 78]

function Spinner({ columns, fix, level, done }) {
  const [values, setValues] = useState(columns.map((c) => c.index))
  const [col, setCol] = useState(0)
  useKeys(level, (key, phase) => {
    if (key === 'wheel') {
      const c = columns[col]
      const n = c.values.length
      let next = values[col] + Math.sign(phase)
      next = c.wrap ? (next + n) % n : clamp(next, 0, n - 1)
      if (next !== values[col]) {
        let all = values.map((v, i) => (i === col ? next : v))
        if (fix) all = fix(all)
        setValues(all); click()
      }
      return true
    }
    if (phase !== 'down') return true
    if (key === 'ok') { if (col < columns.length - 1) setCol(col + 1); else done(values); return true }
    if (key === 'back') { if (col > 0) setCol(col - 1); else done(null); return true }
    return true
  })
  return (
    <Frame className="c1-spinner" style={{ width: columns.length === 3 ? 136 : 126 }}>
      {columns.map((c, i) => {
        const v = values[i]
        const up = c.wrap || v > 0
        const down = c.wrap || v < c.values.length - 1
        return (
          // The firmware's three fields, moved 14 px right for each one not used.
          <span key={i} className={`c1-spin${i === col ? ' is-on' : ''}${c.wide ? ' is-wide' : ''}`} style={{ left: SPIN_X[i] + 14 * (3 - columns.length) }}>
            <span className={`c1-arrow c1-arrow-up${i === col && up ? '' : ' is-off'}`} aria-hidden="true" />
            <span className="c1-spin-value">{c.values[v]}</span>
            <span className={`c1-arrow c1-arrow-down${i === col && down ? '' : ' is-off'}`} aria-hidden="true" />
          </span>
        )
      })}
    </Frame>
  )
}
/** Up to three one-line spinners side by side: the wheel turns the lit one, OK goes on to the next
 *  and accepts on the last, Back goes to the one before and cancels on the first. */
export function spinner({ columns, fix = null }) { return ask(Spinner, { columns, fix }) }

// --- keyboard -------------------------------------------------------------------------------

function Keyboard({ prompt, initial, max, sets, names, accept, cancel, shift, space, backspace, password, level, done }) {
  const [text, setText] = useState(initial)
  const [set, setSet] = useState(0)
  const [at, setAt] = useState(0)
  const [pressed, setPressed] = useState(-1)
  const chars = useMemo(() => [...sets[set]], [sets, set])
  const functions = sets.length > 1 ? 2 : 1
  const count = chars.length + functions
  const ready = text.length > 0 && !text.startsWith(' ')
  const labels = [sets.length > 1 ? shift : '', cancel, ready ? accept : '']
  const type = (index) => {
    setPressed(index)
    setTimeout(() => setPressed((p) => (p === index ? -1 : p)), 500)
    if (index < chars.length) { setText((v) => (v.length < max ? v + chars[index] : v)); return }
    if (functions === 2 && index === chars.length) { setText((v) => (v.length < max ? `${v} ` : v)); return }
    setText((v) => v.slice(0, -1))
  }
  useKeys(level, (key, phase) => {
    if (key === 'wheel') { setAt((v) => (((v + Math.sign(phase)) % count) + count) % count); click(); return true }
    if (phase !== 'down') return true
    if (key === 'ok') { type(at); return true }
    if (key === 'back') { setText((v) => v.slice(0, -1)); return true }
    if (key === 'soft1' && sets.length > 1) { setSet((v) => (v + 1) % sets.length); setAt((v) => Math.min(v, [...sets[(set + 1) % sets.length]].length + functions - 1)); return true }
    if (key === 'soft2') { done(null); return true }
    if (key === 'soft3' && ready) { done(text); return true }
    return true
  }, { soft: labels, gray: true })
  // A keyboard under the hands types too: letters, Backspace, Enter to accept, Escape to cancel.
  useEffect(() => {
    const on = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === 'Backspace') { setText((v) => v.slice(0, -1)) } else if (event.key === 'Enter') { if (ready) done(text) } else if (event.key === 'Escape') { done(null) } else if (event.key.length === 1) { setText((v) => (v.length < max ? v + event.key : v)) } else return
      event.preventDefault(); event.stopPropagation()
    }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [ready, text, max, done])
  // The keys can be clicked or touched too: a key lights where it is touched and types.
  const tap = (index) => { setAt(index); click(); type(index) }
  const pickSet = (i) => { if (i === set) return; setSet(i); setAt((v) => Math.min(v, [...sets[i]].length + functions - 1)); click() }
  return (
    <Frame full className="c1-kb">
      <p className="c1-kb-prompt">{prompt}</p>
      <div className={`c1-kb-entry${text.length > 28 ? ' is-long' : ''}`}><span>{password ? '*'.repeat(text.length) : text}</span></div>
      <div className="c1-kb-keys">
        {chars.map((ch, i) => (ch === ' ' ? <span key={i} className="c1-key is-gap" /> : (
          <span key={i} role="button" className={`c1-key${i === at ? ' is-on' : ''}${i === pressed ? ' is-pressed' : ''}`} onClick={() => tap(i)}>{ch}</span>
        )))}
      </div>
      <div className="c1-kb-fkeys">
        {functions === 2 ? <span role="button" className={`c1-key c1-fkey${at === chars.length ? ' is-on' : ''}${pressed === chars.length ? ' is-pressed' : ''}`} onClick={() => tap(chars.length)}>{space}</span> : null}
        <span role="button" className={`c1-key c1-fkey${at === count - 1 ? ' is-on' : ''}${pressed === count - 1 ? ' is-pressed' : ''}`} onClick={() => tap(count - 1)}>{backspace}</span>
      </div>
      {sets.length > 1 ? (
        <div className="c1-kb-states">{names.map((name, i) => <span key={i} role="button" className={i === set ? 'is-on' : ''} onClick={() => pickSet(i)}>{name}</span>)}</div>
      ) : null}
      <GrayKeys labels={labels} />
    </Frame>
  )
}
export const KEY_SETS = ['abcdefghijklmnopqrstuvwxyz/\\:.1234567890', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ/\\:.1234567890', '!@#$%^&*?+/\\:;~-_\'"=.,()[]<>']
/** The keyboard: the wheel walks the keys, OK types, Back rubs out. Answers the text, or null. */
export function keyboard({ prompt, initial = '', max = 100, sets = KEY_SETS, password = false, words }) {
  return ask(Keyboard, { prompt, initial, max, sets, password, ...words })
}

// --- about ----------------------------------------------------------------------------------

function AboutBox({ title, lines, level, done }) {
  const VISIBLE = 8
  const [top, setTop] = useState(0)
  useTimeout(10000, () => done(null))
  useKeys(level, (key, phase) => {
    if (key === 'wheel') { setTop((t) => clamp(t + Math.sign(phase), 0, Math.max(0, lines.length - VISIBLE))); return true }
    if (phase !== 'down') return true
    done(null)
    return true
  }, { wheel: { list: true, length: lines.length } })
  return (
    <Frame className="c1-about">
      <p className="c1-about-title">{title}</p>
      <div className="c1-about-text">{lines.slice(top, top + VISIBLE).map((line, i) => <p key={top + i}>{line || ' '}</p>)}</div>
      <ScrollBar total={lines.length} visible={VISIBLE} top={top} className="c1-about-scroll" />
    </Frame>
  )
}
/** The About box: text the wheel scrolls; any other key closes it. */
export function about({ title, lines }) { return ask(AboutBox, { title, lines }) }
