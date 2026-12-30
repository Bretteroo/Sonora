// The page-only room when its sound is lost. A dropped connection leaves a paused room silent, Play brings any room back, and a
// stream that sends nothing at all does not leave the reader waiting for ever. What the server held for the page is gone too once
// Sonora restarts, and after some hours: Play finds a new address for what it goes back to, a station goes on with a new song, and
// a list is handed back as the page shows it. What was playing goes on too, a song from where it was or was just sent.
class Audio {
  constructor() { Object.assign(this, { on: {}, paused: true, ended: false, error: null, currentTime: 0, duration: 200, readyState: 4, plays: 0, held: '' }) }
  get src() { return this.held }
  // A live station has no length, or a browser reads the length of the little it has of it. A greeting is short.
  set src(url) { this.held = url; this.ended = false; this.paused = true; this.error = null; this.currentTime = 0; this.duration = /^(live|one|two|station)/.test(url) ? Infinity : /^(some|hello)/.test(url) ? 5 : 200 }
  addEventListener(name, fn) { (this.on[name] ||= []).push(fn) }
  fire(name) { for (const fn of this.on[name] || []) fn() }
  async play() {
    this.paused = false; this.ended = false
    this.readyState = slow.has(this.held) ? 0 : 4
    if (slow.has(this.held)) return new Promise(() => {})
    if (this.error || dead.has(this.held)) { this.fail(); throw Object.assign(new Error('no'), { name: 'NotSupportedError' }) }
    this.plays += 1; sounded.push(this.held); this.fire('loadedmetadata'); this.fire('playing')
  }
  // The connection is lost, or there was never one.
  fail() { this.error = { code: 4 }; this.currentTime = this.duration; this.fire('error') }
  pause() { if (this.paused) return; this.paused = true; this.fire('pause') }
  end() { this.currentTime = this.duration; this.paused = true; this.ended = true; this.fire('pause'); this.fire('ended') }
  load() {} remove() {} removeAttribute(name) { if (name === 'src') { this.held = ''; this.paused = true; this.error = null } } setAttribute() {} getAttribute(name) { return name === 'src' ? this.held : null } canPlayType() { return '' }
}
const elements = []; const sounded = []; const dead = new Set(); const slow = new Set()
// The look the page takes at a stream twenty seconds after it was begun, kept to be taken when the check says.
const looks = []; const soon = globalThis.setTimeout
// Sonora is asked after every two seconds while it is away, which the check does not wait for.
globalThis.setTimeout = (fn, ms, ...rest) => (ms >= 20000 ? looks.push(fn) : soon(fn, ms === 2000 ? 1 : ms, ...rest))
globalThis.document = { createElement: () => { elements.push(new Audio()); return elements.at(-1) }, querySelector: () => null, body: { appendChild() {} } }
let away = false
globalThis.fetch = (url) => (String(url).endsWith('/api/health') && !away
  ? Promise.resolve(new Response('{"ok": true}', { headers: { 'Content-Type': 'application/json' } }))
  : Promise.reject(new Error('no network here')))
const { localOut, onForgotten, onUnplayed } = await import('./localOut.js')

let failures = 0
const is = (got, want, what) => {
  const [a, b] = [JSON.stringify(got), JSON.stringify(want)]
  if (a !== b) { failures += 1; console.log(`FAIL ${what}: got ${a}, want ${b}`) }
}
const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 0)) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const element = () => elements.at(-1)
const said = []
onUnplayed((song) => said.push(song.reason))
const now = () => `${localOut.state.title} ${localOut.state.state}`

const open = async (what) => { away = false; localOut.stop(); dead.clear(); slow.clear(); sounded.length = 0; said.length = 0; await localOut.load(what); await settle() }
const live = { url: 'live', title: 'KXYZ', station: 'KXYZ' }

