import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { api, browsePages, browseServicePages, followPages } from '../../frontend/src/lib/api.js'
import { alarmToForm, formToDefinition, recurrenceOf, recurrenceKey } from '../../frontend/src/lib/useAlarms.js'
import { isPlayableLeaf } from '../../frontend/src/lib/items.js'
import { readLibraryPrefs, libraryRows } from '../../frontend/src/lib/libraryPrefs.js'
import Art from '../../frontend/src/components/Art.jsx'
import MoreRows from '../../frontend/src/components/MoreRows.jsx'
import { useRowWindow, RowGap } from '../../frontend/src/components/RowWindow.jsx'
import { Window, Row, SetRow, Confirm, Busy, Tick, SvcImg } from './kit.jsx'
import { Page, PickerPage, SliderPop, SubBar } from './pages.jsx'
import { useBack } from './back.js'
import { showsClock } from './prefs.js'
import { genericArt, useServices } from './house.js'

// An alarm, set the controller's way: a list of what it is made of, each row its name with
// what it is set to in brackets ("Time (7:00 AM)"), a touch opening the choice; and under the
// list a dark bar to save the alarm or delete it. The lesser settings are a list of their own
// behind Advanced.

// How long an alarm plays: the lengths the controller offers.
const LENGTHS = ['00:15', '00:30', '00:45', '01:00', '02:00']
const WEEK = [0, 1, 2, 3, 4, 5, 6]

export default function AlarmEdit({ alarm, rooms, household, busy, clock, defaultRoom = '', onClose, onSave, onDelete }) {
  const { t, language } = useI18n()
  // A new alarm opens on the room in hand, which is the room the music would play in.
  const [form, setForm] = useState(() => alarmToForm(alarm, rooms, defaultRoom))
  const [clockHere, setClockHere] = useState(() => (alarm ? showsClock(alarm.ID) : true))
  const [changed, setChanged] = useState(!alarm)
  const [open, setOpen] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setChanged(true) }
  const hour12 = Boolean(new Intl.DateTimeFormat(language, { hour: 'numeric' }).resolvedOptions().hour12)
  const key = recurrenceKey(recurrenceOf(form))
  const when = key === 'ONCE' ? t('desk.alarms.recurrence.ONCE') : key === 'DAILY' ? t('cr.alarm.daily')
    : WEEK.filter((d) => form.days.includes(d)).map((d) => t(`desk.alarms.day.${d}`)).join(', ')
  const music = form.scene ? form.musicTitle : form.programUri === 'x-rincon-buzzer:0' ? t('win.alarm.chime') : (form.musicTitle || t('win.alarm.chime'))
  const lengthLabel = (hhmm) => { const m = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)); return m < 60 ? t('desk.sleep.minutes', { count: m }) : t.plural('desk.sleep.hours', m / 60) }
  const lengths = [...new Set([...LENGTHS, form.duration])].sort()
  const room = rooms.find((r) => r.uuid === form.room)
  const save = () => onSave(formToDefinition(form), clockHere)
  // Back out of the lesser settings first; out of an alarm that was changed, only once asked.
  const leave = () => {
    if (advanced) { setAdvanced(false); return }
    if (changed) setOpen('leave'); else onClose()
  }
  useBack(leave)
  const onOff = [{ value: 'on', label: t('win.alarm.on') }, { value: 'off', label: t('win.alarm.off') }]
  const flag = (label, value, change) => (
    <SetRow label={label} shown={t(value ? 'win.alarm.on' : 'win.alarm.off')} value={value ? 'on' : 'off'} options={onOff} onPick={(next) => change(next === 'on')} />
  )
  const time = clock ? clock(`${form.time}:00`) : form.time
  return (
    <div className="cr-setup-page cr-has-subbar">
      <header className="cr-header"><h1>{advanced ? t('desk.library.advanced') : t('cr.alarm.header', { time })}</h1></header>
      {advanced ? (
        <div className="cr-listing">
          <SetRow label={t('win.alarm.duration')} shown={form.noLimit ? t('win.alarm.noLimit') : lengthLabel(form.duration)} value={form.noLimit ? 'none' : form.duration}
                  options={[...lengths.map((v) => ({ value: v, label: lengthLabel(v) })), { value: 'none', label: t('win.alarm.noLimit') }]}
                  onPick={(next) => (next === 'none' ? set({ noLimit: true }) : set({ noLimit: false, duration: next }))} />
          {flag(t('desk.room.autoplayLinked'), form.linked, (on) => set({ linked: on }))}
          {flag(t('cr.alarm.showClock'), clockHere, (on) => { setClockHere(on); setChanged(true) })}
          {flag(t('win.alarm.shuffle'), form.shuffle, (on) => set({ shuffle: on }))}
        </div>
      ) : (
        <div className="cr-listing">
          {flag(t('win.alarm.alarm'), form.enabled, (on) => set({ enabled: on }))}
          <Row title={`${t('desk.alarms.time')} (${time})`} onClick={() => setOpen('time')} />
          <SetRow label={t('desk.alarms.room')} shown={room?.name || ''} value={form.room} options={rooms.map((r) => ({ value: r.uuid, label: r.name }))} onPick={(next) => set({ room: next })} />
          <Row title={`${t('win.alarm.music')} (${music})`} onClick={() => setOpen('music')} />
          <Row title={`${t('cr.alarm.frequency')} (${when})`} onClick={() => setOpen('days')} />
          <Row title={t('win.alarm.volume')} onClick={() => setOpen('volume')} />
          <Row title={t('desk.library.advanced')} trail={<span className="cr-dirtag">›</span>} onClick={() => setAdvanced(true)} />
        </div>
      )}
      <SubBar float keys={[{ text: t('cr.alarm.save'), disabled: busy || !form.room, onPress: save },
                           alarm && { text: t('desk.alarms.deleteTitle'), disabled: busy, onPress: () => setOpen('delete') }]} />
      {open === 'time' && (
        <PickerPage title={t('cr.alarm.timeTitle')} value={form.time} hour12={hour12} onClose={() => setOpen('')} onDone={(next) => { setOpen(''); set({ time: next }) }} />
      )}
      {open === 'volume' && <SliderPop title={t('cr.alarm.volumeTitle')} value={form.volume} onClose={() => setOpen('')} onCommit={(volume) => set({ volume })} />}
      {open === 'days' && <FrequencyPage form={form} onClose={() => setOpen('')} onDone={(patch) => { setOpen(''); set(patch) }} />}
      {open === 'music' && (
        <MusicPicker room={room || rooms[0]} household={household} onClose={() => setOpen('')}
                     onPick={(item) => { setOpen(''); set({ programUri: item.uri, programMetadata: item.metadata || '', musicTitle: item.title, scene: '' }) }} />
      )}
      {open === 'delete' && (
        <Confirm title={t('cr.alarm.deleteAsk')} action={t('desk.alarms.delete')} disabled={busy} onClose={() => setOpen('')} onConfirm={() => { setOpen(''); onDelete() }} />
      )}
      {open === 'leave' && (
        <Confirm title={t('cr.alarm.saveAsk')} action={t('cr.alarm.save')} cancelLabel={t('cr.alarm.discard')} disabled={busy || !form.room}
                 onClose={() => { setOpen(''); onClose() }} onConfirm={() => { setOpen(''); save() }} />
      )}
    </div>
  )
}

