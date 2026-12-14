import { useCallback, useEffect, useRef, useState } from 'react'
import { useRowWindow } from '../components/RowWindow.jsx'
import { api } from './api.js'
import { useSystem } from './store.jsx'

// A room's queue, refetched when it actually changes.
//
// Three shells fetched this three times. Knowing *when* to fetch again is the
// whole difficulty, and they did not agree:
//
//   A queue changed by any controller arrives as a push from the speakers
//   (ContainerUpdateIDs), which the store turns into `queueEpochs`. That is
//   the only signal for a reorder, which moves neither the queue's length nor
//   the playing track.
//
//   The zone object itself is replaced on every store tick -- a progress
//   second, a volume nudge -- so depending on it refetches the whole queue
//   several times a minute for nothing. The web themes did that.
//
// So the dependency is a stamp of the things that mean the queue is different,
// plus the epoch for everything the stamp cannot see.

// The queue is read a page at a time, as the list needs it. A queue can hold
// thousands of tracks and a speaker gives at most 500 a read: reading only
// the first page left every track past it out of the list, unlisted and
// unreachable, and reading the whole queue at every change is far more than a
// list showing a few dozen rows needs. So the first page is read on opening,
// and further pages when asked for: `more()` reads the next one (a list calls
// it as its end comes near, see useQueueRows), `through(n)` reads as far as
// track n, and the page holding the playing track is always read, so the
// playing row and the tracks after it are there to show.
//
// When only the playing track changed, the first page is read and compared
// with the one held; the pages after it are kept when it is the same, so a
// long queue costs one read a track, however much of it is held.
const AHEAD = 8   // tracks past the playing one that are always held
const same = (a, b) => a.length === b.length && a.every((item, i) => item.id === b[i].id && item.uri === b[i].uri && item.title === b[i].title)

