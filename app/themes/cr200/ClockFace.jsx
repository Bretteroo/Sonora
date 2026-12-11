import React, { useEffect, useState } from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'

// The Clock: the time in large blue seven-segment figures of 90 by 144 on a dark ground,
// morning or afternoon under them, and the date along a dark bar at the foot. The figures
// are drawn here, segment by segment.

// The seven segments in a box of 90 by 144: a top, b and c down the right, d the foot, e and f
// up the left, g across the middle.
const SEGMENTS = {
  a: '5,2 85,2 67,20 23,20',
  b: '88,6 88,63 80,70 71,61 71,24',
  c: '88,138 71,120 71,83 80,74 88,81',
  d: '23,124 67,124 85,142 5,142',
  e: '2,138 2,81 10,74 19,83 19,120',
  f: '2,6 19,24 19,61 10,70 2,63',
  g: '13,72 23,63 67,63 77,72 67,81 23,81',
}
const LIT = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' }

// Morning and afternoon in the same segmented hand, letters of 16 by 25 built of bars 3 thick.
const LETTERS = {
  A: 'M0 0h16v3H0zM0 4h3v21H0zM13 4h3v21h-3zM4 11h8v3H4z',
  M: 'M0 0h16v3H0zM0 4h3v21H0zM13 4h3v21h-3zM6.5 4h3v10h-3z',
  P: 'M0 0h16v3H0zM0 4h3v21H0zM13 4h3v7h-3zM4 11h12v3H4z',
}
function Word({ text, x, on }) {
  return (
    <g transform={`translate(${x} 0)`} fill={on ? '#fff' : '#0a4674'}>
      {[...text].map((ch, i) => <path key={i} d={LETTERS[ch]} transform={`translate(${i * 19} 0)`} />)}
    </g>
  )
}

function Digit({ value, x }) {
  return (
    <svg className="cr-clock-digit" style={{ left: x }} viewBox="0 0 90 144" width="90" height="144" aria-hidden="true">
      {[...(LIT[value] || '')].map((s) => <polygon key={s} points={SEGMENTS[s]} fill="url(#cr-clock-ink)" />)}
    </svg>
  )
}

// `armed`: a bell beside the time while any alarm of the system in hand is set. `onSnooze`:
// an alarm is sounding, and a wide key across the head of the face puts it off for nine
// minutes; `snoozed` shows that one is waiting.
export default function ClockFace({ armed = false, snoozed = false, onSnooze = null }) {
  const { t, language: locale } = useI18n()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  const twelve = Boolean(new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hour12)
  const hours = twelve ? now.getHours() % 12 || 12 : now.getHours()
  const minutes = now.getMinutes()
  // The figures stand a little left of center where morning or afternoon follows them.
  const at = twelve ? [-11, 91, 196, 232, 334] : [22, 124, 229, 265, 367]
  const afternoon = now.getHours() >= 12
  return (
    <div className="cr-clock" role="timer" aria-label={new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(now)}>
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <defs><linearGradient id="cr-clock-ink" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="144"><stop offset="0" stopColor="#00a2ff" /><stop offset="1" stopColor="#007cc4" /></linearGradient></defs>
      </svg>
      {(hours >= 10 || !twelve) && <Digit value={Math.floor(hours / 10)} x={at[0]} />}
      <Digit value={hours % 10} x={at[1]} />
      <span className="cr-clock-colon" style={{ left: at[2] }} aria-hidden="true" />
      <Digit value={Math.floor(minutes / 10)} x={at[3]} />
      <Digit value={minutes % 10} x={at[4]} />
      {onSnooze && <button type="button" className="cr-clock-snooze" onClick={onSnooze}>{t('cr.alarm.snooze')}</button>}
      {snoozed && <span className="cr-clock-zzz" style={{ left: twelve ? 268 : 392 }} aria-hidden="true"><small>z</small>Z<big>Z</big></span>}
      {armed && (
        <svg className="cr-clock-bell" style={{ left: twelve ? 301 : 425 }} viewBox="0 0 28 28" width="28" height="28" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round">
          <path d="M6 20c1.8-2 2.4-4.5 2.4-8 0-3.6 2.4-6 5.6-6s5.6 2.4 5.6 6c0 3.5.600 6 2.4 8z" /><path d="M11.5 23.500c.600 1 1.4 1.5 2.5 1.500s1.9-.500 2.5-1.5" />
        </svg>
      )}
      {twelve && (
        <svg className="cr-clock-half" viewBox="0 0 74 25" width="74" height="25" aria-hidden="true">
          <Word text="AM" x={0} on={!afternoon} /><Word text="PM" x={39} on={afternoon} />
        </svg>
      )}
      <p className="cr-clock-date">{new Intl.DateTimeFormat(locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(now)}</p>
    </div>
  )
}
