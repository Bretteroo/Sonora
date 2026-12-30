// What a page says of something a speaker could not play: the Sonos apps' own sentence where Sonora had only the speaker's code,
// a music service's own words before either, and Sonora's for the rest.
import { strict as assert } from 'node:assert'
import { playbackSays } from './playbackSays.js'
import en from '../i18n/en-US.js'

const t = (key, vars = {}) => en[key].replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? '')
const say = (status, more = {}) => {
  const { detail, detailKey, detailParams } = playbackSays({ status, title: 'Blue Monday', service: 'Plex', host: 'music.example', room: 'Den', ...more }, t)
  return detail || t(detailKey, detailParams)
}

// The service is named, as the speaker names it, and not the machine; a stream of no service's is named by its machine.
assert.equal(say('ERROR_CANT_REACH_SERVER'), "Unable to play 'Blue Monday' - unable to connect to Plex.")
assert.equal(say('ERROR_CANT_REACH_SERVER', { service: '' }), "Unable to play 'Blue Monday' - unable to connect to music.example.")
assert.equal(say('ERROR_LOST_CONNECTION'), "Unable to play 'Blue Monday' - the connection to Plex was lost.")
assert.equal(say('ERROR_ACCESS_DENIED', { service: '', host: '' }), "Unable to play 'Blue Monday' - access is denied.")
assert.equal(say('ERROR_BUFFERING'), "Unable to play 'Blue Monday' - network connection speed insufficient to maintain playback buffer.")
assert.equal(say('ERROR_SONOS_BAD_ACCOUNT'), "Unable to play 'Blue Monday' - the Plex account login information is not valid.")
assert.equal(say('ERROR_SONOS_TOKEN_EXPIRED'), "Unable to play 'Blue Monday' because you need to reauthorize Plex.")
assert.equal(say('ERROR_SONOS_BAD_LOCATION'), "Unable to play 'Blue Monday' because Plex is not available in your area.")
// A speaker that does not say what would not play: Sonora's words, with no gap where the title goes, and never the bare code for
// a server out of reach.
assert.equal(say('ERROR_NO_PLAYABLE_CONTENT', { title: '', service: '', host: '' }), 'Den could not play it. There was nothing in it the speaker could play.')
assert.equal(say('ERROR_CANT_REACH_SERVER', { title: '' }), 'Den could not play it. The speaker could not reach it.')
assert.equal(say('ERROR_NOT_FOUND', { title: '' }), 'Den could not play it. It is no longer there.')
// Those Sonora had words for keep them, a status it does not know keeps its name, and a service's own words come first.
assert.equal(say('ERROR_CORRUPT_FILE'), t('notice.cannotPlay.detail', { room: 'Den', item: 'Blue Monday', reason: t('notice.cannotPlay.corrupt') }))
assert.match(say('ERROR_NOT_FOUND'), /nothing came back from music\.example/)
assert.match(say('ERROR_SONOS_STREAM_LIMIT'), /already playing on as many devices/)
assert.match(say('ERROR_NEW_KIND'), /ERROR_NEW_KIND$/)
assert.equal(say('ERROR_SONOSAPI_3', { service_text: 'Renew your subscription.' }), 'Renew your subscription.')
console.log('playbackSays: ok')
