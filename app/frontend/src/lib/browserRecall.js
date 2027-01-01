// What "This browser" last played, kept across a reload.
//
// The page is the player, so a reload ends the playing. What survives is what
// was asked for: the request the room was given (the service URI and what
// came with it) and what it showed. The stream URL the backend resolved is
// left behind on purpose, since its session does not outlive the page; Play
// after a reload asks for a fresh one with the same request.

const KEY = 'sonora.browser.last'

// `listBody` is the request the room's list came from, where that is not
// what is playing: a station on beside an album's list is `body`, and the
// album is `listBody`. Null for a list with no source of its own.
// What is kept of a request is what plays it: never how it was added (to the end, next, from
// the end). Replayed after a reload, an "add" would add the song again each time it was played.
function plain(body) {
  if (!body || typeof body !== 'object') return body
  const { enqueue, next, at_end: atEnd, ...rest } = body  // eslint-disable-line no-unused-vars
  return rest
}

// A station whose song it no longer keeps a place in, as the station alone (localOut.js, keepPlace).
const stationOnly = (shown) => ({ ...shown, title: shown.station, sub: '', artist: '', album: '', art: shown.stationArt, duration: 0 })

export function saveLast(body, shown, listBody = null) {
  body = plain(body)
  listBody = plain(listBody)
  try {
    const { title = '', sub = '', artist = '', album = '', art = '', service = '', serviceId = 0, mediaUri = '', station = '', stationArt = '',
            queue = null, queueIndex = -1, inList = false, duration = 0 } = shown?.lapsed ? stationOnly(shown) : shown || {}
    // An album or playlist's list and the place in it come back too, so the
    // queue is there after a reload and Play resumes the track it was on
    // rather than the first.
    window.localStorage.setItem(KEY, JSON.stringify({ body, listBody, shown: {
      title, sub, artist, album, art, service, serviceId, mediaUri, station, stationArt,
      // For how long the station keeps a place in the song, and since when, at the least.
      keeps: Number(shown?.program?.pause) || 0, at: Date.now(),
      // A track's length, so a station's song or an album track that comes
      // back stopped shows its time rather than "Live".
      duration: Number(duration) || 0,
      queue: Array.isArray(queue) ? queue : null, queueIndex, inList: Boolean(inList) } }))
  } catch { /* private mode, or a list too long to keep: the room starts without it */ }
}

/** What the room shows of it on coming back with nothing playing: the station alone, where its
 *  song is no longer the one Play would bring. */
export function shownAgain(shown) {
  return shown?.keeps && shown.station && Date.now() - (Number(shown.at) || 0) > shown.keeps * 1000 ? stationOnly(shown) : shown || {}
}

/** Clear Queue: nothing is left to come back. */
export function forgetLast() {
  try { window.localStorage.removeItem(KEY) } catch { /* nothing kept */ }
}

export function readLast() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || 'null')
    // A save from before the adding flags were left out is cleaned on the way in.
    return saved && saved.body && saved.body.uri ? { ...saved, body: plain(saved.body), listBody: plain(saved.listBody) } : null
  } catch { return null }
}

// Whether the room was playing when the page went, and how far into the track: kept for this
// tab only (a reload or a refresh), so the page that comes back can take the song up again
// where it was. A tab opened afresh starts stopped, as it always has.
const RESUME = 'sonora.browser.resume'
// How long after the page went a reload still takes the song up: longer than any reload, and
// short of a tab brought back hours later, which should not start playing by itself.
const RESUME_FOR_MS = 10 * 60 * 1000

export function saveResume(record) {
  try { window.sessionStorage.setItem(RESUME, JSON.stringify({ ...record, at: Date.now() })) } catch { /* private mode: the room comes back stopped */ }
}

export function readResume() {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(RESUME) || 'null')
    return kept && kept.playing && Date.now() - (Number(kept.at) || 0) < RESUME_FOR_MS ? kept : null
  } catch { return null }
}
