// node frontend/src/lib/albumPlayback.check.mjs
import assert from 'node:assert/strict'
import { albumPlayback } from './albumPlayback.js'
import { BROWSER_UUID, noteHouseholds } from './browserRoom.js'

noteHouseholds([{ id: 'house', zone_uuids: ['browse', 'room'] }])
const items = Array.from({ length: 12 }, (_, i) => ({
  id: 'song:' + (i + 1), uri: 'song-' + (i + 1), item_type: 'track',
}))
const node = { kind: 'album', uri: 'whole-record', metadata: 'album-data', hzone: 'browse', service: 212 }
const calls = []
const actions = {
  setAlbumShuffle: async (...args) => calls.push(['shuffle', ...args]),
  setSource: async (...args) => calls.push(['source', ...args]),
}
const player = (options = {}) => albumPlayback({ actions, node, items, activeZone: { uuid: 'room' }, ...options })
const album = { uri: node.uri, metadata: node.metadata, service: 212, replace: true }

// A filtered view may show song four first. A player receives the whole
// album once, and starts at the song's position in the original list.
await player().fromTrack(items[3])()
assert.deepEqual(calls.splice(0), [
  ['shuffle', 'room', false, true],
  ['source', 'room', { ...album, start_track: 4 }],
])

let prompt
await player({ queueEdited: true, setReplaceAsk: (value) => { prompt = value },
               items: items.slice(8), offset: 8 }).fromTrack(items[11])()
assert.equal(calls.length, 0)
await prompt.play()
assert.equal(calls.pop()[2].start_track, 12)
calls.length = 0

await player({ activeZone: { uuid: BROWSER_UUID, local: true } }).fromTrack(items[3])()
assert.deepEqual(calls.splice(0), [
  ['shuffle', BROWSER_UUID, false, true],
  ['source', BROWSER_UUID, { ...album, from_zone: 'browse', start: 'song:4' }],
])

await player().playAlbum(true)
assert.deepEqual(calls.splice(0), [['shuffle', 'room', true, false], ['source', 'room', album]])
assert.equal(player({ checked: new Set(['song:1', 'song:2']) }).fromTrack(items[1]), null)
assert.equal(player({ activeZone: { uuid: 'another-house' } }).fromTrack(items[0]), null)
for (const patch of [{ kind: 'playlist' }, { kind: 'artist' }, { uri: '' }, { hzone: '' }]) {
  assert.equal(player({ node: { ...node, ...patch } }).fromTrack(items[0]), null)
}
for (const patch of [{ is_container: true }, { can_play: false }, { item_type: 'episode' }, { uri: '' }]) {
  const item = { ...items[0], ...patch }
  assert.equal(player({ items: [item] }).fromTrack(item), null)
}
assert.equal(calls.length, 0)
