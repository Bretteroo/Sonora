// What the page-only room says of a stream it could not play: by name, once, and only where nothing
// else follows it by itself.
class Audio {
  constructor() { Object.assign(this, { on: {}, paused: true, ended: false, error: null, currentTime: 0, duration: NaN, readyState: 0, held: '' }) }
  get src() { return this.held }
  set src(url) { this.held = url; this.error = null; this.paused = true; this.refuse?.({ name: 'AbortError' }); this.refuse = null }
  addEventListener(name, fn) { (this.on[name] ||= []).push(fn) }
  fire(name) { for (const fn of this.on[name] || []) fn() }
  play() {
    this.paused = false
    if (refused) return Promise.reject(Object.assign(new Error('no click'), { name: 'NotAllowedError' }))
    if (!bad.has(this.held)) { this.fire('playing'); return Promise.resolve() }
    // The element says it failed first, then its play() does; `early` is the other way about.
    return new Promise((_, no) => {
      this.refuse = no
      setTimeout(() => {
        if (this.refuse !== no) return
        this.refuse = null
        const fail = () => { this.error = { code: 4 }; this.fire('error') }
        if (!early) fail()
        no({ name: 'NotSupportedError' })
        if (early) setTimeout(fail, 0)
      }, 0)
    })
  }
  pause() { this.paused = true }
  load() {} remove() {} removeAttribute(name) { if (name === 'src') this.held = '' } setAttribute() {} getAttribute(name) { return name === 'src' ? this.held : null } canPlayType() { return '' }
}
let bad = new Set()
let refused = false
let early = false
globalThis.document = { createElement: () => new Audio(), querySelector: () => null, body: { appendChild() {} } }
globalThis.fetch = () => Promise.reject(new Error('no network here'))
const { localOut, onUnplayed } = await import('./localOut.js')
const said = []
onUnplayed((song, going) => said.push(`${song.title}, ${song.reason}, ${song.service}${going ? ', going on' : ''}`))

let failures = 0
const is = (got, want, what) => {
  const [a, b] = [JSON.stringify(got), JSON.stringify(want)]
  if (a !== b) { failures += 1; console.log(`FAIL ${what}: got ${a}, want ${b}`) }
}
const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 0)) }
const plays = async (more, cannot) => {
  localOut.stop(); said.length = 0; bad = new Set(cannot)
  await localOut.load({ title: 'A Station', service: 'Radio', ...more }); await settle()
  return `${localOut.state.state} ${localOut.state.error}`
}

for (early of [false, true]) {
  const how = early ? ', its play() first' : ''
  is(await plays({ url: 'a' }, ['a']), 'STOPPED playback', `a stream that will not play${how}`)
  is(said, ['A Station, no-sound, Radio'], `is told of once${how}`)
  await localOut.play(); await settle()
  is(said.length, 2, `and again when Play is pressed again${how}`)

  is(await plays({ url: 'a', urls: ['a', 'b'] }, ['a']), 'PLAYING ', `the second of a station's streams plays${how}`)
  is(said, [], `with nothing said of the first${how}`)
  is(await plays({ url: 'a', urls: ['a', 'b'] }, ['a', 'b']), 'STOPPED playback', `neither of them plays${how}`)
  is(said, ['A Station, no-sound, Radio'], `and that is told of once${how}`)

  // After a reload, a song put back whose address has run out: the station goes on without it.
  await plays({ url: 'c' }, ['old'])
  await localOut.retake({ url: 'old', title: 'A Song' }); await settle()
  is([localOut.state.error, said], ['playback', []], `a song put back that will not play is passed over in silence${how}`)
}

refused = true
is(await plays({ url: 'a' }, []), 'STOPPED blocked', 'a browser that wants a click first')
is(said, [], 'has not failed to play it')

console.log(failures ? `${failures} failed` : 'localOutFailed: all passed')
process.exit(failures ? 1 : 0)
