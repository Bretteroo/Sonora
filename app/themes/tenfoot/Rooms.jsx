import { usePanelListNavigation } from './usePanelListNavigation.js'
import { handleSliderModeKey } from './sliderKeys.js'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { api } from '../../frontend/src/lib/api.js'
import { orderedHouseholds, twoLineMetadata } from '../../frontend/src/lib/format.js'
import { canStereoPair } from '../../frontend/src/lib/rooms.js'
import { proposedGroups, groupingPlan, runPlan, leaderOf as groupLeader } from '../../frontend/src/lib/grouping.js'
import Battery, { batteryShown, groupBattery } from '../../frontend/src/components/Battery.jsx'
import { nowPlayingArt } from '../../frontend/src/components/Art.jsx'
import * as I from './icons.jsx'
import { Sheet, SheetBar, Button, IconButton, Chip, Slider, Switch, Confirm, Select, TextField, ListItem, ShapeArt, cx } from './m3.jsx'
import { StandardPanelTitle, StandardRowStart, StandardRowOptions, panelHeaderRows, panelEntryHeaderRow, movePanelFocus, visiblePanelRows } from './StandardPanel.jsx'
import { KIND_SHAPES, SHAPES } from './shapes.js'
import { nowSummary, hasMusic, groupTitle, householdOf, nextTransport, togglePlay, isLoaded, canAct, roomAlarmStatus, groupAlarmStatus } from './data.js'
import Scrollbar from './Scrollbar.jsx'
import { versionLabel } from '../../frontend/src/lib/version.js'

// --- a room's settings -------------------------------------------------------------------

const EQ_LABELS = { NightMode: 'desk.room.nightSound', DialogLevel: 'desk.room.speech', SubEnable: 'desk.room.sub',
                    SubGain: 'desk.room.subLevel', SurroundEnable: 'desk.room.surround', SurroundLevel: 'desk.room.surroundLevel',
                    MusicSurroundLevel: 'desk.room.musicSurroundLevel', AudioDelay: 'desk.room.audioDelay', HeightChannelLevel: 'desk.room.heightLevel' }
const EQ_FLAGS = new Set(['NightMode', 'DialogLevel', 'SubEnable', 'SurroundEnable'])
const EQ_RANGES = { SubGain: [-15, 15], SurroundLevel: [-15, 15], MusicSurroundLevel: [-15, 15], AudioDelay: [0, 5], HeightChannelLevel: [-10, 10] }
// The settings a soundbar's speaker takes as a choice of a few: how far each
// surround sits (the speaker counts 0 as farthest), the sub's phase, and the
// strength of speech enhancement where it is apart from its switch.
const SURROUND_DISTANCES = { AudioDelayLeftRear: 'desk.room.surroundDistanceLeft', AudioDelayRightRear: 'desk.room.surroundDistanceRight' }
const DISTANCE_CHOICES = [[0, 'desk.room.distanceFar'], [1, 'desk.room.distanceMid'], [2, 'desk.room.distanceNear']]
const SPEECH_LEVELS = [[1, 'desk.room.levelLow'], [2, 'desk.room.levelMedium'], [3, 'desk.room.levelHigh'], [4, 'desk.room.levelMax']]

// A tone control: the Expressive slider with its value on the handle, the
// range's two ends named beside it.
// The middle is ticked, and a drag that ends near it settles on it, as the
// Windows theme's EQ does: one step of Bass or Treble, five of
// Balance's two hundred.
const detentOf = (min, max) => Math.max(1, (max - min) / 40)
const settle = (raw, mid, detent) => (Math.abs(raw - mid) < detent ? mid : Math.round(raw))
// Only a slider centered on zero has a middle to settle on (Bass, Balance...); Audio Delay
// runs 0-5 and line-in level 1-10, where the middle is no value the speaker takes, and a
// wheel notch away from it was pulled straight back.
const stepOf = (raw, min, max) => (min + max === 0 ? settle(raw, 0, detentOf(min, max)) : Math.round(raw))

function Tone({ label, value, min, max, onChange, minLabel = '-', maxLabel = '+', wheelStep = null, control = null, onKeyDown = null, autofocus = false, formatValue = (n) => n > 0 ? `+${n}` : String(n) }) {
  // The rounded value last sent, so a glide within one step sends nothing new.
  const sent = useRef(value)
  const commit = (raw) => { const n = stepOf(raw, min, max); if (n !== sent.current) { sent.current = n; onChange(n) } }
  useEffect(() => { sent.current = value }, [value])
  return (
    <div className="tf-tone" data-tenfoot-eq-control={control || undefined}>
      <span className="tf-tone-label">{label}<output>{formatValue(value)}</output></span>
      <span className="tf-tone-end">{minLabel}</span>
      <span className="tf-tone-track">
        {/* The thumb glides in twentieths so a range of 21 values follows the pointer; what is sent
            and shown is the whole step it is nearest (settle). */}
        <Slider size="xs" min={min} max={max} step={0.05} value={value} label={label} wheelStep={wheelStep} onCommit={commit} onKeyDown={onKeyDown} autofocus={autofocus}
                format={(v) => formatValue(stepOf(v, min, max))} />
      </span>
      <span className="tf-tone-end">{maxLabel}</span>
    </div>
  )
}

function DeviceField({ label, children, action }) {
  return (
    <div className="tf-device-field-row">
      <span className="tf-setting-label">{label}</span>
      <div className="tf-inline">{children}{action}</div>
    </div>
  )
}

function DeviceSelect({ label, children, action, ...props }) {
  return <DeviceField label={label} action={action}><Select aria-label={label} {...props}>{children}</Select></DeviceField>
}

function DeviceTextField({ label, action, ...props }) {
  return <DeviceField label={label} action={action}><TextField label={label} hideLabel {...props} /></DeviceField>
}

