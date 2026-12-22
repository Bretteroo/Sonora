import { usePanelNavigation } from './panelNavigation.js'
import { usePanelListNavigation } from './usePanelListNavigation.js'
import React, { useLayoutEffect, useRef, useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { api } from '../../frontend/src/lib/api.js'
import { useScenes, applyScene, trySceneBody, reportText, sceneKey, sceneName, sceneSummaryLines, endSceneTest } from '../../frontend/src/lib/scenes.js'
import SceneEditor from './SceneEditor.jsx'
import SceneTimeLeft from '../../frontend/src/components/SceneTimeLeft.jsx'
import * as I from './icons.jsx'
import { Button, Confirm, Empty, IconButton, Loading, Skeleton } from './m3.jsx'
import { StandardPanelTitle, StandardRowStart, StandardRowOptions } from './StandardPanel.jsx'

import Scrollbar from './Scrollbar.jsx'

// Scenes side panel: lists, runs, tests, and edits saved multi-room scenes.
// SceneSummary formats each card; shared scene hooks and API helpers own
// persistence and execution, while SceneEditorPanel handles the editor.
// Scenes may span systems, so Shell's system filter is intentionally not applied.

// --- card summary and scene-page actions ---------------------------------------
// A scene's rooms and music, each group starting on a line of its own, its room names in bold.
function SceneSummary({ scene }) {
  const { t } = useI18n()
  return sceneSummaryLines(t, scene).map((line, n) => (
    <span key={n} className="tf-scene-line">
      {line.map((part, i) => (part.room ? <b key={i} className="tf-scene-room">{part.text}</b> : part.text))}
    </span>
  ))
}

export default function ScenesPanel({ zones, onMessage, onClose }) {
  const { t } = useI18n()
  const { scenesEpoch } = useSystem()
  const roomsKey = Object.values(zones).map((z) => z.name).join('|')
  const { households, scenes, active, loaded, reload } = useScenes(scenesEpoch, roomsKey)
  const [busy, setBusy] = useState('')
  const [editing, setEditing] = useState(null)   // null, or { scene }
  const [tried, setTried] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const header = useRef(null)
  const list = useRef(null)
  const pendingDelete = useRef(null)
  const pendingAdd = useRef(null)
  const waitingForScenes = useRef(false)
  const { panel, listId, rows, headerRow, rowAction, focus, focusEntry, focusVisible, onFocus, onKeyDown } =
    usePanelListNavigation({
      header, list, rowSelector: '[data-scene-row]', rowKey: (row) => row.dataset.sceneRow,
      preferredRow: (available) => available.find((row) => row.hasAttribute('data-on')), onClose,
    })

  usePanelNavigation(panel, {
    focusEntry: (opening) => {
      if (!opening) return focusVisible()
      waitingForScenes.current = rows().length === 0
      focusEntry()
    },
    back: onClose,
  })

  useLayoutEffect(() => {
    if (!loaded || !waitingForScenes.current) return
    waitingForScenes.current = false
    if (document.activeElement?.hasAttribute('data-scenes-back')) focusEntry({ fallback: false })
  }, [loaded])

  useLayoutEffect(() => {
    const request = pendingDelete.current
    if (!request || scenes.some((scene) => String(sceneKey(scene)) === request.key)) return
    pendingDelete.current = null
    if (document.activeElement === document.body || document.activeElement === request.origin) {
      const available = rows()
      const row = available[Math.min(request.index, available.length - 1)]
      ;(rowAction(row, 'run') || headerRow()[0])?.focus()
    }
  }, [scenes])

  useLayoutEffect(() => {
    const request = pendingAdd.current
    if (!request || editing || busy) return
    const row = rows().find((element) => element.dataset.sceneRow === request.key)
    const control = rowAction(row, 'run')
    if (!control) return
    pendingAdd.current = null
    requestAnimationFrame(() => {
      if (control.isConnected && [request.origin, document.body].includes(document.activeElement)) control.focus()
    })
  }, [scenes, editing, busy])

  const run = async (scene, key) => {
    if (busy) return
    setBusy(key)
    try {
      const report = await applyScene(t, scene)
      onMessage?.(reportText(t, scene, report))
    } catch { onMessage?.(reportText(t, scene, null)) }
    reload()
    setBusy('')
  }
  const end = async (scene, key) => {
    if (busy) return
    setBusy(`end:${key}`)
    try {
      const report = await api.endScene(key)
      onMessage?.(reportText(t, scene, report, true))
    } catch { onMessage?.(reportText(t, scene, null, true)) }
    reload()
    setBusy('')
  }
  const save = async (body) => {
    setBusy('save')
    try {
      if (editing.scene?.id) await api.updateScene(editing.scene.id, body)
      else {
        const created = await api.addScene(body)
        if (created?.id) pendingAdd.current = { key: String(sceneKey(created)), origin: editing.origin }
      }
      close(); reload()
    } catch { /* the editor stays open */ }
    setBusy('')
  }
  const tryIt = async (body) => {
    setBusy('try')
    try {
      const report = await trySceneBody(body)
      onMessage?.(reportText(t, body, report))
      setTried(true)
    } catch { onMessage?.(reportText(t, body, null)) }
    setBusy('')
  }
  const endTry = async () => {
    setBusy('try')
    try {
      const report = await endSceneTest()
      onMessage?.(reportText(t, editing.scene, report, true))
      setTried(false)
    } catch { onMessage?.(reportText(t, editing.scene, null, true)) }
    setBusy('')
  }
  // A test still on when the editor goes, by Save, Cancel, or its close box, ends with it.
  const close = () => { if (tried) endTry(); setEditing(null); setTried(false) }
  const remove = async ({ scene, origin }) => {
    const key = String(sceneKey(scene))
    const request = { key, origin, index: Math.max(0, rows().findIndex((row) => row.dataset.sceneRow === key)) }
    pendingDelete.current = request
    setConfirm(null)
    try { await api.removeScene(scene.id); reload() } catch {
      if (pendingDelete.current === request) pendingDelete.current = null
    }
  }
  const open = (origin, scene) => {
    focus(origin)
    setTried(false)
    pendingAdd.current = null
    setEditing({ scene, origin })
  }
  return (
    <>
      <div className="tf-scenes-panel" ref={panel} onKeyDown={onKeyDown} onFocus={onFocus}>
        <header className="tf-scenes-header" ref={header} role="group" aria-label={t('scenes.title')}>
          <StandardPanelTitle className="tf-room-groups-title" title={t('scenes.title')}
            start={<IconButton data-scenes-back label={t('common.back')} onClick={onClose}><I.Back /></IconButton>}
            end={<IconButton label={t('common.close')} onClick={onClose}><I.Close /></IconButton>} />
          <div className="tf-scenes-add-row" data-panel-secondary>
            <Button variant="filled" size="s" icon={<I.Plus />} disabled={!households.length}
                  onClick={(event) => open(event.currentTarget, null)}>{t('scenes.add')}</Button>
          </div>
        </header>
        <div className="tf-scenes-list-area">
          <div className="tf-scenes-list" ref={list} id={listId} role="group" aria-label={t('scenes.title')}>
            <div className="tf-scene-rows">
              {!loaded && <Skeleton label={t('desk.browse.loading')} kind="list" rows={3} />}
              {loaded && scenes.length === 0 && <Empty icon={<I.Clapper />} title={t('scenes.none')} body={t('scenes.noneBody')} />}
              {scenes.map((scene) => {
                const key = sceneKey(scene)
                const running = active?.[key]
                const working = busy === key || busy === `end:${key}`
                const name = sceneName(t, scene)
                return (
                  <article key={key} className="tf-scene-row" data-scene-row={key} data-on={Boolean(running) || undefined}
                           role="group" aria-label={name}>
                    <StandardRowStart action={
                      <Button name="run" variant="filled" size="xs" icon={running ? <I.Stop /> : <I.Play />}
                              aria-disabled={Boolean(busy) || undefined}
                              onClick={() => running ? end(scene, key) : run(scene, key)}>
                        {t(running ? 'scenes.end' : 'scenes.startScene')}
                      </Button>
                    } />
                    <span className="tf-scene-row-icon" aria-hidden="true">{working ? <Loading size={28} /> : <I.Clapper />}</span>
                    <div className="tf-scene-row-details">
                      <div className="tf-scene-row-title">
                        <strong>{name}</strong>
                        {running && <SceneTimeLeft on={running} className="tf-scene-time" Glyph={I.Infinity} />}
                      </div>
                      <div className="tf-scene-row-note">
                        {working
                          ? <span role="status">{t(busy === key ? 'scenes.applying' : 'scenes.ending')}</span>
                          : <SceneSummary scene={scene} />}
                      </div>
                    </div>
                    <div className="tf-scene-row-actions">
                      <StandardRowOptions name="options" actions={[
                        { id: 'edit', label: t('scenes.edit'), icon: <I.Edit />, select: (origin) => open(origin, scene) },
                        { id: 'delete', label: t('scenes.delete'), icon: <I.Trash />, danger: true,
                          select: (origin) => setConfirm({ scene, origin }) },
                      ]} />
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
          <Scrollbar viewportRef={list} viewportId={listId} label={t('scenes.title')} content={scenes}
                     onReturn={() => focusVisible('last')} onArrowRight={() => focus(headerRow()[0])} />
        </div>
      </div>
      {editing && (
        <SceneEditor scene={editing.scene} households={households} busy={busy === 'save' || busy === 'try'} tried={tried}
                     onBack={close} onClose={() => { close(); onClose() }} onSave={save} onTry={tryIt} onEnd={endTry} />
      )}
      {confirm && (
        <Confirm title={t('scenes.deleteTitle')} body={t('scenes.deleteBody', { name: confirm.scene.name })}
                 action={t('scenes.delete')} danger focusCancel icon={<I.Clapper />} onConfirm={() => remove(confirm)} onClose={() => setConfirm(null)} />
      )}
    </>
  )
}

// A scene that is on with every room it plays in stopped or paused, by
// hand or from another app, as the server says (backend/main.py,
// _watch_scenes): asked once whether to end it. No leaves it on.
export function SceneQuietAsk({ onMessage }) {
  const { t } = useI18n()
  const { sceneQuiet, actions } = useSystem()
  if (!sceneQuiet) return null
  const scene = { name: sceneQuiet.name }
  const end = async () => {
    actions.sceneQuietSeen()
    try { onMessage?.(reportText(t, scene, await api.endScene(sceneQuiet.key), true)) } catch { onMessage?.(reportText(t, scene, null, true)) }
    actions.scenesChanged()
  }
  return (
    <Confirm title={sceneQuiet.name} body={t('scenes.quiet.body', { name: sceneQuiet.name })}
             action={t('scenes.quiet.yes')} cancelLabel={t('scenes.quiet.no')} onConfirm={end} onClose={actions.sceneQuietSeen} />
  )
}
