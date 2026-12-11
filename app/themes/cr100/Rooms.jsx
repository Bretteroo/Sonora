import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useKeys } from './engine.js'
import { nav, useNav } from './nav.js'
import { menu, about, ScrollBar } from './popups.jsx'
import { Status, SlidePanel, useList } from './panels.jsx'
import { click } from './sound.js'
import { hasMusic, pauseEverything, householdOf, useSpeakerUpdates } from './house.js'
import { PlayBadge, UpdateBadge } from './glyphs.jsx'
import RoomMark from './roomicons.jsx'
import { aboutLines, turnOff, askFactoryReset, runUpdates } from './Settings.jsx'

// The Rooms menu, where the controller starts and where the zones key always leads: every room,
// with the rooms of a group joined in one slate tile and the group's music beside its first
// room. The wheel walks the rooms; whichever is lit is the room in hand.

const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })

/** The two lines beside a group's first room, as the controller wrote them for each kind of
 *  source: a station is "Radio" over its name, a line-in or TV input "Source Device" over its
 *  name, the alarm chime "Alarm" over "Sonos Chime", and anything else its artist over its title
 *  ("[No information available]" when it names neither). Null when nothing is loaded. */
export function roomLines(tr, t) {
  if (!hasMusic(tr)) return null
  if (/^x-rincon-buzzer:/.test(tr.track_uri || tr.media_uri || '')) return { sub: t('c1.alarm'), title: t('c1.sonosChime') }
  if (tr.source === 'line_in' || tr.source === 'tv') {
    return { sub: t('c1.sourceDevice'), title: tr.source === 'tv' ? (tr.tv_input || t('source.tv')) : (tr.container_title || t('source.line_in')) }
  }
  if (tr.source === 'radio' || /^(x-sonosapi-stream|x-rincon-mp3radio|aac):/.test(tr.media_uri || '')) {
    return { sub: t('c1.radio'), title: tr.container_title || tr.title || '' }
  }
  if (!tr.title && !tr.artist) return { sub: '', title: t('c1.noInfo') }
  return { sub: tr.artist || '', title: tr.title || '' }
}

/** Every room as a row, groups in order of their first room's name and rooms in order inside,
 *  and "This browser" (the page's own room for sound) after them all. */
export function roomRows(groups, zones) {
  const list = groups
    .map((g) => ({ group: g, rooms: g.members.map((u) => zones[u]).filter(Boolean).sort((a, b) => byName(a.name, b.name)) }))
    .filter((g) => g.rooms.length)
    .sort((a, b) => (a.group.local ? 1 : 0) - (b.group.local ? 1 : 0) || byName(a.rooms[0].name, b.rooms[0].name))
  return list.flatMap(({ group, rooms }) => rooms.map((zone, i) => ({
    zone, group, place: rooms.length === 1 ? 'solo' : i === 0 ? 'first' : i === rooms.length - 1 ? 'last' : 'middle', lead: i === 0,
  })))
}
export const groupNames = (group, zones) => group.members.map((u) => zones[u]?.name).filter(Boolean).sort(byName).join(' + ')

