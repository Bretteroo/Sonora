import React, { useRef, useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { orderedHouseholds, twoLineMetadata } from '../../frontend/src/lib/format.js'
import { groupingPlan, runPlan } from '../../frontend/src/lib/grouping.js'
import { Window, Confirm, Tick } from './kit.jsx'

// Group Rooms: tick the rooms that should play together. A room joins the moment it is ticked,
// taking up the music of the group the page was opened for, and leaves the moment it is
// unticked, stopped; there is nothing to press to say so, and the case's Back key leaves the
// page. The row after the rooms ticks every one at once. Unticking the last room asks first,
// since that stops the music.
export function GroupWindow({ group, zones, households, onClose }) {
  const { actions, groups } = useSystem()
  const { t } = useI18n()
  // The group is found afresh each time by a room that is in it: its leader changes as rooms come
  // and go, and with the leader the group's own name for itself.
  const [anchor, setAnchor] = useState(group.coordinator)
  const live = groups.find((g) => g.members.includes(anchor)) || group
  const coordinator = zones[live.coordinator]
  const household = orderedHouseholds(households).find((h) => h.zone_uuids.includes(anchor))
  const candidates = (household?.zone_uuids || []).map((u) => zones[u]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name))
  // What was just pressed, shown at once and for some seconds after, while the speakers carry it
  // out. It is not dropped the moment they first agree: as a room joins, the speakers report the
  // grouping one after another, and one still telling the old arrangement after another has told
  // the new made a room just ticked show unticked for a moment (seen 2026-12-02: a room joined,
  // read as not joined two seconds later, and was pressed a second time).
  const HOLD_MS = 6000
  const [pressed, setPressed] = useState({})
  const [askNone, setAskNone] = useState(false)
  const queue = useRef(Promise.resolve())
  const stamps = useRef({})
  const ticked = (uuid) => (uuid in pressed ? pressed[uuid] : live.members.includes(uuid))
  const change = (next) => {
    if (next.size === 0) { setAskNone(true); return }
    // The music goes on from the group's own leader while it stays ticked, and from a room of
    // the group left ticked when it does not. A leader the group no longer holds, or one just
    // unticked, is no leader: as the speakers report a regrouping room by room, the group can be
    // told for a moment with the room that left still at its head, and a room ticked then was
    // taken as joining the one that had left (seen with two rooms, the remaining one moved).
    const leads = live.members.includes(live.coordinator) && pressed[live.coordinator] !== false
    const leader = leads ? live.coordinator : live.members.find((uuid) => uuid !== live.coordinator && ticked(uuid)) || live.coordinator
    const target = next.has(leader) ? leader : ([...next].find((uuid) => live.members.includes(uuid) && uuid !== live.coordinator) || [...next].find((uuid) => live.members.includes(uuid)) || [...next][0])
    const steps = groupingPlan({ group: leads ? live : { ...live, coordinator: leader }, zones, candidates, selected: next, target })
    const changed = candidates.filter((z) => ticked(z.uuid) !== next.has(z.uuid)).map((z) => z.uuid)
    if (!changed.length) return
    // A room pressed again before the speakers had carried out the first press is not yet where
    // the plan takes it to be: what was asked is undone after it, in its turn.
    for (const uuid of changed) {
      if (!(uuid in pressed) || steps.some(([, room]) => room === uuid)) continue
      // Back in, it joins a room left ticked. Never itself: a group's leader pressed out and in
      // again before the speakers said it had left was still taken for the leader, and was asked
      // to join its own group, which the speakers refuse.
      const host = target === uuid ? [...next].find((other) => other !== uuid && ticked(other)) : target
      if (next.has(uuid) && !host) continue
      steps.push(next.has(uuid) ? ['join', uuid, host] : ['leave', uuid])
    }
    setPressed((was) => ({ ...was, ...Object.fromEntries(changed.map((uuid) => [uuid, next.has(uuid)])) }))
    const at = Date.now()
    for (const uuid of changed) stamps.current[uuid] = at
    // Forgotten after the hold, unless the room has been pressed again since.
    setTimeout(() => setPressed((was) => Object.fromEntries(Object.entries(was).filter(([uuid]) => !(changed.includes(uuid) && stamps.current[uuid] === at)))), HOLD_MS)
    if (!next.has(anchor)) setAnchor(target)
    // One change at a time, in the order they were pressed.
    queue.current = queue.current.then(() => runPlan(steps, actions)).catch(() => {})
  }
  const now = () => new Set(candidates.filter((z) => ticked(z.uuid)).map((z) => z.uuid))
  const toggle = (uuid) => {
    const next = now()
    if (next.has(uuid)) next.delete(uuid); else next.add(uuid)
    change(next)
  }
  const lines = twoLineMetadata(coordinator?.transport ?? {}, t)
  if (askNone) {
    return (
      <Confirm title={t('c3.group.noneAsk')} action={t('desk.grouping.noneYes')} cancelLabel={t('scenes.quiet.no')}
               onClose={() => setAskNone(false)} onConfirm={() => { onClose(); actions.stop(live.coordinator) }} />
    )
  }
  return (
    <Window kind="panel" title={t('desk.grouping.title')} onClose={onClose} className="c3-groupwindow">
      {/* At the left: the page's name, what to do, and what the rooms chosen will play. */}
      <header className="c3-window-bar c3-group-head">
        <div className="c3-window-titles">
          <h2>{t('desk.grouping.title')}</h2>
          <p>{t('c3.chooseRooms')}</p>
          <p className="c3-group-track">{[lines.line1, lines.line2].filter(Boolean).join(' · ') || t('common.noMusicSelected')}</p>
        </div>
      </header>
      <div className="c3-window-body c3-lens">
        {candidates.map((zone) => (
          <label key={zone.uuid} className="c3-group-row" data-selected={ticked(zone.uuid) || undefined}>
            <Tick checked={ticked(zone.uuid)} onChange={() => toggle(zone.uuid)} label={zone.name} />
            <span className="c3-group-name">{zone.name}</span>
          </label>
        ))}
        <button type="button" className="c3-lens-row c3-group-party" onClick={() => change(new Set(candidates.map((z) => z.uuid)))}><span className="c3-row-text"><span className="c3-row-title">{t('c3.partyMode')}</span></span></button>
      </div>
    </Window>
  )
}
