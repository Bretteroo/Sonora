// node frontend/src/lib/listPages.check.mjs
import { browsePages, browseServicePages, changeList, followPages } from './api.js'

let bad = 0
const is = (got, want, why) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) { bad++; console.log(`FAIL  ${why}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`) }
  else console.log(`ok    ${why}`)
}

// A list on the other end: `songs`, answered a page at a time as the backend does.
let songs = []
let asked = 0
let deaf = false     // a service that answers its first page whatever is asked
globalThis.fetch = async (url) => {
  asked += 1
  const q = new URL(url, 'http://sonora').searchParams
  const start = deaf ? 0 : Number(q.get('start') ?? q.get('index') ?? 0)
  const items = songs.slice(start, start + Number(q.get('count'))).map((n) => ({ id: `song${n}`, title: `Song ${n}` }))
  const body = JSON.stringify({ items, total: songs.length })
  return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })
}
const all = async (pager) => {
  const rows = []
  for (let page = await pager.next(); page; page = await pager.next()) rows.push(...page.items)
  return rows.map((row) => Number(row.id.slice(4)))
}
const count = (n, from = 1) => Array.from({ length: n }, (_, i) => from + i)

songs = [...count(149), 5, ...count(100, 150)]
is(await all(browsePages('SQ:1', { zone: 'A' })), songs, 'a song met on an earlier page keeps its place in a playlist')
is(await all(browseServicePages(7, { zone: 'A' })), songs, 'and in a service\'s list')

songs = [...count(100), ...count(100), ...count(30)]
is(await all(browsePages('SQ:1', { zone: 'A' })), songs, 'a playlist gone through twice over is shown to its end')

songs = count(250)
const pager = browsePages('SQ:1', { zone: 'A' })
pager.restart(200)
await pager.next()
const above = await pager.previous()
is([above.offset, above.items.length, pager.top], [100, 100, 100], 'the page above a jump comes whole')

deaf = true
asked = 0
is((await all(browseServicePages(7, { zone: 'A' }))).length, 100, 'a service that answers its first page again is shown it once')
is(asked, 2, 'and is asked no further')

deaf = false

// --- a list on show: read as it is scrolled, changed, and read again -----------------------------

const soon = () => new Promise((done) => setTimeout(done, 2))
// A theme's list of the playlist: the rows it has, and each time they were replaced, how many came.
const show = (page, stamp) => {
  const its = { rows: [], came: [], failed: 0 }
  its.list = followPages(browsePages('SQ:1', { zone: 'A' }), (part, first) => {
    const got = part.items.map((row) => Number(row.id.slice(4)))
    if (first) { its.rows = got; its.came.push(got.length) } else its.rows = [...its.rows, ...got]
    its.from = first ? part.offset || 0 : its.from
  }, () => { its.failed += 1 }, { remember: page, stamp })
  return its
}
const read = async (its, pages) => { await soon(); for (let i = 1; i < pages; i += 1) { its.list.more(); await soon() } }
// The speaker, which makes a change when `answer` is called.
const speaker = () => {
  const sent = []
  const send = (what) => () => new Promise((done) => {
    sent.push(what)
    speaker.answer = async (ok = true) => {
      if (ok) { const [song] = songs.splice(what.index - 1, 1); if (what.to) songs.splice(what.to - 1, 0, song) }
      done(ok ? { ok } : null)
      await soon()
    }
  })
  return { sent, change: (what) => changeList('A', 'SQ:1', what, send(what)) }
}
const near = (rows, song) => rows.slice(rows.indexOf(song) - 1, rows.indexOf(song) + 2)

{
  songs = count(1000)
  const page = {}
  let its = show(page, '1')
  await read(its, 3)
  is([its.rows.length, its.came], [300, [100]], 'a list is read a page at a time')
  its.list.stop()
  its = show(page, '2')
  await soon()
  is([its.rows.length, its.came], [300, [300]], 'read again while on show, it comes as far as it had been read, in one piece')
  its.list.more()
  await soon()
  is(its.rows.length, 400, 'and goes on from there')
  its.list.stop()
  await soon()
  its = show(page, '3')
  await soon()
  is(its.came, [100], 'a page come back to later starts with its first')
  its.list.stop()
}

