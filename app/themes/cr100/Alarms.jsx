import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../../frontend/src/lib/api.js'
import { useAlarms, alarmToForm, formToDefinition, recurrenceOf } from '../../frontend/src/lib/useAlarms.js'
import { useSleepTimer, durationSeconds } from '../../frontend/src/lib/useSleepTimer.js'
import { zoneLabel } from '../../frontend/src/lib/timezones.js'
import { nav } from './nav.js'
import { menu, msg, picker, checklist, spinner, slider } from './popups.jsx'
import ListView, { useBrowse } from './ListView.jsx'
import { showsClock, setShowsClock } from './prefs.js'

// Clock and Alarms, a list of the Music menu like any other: the clock, the music's sleep timer,
// the alarms and the page that edits one, and the date and time. A setting is a row that reads
// "Name (value)"; OK on it brings up its choices.

const pad = (n) => String(n).padStart(2, '0')
/** "7:05 AM" or "7:05", as the household's clock is set. */
export function clockText(hhmm, twelve, t) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number)
  return twelve ? `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? t('c1.am') : t('c1.pm')}` : `${h}:${pad(m)}`
}

/** The household's clock and its settings, read through a room and again every half minute. */
export function useTime(hzone) {
  const [data, setData] = useState(null)
  const load = useCallback(() => { if (hzone) api.timeSettings(hzone).then(setData).catch(() => {}) }, [hzone])
  useEffect(() => { setData(null); load(); const id = setInterval(load, 30000); return () => clearInterval(id) }, [load])
  const apply = async (patch) => { try { setData(await api.setTime({ zone: hzone, ...patch })); return true } catch (exc) { msg(exc.message || ''); return false } }
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(data?.local || '')
  return { data, apply, twelve: data?.time_format !== '24H', parts: m ? { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]), hh: Number(m[4]), mi: Number(m[5]) } : null }
}

/** The time setter: hour and minute, with AM and PM where the clock is a twelve-hour one.
 *  Answers "HH:MM", or null. */
export async function askTime(hhmm, twelve, t) {
  const [h, m] = String(hhmm || '07:00').split(':').map(Number)
  const minutes = Array.from({ length: 60 }, (_, i) => pad(i))
  if (twelve) {
    const got = await spinner({ columns: [
      { values: Array.from({ length: 12 }, (_, i) => String(i + 1)), index: (h + 11) % 12, wrap: true },
      { values: minutes, index: m, wrap: true },
      { values: [t('c1.am'), t('c1.pm')], index: h < 12 ? 0 : 1, wrap: false, wide: true },
    ] })
    if (!got) return null
    return `${pad(((got[0] + 1) % 12) + (got[2] ? 12 : 0))}:${pad(got[1])}`
  }
  const got = await spinner({ columns: [{ values: Array.from({ length: 24 }, (_, i) => pad(i)), index: h, wrap: true }, { values: minutes, index: m, wrap: true }] })
  return got ? `${pad(got[0])}:${pad(got[1])}` : null
}

// --- Clock and Alarms ----------------------------------------------------------------------------
function ClockMenuNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t, hzone, coordinator } = ctx
  const time = useTime(hzone)
  const sleep = useSleepTimer(coordinator?.uuid)
  const [, setTick] = useState(0)
  useEffect(() => { const id = setInterval(() => setTick((v) => v + 1), 1000); return () => clearInterval(id) }, [])
  const left = durationSeconds(sleep.remaining)
  const mins = left > 0 ? Math.floor((left - 1) / 60) + 1 : 0
  const setSleep = async () => {
    const choices = [0, 15, 30, 45, 60, 120]
    const pick = await menu({ prompt: t('c1.sleepPrompt'), rows: [t('c1.off'), t('c1.mins15'), t('c1.mins30'), t('c1.mins45'), t('c1.hour1'), t('c1.hours2')], initial: 4 })
    if (pick != null) sleep.set(choices[pick] || null)
  }
  const rows = [
    { title: time.parts ? t('c1.viewClockAt', { time: clockText(`${time.parts.hh}:${time.parts.mi}`, time.twelve, t) }) : t('c1.viewClock'), ok: () => nav.clock(true) },
    { title: mins > 1 ? t('c1.sleepMins', { n: mins }) : mins === 1 ? t('c1.sleepMin') : t('c1.sleepOff'), ok: setSleep },
    { title: t('c1.alarms'), more: true, ok: () => ctx.push({ kind: 'alarms', title: t('c1.alarms') }) },
    { title: t('c1.dateTime'), more: true, ok: () => ctx.push({ kind: 'datetime', title: t('c1.dateTime') }) },
  ]
  return <ListView node={node} title={node.title} rows={rows} {...view} />
}