function LinkPanel({ mode, group, groups, zones, households, actions, t, onClosed }) {
  const [open, setOpen] = useState(true)
  const household = householdOf(households, group.coordinator)
  const rows = useMemo(() => {
    if (mode === 'link') {
      const others = groups.filter((g) => g.coordinator !== group.coordinator && household?.zone_uuids.includes(g.coordinator) && !zones[g.coordinator]?.local)
        .map((g) => ({ title: groupNames(g, zones), rooms: [...g.members.filter((u) => u !== g.coordinator), g.coordinator] })).sort((a, b) => byName(a.title, b.title))
      return [{ title: t('c1.partyMode'), rooms: others.flatMap((o) => o.rooms) }, ...others]
    }
    const members = group.members.map((u) => zones[u]).filter(Boolean).sort((a, b) => byName(a.name, b.name))
    return [{ title: t('c1.allInGroup'), rooms: [...members.filter((z) => z.uuid !== group.coordinator).map((z) => z.uuid), group.coordinator] },
            ...members.map((z) => ({ title: z.name, rooms: [z.uuid] }))]
  }, [mode, group, groups, zones, household, t])
  const list = useList(rows.length, 7)
  useKeys(3, (key, phase) => {
    if (key === 'wheel') { if (list.move(phase)) click(); return true }
    if (phase !== 'down') return key === 'ok' || key === 'back'
    if (key === 'back') { setOpen(false); return true }
    if (key === 'ok') {
      const row = rows[list.at]
      // Members first and a group's own lead room last, so the group holds together while it moves.
      if (mode === 'link') for (const uuid of row.rooms) actions.join(uuid, group.coordinator)
      // A dropped room stands alone on its own queue, emptied, so it ends silent.
      else for (const uuid of row.rooms) actions.leave(uuid).then(() => actions.clearQueue(uuid)).catch(() => {})
      setOpen(false)
      return true
    }
    return false
  }, { soft: ['', '', ''], wheel: { list: true, length: rows.length } })
  return (
    <SlidePanel open={open} onClosed={onClosed} level={3} className="c1-linkpanel">
      <p className="c1-link-head">{mode === 'link' ? t('c1.linkPrompt', { room: groupNames(group, zones) }) : t('c1.dropPrompt')}</p>
      <ul className="c1-rows c1-panel-rows">
        {rows.slice(list.top, list.top + 7).map((row, i) => <li key={list.top + i} className={list.top + i === list.at ? 'is-on' : ''}><span>{row.title}</span></li>)}
      </ul>
      <ScrollBar total={rows.length} visible={7} top={list.top} className="c1-panel-scroll" />
    </SlidePanel>
  )
}

function SettingsPanel({ zones, households, t, onClosed }) {
  const [open, setOpen] = useState(true)
  const rows = [t('c1.aboutSystem'), t('c1.factoryResetController'), t('c1.turnOff')]
  const list = useList(rows.length, 7)
  useKeys(3, (key, phase) => {
    if (key === 'wheel') { if (list.move(phase)) click(); return true }
    if (phase !== 'down') return key === 'ok' || key === 'back'
    if (key === 'back' || key === 'soft3') { setOpen(false); return true }
    if (key === 'ok') {
      if (list.at === 0) about({ title: t('c1.about'), lines: aboutLines(zones, households, t) })
      if (list.at === 1) askFactoryReset(t)
      if (list.at === 2) turnOff(t)
      return true
    }
    return false
  }, { soft: ['', '', t('common.close')] })
  return (
    <SlidePanel open={open} onClosed={onClosed} level={3} className="c1-settingspanel">
      <p className="c1-panel-title is-regular">{t('common.settings')}</p>
      <ul className="c1-rows c1-panel-rows">{rows.map((row, i) => <li key={i} className={i === list.at ? 'is-on' : ''}><span>{row}</span></li>)}</ul>
    </SlidePanel>
  )
}

