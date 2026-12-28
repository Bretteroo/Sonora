// node src/lib/levels.check.mjs -- volumes asked for, held over what the speakers report.
import assert from 'node:assert/strict'
import { HOLD_MS, groupScaled, levelsReducer, withLevels } from './levels.js'

let now, state
const start = (levels, groups = []) => {
  now = 1000
  state = { zones: Object.fromEntries(Object.entries(levels).map(([uuid, [volume, group_volume]]) => [uuid, { uuid, volume, group_volume }])),
            groups, pendingVolume: {}, pendingGroupVolume: {}, groupGesture: {} }
}
const act = (type, uuid, level, rest = {}, after = 0) => { now += after; state = levelsReducer(state, { type, uuid, level, ...rest }, now) }
const ask = (uuid, level, after = 0) => act('localVolume', uuid, level, {}, after)
const askGroup = (uuid, level, after = 0) => act('localGroupVolume', uuid, level, {}, after)
const answer = (uuid, level, taken, group = false, after = 0) => act('volumeAnswered', uuid, level, { taken, group }, after)
const report = (uuid, volume, group_volume, after = 0) => {
  now += after
  const { zone, ...held } = withLevels(state, { uuid, volume, group_volume }, now)
  state = { ...state, ...held, zones: { ...state.zones, [uuid]: zone } }
}
const wait = (ms) => { now += ms; state = levelsReducer(state, { type: 'settleVolumes' }, now) }
const shown = (uuid) => state.zones[uuid].volume
const groupShown = (uuid) => state.zones[uuid].group_volume
const nothingHeld = () => assert.deepEqual([state.pendingVolume, state.pendingGroupVolume], [{}, {}])

// A drag, with the speaker's reports trailing it.
start({ A: [10, 10] })
ask('A', 11); ask('A', 13, 90)
report('A', 11, 10, 30)
assert.equal(shown('A'), 13)
answer('A', 11, true, false, 5)          // an earlier step's answer
report('A', 13, 10, 60)
assert.equal(shown('A'), 13)
nothingHeld()

// The command fails: back to where the speaker says it is, at once.
start({ A: [10, 10] })
ask('A', 11); ask('A', 13, 90)
report('A', 11, 10, 30)
answer('A', 13, false, false, 400)
assert.equal(shown('A'), 11)
nothingHeld()
start({ A: [10, 10] })
ask('A', 13)
answer('A', 13, false, false, 9000)
assert.equal(shown('A'), 10)

// Without an answer it stands, however long that takes.
start({ A: [10, 10] })
ask('A', 13)
report('A', 10, 10, 20000)
wait(5000)
assert.equal(shown('A'), 13)

// Taken, and cut short: the slider goes to what the speaker reports.
start({ A: [10, 10] })
ask('A', 13)
answer('A', 13, true, false, 40)
report('A', 11, 10, 60)
wait(500)
assert.equal(shown('A'), 13)
wait(HOLD_MS)
assert.equal(shown('A'), 11)
nothingHeld()

// Taken, and never reported (its events are not coming): it is at that level.
start({ A: [10, 10] })
ask('A', 13)
answer('A', 13, true, false, 40)
wait(HOLD_MS + 1)
assert.equal(shown('A'), 13)
nothingHeld()

// A group's rooms go where its speakers will put them, and then where they say.
const pair = [{ coordinator: 'A', members: ['A', 'B'] }]
assert.equal(groupScaled(14, 18, 24), 20)
const drag = () => { start({ A: [22, 18], B: [14, 0] }, pair); askGroup('A', 21); askGroup('A', 24, 90) }
drag()
assert.deepEqual([groupShown('A'), shown('A'), shown('B')], [24, 28, 20])
answer('A', 24, true, true, 50)
report('A', 29, 24, 40); report('B', 18, 0, 5)
wait(HOLD_MS + 1)
assert.deepEqual([groupShown('A'), shown('A'), shown('B')], [24, 29, 18])
nothingHeld()
// The same where the group's own level is reported before the command's answer.
drag()
report('A', 29, 24, 40); report('B', 18, 0, 5)
answer('A', 24, true, true, 50)
wait(HOLD_MS + 1)
assert.deepEqual([groupShown('A'), shown('A'), shown('B')], [24, 29, 18])
nothingHeld()
// And where the command fails, all of them go back.
drag()
answer('A', 24, false, true, 8000)
assert.deepEqual([groupShown('A'), shown('A'), shown('B')], [18, 22, 14])
nothingHeld()
// A room's own level, asked for since, is not its group's to answer for.
drag()
ask('B', 30, 20)
answer('A', 24, false, true, 50)
assert.deepEqual([shown('A'), shown('B')], [22, 30])
console.log('levels: ok')