// --- the alarms ----------------------------------------------------------------------------------
function AlarmsNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t, hzone, zones, household } = ctx
  const { alarms, remove } = useAlarms(hzone)
  const time = useTime(hzone)
  const list = (alarms || []).filter((a) => !a.scene)
  const rows = list.map((alarm) => ({
    title: t('c1.alarmRow', { state: alarm.Enabled === '1' ? t('c1.on') : t('c1.off'), time: clockText((alarm.StartTime || '').slice(0, 5), time.twelve, t), room: zones[alarm.RoomUUID]?.name || t('c1.noRoom') }),
    more: true,
    ok: () => ctx.push({ kind: 'alarm', title: t('c1.alarm'), alarm }),
  }))
  const current = list[node.sel ?? 0]
  const del = async () => {
    if (!current) return
    const pick = await menu({ prompt: t('c1.confirmDeleteAlarm'), rows: [t('c1.yes'), t('c1.no')] })
    if (pick === 0) remove(current.ID)
  }
  return (
    <ListView node={node} title={node.title} rows={rows} loading={alarms === null} empty={t('c1.noAlarms')} hideQueue
              soft2={{ label: t('c1.newAlarm'), run: () => ctx.push({ kind: 'alarm', title: t('c1.newAlarm'), alarm: null, rooms: household?.zone_uuids || [] }) }}
              soft3={rows.length ? { label: t('c1.deleteAlarm'), run: del } : { label: '', run: null }} {...view} />
  )
}

const DAYS = [1, 2, 3, 4, 5, 6, 0]
function frequencyText(form, t, language) {
  if (form.once || !form.days.length) return t('c1.once')
  if (form.days.length === 7) return t('c1.daily')
  const names = new Intl.DateTimeFormat(language, { weekday: 'short' })
  return DAYS.filter((d) => form.days.includes(d)).map((d) => names.format(new Date(2024, 0, 7 + d))).join(', ')
}
function durationText(form, t) {
  if (form.noLimit) return t('c1.noLimit')
  const [h, m] = form.duration.split(':').map(Number)
  return h === 0 ? t('c1.minsN', { n: m }) : h === 1 ? t('c1.hour1') : t('c1.hoursN', { n: h })
}

function AlarmNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t, hzone, zones, household, coordinator, common } = ctx
  const { create, update } = useAlarms(hzone)
  const time = useTime(hzone)
  const [, setTick] = useState(0)
  const rooms = useMemo(() => (household?.zone_uuids || []).map((u) => zones[u]).filter((z) => z && !z.local).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })), [household, zones])
  if (!node.form) {
    node.form = alarmToForm(node.alarm, rooms, coordinator?.uuid || '')
    // A new alarm rings every day, shuffled, and shows the clock here.
    if (!node.alarm) { node.form.once = false; node.form.shuffle = true }
    node.clockHere = node.alarm ? showsClock(node.alarm.ID) : true
    node.changed = false
  }
  const form = node.form
  const set = (patch) => { Object.assign(form, patch); node.changed = true; setTick((v) => v + 1) }
  const save = async () => {
    const definition = formToDefinition(form)
    const refused = node.alarm ? await update(node.alarm.ID, definition) : await create(definition)
    if (refused) { msg(refused, { ms: 10000 }); return false }
    if (node.alarm) setShowsClock(node.alarm.ID, node.clockHere)
    node.changed = false
    return true
  }
  // Leaving with something changed: asked first, whichever key leaves.
  node.guard = async (then) => {
    if (!node.changed) { then(); return }
    const pick = await menu({ prompt: t('c1.alarmSaveAsk'), rows: [t('c1.yes'), t('c1.no')] })
    if (pick == null) return
    if (pick === 0 && !await save()) return
    node.changed = false
    then()
  }
  node.set = set
  // The third soft key is the editor's everywhere under it, the music chooser and
  // the lists below it included; saving from there closes the editor too.
  node.saveKey = { label: t('c1.saveAlarm'), run: async () => { if (await save()) ctx.popBefore(node.key) } }
  const room = zones[form.room]
  const musicTitle = form.programUri === 'x-rincon-buzzer:0' ? t('c1.sonosChime') : (form.musicTitle || '')
  const rows = [
    { title: t('c1.alarmEnable', { v: form.enabled ? t('c1.on') : t('c1.off') }), ok: async () => { const p = await menu({ rows: [t('c1.on'), t('c1.off')], initial: form.enabled ? 0 : 1 }); if (p != null) set({ enabled: p === 0 }) } },
    { title: t('c1.timeRow', { v: clockText(form.time, time.twelve, t) }), ok: async () => { const v = await askTime(form.time, time.twelve, t); if (v) set({ time: v }) } },
    { title: form.linked ? t('c1.roomLinked', { v: room?.name || t('c1.noRoom') }) : t('c1.roomRow', { v: room?.name || t('c1.noRoom') }),
      ok: async () => { const p = await picker({ title: t('c1.alarmRoomPrompt'), rows: rooms.map((z) => z.name), zone: true, initial: Math.max(0, rooms.findIndex((z) => z.uuid === form.room)) }); if (p?.index != null && rooms[p.index]) set({ room: rooms[p.index].uuid }) } },
    { title: musicTitle ? t('c1.musicRow', { v: musicTitle }) : t('c1.musicPlain'), more: true, ok: () => ctx.push({ kind: 'alarmMusic', title: t('c1.alarmSelectMusic'), editor: node }) },
    { title: t('c1.freqRow', { v: frequencyText(form, t, common.language) }), ok: async () => {
      const marks = [form.once || !form.days.length, ...DAYS.map((d) => !form.once && form.days.includes(d))]
      let kept = marks.slice(1)
      const got = await checklist({
        title: t('c1.frequency'), cancel: t('common.cancel'), accept: t('c1.accept'), checked: marks,
        rows: [t('c1.once'), ...DAYS.map((d) => t('c1.every', { day: new Intl.DateTimeFormat(common.language, { weekday: 'long' }).format(new Date(2024, 0, 7 + d)) }))],
        // Once clears the days and remembers them; unticked, it puts them back (or ticks them
        // all); with no day left ticked, Once ticks itself.
        toggle: (prev, i) => {
          const next = [...prev]
          if (i === 0) {
            if (!prev[0]) { kept = prev.slice(1); return [true, false, false, false, false, false, false, false] }
            const back = kept.some(Boolean) ? kept : [true, true, true, true, true, true, true]
            return [false, ...back]
          }
          next[i] = !prev[i]
          next[0] = !next.slice(1).some(Boolean)
          return next
        },
      })
      if (got) set({ once: got[0], days: DAYS.filter((_, i) => got[i + 1]) })
    } },
    // The slider counts 0 to 50 and the alarm keeps twice what it reads, so one click of the wheel is two points of volume.
    { title: t('c1.volume'), ok: () => slider({ title: t('c1.volume'), min: 0, max: 50, value: Math.round((form.volume ?? 0) / 2), minLabel: t('c1.min'), maxLabel: t('c1.max'), centered: true, onChange: (v) => set({ volume: v * 2 }) }) },
    { title: t('c1.advanced'), more: true, ok: () => ctx.push({ kind: 'alarmAdv', title: t('c1.advanced'), editor: node }) },
  ]
  const done = async () => { if (await save()) ctx.pop() }
  return <ListView node={node} title={node.title} rows={rows} hideQueue soft3={{ label: t('c1.saveAlarm'), run: done }} onBack={() => node.guard(() => ctx.pop())} {...view} />
}

function AlarmAdvancedNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t } = ctx
  const editor = node.editor
  const form = editor.form
  const [, setTick] = useState(0)
  const set = (patch) => { editor.set(patch); setTick((v) => v + 1) }
  const yesNo = async (prompt, now) => { const p = await menu({ prompt, rows: [t('c1.yes'), t('c1.no')], initial: now ? 0 : 1 }); return p == null ? null : p === 0 }
  const lengths = [['00:15', 'c1.mins15'], ['00:30', 'c1.mins30'], ['00:45', 'c1.mins45'], ['01:00', 'c1.hour1'], ['02:00', 'c1.hours2'], ['', 'c1.noLimit']]
  const rows = [
    { title: t('c1.durationRow', { v: durationText(form, t) }), ok: async () => {
      const at = form.noLimit ? 5 : lengths.findIndex(([v]) => v === form.duration)
      const p = await menu({ prompt: t('c1.durationAsk'), rows: lengths.map(([, key]) => t(key)), initial: at < 0 ? 4 : at })
      if (p != null) set(p === 5 ? { noLimit: true } : { noLimit: false, duration: lengths[p][0] })
    } },
    { title: t('c1.linkedRow', { v: form.linked ? t('c1.yes') : t('c1.no') }), ok: async () => { const v = await yesNo(t('c1.linkedAsk'), form.linked); if (v != null) set({ linked: v }) } },
    { title: t('c1.showClockRow', { v: editor.clockHere ? t('c1.yes') : t('c1.no') }), ok: async () => { const v = await yesNo(t('c1.showClockAsk'), editor.clockHere); if (v != null) { editor.clockHere = v; set({}) } } },
    { title: t('c1.shuffleRow', { v: form.shuffle ? t('c1.yes') : t('c1.no') }), ok: async () => { const p = await menu({ rows: [t('c1.yes'), t('c1.no')], initial: form.shuffle ? 0 : 1 }); if (p != null) set({ shuffle: p === 0 }) } },
  ]
  return <ListView node={node} title={node.title} rows={rows} hideQueue soft3={{ label: '', run: null }} {...view} />
}

function AlarmMusicNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t, services } = ctx
  const editor = node.editor
  const choose = async (item) => {
    // The box is taken with OK; anything else leaves the alarm as it was.
    const key = await msg(t('c1.alarmMusicOk'), { ms: 10000 })
    if (key !== 'ok') return
    editor.set({ programUri: item.uri, programMetadata: item.metadata || '', musicTitle: item.title || '' })
    ctx.popTo('alarm')
  }
  const pick = (extra = {}) => ({ choose, soft3: editor.saveKey, ...extra })
  const rows = [
    { title: t('c1.sonosChime'), ok: () => choose({ uri: 'x-rincon-buzzer:0', metadata: '', title: '' }) },
    { title: t('desk.browse.playlists'), more: true, ok: () => ctx.push({ kind: 'content', id: 'SQ:', title: t('desk.browse.playlists'), pick: pick({ leaves: true }) }) },
    { title: t('c1.lib.imported'), more: true, ok: () => ctx.push({ kind: 'content', id: 'A:PLAYLISTS', title: t('c1.lib.imported'), pick: pick({ leaves: true }) }) },
    // The services the controller took alarm music from, where the household has them: a row to an
    // account, named as the Music menu names it.
    ...services.filter((s) => /^(pandora|siriusxm|sirius|napster|rhapsody)/i.test(s.name || '')).map((s) => {
      const title = s.nickname && services.filter((other) => other.id === s.id).length > 1 ? `${s.name} (${s.nickname})` : s.name
      return { title, more: true, ok: () => ctx.push({ kind: 'content', id: `svc:${s.id}:${s.account_id ?? ''}`, title, service: s.id, item: 'root', account: s.account_id ?? '', pick: pick({ depth: 'any' }) }) }
    }).sort((a, b) => a.title.localeCompare(b.title)),
    ...(services.some((s) => s.id === 254) ? [{ title: t('c1.favoriteStations'), more: true, ok: () => ctx.push({ kind: 'content', id: 'R:0/0', title: t('c1.favoriteStations'), pick: pick() }) }] : []),
  ]
  // Nowhere in the alarm-music branch does the Play key reach the room.
  return <ListView node={node} title={node.title} rows={rows} hideQueue soft3={editor.saveKey}
                   onKey={(key) => (key === 'play' ? true : undefined)} {...view} />
}

