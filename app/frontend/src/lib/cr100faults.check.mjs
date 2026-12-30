// What the CR100 says when a room could not play something: the firmware's own sentence for what the
// player reported, and Sonora's for everything else.
import { strict as assert } from 'node:assert'
import { faultText } from '../../../themes/cr100/faults.js'
import strings from '../../../themes/cr100/strings.js'
import core from '../i18n/en-US.js'

const words = { ...core, ...strings['en-US'] }
const t = (key, vars = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? '')
const failed = (status, more = {}, own = {}) => ({ titleKey: 'notice.cannotPlay.title', status, room: 'Den', zone: 'Z', detailKey: 'notice.cannotPlay.detail',
  detailParams: { room: 'Den', item: 'Song', service: 'Plex', host: 'music.example', reason: status, ...more }, ...own })
const said = (status, more, own) => faultText(t, failed(status, more, own), false)

// The codes speakers have been seen to send, and the names they give a service of their own.
assert.equal(said('ERROR_CANT_REACH_SERVER'), "Unable to play 'Song' - unable to connect to Plex.")
assert.equal(said('ERROR_CANT_REACH_SERVER', { service: '' }), "Unable to play 'Song' - unable to connect to music.example.")
assert.equal(said('ERROR_LOST_CONNECTION'), "Unable to play 'Song' - the connection to Plex was lost.")
assert.equal(said('ERROR_CORRUPT_FILE'), "Unable to play 'Song' - the track is not encoded correctly.")
assert.equal(said('ERROR_UNSUPPORTED_FORMAT'), "Unable to play 'Song' - the file is in an unsupported format.")
assert.equal(said('ERROR_ACCESS_DENIED'), "Unable to play 'Song' - access is denied.")
assert.equal(said('ERROR_SONOS_BAD_ACCOUNT'), "Unable to play 'Song' - the Plex account login information is not valid.")
assert.match(said('ERROR_SONOS_STREAM_LIMIT', { item: '' }), /^Playback from Plex was stopped because playback was started from another room/)
// Nothing to name it by, or a code the firmware had no sentence for.
for (const bare of [said('ERROR_CANT_REACH_SERVER', { host: '', service: '' }), said('ERROR_CORRUPT_FILE', { item: '' }), said('ERROR_NEW_KIND')])
  assert.equal(bare, 'Unable to play the selected item.')
// A service's own words for its fault come before either.
assert.equal(said('ERROR_SONOSAPI_3', {}, { detail: 'Renew your subscription.' }), 'Renew your subscription.')
// The room goes first where any room's error shows, and Sonora's own sentences name it already.
assert.equal(faultText(t, failed('ERROR_BUFFERING'), true), "Den: Unable to play 'Song' - network connection speed insufficient to maintain playback buffer.")
assert.equal(faultText(t, { titleKey: 'notice.silent.title', detailKey: 'notice.silent.body', detailParams: { room: 'Den' } }, true), t('notice.silent.body', { room: 'Den' }))
assert.equal(faultText(t, { titleKey: 'notice.error.title' }, true), 'Something went wrong')
console.log('cr100 faults: ok')
