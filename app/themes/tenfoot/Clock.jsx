import { usePanelNavigation } from './panelNavigation.js'
import { usePanelListNavigation } from './usePanelListNavigation.js'
import { NativeSliderThumb } from './ActiveSliderThumb.jsx'
import { handleSliderModeKey } from './sliderKeys.js'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api } from '../../frontend/src/lib/api.js'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { orderedHouseholds } from '../../frontend/src/lib/format.js'
import { useAlarms, recurrenceKey, recurrenceDays } from '../../frontend/src/lib/useAlarms.js'
import { useListMotion } from '../../frontend/src/lib/listMotion.js'
import { useSleepTimers, SLEEP_CHOICES, sleepLabel, clockText } from '../../frontend/src/lib/useSleepTimer.js'
import AlarmEditorPanel from '../../frontend/src/components/AlarmEditorPanel.jsx'
import * as I from './icons.jsx'
import { Sheet, Button, Switch, Confirm, Empty, IconButton, Select, Skeleton } from './m3.jsx'
import { StandardPanelTitle, StandardRowStart, panelHeaderRows, panelEntryHeaderRow, movePanelFocus, visiblePanelRows, closestPanelControl } from './StandardPanel.jsx'
import { groupTitle, groupAlarmRoom, roomAlarmStatus, nextTransport } from './data.js'
import Scrollbar from './Scrollbar.jsx'
import { TimeField, useHouseholdClock } from './Pickers.jsx'
import { renderedControlRows } from './navigation.js'

const enabledControls = (scope) => [...(scope?.querySelectorAll('button:not(:disabled), input:not(:disabled)') || [])]
  .filter((element) => element.tabIndex >= 0 && !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
    element.getClientRects().length > 0)
const focusStill = (element) => element?.focus({ preventScroll: true })

function ActiveAlarmRow({ id, title, status, onSnooze, onStop }) {
  const { t } = useI18n()
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sounding = status === 'tf.alarmSounding'
  const run = async (action) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (error) {
      setError(error.message)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <div className="tf-clock-row tf-active-alarm" data-clock-row={`active-${id}`}
         data-clock-active-alarm role="group" aria-label={`${title} · ${t(status)}`}>
      <div className="tf-clock-row-details">
        <div className="tf-clock-row-title">
          <strong>{title}</strong>
          {!sounding && <I.Moon className="tf-alarm-state-icon" aria-hidden="true" />}
        </div>
        {error && <p className="tf-error" role="status">{error}</p>}
      </div>
      <div className="tf-clock-row-controls">
        {sounding && <Button name="snooze" variant="outlined" aria-disabled={busy || undefined}
                             onClick={() => run(onSnooze)}>{t('tf.snoozeAlarm')}</Button>}
        <Button name="stop-alarm" variant="filled" aria-disabled={busy || undefined} aria-busy={busy || undefined}
                onClick={() => run(onStop)}>{t('tf.stopAlarm')}</Button>
      </div>
    </div>
  )
}

