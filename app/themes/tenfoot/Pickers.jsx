import React, { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { api } from '../../frontend/src/lib/api.js'
import * as I from './icons.jsx'
import { Sheet, Button, IconButton, TextField, cx, useSheetExit } from './m3.jsx'

// Shared time/date input controls. TimeField and DateField keep stable
// machine-readable values while formatting them for the current locale; their
// dialogs own selection and return values through onChange. Clock.jsx and
// Settings.jsx use these controls, and m3.jsx supplies the dialog primitives.

// --- value parsing and locale formatting ---------------------------------------
const pad = (n) => String(n).padStart(2, '0')
const parseTime = (value) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(value || '')
  if (!m) return [0, 0]
  const hours = Number(m[1])
  const minutes = Number(m[2])
  return [hours % 24, minutes % 60]
}
const parseDate = (value) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '')
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

export function clockHours(format) {
  return format === '24H' ? 24 : format === '12H' ? 12 : null
}

export const HOUSEHOLD_CLOCK_CHANGED = 'tenfoot:household-clock-changed'

export function useHouseholdClock(zone) {
  const [reading, setReading] = useState(null)
  useEffect(() => {
    if (!zone) return
    let current = true
    let revision = 0
    const load = () => {
      const request = ++revision
      api.timeSettings(zone).then(({ time_format }) => {
        if (current && request === revision) setReading({ zone, hours: clockHours(time_format) })
      }).catch(() => {})
    }
    load()
    window.addEventListener(HOUSEHOLD_CLOCK_CHANGED, load)
    return () => {
      current = false
      window.removeEventListener(HOUSEHOLD_CLOCK_CHANGED, load)
    }
  }, [zone])
  return reading?.zone === zone ? reading?.hours : null
}

// 12 or 24: what the caller says, else what the reader's language uses.
function useClock(clock, language) {
  return useMemo(() => clock || (new Intl.DateTimeFormat(language, { hour: 'numeric' }).resolvedOptions().hour12 ? 12 : 24), [clock, language])
}

// AM and PM in the reader's language, from the browser rather than a catalog.
function dayPeriods(language) {
  const of = (hour) => new Intl.DateTimeFormat(language, { hour: 'numeric', hour12: true })
    .formatToParts(new Date(2000, 0, 1, hour)).find((p) => p.type === 'dayPeriod')?.value
  return [of(1) || 'AM', of(13) || 'PM']
}

// The field: an outlined box with the value and a trailing icon, which opens
// the picker. Disabled, it shows the value and opens nothing.
function PickerField({ text, label, icon, disabled, onOpen, className }) {
  return (
    <button type="button" className={cx('tf-time-input', 'tf-picker-field', className)} disabled={disabled}
            aria-label={`${label}: ${text}`} aria-haspopup="dialog" onClick={onOpen}>
      <span>{text}</span>{icon}
    </button>
  )
}

// --- field wrappers and picker dialogs -----------------------------------------
export function TimeField({ value, onChange, clock = null, disabled = false, label = '', className = '' }) {
  const { language } = useI18n()
  const hours = useClock(clock, language)
  const [open, setOpen] = useState(false)
  const [h, m] = parseTime(value)
  // No time yet shows as the browser's own empty field did.
  const text = value
    ? new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', hourCycle: hours === 24 ? 'h23' : 'h12' }).format(new Date(2000, 0, 1, h, m))
    : '--:--'
  return (
    <>
      <PickerField text={text} label={label} icon={<I.Clock />} disabled={disabled} className={className} onOpen={() => setOpen(true)} />
      {open && <TimePicker value={value} clock={hours} title={label}
                           onPick={(next) => { setOpen(false); if (next !== value) onChange?.(next) }}
                           onClose={() => setOpen(false)} />}
    </>
  )
}

export function DateField({ value, onChange, disabled = false, label = '', className = '' }) {
  const { language } = useI18n()
  const [open, setOpen] = useState(false)
  const date = parseDate(value)
  // No date yet shows the reader's own way of writing one, as a hint.
  const text = date ? new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(date) : datePattern(language)
  return (
    <>
      <PickerField text={text} label={label} icon={<I.Calendar />} disabled={disabled} className={className} onOpen={() => setOpen(true)} />
      {open && <DatePicker value={value} title={label}
                           onPick={(next) => { setOpen(false); if (next !== value) onChange?.(next) }}
                           onClose={() => setOpen(false)} />}
    </>
  )
}

