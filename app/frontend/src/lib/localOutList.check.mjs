// The page-only room going through a list with songs it cannot play: each is passed over for the
// next in turn, whatever the mode, and the reader is told. A stand-in for the page's audio
// element plays, and a stand-in for the server answers as /api/stream/next, jump, and turn do.
class Audio {
  constructor() { Object.assign(this, { on: {}, paused: true, ended: false, error: null, currentTime: 0, duration: 200, readyState: 4, src: '' }) }
  addEventListener(name, fn) { (this.on[name] ||= []).push(fn) }
  fire(name) { for (const fn of this.on[name] || []) fn() }
  async play() { this.paused = false; this.ended = false; this.currentTime = 0; this.fire('playing') }
  pause() { this.paused = true; this.fire('pause') }
  end() { this.currentTime = this.duration; this.paused = true; this.ended = true; this.fire('pause'); this.fire('ended') }
  load() {} removeAttribute() {} setAttribute() {} canPlayType() { return '' }
}
const elements = []
globalThis.document = { createElement: () => { elements.push(new Audio()); return elements.at(-1) }, querySelector: () => null, body: { appendChild() {} } }
globalThis.fetch = () => Promise.reject(new Error('no network here'))
const { localOut, onUnplayed } = await import('./localOut.js')
const { browserTransport } = await import('./browserRoom.js')

let failures = 0
const is = (got, want, what) => {
  const [a, b] = [JSON.stringify(got), JSON.stringify(want)]
  if (a !== b) { failures += 1; console.log(`FAIL ${what}: got ${a}, want ${b}`) }
}
const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 0)) }

const told = []
onUnplayed((song, going) => told.push(`${song.title}${going ? ', going on' : ', stopping'}`))

// Six songs, `bad` the ones that cannot play here. `asked` is what was asked of the server.
const rows = [0, 1, 2, 3, 4, 5].map((n) => ({ uri: `s${n}`, title: `Song ${n}` }))
let bad = new Set()
let asked = []
let gone = false
let reopened = []
let from = 0
const answer = (turns) => {
  const passed = []
  for (const at of turns) {
    if (bad.has(at)) { passed.push({ title: `Song ${at}`, reason: 'service-refused', service: 'B' }); continue }
    from = at
    return { url: `u${at}`, title: `Song ${at}`, duration: 200, queueIndex: at, passed: passed.length ? passed : null }
  }
  return { url: '', ...(passed[0] || { reason: 'ended' }) }
}
const next = async () => { asked.push('next'); return gone ? null : answer(rows.map((_, i) => i).slice(from + 1)) }
const jump = async (index, after = null) => { asked.push(after ? [index, ...after] : index); return gone ? null : answer([index, ...(after || [])]) }
const begin = async (mode, at, cannot = []) => {
  localOut.stop()
  bad = new Set(cannot); gone = false; from = at
  localOut.setPlayMode(mode)
  await localOut.load({ url: `u${at}`, title: `Song ${at}`, duration: 200, queue: rows, queueIndex: at, session: 'S', next, jump,
                        reopen: async (uri) => { reopened.push(uri); return false } })
  await settle()
  asked = []; told.length = 0; reopened = []
}
const at = () => `${localOut.state.queueIndex} ${localOut.state.state}`
const element = () => elements.at(-1)
const ends = async () => { element().end(); await settle() }

// The list's own order.
await begin('NORMAL', 0, [1, 2])
await ends()
is(at(), '3 PLAYING', 'a song that cannot play is passed over at the end of the one before it')
is(told, ['Song 1, going on'], 'and the reader is told of it')
await begin('NORMAL', 3, [4, 5])
await ends()
is(at(), '3 STOPPED', 'with none left that can, the room stops where it was')
is(told, ['Song 4, stopping'], 'and says why')
await begin('NORMAL', 3, [4, 5])
await localOut.next(); await settle()
is(at(), '3 PLAYING', 'Next with nothing to go to leaves the song playing')
is(told, ['Song 4, stopping'], 'and says why')
await begin('NORMAL', 5)
await ends()
is([at(), told], ['5 STOPPED', []], 'the end of a list is its end, with nothing to explain')