// Cut off while it plays, it is begun again. Where it cannot be that is told, and Play brings it back once the connection is.
await open(live); element().fail(); await settle()
is([now(), sounded.length, said], ['KXYZ PLAYING', 2, []], 'cut off for a moment while it plays')
await open(live); dead.add('live'); element().fail(); await settle()
is([now(), said], ['KXYZ STOPPED', ['no-sound']], 'cut off while it plays')
dead.clear(); await localOut.play(); await settle()
is([now(), sounded.length], ['KXYZ PLAYING', 2], 'and Play after it')
// Cut off while it is paused: nothing is said, nothing starts, and Play brings it back.
await open(live); localOut.pause(); element().fail(); await settle()
is([now(), sounded.length, said], ['KXYZ PAUSED_PLAYBACK', 1, []], 'cut off while it is paused')
await localOut.play(); await settle()
is([now(), sounded.length, said], ['KXYZ PLAYING', 2, []], 'and Play after that')
// A song so cut off goes on from where it was paused.
await open({ url: 'song', title: 'Song', duration: 200 }); localOut.seek(80); localOut.pause(); element().fail(); await settle()
await localOut.play(); await wait(1000)
is([now(), element().currentTime], ['Song PLAYING', 80], 'a song cut off while it is paused')

// A stream that sends nothing for twenty seconds has failed. One begun again has twenty of its own.
await open(live); localOut.stop(); slow.add('live'); const before = looks.at(-1); localOut.play(); await settle(); before(); await settle()
is([now(), said], ['KXYZ TRANSITIONING', []], 'begun again, and slow to start')
looks.at(-1)(); await settle()
is([now(), said], ['KXYZ STOPPED', ['no-sound']], 'and with nothing after its own twenty')
// Another of the station's addresses has its turn before it is called a failure.
await open(live); slow.add('one'); localOut.load({ ...live, url: 'one', urls: ['one', 'two'] }); await settle(); looks.at(-1)(); await settle()
is([now(), sounded.at(-1), said], ['KXYZ PLAYING', 'two', []], 'the next address after one that sends nothing')

// The server has forgotten the address of what the room goes back to, which `again` asks for anew: a new one each time, or none
// where the source is `gone`.
let asked = 0; let gone = false
const station = (n = 0) => ({ url: `station-${n}`, title: 'KXYZ', station: 'KXYZ', again: async (turn) => {
  asked += 1
  if (!gone && !turn.gone) await localOut.load({ ...station(asked), turn })
} })
const song = (n = 0) => ({ url: `song-${n}`, title: 'Song', duration: 200, again: async (turn) => { asked += 1; await localOut.load({ ...song(asked), turn }) } })
const forgotten = async (what, press) => { asked = 0; gone = false; await open(what); press(); dead.add(what.url) }
await forgotten(station(), () => localOut.stop()); await localOut.play(); await settle()
is([now(), asked, said], ['KXYZ PLAYING', 1, []], 'Play after Stop')
await forgotten(station(), () => {}); element().fail(); await settle()
is([now(), asked, said], ['KXYZ PLAYING', 1, []], 'a station whose address runs out while it plays')
await forgotten(station(), () => {}); dead.add('station-1'); element().fail(); await settle()
is([now(), asked, said], ['KXYZ STOPPED', 1, ['no-sound']], 'and whose new one fails too')
await localOut.play(); await settle()
is([now(), asked, said], ['KXYZ PLAYING', 2, ['no-sound']], 'Play after it was cut off')
await forgotten(station(), () => localOut.pause()); element().fail(); await settle(); await localOut.play(); await settle()
is([now(), asked, said], ['KXYZ PLAYING', 1, []], 'Play after Pause')
await forgotten(song(), () => { localOut.seek(80); localOut.pause() }); element().fail(); await settle(); await localOut.play(); await wait(1000)
is([now(), asked, element().currentTime], ['Song PLAYING', 1, 80], 'a paused song goes on from where it was')
await forgotten(station(), () => localOut.stop()); dead.clear(); await localOut.play(); await settle()
is([now(), asked, sounded.at(-1)], ['KXYZ PLAYING', 0, 'station-0'], 'an address that still works is gone back to')
await forgotten(station(), () => localOut.stop()); gone = true; await localOut.play(); await settle()
is([localOut.state.state, asked], ['STOPPED', 1], 'a source that is gone too is asked once')
await forgotten({ ...song(), again: async () => { asked += 1 } }, () => localOut.seek(80)); element().fail(); await settle()
is([localOut.state.state, asked, localOut.state.position], ['STOPPED', 1, 80], 'nor does a song say it plays when its source is gone')
await forgotten(station(), () => localOut.stop()); { const play = localOut.play(); localOut.stop(); await play }; await settle()
is(localOut.state.state, 'STOPPED', 'Stop pressed before the new address has come')

