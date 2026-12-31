import React, { useEffect, useRef, useState } from 'react'
import { useQueueRows } from '../../frontend/src/lib/useQueue.js'
import { RowGap } from '../../frontend/src/components/RowWindow.jsx'
import { createPortal } from 'react-dom'
import { api } from '../../frontend/src/lib/api.js'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import Art from '../../frontend/src/components/Art.jsx'
import { suggestedQueueName } from '../../frontend/src/lib/playlistName.js'
import { isConnectSession, isLoaded } from '../../frontend/src/lib/transport.js'
import * as G from './glyphs.jsx'
import { Confirm, ChoiceBox } from './kit.jsx'
import { Bars } from './Home.jsx'
import { Page } from './pages.jsx'
import { KeyboardPage } from './Keyboard.jsx'
import { deleteSound } from './sound.js'

// The Queue screen: the room's queue on the lens, each row a cover, the song, and who it is by;
// the row that is playing carries the screen's color and the three bars. A press on a row plays
// it. While Edit is on, a press brings up what can be done with the row instead (take it out,
// move it up or down, look at its Info & Options), and a finger has a key for each on the row
// itself. Edit, Save, and Clear are rows at the end of the list, under the songs, and the left
// half says where the music is coming from.

function QueueList({ zone, queue, onInfo, onEdited, edit, onEdit, onAsk, onPlayed }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const { items, reload } = queue
  const tr = zone?.transport || {}
  // A Spotify Connect session plays Spotify's own queue, which no controller can list: the
  // room's queue is not what plays.
  const inUse = (tr.source === 'queue' && !isConnectSession(tr)) || tr.source === 'external_session'
  const current = inUse ? (tr.track_number || 0) : 0
  const [pick, setPick] = useState(null)
  // Only the rows in view are drawn, and the queue is read on as the list nears the end of
  // what is held (lib/useQueue.js).
  const listRef = useRef(null)
  const rows = useQueueRows(listRef, queue, { rows: '.c3-qrow' })
  // The list opens on the playing song. In a long queue its row may be far from the rows
  // drawn at first, so it is brought into view, and takes the focus once it is drawn.
  const opened = useRef(false)
  const toFocus = useRef(false)
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    if (!opened.current && current > 0 && items.length >= current) {
      opened.current = true
      if (!list.querySelector('[aria-current]')) { toFocus.current = true; rows.show(current) }
    }
    const row = toFocus.current && list.querySelector('[aria-current]')
    if (row) { toFocus.current = false; row.focus({ preventScroll: true }) }
  })

  // A song chosen to play: the big player is where it is then watched, and is told which song,
  // so it shows that one from the first without waiting for the room to say it has got there.
  const play = async (n) => {
    onPlayed?.(n, items[n - 1] || null)
    await actions.seekTrack(zone.uuid, n)
    if (tr.state !== 'PLAYING') actions.play(zone.uuid)
  }
  const remove = async (n) => {
    deleteSound()
    await actions.removeFromQueue(zone.uuid, n)
    reload(); onEdited?.()
  }
  // To the place before `insertBefore`, counted from one.
  const move = async (from, insertBefore) => {
    const done = await actions.reorderQueue(zone.uuid, from, insertBefore)
    if (done) { reload(); onEdited?.() }
  }
  const up = (n) => { if (n > 1) move(n, n - 1) }
  const down = (n) => { if (n < items.length) move(n, n + 2) }

  if (!zone) return null
  if (items.length === 0) return <p className="c3-announce">{t('desk.queue.empty')}.</p>
  const extra = (key, glyph, label, onClick) => (
    <button key={key} type="button" className="c3-lens-row c3-queue-do" onClick={onClick}>
      <span className="c3-row-lead" aria-hidden="true">{glyph}</span>
      <span className="c3-row-text"><span className="c3-row-title">{label}</span></span>
    </button>
  )
  const picked = pick ? items[pick - 1] : null
  return (
    <div className="c3-qlist" ref={listRef}>
      {[<RowGap key="lead" lead rows={rows.from} height={rows.lead} />,
        ...items.slice(rows.from, rows.to).map((item, at) => {
        const index = rows.from + at
        const n = index + 1
        const isCurrent = n === current
        const press = () => (edit ? setPick(n) : play(n))
        return (
          <div key={`${item.id}-${index}`} className="c3-qrow" role="button" tabIndex={0}
               aria-current={isCurrent || undefined} data-autofocus={isCurrent ? '' : undefined} data-playing={isCurrent && tr.state === 'PLAYING' ? '' : undefined}
               onClick={press} onKeyDown={(event) => { if (event.key === 'Enter') press() }}>
            {edit && (
              <button type="button" className="c3-qrow-del" aria-label={t(item.kind === 'podcast' ? 'desk.queue.removeEpisode' : 'desk.queue.removeSong')}
                      onClick={(event) => { event.stopPropagation(); remove(n) }}><G.Close size={16} /></button>
            )}
            <span className="c3-art c3-art-row"><Art src={item.art} size={66} fallback="track" /></span>
            <span className="c3-qrow-text">
              <span className="c3-qrow-title">{item.title}</span>
              <span className="c3-qrow-sub">{item.artist || item.album || ''}</span>
            </span>
            {isCurrent && !edit && <span className="c3-qrow-state" aria-hidden="true">{tr.state === 'PLAYING' ? <Bars /> : <G.Pause size={14} />}</span>}
            {edit && (
              <span className="c3-qrow-move">
                <button type="button" aria-label={t('c3.queue.moveUp')} disabled={n === 1} onClick={(event) => { event.stopPropagation(); up(n) }}><G.ChevronUp size={18} /></button>
                <button type="button" aria-label={t('c3.queue.moveDown')} disabled={n === items.length} onClick={(event) => { event.stopPropagation(); down(n) }}><G.ChevronDown size={18} /></button>
              </span>
            )}
          </div>
        )
      }),
        <RowGap key="tail" height={rows.tail} />]}
      <p className="c3-lens-head c3-lens-rule" aria-hidden="true" />
      {extra('edit', edit ? <G.Check size={22} /> : <G.Edit size={22} />, edit ? t('common.done') : t('c3.queue.edit'), onEdit)}
      {!edit && extra('save', <G.Playlist size={22} />, t('desk.queue.save'), () => onAsk('save'))}
      {!edit && extra('clear', <G.Close size={22} />, t('desk.queue.clear'), () => onAsk('clear'))}
      {picked && (
        <ChoiceBox fromRow title={picked.title} value="" onClose={() => setPick(null)}
                   options={[
                     { value: 'remove', label: t(picked.kind === 'podcast' ? 'desk.queue.removeEpisode' : 'desk.queue.removeSong') },
                     { value: 'up', label: t('c3.queue.moveUp'), disabled: pick === 1 },
                     { value: 'down', label: t('c3.queue.moveDown'), disabled: pick === items.length },
                     { value: 'play', label: t('common.play') },
                     { value: 'info', label: t('desk.now.infoOptions') },
                   ]}
                   onPick={(what) => {
                     const n = pick
                     setPick(null)
                     if (what === 'remove') remove(n)
                     else if (what === 'up') up(n)
                     else if (what === 'down') down(n)
                     else if (what === 'play') play(n)
                     else onInfo?.(items[n - 1])
                   }} />
      )}
    </div>
  )
}

