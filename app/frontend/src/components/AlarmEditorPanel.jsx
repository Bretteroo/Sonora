import React, { useCallback, useEffect, useRef, useState } from 'react'
import TimeField from './TimeField.jsx'
import { useI18n } from '../i18n/index.jsx'
import { useSystem } from '../lib/store.jsx'
import { api, browsePages, browseServicePages, followPages } from '../lib/api.js'
import { isPlayableLeaf } from '../lib/items.js'
import { ALARM_DAYS, alarmScenes, alarmToForm, formToDefinition } from '../lib/useAlarms.js'
import * as Icon from './Icons.jsx'
import MoreRows from './MoreRows.jsx'
import { useRowWindow, RowGap } from './RowWindow.jsx'
import './alarm.css'

// The alarm editor every theme but Windows shares (Windows has the app's own
// dialog): the same fields the Sonos apps offer, drawn with the theme's
// tokens. "Choose…" swaps the form for a music picker: Sonos Chime, Sonos
// Playlists, Imported Playlists and each service, browsed in place.
// `Select` is the dropdown the room is chosen with: the browser's by default, or a theme's own
// (Material Girl passes its exposed dropdown, which follows its menus).
// `TimeInput` is the field the alarm's time is set with: Sonora's stepper by default, or a
// theme's own (Material Girl passes its Material 3 time picker). The duration keeps the stepper,
// a length of time being no time of day.
// `heading`: false where the theme's own sheet already names the editor in its header, so
// "Add Alarm" is not said twice (Liquid Glass).
// `onPicker`: for a theme whose own top bar carries the music picker's actions (Material Girl's
// full-screen dialog). It is told { chosen, set, cancel } while the picker shows, and null when
// it closes; the picker then draws no buttons of its own.
export default function AlarmEditorPanel({ alarm = null, rooms, households, onCancel, onSave, busy = false, clock = null, formId = undefined, Select = 'select', TimeInput = TimeField, heading = true, onPicker = null }) {
  const { t, language } = useI18n()
  // 12 or 24; a theme that copies an app says which (the Mac app's is 24),
  // and otherwise the locale decides.
  const hours = clock || (new Intl.DateTimeFormat(language, { hour: 'numeric' }).resolvedOptions().hour12 ? 12 : 24)
  const [form, setForm] = useState(() => alarmToForm(alarm, rooms))
  const [picking, setPicking] = useState(false)
  const [pickerChosen, setPickerChosen] = useState(null)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const toggleDay = (d) => set({ once: false, days: form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d] })
  const pick = (item) => { set({ programUri: item.uri, programMetadata: item.metadata || '', musicTitle: item.title, scene: item.scene || '' }); setPicking(false) }
  useEffect(() => {
    if (!onPicker) return
    onPicker(picking ? { chosen: Boolean(pickerChosen), set: () => pickerChosen && pick(pickerChosen), cancel: () => setPicking(false) } : null)
  }, [picking, pickerChosen])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onPicker?.(null), [])  // eslint-disable-line react-hooks/exhaustive-deps
  const musicText = form.scene ? t('win.alarm.sceneMusic', { name: form.musicTitle }) : form.programUri === 'x-rincon-buzzer:0' ? t('win.alarm.chime') : form.musicTitle
  if (picking) {
    return (
      <div className="alarm-form">
        <AlarmMusicPicker room={rooms.find((r) => r.uuid === form.room) || rooms[0]} households={households}
                          onCancel={() => setPicking(false)} onPick={pick}
                          actions={!onPicker} onChosen={setPickerChosen} />
      </div>
    )
  }
  return (
    // `formId` lets a theme submit the form from a button of its own, outside it (Material Girl's
    // full-screen dialog puts Save in its top bar); a form with no room is not saved from there either.
    <form className="alarm-form" id={formId} onSubmit={(e) => { e.preventDefault(); if (busy || !form.room) return; onSave(formToDefinition(form)) }}>
      {heading && <h3>{alarm ? t('win.alarm.editTitle') : t('win.alarm.addTitle')}</h3>}
      <div className="alarm-grid">
        <label>{t('win.alarm.alarm')}</label>
        <div className="alarm-inline">
          <label><input type="radio" checked={form.enabled} onChange={() => set({ enabled: true })} /> {t('win.alarm.on')}</label>
          <label><input type="radio" checked={!form.enabled} onChange={() => set({ enabled: false })} /> {t('win.alarm.off')}</label>
        </div>
        <label>{t('desk.alarms.time')}</label>
        <div><TimeInput className="alarm-time" value={form.time} clock={hours} label={t('desk.alarms.time')} onChange={(time) => set({ time })} /></div>
        {!form.scene && <>
          <label>{t('desk.alarms.room')}</label>
          <div><Select value={form.room} onChange={(e) => set({ room: e.target.value })}>
            {rooms.map((r) => <option key={r.uuid} value={r.uuid}>{r.name}</option>)}
          </Select></div>
        </>}
        <label>{t('win.alarm.music')}</label>
        <div className="alarm-inline"><span className="alarm-music">{musicText}</span>
          <button type="button" className="alarm-btn" onClick={() => setPicking(true)}>{t('win.alarm.select')}</button></div>
        <label>{t('win.alarm.schedule')}</label>
        <div className="alarm-days">
          <label><input type="checkbox" checked={form.once} onChange={(e) => set({ once: e.target.checked })} /> {t('win.alarm.onceOnly')}</label>
          {ALARM_DAYS.map((d) => (
            <label key={d}><input type="checkbox" checked={!form.once && form.days.includes(d)} onChange={() => toggleDay(d)} /> {t(`win.alarm.day.${d}`)}</label>
          ))}
        </div>
        {!form.scene && <>
          <label>{t('win.alarm.volume')}</label>
          <div><input type="range" data-wheel-step="2" min="0" max="100" value={form.volume} onChange={(e) => set({ volume: Number(e.target.value) })} /> <span className="alarm-value">{form.volume}</span></div>
        </>}
        {!form.scene && <>
          <label>{t('win.alarm.duration')}</label>
          <div className="alarm-stack">
            <label><input type="checkbox" checked={form.noLimit} onChange={(e) => set({ noLimit: e.target.checked })} /> {t('win.alarm.noLimit')}</label>
            <TimeField className="alarm-time" value={form.duration} clock={24} disabled={form.noLimit}
                       label={t('win.alarm.duration')} onChange={(duration) => set({ duration })} />
            <label><input type="checkbox" checked={form.linked} onChange={(e) => set({ linked: e.target.checked })} /> {t('win.alarm.linked')}</label>
            <label><input type="checkbox" checked={form.shuffle} disabled={form.programUri === 'x-rincon-buzzer:0'} onChange={(e) => set({ shuffle: e.target.checked })} /> {t('win.alarm.shuffle')}</label>
          </div>
        </>}
      </div>
      <div className="alarm-actions">
        <button type="button" className="alarm-btn" onClick={onCancel}>{t('common.cancel')}</button>
        <button type="submit" className="alarm-btn alarm-btn-primary" disabled={busy || !form.room}>{t('common.ok')}</button>
      </div>
    </form>
  )
}

