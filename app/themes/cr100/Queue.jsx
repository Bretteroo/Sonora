import React, { useEffect, useRef, useState } from 'react'
import Art from '../../frontend/src/components/Art.jsx'
import { api } from '../../frontend/src/lib/api.js'
import { suggestedQueueName } from '../../frontend/src/lib/playlistName.js'
import { useKeys } from './engine.js'
import { menu, msg, picker, keyboard, ScrollBar } from './popups.jsx'
import { SlidePanel, useList } from './panels.jsx'
import { useQueue } from './house.js'
import { click } from './sound.js'
import { kbWords } from './Music.jsx'
import * as G from './glyphs.jsx'

// The queue, which slides up over the music side: every track with a note beside it and the
// transport mark on the one that is playing. OK plays the lit track; Edit Queue removes or moves
// it, or saves the queue as a playlist.

async function saveQueue({ zone, actions, t }) {
  let name = suggestedQueueName(t, zone)
  for (;;) {
    const pick = await menu({ save: { title: t('c1.saveQueue'), sub: t('c1.saveQueueSub'), name }, rows: [t('common.ok'), t('c1.saveOver'), t('c1.enterDifferent'), t('common.cancel')] })
    if (pick == null || pick === 3) return
    let existing = []
    // This browser's list is saved to the household it was browsed in, and over a playlist of its.
    try { existing = (await api.playlists(zone.transport?.queue_zone || zone.uuid)).items || [] } catch { existing = [] }
    if (pick === 1) {
      const chosen = await picker({ title: t('c1.choosePlaylist'), rows: existing.map((p) => p.title), empty: t('c1.noSelections') })
      if (!chosen || chosen.index == null || !existing[chosen.index]) continue
      if (await actions.saveQueue(zone.uuid, existing[chosen.index].title, existing[chosen.index].id)) { msg(t('c1.queueSaved', { name: existing[chosen.index].title }), { ms: 2000 }); return }
      continue
    }
    if (pick === 2) {
      const typed = await keyboard({ prompt: t('c1.playlistNamePrompt'), max: 60, words: kbWords(t) })
      if (!typed) continue
      name = typed.trim()
    }
    const same = existing.find((p) => p.title === name)
    if (same) {
      const over = await menu({ prompt: t('c1.playlistExists', { name }), rows: [t('c1.yes'), t('c1.no')], initial: 1 })
      if (over !== 0) continue
    }
    if (await actions.saveQueue(zone.uuid, name, same?.id || '')) { msg(t('c1.queueSaved', { name: name }), { ms: 2000 }); return }
  }
}