// Save and Clear for a queue, with their confirmations.
function QueueActions({ zone, queue, onMessage, onEdited, ask, onAsk }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  // Asked for from the keys beside the queue ('clear' or 'save'); answered here.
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
    if (done) onMessage?.(t('c3.queueSaved', { title }))
  }
  if (step === 'new') {
    return (
      <KeyboardPage fields={[{ prompt: t('desk.queue.enterName'), initial: suggestedQueueName(t, zone) }]} doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('c3.space')}
                    onBack={() => setStep('choose')} onDone={([title]) => save(title)} />
    )
  }
  if (step === 'over') {
    return (
      <>
        <Page title={t('c3.queue.saveOver')} list onClose={() => setStep('choose')} nav={[{ pos: 'l', back: true, onPress: () => setStep('choose') }]}
              options={(playlists || []).map((p) => ({ key: p.id, label: p.title, onPick: () => setOver(p) }))} />
        {over && <Confirm title={t('c3.queue.saveOverAsk', { name: over.title })} action={t('common.save')} onClose={() => setOver(null)} onConfirm={() => save(over.title, over.id)} />}
      </>
    )
  }
  return (
    <ChoiceBox title={t('c3.queue.chooseName')} value="" onClose={onClose}
               options={[{ value: 'new', label: t('c3.queue.enterNew') }, { value: 'over', label: t('c3.queue.saveOver') }]}
               onPick={(next) => setStep(next)} />
  )
}

// Where the music in the queue is coming from, at the foot of the left half: the service's logo
// and name, and the place in the queue.
function QueueFrom({ zone, serviceLogo }) {
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const [badFor, setBadFor] = useState('')
  // Drawn with the screen's own things at the foot of the left half, which the list does not
  // carry round with it.
  const [host, setHost] = useState(null)
  useEffect(() => { setHost(document.getElementById('c3-chips')) }, [])
  const name = tr.service_name || (tr.source ? t(`source.${tr.source}`) : '')
  // A Spotify Connect session's queue is Spotify's, and the speaker counts it as one song.
  const place = !isConnectSession(tr) && tr.track_number > 0 && tr.queue_length > 0 ? `${tr.track_number} / ${tr.queue_length}` : ''
  if ((!name && !place) || !host) return null
  const logo = tr.service_id != null ? serviceLogo?.(tr.service_id, zone.uuid) || '' : ''
  return createPortal(
    <div className="c3-queue-from">
      {logo && badFor !== logo ? <img className="c3-svc-badge" src={logo} alt="" onError={() => setBadFor(logo)} /> : null}
      <span>{[name, place].filter(Boolean).join('  ·  ')}</span>
    </div>,
    host,
  )
}

export function QueueProgram({ zone, queue, onInfo, onMessage, onEdited, edit = false, ask = null, onAsk, onEdit, serviceLogo, onPlayed }) {
  const { t } = useI18n()
  if (!zone) return <p className="c3-announce">{t('desk.browse.selectRoom')}</p>
  const tr = zone.transport || {}
  const inUse = (tr.source === 'queue' && !isConnectSession(tr)) || tr.source === 'external_session'
  return (
    <div className="c3-queue" data-edit={edit || undefined}>
      <header className="c3-header"><h1>{inUse || !isLoaded(tr) ? t('desk.queue.title') : `${t('desk.queue.title')} ${t('desk.queue.notInUse')}`}</h1></header>
      <QueueList zone={zone} queue={queue} onInfo={onInfo} onEdited={onEdited} edit={edit} onEdit={onEdit} onAsk={onAsk} onPlayed={onPlayed} />
      {inUse && <QueueFrom zone={zone} serviceLogo={serviceLogo} />}
      <QueueActions zone={zone} queue={queue} onMessage={onMessage} onEdited={onEdited} ask={ask} onAsk={onAsk} />
    </div>
  )
}