// --- the time picker -------------------------------------------------------------

function Period({ h, onChange, periods }) {
  return (
    <div className="tf-tp-period" role="radiogroup">
      {periods.map((label, i) => (
        <button key={label} type="button" role="radio" aria-checked={(h >= 12) === (i === 1)}
                onClick={() => onChange(i === 1 ? (h % 12) + 12 : h % 12)}>{label}</button>
      ))}
    </div>
  )
}

function NumberBox({ value, max, min, onChange, label, autoFocus }) {
  const [text, setText] = useState(null)
  const [editing, setEditing] = useState(false)
  const finishEdit = () => { setEditing(false); setText(null) }
  const activate = (input) => {
    if (editing || min === max) return
    flushSync(() => setEditing(true))
    input.focus({ preventScroll: true })
    input.select()
  }
  return (
    <label className="tf-tp-field">
      <input className="tf-tp-box" inputMode="numeric" maxLength={2} readOnly={!editing} data-tenfoot-editing={editing ? "" : undefined} value={text ?? pad(value)} aria-label={label}
             data-autofocus={autoFocus || undefined}
             onClick={(event) => activate(event.currentTarget)}
             onChange={(event) => {
               const digits = event.target.value.replace(/\D/g, '').slice(0, 2)
               setText(digits)
               const n = Number(digits)
               if (digits && n >= min && n <= max) onChange(n)
             }}
             onBlur={finishEdit}
             onKeyDown={(event) => {
               if (event.key === 'Enter') {
                 event.preventDefault()
                 event.stopPropagation()
                 if (event.repeat) return
                 if (editing) finishEdit()
                 else activate(event.currentTarget)
               } else if (editing && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
                 event.preventDefault()
                 setText(null)
                 const span = max - min + 1
                 onChange(((value - min + (event.key === 'ArrowUp' ? 1 : -1) + span) % span) + min)
               }
             }} />
      <small>{label}</small>
    </label>
  )
}

function TimePicker({ value, clock = 24, title = '', onPick, onClose }) {
  const { t, language } = useI18n()
  const [initialH, initialM] = parseTime(value)
  const [h, setH] = useState(initialH)
  const [m, setM] = useState(initialM)
  const twelve = clock === 12
  const periods = useMemo(() => dayPeriods(language), [language])
  const shownHour = twelve ? ((h + 11) % 12) + 1 : h
  const done = () => onPick(`${pad(h)}:${pad(m)}`)
  const heading = t('tf.picker.enterTime')
  const changeHour = (hour) => {
    setH(twelve ? (hour % 12) + (h >= 12 ? 12 : 0) : hour)
  }
  const ok = useRef(null)
  const moveBetweenTimeFields = (event) => {
    const { key, target, currentTarget } = event
    if (event.defaultPrevented || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey ||
        event.nativeEvent.isComposing || (key !== 'ArrowLeft' && key !== 'ArrowRight')) return

    const [hours, minutes] = currentTarget.querySelectorAll('input.tf-tp-box')
    const periodButtons = [...currentTarget.querySelectorAll('.tf-tp-period button')]
    let next
    if (target === hours || target === minutes) {
      const caret = target.selectionStart
      if (!target.readOnly && (caret !== target.selectionEnd || caret !== (key === 'ArrowLeft' ? 0 : target.value.length))) return
      if (target === hours && key === 'ArrowRight') next = minutes
      if (target === minutes && key === 'ArrowLeft') next = hours
      if (target === minutes && key === 'ArrowRight') next = periodButtons.find((button) => button.getAttribute('aria-checked') === 'true') || ok.current
    } else {
      const index = periodButtons.indexOf(target)
      if (index >= 0) next = periodButtons[index + (key === 'ArrowLeft' ? -1 : 1)] ||
        (key === 'ArrowLeft' ? minutes : ok.current)
    }
    if (!next) return

    event.preventDefault()
    event.stopPropagation()
    next.focus()
  }

  return (
    <Sheet kind="dialog" title={title || heading} onClose={onClose} className="tf-tp" >
      <p className="tf-tp-head">{heading}</p>
      <div className="tf-tp-row" onKeyDown={moveBetweenTimeFields}>
        <NumberBox value={shownHour} min={twelve ? 1 : 0} max={twelve ? 12 : 23} label={t('tf.picker.hour')} autoFocus
                   onChange={changeHour} />
        <span className="tf-tp-colon" aria-hidden="true">:</span>
        <NumberBox value={m} min={0} max={59} label={t('tf.picker.minute')} onChange={setM} />
        {twelve && <Period h={h} periods={periods} onChange={setH} />}
      </div>
      <PickerActions done={done} onClose={onClose} okRef={ok} backCancels />
    </Sheet>
  )
}