// A song whose address runs out while it plays. It goes on by a new one from where it was, or from where it was just sent, which is
// where the room shows it meanwhile, and what comes before that place is not heard.
const lost = async (at = 80) => { await forgotten(song(), () => localOut.seek(at)); element().fail(); await settle() }
await lost()
is([now(), asked, said, localOut.state.position, element().muted], ['Song PLAYING', 1, [], 80, true], 'a song whose address runs out while it plays')
await wait(1000)
is([now(), element().currentTime, element().muted, sounded], ['Song PLAYING', 80, false, ['song-0', 'song-1']], 'which goes on from where it was')
await lost(); element().fail(); await wait(1000)
is([now(), asked, element().currentTime], ['Song PLAYING', 1, 80], 'and is lost once more before it is back there')
await forgotten(song(), () => localOut.seek(80)); element().fail(); await settle(); localOut.seek(120); await wait(1000)
is([now(), element().currentTime, localOut.state.position], ['Song PLAYING', 120, 120], 'moved within before it is back there')
// Its new address is no better: that is told, once. The place is kept, for Play to go on from.
await forgotten(song(), () => localOut.seek(80)); dead.add('song-1'); element().fail(); await settle()
is([now(), asked, said, localOut.state.position], ['Song STOPPED', 1, ['no-sound'], 80], 'a new address that fails too')
dead.clear(); await localOut.play(); await wait(1000)
is([now(), element().currentTime], ['Song PLAYING', 80], 'and Play after it')
// An address that still works is kept, and a connection that gives out now and then does not send a long song back to its start.
await open(song()); asked = 0
for (const at of [40, 80, 120]) { localOut.seek(at - 11); element().currentTime = at; await wait(300); element().fail(); await wait(1000); is([asked, element().currentTime], [0, at], `lost at ${at}`); element().currentTime = at + 12; await wait(300) }
is([now(), said], ['Song PLAYING', []], 'lost three times in one song')
// A station that a browser reads a length for has no place to go back to: it is heard from the first.
const some = (n = 0) => ({ url: `some-${n}`, title: 'KXYZ', station: 'KXYZ', again: async (turn) => { asked += 1; await localOut.load({ ...some(asked), turn }) } })
await forgotten(some(), () => { element().currentTime = 4 }); await wait(300); element().fail(); await settle()
is([now(), asked, said, localOut.state.position, element().muted], ['KXYZ PLAYING', 1, [], 0, false], 'a station with a length of a few seconds')
// One that greets the listener and then sends nothing is not begun over and over.
const greeted = (n = 0) => ({ url: `hello-${n}`, urls: [`hello-${n}`, 'dead'], title: 'KXYZ', station: 'KXYZ', again: async (turn) => { asked += 1; await localOut.load({ ...greeted(asked), turn }) } })
asked = 0; await open(greeted()); dead.add('dead')
for (let i = 0; i < 8; i += 1) { if (element().held.startsWith('hello') && !element().paused) element().end(); await settle() }
is([now(), asked, said, sounded], ['KXYZ STOPPED', 1, ['no-sound'], ['hello-0', 'hello-0', 'hello-1']], 'a greeting with no station after it')
// A station's song cannot be had again: the station goes on with another, from its start.
const mix = (n = 0) => ({ url: `mix-${n}`, title: `Mix ${n}`, station: 'Mix', duration: 200, again: async (turn) => { asked += 1; await localOut.load({ ...mix(asked), turn }) } })
await forgotten(mix(), () => localOut.seek(80)); element().fail(); await wait(1000)
is([now(), asked, said, element().currentTime, element().muted], ['Mix 1 PLAYING', 1, [], 0, false], "a station's song whose address runs out")