// Frequency: once, or the days of the week it sounds on, each ticked or not, on a white page
// with Cancel and Done under it.
function FrequencyPage({ form, onClose, onDone }) {
  const { t } = useI18n()
  const [once, setOnce] = useState(form.once || form.days.length === 0)
  const [days, setDays] = useState(form.days)
  const toggle = (d) => { setOnce(false); setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d])) }
  const row = (id, label, checked, change) => (
    <label key={id} className="cr-group-row"><Tick checked={checked} onChange={change} label={label} /><span className="cr-group-name">{label}</span></label>
  )
  return (
    <Page title={t('cr.alarm.frequency')} list onClose={onClose} className="cr-frequency"
          nav={[{ pos: 'lm', text: t('common.cancel'), onPress: onClose },
                { pos: 'rm', text: t('common.done'), onPress: () => onDone({ once: once || days.length === 0, days: once ? [] : days }) }]}>
      <div className="cr-listing cr-group-list">
        {row('once', t('desk.alarms.recurrence.ONCE'), once, () => { setOnce(!once); if (!once) setDays([]) })}
        {WEEK.map((d) => row(d, t(`win.alarm.day.${d}`), !once && days.includes(d), () => toggle(d)))}
      </div>
    </Page>
  )
}

// Alarm: Select Music. The chime, then everything the room's system can play, gone through as
// the Music Menu's lists are. A touch on something that can play asks whether it is the music
// for the alarm.
function MusicPicker({ room, household, onClose, onPick }) {
  const { t } = useI18n()
  const zone = room?.uuid || ''
  const [stack, setStack] = useState([])
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [asking, setAsking] = useState(null)
  const node = stack[stack.length - 1] || null
  // The Music Menu's services in its order: Radio first, then by name.
  const { byHousehold } = useServices()
  const services = useMemo(() => [...(byHousehold[household?.id] || [])].sort((a, b) => (b.id === 254) - (a.id === 254)
    || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })), [byHousehold, household?.id])
  // The Music Library is offered only where the system has a share to read from.
  const [hasLibrary, setHasLibrary] = useState(null)
  useEffect(() => {
    if (!zone) return
    api.librarySettings(zone).then((r) => setHasLibrary((r.shares || []).length > 0)).catch(() => {})
  }, [zone])
  const following = useRef(null)
  const more = useCallback(() => following.current?.more(), [])
  useEffect(() => {
    if (!node) { setItems([]); return undefined }
    let canceled = false
    setLoading(true)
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
  }, [node, zone])
  const roots = [
    { id: '__chime', title: t('win.alarm.chime'), leaf: true, uri: 'x-rincon-buzzer:0', metadata: '' },
    ...(hasLibrary !== false ? [{ id: 'A:', title: t('desk.prefs.musicLibraryShort') }] : []),
    ...services.map((s) => ({ id: `svc:${s.id}:${s.account_id ?? ''}`, title: s.id === 254 && household?.generation === 'S1' ? t('cr.radioTuneIn') : s.name, sub: s.nickname && s.nickname !== s.name ? s.nickname : '', icon: s.icon, service: s.id, account: s.account_id ?? '' })),
    { id: 'SQ:', title: t('desk.browse.playlists') },
  ]
  const found = useMemo(() => (!node || node.service ? items : libraryRows(node.id, items, readLibraryPrefs(), t)), [node, items, t])
  const rows = node ? found : roots
  // A long list is drawn in part, as the Music Menu's are. Their holder has no box of its own.
  const rowsHolder = useRef(null)
  const drawn = useRowWindow(rowsHolder, rows.length, { rows: '.cr-li' })
  const isLeaf = (row) => Boolean(row.leaf) || (Boolean(row.uri) && (isPlayableLeaf(row) || !row.is_container))
  const openRow = (row) => {
    if (isLeaf(row)) { setAsking(row); return }
    if (row.service && !node) { setStack([{ id: row.id, title: row.title, service: row.service, item: 'root', account: row.account }]); return }
    const whole = row.uri ? { uri: row.uri, metadata: row.metadata || '', kind: row.item_type } : {}
    if (node?.service) { setStack([...stack, { ...node, id: row.id, title: row.title, item: row.id, ...whole }]); return }
    setStack([...stack, { id: row.id, title: row.title, ...whole }])
  }
  const back = () => { if (stack.length) setStack(stack.slice(0, -1)); else onClose() }
  return (
    <Window kind="panel" title={t('cr.alarm.selectMusic')} onClose={onClose} className="cr-musicpicker" nav={[{ pos: 'l', back: true, onPress: back }]}>
      <header className="cr-header"><h1>{node ? node.title : t('cr.alarm.selectMusic')}</h1></header>
      <div className="cr-window-body">
        {loading ? <Busy label={t('desk.browse.loading')} /> : (
          <div className="cr-listing">
            {node?.uri && rows.length > 0 && (
              <Row title={t(node.kind === 'album' ? 'cr.completeAlbum' : 'cr.allSongs')} onClick={() => setAsking({ title: node.title, uri: node.uri, metadata: node.metadata })} />
            )}
            <div ref={rowsHolder} style={{ display: 'contents' }}>
            <RowGap lead height={drawn.lead} rows={drawn.from} />
            {rows.slice(drawn.from, drawn.to).map((row, at) => (
              <Row key={`${row.id}-${drawn.from + at}`} title={row.title} sub={row.sub || row.artist || ''}
                   lead={!node ? (row.icon ? <span className="cr-source-icon"><SvcImg src={row.icon} /></span> : null)
                     : (row.art ? <span className="cr-art"><Art src={row.art} size={66} fallback={genericArt(row)} /></span> : null)}
                   trail={isLeaf(row) ? null : <span className="cr-dirtag">›</span>} onClick={() => openRow(row)} />
            ))}
            <RowGap height={drawn.tail} />
            </div>
            {node && <MoreRows onMore={more} count={items.length} />}
            {node && !rows.length && <p className="cr-announce">{t('desk.browse.noSelections')}</p>}
          </div>
        )}
      </div>
      {asking && (
        <Confirm title={t('cr.alarm.useMusic')} action={t('desk.grouping.noneYes')} cancelLabel={t('scenes.quiet.no')} onClose={() => setAsking(null)}
                 onConfirm={() => { const item = asking; setAsking(null); onPick(item) }} />
      )}
    </Window>
  )
}
