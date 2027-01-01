import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { Window, Bar, cx } from './kit.jsx'
import { onScreen } from './layout.js'
import { keySound } from './sound.js'
import { useFocus } from './focus.js'
import { crossfade, fading } from './fade.js'

// The controller's pages that are not lists of music: a page of words with its choices on the
// lens, a page of steppers to set a time or a date, and a slider that comes up over whatever is
// on the screen.

// A page of words: its name and what it has to say at the left, and on the lens a row for each
// thing that can be done about it. A page that is a list (`list`) puts all of it on the lens.
export function Page({ title, text = '', options = null, list = false, onClose, nav = null, className = '', children, detail = null }) {
  // `detail`: something to show at the left for the answer the wheel is on (a language's flag).
  const { el } = useFocus()
  const on = detail ? el?.closest?.('.c3-wiz-option')?.getAttribute('data-key') || '' : ''
  return (
    <Window kind="panel" navStyle="settings" nav={nav} title={title} onClose={onClose} className={cx('c3-wiz', !list && !options && 'c3-wiz-wide', className)}>
      <header className="c3-wiz-head"><h2>{title}</h2></header>
      {detail && <div className="c3-page-detail" aria-hidden="true">{detail(on)}</div>}
      <div className={cx('c3-wiz-body', list ? 'c3-lens' : 'c3-scroll')} data-list={list || undefined}>
        {text && String(text).split('\n').map((line, i) => (line ? <p key={i}>{line}</p> : <p key={i} className="c3-wiz-gap" />))}
        {children}
        {list && options && <Options options={options} within />}
      </div>
      {!list && options && <Options options={options} />}
    </Window>
  )
}

// An option's `current` marks the value already chosen (a dot) and starts there; `focus` only starts there.
// `within`: in a page that is itself the list, which does the scrolling: a list inside a list
// was each drawn round its own drum, and the inner one, which cannot scroll, kept the rows still.
function Options({ options, within = false }) {
  return (
    <div className={cx('c3-wiz-options', !within && 'c3-lens')} role="menu">
      {options.filter(Boolean).map((o) => (
        <button key={o.key || o.label} type="button" role="menuitem" className="c3-wiz-option" data-key={o.key || undefined} disabled={o.disabled || undefined} data-autofocus={o.current || o.focus ? '' : undefined} aria-label={o.name || undefined}
                onPointerDown={() => keySound('down', 0.8)} onClick={o.onPick}>
          {o.lead && <span className="c3-row-lead" aria-hidden="true">{o.lead}</span>}
          <span>{o.label}</span>
          {o.sub && <small>{o.sub}</small>}
          {o.current && <i className="c3-choice-dot" aria-hidden="true" />}
        </button>
      ))}
    </div>
  )
}

// One column of a picker: a key to step up, what is set, a key to step down. A key held goes
// on stepping. The wheel is on a column at a time and turns it; the wheel's key goes on to the
// next column, and from the last to Done.
function Stepper({ shown, small = false, onStep, side, label, value, min, max }) {
  const timers = useRef({})
  const stop = () => { clearTimeout(timers.current.wait); clearInterval(timers.current.run) }
  useEffect(() => stop, [])
  const press = (by) => {
    keySound('down', 0.8)
    onStep(by)
    stop()
    timers.current.wait = setTimeout(() => { timers.current.run = setInterval(() => onStep(by), 110) }, 450)
  }
  const arrow = (up) => <svg viewBox="0 0 38 24" width="38" height="24" aria-hidden="true"><path d={up ? 'M19 0 38 24H0z' : 'M0 0h38L19 24z'} fill="currentColor" /></svg>
  return (
    <div className="c3-stepper" data-side={side} role="button" tabIndex={0} data-autofocus={side === 'l' ? '' : undefined} aria-label={label} aria-valuetext={String(shown)}>
      <button type="button" className="c3-stepper-up" aria-label="+" tabIndex={-1} data-c3-skip onPointerDown={(event) => { if (event.button === 0) press(1) }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}>{arrow(true)}</button>
      <output className="c3-stepper-shown" data-small={small || undefined}>{shown}</output>
      <button type="button" className="c3-stepper-down" aria-label="-" tabIndex={-1} data-c3-skip onPointerDown={(event) => { if (event.button === 0) press(-1) }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}>{arrow(false)}</button>
      {/* What the wheel turns: a step a notch, up the column for more. It reaches one past each
          end, so a turn past the last goes round to the first, as the arrows do. */}
      <input type="range" className="c3-stepper-range" tabIndex={-1} data-c3-skip data-wheel-step="1" min={min - 1} max={max + 1} step="1" value={value} aria-hidden="true"
             onChange={(event) => { const by = Number(event.target.value) - value; if (by) onStep(by) }} />
    </div>
  )
}

const pad = (n) => String(n).padStart(2, '0')
const daysIn = (year, month) => new Date(year, month, 0).getDate()