export function useQueue(zone, { count = 500, onItems = null } = {}) {
  const { queueEpochs } = useSystem()
  const [state, setState] = useState({ items: [], total: 0, loading: Boolean(zone) })
  const [tick, setTick] = useState(0)

  const uuid = zone?.uuid
  const transport = zone?.transport || {}
  const stamp = `${uuid}|${transport.queue_length}|${transport.track_uri}`
  const epoch = queueEpochs[uuid] || 0
  const playing = transport.source === 'queue' ? (transport.track_number || 0) : 0

  // What is held, and how much of the queue is wanted, outside state so the
  // reads under way see both as they stand.
  const held = useRef({ items: [], total: 0 })
  const want = useRef(count)
  const turn = useRef(0)        // which read-through is the current one
  const filling = useRef(null)  // the read of further pages under way, if any
  const last = useRef({ key: '', length: undefined })
  const notify = useRef(onItems)
  notify.current = onItems

  const put = useCallback((items, total) => {
    held.current = { items, total }
    setState({ items, total, loading: false })
    notify.current?.(items)
  }, [])

  // Reads pages onto what is held until it reaches what is wanted.
  const fill = useCallback((id) => {
    if (filling.current) return filling.current.done
    const job = {}
    filling.current = job
    job.done = (async () => {
      try {
        for (;;) {
          const { items, total } = held.current
          if (!id || turn.current !== id || items.length >= Math.min(want.current, total)) return
          const page = await api.queue(id.uuid, { start: items.length, count })
          if (turn.current !== id) return
          const rows = page.items || []
          if (!rows.length) return
          put(items.concat(rows), page.total || total)
          if (!page.has_more) return
        }
      } catch {
        // What is held stands; the next call tries again.
      } finally {
        // Cleared as the read ends, so a page asked for the moment after is read.
        if (filling.current === job) filling.current = null
      }
    })()
    return job.done
  }, [count, put])

  useEffect(() => {
    filling.current = null
    if (!uuid) { turn.current = 0; held.current = { items: [], total: 0 }; setState({ items: [], total: 0, loading: false }); return undefined }
    const id = { uuid }
    turn.current = id
    // Another room starts over at one page; the same room keeps its depth.
    const key = `${uuid}|${tick}|${epoch}|${count}`
    const trackOnly = last.current.key === key && last.current.length === transport.queue_length
    if (last.current.key.split('|')[0] !== uuid) { want.current = count; held.current = { items: [], total: 0 } }
    last.current = { key, length: transport.queue_length }
    want.current = Math.max(want.current, Math.ceil((playing + AHEAD) / count) * count)
    setState((prev) => ({ ...prev, loading: true }))
    // The one read under way: a page asked for meanwhile waits on this, which
    // reads as far as is wanted itself.
    const job = {}
    filling.current = job
    const read = async () => {
      const before = held.current
      let items = []
      let total = 0
      try {
        for (;;) {
          const page = await api.queue(uuid, { start: items.length, count })
          if (turn.current !== id) return
          const rows = page.items || []
          total = page.total || 0
          const first = items.length === 0
          items = items.concat(rows)
          if (first && trackOnly && total === before.total && same(rows, before.items.slice(0, rows.length))) {
            // Nothing but the playing track moved: the pages held stand.
            put(before.items, total)
            break
          }
          const done = !page.has_more || !rows.length || items.length >= Math.min(want.current, total)
          // A list already showing more than this is not cut back to the
          // first page and grown again: it is replaced once as much is read.
          if (done || items.length >= before.items.length) put(items, total)
          if (done) break
        }
      } catch {
        if (turn.current !== id) return
        put(items, total)
      } finally {
        if (filling.current === job) filling.current = null
      }
      // Whatever came to be wanted while the last page was on its way.
      if (turn.current === id) fill(id)
    }
    job.done = read()
    return () => { if (turn.current === id) turn.current = 0 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp, uuid, tick, epoch, count])

  // The playing track moved past what is held (a long queue played through).
  useEffect(() => {
    const wanted = Math.ceil((playing + AHEAD) / count) * count
    if (wanted > want.current) { want.current = wanted; if (turn.current) fill(turn.current) }
  }, [playing, count, fill])

  const reload = useCallback(() => setTick((v) => v + 1), [])
  const more = useCallback(() => {
    const { items, total } = held.current
    if (!turn.current || items.length >= total) return
    want.current = Math.max(want.current, items.length + count)
    fill(turn.current)
  }, [count, fill])
  const through = useCallback(async (n) => {
    want.current = Math.max(want.current, Math.ceil(n / count) * count)
    if (turn.current) await fill(turn.current)
  }, [count, fill])
  return { ...state, reload, more, through }
}

// A queue list drawn in part and read as it is scrolled: the row window of
// components/RowWindow.jsx over the rows held, which asks for the next page
// when the rows drawn come near the end of those read. `show(n)` brings track
// n into view, reading as far as it first when it is not yet held.
export function useQueueRows(holder, queue, options) {
  const count = queue.items.length
  const win = useRowWindow(holder, count, { first: FIRST, ...options })
  const { more, through } = queue
  useEffect(() => {
    if (win.ready && count && count < queue.total && win.to >= count - NEAR) more?.()
  }, [win.ready, win.to, count, queue.total, more])
  // A track asked for is shown once it has been read and the list measured:
  // before that there is nowhere to scroll to.
  const pending = useRef(null)
  const scrollTo = win.scrollTo
  useEffect(() => {
    const ask = pending.current
    if (!ask || count < ask.n || !win.ready) return
    pending.current = null
    scrollTo(ask.n - 1, ask.block)
  })
  const [, redraw] = useState(0)
  const show = useCallback((n, block = 'center') => {
    if (!(n > 0)) return
    pending.current = { n, block }
    if (n > count) through?.(n)
    redraw((v) => v + 1)
  }, [count, through])
  return { ...win, show }
}
const FIRST = 60  // rows a long list draws before it has been measured
const NEAR = 60   // rows from the end of those read at which the next page is asked for

// How long the room's queue is, which is not the same as the transport's track
// count: a room playing a station reports one track while its queue may hold
// dozens. Asks for a single row and keeps the container's total, and asks again
// on the same signals as the queue itself.
export function useQueueLength(zone) {
  const { queueEpochs } = useSystem()
  const [total, setTotal] = useState(0)
  const uuid = zone?.uuid
  const epoch = queueEpochs[uuid] || 0
  const stamp = `${uuid}|${zone?.transport?.queue_length}`

  useEffect(() => {
    if (!uuid) { setTotal(0); return undefined }
    let canceled = false
    api.queue(uuid, { count: 1 })
      .then((result) => { if (!canceled) setTotal(result.total || 0) })
      .catch(() => { if (!canceled) setTotal(0) })
    return () => { canceled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp, uuid, epoch])

  return total
}
