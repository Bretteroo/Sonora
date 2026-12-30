// The page-only room when its connection is lost: a paused room stays silent, Play brings any room back, and a stream that sends
// nothing at all does not leave the reader waiting for ever.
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
const { localOut, onUnplayed } = await import('./localOut.js')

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

localOut.stop()
console.log(failures ? `${failures} failed` : 'localOutLost: ok')
process.exit(failures ? 1 : 0)
