// A station in This browser whose service says what may be done with its songs (`program`): the next
// song is made ready ahead of the one playing's end and joins it, Next is the service's to allow,
// a song in pieces counts as one, and a long pause ends where the service says.
class Audio {
  constructor() { Object.assign(this, { on: {}, paused: true, ended: false, error: null, currentTime: 0, duration: 200, readyState: 4, plays: 0, held: '', gone: false }) }
  get src() { return this.held }
  set src(url) { this.held = url; this.error = null; this.ended = false; this.paused = true; this.currentTime = 0; this.duration = lengths[url] || 200 }
  addEventListener(name, fn) { (this.on[name] ||= []).push(fn) }
  fire(name) { for (const fn of this.on[name] || []) fn() }
  async play() { if (broken.has(this.held)) { this.error = { code: 4 }; this.fire('error'); throw Object.assign(new Error('bad'), { name: 'NotSupportedError' }) } if (strict && !this.pressed) throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); this.paused = false; this.ended = false; this.plays += 1; this.fire('loadedmetadata'); this.fire('playing') }
  pause() { if (this.paused) return; this.paused = true; this.fire('pause') }
  end() { this.currentTime = this.duration; this.paused = true; this.ended = true; this.fire('pause'); this.fire('ended') }
  load() {} remove() { this.gone = true; delete this.id } removeAttribute(name) { if (name === 'src') { this.held = ''; this.paused = true } else delete this[name] } setAttribute() {} getAttribute(name) { return name === 'src' ? this.held : null } canPlayType() { return '' }
}
const elements = []
const lengths = {}
// Addresses with nothing to play.
const broken = new Set()
// Whether only an element a press has started may sound, as in Safari.
let strict = false
let clock = 0
globalThis.performance = { now: () => clock }
globalThis.document = { createElement: () => { elements.push(new Audio()); return elements.at(-1) }, querySelector: () => null, body: { appendChild(el) { el.gone = false } } }
globalThis.fetch = () => Promise.reject(new Error('no network here'))
// The room looks at what it plays four times a second; here it looks when told to.
const looks = new Set()
globalThis.setInterval = (fn) => { looks.add(fn); return fn }
globalThis.clearInterval = (fn) => { looks.delete(fn); clearTimeout(fn) }
const look = () => { for (const fn of [...looks]) fn() }
const { localOut, onUnplayed } = await import('./localOut.js')
const { browserTransport } = await import('./browserRoom.js')
const { positionNow } = await import('./format.js')