function PickerActions({ done, onClose, okRef, backCancels = false }) {
  const { t } = useI18n()
  const exit = useSheetExit()
  return (
    <footer className="tf-tp-actions">
      <span className="tf-grow" />
      <Button variant="text" data-tenfoot-back={backCancels || undefined} onClick={() => (exit ? exit(onClose) : onClose())}>{t('common.cancel')}</Button>
      <Button ref={okRef} variant="text" onClick={() => (exit ? exit(done) : done())}>{t('common.ok')}</Button>
    </footer>
  )
}

// --- the date picker -------------------------------------------------------------

// The first day of the reader's week: the browser knows it where it says so,
// and failing that Sunday for the languages whose calendars open on one.
function firstDay(language) {
  try {
    const loc = new Intl.Locale(language)
    const info = loc.getWeekInfo?.() || loc.weekInfo
    if (info?.firstDay) return info.firstDay % 7
  } catch { /* an old browser */ }
  return /^(en-US|ja|ko|zh|pt-BR|he)/.test(language) ? 0 : 1
}

// How the reader writes a date in figures (the order of day, month and year),
// for typing one, and that order as a hint: mm/dd/yyyy, dd.mm.yyyy.
function dateOrder(language) {
  return new Intl.DateTimeFormat(language, { year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(2000, 10, 22)).filter((p) => p.type !== 'literal').map((p) => p.type)
}
function datePattern(language) {
  return new Intl.DateTimeFormat(language, { year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(2000, 10, 22))
    .map((p) => ({ year: 'yyyy', month: 'mm', day: 'dd' }[p.type] ?? p.value)).join('')
}

function DatePicker({ value, title = '', onPick, onClose }) {
  const { t, language } = useI18n()
  const today = useMemo(() => new Date(), [])
  const [picked, setPicked] = useState(() => parseDate(value) || today)
  const [view, setView] = useState(() => new Date(picked.getFullYear(), picked.getMonth(), 1))
  const [years, setYears] = useState(false)
  const [typing, setTyping] = useState(false)
  const [focus, setFocus] = useState(picked)
  const grid = useRef(null)
  const start = firstDay(language)
  const weekday = new Intl.DateTimeFormat(language, { weekday: 'narrow' })
  const days = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(2023, 0, 1 + ((start + i) % 7))))
  const monthTitle = new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' }).format(view)
  const headline = new Intl.DateTimeFormat(language, { weekday: 'short', month: 'short', day: 'numeric' }).format(picked)
  const lead = (view.getDay() - start + 7) % 7
  const count = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => new Date(view.getFullYear(), view.getMonth(), i + 1))]
  const done = () => onPick(isoDate(picked))
  const heading = typing ? t('tf.picker.enterDate') : t('tf.picker.selectDate')

  // The keyboard moves through the month as a grid: a day, a week, a month.
  const move = (to) => {
    setFocus(to)
    if (to.getMonth() !== view.getMonth() || to.getFullYear() !== view.getFullYear()) setView(new Date(to.getFullYear(), to.getMonth(), 1))
  }
  useEffect(() => {
    grid.current?.querySelector(`[data-day="${isoDate(focus)}"]`)?.focus?.({ preventScroll: true })
  }, [focus, view])
  const onKey = (event) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]
    if (by) { event.preventDefault(); move(new Date(focus.getFullYear(), focus.getMonth(), focus.getDate() + by)) }
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault()
      move(new Date(focus.getFullYear(), focus.getMonth() + (event.key === 'PageUp' ? -1 : 1), Math.min(focus.getDate(), 28)))
    }
  }

  return (
    <Sheet kind="dialog" title={title || heading} onClose={onClose} className="tf-dp">
      <header className="tf-dp-head">
        <p>{heading}</p>
        <div>
          <h2>{headline}</h2>
          <IconButton label={typing ? t('tf.picker.toCalendar') : t('tf.picker.toInput')} onClick={() => setTyping((v) => !v)}>
            {typing ? <I.Calendar /> : <I.Edit />}
          </IconButton>
        </div>
      </header>
      {typing ? (
        <DateTyping picked={picked} language={language} onDate={(d) => { setPicked(d); setView(new Date(d.getFullYear(), d.getMonth(), 1)); setFocus(d) }} onEnter={done} />
      ) : (
        <>
          <div className="tf-dp-month">
            <button type="button" className="tf-dp-monthname" aria-expanded={years} aria-label={`${monthTitle}, ${t('tf.picker.chooseYear')}`}
                    onClick={() => setYears((v) => !v)}>
              {monthTitle}<I.ChevronDown className={cx('tf-dp-caret', years && 'tf-dp-caret-up')} />
            </button>
            {!years && (
              <span>
                <IconButton label={t('tf.picker.prevMonth')} onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}><I.Chevron className="tf-dp-prev" /></IconButton>
                <IconButton label={t('tf.picker.nextMonth')} onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}><I.Chevron /></IconButton>
              </span>
            )}
          </div>
          {years ? (
            <YearGrid year={view.getFullYear()} current={today.getFullYear()}
                      onYear={(y) => { setView(new Date(y, view.getMonth(), 1)); setYears(false) }} />
          ) : (
            <div className="tf-dp-grid" ref={grid} role="grid" aria-label={monthTitle} onKeyDown={onKey}>
              {days.map((d, i) => <span key={`w${i}`} className="tf-dp-wd" aria-hidden="true">{d}</span>)}
              {cells.map((d, i) => (d ? (
                <button key={isoDate(d)} type="button" className="tf-dp-day" data-day={isoDate(d)}
                        data-today={sameDay(d, today) || undefined} aria-current={sameDay(d, today) ? 'date' : undefined}
                        aria-selected={sameDay(d, picked)} tabIndex={sameDay(d, focus) ? 0 : -1}
                        aria-label={new Intl.DateTimeFormat(language, { dateStyle: 'full' }).format(d)}
                        onClick={() => { setPicked(d); setFocus(d) }}>
                  <span>{d.getDate()}</span>
                </button>
              ) : <span key={`b${i}`} />))}
            </div>
          )}
        </>
      )}
      <PickerActions done={done} onClose={onClose} />
    </Sheet>
  )
}

