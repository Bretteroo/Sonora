import React, { useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { useAlarms, recurrenceKey, recurrenceDays } from '../../frontend/src/lib/useAlarms.js'
import { useSleepTimers, SLEEP_CHOICES, sleepLabel, clockText } from '../../frontend/src/lib/useSleepTimer.js'
import * as G from './glyphs.jsx'
import AlarmEdit from './AlarmEdit.jsx'
import { Confirm, Busy, Row, ChoiceBox } from './kit.jsx'
import { useBack } from './back.js'
import { householdOf } from './house.js'
import { setShowsClock } from './prefs.js'
import { BROWSER_UUID } from '../../frontend/src/lib/browserRoom.js'

// Alarms: the clock, the sleep timer of the room in hand, and the alarms of the house. Opened
// from Settings or the clock rather than from a room's Now Playing (everyRoom), it shows the
// sleep timer of every room that has one set, counting down, as well as the room in hand's. The
// alarms are a list on the lens, each its time and whether it is on, with New Alarm the last
// row; a press on one opens it to be changed. A house of two systems (S1 and S2) keeps an alarm
// list in each: both are listed together, and an alarm may be for any room of either.

export default function ClockProgram({ households, zones, activeZone, onClock, everyRoom = false }) {
  const { t, language } = useI18n()
  const { zoneList } = useSystem()
  const household = (activeZone && householdOf(households, activeZone.uuid)) || households[0] || null
  // Asked for by the page's own room, which is of no system, the list is every system's
  // (useAlarms.js); each alarm is then changed through its own room.
  const several = households.length > 1
  const zoneUuid = several ? BROWSER_UUID : household?.zone_uuids?.find((u) => zones[u]) || ''
  const { alarms, error, busy, remove, create, update, clock } = useAlarms(zoneUuid)
  const systemOf = (uuid) => householdOf(households, uuid) || household
  const rooms = zoneList.filter((z) => (several ? households.some((h) => h.zone_uuids.includes(z.uuid)) : household?.zone_uuids.includes(z.uuid)))
    .sort((a, b) => a.name.localeCompare(b.name))
  // The speakers' own number for an alarm, which is what a ringing room reports.
  const own = (id) => String(id).split('|').pop()
  const [view, setView] = useState('menu')
  const [editing, setEditing] = useState(null)
  const [refused, setRefused] = useState('')
  const [sleepOpen, setSleepOpen] = useState(null)
  useBack(() => setView('menu'), view === 'list' && !editing)
  const sleeps = useSleepTimers()
  const mine = activeZone ? sleeps.timers.find((row) => row.zone === activeZone.uuid) : null
  const now = new Date().toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })

  if (editing) {
    const alarm = editing === 'new' ? null : editing
    return (
      <>
        <AlarmEdit alarm={alarm} rooms={rooms} household={household} systemOf={systemOf} busy={busy} clock={clock} defaultRoom={activeZone?.uuid || ''} onClose={() => setEditing(null)}
                   onDelete={async () => { await remove(alarm.ID); setEditing(null) }}
                   onSave={async (definition, clockHere) => {
                     const before = new Set((alarms || []).map((a) => a.ID))
                     // Given to a room of the other system, an alarm is made anew there and taken
                     // from the list it was on: neither system holds an alarm for the other's rooms.
                     const moved = Boolean(alarm) && several && !definition.scene && !alarm.scene && alarm.RoomUUID
                       && systemOf(definition.room_uuid)?.id !== systemOf(alarm.RoomUUID)?.id
                     const no = moved || !alarm ? await create(definition) : await update(alarm.ID, definition)
                     if (no) { setRefused(no); return }
                     if (moved) await remove(alarm.ID)
                     if (alarm && !moved) setShowsClock(own(alarm.ID), clockHere)
                     else setNewClock.current = { before, clockHere }
                     setEditing(null)
                   }} />
        {refused && <Confirm title={refused} action={t('common.ok')} cancelable={false} onConfirm={() => setRefused('')} onClose={() => setRefused('')} />}
      </>
    )
  }
  // An alarm just made has no number until the speakers list it: its answer about the clock is
  // kept for it then.
  if (setNewClock.current && alarms) {
    const fresh = alarms.find((a) => !setNewClock.current.before.has(a.ID))
    if (fresh) { setShowsClock(own(fresh.ID), setNewClock.current.clockHere); setNewClock.current = null }
  }
  if (view === 'list') {
    return (
      <div className="c3-setup-page" data-c3-page="list">
        <header className="c3-header"><h1>{t('desk.browse.alarmsTimers')}</h1></header>
        <div className="c3-listing">
          {alarms === null && !error && <Busy label={t('desk.browse.loading')} />}
          {error && <p className="c3-error">{error}</p>}
          {(alarms || []).map((a) => {
            const key = recurrenceKey(a.Recurrence)
            const days = new Set(recurrenceDays(a.Recurrence))
            const when = key === 'ON' ? [0, 1, 2, 3, 4, 5, 6].filter((d) => days.has(d)).map((d) => t(`desk.alarms.day.${d}`)).join(', ')
              : key === 'DAILY' ? t('c3.alarm.daily') : t(`desk.alarms.recurrence.${key}`)
            return (
              <Row key={a.ID} title={`${clock(a.StartTime)} (${t(a.Enabled === '1' ? 'win.alarm.on' : 'win.alarm.off')})`} disabled={busy}
                   sub={[a.scene_name || a.room, when].filter(Boolean).join(' - ')} onClick={() => setEditing(a)} />
            )
          })}
          {/* A new alarm is the last row, under the alarms there are. */}
          {alarms !== null && (
            <button type="button" className="c3-lens-row c3-row-add" disabled={busy || !zoneUuid || !rooms.length} onClick={() => setEditing('new')}>
              <span className="c3-row-lead" aria-hidden="true"><G.Plus size={22} /></span>
              <span className="c3-row-text"><span className="c3-row-title">{t('c3.alarm.new')}</span></span>
            </button>
          )}
        </div>
      </div>
    )
  }
  return (
    <div className="c3-setup-page" data-c3-page="menu">
      <header className="c3-header"><h1>{t('desk.browse.alarmsTimers')}</h1></header>
      <div className="c3-listing">
        <Row title={`${t('c3.alarm.viewClock')} (${now})`} onClick={onClock} />
        {everyRoom ? (
          <>
            {/* Every room with a timer running, then the room in hand if it has none, to set one. */}
            {sleeps.timers.filter((row) => zones[row.zone]).sort((a, b) => zones[a.zone].name.localeCompare(zones[b.zone].name)).map((row) => (
              <Row key={row.zone} title={`${t('desk.browse.sleepTimer')} (${clockText(row.seconds)})`} sub={zones[row.zone].name} onClick={() => setSleepOpen(row.zone)} />
            ))}
            {activeZone && !mine && <Row title={`${t('desk.browse.sleepTimer')} (${t('desk.sleep.off')})`} sub={activeZone.name} onClick={() => setSleepOpen(activeZone.uuid)} />}
          </>
        ) : (
          <Row title={`${t('desk.browse.sleepTimer')} (${mine ? clockText(mine.seconds) : t('desk.sleep.off')})`} disabled={!activeZone} onClick={() => activeZone && setSleepOpen(activeZone.uuid)} />
        )}
        <Row title={t('desk.browse.alarms')} trail={<span className="c3-dirtag">›</span>} onClick={() => setView('list')} />
      </div>
      {sleepOpen && zones[sleepOpen] && (
        <ChoiceBox title={t('c3.alarm.sleepHint')} value={sleeps.timers.some((row) => row.zone === sleepOpen) ? '' : 'off'} onClose={() => setSleepOpen(null)}
                   options={[{ value: 'off', label: t('desk.sleep.off') }, ...SLEEP_CHOICES.map((m) => ({ value: String(m), label: sleepLabel(t, m) }))]}
                   onPick={(next) => { const room = sleepOpen; setSleepOpen(null); if (next === 'off') sleeps.cancel(room); else sleeps.set(room, Number(next)) }} />
      )}
    </div>
  )
}
const setNewClock = { current: null }
