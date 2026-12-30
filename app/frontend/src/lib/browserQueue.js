// The browser room's queue, between the page's player and api.queue.
//
// It is a module of its own, importing nothing, because the two cannot reach
// each other directly: localOut imports api, and api imports browserSleep,
// which imports localOut. Kept in api.js, the hand-off was registered by
// localOut and then reset by api.js's own initializer, which ran after it in
// that cycle, so the queue panes saw an empty queue.

let read = () => ({ items: [], total: 0 })

/** localOut names what it holds: an album or playlist's tracks, or nothing. */
export function setBrowserQueue(next) { read = next }

/** The speaker the room's list was browsed through, whose household keeps it when it is saved. */
export function listZone(rows, zone = '') { return (Array.isArray(rows) && rows[0]?.from_zone) || zone || '' }

/** What api.queue answers for the browser room. */
export function browserQueue(start = 0, count = 200) { return read(start, count) }

// An address a speaker plays, as against a service's own id for a song.
const ADDRESS = /^(?:x-|https?:|aac:|hls-radio:|file:)/i

/**
 * A row of the room's list as the panes take an item: a speaker's queue names a song by an
 * address, and this list by the service's own id for it (`uri`) and by its place (`id`, "BQ:3").
 * So the id given here is the service's, with the service, the account, and the speaker it was
 * browsed through, and the address is left for the service to say, as it is for an album opened
 * from a song's Info & Options. Handed on as they stood, a place was asked about as if it were a
 * song, and an id was saved as if a speaker could play it. `sid` and `zone` are for a row that
 * names none, from a list kept before rows did.
 */
export function rowItem(row, sid = 0, zone = '') {
  const home = { from_zone: row.from_zone || zone || '' }
  if (ADDRESS.test(row.uri || '')) return { ...row, ...home }
  return { ...row, ...home, id: row.uri || row.id, uri: '', service_id: Number(row.sid) || Number(sid) || 0, account: row.sn || '' }
}
