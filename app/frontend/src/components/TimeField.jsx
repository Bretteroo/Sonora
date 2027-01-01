import './shared.css'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import './TimeField.css'
import { useI18n } from '../i18n/index.jsx'

// A time in parts, with arrows that step it: the S1 apps' time fields.
//
// The Windows app's TimePicker (utilities/timepicker.xaml, TimePicker.cs) and
// the Mac app's time field with its stepper behave alike: hours and minutes
// in parts of their own with the separator between, AM/PM after them on a
// 12-hour clock, and two arrows that step the part that has the focus -- the
// hours when none has -- repeating while held. The arrow keys step the
// focused part too. How it looks is the theme's: the Windows app puts the
// arrows inside the box, the Mac app beside it in a stepper of their own, so
// the box and the arrows are separate elements.
//
// `value` is 'HH:MM' on a 24-hour clock whatever is shown. `clock` is 12 or
// 24; a duration is a 24-hour value with no AM/PM.

const pad = (n) => String(n).padStart(2, '0')
const read = (time) => (/^(\d{1,2}):(\d{2})$/.exec(time || '') || [null, '0', '0']).slice(1).map(Number)
const write = (hour, minute) => `${pad(((hour % 24) + 24) % 24)}:${pad(((minute % 60) + 60) % 60)}`
// `time` with one of its parts moved on `by` steps.
const moved = (time, part, by) => {
  const [h, m] = read(time)
  return part === 'm' ? write(h, m + by) : write(h + (part === 'ap' ? 12 : by), m)
}
const put = (box, text) => {
  if (!box || box.value === text) return
  box.value = text
  if (document.activeElement === box) box.select()
}
// An arrow held starts to repeat after this long, and then goes on at this pace.
const WAIT_MS = 400
const EVERY_MS = 80
const CONFIRM_MS = 3000

export default function TimeField({ value, onChange, clock = 24, disabled = false, className = '', label = '' }) {
  // The time just set here, on show until it comes back as `value`: in Music Library Settings a
  // time is saved to a speaker as it is set, and the answer takes a moment. While an arrow is held
  // the time it has got to is only shown, and is told once, when the arrow is let go.
  const [set, setSet] = useState(null)
  const shown = write(...read(set ? set.time : value))
  const [h24, m] = read(shown)
  const [field, setField] = useState(null)
  // Each box says which it is, in the reader's language, for a screen reader (and a test)
  // to tell the hour from the minute; the browser knows the words.
  const { language } = useI18n()
  const fieldName = (part) => { try { return new Intl.DisplayNames(language, { type: 'dateTimeField' }).of(part) } catch { return part } }
  const hours = useRef(null)
  const minutes = useRef(null)
  const held = useRef(null)
  const now = useRef({})
  now.current = { onChange, disabled }
  const twelve = clock === 12
  const pm = h24 >= 12
  const hourText = twelve ? String(((h24 + 11) % 12) + 1) : pad(h24)
  const minuteText = pad(m)
  // The boxes are typed in, so each is given its number only as that changes, and the one the
  // keyboard is on has it selected, as in the app. They are never drawn anew for it: that took the
  // keyboard off them, and the arrow keys stepped once and then no more.
  useLayoutEffect(() => { put(hours.current, hourText) }, [hourText])
  useLayoutEffect(() => { put(minutes.current, minuteText) }, [minuteText])

  const tell = (time) => { setSet({ time }); now.current.onChange?.(time) }
  const step = (part, by) => tell(moved(shown, part, by))
  useEffect(() => {
    if (!set || set.held) return undefined
    if (set.time === write(...read(value))) { setSet(null); return undefined }
    const timer = setTimeout(() => setSet(null), CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [set, value])

  const release = () => {
    const was = held.current
    if (!was) return
    held.current = null
    clearInterval(was.timer)
    // A field switched off meanwhile goes back to what it was.
    if (now.current.disabled) setSet(null)
    else tell(was.time)
  }
  const hold = (by) => (event) => {
    if (disabled || event.button !== 0) return
    const part = field || 'h'
    // (A finger's press does not bring up a phone's keyboard.)
    if (!field) { setField('h'); if (event.pointerType !== 'touch') hours.current?.focus() }
    clearInterval(held.current?.timer)
    const on = held.current = { time: held.current?.time ?? shown, timer: 0 }
    const go = () => { on.time = moved(on.time, part, by); setSet({ time: on.time, held: true }) }
    go()
    // AM and PM only change places, so an arrow held on them changes them once.
    if (part === 'ap') return
    const since = Date.now()
    on.timer = setInterval(() => { if (now.current.disabled) release(); else if (Date.now() - since > WAIT_MS) go() }, EVERY_MS)
  }
  useEffect(() => () => clearInterval(held.current?.timer), [])

  // A press on an arrow leaves the keyboard where it is, on the part the arrow steps.
  const keepFocus = (event) => event.preventDefault()

  const keys = (part) => (event) => {
    if (event.key === 'ArrowUp') { event.preventDefault(); step(part, 1) }
    else if (event.key === 'ArrowDown') { event.preventDefault(); step(part, -1) }
  }
  // Typed digits land when the part is left, as the app's ValidateAndStore
  // does; out of range falls back to what was there. A box left as it was says
  // nothing: a page that locks itself while it saves takes the keyboard off the
  // box, and the time was then saved a second time.
  const typed = (part) => (event) => {
    if (held.current) return
    const n = Number(event.target.value)
    if (!Number.isInteger(n)) return
    let time = shown
    if (part === 'm' && n >= 0 && n < 60) time = write(h24, n)
    if (part === 'h' && twelve && n >= 1 && n <= 12) time = write((n % 12) + (pm ? 12 : 0), m)
    if (part === 'h' && !twelve && n >= 0 && n < 24) time = write(n, m)
    if (time !== shown) tell(time)
  }

  return (
    <span className={`dk-timefield ${className}`} aria-disabled={disabled || undefined} role="group" aria-label={label || undefined}>
      <span className="dk-timefield-box">
        <input ref={hours} className="dk-timefield-part" aria-label={fieldName('hour')} inputMode="numeric" maxLength={2} disabled={disabled}
               defaultValue={hourText}
               onFocus={() => setField('h')} onKeyDown={keys('h')} onBlur={typed('h')} />
        <span className="dk-timefield-sep">:</span>
        <input ref={minutes} className="dk-timefield-part" aria-label={fieldName('minute')} inputMode="numeric" maxLength={2} disabled={disabled}
               defaultValue={minuteText}
               onFocus={() => setField('m')} onKeyDown={keys('m')} onBlur={typed('m')} />
        {twelve && (
          <button type="button" className="dk-timefield-ampm" disabled={disabled}
                  onFocus={() => setField('ap')} onKeyDown={keys('ap')} onClick={() => step('ap', 1)}>
            {pm ? 'PM' : 'AM'}
          </button>
        )}
      </span>
      <span className="dk-timefield-arrows" aria-hidden="true">
        <button type="button" tabIndex={-1} className="dk-timefield-up" disabled={disabled}
                onMouseDown={keepFocus} onPointerDown={hold(1)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} />
        <button type="button" tabIndex={-1} className="dk-timefield-down" disabled={disabled}
                onMouseDown={keepFocus} onPointerDown={hold(-1)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} />
      </span>
    </span>
  )
}
