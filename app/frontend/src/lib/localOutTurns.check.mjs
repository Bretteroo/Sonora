// The page-only room while a song it was asked for is on its way: the last press counts, Next and
// Previous count from that song, and a Pause or a Stop pressed meanwhile holds. The answers of the
// stand-in for the server are held back and let go in any order.
class Audio {
  constructor() { Object.assign(this, { on: {}, paused: true, ended: false, error: null, currentTime: 0, duration: 200, readyState: 4, plays: 0, held: '' }) }
  get src() { return this.held }
  set src(url) { this.held = url; this.ended = false; this.paused = true; this.currentTime = 0 }
  addEventListener(name, fn) { (this.on[name] ||= []).push(fn) }
  fire(name) { for (const fn of this.on[name] || []) fn() }
  async play() { this.paused = false; this.ended = false; this.plays += 1; this.fire('playing') }
  pause() { if (this.paused) return; this.paused = true; this.fire('pause') }
  end() { this.currentTime = this.duration; this.paused = true; this.ended = true; this.fire('pause'); this.fire('ended') }
  load() {} remove() {} removeAttribute(name) { if (name === 'src') { this.held = ''; this.paused = true } } setAttribute() {} getAttribute(name) { return name === 'src' ? this.held : null } canPlayType() { return '' }
}
const elements = []
globalThis.document = { createElement: () => { elements.push(new Audio()); return elements.at(-1) }, querySelector: () => null, body: { appendChild() {} } }
globalThis.fetch = () => Promise.reject(new Error('no network here'))
const { localOut } = await import('./localOut.js')

let failures = 0
const is = (got, want, what) => {
  const [a, b] = [JSON.stringify(got), JSON.stringify(want)]
  if (a !== b) { failures += 1; console.log(`FAIL ${what}: got ${a}, want ${b}`) }
}
const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 0)) }

const rows = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({ uri: `s${n}`, title: `Song ${n}` }))
let asked = []
let bad = new Set()
const song = (n) => ({ url: `u${n}`, title: `Song ${n}`, duration: 200, queueIndex: n })
// Each request waits here until it is let go: `answer(i)` is the i-th one's.
const ask = (what, reply) => new Promise((done) => { asked.push({ what, go: () => done(reply()) }) })
// As the server keeps its place in the list: it goes on from where the list was when asked, and is put on what it answers with.
let place = 0
const jump = (index, after = null) => ask(index, () => {
  const turn = [index, ...(after || [])].find((n) => !bad.has(n))
  if (turn === undefined) return { url: '', title: `Song ${index}`, reason: 'service-refused' }
  place = turn
  return song(turn)
})
const next = () => { const to = place + 1; return ask('next', () => { place = to; return song(to) }) }
// A station hands out its songs one after another.
let served = 20
const station = () => ask('station', () => { served += 1; return song(served) })
const begin = async (mode = 'NORMAL', at = 0) => {
  localOut.stop(); localOut.setPlayMode(mode); bad = new Set(); place = at
  await localOut.load({ ...song(at), queue: rows, queueIndex: at, session: 'S', next, jump })
  await settle(); asked = []
}
const answer = async (i) => { asked[i]?.go(); await settle() }
const at = () => `${localOut.state.queueIndex} ${localOut.state.state}`
const element = () => elements.at(-1)
const ends = async () => { element().end(); await settle() }
const plays = []
localOut.subscribe((s) => { if (s.title !== plays.at(-1)) plays.push(s.title) })

// Two songs picked one after the other: the last pick plays, whichever answer comes last.
for (const order of [[0, 1], [1, 0]]) {
  await begin(); plays.length = 0
  localOut.jump(3); localOut.jump(5)
  await answer(order[0]); await answer(order[1])
  is(at(), '5 PLAYING', `picked 3 then 5, answered ${order}`)
  is(plays.includes('Song 3'), false, `and song 3 is never begun, answered ${order}`)
}

// Next pressed twice goes two songs on, whichever answer comes last, and three times three.
for (const order of [[0, 1], [1, 0]]) {
  await begin()
  localOut.next(); localOut.next()
  await answer(order[0]); await answer(order[1])
  is(at(), '2 PLAYING', `Next twice, answered ${order}`)
}
await begin()
localOut.next(); localOut.next(); localOut.next()
for (let i = 0; i < asked.length; i += 1) await answer(i)
is(at(), '3 PLAYING', 'Next three times')
await begin('SHUFFLE_NOREPEAT')
localOut.next(); localOut.next()
await answer(1); await answer(0)
const first = localOut.state.queueIndex
is(first > 0, true, 'a shuffled list goes two turns on')
const turns = [first]
while (localOut.state.hasNext) { asked = []; localOut.next(); await answer(0); turns.push(localOut.state.queueIndex) }
is(turns.length, rows.length - 2, 'which leaves the rest of its turns')

