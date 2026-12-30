// What a service is told of the listening to its station (playReports.js): when each report is due,
// and how long a song is said to have been heard.
const { followPlays } = await import('./playReports.js')

let failures = 0
const is = (got, want, what) => {
  const [a, b] = [JSON.stringify(got), JSON.stringify(want)]
  if (a !== b) { failures += 1; console.log(`FAIL ${what}: got ${a}, want ${b}`) }
}
let t = 0
let told = []
let tell = null
const page = { on: {}, addEventListener(name, fn) { this.on[name] = fn }, removeEventListener() {} }
const stop = followPlays({ subscribe(fn) { tell = fn; return () => {} } }, { post: (session, body) => told.push({ session, ...body }), now: () => t, page })
const rules = { session: 'S', first: null, every: null, presses: false }
let room = {}
// The room tells of itself once a second while it plays, and whenever something changes.
const now = (change) => { room = { ...room, ...change }; tell(room) }
const play = (seconds) => { for (let i = 0; i < seconds; i += 1) { t += 1000; now({ position: room.position + 1 }) } }
const song = (n, more = {}) => ({ url: `u${n}`, state: 'PLAYING', position: 0, offset: 0, positionAt: null, program: { ...rules, item: `i${n}`, ...more } })
const brief = () => told.splice(0).map((r) => `${r.kind} ${r.item} at ${r.position} heard ${r.played}${r.start ? ` from ${r.start}` : ''}${r.skipped ? ' skipped' : ''}`)

now(song(1)); play(30); now(song(2))
is(brief(), ['final i1 at 30000 heard 30000'], 'a service that wants nothing more hears of a song once, when it is over')
play(3); now({ ...song(3), program: { ...rules, item: 'i3', came: 'skip' } })
is(brief(), ['final i2 at 3000 heard 3000 skipped'], 'and that it was left for the next')
t += 600; now(song(4))
is(brief(), [], 'one heard for under a second is not told of')

now(song(5, { first: 0 }))
is(brief(), ['update i5 at 0 heard 0'], 'a song is told of as it starts, where that is wanted')
now(song(6, { first: 500, every: 20000 })); play(65)
is(brief(), ['update i6 at 1000 heard 1000', 'update i6 at 21000 heard 21000', 'update i6 at 41000 heard 41000', 'update i6 at 61000 heard 61000'],
   'and every so often from then on, a second being the least that counts')
now(song(7, { every: 3000 })); told = []; play(25)
is(brief(), ['update i7 at 3000 heard 3000', 'update i7 at 13000 heard 13000', 'update i7 at 23000 heard 23000'], 'though not more than every ten')

now(song(8)); told = []; play(10); now({ state: 'PAUSED_PLAYBACK' }); t += 60000; now({ state: 'PLAYING' }); play(5)
is(brief(), [], 'a pause is not told of to a service that has not asked')
const id = () => told.at(-1)?.playing
now({ state: 'STOPPED' })
is([told[0].since, brief()], [75000, ['final i8 at 15000 heard 15000 from 10000']], 'and is no part of what was heard')
now(song(9, { presses: true })); play(4); now({ state: 'PAUSED_PLAYBACK' }); const first = id(); t += 2000; now({ state: 'PLAYING' }); play(1)
is([first === id(), brief()], [true, ['pause i9 at 4000 heard 4000', 'play i9 at 4000 heard 4000 from 4000']], 'one that has hears of both, as of one playing')
now({ state: 'STOPPED' }); const [over] = told.splice(0); now({ state: 'PLAYING', position: 0 }); play(2); now({ state: 'STOPPED' })
is([over.playing === id(), brief()], [false, ['final i9 at 2000 heard 2000']], 'played again after a stop it is another')

now({ ...song(1), state: 'TRANSITIONING' }); t += 5000; now({ state: 'PLAYING' }); play(2); now({ state: 'TRANSITIONING' }); t += 3000; now({ state: 'PLAYING' }); play(2); now(song(2))
is(brief(), ['final i1 at 4000 heard 4000 from 2000'], 'waiting for the sound is not hearing it')
now({ ...song(3), offset: 20, position: 20 }); play(5); page.on.pagehide()
is(brief(), ['final i3 at 5000 heard 5000'], 'a further piece of a song is told of from its own start, and a page that goes says so')
now({ url: 'x', state: 'PLAYING', position: 0, program: null }); play(40); now(song(4)); stop()
is(brief(), [], 'nothing else played here is told of to anybody')

console.log(failures ? `playReports: ${failures} FAILED` : 'playReports: ok')
process.exit(failures ? 1 : 0)