// The years, three to a row, the shown one filled and this year outlined, a
// hundred either side of this one, opened on the shown one.
function YearGrid({ year, current, onYear }) {
  const ref = useRef(null)
  useEffect(() => { ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' }) }, [])
  const list = Array.from({ length: 201 }, (_, i) => current - 100 + i)
  return (
    <div className="tf-dp-years" ref={ref} role="listbox">
      {list.map((y) => (
        <button key={y} type="button" role="option" className="tf-dp-year" aria-selected={y === year}
                data-today={y === current || undefined} onClick={() => onYear(y)}>{y}</button>
      ))}
    </div>
  )
}

// Typing a date: one field in the reader's own order of day, month and year.
function DateTyping({ picked, language, onDate, onEnter }) {
  const { t } = useI18n()
  const order = useMemo(() => dateOrder(language), [language])
  const shown = new Intl.DateTimeFormat(language, { year: 'numeric', month: '2-digit', day: '2-digit' })
  const [text, setText] = useState(shown.format(picked))
  const pattern = datePattern(language)
  return (
    <div className="tf-dp-typing">
      <TextField nativeText label={t('tf.picker.date')} value={text} placeholder={pattern} autoFocus onEnter={onEnter}
                 onChange={(next) => {
                   setText(next)
                   const parts = next.split(/\D+/).filter(Boolean).map(Number)
                   if (parts.length !== 3) return
                   const at = Object.fromEntries(order.map((p, i) => [p, parts[i]]))
                   const d = new Date(at.year, at.month - 1, at.day)
                   if (at.year > 999 && d.getMonth() === at.month - 1 && d.getDate() === at.day) onDate(d)
                 }} />
    </div>
  )
}
