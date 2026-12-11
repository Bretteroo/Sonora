import React, { useEffect, useRef, useState } from 'react'
import { isSounding, MUSIC_MOVED_EVENT } from '../../frontend/src/lib/grouping.js'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import Art, { nowPlayingArt } from '../../frontend/src/components/Art.jsx'
import { MarqueeProvider, MarqueeText } from '../../frontend/src/lib/marquee.jsx'
import * as G from './glyphs.jsx'
import { nowSummary, hasMusic, groupTitle, householdOf } from './house.js'
import { usePrefs } from './prefs.js'
import { useFocus, focusOn } from './focus.js'

// Home: the house on a ring. Every room that plays by itself, and every group of rooms that play
// together, is a mark on a ring round the cover of what the one in view is playing; the same
// rooms are the list beside it. The wheel turns both at once: the list brings the next room to
// the line, and the ring turns so that room's mark stands at its right, level with it. A room
// that is playing glows; rooms grouped are one long mark, a bead for each. Pressed, a room is the
// room in hand and its Now Playing comes up. After the rooms come the things of the whole house,
// each with a mark of its own on the ring: its picture, kept upright as the ring turns.

const SIZE = { w: 330, h: 414 }
const AT = { x: 152, y: 207 }
const RING = 128
const GAUGE = 104
// Two rings (S1 inside, S2 outside): both drawn in, with the gauge, to fit the same half.
const RING_IN = 116
const RING_OUT = 141
const GAUGE_IN = 96
const polar = (r, deg) => [AT.x + r * Math.cos((deg * Math.PI) / 180), AT.y + r * Math.sin((deg * Math.PI) / 180)]
function arc(r, from, to) {
  const [x0, y0] = polar(r, from)
  const [x1, y1] = polar(r, to)
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

// A room is marked playing while sound comes out of it (lib/grouping.js isSounding).
const isPlaying = (zone) => isSounding(zone?.transport)

// One ring of rooms: a mark to each, turned by `angle` (ringAngles below).
// `apart`: one of two rings. The one whose rooms are not in view rests half a step round, so that
// no mark of its own stands beside the mark in view on the other.
// `extras`: the things of the whole house that have a place on this ring, after its rooms.
const extraKey = (id) => `extra:${id}`
// A room's mark is this wide at rest and with the wheel on it (cr300.css, .c3-orbit-body); a
// picture on the ring is drawn to the same sizes.
const MARK = 13
const MARK_ON = 19
const ringKeys = (ring) => [...ring.groups.map((g) => g.coordinator), ...ring.extras.map((x) => extraKey(x.id))]
const ringStep = (n) => 360 / Math.max(n, 3)

// How far each ring is turned. The ring holding the mark in view turns so that mark stands at
// its right, a step for each room, the short way round; a ring of the same size starts there.
// With two rings, the other turns as many of its own steps the opposite way, so the two always
// turn against each other and it still rests on its own half steps.
function ringAngles(rings, shownId, store) {
  let steps = 0
  let moved = ''
  for (const ring of rings) {
    const n = Math.max(1, ringKeys(ring).length)
    const step = ringStep(n)
    const found = ringKeys(ring).indexOf(shownId)
    const was = store[ring.id]
    if (!was || was.n !== n) { store[ring.id] = { n, angle: -Math.max(0, found) * step }; continue }
    if (found < 0) continue
    let by = (-found * step - was.angle) % 360
    if (by > 180) by -= 360
    if (by <= -180) by += 360
    if (Math.abs(by) < 0.01) continue
    store[ring.id] = { n, angle: was.angle + by }
    steps = Math.round(by / step) || Math.sign(by)
    moved = ring.id
  }
  if (moved && rings.length > 1) {
    for (const ring of rings) {
      if (ring.id === moved) continue
      const was = store[ring.id]
      store[ring.id] = { ...was, angle: was.angle - steps * ringStep(was.n) }
    }
  }
  return Object.fromEntries(rings.map((ring) => [ring.id, store[ring.id].angle]))
}

function Ring({ groups, zones, radius, shownId, lit, activeId, angle, apart = false, extras = [], small = false }) {
  const keys = ringKeys({ groups, extras })
  const step = ringStep(Math.max(1, keys.length))
  const found = keys.indexOf(shownId)
  const turned = angle + (found < 0 && apart ? step / 2 : 0)
  return (
    <>
      <circle className="c3-orbit-ring" cx={AT.x} cy={AT.y} r={radius} />
      <g className="c3-orbit-turn" style={{ transform: `rotate(${turned}deg)`, transformOrigin: `${AT.x}px ${AT.y}px` }}>
        {groups.map((group, i) => {
          const zone = zones[group.coordinator]
          const count = Math.max(1, group.members?.length || 1)
          const mid = i * step
          // Rooms grouped: one mark as long as its beads, a bead to a room, laid along the ring.
          const span = Math.min(step * 0.7, (count - 1) * 7 * (RING / radius))
          const beads = Array.from({ length: Math.min(count, 8) }, (_, k) => mid - span / 2 + (count > 1 ? (k * span) / (Math.min(count, 8) - 1) : 0))
          return (
            <g key={group.id} className="c3-orbit-node" data-on={i === found && lit ? '' : undefined} data-playing={isPlaying(zone) || undefined} data-hand={group.coordinator === activeId || undefined}>
              {isPlaying(zone) && <circle className="c3-orbit-halo" cx={polar(radius, mid)[0]} cy={polar(radius, mid)[1]} r={16} />}
              <path className="c3-orbit-body" d={count > 1 ? arc(radius, mid - span / 2, mid + span / 2) : `M${polar(radius, mid).join(' ')}h0.01`} />
              {count > 1 && beads.map((deg, k) => <circle key={k} className="c3-orbit-bead" cx={polar(radius, deg)[0]} cy={polar(radius, deg)[1]} r={2.2} />)}
            </g>
          )
        })}
        {extras.map((extra, k) => {
          const i = groups.length + k
          const [x, y] = polar(radius, i * step)
          const Glyph = G[extra.glyph] || G.Note
          return (
            <g key={extra.id} className="c3-orbit-node c3-orbit-icon" data-on={i === found && lit ? '' : undefined}>
              {/* Turned back by as much as the ring is turned, so the picture stands upright. The
                  disc is as large as a room's mark and no larger, at rest and with the wheel on
                  it, and the picture is cut out of it in the ground color. */}
              <g className="c3-orbit-upright" style={{ transform: `rotate(${-turned}deg)`, transformOrigin: `${x}px ${y}px` }}>
                {(() => { const size = (i === found && lit ? MARK_ON : MARK) * (small ? 0.85 : 1); return (
                  <>
                    <circle className="c3-orbit-plate" cx={x} cy={y} r={size / 2} />
                    <g className="c3-orbit-glyph"><Glyph size={size * 0.74} x={x - size * 0.37} y={y - size * 0.37} strokeWidth="2.8" /></g>
                  </>
                ) })()}
              </g>
            </g>
          )
        })}
      </g>
    </>
  )
}

// Where the big player's cover stands, in the box the ring's cover is placed in (the two pages
// start at the same corner of the screen): cr300.css, .c3-np-stage[data-big] .c3-np-art.
const STAGE_COVER = { left: '56px', top: '30px', width: '300px', height: '300px', borderRadius: '14px' }
const LEAVE = { duration: 320, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)', fill: 'forwards' }
let leaving = false
/** Home going to the big player: the list of rooms slides off to the right with the arc it
 *  hangs on, the ring fades, and the cover grows into the place the player's cover has. `done`
 *  is called when it has gone (at once where movement is unwelcome). */
export function leaveForStage(oled, done) {
  const home = oled?.querySelector('.c3-main .c3-home')
  const cover = home?.querySelector('.c3-orbit-cover')
  if (leaving) return
  if (!home || !cover || typeof cover.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { done(); return }
  leaving = true
  const at = (el) => { const s = getComputedStyle(el); return { transform: s.transform === 'none' ? 'translateX(0px)' : s.transform, opacity: s.opacity } }
  const aside = [oled.querySelector(':scope > .c3-rail'), oled.querySelector(':scope > .c3-motion > .c3-motion-glass')].filter(Boolean)
  const was = aside.map(at)
  // The screen takes the big player's state now: the arc and the glass of the lens have their
  // places for it in the sheet, and travel there from where they stood.
  oled.setAttribute('data-stage', '')
  const runs = []
  aside.forEach((el, i) => { const to = at(el); if (to.transform !== was[i].transform || to.opacity !== was[i].opacity) runs.push(el.animate([was[i], to], { ...LEAVE, fill: 'none' })) })
  // The rows are each turned round the list's drum by a transform of their own (focus.js): they
  // are moved by `translate`, which is added to it.
  for (const row of home.querySelectorAll(':scope > :not(.c3-orbit)')) runs.push(row.animate([{ translate: '0px 0px', opacity: getComputedStyle(row).opacity }, { translate: '480px 0px', opacity: 0 }], LEAVE))
  const ring = home.querySelector('.c3-orbit svg')
  if (ring) runs.push(ring.animate([{ opacity: 1 }, { opacity: 0 }], { ...LEAVE, duration: 180 }))
  const s = getComputedStyle(cover)
  const grown = cover.animate([{ left: s.left, top: s.top, width: s.width, height: s.height, borderRadius: s.borderRadius }, STAGE_COVER], LEAVE)
  let over = false
  const end = () => { if (over) return; over = true; leaving = false; done() }
  grown.finished.then(end, end)
  setTimeout(end, LEAVE.duration + 200)
}

// How long the wheel rests on a room before it is the room in hand.
const SELECT_REST_MS = 160

export default function HomeProgram({ groups: every, zones, households = [], activeId, onSelect, onOpen, onPeek, extras = [] }) {
  const { t } = useI18n()
  const { el } = useFocus()
  const prefs = usePrefs()
  // The rings. One, of every room; or, where the house has both S1 and S2 rooms and the reader
  // has asked for it (Controller Settings), two: the S1 rooms on the ring, and the S2 rooms on
  // a ring of their own outside it. The list then goes the same way: the S1 rooms, and after
  // them the S2 rooms.
  const genOf = (group) => householdOf(households, group.coordinator)?.generation || ''
  const s2 = prefs.splitRings ? every.filter((g) => genOf(g) === 'S2') : []
  const split = s2.length > 0 && s2.length < every.filter((g) => !g.local).length
  // "This browser" is of neither system: first in the list, ahead of both headings, and on the inner ring.
  const groups = split ? [...every.filter((g) => g.local), ...every.filter((g) => !g.local && genOf(g) !== 'S2'), ...s2] : every
  // The room the wheel is on (a row of the list), else the room in hand.
  const onRow = el?.closest?.('[data-group]')?.getAttribute('data-group') || ''
  const shownId = groups.some((g) => g.coordinator === onRow) ? onRow : (groups.some((g) => g.coordinator === activeId) ? activeId : groups[0]?.coordinator || '')
  const at = Math.max(0, groups.findIndex((g) => g.coordinator === shownId))
  const shown = zones[shownId] || null
  // One of the things of the whole house, where the wheel is on its row: the ring turns to its mark.
  const onExtra = extras.find((x) => x && x.id === el?.closest?.('[data-extra]')?.getAttribute('data-extra')) || null
  const ringId = onExtra ? extraKey(onExtra.id) : shownId
  const marks = extras.filter(Boolean)
  useEffect(() => { onPeek?.(onRow && shown ? shownId : '') }, [onRow, shownId]) // eslint-disable-line react-hooks/exhaustive-deps
  // A room taken out of its group while the wheel was on it: the room in hand has gone with the
  // music to the room it goes on from (grouping.js), and the wheel follows it there once the
  // speakers have said so and that room has a row of its own. Until then the room left behind is
  // not taken back into hand by the wheel resting on it.
  const follow = useRef(null)
  useEffect(() => {
    const on = (event) => { follow.current = { ...event.detail, until: Date.now() + 15000 } }
    window.addEventListener(MUSIC_MOVED_EVENT, on)
    return () => window.removeEventListener(MUSIC_MOVED_EVENT, on)
  }, [])
  const following = () => (follow.current && Date.now() < follow.current.until ? follow.current : null)
  useEffect(() => {
    const f = following()
    if (!f) { follow.current = null; return }
    if (!f.left.includes(onRow)) { if (f.done) follow.current = null; return }
    const row = groups.some((g) => g.coordinator === f.to) && document.querySelector(`.c3-oled [data-group="${CSS.escape(f.to)}"]`)
    // Not while a page stands over the list (the Group Rooms page itself): the wheel is not on
    // the list then, and is tried again when it comes back to it.
    if (row) { focusOn(row); f.done = true }
  }, [groups, onRow, el]) // eslint-disable-line react-hooks/exhaustive-deps
  // The room the wheel rests on is the room in hand: the volume keys, the status line and the
  // Now Playing key go to it. A turn through the list does not hand each one over on the way.
  useEffect(() => {
    if (!onRow || onRow === activeId || !zones[onRow]) return undefined
    if (following()?.left.includes(onRow)) return undefined
    const timer = setTimeout(() => onSelect(onRow), SELECT_REST_MS)
    return () => clearTimeout(timer)
  }, [onRow, activeId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onPeek?.(''), []) // eslint-disable-line react-hooks/exhaustive-deps

  const rings = split ? [{ id: 'S1', radius: RING_IN, groups: groups.filter((g) => genOf(g) !== 'S2'), extras: marks }, { id: 'S2', radius: RING_OUT, groups: s2, extras: [] }]
    : [{ id: 'all', radius: RING, groups, extras: marks }]
  const turns = useRef({})
  const angles = ringAngles(rings, ringId, turns.current)
  const reach = (onExtra ? rings[0] : rings.find((ring) => ring.groups.some((g) => g.coordinator === shownId)) || rings[0]).radius
  const gauge = split ? GAUGE_IN : GAUGE
  const tr = shown?.transport || {}
  const art = shown && tr.source !== 'tv' ? nowPlayingArt(shown.host, tr, { best: true, zone: shown.uuid }) : ''
  const grouped = (groups[at]?.members?.length || 1) > 1
  const level = shown ? ((grouped ? shown.group_volume : shown.volume) ?? 0) : 0
  const muted = shown ? (grouped ? shown.group_muted : shown.muted) : false
  // The gauge inside the ring: the volume of the room in view, from seven o'clock round to five.
  const [from, sweep] = [130, 280]

  return (
    <div className="c3-home">
      <div className="c3-orbit" aria-hidden="true" data-muted={muted || undefined} data-split={split || undefined}>
        <svg viewBox={`0 0 ${SIZE.w} ${SIZE.h}`} width={SIZE.w} height={SIZE.h}>
          <path className="c3-orbit-gauge" d={arc(gauge, from, from + sweep)} />
          {/* The whole gauge, dashed as far as the level (index.jsx's Wheel says why). */}
          {shown && level > 0 && <path key={gauge} className="c3-orbit-level" d={arc(gauge, from, from + sweep)} pathLength="100" style={{ strokeDasharray: `${Math.min(100, level)} 200` }} />}
          {/* From the mark at the ring's right to the row on the line. */}
          {(onRow || onExtra) && <path className="c3-orbit-lead" d={`M${AT.x + reach + 16} ${AT.y}H${SIZE.w - 4}`} />}
          {rings.map((ring) => <Ring key={ring.id} groups={ring.groups} zones={zones} radius={ring.radius} shownId={ringId} lit={Boolean(onRow || onExtra)} activeId={activeId} angle={angles[ring.id]} apart={split} extras={ring.extras} small={split} />)}
        </svg>
        <span className="c3-orbit-cover" key={ringId}>
          {onExtra ? <span className="c3-orbit-glyph">{React.createElement(G[onExtra.glyph] || G.Note, { size: 56 })}</span>
            : tr.source === 'tv' ? <span className="c3-orbit-glyph"><G.Tv size={64} /></span>
            : hasMusic(tr) ? <span className="c3-art"><Art src={art} size={300} fallback="note" brokenFallback="note" fade /></span>
            : <span className="c3-orbit-glyph"><G.Note size={56} /></span>}
        </span>
      </div>
      {groups.length === 0 && <p className="c3-announce">{t('c3.noRooms')}</p>}
      <MarqueeProvider enabled style="bounce">
      {groups.map((group, index) => {
        const zone = zones[group.coordinator]
        const ztr = zone?.transport || {}
        // Two rings: a small word over the first room of each system says which it is.
        const head = split && !group.local && (index === 0 || groups[index - 1].local || genOf(groups[index - 1]) !== genOf(group)) ? (genOf(group) === 'S2' ? 'S2' : 'S1') : ''
        const summary = nowSummary(ztr, t)
        const count = group.members?.length || 1
        // A room clicked is the room chosen: the wheel goes to its row too, or, resting on the row
        // it was on, it would hand that room back in a moment.
        const open = (event) => { focusOn(event?.currentTarget); onSelect(group.coordinator); onOpen(group) }
        return (
          <React.Fragment key={group.id}>
          {head && <p className="c3-lens-head">{head}</p>}
          <button type="button" className="c3-lens-row c3-home-row" data-group={group.coordinator} data-selected={group.coordinator === activeId || undefined} data-autofocus={group.coordinator === activeId ? '' : undefined}
                  data-playing={isPlaying(zone) || undefined} data-offline={zone?.online === false || undefined} onClick={open}>
            <span className="c3-row-text">
              {/* Every room of a group by name: too long for the row, it slides to and fro. */}
              <span className="c3-row-title"><MarqueeText>{groupTitle(group, zones)}</MarqueeText></span>
              <span className="c3-row-sub">{hasMusic(ztr) ? [summary.title, summary.sub].filter(Boolean).join(' · ') || t('common.noMusicSelected') : t('common.noMusicSelected')}</span>
            </span>
            <span className="c3-home-state" aria-hidden="true">
              {count > 1 && <span className="c3-home-count">{count}</span>}
              {isPlaying(zone) ? <Bars /> : hasMusic(ztr) && ztr.source !== 'tv' ? <G.Pause size={14} /> : null}
            </span>
          </button>
          </React.Fragment>
        )
      })}
      </MarqueeProvider>
      {/* A hairline parts the rooms from the things of the whole house. */}
      {groups.length > 0 && <p className="c3-lens-head c3-lens-rule" aria-hidden="true" />}
      {extras.filter(Boolean).map((extra) => {
        const Glyph = G[extra.glyph] || G.Note
        return (
          <button key={extra.id} type="button" className="c3-lens-row c3-home-extra" data-extra={extra.id} disabled={extra.disabled || undefined} onClick={extra.onOpen}>
            <span className="c3-row-lead" aria-hidden="true"><Glyph size={22} /></span>
            <span className="c3-row-text"><span className="c3-row-title">{extra.title}</span>{extra.sub && <span className="c3-row-sub">{extra.sub}</span>}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Three bars that rise and fall while a room plays. */
export function Bars() {
  return <span className="c3-bars" aria-hidden="true"><i /><i /><i /></span>
}

/** The dominant color of a picture, lightened for a black screen: the screen's color while that
 *  picture is what plays. Read once per picture; null for none, or for one that is gray. */
const COLORS = new Map()
export function useArtColor(url) {
  const [color, setColor] = useState(() => COLORS.get(url) || null)
  useEffect(() => {
    if (!url) { setColor(null); return undefined }
    if (COLORS.has(url)) { setColor(COLORS.get(url)); return undefined }
    let live = true
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      let found = null
      try {
        const c = document.createElement('canvas')
        c.width = 24; c.height = 24
        const g = c.getContext('2d', { willReadFrequently: true })
        g.drawImage(img, 0, 0, 24, 24)
        const { data } = g.getImageData(0, 0, 24, 24)
        // Twelve bins round the color wheel, each pixel weighing in by how vivid and how light it is.
        const bins = Array.from({ length: 12 }, () => ({ w: 0, x: 0, y: 0, s: 0 }))
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i] / 255; const gr = data[i + 1] / 255; const b = data[i + 2] / 255
          const max = Math.max(r, gr, b); const min = Math.min(r, gr, b)
          const d = max - min
          if (d < 0.12 || max < 0.2) continue
          let h = max === r ? ((gr - b) / d) % 6 : max === gr ? (b - r) / d + 2 : (r - gr) / d + 4
          h = ((h * 60) + 360) % 360
          const w = (d / max) * d * (0.4 + max)
          const bin = bins[Math.floor(h / 30) % 12]
          bin.w += w; bin.x += Math.cos((h * Math.PI) / 180) * w; bin.y += Math.sin((h * Math.PI) / 180) * w; bin.s += (d / max) * w
        }
        const top = bins.reduce((a, b) => (b.w > a.w ? b : a))
        if (top.w > 1.2) {
          const hue = ((Math.atan2(top.y, top.x) * 180) / Math.PI + 360) % 360
          const sat = Math.max(0.5, Math.min(0.95, top.s / top.w))
          found = `hsl(${hue.toFixed(0)} ${(sat * 100).toFixed(0)}% 68%)`
        }
      } catch { found = null }
      COLORS.set(url, found)
      if (live) setColor(found)
    }
    img.onerror = () => { COLORS.set(url, null); if (live) setColor(null) }
    img.src = url
    return () => { live = false }
  }, [url])
  return color
}