let failures = 0
const is = (got, want, what) => {
  const [a, b] = [JSON.stringify(got), JSON.stringify(want)]
  if (a !== b) { failures += 1; console.log(`FAIL ${what}: got ${a}, want ${b}`) }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const settle = async () => { for (let i = 0; i < 20; i += 1) await wait(0) }

let asked = []
let answers = {}
const told = []
onUnplayed((song) => told.push(song.reason))
const rules = { named: true, skip: true, seek: false, back: false, pause: 0, first: null, every: null, presses: false, session: 'S' }
const song = (n, more = {}, program = {}) => ({ url: `u${n}`, title: `Song ${n}`, station: 'Mix', mediaUri: 'x-sonosapi-radio:mix', duration: 200,
                                                program: { ...rules, item: `i${n}`, ...program }, ...more })
const next = async (how) => { asked.push(how); const a = answers[how.why]; return typeof a === 'function' ? a(how) : a ?? null }
const begin = async (first) => { localOut.stop(); asked = []; told.length = 0; answers = {}; await localOut.load({ ...first, next, inList: false }); await settle() }
const on = () => elements.find((el) => el.id === 'sonora-local-out' && !el.gone)
const spare = () => elements.filter((el) => el.id !== 'sonora-local-out' && !el.gone && el.held)
const to = (seconds) => { on().currentTime = seconds; look() }
const at = () => `${localOut.state.title} ${localOut.state.state}`

// The next song is asked for shortly before the end, by what is playing, and loaded where nobody hears it.
await begin(song(1))
answers = { early: song(2) }
to(100); await settle()
is(asked, [], 'nothing is asked for in the middle of a song')
to(190); await settle(); to(190.3); await settle()
is(asked, [{ why: 'early', at: 'i1' }], 'the next song is asked for once, ahead of the end')
is([spare().length, spare()[0]?.held, spare()[0]?.plays], [1, 'u2', 0], 'and made ready, silent')
is(at(), 'Song 1 PLAYING', 'while the song plays on')

// It starts just ahead of the end, on the element made ready, and the one before it plays its last moment out.
const [was, ready] = [on(), spare()[0]]
to(199.95); await wait(20)
is(at(), 'Song 2 PLAYING', 'the next song starts as the one before it ends')
is([on() === ready, ready.plays, was.paused, was.gone], [true, 1, false, false], 'with the one before it still sounding')
was.end(); await settle()
is([was.gone, at(), localOut.state.program.item, localOut.state.duration], [true, 'Song 2 PLAYING', 'i2', 200], 'which is then let go of')
is(asked.length, 1, 'and nothing more was asked for it')

// Where the page was not awake for that moment, the end of the song does the same.
answers = { early: song(3) }
to(191); await settle()
on().end(); await settle()
is([at(), asked.at(-1)], ['Song 3 PLAYING', { why: 'early', at: 'i2' }], 'the end of a song plays what was made ready')
is(elements.filter((el) => !el.gone).length, 1, 'and one element is left')

// Nothing came of asking early: it is asked for at the end, as what follows it.
answers = { early: { url: '', reason: 'ended' }, next: song(4) }
to(190); await settle(); on().end(); await settle()
is([at(), asked.at(-1)], ['Song 4 PLAYING', { why: 'next', at: 'i3' }], 'what could not be had early is asked for at the end')
is(told, [], 'and nobody is told')

// Next is a press, which the service hears of and may refuse; the song then plays on.
answers = { early: song(5), skip: { url: '', reason: 'skip-limit', service: 'X' } }
to(190); await settle(); localOut.next(); await settle()
is([at(), asked.at(-1), told], ['Song 4 PLAYING', { why: 'skip', at: 'i4' }, ['skip-limit']], 'a refused Next leaves the song playing')
on().end(); await settle()
is(at(), 'Song 5 PLAYING', 'with what was made ready still to follow it')
answers = { skip: song(6) }
localOut.next(); await settle()
is([at(), localOut.state.program.came], ['Song 6 PLAYING', 'skip'], 'one allowed goes on')

// A song that is not to be skipped, moved in, or gone back in.
await begin(song(1, {}, { skip: false }))
answers = { skip: song(2) }
let keys = browserTransport(localOut.state)
is([keys.can_next, keys.can_previous, keys.can_seek, keys.can_pause, keys.can_skip], [false, false, false, true, false], 'the keys say what may be done')
localOut.next(); await settle(); to(50); localOut.seek(120); localOut.previous()
is([at(), asked, on().currentTime], ['Song 1 PLAYING', [], 50], 'and a key that asks all the same does nothing')
await begin(song(1, {}, { seek: true, back: true }))
keys = browserTransport(localOut.state)
is([keys.can_next, keys.can_previous, keys.can_seek], [true, true, true], 'one that may be is as any other')
localOut.seek(120)
is(on().currentTime, 120, 'and is moved in')

// A song in pieces, none with a length said: counted through them, and with no length shown, as on
// a speaker, which reports 0:00:00 and is drawn as "Live".
Object.assign(lengths, { p1: 20, p2: 130 })
const piece = (n, part) => song(n, { url: `p${n}`, title: 'Bad Habits', duration: 0 }, part ? { part: true } : {})
await begin(piece(1))
answers = { early: piece(2, true) }
to(12)
is([localOut.state.position, localOut.state.duration, browserTransport(localOut.state).track_duration], [12, 0, '0:00:00'], 'a piece shows no length')
await settle(); on().end(); await settle(); to(5)
is([localOut.state.position, browserTransport(localOut.state).song_before, Math.round(positionNow(browserTransport(localOut.state)))], [5, 20, 25], 'the second piece counts on from the first')
answers = { early: song(3) }
to(125); await settle(); on().end(); await settle(); to(4)
is([localOut.state.position, localOut.state.duration, browserTransport(localOut.state).song_before], [4, 200, null], 'and the next song counts from its own start')

// A pause longer than the station allows: it says where to go on from.
await begin(song(1, {}, { pause: 5 }))
answers = { resume: song(9) }
to(50); localOut.pause(); clock += 4000; await localOut.play(); await settle()
is([at(), asked], ['Song 1 PLAYING', []], 'a short pause is nobody else\'s business')
localOut.pause(); clock += 6000; await localOut.play(); await settle()
is([at(), asked], ['Song 9 PLAYING', [{ why: 'resume', at: 'i1' }]], 'after a long one the station may have moved on')
await begin(song(1, {}, { pause: 5 }))
answers = { resume: song(1, {}, { same: true }) }
to(50); localOut.pause(); clock += 6000; const plays = on().plays
await localOut.play(); await settle()
is([at(), on().currentTime, on().plays], ['Song 1 PLAYING', 50, plays + 1], 'or not, and the song goes on from where it was')

// Once the station has given the song up, the room shows the station alone, as a speaker does: its
// name and its picture, stopped, and no track.
const shows = () => { const tr = browserTransport(localOut.state); return [tr.state, tr.title, tr.artist, tr.provider_art_uri, tr.track_uri, tr.can_next, tr.can_seek, tr.source, tr.container_title] }
const pictured = (n, pause) => song(n, { artist: 'Band', art: `${n}.png`, stationArt: 'mix.png' }, { pause })
const paused = (n) => ['PAUSED_PLAYBACK', `Song ${n}`, 'Band', `${n}.png`, `u${n}`, true, false, 'radio', 'Mix']
await begin(pictured(1, 0.01))
answers = { resume: pictured(9, 0.01) }
localOut.pause()
is(shows(), paused(1), 'a pause shows the song')
clock += 20; await wait(140)
is(shows(), ['STOPPED', 'Mix', '', 'mix.png', '', false, false, 'radio', 'Mix'], 'until its time is up, and then the station')
const going = localOut.play()
is(shows().slice(0, 4), ['TRANSITIONING', 'Mix', '', 'mix.png'], 'which it still shows while another song is fetched')
await going; await settle()
is(shows(), ['PLAYING', 'Song 9', 'Band', '9.png', 'u9', true, false, 'radio', 'Mix'], 'and then that song')
// Played again in time, or stopped meanwhile, nothing is given up. The same song back is shown again.
localOut.pause(); await localOut.play(); await settle(); clock += 20; await wait(140)
is(shows()[1], 'Song 9', 'a song played again in time stays')
answers = { resume: { ...pictured(9, 0.01), program: { ...rules, item: 'i9', pause: 0.01, same: true } } }
localOut.pause(); clock += 20; await wait(140)
is(shows()[1], 'Mix', 'given up once more')
await localOut.play(); await settle()
is(shows().slice(0, 2), ['PLAYING', 'Song 9'], 'and shown again where the station goes on with it')
// Refused (the account plays elsewhere), the station stays up, and each press of Play asks again.
told.length = 0; answers = { resume: { url: '', reason: 'stream-limit', service: 'X' } }
localOut.pause(); clock += 20; await wait(140); asked = []
for (const nth of [1, 2]) { await localOut.play(); await settle(); is([shows().slice(0, 2), asked.length, told.length, on().paused], [['STOPPED', 'Mix'], nth, nth, true], `refused, press ${nth}`) }
answers = { resume: pictured(8, 0.01) }
await localOut.play(); await settle()
is(shows().slice(0, 2), ['PLAYING', 'Song 8'], 'until it may')
// One that came with no picture of its own has it from its service, asked once; another song played meanwhile is not given it.
let pictures = 0
const plain = (n) => ({ ...pictured(n, 0.01), stationArt: '', picture: async () => { pictures += 1; await wait(20); return 'asked.png' } })
await begin(plain(1)); answers = { resume: plain(2) }
localOut.pause(); clock += 20; await wait(125)
is(shows().slice(0, 4), ['STOPPED', 'Mix', '', ''], 'the name at once')
await wait(40)
is([shows().slice(0, 4), pictures], [['STOPPED', 'Mix', '', 'asked.png'], 1], 'and the picture as it comes')
await begin(plain(1)); answers = { resume: plain(2) }; pictures = 0
localOut.pause(); clock += 20; await wait(112); await localOut.play(); await settle(); await wait(40)
is([shows()[1], shows()[3]], ['Song 2', '2.png'], 'a song begun meanwhile keeps its own')
// A station with no name has nothing to show in the song's place.
await begin({ ...pictured(1, 0.01), station: '' }); localOut.pause(); clock += 20; await wait(140)
is(shows()[1], 'Song 1', 'with no name for the station, the song stays')
// A station that keeps the place for an hour, or says nothing of it, keeps its song.
for (const pause of [3600, 0]) {
  await begin(pictured(2, pause)); localOut.pause(); clock += 20; await wait(140)
  is(shows(), paused(2), `with a pause of ${pause} the song stays`)
}

// One the station holds back until somebody is there.
await begin(song(1))
answers = { early: song(2, { hold: true }) }
to(190); await settle(); on().end(); await settle()
is(at(), 'Song 2 PAUSED_PLAYBACK', 'a station left playing goes on to its next song paused')
answers = {}
await localOut.play(); await settle()
is(at(), 'Song 2 PLAYING', 'until it is played')
await begin(song(1, {}, { pause: 5 }))
answers = { early: song(2, { hold: true }, { pause: 5 }), resume: song(7) }
to(190); await settle(); on().end(); await settle(); clock += 6000; await localOut.play(); await settle()
is(at(), 'Song 7 PLAYING', 'which counts as a pause like any other')

// Stop lets go of what was made ready.
await begin(song(1)); answers = { early: song(2) }
to(190); await settle(); localOut.stop()
is(spare().length, 0, 'Stop leaves nothing loading')

// A song that will not play is gone past, and named; an ad is not named, and three running are enough.
await begin(song(1))
answers = { early: song(2), next: ({ at: after }) => ({ i2: song(3, {}, { named: false }), i3: song(4) })[after] }
broken.add('u2').add('u3')
to(190); await settle(); on().end(); await settle()
is([at(), asked.slice(1), told], ['Song 4 PLAYING', [{ why: 'next', at: 'i2' }, { why: 'next', at: 'i3' }], ['no-sound']], 'what will not play is gone past')
answers = { early: song(5), next: ({ at: after }) => song(Number(after.slice(1)) + 1) }
for (const n of [5, 6, 7, 8, 9, 10]) broken.add(`u${n}`)
told.length = 0; asked = []
to(190); await settle(); on().end(); await settle()
is([localOut.state.state, localOut.state.error, asked.length], ['STOPPED', 'playback', 4], 'a station with nothing but those is given up on')
answers = { next: { url: '', reason: 'ended' } }; broken.clear(); broken.add('u1')
await begin(song(1))
is([localOut.state.state, localOut.state.error], ['STOPPED', 'playback'], 'and so is one with nothing after it')
broken.clear()

// A browser that lets only an element sound that a press has started: the songs follow on that one.
await begin(song(1)); on().pressed = true; strict = true
const only = on()
answers = { early: song(2) }
to(190); await settle(); only.end(); await settle()
is([at(), on() === only, only.held, only.gone], ['Song 2 PLAYING', true, 'u2', false], 'where a new element may not sound, the old one plays on')
const made = elements.length
answers = { early: song(3) }
to(190); await settle(); only.end(); await settle()
is([at(), on() === only, elements.length], ['Song 3 PLAYING', true, made], 'and no more are made')
strict = false

// A station that says nothing of the kind is asked at its end, as ever.
await begin({ ...song(1), program: null })
answers = { next: { ...song(2), program: null } }
to(195); await settle()
is([asked, browserTransport(localOut.state).can_previous], [[], true], 'any other station is not looked ahead of')
on().end(); await settle()
is(at(), 'Song 2 PLAYING', 'and goes on at the end of its song')

console.log(failures ? `localOutProgram: ${failures} FAILED` : 'localOutProgram: ok')
process.exit(failures ? 1 : 0)