// Shuffled: the turns are the page's own, and none is asked for over and over.
await begin('SHUFFLE_NOREPEAT', 0, [])
const turns = [0]
while (localOut.state.hasNext) { await localOut.next(); await settle(); turns.push(localOut.state.queueIndex) }
is([...turns].sort(), [0, 1, 2, 3, 4, 5], 'a shuffled list plays each song once')
await begin('SHUFFLE_NOREPEAT', 0, [1, 2, 3, 4])
await ends()
is(at(), '5 PLAYING', 'the one song left that can play is found, wherever its turn is')
is(asked.length, 1, 'by asking once')
is(new Set(asked[0]).size, asked[0].length, 'for each song only once')
await begin('SHUFFLE_NOREPEAT', 0, [1, 2, 3, 4, 5])
await ends()
is([at(), told.length, reopened], ['0 STOPPED', 1, []], 'and with none the room stops, saying why, and does not open the list again')

// Next is offered while a song follows, in the list's own order as in a shuffled one, and Previous
// still is on the last song: both keys went dark there, or Next stayed lit and did nothing.
const keys = () => { const tr = browserTransport(localOut.state); return [tr.can_next, tr.can_previous, tr.can_skip] }
for (const mode of ['NORMAL', 'REPEAT_ONE']) {
  await begin(mode, 4)
  is(keys(), [true, true, true], `${mode}: with a song after it, both`)
  await localOut.next(); await settle()
  is([at(), keys()], ['5 PLAYING', [false, true, true]], `${mode}: on the last song, Previous alone`)
}
await begin('REPEAT_ALL', 5)
is(keys(), [true, true, true], 'a repeating list goes round from its last')
await begin('SHUFFLE_NOREPEAT', 0)
while (localOut.state.hasNext) { await localOut.next(); await settle() }
is(keys(), [false, true, true], 'a shuffled list on its last turn, the same')
localOut.stop()
await localOut.load({ url: 'alone', title: 'Alone', queue: null, inList: false, duration: 200 }); await settle()
is(keys(), [false, true, true], 'a song by itself can be taken back to its start')
localOut.stop()
await localOut.load({ url: 'live', title: 'Live', mediaUri: 'x-sonosapi-stream:s1?sid=254', queue: null, inList: false }); await settle()
is(keys(), [false, false, false], 'and a broadcast goes neither way')

// Repeating: round to the start past what cannot play, and to the same song again if it is the only one.
await begin('REPEAT_ALL', 3, [4, 5, 0])
await ends()
is([at(), asked], ['1 PLAYING', [[4, 5, 0, 1, 2, 3]]], 'a repeating list goes round when nothing after the song can play, by asking once')
await begin('REPEAT_ALL', 5, [0])
await ends()
is(at(), '1 PLAYING', 'and past a first song that cannot')
for (const mode of ['REPEAT_ALL', 'SHUFFLE']) {
  await begin(mode, 2, [0, 1, 3, 4, 5])
  await ends()
  is(at(), '2 PLAYING', `${mode}: a list with one song that can play plays it again`)
}

// Stopped (the sleep timer stops the room), a song keeps its length, with nothing loaded to move in; an emptied room has none.
await begin('NORMAL', 3)
localOut.stop(); await settle()
const stopped = browserTransport(localOut.state)
is([stopped.state, stopped.track_duration, stopped.rel_time, stopped.can_seek], ['STOPPED', '0:03:20', '0:00:00', false], 'a stopped song keeps its length')
await localOut.clearQueue()
is(browserTransport(localOut.state).track_duration, '0:00:00', 'and an emptied room has none')

// Previous goes back past one, not into it each time.
await begin('NORMAL', 3, [2, 1])
await localOut.previous(); await settle()
is([at(), asked], ['0 PLAYING', [[2, 1, 0]]], 'Previous goes back past songs that cannot play')

// A song picked by hand: that one or none.
await begin('NORMAL', 0, [2])
await localOut.jump(2); await settle()
is([at(), asked, told, reopened], ['0 PLAYING', [2], [], []], 'a song picked that cannot play leaves the one playing, and no other is tried')
await begin('NORMAL', 0)
gone = true
await localOut.jump(2); await settle()
is(reopened, ['s2'], 'a list the server has let go is opened again at the song picked')

// A crossfade asks early, and the reason there is nothing waits for the song's real end.
await begin('NORMAL', 3, [4, 5])
localOut.setCrossfade(true)
element().currentTime = element().duration - 5
await new Promise((r) => setTimeout(r, 400))
is([at(), asked, told], ['3 PLAYING', [[4, 5]], []], 'nothing to fade into: the song plays on and nothing is said yet')
await ends()
is([at(), told], ['3 STOPPED', ['Song 4, stopping']], 'it is said at the end')
localOut.setCrossfade(false)

if (failures) process.exit(1)
console.log('localOutList: ok')
process.exit(0)
