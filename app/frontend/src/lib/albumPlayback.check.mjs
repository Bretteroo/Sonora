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
  ['shuffle', 'room', false],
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
  ['shuffle', BROWSER_UUID, false],
  ['source', BROWSER_UUID, { ...album, from_zone: 'browse', start: 'song:4' }],
])

await player().playAlbum(true)
assert.deepEqual(calls.splice(0), [['shuffle', 'room', true], ['source', 'room', album]])
assert.equal(player({ checked: new Set(['song:1', 'song:2']) }).fromTrack(items[1]), null)
assert.equal(player({ activeZone: { uuid: 'another-house' } }).fromTrack(items[0]), null)
for (const patch of [{ kind: 'artist' }, { uri: '' }, { hzone: '' }]) {
  assert.equal(player({ node: { ...node, ...patch } }).fromTrack(items[0]), null)
}

// A playlist, a Sonos playlist among them, plays whole from a song as an
// album does (both Windows apps, measured on Plex playlists and SQ:).
await player({ node: { ...node, kind: 'playlist' } }).fromTrack(items[2])()
assert.deepEqual(calls.splice(0), [['shuffle', 'room', false], ['source', 'room', { ...album, start_track: 3 }]])

// The page's own rule decides where it has one: a trackList with Play rows
// qualifies, an album page without them does not.
assert.notEqual(player({ node: { ...node, kind: 'trackList' }, whole: true }).fromTrack(items[0]), null)
assert.equal(player({ whole: false }).fromTrack(items[0]), null)

// A page the speaker plays as a station keeps its songs' own play, even where
// the page's rule offers Play rows: Amazon Prime's album "programs".
for (const patch of [{ uri: 'x-sonosapi-radio:sp%3Acontainer%3Astation?sid=201' }, { kind: 'program' }]) {
  assert.equal(player({ node: { ...node, ...patch }, whole: true }).fromTrack(items[0]), null)
}

// A copy of a row's item finds its song by place, and only where the ids
// agree; a wrong place falls back to the item itself, which a copy is not.
await player().fromTrack({ ...items[5] }, 5)()
assert.equal(calls.splice(0).pop()[2].start_track, 6)
assert.equal(player().fromTrack({ ...items[5] }, 4), null)
for (const patch of [{ is_container: true }, { can_play: false }, { item_type: 'episode' }, { uri: '' }]) {
  const item = { ...items[0], ...patch }
  assert.equal(player({ items: [item] }).fromTrack(item), null)
}
assert.equal(calls.length, 0)
