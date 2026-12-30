// The rows a service only names by what they lead to are put into the reader's words, for every theme.
import { strict as assert } from 'node:assert'
import en from '../i18n/en-US.js'
import de from '../i18n/de-DE.js'

let answer = {}
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => structuredClone(answer) })
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.sessionStorage = globalThis.localStorage
const { api, setRequestWords } = await import('./api.js')

answer = { related: [{ id: 'a', type: 'BROWSE_ARTIST', label: '' }, { id: 'b', type: 'RELATED_ARTISTS', label: '' }, { id: 'c', type: 'RELATED_TRACKS', label: 'Related shows' }, { id: 'd', type: 'NEW_KIND', label: '' }] }
for (const words of [en, de]) {
  setRequestWords((key) => words[key])
  const { related } = await api.serviceExtended(12, 'spotify:artist:one', 'room')
  assert.deepEqual(related.map((r) => r.label), [words['desk.info.browseArtist'], words['desk.info.relatedArtists'], 'Related shows', ''])
}
setRequestWords((key) => en[key])
answer = { item_type: 'artist' }; assert.equal((await api.serviceItem(12, 'x', 'room')).favorite_label, 'Add Artist to Sonos Favorites')
answer = { item_type: 'playlist' }; assert.equal((await api.serviceItem(12, 'x', 'room')).favorite_label, 'Add Playlist to Sonos Favorites')
answer = { item_type: 'album' }; assert.equal((await api.serviceItem(12, 'x', 'room')).favorite_label, undefined)
// What goes whole into one of the service's own playlists is worded for what it is; the page puts the service's name in.
const label = async (item_type) => { answer = { item_type }; return (await api.serviceItem(12, 'x', 'room')).playlist_label }
assert.deepEqual([await label('album'), await label('playlist'), await label('track'), await label('artist')],
  ['Add Album to {service} Playlist', 'Add to {service} Playlist', undefined, undefined])
setRequestWords(null)
answer = { item_type: 'artist', related: [{ type: 'BROWSE_ARTIST', label: '' }] }; assert.equal((await api.serviceItem(12, 'x', 'room')).favorite_label, undefined)
console.log('info rows: ok')