// --- date and time -------------------------------------------------------------------------------
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
function DateTimeNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t, hzone } = ctx
  const time = useTime(hzone)
  const d = time.data
  const p = time.parts
  const internet = Boolean(d?.server_fixed || d?.server)
  const zone = d?.zones?.find((z) => z.index === d.index)
  const onOff = (v) => (v ? t('c1.on') : t('c1.off'))
  const dateText = !p ? t('c1.notSet') : d.date_format === 'DMY' ? `${p.d}/${p.mo}/${p.y}` : d.date_format === 'YMD' ? `${p.y}/${p.mo}/${p.d}` : `${p.mo}/${p.d}/${p.y}`
  const fromNet = () => msg(t('c1.setFromInternet'), { ms: 4000 })
  const rows = !d ? [] : [
    { title: t('c1.tzRow', { v: zone ? zoneLabel(zone) : t('c1.notSet') }), ok: async () => {
      const got = await picker({ title: t('c1.tzPrompt'), rows: d.zones.map(zoneLabel), zone: true, initial: Math.max(0, d.zones.findIndex((z) => z.index === d.index)) })
      if (got?.index != null && d.zones[got.index]) time.apply({ index: d.zones[got.index].index })
    } },
    ...(zone?.dst ? [{ title: t('c1.dstRow', { v: onOff(d.auto_dst) }), ok: async () => { const pick = await menu({ prompt: t('c1.dstAsk'), rows: [t('c1.on'), t('c1.off')], initial: d.auto_dst ? 0 : 1 }); if (pick != null) time.apply({ auto_dst: pick === 0 }) } }] : []),
    ...(d.server_fixed ? [] : [{ title: t('c1.internetRow', { v: onOff(internet) }), ok: async () => { const pick = await menu({ rows: [t('c1.on'), t('c1.off')], initial: internet ? 0 : 1 }); if (pick != null) time.apply({ internet_time: pick === 0 }) } }]),
    { title: t('c1.dateRow', { v: dateText }), ok: async () => {
      if (internet) { fromNet(); return }
      const years = Array.from({ length: 100 }, (_, i) => String(2000 + i))
      const lastDay = (v) => new Date(2000 + v[2], v[0] + 1, 0).getDate()
      const got = await spinner({
        columns: [{ values: MONTHS.map((m) => t(`c1.month.${m}`)), index: (p?.mo || 1) - 1, wrap: false, wide: true }, { values: Array.from({ length: 31 }, (_, i) => String(i + 1)), index: (p?.d || 1) - 1, wrap: false }, { values: years, index: (p?.y || 2001) - 2000, wrap: false, wide: true }],
        fix: (v) => [v[0], Math.min(v[1], lastDay(v) - 1), v[2]],
      })
      if (got) time.apply({ desired_time: `${2000 + got[2]}-${pad(got[0] + 1)}-${pad(got[1] + 1)} ${pad(p?.hh ?? 12)}:${pad(p?.mi ?? 0)}:00` })
    } },
    { title: t('c1.timeRow', { v: p ? clockText(`${p.hh}:${p.mi}`, time.twelve, t) : t('c1.notSet') }), ok: async () => {
      if (internet) { fromNet(); return }
      const v = await askTime(p ? `${p.hh}:${p.mi}` : '12:00', time.twelve, t)
      if (v && p) time.apply({ desired_time: `${p.y}-${pad(p.mo)}-${pad(p.d)} ${v}:00` })
    } },
    { title: t('c1.dateFormatRow', { v: t(`c1.fmt.${(d.date_format || 'MDY').toLowerCase()}`) }), ok: async () => { const all = ['MDY', 'DMY', 'YMD']; const pick = await menu({ rows: all.map((f) => t(`c1.fmt.${f.toLowerCase()}`)), initial: Math.max(0, all.indexOf(d.date_format)) }); if (pick != null) time.apply({ date_format: all[pick] }) } },
    { title: t('c1.timeFormatRow', { v: time.twelve ? t('c1.fmt.12h') : t('c1.fmt.24h') }), ok: async () => { const pick = await menu({ rows: [t('c1.fmt.12h'), t('c1.fmt.24h')], initial: time.twelve ? 0 : 1 }); if (pick != null) time.apply({ time_format: pick === 0 ? '12H' : '24H' }) } },
  ]
  return <ListView node={node} title={node.title} rows={rows} loading={!d} {...view} />
}

export const CLOCK_NODES = { clock: ClockMenuNode, alarms: AlarmsNode, alarm: AlarmNode, alarmAdv: AlarmAdvancedNode, alarmMusic: AlarmMusicNode, datetime: DateTimeNode }
