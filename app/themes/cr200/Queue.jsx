import React, { useEffect, useRef, useState } from 'react'
import { useQueueRows } from '../../frontend/src/lib/useQueue.js'
import { RowGap } from '../../frontend/src/components/RowWindow.jsx'
import { api } from '../../frontend/src/lib/api.js'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import Art from '../../frontend/src/components/Art.jsx'
import { suggestedQueueName } from '../../frontend/src/lib/playlistName.js'
import { isConnectSession, isLoaded } from '../../frontend/src/lib/transport.js'
import * as G from './glyphs.jsx'
import { pt } from './layout.js'
import { Confirm, ChoiceBox, cx } from './kit.jsx'
import { Page } from './pages.jsx'
import { KeyboardPage } from './Keyboard.jsx'
import { deleteSound } from './sound.js'

// The Queue screen: the room's queue on a white ruled page, each row a cover,
// the song, and who it is by. The playing row is tinted, with a play or pause
// mark over its cover. A press on a row plays it, and a right click opens its
// menu. While Edit is on, every row shows a red disc that removes it and a
// handle to drag it to a new place. Clear, Edit, and Save are the soft buttons
// under the page.

function QueueList({ zone, queue, onInfo, onEdited }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const { items, reload } = queue
  const tr = zone?.transport || {}
  // A Spotify Connect session plays Spotify's own queue, which no controller can list: the
  // room's queue is not what plays.
  const inUse = (tr.source === 'queue' && !isConnectSession(tr)) || tr.source === 'external_session'
  const current = inUse ? (tr.track_number || 0) : 0
  const [drag, setDrag] = useState(null)
  const dragRef = useRef(null)
  const listRef = useRef(null)
  // Only the rows in view are drawn, and the queue is read on as the list
  // nears the end of what is held (lib/useQueue.js).
  const rows = useQueueRows(listRef, queue, { rows: '.cr-qrow' })
  const ROW = 74

  const play = async (n) => { await actions.seekTrack(zone.uuid, n); if (tr.state !== 'PLAYING') actions.play(zone.uuid) }
  const remove = async (n) => {
    await actions.removeFromQueue(zone.uuid, n)
    reload(); onEdited?.()
  }
  const move = async (from, insertBefore) => {
    const done = await actions.reorderQueue(zone.uuid, from, insertBefore)
    if (done) { reload(); onEdited?.() }
  }

  // Reordering by the handle: the row itself follows the pointer, and the rows it passes step
  // aside by one row each to show where it will land. `target` is the gap it would drop into.
  const gapFor = (n, dy) => {
    const at = Math.max(0, Math.min(items.length - 1, Math.round((n - 1) + dy / ROW)))
    return at < n - 1 ? at : at + 1
  }
  const onHandleDown = (event, n) => {
    if (event.button !== 0) return
    event.preventDefault()
    const y = pt(event.clientY)
    dragRef.current = { n, startY: y }
    listRef.current?.setPointerCapture?.(event.pointerId)
    setDrag({ n, dy: 0, target: n })
  }
  const onMove = (event) => {
    const d = dragRef.current
    if (!d) return
    const dy = pt(event.clientY) - d.startY
    setDrag({ n: d.n, dy, target: gapFor(d.n, dy) })
  }
  const onUp = async () => {
    const d = dragRef.current
    dragRef.current = null
    const target = drag?.target
    setDrag(null)
    if (!d || target == null || target === d.n - 1 || target === d.n) return
    await move(d.n, target + 1)
  }

  if (!zone) return null
  if (items.length === 0) return <p className="cr-announce cr-announce-dark">{t('desk.queue.empty')}.</p>
  return (
    <div className={cx('cr-qlist', drag && 'cr-qlist-dragging')} ref={listRef} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      {[<RowGap key="lead" lead rows={rows.from} height={rows.lead} />,
        ...items.slice(rows.from, rows.to).map((item, at) => {
        const index = rows.from + at
        const n = index + 1
        const isCurrent = n === current
        const shift = drag && drag.target != null && drag.n !== n
          ? ((index >= drag.target && index < drag.n - 1) ? ROW : (index < drag.target && index > drag.n - 1) ? -ROW : 0) : 0
        return (
          <div key={`${item.id}-${index}`} className="cr-qrow" role="button" tabIndex={0}
               aria-current={isCurrent || undefined} data-dragging={drag?.n === n || undefined}
               data-playing={isCurrent && tr.state === 'PLAYING' ? '' : undefined}
               style={drag?.n === n ? { transform: `translateY(${drag.dy}px)` } : shift ? { transform: `translateY(${shift}px)` } : undefined}
               onClick={() => play(n)} onKeyDown={(event) => { if (event.key === 'Enter') play(n) }}>
            {/* While the queue is being edited: a red disc that takes the row out, and at the far end a handle to move it by. */}
            <button type="button" className="cr-qrow-del" aria-label={t(item.kind === 'podcast' ? 'desk.queue.removeEpisode' : 'desk.queue.removeSong')}
                    onClick={(event) => { event.stopPropagation(); deleteSound(); remove(n) }}><G.Close size={18} /></button>
            {/* The row that is playing shows where the transport stands in place of its cover: a
                gray arrowhead, two bars, or a square. */}
            {isCurrent ? (
              <span className="cr-art-row cr-qrow-state" aria-hidden="true">
                {tr.state === 'PLAYING' ? <svg viewBox="0 0 15 25" width="15" height="25"><path d="M0 0v25l15-12.5z" fill="currentColor" /></svg>
                  : tr.state === 'PAUSED_PLAYBACK' ? <svg viewBox="0 0 12 20" width="12" height="20"><path d="M0 0h4v20H0zM8 0h4v20H8z" fill="currentColor" /></svg>
                    : <svg viewBox="0 0 16 16" width="16" height="16"><path d="M0 0h16v16H0z" fill="currentColor" /></svg>}
              </span>
            ) : (
              <span className="cr-art cr-art-row"><Art src={item.art} size={66} fallback="track" /></span>
            )}
            <span className="cr-qrow-text">
              <span className="cr-qrow-title">{item.title}</span>
              <span className="cr-qrow-sub">{item.artist || item.album || ''}</span>
            </span>
            <span className="cr-qrow-handle" title={t('cr.dragToReorder')} onPointerDown={(event) => onHandleDown(event, n)} onClick={(event) => event.stopPropagation()}><G.ChevronUp size={18} /><G.ChevronDown size={18} /></span>
          </div>
        )
      }),
        <RowGap key="tail" height={rows.tail} />]}
    </div>
  )
}

