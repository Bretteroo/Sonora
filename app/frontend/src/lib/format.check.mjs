// node frontend/src/lib/format.check.mjs
//
// The speaker's own placeholders in r:streamContent. "Connecting..." is the
// speaker talking about itself, not what is on air: with a station's title to
// show it adds nothing, and an S2 speaker can report it for as long as the
// station plays, which kept "Connecting..." under BBC Radio 1 in the bar
// while it played.
import { alarmClock, describeNowPlaying, positionNow, streamText } from './format.js'

let failed = 0
const is = (got, want, what) => {
  const ok = got === want
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `\n      got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`)
}
const t = (key) => ({ 'desk.now.zp.connecting': 'Connecting...' }[key] ?? key)

is(streamText('ZPSTR_CONNECTING', t), 'Connecting...', 'a placeholder still reads as a sentence where it is shown')
const playing = { state: 'PLAYING', title: 'BBC Radio 1', stream_content: 'ZPSTR_CONNECTING', source: 'radio' }
is(describeNowPlaying(playing, t).secondary, '', 'a titled station does not carry the placeholder')
is(describeNowPlaying({ ...playing, stream_content: 'Summer Of 69' }, t).secondary, 'Summer Of 69', 'real stream text still shows')
is(describeNowPlaying({ ...playing, title: '' }, t).primary, 'Connecting...', 'with nothing else to show, the placeholder stands')

// An alarm's time follows the household's 12/24-hour setting.
is(alarmClock('06:45:00', '12H'), new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(2000, 0, 1, 6, 45)), 'a 12-hour household reads a morning alarm with its day period')
is(alarmClock('18:30:00', '24H'), '18:30', 'a 24-hour household reads the evening as it is')
is(alarmClock('06:45:00', '24H'), '06:45', 'a 24-hour morning keeps its leading zero')
is(alarmClock('00:05:00', '12H').startsWith('12'), true, 'midnight is twelve on a 12-hour clock')

// A track still buffering has not started: its clock waits at the reading.
// Counting through the buffering ran a new track up from 0:00 and then snapped
// it back when the speaker reported the real start.
const tenAgo = performance.now() - 10000
is(positionNow({ state: 'TRANSITIONING', rel_time: '0:00:00', received_at: tenAgo, position_exact: true }), 0, 'a buffering track stays at 0:00')
is(positionNow({ state: 'PLAYING', rel_time: '0:00:00', received_at: tenAgo, position_exact: true }), 10, 'a playing track counts on from its reading')
is(positionNow({ state: 'PLAYING', rel_time: '0:00:00', received_at: tenAgo, position_waiting: true }), 0, 'a track whose count has not been seen to move stays at 0:00')
is(positionNow({ state: 'TRANSITIONING', rel_time: '0:00:00', received_at: tenAgo, position_exact: true }, { buffering: true }), 10, 'a caller can still ask to count through buffering')

// A song that comes as several tracks is counted through them, each from its own 0:00.
const second = { state: 'PLAYING', rel_time: '0:00:00', received_at: tenAgo, position_exact: true, song_before: 29.7 }
is(positionNow(second), 40, 'the second track of a song counts on from the first')
is(Math.round(positionNow(second, { exact: true }) * 10), 397, 'to a part of a second')
is(positionNow({ ...second, song_before: null }), 10, 'a track of its own counts from its own start')

if (failed) { console.log(`${failed} failed`); process.exit(1) }
