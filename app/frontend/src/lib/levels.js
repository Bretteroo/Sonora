// Volumes asked for on this page, held over what the speakers report.
//
// A slider shows what is asked for at once, and the speaker reports each step
// of a drag a moment later: shown as they came, those reports pulled the
// slider back under the pointer. So a level asked for stands until the speaker
// reports the same. Where it never did, that was for good: a level the
// speaker had refused, had not answered for, or had cut short stayed on the
// slider while the room played at another. Now a command that fails gives the
// level up at once, and one that was taken gives it up a few seconds later.
//
// The state keeps them by room: pendingVolume for a room's own level, and
// pendingGroupVolume, on the coordinator, for its group's. Each is
// { level, at, out, seen, heard, guess }:
//   level  what was asked for, and is shown
//   at     when it was asked for, or when that was answered
//   out    whether its command is still without an answer
//   seen   what the speaker last reported
//   heard  whether it has reported anything since the level was asked for
//   guess  a room's share of a change to its group's level, worked out here

// How long a level the speaker has taken is held over reports that differ.
export const HOLD_MS = 3000

// The speakers scale a group's rooms from the levels they held when the
// adjustment began, and begin a new adjustment after this long without one.
const GESTURE_MS = 1500

// Where a room lands when its group's level moves from `g0` to `level`, having
// been at `v0` when the adjustment began. Going up, a room covers the same
// share of its own headroom as the group does of the group's; going down, it
// keeps its share of the group's level. Measured on S2 speakers 2026-11-16.
export function groupScaled(v0, g0, level) {
  const scaled = level >= g0
    ? (g0 >= 100 ? v0 : v0 + (100 - v0) * (level - g0) / (100 - g0))
    : v0 * level / g0
  return Math.max(0, Math.min(100, Math.floor(scaled + 0.5)))
}

// A level has been asked for. `before` is the one held until now, if any, and
// `shown` what the page shows, which without one is the speaker's own.
const hold = (before, level, shown, now, guess = false) => (
  { level, at: now, out: true, seen: before ? before.seen : shown, heard: false, guess })

const isOver = (held, now) => !held.out && now - held.at > HOLD_MS

// Each of these answers with what to show and what is still held, if anything.

function reported(held, level, now) {
  if (!held || held.level === level || isOver(held, now)) return [level, null]
  return [held.level, { ...held, seen: level, heard: true }]
}

function answered(held, taken, now) {
  if (taken) return [held.level, { ...held, out: false, at: now }]
  return [held.seen ?? held.level, null]
}

// A room whose speaker has said nothing since it took a level is at that
// level. A share of a group's change is only an estimate, and a speaker with
// nothing to report about one has not moved.
function settled(held, now) {
  if (!isOver(held, now)) return [held.level, held]
  return [(held.heard || held.guess) && held.seen != null ? held.seen : held.level, null]
}

// The levels held, with one room's replaced or, with nothing held, gone.
function withHeld(levels, uuid, held) {
  if (!held && !(uuid in levels)) return levels
  const { [uuid]: _, ...rest } = levels
  return held ? { ...rest, [uuid]: held } : rest
}

// The state with every held level put through `change(held, uuid, ofGroup)`.
function withEach(state, change) {
  let next = state
  for (const [kind, shown] of [['pendingVolume', 'volume'], ['pendingGroupVolume', 'group_volume']]) {
    for (const [uuid, held] of Object.entries(state[kind])) {
      const [level, left] = change(held, uuid, kind === 'pendingGroupVolume')
      if (left === held) continue
      const room = next.zones[uuid]
      next = { ...next, [kind]: withHeld(next[kind], uuid, left),
               zones: room ? { ...next.zones, [uuid]: { ...room, [shown]: level } } : next.zones }
    }
  }
  return next
}

// A room as its speaker reports it, its levels as they are held here.
export function withLevels(state, incoming, now) {
  const { uuid } = incoming
  const [volume, held] = reported(state.pendingVolume[uuid], incoming.volume, now)
  const [groupVolume, groupHeld] = reported(state.pendingGroupVolume[uuid], incoming.group_volume, now)
  return {
    zone: { ...incoming, volume, group_volume: groupVolume },
    pendingVolume: withHeld(state.pendingVolume, uuid, held),
    pendingGroupVolume: withHeld(state.pendingGroupVolume, uuid, groupHeld),
  }
}

export function levelsReducer(state, action, now) {
  const { uuid, level } = action
  switch (action.type) {
    case 'localVolume': {
      const room = state.zones[uuid]
      return {
        ...state,
        zones: room ? { ...state.zones, [uuid]: { ...room, volume: level } } : state.zones,
        pendingVolume: { ...state.pendingVolume, [uuid]: hold(state.pendingVolume[uuid], level, room?.volume, now) },
      }
    }

    case 'localGroupVolume': {
      const lead = state.zones[uuid]
      if (!lead) return state
      const zones = { ...state.zones, [uuid]: { ...lead, group_volume: level } }
      const pendingVolume = { ...state.pendingVolume }
      const groupGesture = { ...state.groupGesture }
      // The rooms' own levels are moved along with the group's, to where the
      // speakers will put them, so their sliders follow the drag instead of
      // trailing it one report at a time.
      const rooms = (state.groups.find((g) => g.coordinator === uuid)?.members || [])
        .filter((room) => state.zones[room] && !state.zones[room].fixed_output && state.zones[room].volume != null)
      if (rooms.length > 1) {
        let gesture = groupGesture[uuid]
        const same = gesture && rooms.length === Object.keys(gesture.base).length && rooms.every((room) => room in gesture.base)
        if (!same || now - gesture.at > GESTURE_MS) {
          const base = Object.fromEntries(rooms.map((room) => [room, state.zones[room].volume]))
          const mean = rooms.reduce((sum, room) => sum + base[room], 0) / rooms.length
          gesture = { base, g0: lead.group_volume ?? Math.floor(mean + 0.5) }
        }
        groupGesture[uuid] = { ...gesture, at: now, level }
        for (const room of rooms) {
          const share = groupScaled(gesture.base[room], gesture.g0, level)
          pendingVolume[room] = hold(pendingVolume[room], share, state.zones[room].volume, now, true)
          zones[room] = { ...zones[room], volume: share }
        }
      }
      return {
        ...state,
        zones,
        pendingVolume,
        groupGesture,
        pendingGroupVolume: { ...state.pendingGroupVolume, [uuid]: hold(state.pendingGroupVolume[uuid], level, lead.group_volume, now) },
      }
    }

    // The speaker has taken the level last asked of it, or has not: then the
    // room goes back to what it last reported, and a group's rooms with it.
    // The group's own level may have been reported, and so let go, before its
    // command was answered; its rooms' shares still wait for that answer.
    case 'volumeAnswered': {
      const { group, taken } = action
      const gesture = group ? state.groupGesture[uuid] : null
      const held = (group ? state.pendingGroupVolume : state.pendingVolume)[uuid]
      // One of a drag's earlier steps: the last one's answer is what counts.
      if ((held ? held.level : gesture?.level) !== level) return state
      return withEach(state, (each, room, ofGroup) => (
        (room === uuid && ofGroup === group) || (!ofGroup && each.guess && gesture && room in gesture.base)
          ? answered(each, taken, now) : [each.level, each]))
    }

    // Any level held since then that the speakers never reported gives way.
    case 'settleVolumes':
      return withEach(state, (held) => settled(held, now))

    default:
      return state
  }
}
