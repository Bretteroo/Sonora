import React, { useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { useAlarms, recurrenceKey, recurrenceDays } from '../../frontend/src/lib/useAlarms.js'
import { useSleepTimers, SLEEP_CHOICES, sleepLabel, clockText } from '../../frontend/src/lib/useSleepTimer.js'
import AlarmEdit from './AlarmEdit.jsx'
import { Confirm, Busy, Row, ChoiceBox } from './kit.jsx'
import { SubBar } from './pages.jsx'
import { useBack } from './back.js'
import { householdOf } from './house.js'
import { setShowsClock } from './prefs.js'

// Alarms, from the Music Menu: the clock, the sleep timer of the room in hand, and the alarms
// of its system. The alarms are a list, each its time and whether it is on, with New Alarm on
// a dark bar under them; a touch on one opens it to be changed.

export default function ClockProgram({ households, zones, activeZone, onClock }) {
  const { t, language } = useI18n()
  const { zoneList } = useSystem()
  const household = (activeZone && householdOf(households, activeZone.uuid)) || households[0] || null
  const zoneUuid = household?.zone_uuids?.find((u) => zones[u]) || ''
  const { alarms, error, busy, remove, create, update, clock } = useAlarms(zoneUuid)
  const rooms = zoneList.filter((z) => household?.zone_uuids.includes(z.uuid)).sort((a, b) => a.name.localeCompare(b.name))
  const [view, setView] = useState('menu')
  const [editing, setEditing] = useState(null)
  const [refused, setRefused] = useState('')
  const [sleepOpen, setSleepOpen] = useState(false)
  useBack(() => setView('menu'), view === 'list' && !editing)
  const sleeps = useSleepTimers()
  const mine = activeZone ? sleeps.timers.find((row) => row.zone === activeZone.uuid) : null
  const now = new Date().toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })

  if (editing) {
    const alarm = editing === 'new' ? null : editing
    return (
      <>
        <AlarmEdit alarm={alarm} rooms={rooms} household={household} busy={busy} clock={clock} defaultRoom={activeZone?.uuid || ''} onClose={() => setEditing(null)}
                   onDelete={async () => { await remove(alarm.ID); setEditing(null) }}
                   onSave={async (definition, clockHere) => {
                     const before = new Set((alarms || []).map((a) => a.ID))
                     const no = alarm ? await update(alarm.ID, definition) : await create(definition)
                     if (no) { setRefused(no); return }
                     if (alarm) setShowsClock(alarm.ID, clockHere)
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
    if (fresh) { setShowsClock(fresh.ID, setNewClock.current.clockHere); setNewClock.current = null }
  }
  if (view === 'list') {
    return (
      <div className="cr-setup-page cr-has-subbar">
        <header className="cr-header"><h1>{t('desk.browse.alarms')}</h1></header>
        <div className="cr-listing">
          {alarms === null && !error && <Busy label={t('desk.browse.loading')} />}
          {error && <p className="cr-error">{error}</p>}
          {alarms?.length === 0 && <p className="cr-announce">{t('cr.alarm.empty')}</p>}
          {(alarms || []).map((a) => {
            const key = recurrenceKey(a.Recurrence)
            const days = new Set(recurrenceDays(a.Recurrence))
            const when = key === 'ON' ? [0, 1, 2, 3, 4, 5, 6].filter((d) => days.has(d)).map((d) => t(`desk.alarms.day.${d}`)).join(', ')
              : key === 'DAILY' ? t('cr.alarm.daily') : t(`desk.alarms.recurrence.${key}`)
            return (
              <Row key={a.ID} title={`${clock(a.StartTime)} (${t(a.Enabled === '1' ? 'win.alarm.on' : 'win.alarm.off')})`} disabled={busy}
                   sub={[a.scene_name || a.room, when].filter(Boolean).join(' - ')} onClick={() => setEditing(a)} />
            )
          })}
        </div>
        <SubBar float keys={[{ text: t('cr.alarm.new'), disabled: busy || !zoneUuid || !rooms.length, onPress: () => setEditing('new') }]} />
      </div>
    )
  }
  return (
    <div className="cr-setup-page">
      <header className="cr-header"><h1>{t('desk.browse.alarms')}</h1></header>
      <div className="cr-listing">
        <Row title={`${t('cr.alarm.viewClock')} (${now})`} onClick={onClock} />
        <Row title={`${t('desk.browse.sleepTimer')} (${mine ? clockText(mine.seconds) : t('desk.sleep.off')})`} disabled={!activeZone} onClick={() => setSleepOpen(true)} />
        <Row title={t('desk.browse.alarms')} trail={<span className="cr-dirtag">›</span>} onClick={() => setView('list')} />
      </div>
      {sleepOpen && activeZone && (
        <ChoiceBox title={t('cr.alarm.sleepHint')} value={mine ? '' : 'off'} onClose={() => setSleepOpen(false)}
                   options={[{ value: 'off', label: t('desk.sleep.off') }, ...SLEEP_CHOICES.map((m) => ({ value: String(m), label: sleepLabel(t, m) }))]}
                   onPick={(next) => { setSleepOpen(false); if (next === 'off') sleeps.cancel(activeZone.uuid); else sleeps.set(activeZone.uuid, Number(next)) }} />
      )}
    </div>
  )
}
const setNewClock = { current: null }
