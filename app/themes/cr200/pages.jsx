import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { Window, Bar, cx } from './kit.jsx'
import { onScreen } from './layout.js'
import { keySound } from './sound.js'

// The controller's pages that are not lists of music: a white page of words with its choices
// along its foot, a dark bar of one to three keys over the button bar, a page of steppers to
// set a time or a date, and a slider that comes up over whatever is on the screen.

// A white page under a navy heading: what it has to say in black, and under that a key for
// each thing that can be done about it. Its button bar is charcoal, with a white Back.
export function Page({ title, text = '', options = null, list = false, onClose, nav = null, className = '', children }) {
  return (
    <Window kind="panel" navStyle="settings" nav={nav} title={title} onClose={onClose} className={cx('cr-wiz', className)}>
      <header className="cr-wiz-head"><h2>{title}</h2></header>
      <div className="cr-wiz-body" data-list={list || undefined}>
        {text && String(text).split('\n').map((line, i) => (line ? <p key={i}>{line}</p> : <p key={i} className="cr-wiz-gap" />))}
        {children}
        {list && options && <Options options={options} />}
      </div>
      {!list && options && <Options options={options} />}
    </Window>
  )
}

function Options({ options }) {
  return (
    <div className="cr-wiz-options" role="menu">
      {options.filter(Boolean).map((o) => (
        <button key={o.key || o.label} type="button" role="menuitem" className="cr-wiz-option" disabled={o.disabled || undefined} data-autofocus={o.current ? '' : undefined}
                onPointerDown={() => keySound('down', 0.8)} onClick={o.onPick}>
          <span>{o.label}</span>
          {o.sub && <small>{o.sub}</small>}
          {o.current && <i className="cr-choice-dot" aria-hidden="true" />}
        </button>
      ))}
    </div>
  )
}

// The dark bar over the button bar: one key across its middle, two side by side, or three
// across the whole of it. `float` stands it over the foot of the screen's body, for a page
// that is not a window.
export function SubBar({ keys, float = false }) {
  const shown = keys.filter(Boolean)
  const bar = (
    <div className={cx('cr-subbar', float && 'cr-subbar-float')} data-n={shown.length}>
      {shown.map((k) => (
        <button key={k.text} type="button" disabled={k.disabled || undefined} onPointerDown={() => keySound('down', 0.8)} onClick={k.onPress}>{k.text}</button>
      ))}
    </div>
  )
  return float ? createPortal(bar, onScreen()) : bar
}

// One column of a picker: a key to step up, what is set, a key to step down. A key held goes
// on stepping.
function Stepper({ shown, small = false, onStep, side, label }) {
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
    <div className="cr-stepper" data-side={side} role="spinbutton" aria-label={label} aria-valuetext={String(shown)}>
      <button type="button" className="cr-stepper-up" aria-label="+" onPointerDown={(event) => { if (event.button === 0) press(1) }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}>{arrow(true)}</button>
      <output className="cr-stepper-shown" data-small={small || undefined}>{shown}</output>
      <button type="button" className="cr-stepper-down" aria-label="-" onPointerDown={(event) => { if (event.button === 0) press(-1) }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}>{arrow(false)}</button>
    </div>
  )
}

const pad = (n) => String(n).padStart(2, '0')
const daysIn = (year, month) => new Date(year, month, 0).getDate()

// A time ("HH:MM") or a date ("YYYY-MM-DD"), set with steppers on a page of its own. Cancel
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
  const nav = [
    { pos: 'lm', text: t('common.cancel'), onPress: onClose },
    { pos: 'rm', text: t('common.done'), onPress: () => onDone(kind === 'date' ? `${v.y}-${pad(v.mo)}-${pad(v.d)}` : `${pad(v.h)}:${pad(v.mi)}`) },
  ]
  return (
    <Window kind="panel" navStyle="settings" nav={nav} title={title} onClose={onClose} className="cr-wiz cr-picker">
      <header className="cr-wiz-head"><h2>{title}</h2></header>
      <div className="cr-wiz-body">
        {kind === 'date' ? (
          <div className="cr-picker-box">
            <Stepper side="l" label={title} shown={month(v.mo)} onStep={(by) => setV((p) => { const mo = wrap(p.mo + by, 1, 12); return { ...p, mo, d: Math.min(p.d, daysIn(p.y, mo)) } })} />
            <Stepper side="m" label={title} shown={v.d} onStep={(by) => setV((p) => ({ ...p, d: wrap(p.d + by, 1, daysIn(p.y, p.mo)) }))} />
            <Stepper side="r" label={title} shown={v.y} small onStep={(by) => setV((p) => { const y = Math.max(2000, Math.min(2099, p.y + by)); return { ...p, y, d: Math.min(p.d, daysIn(y, p.mo)) } })} />
          </div>
        ) : hour12 ? (
          <div className="cr-picker-box">
            <Stepper side="l" label={title} shown={v.h % 12 || 12} onStep={(by) => setV((p) => ({ ...p, h: wrap(p.h + by, 0, 23) }))} />
            <Stepper side="m" label={title} shown={pad(v.mi)} onStep={(by) => setV((p) => ({ ...p, mi: wrap(p.mi + by, 0, 59) }))} />
            <Stepper side="r" label={title} shown={v.h < 12 ? 'AM' : 'PM'} small onStep={() => setV((p) => ({ ...p, h: (p.h + 12) % 24 }))} />
          </div>
        ) : (
          <div className="cr-picker-box" data-two>
            <Stepper side="l" label={title} shown={pad(v.h)} onStep={(by) => setV((p) => ({ ...p, h: wrap(p.h + by, 0, 23) }))} />
            <Stepper side="r" label={title} shown={pad(v.mi)} onStep={(by) => setV((p) => ({ ...p, mi: wrap(p.mi + by, 0, 59) }))} />
          </div>
        )}
      </div>
    </Window>
  )
}

// A level, set on a slider that comes up over the screen: its name in white over a black
// panel, the track under it, and Min and Max at its ends. A touch anywhere else puts it away.
export function SliderPop({ title, value, min = 0, max = 100, onCommit, onClose, minLabel = '', maxLabel = '' }) {
  const { t } = useI18n()
  useEffect(() => {
    const key = (event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="cr-sliderpop-layer" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="cr-sliderpop" role="dialog" aria-label={title}>
        <p className="cr-sliderpop-title">{title}</p>
        <Bar value={value} min={min} max={max} label={title} wheelStep={2} showValue={false} onCommit={(level) => onCommit(Math.round(level))} />
        <span className="cr-sliderpop-min">{minLabel || t('cr.min')}</span>
        <span className="cr-sliderpop-max">{maxLabel || t('cr.max')}</span>
      </div>
    </div>,
    onScreen(),
  )
}