export function RoomSettings({ uuid: opened, households, onClose, onExit = onClose, section = null }) {
  const { zones, zoneList, groups, actions } = useSystem()
  const { t } = useI18n()
  // Opened for a group, the sheet steps through its speakers: each has its own sound and
  // settings, and the group's first is only where it starts.
  const [uuid, setUuid] = useState(opened)
  useEffect(() => { setUuid(opened) }, [opened])
  const members = ((groups || []).find((g) => g.members?.includes(opened))?.members || [])
    .map((m) => zones[m]).filter((m) => m && !m.local)
  const zone = zones[uuid]
  const [tab, setTab] = useState(section || 'sound')
  const [name, setName] = useState(zone?.name || '')
  const [extras, setExtras] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [partner, setPartner] = useState('')
  const [lineInName, setLineInName] = useState('')
  const device = section === 'device'
  const deviceHeader = useRef(null)
  const deviceListId = React.useId()
  const deviceSettings = useRef(null)
  const lastSetting = useRef(null)
  const [edit, setEdit] = useState(null)
  const deviceControls = () => [...(deviceSettings.current?.querySelectorAll('button:not(:disabled), input:not(:disabled)') || [])]
  const deviceRow = (control) => control.closest('.tf-inline') ||
    control.closest('.tf-tone, .tf-field, .tf-switch') || control
  const deviceHeaderControls = () => [...deviceHeader.current.querySelectorAll('button:not(:disabled)')]
  const deviceThumb = () => deviceSettings.current.parentElement.querySelector('.tf-scrollbar:not([inert]) .tf-scroll-thumb')
  const focusVisibleSetting = () => {
    const bounds = deviceSettings.current.getBoundingClientRect()
    const visible = deviceControls().filter((control) => {
      const row = deviceRow(control).getBoundingClientRect()
      return row.top < bounds.bottom && row.bottom > bounds.top
    })
    const target = visible.includes(lastSetting.current) ? lastSetting.current : visible[Math.floor(visible.length / 2)]
    ;(target || deviceHeaderControls()[0])?.focus({ preventScroll: true })
  }
  const focusSetting = () => {
    const controls = deviceControls()
    const previous = lastSetting.current
    const target = controls.includes(previous) ? previous : controls[0] || deviceHeaderControls()[0]
    target?.focus()
  }

  useLayoutEffect(() => {
    if (!device || !deviceSettings.current || confirm) return
    const previous = lastSetting.current
    if (!previous || document.activeElement !== document.body) return
    if (previous.isConnected && !previous.disabled) previous.focus({ preventScroll: true })
    else if (!previous.isConnected) {
      const parentNames = { tvUngroup: ['tvAutoplay'], autoplayLinked: ['autoplayRoom'],
        autoplayUseVolume: ['autoplayRoom'], autoplay_volume: ['autoplayUseVolume', 'autoplayRoom'] }[previous.name ||
        previous.closest('[data-tenfoot-eq-control]')?.dataset.tenfootEqControl]
      const controls = deviceControls()
      const parent = parentNames?.map((name) => controls.find((control) => control.name === name)).find(Boolean)
      if (parent) parent.focus()
      else focusSetting()
    }
  })
  useEffect(() => { setName(zone?.name || '') }, [uuid, zone?.name])
  useEffect(() => { setConfirm(null); setPartner('') }, [uuid])
  useEffect(() => {
    if (!uuid) return undefined
    let canceled = false
    api.roomSettings(uuid).then((r) => { if (!canceled) { setExtras(r); setLineInName(r?.line_in_name || '') } }).catch(() => { if (!canceled) setExtras({ eq: {} }) })
    return () => { canceled = true }
  }, [uuid])
  if (!zone) return null
  const household = householdOf(households, uuid)
  const applyExtras = async (patch) => {
    setBusy(true)
    try { setExtras(await api.setRoomSettings(uuid, patch)) } catch { /* the notice carries it */ }
    setBusy(false)
  }
  const saveName = () => {
    const value = name.trim()
    if (value && value !== zone.name) actions.rename(uuid, value)
  }
  const saveLineInName = (draft = lineInName) => {
    const value = draft.trim()
    if (value && value !== extras?.line_in_name) applyExtras({ line_in_name: value })
  }
  const editKey = (target) => target.name || target.closest('[data-tenfoot-eq-control]')?.dataset.tenfootEqControl
  const startEdit = (target) => {
    const key = editKey(target)
    if (!key || edit?.key === key) return
    setEdit({ key, value: Number(target.value) })
  }
  const finishEdit = () => {
    if (extras?.[edit.key] !== edit.value) applyExtras({ [edit.key]: edit.value })
    setEdit(null)
  }
  const onDeviceKey = (event) => {
    const { key, target, currentTarget: panel } = event
    if (!panel.contains(target) || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const inHeader = deviceHeader.current.contains(target)
    const range = target.matches('input[type="range"]')
    const adjusting = edit && range && edit.key === editKey(target)
    const vertical = key === 'ArrowUp' || key === 'ArrowDown'
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const consume = () => { event.preventDefault(); event.stopPropagation() }
    if (range && handleSliderModeKey(event, {
      active: adjusting, onStart: () => startEdit(target), onCommit: finishEdit, onCancel: () => setEdit(null),
    })) return
    if (adjusting && key !== 'Tab') {
      if (horizontal || vertical || ['Home', 'End', 'PageUp', 'PageDown'].includes(key)) {
        consume()
        if (horizontal) {
          const value = Math.max(Number(target.min), Math.min(Number(target.max), edit.value + (key === 'ArrowRight' ? 1 : -1)))
          setEdit({ ...edit, value })
        }
      }
      return
    }
    const headerButtons = deviceHeaderControls()
    const controls = deviceControls()
    const thumb = deviceThumb()
    if (key === 'Tab') {
      const first = headerButtons[0]
      const last = thumb || controls.at(-1) || headerButtons.at(-1)
      if ((event.shiftKey && target === first) || (!event.shiftKey && target === last)) {
        consume()
        ;(event.shiftKey ? last : first)?.focus()
      }
    } else if (key === 'Escape' || key === 'Backspace') {
      consume()
      if (!event.repeat) onClose()
    } else if (key === 'Enter' && (event.repeat || target.matches('[role="switch"]'))) {
      consume()
      if (event.repeat) return
      target.click()
    } else if (target !== thumb && (horizontal || vertical || (range && ['Home', 'End', 'PageUp', 'PageDown'].includes(key)))) {
      consume()
      if (!horizontal && !vertical) return
      const row = inHeader ? null : deviceRow(target)
      const inRow = row ? controls.filter((control) => deviceRow(control) === row) : null
      const rows = [...new Set(controls.map(deviceRow))]
      movePanelFocus({
        key, target, headerRows: [headerButtons, []], thumb, rowControls: inRow, firstRow: row === rows[0],
        enterList: focusSetting,
        moveRow: (delta) => {
          const next = rows[rows.indexOf(row) + delta]
          if (!next) return
          const nextControls = controls.filter((control) => deviceRow(control) === next)
          nextControls[Math.min(inRow.indexOf(target), nextControls.length - 1)]?.focus()
        },
      })
    }
  }

  const eq = extras?.eq || {}
  const extraKeys = Object.keys(EQ_LABELS).filter((k) => k in eq && k !== 'SurroundMode')
  const base = (model) => (model || '').replace(/ \(Gen \d\)$/, '')
  const candidates = zoneList.filter((z) => z.uuid !== zone.uuid && !z.paired && base(z.model) === base(zone.model) && canStereoPair(z) && canStereoPair(zone))
  const chosen = candidates.find((z) => z.uuid === partner)
  const sectionLabel = section === 'device' ? t('desk.prefs.device') : ''
  return (
    <Sheet kind="side" title={sectionLabel ? `${sectionLabel}: ${zone.name}` : t('desk.prefs.settingsFor', { room: zone.name })} onClose={onClose}
           className={cx('tf-roomsettings tf-player-popup', section === 'device' && 'tf-room-device')}>
      <div className={device ? 'tf-device-editor' : 'tf-room-settings-content'}
           onKeyDownCapture={device ? onDeviceKey : undefined}
           onFocus={device ? (event) => {
             if (deviceSettings.current?.contains(event.target) && event.target !== deviceSettings.current) lastSetting.current = event.target
           } : undefined}
           onBlur={device ? (event) => {
             if (edit && event.target.type === 'range' && editKey(event.target) === edit.key) setEdit(null)
           } : undefined}
           data-editing={edit?.key || undefined}>
        <div className={device ? 'tf-device-header' : 'tf-room-settings-content'}
             ref={deviceHeader} role={device ? 'group' : undefined}
             aria-label={device ? t('desk.prefs.device') : undefined}>
          {device ? (
            <>
              <StandardPanelTitle className="tf-device-title" title={sectionLabel}
            start={<IconButton label={t('common.back')} onClick={onClose}><I.Back /></IconButton>}
            end={<IconButton label={t('common.close')} onClick={onExit}><I.Close /></IconButton>} />
              <p className="tf-device-description">{zone.name} · {zone.model}{household ? ` · ${household.generation}` : ''}</p>
            </>
          ) : <SheetBar title={zone.name} sub={`${zone.model}${household ? ` · ${household.generation}` : ''}`} onClose={onClose} />}
        </div>
        {!section && members.length > 1 && (
          <div className="tf-chips tf-roomsettings-members" role="group" aria-label={t('desk.rooms.title')}>
            {members.map((m) => <Chip key={m.uuid} selected={m.uuid === uuid} onClick={() => setUuid(m.uuid)}>{m.name}</Chip>)}
          </div>
        )}
        {!section && (
          <div className="tf-tabs" role="tablist">
            {[['sound', t('desk.prefs.musicEq'), <I.Tune key="s" />], ['device', t('desk.prefs.device'), <I.Speaker key="d" />], ['about', t('win.about.title'), <I.Info key="a" />]].map(([id, label, icon]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                <span className="tf-state" aria-hidden="true" />{icon}<span>{label}</span>
              </button>
            ))}
          </div>
        )}
        <div className={cx('tf-sheet-body', device && 'tf-device-settings')} ref={deviceSettings}
             id={device ? deviceListId : undefined}>
          {tab === 'sound' && (
            zone.fixed_output ? <p className="tf-muted">{t('desk.prefs.eqFixed')}</p> : (
              <div className="tf-stack">
                <Tone label={t('desk.prefs.bass')} value={zone.bass ?? 0} min={-10} max={10} onChange={(v) => actions.setTone(uuid, { bass: v })} />
                <Tone label={t('desk.prefs.treble')} value={zone.treble ?? 0} min={-10} max={10} onChange={(v) => actions.setTone(uuid, { treble: v })} />
                {zone.has_balance !== false && (
                  <Tone label={t('desk.prefs.balance')} value={zone.balance ?? 0} min={-100} max={100} minLabel={t('desk.prefs.left')} maxLabel={t('desk.prefs.right')} onChange={(v) => actions.setTone(uuid, { balance: v })} />
                )}
                <Switch checked={Boolean(zone.loudness)} label={t('desk.prefs.loudness')} onChange={(on) => actions.setTone(uuid, { loudness: on })} />
                {extraKeys.length > 0 && (
                  <fieldset className="tf-stack tf-fieldset">
                    {extraKeys.map((k) => EQ_FLAGS.has(k) ? (
                      <Switch key={k} checked={eq[k] === 1} label={t(EQ_LABELS[k])} onChange={(on) => applyExtras({ eq: { [k]: on ? 1 : 0 } })} />
                    ) : (
                      <Tone key={k} label={t(EQ_LABELS[k])} value={eq[k]} min={EQ_RANGES[k]?.[0] ?? -10} max={EQ_RANGES[k]?.[1] ?? 10} onChange={(v) => applyExtras({ eq: { [k]: v } })} />
                    ))}
                    {'speech_level' in (extras || {}) && eq.DialogLevel === 1 && (
                      <div className="tf-setting">
                        <span className="tf-setting-label">{t('desk.room.speechLevel')}</span>
                        <Select value={extras.speech_level ?? 1} onChange={(e) => applyExtras({ speech_level: Number(e.target.value) })}>
                          {SPEECH_LEVELS.filter(([v]) => v < 4 || extras.speech_max).map(([v, key]) => <option key={v} value={v}>{t(key)}</option>)}
                        </Select>
                      </div>
                    )}
                    {Object.entries(SURROUND_DISTANCES).filter(([k]) => k in eq).map(([k, label]) => (
                      <div key={k} className="tf-setting">
                        <span className="tf-setting-label">{t(label)}</span>
                        <Select value={eq[k]} onChange={(e) => applyExtras({ eq: { [k]: Number(e.target.value) } })}>
                          {DISTANCE_CHOICES.map(([v, key]) => <option key={v} value={v}>{t(key)}</option>)}
                        </Select>
                      </div>
                    ))}
                    {'SubPolarity' in eq && (
                      <div className="tf-setting">
                        <span className="tf-setting-label">{t('desk.room.subPhase')}</span>
                        <Select value={eq.SubPolarity} onChange={(e) => applyExtras({ eq: { SubPolarity: Number(e.target.value) } })}>
                          <option value={0}>0°</option>
                          <option value={1}>180°</option>
                        </Select>
                      </div>
                    )}
                  </fieldset>
                )}
                {extras && 'trueplay' in extras && (
                  <Switch checked={Boolean(extras.trueplay)} label={t('desk.room.trueplay')} disabled={busy} onChange={(on) => applyExtras({ trueplay: on })} />
                )}
                <div><Button variant="outlined" size="xs" icon={<I.Refresh />} onClick={() => actions.setTone(uuid, { bass: 0, treble: 0, balance: 0, loudness: true })}>{t('desk.prefs.reset')}</Button></div>
              </div>
            )
          )}
          {tab === 'device' && (
            <div className="tf-stack">
              <DeviceTextField label={t('desk.prefs.roomName')} value={name} onChange={setName}
                               name="roomName" initialFocus={device} explicitEdit
                               action={<Button variant="filled" size="s" disabled={!name.trim() || name.trim() === zone.name}
                                               onClick={saveName}>{t('desk.prefs.apply')}</Button>} />
              <Switch checked={Boolean(extras?.status_light)} disabled={!extras} label={t('desk.prefs.statusLight')}
                      onChange={(on) => applyExtras({ status_light: on })} />
              {extras && 'button_lock' in extras && (
                <Switch checked={!extras.button_lock} label={t('desk.room.touchControls')} disabled={busy} onChange={(on) => applyExtras({ button_lock: !on })} />
              )}
              {extras && 'tv_autoplay' in extras && (
                <div className="tf-stack">
                  <Switch name="tvAutoplay" checked={Boolean(extras.tv_autoplay)} label={t('desk.room.tvAutoplay')} disabled={busy} onChange={(on) => applyExtras({ tv_autoplay: on })} />
                  <Switch name="tvUngroup" checked={Boolean(extras.tv_autoplay_ungroup)} label={t('desk.room.tvUngroup')} disabled={busy || !extras.tv_autoplay}
                          onChange={(on) => applyExtras({ tv_autoplay_ungroup: on })} />
                </div>
              )}
              {extras && 'ir_light' in extras && (
                <Switch checked={Boolean(extras.ir_light)} label={t('desk.room.irLight')} disabled={busy} onChange={(on) => applyExtras({ ir_light: on })} />
              )}
              {extras && 'ir_repeater' in extras && (
                <Switch checked={Boolean(extras.ir_repeater)} label={t('desk.room.irRepeater')} disabled={busy} onChange={(on) => applyExtras({ ir_repeater: on })} />
              )}
              {extras && 'line_in_level' in extras && (
                <>
                  <DeviceTextField label={t('desk.room.lineInName')} value={lineInName} onChange={(value) => { if (value.trim()) { setLineInName(value.trim()); saveLineInName(value) } }} name="lineInName" />
                  <Tone label={t('desk.room.lineInLevel')} control="line_in_level" min={1} max={10}
                        minLabel="1" maxLabel="10" wheelStep={1} formatValue={String}
                        value={edit?.key === 'line_in_level' ? edit.value : Math.max(1, Math.min(10, Math.round(Number(extras.line_in_level) || 1)))}
                        onChange={(line_in_level) => applyExtras({ line_in_level })} />
                </>
              )}
              {extras && 'autoplay_room' in extras && (
                <div className="tf-setting">
                  <DeviceSelect name="autoplayRoom" label={t('desk.room.autoplayRoom')} value={extras.autoplay_room || ''} onChange={(e) => applyExtras({ autoplay_room: e.target.value })}>
                    <option value="">{t('desk.room.autoplayOff')}</option>
                    {zoneList.map((z) => <option key={z.uuid} value={z.uuid}>{z.name}</option>)}
                  </DeviceSelect>
                  {extras.autoplay_room && (
                    <div className="tf-stack">
                      <Switch name="autoplayLinked" checked={Boolean(extras.autoplay_linked)} label={t('desk.room.autoplayLinked')} onChange={(on) => applyExtras({ autoplay_linked: on })} />
                      <Switch name="autoplayUseVolume" checked={Boolean(extras.autoplay_use_volume)} label={t('desk.room.autoplayUseVolume')} onChange={(on) => applyExtras({ autoplay_use_volume: on })} />
                      {extras.autoplay_use_volume && (
                        <Tone wheelStep={2} label={t('desk.room.autoplayVolume')} control="autoplay_volume" formatValue={String}
                              value={edit?.key === 'autoplay_volume' ? edit.value : extras.autoplay_volume} min={0} max={100} minLabel="0" maxLabel="100" onChange={(v) => applyExtras({ autoplay_volume: v })} />
                      )}
                    </div>
                  )}
                </div>
              )}
              {/* Only a pair, or a speaker that says it can be one (a soundbar cannot). */}
              {(zone.paired || canStereoPair(zone)) && (
              <div className="tf-setting">
                <span className="tf-setting-label">{t('desk.room.stereoPair')}</span>
                {zone.paired ? (
                  <div><Button variant="outlined" size="xs" icon={<I.Unlink />} onClick={() => setConfirm('separate')}>{t('desk.room.separate')}</Button></div>
                ) : candidates.length === 0 ? <p className="tf-muted">{t('tf.noPairCandidates')}</p> : (
                  <DeviceSelect label={t('desk.room.pairWith')} value={partner} onChange={(e) => setPartner(e.target.value)}
                                action={<Button variant="filled" size="xs" disabled={!chosen}
                                                onClick={() => setConfirm('pair')}>{t('desk.room.createPair')}</Button>}>
                    <option value="">{t('desk.room.pairWith')}</option>
                    {candidates.map((z) => <option key={z.uuid} value={z.uuid}>{z.name}</option>)}
                  </DeviceSelect>
                )}
              </div>
              )}
            </div>
          )}
          {tab === 'about' && (
            <div className="tf-card tf-card-filled tf-list">
              <ListItem overline={t('desk.about.model')} headline={zone.model} />
              <ListItem overline={t('desk.about.version')} headline={versionLabel(zone.display_version, zone.software_version)} />
              <ListItem overline={t('desk.about.system')} headline={household?.generation || ''} />
              <ListItem overline={t('desk.about.address')} headline={<span className="tf-mono">{zone.host}</span>} />
              <ListItem overline={t('tf.lineIn')} headline={zone.supports_line_in ? (zone.line_in_connected ? t('tf.connected') : t('tf.nothingConnected')) : t('tf.none')} />
            </div>
          )}
        </div>
        {device && <Scrollbar viewportRef={deviceSettings} viewportId={deviceListId} label={t('desk.prefs.device')}
                              content={extras} onReturn={focusVisibleSetting}
                              onArrowRight={() => deviceHeaderControls()[0]?.focus({ preventScroll: true })} />}
      </div>
      {confirm === 'separate' && (
        <Confirm title={t('desk.room.separate')} body={t('desk.room.separateBody', { room: zone.name })} action={t('desk.room.separate')} icon={<I.Unlink />} focusCancel={device}
                 onConfirm={() => { setConfirm(null); actions.separateStereoPair(uuid) }} onClose={() => setConfirm(null)} />
      )}
      {confirm === 'pair' && chosen && (
        <Confirm title={t('desk.room.createPair')} body={t('desk.room.pairBody', { left: zone.name, right: chosen.name })} action={t('desk.room.createPair')} icon={<I.Link />} focusCancel={device}
                 onConfirm={() => { setConfirm(null); actions.createStereoPair(uuid, chosen.uuid) }} onClose={() => setConfirm(null)} />
      )}
    </Sheet>
  )
}

export function MusicEqPanel({ uuid: opened, onClose }) {
  const { zones, actions } = useSystem()
  const { t } = useI18n()
  const panelRef = useRef(null)
  const [extras, setExtras] = useState(null)
  const [busy, setBusy] = useState(false)
  const zone = zones[opened]
  useEffect(() => {
    let canceled = false
    setExtras(null)
    api.roomSettings(opened).then((value) => {
      if (!canceled) setExtras(value)
    }).catch(() => {
      if (!canceled) setExtras({ eq: {} })
    })
    return () => { canceled = true }
  }, [opened])
  if (!zone) return null

  const eq = extras?.eq || {}
  const extraKeys = Object.keys(EQ_LABELS).filter((key) => key in eq && key !== 'SurroundMode')
  const onPanelKeyDown = (event) => {
    const { target, key, currentTarget } = event
    if (event.defaultPrevented || !currentTarget.contains(target) || event.altKey || event.ctrlKey || event.metaKey) return
    const row = target.closest('[data-tenfoot-eq-control]')
    const title = target.closest('.tf-standard-panel-title')
    const vertical = key === 'ArrowUp' || key === 'ArrowDown'
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    if (horizontal && row && !target.matches('input[type="range"]')) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if ((vertical && (row || title)) || (horizontal && title)) {
      event.preventDefault()
      event.stopPropagation()
      if (horizontal) {
        title.querySelector(key === 'ArrowLeft' ? '[data-panel-start]' : '[data-panel-end]')?.focus()
        return
      }
      if (title && key === 'ArrowUp') return
      const rows = [...currentTarget.querySelectorAll('[data-tenfoot-eq-control]')]
        .map((element) => ({ element, control: element.querySelector('button:not(:disabled), input:not(:disabled), select:not(:disabled)') }))
        .filter(({ control }) => control)
      const index = rows.findIndex(({ element }) => element === row)
      if (row && index < 0) return
      if (row) {
        movePanelFocus({
          key, target, headerRows: [[...currentTarget.querySelectorAll('.tf-standard-panel-title button:not(:disabled)')]],
          rowControls: [target], firstRow: index === 0,
          moveRow: (delta) => rows[index + delta]?.control.focus(),
        })
      } else rows[0]?.control.focus()
    } else if (row?.dataset.tenfootEqControl === 'loudness' && key === 'Enter') {
      event.preventDefault()
      if (!event.repeat) target.click()
    }
  }
  const applyTone = (patch) => actions.setTone(zone.uuid, patch)
  const applyExtras = async (patch) => {
    setBusy(true)
    try { setExtras(await api.setRoomSettings(zone.uuid, patch)) } catch { /* the notice carries it */ }
    setBusy(false)
  }
  return (
    <Sheet kind="side" title={t('desk.prefs.musicEq')} onClose={onClose} className="tf-tenfoot-eq tf-player-popup">
      <div className="tf-tenfoot-eq-panel" ref={panelRef} onKeyDownCapture={onPanelKeyDown}>
        <StandardPanelTitle title={t('desk.prefs.musicEq')}
          start={<IconButton label={t('common.back')} onClick={onClose} data-autofocus={zone.fixed_output || undefined}><I.Back /></IconButton>}
          end={<IconButton label={t('common.close')} onClick={onClose}><I.Close /></IconButton>} />
        <p className="tf-device-description">{zone.name}</p>
        <div className="tf-sheet-body">
          {zone.fixed_output ? <p className="tf-muted">{t('desk.prefs.eqFixed')}</p> : (
            <div className="tf-stack" data-tenfoot-eq-controls>
              <Tone control="bass" label={t('desk.prefs.bass')} value={zone.bass ?? 0} min={-10} max={10} autofocus
                    onChange={(value) => applyTone({ bass: value })} />
              <Tone control="treble" label={t('desk.prefs.treble')} value={zone.treble ?? 0} min={-10} max={10}
                    onChange={(value) => applyTone({ treble: value })} />
              {zone.has_balance !== false && (
                <Tone control="balance" label={t('desk.prefs.balance')} value={zone.balance ?? 0} min={-100} max={100}
                      minLabel={t('desk.prefs.left')} maxLabel={t('desk.prefs.right')}
                      onChange={(value) => applyTone({ balance: value })} />
              )}
              <div data-tenfoot-eq-control="loudness">
                <Switch checked={Boolean(zone.loudness)} label={t('desk.prefs.loudness')} onChange={(on) => applyTone({ loudness: on })} />
              </div>
              {extras && 'trueplay' in extras && (
                <div data-tenfoot-eq-control="trueplay">
                  <Switch checked={Boolean(extras.trueplay)} label={t('desk.room.trueplay')} disabled={busy}
                          onChange={(on) => applyExtras({ trueplay: on })} />
                </div>
              )}
              {extraKeys.length > 0 && (
                <fieldset className="tf-stack tf-fieldset">
                  {extraKeys.map((key) => EQ_FLAGS.has(key) ? (
                    <div key={key} data-tenfoot-eq-control={key}>
                      <Switch checked={eq[key] === 1} label={t(EQ_LABELS[key])}
                              onChange={(on) => applyExtras({ eq: { [key]: on ? 1 : 0 } })} />
                    </div>
                  ) : (
                    <Tone key={key} control={key} label={t(EQ_LABELS[key])} value={eq[key]}
                          min={EQ_RANGES[key]?.[0] ?? -10} max={EQ_RANGES[key]?.[1] ?? 10}
                          onChange={(value) => applyExtras({ eq: { [key]: value } })} />
                  ))}
                  {'speech_level' in (extras || {}) && eq.DialogLevel === 1 && (
                    <div className="tf-setting" data-tenfoot-eq-control="speech_level">
                      <span className="tf-setting-label">{t('desk.room.speechLevel')}</span>
                      <Select value={extras.speech_level ?? 1} onChange={(event) => applyExtras({ speech_level: Number(event.target.value) })}>
                        {SPEECH_LEVELS.filter(([value]) => value < 4 || extras.speech_max).map(([value, key]) => (
                          <option key={value} value={value}>{t(key)}</option>
                        ))}
                      </Select>
                    </div>
                  )}
                  {Object.entries(SURROUND_DISTANCES).filter(([key]) => key in eq).map(([key, label]) => (
                    <div key={key} className="tf-setting" data-tenfoot-eq-control={key}>
                      <span className="tf-setting-label">{t(label)}</span>
                      <Select value={eq[key]} onChange={(event) => applyExtras({ eq: { [key]: Number(event.target.value) } })}>
                        {DISTANCE_CHOICES.map(([value, option]) => <option key={value} value={value}>{t(option)}</option>)}
                      </Select>
                    </div>
                  ))}
                  {'SubPolarity' in eq && (
                    <div className="tf-setting" data-tenfoot-eq-control="SubPolarity">
                      <span className="tf-setting-label">{t('desk.room.subPhase')}</span>
                      <Select value={eq.SubPolarity} onChange={(event) => applyExtras({ eq: { SubPolarity: Number(event.target.value) } })}>
                        <option value={0}>0°</option>
                        <option value={1}>180°</option>
                      </Select>
                    </div>
                  )}
                </fieldset>
              )}
              <div data-tenfoot-eq-control="reset">
                <Button variant="outlined" size="xs" icon={<I.Refresh />}
                        onClick={() => applyTone({ bass: 0, treble: 0, balance: 0, loudness: true })}>{t('desk.prefs.reset')}</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Sheet>
  )
}

// --- grouping ------------------------------------------------------------------------------

export function RoomListPanel({ rooms, activeGroup, households, onRoomSettings, onClose }) {
  const { t } = useI18n()
  const { groups, zones } = useSystem()
  const alarmByRoom = new Map((groups || []).flatMap((group) => {
    const status = groupAlarmStatus(group, zones)
    return status ? (group.members || []).map((uuid) => [uuid, status]) : []
  }))
  const header = useRef(null)
  const list = useRef(null)
  const activeMembers = activeGroup?.members
  const navigation = usePanelListNavigation({
    header, list, rowSelector: '[data-room-panel-row]', rowKey: (row) => row.dataset.roomPanelRow, activeSelector: '[data-active-room]',
    playerPanel: true, onClose,
  })
  const openDevice = (room, button) => {
    navigation.focus(button)
    onRoomSettings?.(room.uuid, 'device', () => {
      if (button.isConnected) return
      requestAnimationFrame(() => {
        if (list.current && document.activeElement === document.body) navigation.focusVisible()
      })
    }, onClose)
  }
  const labels = ['desk.about.model', 'desk.about.version', 'desk.about.system', 'desk.about.address', 'tf.lineIn']
  return (
    <div className="tf-room-list-panel" ref={navigation.panel} onFocus={navigation.onFocus} onKeyDown={navigation.onKeyDown}>
      <div className="tf-room-list-header" ref={header} role="group" aria-label={t('desk.rooms.title')}>
        <StandardPanelTitle className="tf-room-groups-title" title={t('desk.rooms.title')}
            start={<IconButton label={t('common.back')} onClick={onClose}><I.Back /></IconButton>}
            end={<IconButton label={t('common.close')} onClick={onClose}><I.Close /></IconButton>} />
      </div>
      <div className="tf-room-panel-list-area">
        <div className="tf-room-table-wrap" ref={list} id={navigation.listId} role="group" aria-label={t('desk.rooms.title')}>
          {!rooms.length ? <p className="tf-menu-title">{t('tf.noRooms')}</p> : (
            <table className="tf-room-table" role="table" aria-label={t('desk.rooms.title')}>
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">{t('desk.prefs.roomName')}</th>
                  {labels.map((label) => <th key={label} scope="col" role="columnheader">{t(label)}</th>)}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {rooms.map((room) => {
                  const alarm = alarmByRoom.get(room.uuid) || roomAlarmStatus(room)
                  const details = [room.model, versionLabel(room.display_version, room.software_version),
                    householdOf(households, room.uuid)?.generation || '', room.host,
                    room.supports_line_in ? t(room.line_in_connected ? 'tf.connected' : 'tf.nothingConnected') : t('tf.none')]
                  return (
                    <tr key={room.uuid} data-room-panel-row={room.uuid} role="row">
                      <th scope="row" role="rowheader">
                        <div className="tf-room-name-cell">
                          <Button variant="outlined" className="tf-room-name-button" trailing={<I.Settings />} aria-haspopup="dialog"
                                  aria-label={`${[t('desk.prefs.device'), room.name, alarm && t(alarm)].filter(Boolean).join(' · ')}`}
                                  data-room-id={room.uuid}
                                  data-active-room={activeMembers?.includes(room.uuid) || undefined}
                                  onKeyDown={(event) => { if (event.key === ' ') event.stopPropagation() }}
                                  onClick={(event) => openDevice(room, event.currentTarget)}>{room.name}</Button>
                          {batteryShown(room) && <Battery battery={room.battery} className="tf-room-battery" />}
                          {alarm && (alarm === 'tf.alarmSnoozed'
                            ? <I.Moon className="tf-alarm-state-icon" aria-hidden="true" />
                            : <I.Alarm className="tf-alarm-state-icon" aria-hidden="true" />)}
                        </div>
                      </th>
                      {details.map((value, index) => (
                        <td key={labels[index]} role="cell">
                          <span className="tf-room-detail-label" aria-hidden="true">{t(labels[index])}</span>
                          <span className={index === 3 ? 'tf-mono' : undefined}>{value || '—'}</span>
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        <Scrollbar viewportRef={list} viewportId={navigation.listId} label={t('desk.rooms.title')} content={rooms}
                   onReturn={() => navigation.focusVisible('last')} onArrowRight={navigation.focusHeader} />
      </div>
    </div>
  )
}

export function RoomGroupsPanel({ groups, activeGroup, zones, households, onSelect, onClose,
                                  onPauseAll, pauseDisabled, onParty, partyDisabled }) {
  const { t } = useI18n()
  const { actions } = useSystem()
  const header = useRef(null)
  const list = useRef(null)
  const applied = useRef(null)
  const [editing, setEditing] = useState(null)
  const activeId = activeGroup?.coordinator
  const rows = () => [...list.current.querySelectorAll('[data-tenfoot-group-row]')]
  const navigation = usePanelListNavigation({
    header, list, rowSelector: '[data-room-panel-row]', rowKey: (row) => row.dataset.roomPanelRow, activeSelector: '[aria-current]',
    playerPanel: true, onClose,
  })
  const { focus } = navigation
  useLayoutEffect(() => {
    const change = applied.current
    if (!change || editing) return
    const available = rows()
    if (available.some((row) => row.dataset.tenfootGroupRow === change.original)) return
    applied.current = null
    if (document.activeElement !== document.body && document.activeElement !== list.current) return
    const result = available.find((row) => row.dataset.tenfootGroupRow === change.result) ||
      available.find((row) => row.hasAttribute('aria-current'))
    if (result) result.focus()
    else navigation.focusHeader()
  }, [groups, editing])

  return (
    <div className="tf-room-groups" ref={navigation.panel} onKeyDown={navigation.onKeyDown} onFocus={(event) => {
      navigation.onFocus(event)
      const id = event.target.closest('[data-room-panel-row]')?.dataset.roomPanelRow
      if (id && applied.current && applied.current.original !== id) applied.current = null
    }}>
      <div className="tf-room-groups-header" ref={header} role="group" aria-label={t('tf.roomGroups')}>
        <StandardPanelTitle className="tf-room-groups-title" title={t('tf.roomGroups')}
            start={<IconButton label={t('common.back')} onClick={onClose}><I.Back /></IconButton>}
            end={<IconButton label={t('common.close')} onClick={onClose}><I.Close /></IconButton>} />
        <div className="tf-room-groups-actions" data-panel-secondary>
          <Button variant="tonal" disabled={pauseDisabled} onClick={onPauseAll}>{t('desk.rooms.pauseAll')}</Button>
          <Button variant="tonal" disabled={partyDisabled} onClick={onParty}>{t('desk.grouping.partyMode')}</Button>
        </div>
      </div>
      <div className="tf-room-panel-list-area">
        <div className="tf-room-groups-list" ref={list} id={navigation.listId}>
          <div>
            {!groups.length && <p className="tf-menu-title">{t('tf.noRooms')}</p>}
            {groups.map((group) => {
              const id = group.coordinator
              const active = id === activeId
              const title = groupTitle(group, zones, t)
              const room = zones[id]
              const transport = room?.transport || {}
              const alarm = groupAlarmStatus(group, zones)
              const editLabel = t('desk.menu.edit')
              const editAriaLabel = `${editLabel}: ${title}`
              const track = nowSummary(transport, t).title
              const status = room?.online === false ? 'tf.groupOffline' : ({
                PLAYING: 'tf.groupPlaying', TRANSITIONING: 'tf.groupBuffering',
                PAUSED_PLAYBACK: 'tf.groupPaused',
              })[transport?.state] || 'tf.groupStopped'
              const battery = groupBattery((group.members || []).map((uuid) => zones[uuid]))
              const what = nextTransport(transport || {})
              const art = room && transport?.source !== 'tv' ? nowPlayingArt(room.host, transport) : []
              return (
                <div key={id} className="tf-room-group" data-room-panel-row={id} data-active={active || undefined}>
                  <StandardRowStart action={
                    <IconButton size="xs" name="room" data-tenfoot-group-row={id} data-tenfoot-group-control
                                aria-current={active || undefined} label={`${t(active ? 'tf.activeRoom' : 'tf.chooseRoom')}: ${title}${alarm ? ` · ${t(alarm)}` : ''}`}
                                onClick={(event) => {
                                  focus(event.currentTarget)
                                  if (!active) onSelect?.(id)
                                }}>
                      {active ? <I.Check /> : <I.Speaker />}
                    </IconButton>
                  } />
                  <div className="tf-room-group-details">
                    <span className="tf-room-group-art" aria-hidden="true">
                      {art.length
                        ? <ShapeArt src={art} size={48} shape="inset(0 round 10px)" fallback="track" />
                        : <span className="tf-room-group-art-fallback">{transport?.source === 'tv' ? <I.Tv /> : <I.Speaker />}</span>}
                      {active && <span className="tf-room-group-current"><I.Check /></span>}
                    </span>
                    <span className="tf-room-group-text">
                      <span className="tf-room-group-name">
                        <span>{title}</span>
                        {battery && <Battery battery={battery} className="tf-room-battery" />}
                        {alarm && (alarm === 'tf.alarmSnoozed'
                            ? <I.Moon className="tf-alarm-state-icon" aria-hidden="true" />
                            : <I.Alarm className="tf-alarm-state-icon" aria-hidden="true" />)}
                      </span>
                      <span className="tf-room-group-track">{[t(status), track].filter(Boolean).join(' · ')}</span>
                    </span>
                  </div>
                  <div className="tf-room-group-controls">
                    {room ? <StandardRowOptions name="options" data-tenfoot-group-control actions={[
                      ...(!group.local ? [{ id: 'edit', icon: <I.Edit />, label: editLabel, ariaLabel: editAriaLabel,
                        select: () => setEditing(group) }] : []),
                      { id: 'transport', icon: what === 'play' ? <I.Play /> : what === 'stop' ? <I.Stop /> : <I.Pause />,
                        label: t(what === 'play' ? 'common.play' : what === 'stop' ? 'common.stop' : 'common.pause'),
                        buttonProps: { name: 'transport' }, disabled: !isLoaded(transport) || !canAct(transport), select: () => togglePlay(actions, room) },
                      { id: 'mute', icon: room.group_muted ? <I.Muted /> : <I.Volume />,
                        label: t(room.group_muted ? 'common.unmute' : 'common.mute'), buttonProps: { name: 'mute' },
                        select: () => actions.setMute(room.uuid, !room.group_muted, true) },
                    ]} /> : !group.local && (
                      <IconButton size="xs" name="edit" data-tenfoot-group-edit data-tenfoot-group-control
                        label={editLabel} aria-label={editAriaLabel}
                        onClick={(event) => { focus(event.currentTarget); setEditing(group) }}><I.Edit /></IconButton>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        <Scrollbar viewportRef={list} viewportId={navigation.listId} label={t('tf.roomGroups')} content={groups}
                   onReturn={() => navigation.focusVisible('last')} onArrowRight={navigation.focusHeader} />
      </div>
      {editing && <GroupDialog group={groups.find((group) => group.coordinator === editing.coordinator) || editing}
                               zones={zones} households={households} onClose={() => setEditing(null)}
                               onApply={(result) => { applied.current = { original: editing.coordinator, result } }} />}
    </div>
  )
}

// Tick the rooms that should play together. The card at the top says what
// will play; when more than one of the merging groups has music, the dialog
// asks which should go on before anything moves.
export function GroupDialog({ group, zones, households, onClose, onApply }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const coordinator = zones[group.coordinator]
  const household = orderedHouseholds(households).find((h) => h.zone_uuids.includes(group.coordinator))
  const candidates = (household?.zone_uuids || []).map((u) => zones[u]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name))
  const [selected, setSelected] = useState(() => new Set(group.members))
  const [picking, setPicking] = useState(null)
  const [chosen, setChosen] = useState('')
  const [askNone, setAskNone] = useState(false)
  const panel = useRef(null)
  const listId = React.useId()
  const header = useRef(null)
  const list = useRef(null)
  const lastRoom = useRef(null)
  const previousStep = useRef('rooms')
  const step = askNone ? 'confirm' : picking ? 'playback' : 'rooms'
  const roomControls = () => [...(list.current?.querySelectorAll('[data-tenfoot-edit-room]') || [])]
  const headerRows = () => panelHeaderRows(header.current, (scope) => [...(scope?.querySelectorAll('button:not(:disabled)') || [])])
  const headerRow = () => panelEntryHeaderRow(headerRows())
  const focusStill = (control) => control?.focus({ preventScroll: true })
  const scrollThumb = () => panel.current?.querySelector('.tf-scrollbar:not([inert]) .tf-scroll-thumb')
  const defaultRoom = candidates.find((zone) => zone.uuid === group.coordinator) ||
    candidates.find((zone) => selected.has(zone.uuid)) || candidates[0]
  const preferredRoom = (controls) => controls.find((control) => control.dataset.tenfootEditRoom === (picking ? chosen : lastRoom.current)) ||
    controls.find((control) => control.dataset.tenfootEditRoom === defaultRoom?.uuid)
  const focusRoom = () => {
    const controls = roomControls()
    ;(preferredRoom(controls) || controls[0])?.focus()
  }
  const focusVisibleRoom = () => {
    const visible = visiblePanelRows(list.current, roomControls(), (control) => control.closest('.tf-li'))
    focusStill(preferredRoom(visible) || visible[Math.floor(visible.length / 2)] || headerRow()[0])
  }

  useLayoutEffect(() => {
    if (previousStep.current === step) return
    const previous = previousStep.current
    previousStep.current = step
    if (step === 'confirm') headerRows()[0][0]?.focus()
    else if (step === 'playback') roomControls()[0]?.focus()
    else if (previous === 'confirm') headerRows()[1].at(-1)?.focus()
    else focusRoom()
  })

  const backToRooms = () => {
    setAskNone(false)
    setPicking(null)
    setChosen('')
  }
  const back = step === 'rooms' ? onClose : backToRooms
  const onKeyDown = (event) => {
    const { key, target } = event
    if (!panel.current.contains(target) || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const consume = () => { event.preventDefault(); event.stopPropagation() }
    if (key === 'Escape' || key === 'Backspace') {
      consume()
      if (!event.repeat) (key === 'Escape' && step === 'playback' ? onClose : back)()
      return
    }
    if (key === 'Enter' && (event.repeat || target.matches('input[type="checkbox"]'))) {
      consume()
      if (!event.repeat) target.click()
      return
    }
    const [top, bottom] = headerRows()
    const rooms = roomControls()
    const thumb = scrollThumb()
    if (key === 'Tab') {
      const controls = [...top, ...bottom, ...rooms, thumb].filter(Boolean)
      const first = controls[0]
      const last = controls.at(-1)
      if ((event.shiftKey && target === first) || (!event.shiftKey && target === last)) {
        consume()
        focusStill(event.shiftKey ? last : first)
      }
      return
    }
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const vertical = key === 'ArrowUp' || key === 'ArrowDown'
    if ((!horizontal && !vertical) || target === thumb) return
    consume()
    movePanelFocus({
      key, target, headerRows: [top, bottom], thumb,
      rowControls: rooms.includes(target) ? [target] : null,
      firstRow: target === rooms[0],
      moveRow: (delta) => rooms[rooms.indexOf(target) + delta]?.focus(),
      enterList: focusRoom,
    })
  }

  const allSelected = candidates.every((z) => selected.has(z.uuid))
  const toggle = (uuid) => {
    const next = new Set(selected)
    if (next.has(uuid)) next.delete(uuid); else next.add(uuid)
    setSelected(next)
  }
  const proposed = proposedGroups({ group, zones, candidates, selected })
  const showing = proposed.length === 1 ? zones[proposed[0]] || coordinator : coordinator
  const transport = showing?.transport ?? {}
  const applyTo = (target) => {
    const steps = groupingPlan({ group, zones, candidates, selected, target })
    onApply?.(target)
    onClose()
    runPlan(steps, actions)
  }
  const apply = () => {
    if (selected.size === 0) { setAskNone(true); return }
    if (proposed.length > 1) { setPicking(proposed); return }
    applyTo(proposed[0] || group.coordinator)
  }
  const lines = twoLineMetadata(transport, t)
  const preview = selected.size === 0 ? t('desk.grouping.noMusic') : proposed.length > 1 ? t('desk.grouping.chooseMusic') : lines.line1
  if (group.local) {
    return (
      <Confirm title={t('local.cannotGroup.title')} body={t('local.cannotGroup.detail')} action={t('common.ok')} icon={<I.Group />}
               onConfirm={onClose} onClose={onClose} />
    )
  }
  const title = askNone ? t('desk.grouping.noneTitle') : picking ? t('desk.grouping.pickHeading') : t('desk.grouping.title')
  return (
    <Sheet kind="side" title={title} onClose={askNone ? backToRooms : onClose} className="tf-groupdialog tf-player-popup">
      <div className="tf-group-editor" ref={panel} onKeyDown={onKeyDown} onFocus={(event) => {
        const target = event.target
        if (!picking && target.matches('[data-tenfoot-edit-room]')) lastRoom.current = target.dataset.tenfootEditRoom
      }}>
        <div className="tf-group-editor-header" ref={header} role="group" aria-label={title}>
          <StandardPanelTitle className="tf-group-editor-title" title={title}
            start={<IconButton label={t('common.back')} onClick={back} data-autofocus={!candidates.length || undefined}><I.Back /></IconButton>}
            end={<IconButton label={t('common.close')} onClick={onClose}><I.Close /></IconButton>} />
          <div className="tf-group-editor-actions" data-panel-secondary>
            {!askNone && !picking && (
              <Button variant="tonal" disabled={!candidates.length}
                      onClick={() => setSelected(new Set(allSelected ? [] : candidates.map((zone) => zone.uuid)))}>
                {t(allSelected ? 'desk.grouping.unselectAll' : 'tf.selectAll')}
              </Button>
            )}
            {askNone
              ? <Button variant="danger" onClick={() => { onClose(); actions.stop(group.coordinator) }}>{t('desk.grouping.noneYes')}</Button>
              : <Button variant="filled" disabled={picking ? !chosen : !candidates.length}
                        onClick={picking ? () => applyTo(chosen) : apply}>{t('common.done')}</Button>}
          </div>
        </div>
        {askNone ? <p className="tf-group-editor-prompt">{t('desk.grouping.noneBody')}</p> : (
          <>
            {!picking && (
              <div className="tf-card tf-card-filled tf-willplay">
                {transport.source === 'tv' ? <span className="tf-li-glyph"><I.Tv /></span>
                  : <ShapeArt src={selected.size && showing ? nowPlayingArt(showing.host, transport) : ''} shape={SHAPES.cookie9} size={56} fallback="note" />}
                <div>
                  <p className="tf-overline">{t('desk.grouping.willPlay')}</p>
                  <p className="tf-title-m">{preview || t('common.noMusicSelected')}</p>
                  {selected.size > 0 && proposed.length <= 1 && lines.line2 && <p className="tf-muted">{lines.line2}</p>}
                </div>
              </div>
            )}
            <div className="tf-group-editor-list-area">
              <div className="tf-sheet-body tf-group-editor-list" ref={list} id={listId}
                   role={picking ? 'listbox' : 'group'} aria-label={t(picking ? 'desk.grouping.pickHeading' : 'desk.grouping.select')}>
                {!picking ? (
                  <div className="tf-list">
                    {candidates.map((zone) => {
                      const lead = groupLeader(zones, zone.uuid)
                      const elsewhere = !group.members.includes(zone.uuid) && lead !== zone.uuid
                      const own = zones[lead]?.transport
                      return (
                        <label key={zone.uuid} className={cx('tf-li', 'tf-li-action', 'tf-li-check')} data-selected={selected.has(zone.uuid) || undefined}>
                          <span className="tf-state" aria-hidden="true" />
                          <span className="tf-li-lead"><span className="tf-li-glyph" style={{ clipPath: KIND_SHAPES.room }}><I.Speaker /></span></span>
                          <span className="tf-li-text">
                            <span className="tf-li-head">{zone.name}</span>
                            <span className="tf-li-sup">{zone.uuid === group.coordinator ? t('tf.thisRoom') : elsewhere ? t('tf.groupedWith', { room: zones[lead]?.name || '' }) : hasMusic(own) ? nowSummary(own, t).title : ''}</span>
                          </span>
                          <span className="tf-li-trail">
                            <span className="tf-check"><input type="checkbox" data-tenfoot-edit-room={zone.uuid} data-autofocus={zone === defaultRoom || undefined}
                                                  checked={selected.has(zone.uuid)} onChange={() => toggle(zone.uuid)} /><span aria-hidden="true"><I.Check /></span></span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                ) : (
                  <div className="tf-list">
                    {picking.map((uuid) => {
                      const zone = zones[uuid]
                      const tr = zone?.transport ?? {}
                      const two = twoLineMetadata(tr, t)
                      return (
                        <ListItem key={uuid} role="option" aria-selected={chosen === uuid} selected={chosen === uuid} data-tenfoot-edit-room={uuid} onClick={() => setChosen(uuid)}
                                  leading={<ShapeArt src={zone ? nowPlayingArt(zone.host, tr) : ''} shape={KIND_SHAPES.room} size={48} fallback="note" />}
                                  headline={two.line1 || zone?.name || ''} supporting={two.line2 || zone?.name}
                                  trailing={chosen === uuid ? <I.Check /> : null} />
                      )
                    })}
                  </div>
                )}
              </div>
              <Scrollbar viewportRef={list} viewportId={listId} label={title} content={step}
                         onReturn={focusVisibleRoom} onArrowRight={() => focusStill(headerRow()[0])} />
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}