// Sonora is away, and is asked for the new address once it is back.
const cutOff = async () => { await forgotten(song(), () => localOut.seek(80)); away = true; element().fail(); await wait(30) }
await cutOff()
is([now(), asked, said, localOut.state.position], ['Song TRANSITIONING', 0, [], 80], 'a song that is lost while Sonora is away')
away = false; await wait(1000)
is([now(), asked, said, element().currentTime], ['Song PLAYING', 1, [], 80], 'and goes on once it is back')
await cutOff(); localOut.pause(); away = false; await wait(1000)
is([now(), asked, localOut.state.position], ['Song PAUSED_PLAYBACK', 1, 80], 'paused meanwhile')
await localOut.play(); await wait(1000)
is([now(), element().currentTime], ['Song PLAYING', 80], 'and Play after it, from the same place')
await cutOff(); localOut.seek(150); away = false; await wait(1000)
is([now(), element().currentTime], ['Song PLAYING', 150], 'moved within meanwhile')
await cutOff(); localOut.stop(); away = false; await wait(50)
is([now(), asked], ['Song STOPPED', 0], 'stopped meanwhile')
// It is not waited for without end, and Play takes the song up where it was all the same.
const clock = performance.now.bind(performance); let on = 0; performance.now = () => clock() + on
await cutOff(); on += 200000; await wait(50)
is([now(), asked, said, localOut.state.position], ['Song STOPPED', 0, ['no-sound'], 80], 'Sonora does not come back')
away = false; await localOut.play(); await wait(1000)
is([now(), asked, element().currentTime], ['Song PLAYING', 1, 80], 'and Play once it has')

// The next song of a station whose session is gone comes from the station begun afresh, and so does the one after it.
const served = []
const songs = (from, n) => ({ url: `${from}${n}`, title: `${from}${n}`, station: 'Mix', next: async () => {
  served.push(from)
  return from === 'a' ? songs('b', 1) : songs('b', n + 1)
} })
await open(songs('a', 1)); element().end(); await settle(); element().end(); await settle()
is([now(), served], ['b2 PLAYING', ['a', 'b']], 'a station begun afresh goes on by its own session')

// A list the server has forgotten is handed back once, and Next, a pick, and Play go on in it.
const rows = [0, 1, 2, 3, 4].map((n) => ({ uri: `s${n}`, title: `Song ${n}` }))
let sessions = 1; let held = 'S1'; let handed = 0; let willTake = true
const jump = (mine) => async (n) => (held === mine ? { url: `${mine}-${n}`, title: `Song ${n}`, duration: 200, queueIndex: n } : null)
onForgotten(async () => {
  handed += 1
  if (!willTake) return false
  sessions += 1; held = `S${sessions}`
  localOut.adopt({ session: held, queue: rows, queueIndex: localOut.state.queueIndex, playing: localOut.state.inList, next: async () => null, jump: jump(held) })
  return true
})
const begin = async (at = 0) => { willTake = true; handed = 0; held = `S${sessions}`; await open({ ...await jump(held)(at), queue: rows, session: held, next: async () => null, jump: jump(held) }) }
await begin(); held = 'none'; localOut.next(); await settle()
is([now(), handed, localOut.state.session], ['Song 1 PLAYING', 1, held], 'Next in a list the server forgot')
localOut.next(); await settle()
is([now(), handed], ['Song 2 PLAYING', 1], 'and the one after it, in the list it was given')
await begin(2); held = 'none'; element().end(); await settle()
is([now(), handed], ['Song 3 PLAYING', 1], 'the end of a song in such a list')
await begin(1); localOut.stop(); dead.add(`S${sessions}-1`); held = 'none'; await localOut.play(); await settle()
is([now(), handed, said], ['Song 1 PLAYING', 1, []], 'Play after Stop in such a list, its address gone as well')
await begin(1); localOut.seek(80); dead.add(`S${sessions}-1`); held = 'none'; element().fail(); await wait(1000)
is([now(), handed, said, element().currentTime], ['Song 1 PLAYING', 1, [], 80], 'a song of such a list whose address runs out while it plays')
await begin(1); held = 'none'; willTake = false; said.length = 0; localOut.jump(3); await settle()
is([now(), handed, said], ['Song 1 PLAYING', 1, ['no-sound']], 'a list that is not taken back: told of, and the song playing plays on')

localOut.stop()
console.log(failures ? `${failures} failed` : 'localOutLost: ok')
process.exit(failures ? 1 : 0)
