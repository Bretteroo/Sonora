import React, { useEffect, useState } from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import * as G from './glyphs.jsx'

// The clock: the time across the whole screen in the thinnest and widest cut of the screen's
// face, the day under it, and a ring round the lot that runs once a minute, a tick for each
// second, in the screen's color. `armed` shows a bell (an alarm is set), `snoozed` a moon (one
// is waiting). `onSnooze` is given while an alarm is sounding: a key under the time puts it off
// for nine minutes.
export default function ClockFace({ armed = false, snoozed = false, onSnooze = null }) {
  const { t, language: locale } = useI18n()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  const parts = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).formatToParts(now)
  const figures = parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim()
  const half = parts.find((p) => p.type === 'dayPeriod')?.value || ''
  const second = now.getSeconds()
  return (
    <div className="c3-clock" role="timer" aria-label={new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(now)}>
      <svg className="c3-clock-ring" viewBox="0 0 800 414" aria-hidden="true">
        {Array.from({ length: 60 }, (_, i) => {
          const a = ((i * 6 - 90) * Math.PI) / 180
          const [rx, ry] = [330, 176]
          const x = 400 + rx * Math.cos(a)
          const y = 207 + ry * Math.sin(a)
          return <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={i % 5 === 0 ? 2.4 : 1.4} data-on={i <= second || undefined} data-now={i === second || undefined} />
        })}
      </svg>
      <p className="c3-clock-time"><span>{figures}</span>{half && <small>{half}</small>}</p>
      <p className="c3-clock-date">
        {armed && <G.Alarm size={18} />}
        {snoozed && <G.Moon size={18} />}
        <span>{new Intl.DateTimeFormat(locale, { weekday: 'long', month: 'long', day: 'numeric' }).format(now)}</span>
      </p>
      {onSnooze && <button type="button" className="c3-chip c3-clock-snooze" data-autofocus="" onClick={onSnooze}>{t('c3.alarm.snooze')}</button>}
    </div>
  )
}