// A time ("HH:MM") or a date ("YYYY-MM-DD"), set with steppers on a page of its own. Back
// leaves what was set; Done hands back the new value.
export function PickerPage({ kind = 'time', title, value, hour12 = true, onDone, onClose }) {
  const { t, language } = useI18n()
  const parse = () => {
    if (kind === 'date') {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '')
      const now = new Date()
      return m ? { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]) } : { y: now.getFullYear(), mo: now.getMonth() + 1, d: now.getDate() }
    }
    const m = /^(\d{1,2}):(\d{2})/.exec(value || '')
    return { h: m ? Number(m[1]) % 24 : 7, mi: m ? Number(m[2]) % 60 : 0 }
  }
  const [v, setV] = useState(parse)
  const wrap = (n, lo, hi) => (n > hi ? lo : n < lo ? hi : n)
  const month = (mo) => new Intl.DateTimeFormat(language, { month: 'short' }).format(new Date(2024, mo - 1, 1))
  const done = () => onDone(kind === 'date' ? `${v.y}-${pad(v.mo)}-${pad(v.d)}` : `${pad(v.h)}:${pad(v.mi)}`)
  const clampTo = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
  return (
    <Window kind="panel" navStyle="settings" title={title} onClose={onClose} className="c3-wiz c3-picker">
      <header className="c3-wiz-head"><h2>{title}</h2></header>
      <div className="c3-wiz-body" data-c3-wheel="adjust">
        {kind === 'date' ? (
          <div className="c3-picker-box">
            <Stepper side="l" label={title} shown={month(v.mo)} value={v.mo} min={1} max={12}
                     onStep={(by) => setV((p) => { const mo = wrap(p.mo + by, 1, 12); return { ...p, mo, d: Math.min(p.d, daysIn(p.y, mo)) } })} />
            <Stepper side="m" label={title} shown={v.d} value={v.d} min={1} max={daysIn(v.y, v.mo)}
                     onStep={(by) => setV((p) => ({ ...p, d: wrap(p.d + by, 1, daysIn(p.y, p.mo)) }))} />
            <Stepper side="r" label={title} shown={v.y} value={v.y} min={2000} max={2099} small
                     onStep={(by) => setV((p) => { const y = clampTo(p.y + by, 2000, 2099); return { ...p, y, d: Math.min(p.d, daysIn(y, p.mo)) } })} />
          </div>
        ) : hour12 ? (
          <div className="c3-picker-box">
            <Stepper side="l" label={title} shown={v.h % 12 || 12} value={v.h} min={0} max={23} onStep={(by) => setV((p) => ({ ...p, h: wrap(p.h + by, 0, 23) }))} />
            <Stepper side="m" label={title} shown={pad(v.mi)} value={v.mi} min={0} max={59} onStep={(by) => setV((p) => ({ ...p, mi: wrap(p.mi + by, 0, 59) }))} />
            <Stepper side="r" label={title} shown={v.h < 12 ? 'AM' : 'PM'} value={v.h < 12 ? 0 : 1} min={0} max={1} small onStep={() => setV((p) => ({ ...p, h: (p.h + 12) % 24 }))} />
          </div>
        ) : (
          <div className="c3-picker-box" data-two>
            <Stepper side="l" label={title} shown={pad(v.h)} value={v.h} min={0} max={23} onStep={(by) => setV((p) => ({ ...p, h: wrap(p.h + by, 0, 23) }))} />
            <Stepper side="r" label={title} shown={pad(v.mi)} value={v.mi} min={0} max={59} onStep={(by) => setV((p) => ({ ...p, mi: wrap(p.mi + by, 0, 59) }))} />
          </div>
        )}
        <button type="button" className="c3-chip c3-picker-done" onPointerDown={() => keySound('down', 0.8)} onClick={done}>{t('common.done')}</button>
      </div>
    </Window>
  )
}

// A level, set on a slider that comes up over the screen: its name in white over a black
// panel, the track under it, and Min and Max at its ends. A touch anywhere else puts it away.
export function SliderPop({ title, value, min = 0, max = 100, onCommit, onClose, minLabel = '', maxLabel = '' }) {
  const { t } = useI18n()
  // Opened by a press, it comes in under the copy of the page it covers (fade.js), and goes the same way.
  const [instant] = useState(fading)
  useLayoutEffect(() => () => crossfade({ sure: true }), [])
  const close = () => { crossfade({ back: true }); onClose() }
  useEffect(() => {
    const key = (event) => { if (event.key === 'Escape') { event.stopPropagation(); close() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="c3-sliderpop-layer" role="presentation" data-instant={instant || undefined} onPointerDown={(event) => { if (event.target === event.currentTarget) close() }}>
      <button type="button" hidden data-c3-back tabIndex={-1} onClick={onClose} />
      <div className="c3-sliderpop" role="dialog" aria-label={title} data-c3-wheel="adjust">
        <p className="c3-sliderpop-title">{title}</p>
        <Bar value={value} min={min} max={max} label={title} wheelStep={2} showValue={false} onCommit={(level) => onCommit(Math.round(level))} />
        <span className="c3-sliderpop-min">{minLabel || t('c3.min')}</span>
        <span className="c3-sliderpop-max">{maxLabel || t('c3.max')}</span>
      </div>
    </div>,
    onScreen(),
  )
}