export default function ClockPage({ households, zones, activeZone, activeGroup, systemFilter, onClose }) {
  const { t } = useI18n()
  const { zoneList, groups, actions } = useSystem()
  const ordered = orderedHouseholds(households).filter((h) => !systemFilter || systemFilter === 'all' || h.id === systemFilter)
  const sleepGroups = groups.filter((group) => {
    const room = zones[group.coordinator]
    return room && (room.local || ordered.some((household) => household.zone_uuids.includes(group.coordinator)))
  })
  const activeAlarms = sleepGroups.flatMap((group) => {
    const room = groupAlarmRoom(group, zones)
    return room ? [{ id: group.coordinator, group, room, status: roomAlarmStatus(room) }] : []
  })
  const [tab, setTab] = useState(null)
  const [clockTab, setClockTab] = useState('sleep')
  const activeHh = tab && ordered.some((h) => h.id === tab) ? tab
    : (activeZone && ordered.find((h) => h.zone_uuids.includes(activeZone.uuid))?.id) || ordered[0]?.id
  const zoneUuid = ordered.find((h) => h.id === activeHh)?.zone_uuids?.find((u) => zones[u]) || ''
  const { alarms, error, busy, toggle, remove, create, update, clock } = useAlarms(zoneUuid)
  const motion = useListMotion(alarms, (a) => a.ID, { moveMs: 350, enterAfterMove: true })
  const rooms = zoneList.filter((z) => households.find((h) => h.id === activeHh)?.zone_uuids.includes(z.uuid)).sort((a, b) => a.name.localeCompare(b.name))
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const header = useRef(null)
  const sleepList = useRef(null)
  const alarmList = useRef(null)
  const removed = useRef(null)
  const added = useRef(null)
  const editorOpener = useRef(null)
  const lastControl = useRef(null)
  const { panel, rows, headerRow, rowAction, remembered, focusEntry, focusVisible, focusHeader, onFocus, onKeyDown } =
    usePanelListNavigation({
      header, viewport: () => (clockTab === 'sleep' ? sleepList : alarmList).current,
      rowSelector: '[data-clock-row]:not([aria-hidden="true"])', rowKey: (row) => row.dataset.clockRow,
      controls: enabledControls, preferredAction: 'enabled', memoryKey: clockTab, onClose,
      preferredRow: (available) => available.find((row) => row.hasAttribute('data-clock-preferred')),
      firstRowUp: () => header.current.querySelector('[role="tab"][aria-selected="true"]'),
      entryControl: () => clockTab === 'alarms' && enabledControls(alarmList.current).find((control) => control.name === 'snooze'),
    })
  const music = (a) => a.scene_name || (a.ProgramURI === 'x-rincon-buzzer:0' ? t('win.alarm.chime') : (a.music || a.ProgramTitle || a.program_title || ''))

  usePanelNavigation(panel, {
    focusEntry: (opening) => opening ? focusEntry() : focusVisible(),
    back: onClose,
  })

  useLayoutEffect(() => {
    const request = removed.current
    if (busy || confirm || editing || clockTab !== 'alarms') return
    const focused = document.activeElement
    const created = added.current
    if (created) {
      if (created.zone !== zoneUuid || error) added.current = null
      else if (alarms && alarms !== created.before) {
        const newAlarms = alarms.filter((alarm) => !created.ids.has(String(alarm.ID)))
        const { definition } = created
        const alarm = newAlarms.length === 1 ? newAlarms[0] : newAlarms.find((item) =>
          item.StartTime === definition.start_time && item.Recurrence === definition.recurrence &&
          (definition.scene ? item.scene === definition.scene : item.RoomUUID === definition.room_uuid))
        if (alarm) {
          const row = rows().find((element) => element.dataset.clockRow === String(alarm.ID))
          const control = rowAction(row)
          if (!control) return
          added.current = null
          // The closing editor restores focus to Add during its cleanup.
          requestAnimationFrame(() => {
            if (control.isConnected && [created.origin, alarmList.current, document.body].includes(document.activeElement)) control.focus()
          })
          return
        }
        added.current = null
      }
    }
    if (request && alarms && !alarms.some((alarm) => String(alarm.ID) === request.id)) {
      removed.current = null
      if (focused === document.body || focused === request.origin || focused === alarmList.current) {
        const available = rows().filter((row) => row.dataset.clockRow !== request.id)
        ;(rowAction(available[Math.min(request.index, available.length - 1)]) || headerRow()[0])?.focus()
      }
    } else if (focused === document.body && lastControl.current) {
      if (lastControl.current.isConnected && !lastControl.current.disabled && !lastControl.current.closest('[hidden], [aria-hidden="true"]')) {
        focusStill(lastControl.current)
      } else if (['snooze', 'stop-alarm'].includes(lastControl.current.name)) {
        const available = rows()
        const active = available.find((row) => row.dataset.clockRow === remembered()?.id) ||
          available.find((row) => row.hasAttribute('data-clock-active-alarm'))
        focusStill(rowAction(active, lastControl.current.name) || available[0]?.querySelector('button') ||
          header.current.querySelector('#tf-clock-tab-alarms'))
      } else focusVisible()
    }
    if (request?.finished && alarms?.some((alarm) => String(alarm.ID) === request.id)) removed.current = null
  })

  const openEditor = (event, alarm) => {
    editorOpener.current = event.currentTarget
    focusStill(event.currentTarget)
    setEditing(alarm)
  }
  const saveAlarm = async (definition) => {
    if (editing !== 'new') return update(editing.ID, definition)
    const request = {
      zone: zoneUuid, before: alarms, ids: new Set(alarms?.map((alarm) => String(alarm.ID))),
      origin: editorOpener.current, definition,
    }
    const message = await create(definition)
    if (!message) added.current = request
    return message
  }
  const deleteAlarm = async () => {
    const available = rows()
    const index = available.findIndex((row) => row.dataset.clockRow === String(confirm.ID))
    const request = { id: String(confirm.ID), index: Math.max(0, index), origin: lastControl.current }
    removed.current = request
    setConfirm(null)
    await remove(confirm.ID)
    request.finished = true
  }
  return (
    <>
      <div className="tf-clock" ref={panel} onKeyDownCapture={(event) => {
        if (event.currentTarget.contains(event.target) && !event.defaultPrevented &&
            !event.altKey && !event.ctrlKey && !event.metaKey &&
            event.key === 'Enter' && event.target.matches('[role="switch"]')) {
          event.preventDefault()
          event.stopPropagation()
          if (!event.repeat) event.target.click()
          return
        }
        onKeyDown(event)
      }} onFocus={(event) => {
        if (!event.currentTarget.contains(event.target)) return
        onFocus(event)
        lastControl.current = event.target
      }}>
        <header className="tf-clock-header" ref={header} role="group" aria-label={t('desk.browse.alarms')}>
          <StandardPanelTitle className="tf-clock-title" title={t('desk.browse.alarms')}
            start={<IconButton label={t('common.back')} onClick={onClose}><I.Back /></IconButton>}
            end={<IconButton label={t('common.close')} onClick={onClose}><I.Close /></IconButton>} />
          <div className="tf-clock-tabs" data-panel-secondary>
            <div className="tf-tabs" role="tablist">
              {[['sleep', t('desk.browse.sleepTimer'), <I.Moon key="sleep" />], ['alarms', t('desk.browse.alarms'), <I.Alarm key="alarms" />]].map(([id, label, icon]) => (
                <button key={id} type="button" role="tab" id={`tf-clock-tab-${id}`} aria-selected={clockTab === id}
                        aria-controls={`tf-clock-panel-${id}`} onClick={() => setClockTab(id)}>
                  <span className="tf-state" aria-hidden="true" />{icon}<span>{label}</span>
                </button>
              ))}
            </div>
            {clockTab === 'alarms' && (
              <div className="tf-clock-actions">
                {ordered.length > 1 && <Select label={t('desk.showSystem')} value={activeHh || ''} onChange={(event) => setTab(event.target.value)}>
                  {ordered.map((household) => <option key={household.id} value={household.id}>{household.generation}</option>)}
                </Select>}
                <Button variant="filled" size="s" icon={<I.Plus />} disabled={busy || !zoneUuid}
                        onClick={(event) => openEditor(event, 'new')}>{t('win.alarms.add')}</Button>
              </div>
            )}
          </div>
        </header>
        <div className="tf-clock-list-area">
          <section className="tf-clock-list" ref={sleepList} role="tabpanel" id="tf-clock-panel-sleep"
                   aria-labelledby="tf-clock-tab-sleep" hidden={clockTab !== 'sleep'}>
            <div><SleepTimers groups={sleepGroups} zones={zones} activeId={activeGroup?.coordinator} /></div>
          </section>
          <section className="tf-clock-list" ref={alarmList} role="tabpanel" id="tf-clock-panel-alarms"
                   aria-labelledby="tf-clock-tab-alarms" hidden={clockTab !== 'alarms'}>
            <div>
              {activeAlarms.length > 0 && (
                <section className="tf-active-alarms" aria-label={t('tf.activeAlarms')}>
                  <h3 className="tf-active-alarm-heading">{t('tf.activeAlarms')}</h3>
                  {activeAlarms.map(({ id, group, room, status }) => (
                    <ActiveAlarmRow key={id} id={id} title={groupTitle(group, zones, t)} status={status}
                      onSnooze={() => api.snoozeAlarm(room.uuid)}
                      onStop={() => room.transport?.snooze_running || nextTransport(room.transport) === 'stop'
                        ? actions.stop(room.uuid) : actions.pause(room.uuid)} />
                  ))}
                </section>
              )}
              {alarms === null && !error && <Skeleton label={t('desk.browse.loading')} rows={4} />}
              {error && <p className="tf-error">{error}</p>}
              {alarms && alarms.length === 0 && !motion.rows.length && <Empty icon={<I.Alarm />} title={t('desk.alarms.none')} />}
              {motion.rows.map(({ item: alarm, ...row }) => {
                const on = alarm.Enabled === '1'
                const recurrence = recurrenceKey(alarm.Recurrence)
                const time = clock(alarm.StartTime)
                const room = alarm.scene_name ? t('win.alarms.scene') : (alarm.room || '—')
                const schedule = recurrence === 'ON'
                  ? recurrenceDays(alarm.Recurrence).map((day) => t(`desk.alarms.day.${day}`)).join(', ')
                  : t(`desk.alarms.recurrence.${recurrence}`)
                const disabled = busy || row.phase === 'leave'
                return (
                  <div key={alarm.ID} {...motion.bind(row)} className="tf-clock-row"
                       data-clock-row={alarm.ID} data-enabled={on || undefined} role="group" aria-label={`${time} ${room}`}>
                    <StandardRowStart action={
                      <Switch name="enabled" checked={on} disabled={disabled} onChange={(value) => toggle(alarm.ID, value)}
                              ariaLabel={`${time} ${room} ${t('desk.alarms.enabled')}`} />
                    } />
                    <div className="tf-clock-row-details">
                      <div className="tf-clock-row-title"><strong className="tf-alarm-time">{time}</strong><span>{room}</span></div>
                      <div className="tf-clock-row-note">{[schedule, music(alarm)].filter(Boolean).join(' · ')}</div>
                    </div>
                    <div className="tf-clock-row-controls">
                      <IconButton size="xs" name="edit" label={`${t('win.alarms.edit')}: ${time} ${room}`} disabled={disabled}
                                  onClick={(event) => openEditor(event, alarm)}><I.Edit /></IconButton>
                      <IconButton size="xs" name="delete" label={`${t('desk.alarms.delete')}: ${time} ${room}`} disabled={disabled}
                                  onClick={(event) => { focusStill(event.currentTarget); setConfirm(alarm) }}><I.Trash /></IconButton>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
          <Scrollbar viewportRef={clockTab === 'sleep' ? sleepList : alarmList} viewportId={`tf-clock-panel-${clockTab}`}
                     label={t(clockTab === 'sleep' ? 'desk.browse.sleepTimer' : 'desk.browse.alarms')}
                     content={clockTab === 'sleep' ? sleepGroups.length : (alarms?.length || 0) + activeAlarms.length}
                     onReturn={() => focusVisible('last')} onArrowRight={focusHeader} />
        </div>
      </div>
      {editing && <AlarmEditor zone={zoneUuid} alarm={editing} rooms={rooms} households={households} busy={busy}
                              onClose={() => setEditing(null)} onExit={() => { setEditing(null); onClose() }}
                              onSave={saveAlarm} />}
      {confirm && (
        <Confirm title={t('desk.alarms.deleteTitle')} body={confirm.scene_name ? t('desk.alarms.deleteSceneBody', { time: clock(confirm.StartTime), scene: confirm.scene_name })
                   : t('desk.alarms.deleteBody', { time: clock(confirm.StartTime), room: confirm.room || '' })}
                 action={t('desk.alarms.delete')} danger disabled={busy} icon={<I.Alarm />} focusCancel
                 onConfirm={deleteAlarm} onClose={() => setConfirm(null)} />
      )}
    </>
  )
}

function SleepTimers({ groups, zones, activeId }) {
  const { t } = useI18n()
  const { timers, set, cancel } = useSleepTimers()
  const [choice, setChoice] = useState({})
  if (!groups.length) return <Empty icon={<I.Moon />} title={t('tf.noRooms')} />
  return groups.map((group) => {
    const uuid = group.coordinator
    const mine = timers.find((row) => row.zone === uuid)
    const minutes = choice[uuid] || 30
    const name = groupTitle(group, zones, t)
    return (
      <div key={group.id || uuid} className="tf-clock-row" data-clock-row={uuid} role="group"
           aria-label={name} data-clock-preferred={uuid === activeId || undefined} data-enabled={Boolean(mine) || undefined}>
        <StandardRowStart action={
          <Switch name="enabled" checked={Boolean(mine)} ariaLabel={name} onChange={(on) => (on ? set(uuid, minutes) : cancel(uuid))} />
        } />
        <div className="tf-clock-row-details">
          <div className="tf-clock-row-title"><strong>{name}</strong></div>
          {mine && <div className="tf-clock-row-note"><span className="tf-sleep-clock tf-mono" aria-live="off">{clockText(mine.seconds)}</span></div>}
        </div>
        <div className="tf-clock-row-controls">
          <Select name="duration" value={String(minutes)} aria-label={`${name}: ${t('win.alarm.duration')}`}
                  onChange={(event) => {
                    const next = Number(event.target.value)
                    setChoice((previous) => ({ ...previous, [uuid]: next }))
                    if (mine) set(uuid, next)
                  }}>
            {SLEEP_CHOICES.map((m) => <option key={m} value={m}>{sleepLabel(t, m)}</option>)}
          </Select>
        </div>
      </div>
    )
  })
}

function AlarmEditor({ zone, alarm, rooms, households, busy, onClose, onExit, onSave }) {
  const clock = useHouseholdClock(zone)
  const { t } = useI18n()
  const header = useRef(null)
  const body = useRef(null)
  const bodyId = React.useId()
  const restore = useRef(null)
  const previousPicker = useRef(false)
  const [picker, setPicker] = useState(null)
  const [refused, setRefused] = useState('')
  const [adjusting, setAdjusting] = useState(null)
  const [durationPart, setDurationPart] = useState(null)
  const durationInputs = () => [...body.current.querySelectorAll('input.dk-timefield-part:not(:disabled)')]
  const picking = Boolean(picker)
  const title = t(picking ? 'win.alarm.browseTitle' : alarm === 'new' ? 'win.alarm.addTitle' : 'win.alarm.editTitle')

  const headerRows = () => panelHeaderRows(header.current, enabledControls)
  const editorControls = () => renderedControlRows(body.current).flat()
  const enterBody = () => {
    const controls = editorControls()
    ;(controls.includes(restore.current) ? restore.current : controls[0] || body.current).focus()
  }
  const returnFromThumb = () => {
    const visible = visiblePanelRows(body.current, editorControls())
    focusStill((visible.includes(restore.current) ? restore.current : visible[0]) || panelEntryHeaderRow(headerRows())[0])
  }
  const back = () => {
    if (!picking) onClose()
    else {
      const parent = body.current.querySelector('.alarm-picker-back')
      if (parent) {
        body.current.focus({ preventScroll: true })
        parent.click()
      } else picker.cancel()
    }
  }

  useEffect(() => {
    if (picking) {
      previousPicker.current = true
      ;(body.current.querySelector('.alarm-picker-row') || body.current).focus()
    } else if (previousPicker.current) {
      previousPicker.current = false
      ;(body.current.querySelector('.alarm-inline .alarm-btn') || body.current).focus()
    }
  }, [picking])

  useEffect(() => {
    if (!picking) return undefined
    const viewport = body.current
    const observer = new MutationObserver(() => {
      if (document.activeElement === viewport || (document.activeElement === document.body && !restore.current?.isConnected)) {
        ;(viewport.querySelector('.alarm-picker-row') || viewport).focus()
      }
    })
    observer.observe(viewport, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [picking])

  const save = async (definition) => {
    const message = await onSave(definition)
    if (message) setRefused(message)
    else onClose()
  }
  const onKeyDown = (event) => {
    const { target, key, currentTarget } = event
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (!currentTarget.contains(target)) return
    const vertical = key === 'ArrowUp' || key === 'ArrowDown'
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const consume = () => { event.preventDefault(); event.stopPropagation() }
    const range = target.matches('input[type="range"]')

    const rangeActive = range && target === adjusting?.element
    if (range && handleSliderModeKey(event, {
      active: rangeActive,
      onStart: () => setAdjusting({ element: target, value: target.value }),
      onCommit: () => setAdjusting(null),
      onCancel: () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(target, adjusting.value)
        target.dispatchEvent(new Event('input', { bubbles: true }))
        setAdjusting(null)
      },
    })) return
    if (rangeActive && key !== 'Tab') {
      if (vertical) consume()
      return
    }

    if (target.matches('input.dk-timefield-part')) {
      const active = durationPart !== null
      if (key === 'Enter' || (active && key === 'Backspace')) {
        consume()
        if (!event.repeat) setDurationPart(active ? null : durationInputs().indexOf(target))
        return
      }
      if (active && vertical) {
        const viewport = body.current
        // The shared field keys each input by its value, so a step replaces the input.
        requestAnimationFrame(() => {
          if (body.current === viewport && !target.isConnected && document.activeElement === document.body) {
            durationInputs()[durationPart]?.focus({ preventScroll: true })
          }
        })
        return
      }
      if (active && horizontal) {
        consume()
        return
      }
      if (key === 'Backspace') {
        event.stopPropagation()
        return
      }
    }
    if (key === 'Escape' || key === 'Backspace') {
      consume()
      if (!event.repeat) back()
    } else if (key === 'Tab') {
      const [top, bottom] = headerRows()
      const first = top[0]
      const last = currentTarget.querySelector('.tf-scrollbar:not([inert]) .tf-scroll-thumb') ||
        editorControls().at(-1) || bottom.at(-1) || top.at(-1)
      if ((event.shiftKey && target === first) || (!event.shiftKey && target === last)) {
        consume()
        focusStill(event.shiftKey ? last : first)
      }
    } else if (key === 'Enter' &&
               (event.repeat || target.matches('input[type="checkbox"], input[type="radio"]'))) {
      consume()
      if (!event.repeat) target.click()
    } else if (!target.closest('.tf-scrollbar') &&
               (vertical || horizontal || (range && ['Home', 'End', 'PageUp', 'PageDown'].includes(key)))) {
      consume()
      if (!horizontal && !vertical) return
      const rows = renderedControlRows(body.current)
      const index = rows.findIndex((row) => row.includes(target))
      const rowControls = rows[index]
      movePanelFocus({
        key, target, headerRows: headerRows(), rowControls, firstRow: index === 0,
        thumb: currentTarget.querySelector('.tf-scrollbar:not([inert]) .tf-scroll-thumb'),
        enterList: enterBody,
        moveRow: (delta) => closestPanelControl(target, rows[index + delta] || [])?.focus(),
      })
    }
  }

  return (
    <>
      <Sheet title={title} onClose={back} className="tf-alarm-editor tf-player-popup">
        <div className="tf-alarm-editor-layout" onKeyDownCapture={onKeyDown}
             data-adjusting={adjusting ? '' : undefined}
             data-duration-adjusting={durationPart !== null || undefined}
             onFocus={(event) => {
               if (event.target === body.current && !picking) enterBody()
               else if (body.current.contains(event.target) && event.target !== body.current) restore.current = event.target
               if (durationPart !== null && event.target !== durationInputs()[durationPart]) setDurationPart(null)
               if (adjusting && event.target !== adjusting.element && !adjusting.element.contains(event.target)) setAdjusting(null)
             }}>
          <header className="tf-alarm-editor-header" ref={header}>
            <StandardPanelTitle title={title}
              start={<IconButton label={t('common.back')} onClick={back}><I.Back /></IconButton>}
              end={<IconButton label={t('common.close')} onClick={onExit}><I.Close /></IconButton>} />
            <div className="tf-alarm-editor-actions" data-panel-secondary>
              {picking
                ? <Button variant="filled" size="s" disabled={!picker.chosen} onClick={picker.set}>{t('win.alarm.setMusic')}</Button>
                : <Button variant="filled" size="s" type="submit" form="tf-alarm-form" disabled={busy || !rooms.length}>{t('common.save')}</Button>}
            </div>
          </header>
          <div className="tf-alarm-editor-area">
            <div className="tf-sheet-body tf-alarm-editor-settings" ref={body} id={bodyId} tabIndex={-1} data-autofocus>
              <AlarmEditorPanel heading={false} formId="tf-alarm-form" Select={Select} TimeInput={TimeField} clock={clock}
                                onPicker={setPicker} alarm={alarm === 'new' ? null : alarm} rooms={rooms}
                                households={households} busy={busy} onCancel={onClose} onSave={save} />
            </div>
            <Scrollbar viewportRef={body} viewportId={bodyId} label={title} content={picking}
                       onReturn={returnFromThumb} onArrowRight={() => focusStill(panelEntryHeaderRow(headerRows())[0])} />
          </div>
          {adjusting?.element?.matches('input[type="range"]') && adjusting.element.isConnected && <NativeSliderThumb input={adjusting.element} />}
        </div>
      </Sheet>
      {refused && (
        <Confirm title={t('win.alarm.notSaved')} body={refused} action={t('common.ok')} cancelable={false}
                 onConfirm={() => setRefused('')} onClose={() => setRefused('')} />
      )}
    </>
  )
}
