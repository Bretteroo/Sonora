// node frontend/src/lib/browserItems.check.mjs
//
// The songs of This browser's list, and the one it plays, as the items of a service they are:
// what Info & Options asks the service about, and what it keeps in a household's favorites.
import assert from 'node:assert/strict'
import { browserQueue, rowItem } from './browserQueue.js'
import { browserTransport, homeZone } from './browserRoom.js'
import { isLiveStream, parseDuration } from './format.js'
import { localOut } from './localOut.js'

const row = { id: 'BQ:3', title: 'Echo Park', artist: 'Blue Stingrays', album: 'Surf-N-Burn', art: '/api/art?u=1', kind: 'track',
              is_container: false, uri: 'server::103046:track', track_number: 3, sid: 212, sn: '26', from_zone: 'OFFICE' }

// The id is the service's and not the row's place, and what is no address is not passed for one.
const item = rowItem(row)
assert.equal(item.id, 'server::103046:track')
assert.equal(item.uri, '')
assert.deepEqual([item.service_id, item.account, item.from_zone], [212, '26', 'OFFICE'])
assert.deepEqual([item.title, item.artist, item.track_number], ['Echo Park', 'Blue Stingrays', 3])
// A service's id may have a scheme of its own (Spotify's), which is still no address.
assert.equal(rowItem({ ...row, uri: 'spotify:track:abc' }).uri, '')
// A row added to the page's own copy has a real one, and keeps it.
const added = { ...row, id: 'local:1', uri: 'x-sonos-http:abc.mp3?sid=212&flags=8224&sn=26' }
assert.deepEqual([rowItem(added).id, rowItem(added).uri], ['local:1', added.uri])
// A list kept before rows named their service and speaker takes the room's.
const old = rowItem({ id: 'BQ:1', uri: 'track:1', title: 'Song' }, 188, 'KITCHEN')
assert.deepEqual([old.service_id, old.account, old.from_zone], [188, '', 'KITCHEN'])

const out = (over) => ({ state: 'PLAYING', url: 'https://media/1.flac', title: 'Echo Park', artist: 'Blue Stingrays', album: 'Surf-N-Burn', art: 'a',
                         serviceId: 212, itemId: 'server::103046:track', fromZone: 'OFFICE', account: '', mediaUri: 'x-rincon-cpcontainer:album?sid=212',
                         duration: 200, position: 0, queue: null, queueIndex: -1, inList: false, ...over })
const playing = (over) => browserTransport(out(over)).item

// Playing through its list, the song is its row.
assert.equal(playing({ queue: [{}, row], queueIndex: 1, inList: true }).id, row.uri)
// Taken out of the list as it played, it is still the song it was.
assert.equal(playing({ queue: [row], queueIndex: -1, inList: true }).id, row.uri)
// A song started alone.
const alone = playing({ mediaUri: 'x-sonos-http:server%3a%3a103046%3atrack.mp3?sid=212&sn=26' })
assert.deepEqual([alone.id, alone.uri, alone.service_id, alone.from_zone], ['server::103046:track', '', 212, 'OFFICE'])
// Back from a reload with its address alone, it goes by that.
const back = out({ state: 'STOPPED', url: '', itemId: '', restored: true, mediaUri: 'x-sonos-http:abc.mp3?sid=212&sn=26' })
assert.equal(browserTransport(back).item.uri, back.mediaUri)
assert.equal(homeZone({ local: true, transport: browserTransport(back) }), 'OFFICE')
// A station has a page of its own, with or without a list waiting beside it, and a stream has no service.
assert.equal(playing({ mediaUri: 'x-sonosapi-radio:st:1?sid=236', station: 'Cocktail Jazz' }), null)
assert.equal(playing({ mediaUri: 'x-sonosapi-stream:s1?sid=254', queue: [row], queueIndex: -1 }), null)
assert.equal(playing({ serviceId: 0, mediaUri: 'http://radio.example/live' }), null)
// A song of the music library is no service's: it goes by where its file is, in a list and alone, and
// alone it is called what a speaker calls one.
const file = 'x-file-cifs://NAS/music/Echo%20Park.flac'
const shelf = { ...row, uri: file, sid: 0, sn: '' }
const alike = (over) => { const { item, source } = browserTransport(out({ serviceId: 0, itemId: file, mediaUri: file, ...over })); return [item?.uri, item?.title, item?.from_zone, source] }
assert.deepEqual(alike({}), [file, 'Echo Park', 'OFFICE', 'library_track'])
assert.deepEqual(alike({ queue: [shelf], queueIndex: 0, inList: true }), [file, 'Echo Park', 'OFFICE', 'queue'])
assert.deepEqual(alike({ queue: [shelf], queueIndex: -1, inList: true }), [file, 'Echo Park', 'OFFICE', 'queue'])
assert.deepEqual(alike({ state: 'STOPPED', url: '', itemId: '', restored: true }), [file, 'Echo Park', 'OFFICE', 'idle'])
// Nothing loaded, nothing named.
assert.equal(browserTransport(out({ state: 'STOPPED', url: '', itemId: '', serviceId: 0, mediaUri: '' })).item, null)

