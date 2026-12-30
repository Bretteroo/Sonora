// The page-only room when its sound is lost. A dropped connection leaves a paused room silent, Play brings any room back, and a
// stream that sends nothing at all does not leave the reader waiting for ever. What the server held for the page is gone too once
// Sonora restarts, and after some hours: Play finds a new address for what it goes back to, a station goes on with a new song, and
// a list is handed back as the page shows it.
class Audio {
  constructor() { Object.assign(this, { on: {}, paused: true, ended: false, error: null, currentTime: 0, duration: 200, readyState: 4, plays: 0, held: '' }) }
  get src() { return this.held }
  set src(url) { this.held = url; this.ended = false; this.paused = true; this.error = null; this.currentTime = 0 }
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
  fail() { this.error = { code: 4 }; this.fire('error') }
  pause() { if (this.paused) return; this.paused = true; this.fire('pause') }
  end() { this.currentTime = this.duration; this.paused = true; this.ended = true; this.fire('pause'); this.fire('ended') }
  load() {} remove() {} removeAttribute(name) { if (name === 'src') { this.held = ''; this.paused = true; this.error = null } } setAttribute() {} getAttribute(name) { return name === 'src' ? this.held : null } canPlayType() { return '' }
}
const elements = []; const sounded = []; const dead = new Set(); const slow = new Set()
// The look the page takes at a stream twenty seconds after it was begun, kept to be taken when the check says.
const looks = []; const soon = globalThis.setTimeout
globalThis.setTimeout = (fn, ms, ...rest) => (ms >= 20000 ? looks.push(fn) : soon(fn, ms, ...rest))
globalThis.document = { createElement: () => { elements.push(new Audio()); return elements.at(-1) }, querySelector: () => null, body: { appendChild() {} } }
globalThis.fetch = () => Promise.reject(new Error('no network here'))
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

const open = async (what) => { localOut.stop(); dead.clear(); slow.clear(); sounded.length = 0; said.length = 0; await localOut.load(what); await settle() }
const live = { url: 'live', title: 'KXYZ', station: 'KXYZ' }

// Cut off while it plays, which is told. Play brings it back once the connection is.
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
await forgotten(station(), () => {}); element().fail(); await settle(); await localOut.play(); await settle()
is([now(), asked, said], ['KXYZ PLAYING', 1, ['no-sound']], 'Play after it was cut off')
await forgotten(station(), () => localOut.pause()); element().fail(); await settle(); await localOut.play(); await settle()
is([now(), asked, said], ['KXYZ PLAYING', 1, []], 'Play after Pause')
await forgotten(song(), () => { localOut.seek(80); localOut.pause() }); element().fail(); await settle(); await localOut.play(); await wait(1000)
is([now(), asked, element().currentTime], ['Song PLAYING', 1, 80], 'a paused song goes on from where it was')
await forgotten(station(), () => localOut.stop()); dead.clear(); await localOut.play(); await settle()
is([now(), asked, sounded.at(-1)], ['KXYZ PLAYING', 0, 'station-0'], 'an address that still works is gone back to')
await forgotten(station(), () => localOut.stop()); gone = true; await localOut.play(); await settle()
is([localOut.state.state, asked], ['STOPPED', 1], 'a source that is gone too is asked once')
await forgotten(station(), () => localOut.stop()); { const play = localOut.play(); localOut.stop(); await play }; await settle()
is(localOut.state.state, 'STOPPED', 'Stop pressed before the new address has come')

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
await begin(1); held = 'none'; willTake = false; said.length = 0; localOut.jump(3); await settle()
is([now(), handed, said], ['Song 1 PLAYING', 1, ['no-sound']], 'a list that is not taken back: told of, and the song playing plays on')

localOut.stop()
console.log(failures ? `${failures} failed` : 'localOutLost: ok')
process.exit(failures ? 1 : 0)