// Next and Previous count from the song on its way.
await begin()
localOut.jump(5); localOut.next()
await answer(1); await answer(0)
is(at(), '6 PLAYING', 'Next after picking 5 is 6')
await begin()
localOut.jump(5); localOut.previous()
await answer(1); await answer(0)
is(at(), '4 PLAYING', 'Previous after picking 5 is 4')
await begin('NORMAL', 5)
localOut.next(); localOut.next()
is(localOut.state.hasNext, false, 'Next is not offered past the last song while it is on its way')

// Pause pressed while a song is on its way holds it; Play lets it go again.
for (const [what, press] of [['picked', () => localOut.jump(3)], ['gone on to', () => localOut.next()]]) {
  await begin()
  press(); localOut.pause()
  is(localOut.state.state, 'PAUSED_PLAYBACK', `${what}: Pause is answered at once`)
  await answer(0)
  is([localOut.state.title, localOut.state.state, element().paused], [what === 'picked' ? 'Song 3' : 'Song 1', 'PAUSED_PLAYBACK', true], `${what}: the song comes in paused`)
  await localOut.play(); await settle()
  is([localOut.state.state, element().paused], ['PLAYING', false], `${what}: and Play plays it`)
  await begin()
  press(); localOut.pause(); localOut.play()
  await answer(0)
  is([localOut.state.title, localOut.state.state], [what === 'picked' ? 'Song 3' : 'Song 1', 'PLAYING'], `${what}: Pause and then Play again`)
}
await begin()
element().end(); localOut.pause()
await answer(0)
is([localOut.state.title, localOut.state.state], ['Song 1', 'PAUSED_PLAYBACK'], 'Pause as a song ends holds the one after it')

// Stop, too: nothing begins, and the room is where it was.
await begin()
localOut.jump(3); localOut.stop()
await answer(0)
is([localOut.state.title, localOut.state.state], ['Song 0', 'STOPPED'], 'Stop lets go of the song on its way')
await localOut.play(); await settle(); asked = []
localOut.next(); await answer(0)
is(at(), '1 PLAYING', 'and Next then counts from the song it stopped on')

// The song playing may end before the one picked is here: that is waited for.
await begin()
localOut.jump(5); element().end(); await settle()
is(asked.length, 1, 'the end of a song asks for nothing while one is on its way')
await answer(0)
is(at(), '5 PLAYING', 'and the song picked plays')

// Something new asked for lets go of a song on its way, and is let go of by one picked after it.
await begin()
localOut.jump(3)
await localOut.load({ url: 'album', title: 'Album', duration: 100, queue: rows, queueIndex: 0, session: 'T', next, jump }); await settle()
await answer(0)
is([localOut.state.title, localOut.state.state], ['Album', 'PLAYING'], 'a new album is not replaced by a song picked before it')

// One that cannot be had leaves what plays, and what is asked for next counts from there.
await begin()
bad = new Set([3])
localOut.jump(3); await answer(0)
is(at(), '0 PLAYING', 'a song that cannot be had leaves the one playing')
localOut.next(); await answer(1)
is(at(), '1 PLAYING', 'and Next counts from it')

// A station has no places: each press of Next is one of its songs on, in turn.
await begin()
localOut.stop()
await localOut.load({ url: 'station', title: 'Station song', duration: 100, inList: false, next: station }); await settle(); asked = []
localOut.next(); localOut.next()
await answer(0); await answer(1)
is([localOut.state.title, asked.length], ['Song 22', 2], 'a station goes two songs on')

// One left on a station or in a book: Next twice plays it.
await begin(); localOut.stop()
let left = 1
await localOut.load({ url: 'book', title: 'Chapter 1', duration: 100, inList: false,
                      next: () => ask('book', () => (left-- > 0 ? { url: 'c2', title: 'Chapter 2', duration: 100 } : { url: '', reason: 'ended' })) }); await settle(); asked = []
localOut.next(); localOut.next()
await answer(0); await answer(1)
is([localOut.state.title, localOut.state.state], ['Chapter 2', 'PLAYING'], 'the last of a book is not passed over for nothing')

// Paused while a song that cannot be had is asked for, the one playing is paused.
await begin(); bad = new Set([3])
localOut.jump(3); localOut.pause(); await answer(0)
is([localOut.state.title, localOut.state.state], ['Song 0', 'PAUSED_PLAYBACK'], 'Pause holds the song playing where the one picked cannot be had')

// A song picked that cannot be had, with the one before it ended meanwhile: the list goes on from that one.
await begin(); bad = new Set([5])
localOut.jump(5); element().end(); await settle(); await answer(0); await answer(1)
is(at(), '1 PLAYING', 'and the list goes on where the song that was playing left it')