export default function QueuePanel({ coordinator, actions, t, onClosed }) {
  const zone = coordinator
  const tr = zone.transport || {}
  const queue = useQueue(zone)
  const items = queue.items || []
  const [open, setOpen] = useState(true)
  const onQueue = (tr.source || 'queue') === 'queue'
  const current = onQueue ? (tr.track_number || 0) - 1 : -1
  // The queue is read a page at a time (lib/useQueue.js): the list waits for the page holding
  // the playing track before it opens on it, and reads on as the highlight nears the end of
  // what is held.
  const unread = items.length < (queue.total || 0)
  const list = useList(items.length, 7, { initial: Math.max(0, current), key: (queue.loading && !items.length) || (unread && current >= items.length) ? 'loading' : 'ready' })
  const more = queue.more
  useEffect(() => { if (unread && list.at >= items.length - 20) more?.() }, [unread, list.at, items.length, more])
  // A track taken up to be moved: where it came from. The lit row is where it would go.
  const [grab, setGrab] = useState(-1)
  const [strip, setStrip] = useState(-1)
  useEffect(() => {
    setStrip(-1)
    // Shown half a second after the highlight rests, for three seconds.
    const show = setTimeout(() => setStrip(list.at), 500)
    const hide = setTimeout(() => setStrip(-1), 3500)
    return () => { clearTimeout(show); clearTimeout(hide) }
  }, [list.at])
  // Put down, a moved track stays drawn where it was dropped for half a second, and then the
  // list is read again.
  const placing = useRef(false)
  const place = async () => {
    if (placing.current) return
    const from = grab
    const to = list.at
    if (from === to) { setGrab(-1); return }
    placing.current = true
    try {
      // The speakers count from one, and a track going down lands after the row it reaches.
      await actions.reorderQueue(zone.uuid, from + 1, to > from ? to + 2 : to + 1)
      await new Promise((resolve) => { setTimeout(resolve, 500) })
    } finally {
      placing.current = false
      queue.reload()
      setGrab(-1)
    }
  }
  const edit = async () => {
    setGrab(-1)
    const pick = await menu({ rows: [t('c1.saveQueue'), t('c1.removeTrack'), t('c1.moveTrack')], initial: 1, softKey: 1 })
    if (pick === 0) saveQueue({ zone, actions, t })
    if (pick === 1) { await actions.removeFromQueue(zone.uuid, list.at + 1); queue.reload() }
    if (pick === 2) setGrab(list.at)
  }
  const clear = async () => {
    const pick = await menu({ prompt: t('c1.clearQueueAsk'), rows: [t('c1.yes'), t('c1.no')] })
    if (pick !== 0) return
    await actions.clearQueue(zone.uuid)
    setOpen(false)
  }
  const soft = !items.length ? ['', '', t('c1.closeQueue')] : [t('c1.editQueue'), grab >= 0 ? t('c1.placeTrack') : t('c1.clearQueue'), t('c1.closeQueue')]
  const live = useRef({})
  live.current = { items, grab, list }
  useKeys(3, (key, phase) => {
    if (key === 'wheel') { if (list.move(phase)) click(); return true }
    if (phase !== 'down') return key === 'ok' || key === 'back'
    if (key === 'back') { if (grab >= 0) setGrab(-1); else setOpen(false); return true }
    if (key === 'soft3') { setOpen(false); return true }
    if (!items.length) return key === 'ok' || /^soft/.test(key)
    if (key === 'ok') {
      if (grab >= 0) { place(); return true }
      if (list.at === current) { if (tr.state !== 'PLAYING') actions.play(zone.uuid) } else actions.seekTrack(zone.uuid, list.at + 1)
      return true
    }
    if (key === 'soft1') { edit(); return true }
    if (key === 'soft2') { if (grab >= 0) place(); else clear(); return true }
    return false
  }, { soft, wheel: { list: true, length: items.length } })
  // While a track is carried, the rows are drawn as they would be if it were put down here.
  const order = items.map((_, i) => i)
  if (grab >= 0) { order.splice(grab, 1); order.splice(list.at, 0, grab) }
  const info = strip === list.at && grab < 0 ? items[list.at] : null
  return (
    <SlidePanel open={open} onClosed={onClosed} level={3} className="c1-queue">
      <p className="c1-panel-title">{t('c1.queue')}</p>
      {info && (info.artist || info.album) ? (
        <div className="c1-strip c1-queue-strip">
          <span className="c1-strip-art">{info.art ? <Art src={info.art} alt="" /> : <G.ArtPlaceholder kind="missing" />}</span>
          <span className="c1-strip-lines"><span className="c1-strip-artist">{info.artist || ''}</span><span className="c1-strip-album">{info.album || ''}</span></span>
        </div>
      ) : null}
      <div className="c1-queue-frame">
        {items.length ? (
          <ul className="c1-rows c1-panel-rows">
            {order.slice(list.top, list.top + 7).map((n, i) => {
              const index = list.top + i
              return (
                <li key={`${n}:${items[n].title}`} className={index === list.at ? 'is-on' : ''}>
                  <span className="c1-row-icon">{n === current ? <G.PlayBadge small state={tr.state} className="c1-queue-badge" /> : <G.Note />}</span>
                  <span>{items[n].title}</span>
                  {grab >= 0 && index === list.at ? <span className="c1-grab">{index > 0 ? <G.GrabUp /> : <i />}{index < items.length - 1 ? <G.GrabDown /> : <i />}</span> : null}
                </li>
              )
            })}
          </ul>
        ) : <p className="c1-rows-empty">{queue.loading ? '' : t('c1.queueEmpty')}</p>}
      </div>
      <ScrollBar total={items.length} visible={7} top={list.top} className="c1-panel-scroll" />
    </SlidePanel>
  )
}