export default function RoomsScreen({ zones, groups, households, actions, activeGroup, select, bars, t, shown, under = false, bare = false }) {
  const where = useNav()
  const rows = useMemo(() => roomRows(groups, zones), [groups, zones])
  const [top, setTop] = useState(0)
  const at = Math.max(0, rows.findIndex((r) => r.group.coordinator === activeGroup?.coordinator && r.lead))
  const cursor = useRef(at)
  // The lit row is a room; the room in hand is its group. The row follows the room in hand only
  // when that was changed from somewhere else, so the wheel can rest on any room of a group.
  const lastActive = useRef(activeGroup?.coordinator)
  const [, setTick] = useState(0)
  if (!rows[cursor.current]) cursor.current = at
  if (lastActive.current !== activeGroup?.coordinator) {
    lastActive.current = activeGroup?.coordinator
    if (rows[cursor.current]?.group.coordinator !== activeGroup?.coordinator) cursor.current = at
  }
  const lit = cursor.current
  const shownTop = Math.max(0, Math.min(lit < top ? lit : lit > top + 3 ? lit - 3 : top, Math.max(0, rows.length - 4)))
  useEffect(() => { if (shownTop !== top) setTop(shownTop) }, [shownTop, top])
  const [searching, setSearching] = useState(false)
  useEffect(() => { const timer = setTimeout(() => setSearching(true), 5000); return () => clearTimeout(timer) }, [])
  const group = rows[lit]?.group || null
  // Rooms with a software update waiting, or taking one now: the controller marked their group
  // and offered the update in place of its music.
  const { updates } = useSpeakerUpdates(households || [])
  const behind = useMemo(() => {
    const set = new Set()
    for (const state of Object.values(updates)) for (const p of [...(state?.players || []), ...(state?.updating || [])]) { if (p?.uuid) set.add(p.uuid); if (p?.name) set.add(`name:${p.name}`) }
    return set
  }, [updates])
  // By name as well: a room's surrounds and sub are players of their own, named for the room.
  const stale = (g) => !!g && g.members.some((uuid) => behind.has(uuid) || behind.has(`name:${zones[uuid]?.name}`))
  const household = group ? householdOf(households, group.coordinator) : null
  const others = group ? groups.filter((g) => g.coordinator !== group.coordinator && household?.zone_uuids.includes(g.coordinator) && !zones[g.coordinator]?.local).length : 0
  const soft = !rows.length ? ['', '', t('common.settings')]
    : [others > 0 ? t('c1.linkRoom') : '', group && group.members.length > 1 ? t('c1.dropRoom') : '', t('c1.pauseAll')]
  const panel = where.view === 'rooms' ? where.slide : ''
  useKeys(1, (key, phase) => {
    if (key === 'wheel') {
      const next = Math.max(0, Math.min(rows.length - 1, lit + Math.sign(phase)))
      if (next !== lit) { cursor.current = next; select(rows[next].group.coordinator); click(); setTick((v) => v + 1) }
      return true
    }
    if (phase !== 'down') return key === 'ok' || key === 'back'
    if (key === 'ok') { if (stale(group)) runUpdates({ households, t }); else if (group) nav.nowPlaying(); return true }
    // Back does nothing on the Rooms menu.
    if (key === 'back') return true
    if (key === 'soft1' && soft[0]) { nav.slide('link'); return true }
    if (key === 'soft2' && soft[1]) { nav.slide('drop'); return true }
    if (key === 'soft3') {
      if (!rows.length) { nav.slide('settings'); return true }
      menu({ prompt: t('c1.pauseAllAsk'), rows: [t('c1.yes'), t('c1.no')] }).then((pick) => { if (pick === 0) pauseEverything(actions, groups, zones) })
      return true
    }
    return false
  }, { soft, active: shown })
  return (
    <div className={`c1-rooms${(!shown && under) || bare ? ' is-under' : ''}`} hidden={!shown && !under}>
      <h1 className="c1-rooms-title">{t('c1.roomsTitle')}</h1>
      <Status bars={bars} />
      {rows.length ? (
        <div className="c1-roomlist">
          {rows.slice(shownTop, shownTop + 4).map((row, i) => {
            const index = shownTop + i
            const tr = zones[row.group.coordinator]?.transport || {}
            const on = row.group.coordinator === group?.coordinator
            const lines = roomLines(tr, t)
            const late = stale(row.group)
            return (
              <div key={row.zone.uuid} className={`c1-room is-${row.place}${on ? ' is-group' : ''}${index === lit ? ' is-on' : ''}`}>
                <span className="c1-room-tile"><RoomMark uri={row.zone.room_icon} width={39} center={17.5} /><span className="c1-room-name">{row.zone.name}</span></span>
                {row.lead && (
                  <span className="c1-room-music">
                    {late ? <UpdateBadge /> : <PlayBadge state={tr.state || 'stop'} />}
                    {late ? (
                      <span className="c1-room-lines is-late"><span className="c1-room-artist">{t('c1.softwareOld')}</span><span className="c1-room-track">{t('c1.selectToUpdate')}</span></span>
                    ) : lines ? (
                      <span className="c1-room-lines"><span className="c1-room-artist">{lines.sub}</span><span className="c1-room-track">{lines.title}</span></span>
                    ) : <span className="c1-room-none">{t('c1.noMusic')}</span>}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      ) : <p className="c1-rooms-searching">{searching ? t('c1.searchingLong') : t('c1.searching')}</p>}
      <ScrollBar total={rows.length} visible={4} top={shownTop} className="c1-rooms-scroll" />
      {panel === 'link' && group && <LinkPanel mode="link" group={group} groups={groups} zones={zones} households={households} actions={actions} t={t} onClosed={() => nav.slide('')} />}
      {panel === 'drop' && group && <LinkPanel mode="drop" group={group} groups={groups} zones={zones} households={households} actions={actions} t={t} onClosed={() => nav.slide('')} />}
      {panel === 'settings' && <SettingsPanel zones={zones} households={households} t={t} onClosed={() => nav.slide('')} />}
    </div>
  )
}
