import React, { useEffect, useRef, useState } from 'react'
import { api } from '../../frontend/src/lib/api.js'
import { useAlarms } from '../../frontend/src/lib/useAlarms.js'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { useKeys } from './engine.js'
import { nav } from './nav.js'
import { GrayKeys } from './popups.jsx'
import { useTime } from './Alarms.jsx'
import { showsClock } from './prefs.js'
import { Bell, Zed } from './glyphs.jsx'

// The clock: the household's time in large figures on a pale card, the date under it, and a bell
// when the room in hand has an alarm set. While an alarm sounds the bell swings and the soft keys
// are Snooze and Stop Alarm; snoozed, a "z" rises from it and the keys go back to Display Off
// alone, since the device reads the alarm flag and not the snooze one.

/** Where the hour, colon and minute fields start, in the card, by clock style and hour digits. */
const CLOCK_X = { '12-1': [10, 94, 120], '12-2': [25, 109, 135], '24-1': [14, 98, 124], '24-2': [33, 117, 143] }

/** When an alarm starts whose editor said to show the clock here, the controller takes that
 *  alarm's room in hand and brings the clock up. */
export function useAlarmWarp(zones, groups, select) {
  const seen = useRef(new Set())
  useEffect(() => {
    for (const g of groups) {
      const tr = zones[g.coordinator]?.transport
      const key = `${g.coordinator}|${tr?.alarm_id || ''}`
      if (tr?.alarm_running) {
        if (seen.current.has(key)) continue
        seen.current.add(key)
        if (!showsClock(tr.alarm_id)) continue
        select(g.coordinator)
        if (nav.get().view !== 'music') nav.nowPlaying()
        nav.clock(true)
      } else {
        for (const k of [...seen.current]) if (k.startsWith(`${g.coordinator}|`)) seen.current.delete(k)
      }
    }
  }, [zones, groups]) // eslint-disable-line react-hooks/exhaustive-deps
}

export default function ClockScreen({ zones, activeGroup, coordinator, actions, t }) {
  const { language } = useI18n()
  // "This browser" keeps no clock: the time is a speaker's.
  const hzone = (coordinator?.local ? Object.values(zones).find((z) => z && !z.local)?.uuid : coordinator?.uuid) || ''
  const time = useTime(hzone)
  const { alarms } = useAlarms(hzone)
  const tr = coordinator?.transport || {}
  const [, setTick] = useState(0)
  useEffect(() => { const id = setInterval(() => setTick((v) => v + 1), 1000); return () => clearInterval(id) }, [])
  // The household's clock, kept going between readings by this one's.
  const base = useRef(null)
  if (time.parts && base.current?.local !== time.data.local) {
    const p = time.parts
    base.current = { local: time.data.local, delta: new Date(p.y, p.mo - 1, p.d, p.hh, p.mi, Number((time.data.local || '').slice(17, 19)) || 0).getTime() - Date.now() }
  }
  const now = base.current ? new Date(Date.now() + base.current.delta) : null
  const ringing = Boolean(tr.alarm_running)
  const snoozed = Boolean(tr.snooze_running)
  const armed = (alarms || []).some((a) => a.Enabled === '1' && (activeGroup?.members || []).includes(a.RoomUUID))
  // Snooze and Stop Alarm stand on r:AlarmRunning alone: AlarmClockPanel_enableButtons
  // tests that flag and nothing else, so a snoozed alarm -- which reports
  // r:SnoozeRunning instead -- leaves Display Off by itself, with the bell still
  // showing the snooze.
  const soft = ringing ? [t('c1.snooze'), t('c1.displayOff'), t('c1.stopAlarm')] : ['', t('c1.displayOff'), '']
  useKeys(8, (key, phase) => {
    if (key === 'wheel') return true
    if (phase !== 'down') return key === 'ok' || key === 'back'
    if (key === 'ok' || key === 'back') { nav.clock(false); return true }
    if (key === 'soft1') { if (soft[0] && coordinator) api.snoozeAlarm(coordinator.uuid, '0:09:00').catch(() => {}); return true }
    if (key === 'soft2') { window.dispatchEvent(new Event('sonora:c1dim')); return true }
    if (key === 'soft3') { if (soft[2] && coordinator) actions.pause(coordinator.uuid); return true }
    return false
  }, { soft, gray: true })
  const twelve = time.twelve
  const hours = now ? (twelve ? ((now.getHours() + 11) % 12) + 1 : now.getHours()) : 0
  const date = now ? new Intl.DateTimeFormat(language, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(now) : ''
  return (
    <div className="c1-clock">
      <div className="c1-clock-card">
        {now ? (
          <>
            <p className="c1-clock-time">
              {/* Hour, colon and minutes are three fields at fixed places, moved as a set by the clock
                  style and the hour's length: the hour right-aligned, the minutes left-aligned. */}
              {(() => {
                const hr = twelve ? String(hours) : String(hours).padStart(2, '0')
                const [h, c, m] = CLOCK_X[`${twelve ? 12 : 24}-${hr.length}`]
                return (<>
                  <span className="c1-clock-hr" style={{ left: h }}>{hr}</span>
                  <i style={{ left: c }}>:</i>
                  <span className="c1-clock-min" style={{ left: m }}>{String(now.getMinutes()).padStart(2, '0')}</span>
                </>)
              })()}
            </p>
            {twelve && <p className="c1-clock-ampm"><span className={now.getHours() < 12 ? 'is-on' : ''}>{t('c1.am')}</span><span className={now.getHours() >= 12 ? 'is-on' : ''}>{t('c1.pm')}</span></p>}
            <p className="c1-clock-date">{date}</p>
            {(ringing || snoozed || armed) && (
              <span className={`c1-clock-bell${ringing ? ' is-ringing' : snoozed ? ' is-snoozed' : ''}`}>{ringing && <Bell size={25} className="c1-bell-ghost" />}<Bell size={25} />{snoozed && <span className="c1-zeds" aria-hidden="true"><Zed /><Zed /><Zed /></span>}</span>
            )}
          </>
        ) : (
          <><p className="c1-clock-msg">{t('c1.timeNotSet')}</p><p className="c1-clock-date">{t('c1.dateNotSet')}</p></>
        )}
      </div>
      <GrayKeys labels={soft} />
    </div>
  )
}