// The queue panes get their rows the same way, and what the room keeps of a list is left as it is.
localOut.restore({ title: 'Echo Park', mediaUri: 'x-rincon-cpcontainer:album?sid=212', queue: [row], queueIndex: 0, inList: true, fromZone: 'OFFICE' }, async () => false)
assert.equal(browserQueue().items[0].id, row.uri)
assert.equal(localOut.state.queue[0].id, 'BQ:3')
assert.equal(localOut.state.fromZone, 'OFFICE')

// Only a broadcast reads "Live": not a song of a list, or by itself, whose length isn't known yet.
const reads = (over) => { const tr = browserTransport(out(over)); return [isLiveStream(tr.track_duration, tr.media_uri), parseDuration(tr.track_duration), tr.can_pause, tr.can_seek] }
assert.deepEqual(reads({ duration: 200 }), [false, 200, true, true])
assert.deepEqual(reads({ duration: 0, queue: [row], queueIndex: 0, inList: true }), [false, 0, true, false])
assert.deepEqual(reads({ duration: 0, mediaUri: 'x-sonos-http:abc.mp3?sid=212' }), [false, 0, true, false])
assert.deepEqual(reads({ duration: 0, mediaUri: file, serviceId: 0 }), [false, 0, true, false])
assert.deepEqual(reads({ duration: 0, mediaUri: 'x-sonosapi-stream:s1?sid=254', serviceId: 254 }), [true, 0, false, false])
assert.deepEqual(reads({ duration: 0, mediaUri: 'http://radio.example/live', serviceId: 0 }), [true, 0, false, false])

// Save Queue names the household the list is from, whose playlists it may be saved over, and that
// one's room goes with the save: a station from the other system may be on beside the list.
assert.equal(browserTransport(out({ queue: [row], queueIndex: -1, fromZone: 'KITCHEN' })).queue_zone, 'OFFICE')
assert.equal(browserTransport(out({ queue: null })).queue_zone, '')
let sent = null
globalThis.fetch = async (url, init) => { sent = [url.replace(/^https?:\/\/[^/]*/, ''), JSON.parse(init.body)]; return new Response('{"id":"SQ:12","added":1}', { status: 200, headers: { 'Content-Type': 'application/json' } }) }
localOut.adopt({ session: 'S', queue: [row], queueIndex: 0, playing: false })
await localOut.saveQueue('Morning', 'SQ:12')
assert.deepEqual(sent, ['/api/stream/S/save', { title: 'Morning', zone: 'OFFICE', object_id: 'SQ:12' }])
await localOut.saveQueue('Evening')
assert.deepEqual(sent[1], { title: 'Evening', zone: 'OFFICE', object_id: '' })
console.log('browserItems: ok')
process.exit(0)
