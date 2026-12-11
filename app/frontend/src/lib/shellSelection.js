import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSystem } from './store.jsx'
import { orderedHouseholds, systemChoiceMatters } from './format.js'
import { SCENE_ROOM_EVENT } from './scenes.js'
import { MUSIC_MOVED_EVENT } from './grouping.js'

// Which room a shell is looking at, and which system it is filtered to.
//
// Every shell needs this and, at one time, every shell had its own copy:
// the same two localStorage keys declared in five files, the same group filter
// written out twice verbatim, the same "the household I was filtered to has
// gone" correction in two shapes. It is the first thing to share on the way to
// a shell being an arrangement rather than an application, because it is the
// state a layout cannot avoid having an opinion about.
//
// The keys are deliberately common to all shells, so switching theme keeps you
// in the room you were in.

export const GROUP_KEY = 'sonora.desktop.group'
export const SYSTEM_KEY = 'sonora.system'

/**
 * The system the S1 / S2 / All picker has chosen, when it names one of these
 * households: where a page that lists one system at a time -- the services,
 * adding a service -- opens, whatever the theme. With
 * All chosen, or nothing, the first system.
 */
export function chosenHousehold(ordered) {
  const picked = readStored(SYSTEM_KEY)
  return (picked && ordered.some((h) => h.id === picked) ? picked : ordered[0]?.id) ?? null
}

/**
 * Tells the page which room is in view: an event each time it changes, naming the group's
 * coordinator, or null when there is none. Sonora itself does not listen. The web demo does: its
 * speakers are pretend and the one real sound it makes is the page's own, played from the room
 * in view, so it has to be told which room that is. useShellSelection calls this; a shell that
 * keeps its own selection calls it itself.
 */
export const ROOM_IN_VIEW_EVENT = 'sonora:roominview'
export function useRoomInView(coordinator) {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(ROOM_IN_VIEW_EVENT, { detail: coordinator || null }))
  }, [coordinator])
}

export function readStored(key, fallback = null) {
  try { return window.localStorage.getItem(key) ?? fallback } catch { return fallback }
}

export function writeStored(key, value) {
  try { window.localStorage.setItem(key, value) } catch { /* private mode */ }
}

/**
 * The room in view and the system filter, persisted.
 *
 * `onSelect` is called after a room is chosen, for a shell that has somewhere
 * to go next — the desktop shells move a narrow window to the Now Playing
 * pane, which is a layout decision and so stays in the layout.
 *
 * `byMember` resolves a room to its group even when the uuid names a member
 * rather than the coordinator. Sonofuture wants that and the desktop shells
 * do not, because there a member's tile is not selectable in the first place.
 *
 * `everySystem` is for a theme with no system picker, whose room lists show
 * every system's rooms: a room is chosen from all of them, and a system chosen
 * in another theme is left stored for that theme but not followed. Followed,
 * a room of another system could not be chosen: the room in view fell back to
 * the first of the chosen system's.
 */