export function AlarmMusicPicker({ room, households, onCancel, onPick, actions = true, onChosen = null }) {
  const { t } = useI18n()
  useSystem()
  const [stack, setStack] = useState([])
  const [items, setItems] = useState([])
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(false)
  const [chosen, setChosen] = useState(null)
  const zone = room?.uuid
  const household = households.find((h) => h.zone_uuids?.includes(zone))
  useEffect(() => {
    api.services().then((r) => {
      const hh = (r.households || []).find((h) => h.household === household?.id)
      const list = [...(hh?.in_use || [])]
      // It comes with the system and needs no account, so it is offered whether or not anything
      // from it has been saved, as the Music menus have it.
      const tunein = (hh?.tunein ?? hh?.generation === 'S1') ? (hh.available || []).find((svc) => svc.id === 254) : null
      if (tunein && !list.some((svc) => svc.id === 254)) list.push(tunein)
      setServices(list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || (a.nickname || '').localeCompare(b.nickname || '')))
    }).catch(() => setServices([]))
  }, [household?.id])
  const node = stack[stack.length - 1] || null
  useEffect(() => { onChosen?.(chosen) }, [chosen])  // eslint-disable-line react-hooks/exhaustive-deps
  const following = useRef(null)
  const more = useCallback(() => following.current?.more(), [])
  useEffect(() => {
    setChosen(null)
    if (!node) { setItems([]); return undefined }
    let canceled = false
    setLoading(true)
    if (node.scenes) {
      api.scenes().then((r) => { if (!canceled) { setItems(alarmScenes(r)); setLoading(false) } })
        .catch(() => { if (!canceled) { setItems([]); setLoading(false) } })
      return () => { canceled = true }
    }
    // The first page at once, the next when the list is scrolled to its end.
    const pager = node.service
      ? browseServicePages(node.service, { zone, item: node.item ?? 'root', account: node.account || '' })
      : browsePages(node.id, { zone })
    const follow = followPages(pager, (r, first) => {
      if (canceled) return
      if (first) { setItems(r.items || []); setLoading(false) }
      else setItems((prev) => [...prev, ...(r.items || [])])
    }, (exc, first) => { if (!canceled && first) { setItems([]); setLoading(false) } })
    following.current = follow
    return () => { canceled = true; follow.stop() }
  }, [node, zone, household?.id])
  const roots = [
    { id: '__chime', title: t('win.alarm.chime'), leaf: true, uri: 'x-rincon-buzzer:0', metadata: '' },
    { id: 'SQ:', title: t('desk.browse.playlists') },
    { id: '__scenes', title: t('win.alarm.sonoraScenes'), scenes: true },
    { id: 'A:PLAYLISTS', title: t('win.alarm.importedPlaylists') },
    // One row to an account, named where the service has several.
    ...services.map((s) => ({ id: `svc:${s.id}:${s.account_id ?? ''}`, service: s.id, account: s.account_id ?? '',
                              title: s.nickname && services.filter((other) => other.id === s.id).length > 1 ? `${s.name} (${s.nickname})` : s.name })),
  ]
  const rows = node ? items : roots
  // A long list is drawn in part: the rows near the ones on screen.
  const list = useRef(null)
  const drawn = useRowWindow(list, loading ? 0 : rows.length, { rows: '.alarm-picker-row' })
  const isLeaf = (row) => Boolean(row.leaf) || (Boolean(node) && Boolean(row.uri) && (isPlayableLeaf(row) || row.is_container))
  const open = (row) => {
    if (isLeaf(row)) { setChosen(row); return }
    if (row.scenes) { setStack([...stack, { id: row.id, title: row.title, scenes: true }]); return }
    if (row.service) { setStack([...stack, { id: row.id, title: row.title, service: row.service, item: 'root', account: row.account }]); return }
    if (node?.service) { setStack([...stack, { ...node, id: row.id, title: row.title, item: row.id }]); return }
    setStack([...stack, { id: row.id, title: row.title }])
  }
  return (
    <>
      <h3>{t('win.alarm.browseTitle')}</h3>
      <div className="alarm-picker">
        <div className="alarm-picker-head">
          {stack.length > 0 && <button type="button" className="alarm-picker-back" onClick={() => setStack(stack.slice(0, -1))}><Icon.ChevronLeft /></button>}
          <span>{node ? node.title : t('win.alarm.alarmMusic')}</span>
        </div>
        <div className="alarm-picker-list" role="listbox" ref={list}>
          {loading && <p className="alarm-note">{t('desk.browse.loading')}</p>}
          <RowGap lead height={drawn.lead} rows={drawn.from} />
          {!loading && rows.slice(drawn.from, drawn.to).map((row, at) => (
            <button key={`${row.id}-${drawn.from + at}`} type="button" role="option" aria-selected={chosen?.id === row.id}
                    className="alarm-picker-row" onClick={() => open(row)} onDoubleClick={() => { if (isLeaf(row)) onPick(row) }}>
              <span>{row.title}</span>{!isLeaf(row) && <Icon.ChevronRight />}
            </button>
          ))}
          <RowGap height={drawn.tail} />
          {!loading && node && <MoreRows onMore={more} count={items.length} />}
        </div>
      </div>
      {actions && (
        <div className="alarm-actions">
          <button type="button" className="alarm-btn" onClick={onCancel}>{t('common.cancel')}</button>
          <button type="button" className="alarm-btn alarm-btn-primary" disabled={!chosen} onClick={() => chosen && onPick(chosen)}>{t('win.alarm.setMusic')}</button>
        </div>
      )}
    </>
  )
}
