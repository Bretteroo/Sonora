import React, { useEffect, useRef, useState } from 'react'
import { useKeys } from './engine.js'
import { msg, ScrollBar, useScreenCenter, windowFor } from './popups.jsx'
import { click } from './sound.js'
import { VolumeTile } from './glyphs.jsx'

// The Volume panel, which a volume key or the mute key brings up over anything: a bar for the
// room, or for a group one bar for the group and one for each room. The wheel picks the row;
// the keys move it four points at a time. It goes away by itself, three seconds after the last
// key for a room and four for a group.

export default function VolumePanel({ zones, activeGroup, coordinator, actions, t, opener, onClose }) {
  const members = (activeGroup?.members || []).map((u) => zones[u]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  const grouped = members.length > 1
  const rows = grouped ? [{ group: true, name: t('c1.groupVolume') }, ...members.map((z) => ({ zone: z, name: z.name }))] : members.map((z) => ({ zone: z, name: z.name }))
  const [at, setAt] = useState(0)
  const [top, setTop] = useState(0)
  const [bump, setBump] = useState(0)
  const [, setSettled] = useState(0)
  const held = useRef(null)
  const levelOf = (row) => (row.group ? (coordinator?.group_volume ?? 0) : (row.zone.volume ?? 0))
  // What the keys have asked for and the speakers have not yet echoed, so a held key keeps counting.
  const asked = useRef({})
  // A mute shows the moment its key goes down: what was asked stands for two seconds, by which
  // time the speaker has said the same or, having refused, shows what it kept.
  const askedMute = useRef({})
  const mutedOf = (row) => {
    const mine = askedMute.current[row.group ? 'group' : row.zone.uuid]
    if (mine && Date.now() - mine.at < 2000) return mine.muted
    return Boolean(row.group ? coordinator?.group_muted : row.zone.muted)
  }
  const live = useRef({})
  live.current = { rows, at }
  const again = () => setBump((v) => v + 1)
  useEffect(() => {
    if (held.current) return undefined
    const timer = setTimeout(onClose, grouped ? 4000 : 3000)
    return () => clearTimeout(timer)
  }, [bump, grouped]) // eslint-disable-line react-hooks/exhaustive-deps
  const adjust = (dir) => {
    const row = live.current.rows[live.current.at]
    if (!row || (!row.group && row.zone.fixed_volume)) return
    const key = row.group ? 'group' : row.zone.uuid
    const from = asked.current[key] && Date.now() - asked.current[key].at < 1500 ? asked.current[key].level : levelOf(row)
    const level = Math.max(0, Math.min(100, from + dir * 4))
    asked.current[key] = { level, at: Date.now() }
    if (row.group) actions.setGroupVolume(coordinator.uuid, level)
    else actions.setVolume(row.zone.uuid, level)
    if (mutedOf(row)) { askedMute.current[key] = { muted: false, at: Date.now() }; actions.setMute(row.group ? coordinator.uuid : row.zone.uuid, false, Boolean(row.group)) }
  }
  const toggleMute = () => {
    const row = live.current.rows[live.current.at]
    if (!row) return false
    const now = mutedOf(row)
    askedMute.current[row.group ? 'group' : row.zone.uuid] = { muted: !now, at: Date.now() }
    actions.setMute(row.group ? coordinator.uuid : row.zone.uuid, !now, Boolean(row.group))
    again()
    setTimeout(() => setSettled((v) => v + 1), 2050)
    return !now
  }
  const startHold = (state) => {
    clearTimeout(held.current)
    // Held three seconds, the mute key mutes every room, or unmutes them all.
    held.current = setTimeout(() => {
      held.current = null
      for (const z of Object.values(zones)) if (!z.local && Boolean(z.muted) !== state) actions.setMute(z.uuid, state)
      msg(state ? t('c1.houseMuted') : t('c1.houseUnmuted'), { ms: 3000, dismissOnKey: false, top: true })
      again()
    }, 3000)
  }
  // The press that opened the panel does its work too, as on the controller: a volume key one
  // step, the mute key a mute or an unmute.
  useEffect(() => {
    if (opener === 'mute') startHold(toggleMute())
    else if (opener === 'volup' || opener === 'voldown') adjust(opener === 'volup' ? 1 : -1)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(held.current), [])
  useKeys(16, (key, phase) => {
    if (key === 'wheel') {
      const next = Math.max(0, Math.min(rows.length - 1, at + phase))
      if (next !== at) { setAt(next); setTop((v) => windowFor(next, v, 4, rows.length)); click() }
      again()
      return true
    }
    if (key === 'volup' || key === 'voldown') { if (phase !== 'up') { adjust(key === 'volup' ? 1 : -1); again() } return true }
    if (key === 'mute') {
      if (phase === 'down') startHold(toggleMute())
      if (phase === 'up') { clearTimeout(held.current); held.current = null; again() }
      return true
    }
    if (phase !== 'down') return key === 'ok' || key === 'back'
    if (key === 'ok' || key === 'back') { onClose(); return true }
    // Any other key closes the panel and then does its own job underneath.
    onClose()
    return false
  })
  const frame = useScreenCenter()
  if (!rows.length) return null
  const shown = rows.slice(top, top + 4)
  return (
    <div className="c1-pop-layer">
      {/* Shortened to the rooms it shows: twice the 21-pixel border, the 28-pixel header, 32 a row,
          less the four pixels of clear margin the box's art carries; four or more use the full height. */}
      <div ref={frame} className="c1-pop c1-volume" style={{ height: rows.length >= 4 ? 199 : 66 + 32 * shown.length }}>
        <p className="c1-volume-title">{t('c1.volume')}</p>
        <ul>
          {shown.map((row, i) => {
            const index = top + i
            const fixed = !row.group && row.zone.fixed_volume
            return (
              <li key={row.group ? 'group' : row.zone.uuid} className={index === at ? 'is-on' : ''}>
                <VolumeTile muted={mutedOf(row)} />
                <span className="c1-volume-name">{row.name}</span>
                {fixed ? <span className="c1-volume-fixed">{t('c1.fixedVolume')}</span>
                  : <span className="c1-volume-bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={levelOf(row)} aria-label={row.name}><i style={{ width: `${levelOf(row) * 1.15}px` }} /></span>}
              </li>
            )
          })}
        </ul>
        <ScrollBar total={rows.length} visible={4} top={top} className="c1-volume-scroll" />
      </div>
    </div>
  )
}
