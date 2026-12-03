// node frontend/src/lib/audioFormat.check.mjs
import assert from 'node:assert/strict'
import { audioFormat, codecName } from './audioFormat.js'

const track = (more) => ({ track_uri: 'x-sonos-http:a.flac?sid=1', source: 'service_track', ...more })

assert.equal(codecName(track({ audio_mime: 'audio/flac' })), 'FLAC')
assert.equal(codecName(track({ audio_mime: 'audio/mpeg' })), 'MP3')
// MP4 is a box: lossless says which encoding is in it.
assert.equal(codecName(track({ audio_mime: 'audio/mp4' })), 'AAC')
assert.equal(codecName(track({ audio_mime: 'audio/mp4', audio_lossless: true })), 'ALAC')
assert.equal(codecName(track({ audio_mime: 'audio/mp4', source: 'library_track' })), 'M4A')
assert.equal(codecName(track({ audio_mime: 'audio/x-unheard-of' })), '')
// What Sonora read from the header outranks the type the speaker gave.
assert.equal(codecName(track({ audio_mime: 'audio/mp4', audio_codec: 'alac' })), 'ALAC')
assert.equal(codecName(track({ audio_mime: 'audio/mp4', audio_codec: '' })), 'AAC')

assert.deepEqual(audioFormat(track({ audio_mime: 'audio/flac' })), { codec: 'FLAC', kbps: 0, variable: false, bits: 0, khz: 0 })
assert.deepEqual(audioFormat(track({ audio_mime: 'audio/flac', audio_bit_depth: 16, audio_sample_rate: 44100 })),
  { codec: 'FLAC', kbps: 0, variable: false, bits: 16, khz: 44.1 })
// A stated bitrate is the figure shown; the sample format gives way to it.
assert.deepEqual(audioFormat(track({ audio_mime: 'audio/mpeg', audio_bitrate: 128, audio_bit_depth: 16, audio_sample_rate: 44100 })),
  { codec: 'MP3', kbps: 128, variable: false, bits: 0, khz: 0 })
// A bitrate with no named encoding still shows.
assert.deepEqual(audioFormat(track({ audio_bitrate: 96 })), { codec: '', kbps: 96, variable: false, bits: 0, khz: 0 })
// A rate that varies is marked, and only beside a rate.
assert.equal(audioFormat(track({ audio_codec: 'aac', audio_bitrate: 125, audio_variable: true })).variable, true)
assert.equal(audioFormat(track({ audio_codec: 'flac', audio_variable: true })).variable, false)
// While the reading is under way nothing shows, whatever is already known.
assert.equal(audioFormat(track({ audio_mime: 'audio/flac', audio_pending: true })), null)
// A sample rate alone, as an S2 player states for a lossy library file.
assert.deepEqual(audioFormat(track({ audio_mime: 'audio/mpeg', audio_sample_rate: 44100, audio_lossless: false })),
  { codec: 'MP3', kbps: 0, variable: false, bits: 0, khz: 44.1 })
// Nothing known, no track, or not a track at all: no badges.
assert.equal(audioFormat(track({})), null)
assert.equal(audioFormat({ track_uri: '', audio_mime: 'audio/flac' }), null)
assert.equal(audioFormat({ track_uri: 'x-sonos-htastream:R:spdif', source: 'tv', audio_mime: 'audio/flac' }), null)
assert.equal(audioFormat(null), null)
console.log('audioFormat: ok')

// A lossless track with a bitrate keeps its sample format beside it; a lossy one does not.
assert.deepEqual(audioFormat(track({ audio_codec: 'flac', audio_bitrate: 847, audio_bit_depth: 16, audio_sample_rate: 44100, audio_lossless: true })),
  { codec: 'FLAC', kbps: 847, variable: false, bits: 16, khz: 44.1 })
assert.deepEqual(audioFormat(track({ audio_codec: 'aac', audio_bitrate: 256, audio_sample_rate: 48000, audio_lossless: false })),
  { codec: 'AAC', kbps: 256, variable: false, bits: 0, khz: 0 })
