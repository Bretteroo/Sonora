import React, { useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { orderedHouseholds, twoLineMetadata } from '../../frontend/src/lib/format.js'
import { roomSections } from '../../frontend/src/lib/rooms.js'
import { groupingPlan, runPlan } from '../../frontend/src/lib/grouping.js'
import RoomMark from './roomicons.jsx'
import * as G from './glyphs.jsx'
import { Window, Btn, Confirm, Tick } from './kit.jsx'
import { nowSummary, hasMusic } from './house.js'

// The Rooms screen: every room, a card to each group of rooms that play together. A card
// lists its rooms, with the Group button on the first, and under a rule what the group plays.
// A touch takes the room in hand and goes to the Music Menu, to choose what it should play.

export default function RoomsProgram({ groups, zones, households, systemFilter, activeId, onSelect, onGroup, onChosen }) {
  const { t } = useI18n()
  const rows = roomSections({ groups, zones, households, systemFilter }).flatMap((section) => section.rows)
  return (
    <div className="cr-rooms">
      <header className="cr-header"><h1>{t('desk.rooms.title')}</h1></header>
      {rows.length === 0 && <p className="cr-announce">{t('cr.noRooms')}</p>}
      {rows.map(({ group, lead, members }) => {
        const tr = lead?.transport || {}
        const summary = nowSummary(tr, t)
        const playing = tr.state === 'PLAYING' || tr.state === 'TRANSITIONING'
        const choose = () => { onSelect(group.coordinator); onChosen() }
        return (
          <article key={group.id} className="cr-zone" data-active={group.coordinator === activeId || undefined}>
            <div className="cr-zone-rooms" role="button" tabIndex={0} onClick={choose} onKeyDown={(event) => { if (event.key === 'Enter') choose() }}>
              {members.map((m, i) => (
                <div key={m.uuid} className="cr-zone-room" data-offline={m.online === false || undefined}>
                  <span className="cr-zone-icon" aria-hidden="true"><RoomMark uri={m.room_icon} size={46} /></span>
                  <span className="cr-zone-name"><span className="sn-name-text">{m.name}</span></span>
                  {/* "This browser" groups with no room. */}
                  {i === 0 && !group.local && (
                    <button type="button" className="cr-zone-group" onClick={(event) => { event.stopPropagation(); onGroup(group) }}>{t('cr.group')}</button>
                  )}
                </div>
              ))}
            </div>
            <div className="cr-zone-now" role="button" tabIndex={-1} onClick={choose}>
              {/* Right-aligned, the play mark just before the words. A song reads title, artist. */}
              <span className="cr-zone-state" aria-hidden="true">{hasMusic(tr) ? (playing ? <G.Play size={12} /> : <G.Pause size={12} />) : <G.Stop size={12} />}</span>
              <span className="cr-zone-playing">{(isSong(tr) ? [tr.title, tr.artist] : [summary.title, summary.sub]).filter(Boolean).join(', ') || t('cr.noMusic')}</span>
            </div>
          </article>
        )
      })}
    </div>
  )
}

// A track from the queue or a service, not a station, an input, or a TV.
function isSong(tr) {
  return Boolean(tr.title) && tr.source !== 'tv' && tr.source !== 'line_in' && !/^x-sonosapi-stream:/.test(tr.media_uri || '')
}

// Group Rooms: tick the rooms that should play together, and Done. The rooms ticked take up
// the music of the room the page was opened from; a room unticked stops. The bar over the
// button bar ticks every room at once.
export function GroupWindow({ group, zones, households, onClose }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const coordinator = zones[group.coordinator]
  const household = orderedHouseholds(households).find((h) => h.zone_uuids.includes(group.coordinator))
  const candidates = (household?.zone_uuids || []).map((u) => zones[u]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name))
  const [selected, setSelected] = useState(() => new Set(group.members))
  const [askNone, setAskNone] = useState(false)
  const toggle = (uuid) => {
    const next = new Set(selected)
    if (next.has(uuid)) next.delete(uuid); else next.add(uuid)
    setSelected(next)
  }
  const apply = () => {
    if (selected.size === 0) { setAskNone(true); return }
    // The music goes on from the room the page was opened for while it stays ticked, and
    // from the first room left ticked when it does not.
    const target = selected.has(group.coordinator) ? group.coordinator : [...selected][0]
    const steps = groupingPlan({ group, zones, candidates, selected, target })
    onClose()
    runPlan(steps, actions)
  }
  const lines = twoLineMetadata(coordinator?.transport ?? {}, t)
  if (askNone) {
    return (
      <Confirm title={t('cr.group.noneAsk')} action={t('desk.grouping.noneYes')} cancelLabel={t('scenes.quiet.no')}
               onClose={() => setAskNone(false)} onConfirm={() => { onClose(); actions.stop(group.coordinator) }} />
    )
  }
  return (
    <Window kind="panel" title={t('desk.grouping.title')} onClose={onClose} className="cr-groupwindow">
      <div className="cr-window-body">
        {/* The heading of 100: the page's name, what to do, and what the rooms chosen will play. */}
        <header className="cr-group-head">
          <h2>{t('desk.grouping.title')}</h2>
          <p>{t('cr.chooseRooms')}</p>
          <p className="cr-group-track">{[lines.line1, lines.line2].filter(Boolean).join(' - ') || t('cr.noMusic')}</p>
        </header>
        <div className="cr-listing cr-group-list">
          {candidates.map((zone) => (
            <label key={zone.uuid} className="cr-group-row" data-selected={selected.has(zone.uuid) || undefined}>
              <Tick checked={selected.has(zone.uuid)} onChange={() => toggle(zone.uuid)} label={zone.name} />
              <span className="cr-group-name">{zone.name}</span>
            </label>
          ))}
        </div>
        <button type="button" className="cr-group-party" onClick={() => setSelected(new Set(candidates.map((z) => z.uuid)))}>{t('cr.partyMode')}</button>
      </div>
      {/* The button bar under it: Back, and one wide key to finish. */}
      <footer className="cr-window-actions cr-group-actions">
        <button type="button" className="cr-group-back" aria-label={t('common.back')} onClick={onClose}>
          <svg viewBox="0 0 41 35" width="41" height="35" aria-hidden="true"><path d="M0 17.5 18 0v10.5h23v14H18V35z" fill="#3a3a3a" /></svg>
        </button>
        <Btn variant="solid" onClick={apply}>{t('common.done')}</Btn>
        <span className="cr-group-pad" />
      </footer>
    </Window>
  )
}