{
  songs = count(1000)
  const page = {}
  const { sent, change } = speaker()
  let its = show(page, '1')
  await read(its, 6)
  change({ index: 510 })
  is(near(its.rows, 511), [509, 511, 512], 'a song taken out is gone at once')
  change({ index: 510 })
  change({ index: 510, to: 508 })
  is(its.rows.slice(505, 511), [506, 507, 512, 508, 509, 513], 'and the next two count from what is showing')
  await soon()
  is(sent, [{ index: 510 }], 'the speaker is asked for one at a time')
  await speaker.answer()
  its.list.stop()
  its = show(page, '2')
  await soon()
  is([its.came, sent.length], [[], 2], 'the list is not read again while changes are waiting')
  await speaker.answer()
  await speaker.answer()
  is(sent, [{ index: 510 }, { index: 510 }, { index: 510, to: 508 }], 'then the others, in order')
  is([its.came, String(its.rows) === String(songs.slice(0, 600))], [[600], true], 'and then it is, and shows what the playlist holds')
  its.list.stop()
}

{
  songs = count(1000)
  const { sent, change } = speaker()
  const its = show({}, '1')
  await read(its, 6)
  const answers = [change({ index: 5 }), change({ index: 5 }), change({ index: 5 })]
  is(near(its.rows, 8), [4, 8, 9], 'three songs taken out one after another')
  await soon()
  await speaker.answer()
  await speaker.answer(false)
  is(await Promise.all(answers), [{ ok: true }, null, null], 'the second is refused, and the third is let go of')
  is(sent.length, 2, 'since its place counted the second as gone')
  await soon()
  is([its.rows.slice(0, 7), its.rows.length], [[1, 2, 3, 4, 6, 7, 8], 600], 'the list is as the speaker has it')
  is(songs.length, 999, 'and no other song was taken out')
  its.list.stop()
}

{
  songs = count(1000)
  const page = {}
  const { sent, change } = speaker()
  let its = show(page, '1')
  await read(its, 3)
  change({ index: 5 })
  await soon()
  songs.splice(4, 1)     // the speaker makes it, and is too slow to say so
  const late = speaker.answer(false)
  await Promise.resolve().then(() => {}).then(() => {}).then(() => {}).then(() => {})
  is([await change({ index: 8 }), sent.length], [null, 1], 'after a failure nothing is changed by places that may be wrong')
  await late
  await soon()
  is([its.rows.slice(3, 6), its.rows.length], [[4, 6, 7], 300], 'the list read again shows what the speaker did')
  change({ index: 5 })
  await soon()
  is([sent.length, its.rows.slice(3, 6)], [2, [4, 7, 8]], 'and then changes are taken again')
  await speaker.answer()
  change({ index: 1 })
  await soon()
  its.list.stop()
  await speaker.answer(false)
  its = show(page, '1')
  await soon()
  change({ index: 1 })
  is(its.rows.slice(0, 2), [2, 3], 'a list left before that is read again when it is come back to')
  await soon()
  await speaker.answer()
  its.list.stop()
}

{
  songs = count(1000)
  const { change } = speaker()
  const its = show({}, '1')
  await read(its, 2)
  its.list.more()
  change({ index: 3 })
  await soon()
  its.list.more()
  await speaker.answer()
  await soon()
  is([its.rows.length, String(its.rows) === String(songs.slice(0, 299))], [299, true], 'a page on its way when a song goes is asked for again by the new places')
  its.list.jumpTo(700)
  its.list.jumpTo(400)
  await soon()
  is([its.rows[0], its.from, its.list.top], [402, 400, 400], 'a jump on the heels of another starts where it says')
  its.list.stop()
}

if (bad) { console.log(`\n${bad} failed`); process.exit(1) }
