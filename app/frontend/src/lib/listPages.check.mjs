// node frontend/src/lib/listPages.check.mjs
import { browsePages, browseServicePages } from './api.js'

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

if (bad) { console.log(`\n${bad} failed`); process.exit(1) }