export function useShellSelection({ onSelect = null, byMember = false,
                                   preferAllWhenMany = false, everySystem = false } = {}) {
  const { zones, groups, households, zoneList } = useSystem()
  const [activeId, setActiveId] = useState(() => readStored(GROUP_KEY))
  const [storedFilter, setSystemFilter] = useState(() => readStored(SYSTEM_KEY))
  const systemFilter = everySystem ? 'all' : storedFilter

  // A filter naming a household that is no longer here shows nothing at all,
  // which reads as "Sonora has lost my speakers" rather than as a stale
  // setting. The two shells disagree about where to land, and both are
  // defensible, so neither is changed here: the desktop shells go to the
  // first system, because their room list is a single column and All would
  // mix two households in it; Sonofuture goes to All when there is more than
  // one, because its rooms page groups them under headings anyway.
  useEffect(() => {
    if (!households.length) return
    const known = new Set(households.map((h) => h.id))
    // With no picker drawn there must be nothing to unlock: several systems
    // of the same generation offer no choice worth making, so they are all
    // shown rather than pinned to one with no way back -- including one a
    // picker chose earlier, while there was still a choice to make.
    const noPicker = households.length > 1 && !systemChoiceMatters(households)
    if (systemFilter === 'all' || (known.has(systemFilter) && !noPicker)) return
    setSystemFilter(noPicker || (preferAllWhenMany && households.length > 1)
      ? 'all' : orderedHouseholds(households)[0].id)
  }, [households, systemFilter, preferAllWhenMany])

  const chooseSystem = useCallback((value) => {
    setSystemFilter(value)
    writeStored(SYSTEM_KEY, value)
  }, [])

  const select = useCallback((uuid) => {
    setActiveId(uuid)
    writeStored(GROUP_KEY, uuid)
    if (onSelect) onSelect(uuid)
  }, [onSelect])

  // A room taken out of its group, while it is the room in view: the view goes with the music to
  // the room it goes on from (grouping.js, runPlan). The page in view stays.
  useEffect(() => {
    const on = (event) => {
      const { left, to } = event.detail || {}
      if (!to || !Array.isArray(left)) return
      setActiveId((id) => {
        if (!left.includes(id)) return id
        writeStored(GROUP_KEY, to)
        return to
      })
    }
    window.addEventListener(MUSIC_MOVED_EVENT, on)
    return () => window.removeEventListener(MUSIC_MOVED_EVENT, on)
  }, [])

  // "This browser" is local to the page and belongs to every system, so it
  // survives the filter whichever one is chosen.
  const visibleGroups = useMemo(
    () => groups.filter((g) => g.local || !systemFilter || systemFilter === 'all'
                              || g.household === systemFilter),
    [groups, systemFilter])

  // The rooms behind those groups, in the order the system lists them, so a
  // shell can say how many rooms the chosen system has rather than how many
  // exist. A room reaches this two ways: it is in a group that survived the
  // filter (which is also how "This browser" survives, belonging to no
  // household), or the household itself remembers it -- a speaker that is
  // remembered but not reachable is in no group at all and would otherwise go
  // uncounted.
  const visibleZones = useMemo(() => {
    if (!systemFilter || systemFilter === 'all') return zoneList
    const grouped = new Set(visibleGroups.flatMap((g) => g.members))
    const remembered = new Set(
      households.find((h) => h.id === systemFilter)?.zone_uuids || [])
    return zoneList.filter((z) => grouped.has(z.uuid) || remembered.has(z.uuid))
  }, [zoneList, visibleGroups, households, systemFilter])

  // A scene that has just started names the rooms it plays in; the first
  // of them found in a group becomes the room in view, its system chosen if
  // the picker had another. The page in view stays (no onSelect), and the
  // group is looked up again for a few seconds, as the regrouping the scene
  // made reaches Sonora and may give the room a different lead.
  const [landing, setLanding] = useState(null)
  useEffect(() => {
    const on = (event) => setLanding(event.detail)
    window.addEventListener(SCENE_ROOM_EVENT, on)
    return () => window.removeEventListener(SCENE_ROOM_EVENT, on)
  }, [])
  useEffect(() => {
    if (!landing) return undefined
    const done = setTimeout(() => setLanding(null), 6000)
    return () => clearTimeout(done)
  }, [landing])
  useEffect(() => {
    if (!landing) return
    const group = landing.map((uuid) => groups.find((g) => g.members.includes(uuid))).find(Boolean)
    if (!group) return
    setActiveId(group.coordinator)
    writeStored(GROUP_KEY, group.coordinator)
    if (group.household && systemFilter && systemFilter !== 'all' && systemFilter !== group.household) chooseSystem(group.household)
  }, [landing, groups]) // eslint-disable-line react-hooks/exhaustive-deps

  const activeGroup = useMemo(() => (
    visibleGroups.find((g) => g.coordinator === activeId)
    || (byMember ? visibleGroups.find((g) => g.members.includes(activeId)) : null)
    || visibleGroups[0] || null
  ), [visibleGroups, activeId, byMember])

  const activeZone = activeGroup ? zones[activeGroup.coordinator] : null
  useRoomInView(activeGroup?.coordinator)

  return { activeId, setActiveId, activeGroup, activeZone, visibleGroups,
           visibleZones, systemFilter, setSystemFilter, chooseSystem, select }
}