// Something asked for by way of `asking`: the last asked for is the one that counts, and Pause holds it.
await begin()
const older = localOut.asking(); const newer = localOut.asking()
is([older.gone, newer.gone], [true, false], 'of two albums asked for, the second')
await localOut.load({ url: 'old', title: 'Old', duration: 9, queue: null, inList: false, turn: older }); await settle()
is(localOut.state.title, 'Song 0', 'the first one\'s answer is let go of')
localOut.pause()
await localOut.load({ url: 'new', title: 'New', duration: 9, queue: null, inList: false, turn: newer }); await settle()
is([localOut.state.title, localOut.state.state, element().paused], ['New', 'PAUSED_PLAYBACK', true], 'and the second comes in paused')
await begin()
const refused = localOut.asking(); localOut.cameToNothing(refused)
is(at(), '0 PLAYING', 'one that came to nothing leaves the room as it was')
await begin()
const late = localOut.asking(); localOut.jump(4); await answer(0)
await localOut.load({ url: 'late', title: 'Late', duration: 9, queue: null, inList: false, turn: late }); await settle()
is(at(), '4 PLAYING', 'a song picked since an album was asked for stands')

// A crossfade asks early for the next song. A press counts from the song playing, and Pause holds that one.
const nearEnd = async () => { element().currentTime = element().duration - 5; await new Promise((r) => setTimeout(r, 400)) }
localOut.setCrossfade(true)
await begin(); await nearEnd()
is([asked.length, at()], [1, '0 PLAYING'], 'the next song is asked for early, and the room says nothing of it')
localOut.pause(); await answer(0)
is([localOut.state.title, localOut.state.state], ['Song 0', 'PAUSED_PLAYBACK'], 'Pause then holds the song playing')
await localOut.play(); await settle(); await ends()
is(asked.length, 2, 'which goes on to the next at its end'); await answer(1)
is(at(), '1 PLAYING', 'as it would have')
await begin(); await nearEnd()
localOut.next(); await answer(0); await answer(1)
is(at(), '1 PLAYING', 'Next while the next song is asked for early goes to that song and not past it')
await begin(); await nearEnd(); await ends()
is(asked.length, 1, 'a song that ends before the next has come waits for it'); await answer(0)
is(at(), '1 PLAYING', 'and it follows')
// What moves the reader within the song, or pauses it, lets go of the next one, and the song crosses into it when its end comes
// round again.
for (const [what, press, place] of [['Previous', () => localOut.previous(), 0], ['a jump back', () => localOut.seek(60), 60], ['Pause', () => localOut.pause(), 195]]) {
  await begin(); await nearEnd(); press(); await answer(0)
  is([localOut.state.queueIndex, element().currentTime], [0, place], `${what} while the next song is asked for early`)
  if (what === 'Pause') await localOut.play()
  await nearEnd(); is(asked.length, 2, `${what}: it is asked for again when the end comes round`)
  await answer(1); is(at(), '1 PLAYING', `${what}: and the song crosses into it`)
}
localOut.setCrossfade(false)

// Paused before it was heard: the browser gives up the play it was asked for, which is no failure.
await begin(); localOut.jump(2)
const real = Audio.prototype.play
Audio.prototype.play = function () { this.paused = false; return new Promise((_, no) => { this.drop = () => no(Object.assign(new Error('interrupted'), { name: 'AbortError' })) }) }
await answer(0); localOut.pause(); element().drop(); await settle()
Audio.prototype.play = real
is([localOut.state.state, localOut.state.error], ['PAUSED_PLAYBACK', ''], 'Pause before a song is heard is a pause and no error')

// After a reload the list is handed back to the server first. A song picked meanwhile is the one that plays.
const restored = async () => {
  await localOut.clearQueue(); await settle(); asked = []; place = 0; bad = new Set(); localOut.setPlayMode('NORMAL')
  localOut.restore({ title: 'Song 1', queue: rows, queueIndex: 1, inList: true, duration: 200, mediaUri: 'm' }, async (_uri, index, turn) => {
    await ask('hand back', () => true)
    localOut.adopt({ session: 'R', queue: rows, queueIndex: 1, next, jump })
    await localOut.jump(index ?? 1, turn)
    return Boolean(localOut.state.url)
  })
}
const letAll = async () => { for (let i = 0; i < 6; i += 1) { await settle(); await answer(i) } }
await restored(); localOut.play(); await letAll()
is(at(), '1 PLAYING', 'Play starts the song a reload brought back')
await restored(); localOut.jump(3); await letAll()
is(at(), '3 PLAYING', 'a song picked in the list is where it starts')
await restored(); localOut.jump(3); localOut.jump(6); await letAll()
is(at(), '6 PLAYING', 'and a second one picked before it has')
await restored(); localOut.play(); localOut.pause(); await letAll()
is([localOut.state.title, localOut.state.state], ['Song 1', 'PAUSED_PLAYBACK'], 'Pause while it is starting')
await restored(); localOut.play(); localOut.stop(); await letAll()
is([localOut.state.state, element()?.plays > 0 && !element().paused], ['STOPPED', false], 'and Stop')
await restored(); localOut.play(); localOut.next(); await letAll()
is(at(), '2 PLAYING', 'and Next counts from the song it is starting')

if (failures) process.exit(1)
console.log('localOutTurns: ok')
process.exit(0)