// Save and Clear for a queue, with their confirmations.
function QueueActions({ zone, queue, onMessage, onEdited, ask, onAsk }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  // Asked for from the soft buttons under the queue ('clear' or 'save'); answered here.
  return (
    <>
      {ask === 'clear' && (
        <Confirm title={t('desk.queue.clearBody')} action={t('win.queue.clearAction')}
                 onClose={() => onAsk(null)}
                 onConfirm={async () => { onAsk(null); await actions.clearQueue(zone.uuid); queue.reload(); onEdited?.() }} />
      )}
      {ask === 'save' && <SaveQueue zone={zone} onClose={() => onAsk(null)} onMessage={onMessage} />}
    </>
  )
}

// Save: under a new name typed on the keyboard, or over a playlist already kept.
function SaveQueue({ zone, onClose, onMessage }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const [step, setStep] = useState('choose')
  const [playlists, setPlaylists] = useState(null)
  const [over, setOver] = useState(null)
  // This browser's list is saved to the household it was browsed in, and over a playlist of its.
  const home = zone.transport?.queue_zone || zone.uuid
  useEffect(() => {
    if (step !== 'over') return undefined
    let live = true
    api.playlists(home).then((r) => { if (live) setPlaylists(r.items || []) }).catch(() => { if (live) setPlaylists([]) })
    return () => { live = false }
  }, [step, home])
  const save = async (title, id = '') => {
    onClose()
    const done = await actions.saveQueue(zone.uuid, title, id)
    if (done) onMessage?.(t('cr.queueSaved', { title }))
  }
  if (step === 'new') {
    return (
      <KeyboardPage fields={[{ prompt: t('desk.queue.enterName'), initial: suggestedQueueName(t, zone) }]} doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('cr.space')}
                    onBack={() => setStep('choose')} onDone={([title]) => save(title)} />
    )
  }
  if (step === 'over') {
    return (
      <>
        <Page title={t('cr.queue.saveOver')} list onClose={() => setStep('choose')} nav={[{ pos: 'l', back: true, onPress: () => setStep('choose') }]}
              options={(playlists || []).map((p) => ({ key: p.id, label: p.title, onPick: () => setOver(p) }))} />
        {over && <Confirm title={t('cr.queue.saveOverAsk', { name: over.title })} action={t('common.save')} onClose={() => setOver(null)} onConfirm={() => save(over.title, over.id)} />}
      </>
    )
  }
  return (
    <ChoiceBox title={t('cr.queue.chooseName')} value="" onClose={onClose}
               options={[{ value: 'new', label: t('cr.queue.enterNew') }, { value: 'over', label: t('cr.queue.saveOver') }]}
               onPick={(next) => setStep(next)} />
  )
}

export function QueueProgram({ zone, queue, onInfo, onMessage, onEdited, edit = false, ask = null, onAsk }) {
  const { t } = useI18n()
  if (!zone) return <p className="cr-announce">{t('desk.browse.selectRoom')}</p>
  const tr = zone.transport || {}
  const inUse = (tr.source === 'queue' && !isConnectSession(tr)) || tr.source === 'external_session'
  // The queue is a white page under the navy title band: a cover, the song in black, and who
  // it is by in blue. Clear, Edit, and Save are the soft buttons under it.
  return (
    <div className="cr-queue" data-edit={edit || undefined}>
      <header className="cr-header"><h1>{inUse || !isLoaded(tr) ? t('desk.queue.title') : `${t('desk.queue.title')} ${t('desk.queue.notInUse')}`}</h1></header>
      <QueueList zone={zone} queue={queue} onInfo={onInfo} onEdited={onEdited} />
      <QueueActions zone={zone} queue={queue} onMessage={onMessage} onEdited={onEdited} ask={ask} onAsk={onAsk} />
    </div>
  )
}
