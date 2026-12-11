import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useKeys } from './engine.js'
import { nav } from './nav.js'
import { ScrollBar, windowFor } from './popups.jsx'
import { click } from './sound.js'
import Art from '../../frontend/src/components/Art.jsx'
import { PlayBadge, Note, Notes, NoPlay, More, QueueMark } from './glyphs.jsx'

// A list on the music side: a blue title, seven rows the wheel walks, the count of the queue
// under them. Every list of the Music menu is one of these, whatever fills it: the menu itself,
// a folder of the library, the alarms, the controller's settings.
//
// A row is { title, kind, ok, play, queue, info }: `kind` picks the mark at its left ('track',
// 'all', 'noplay', or none) and whether the lit row carries the arrow of a further list
// ('more'); `ok` is what OK does on it; `play` what the Play key does (a row without one leaves
// the key to the room); `queue` is there when the row can be added to the queue, and brings the
// Add to Queue soft key; `info` is what the strip over the title says about it after a pause.

export const BrowseContext = createContext(null)
export const useBrowse = () => useContext(BrowseContext)

const VISIBLE = 7
const ICONS = { track: Note, all: Notes, noplay: NoPlay }

export default function ListView({ node, title, rows, total = 0, loading = false, empty = '', soft1 = null, soft2 = null, soft3 = undefined,
                                   onBack = null, more = null, hideQueue = false, active = true, motion = '', onKey = null }) {
  const ctx = useBrowse()
  const count = rows.length
  const [, setTick] = useState(0)
  // Where the highlight was is kept on the list's own entry, so coming back to a list finds it
  // as it was left.
  if (node.sel == null) { node.sel = 0; node.top = 0 }
  if (node.sel > count - 1) node.sel = Math.max(0, count - 1)
  node.top = windowFor(node.sel, node.top, VISIBLE, count)
  const at = node.sel
  const row = rows[at] || null
  // `atTop` is Power Scroll's jump: the row it lands on heads the window.
  const move = (to, atTop = false) => {
    const next = Math.max(0, Math.min(count - 1, to))
    if (next === node.sel && !atTop) return false
    node.sel = next
    node.top = atTop ? Math.max(0, Math.min(next, count - VISIBLE)) : windowFor(next, node.top, VISIBLE, count)
    setTick((v) => v + 1)
    return true
  }
  node.moveTo = move
  // More rows are asked for as the highlight nears the end of those in hand.
  useEffect(() => { if (more && count && at > count - 12) more() }, [at, count]) // eslint-disable-line react-hooks/exhaustive-deps

  // The strip over the title: after the highlight has rested on a track, its cover, artist, and album.
  const [strip, setStrip] = useState(-1)
  useEffect(() => {
    setStrip(-1)
    if (!active || !row?.info) return undefined
    const show = setTimeout(() => setStrip(at), 725)
    const hide = setTimeout(() => setStrip(-1), 8725)
    return () => { clearTimeout(show); clearTimeout(hide) }
  }, [at, active, row?.title]) // eslint-disable-line react-hooks/exhaustive-deps

  const queueKey = row?.queue ? { label: ctx.words.addToQueue, run: row.queue } : null
  // A key that depends on the lit row is given as a function of it, and worked out as the row moves.
  const lift = (k) => (typeof k === 'function' ? k(row) : k)
  const keys = [lift(soft1), lift(soft2) || queueKey, soft3 === undefined ? ctx.viewQueue : soft3]
  const live = useRef({})
  live.current = { rows, at, keys, onBack, onKey, loading }
  useKeys(2, (key, phase) => {
    const now = live.current
    // While a list is loading the controller takes no key but Back, which gives up the load.
    if (now.loading && key !== 'back' && (key === 'wheel' || key === 'ok' || key === 'play' || key === 'music' || /^soft\d$/.test(key))) return true
    if (now.onKey) { const took = now.onKey(key, phase); if (took !== undefined) return took }
    if (key === 'wheel') { if (move(node.sel + phase)) click(); return true }
    if (phase !== 'down') return key === 'ok' || key === 'back'
    const current = now.rows[node.sel]
    if (key === 'ok') { if (current?.ok) current.ok(); return true }
    if (key === 'back') { if (now.onBack) now.onBack(); else ctx.pop(); return true }
    // From any list, the music key goes to what is playing.
    if (key === 'music') { ctx.leave(() => nav.nowPlaying()); return true }
    if (key === 'rooms') { if (ctx.guard) { ctx.leave(() => nav.rooms()); return true } return false }
    // The key falls through to the room when the row has nothing to play -- except while
    // an alarm's music is being chosen, where the controller swallows it instead.
    if (key === 'play') { if (current?.play) { current.play(); return true } return Boolean(ctx.alarmPick) }
    const n = /^soft(\d)$/.exec(key)
    if (n) { now.keys[n[1] - 1]?.run?.(); return true }
    return false
  }, { soft: keys.map((k) => k?.label || ''), active, wheel: { list: true, length: total || count } })

  const tr = ctx.coordinator?.transport || {}
  const shown = rows.slice(node.top, node.top + VISIBLE)
  const info = strip === at ? row?.info : null
  return (
    <div className="c1-browse">
      <div className={`c1-slide${motion ? ` is-${motion}` : ''}`}>
        <PlayBadge state={tr.state || 'stop'} className="c1-browse-badge" />
        <h2 className="c1-browse-title">{title}</h2>
        {loading && <span className="c1-spinner-mark" aria-hidden="true" />}
        {info && (
          <div className="c1-strip">
            <span className="c1-strip-art"><Art src={info.art} alt="" /></span>
            <span className="c1-strip-lines"><span className="c1-strip-artist">{info.artist}</span><span className="c1-strip-album">{info.album}</span></span>
          </div>
        )}
        {count ? (
          <ul className="c1-rows" role="listbox" aria-label={title}>
            {shown.map((r, i) => {
              const index = node.top + i
              const Icon = ICONS[r.kind]
              return (
                <li key={`${index}:${r.title}`} role="option" aria-selected={index === at} className={index === at ? 'is-on' : ''}>
                  {Icon ? <span className="c1-row-icon"><Icon /></span> : null}
                  {/* A search result reads "title - artist", its title cut at half the list's width. */}
                  {r.halves ? <span className="c1-row-halves"><span className="c1-row-half">{r.halves[0]}</span>{` - ${r.halves[1]}`}</span> : <span>{r.title}</span>}
                  {index === at && r.more ? <More /> : null}
                </li>
              )
            })}
          </ul>
        ) : <p className="c1-rows-empty">{loading ? '' : empty}</p>}
      </div>
      <span className="c1-browse-rule c1-browse-rule-top" /><span className="c1-browse-rule c1-browse-rule-bottom" />
      <ScrollBar total={total || count} visible={VISIBLE} top={node.top} className="c1-browse-scroll" />
      {/* While a library is being indexed, the status line says so instead. */}
      {!hideQueue && (ctx.indexing ? <p className="c1-inqueue"><span>{ctx.words.indexing}</span></p>
        : <p className="c1-inqueue"><QueueMark /><span>{ctx.words.inQueue}</span><b>{ctx.queueLength ?? 0}</b></p>)}
    </div>
  )
}
