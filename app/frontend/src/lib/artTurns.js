// Turns at fetching a list's covers.
//
// A browser keeps six connections to Sonora, and a list's covers come from a speaker that hands
// over about two a second. Left to itself the browser asks for every cover near the window at
// once, all six connections sit waiting on the speaker, and the request for the list's next page
// waits behind them: 20 s at a time, measured on a 3,000-track playlist in Chromium. So only a
// few covers are fetched at a time, and half the connections stay free for everything else.
//
// Only covers by the window wait in line, and the one highest up the page goes first: a list
// fills from its top row down, as it is read. A cover that has loaded once is the browser's to
// give and takes no turn.
//
// A turn is lent for a few seconds at most. A cover that has not come by then goes on loading,
// but the next one starts beside it: one slow picture must not hold up every cover after it.
const AT_ONCE = 3
const NEAR = '300px'
const LENT_MS = 4000

const line = []
const entries = new WeakMap()
const seen = new Set()
let busy = 0
let watcher = null

function serve() {
  while (busy < AT_ONCE && line.length) {
    let at = 0
    for (let i = 1; i < line.length; i += 1) if (line[i].top < line[at].top) at = i
    const [entry] = line.splice(at, 1)
    entry.waiting = false
    entry.held = true
    busy += 1
    entry.late = setTimeout(() => release(entry), LENT_MS)
    entry.grant()
  }
}

function release(entry) {
  clearTimeout(entry.late)
  if (!entry.held) return
  entry.held = false
  entry.spent = true
  busy -= 1
  serve()
}

function leave(entry) {
  entry.waiting = false
  const at = line.indexOf(entry)
  if (at >= 0) line.splice(at, 1)
}

function watch() {
  if (watcher || typeof IntersectionObserver === 'undefined') return watcher
  watcher = new IntersectionObserver((changes) => {
    for (const change of changes) {
      const entry = entries.get(change.target)
      if (!entry || entry.held || entry.spent) continue
      entry.top = change.boundingClientRect.top
      if (change.isIntersecting) {
        if (!entry.waiting) { entry.waiting = true; line.push(entry) }
      } else if (entry.waiting) {
        leave(entry)
      }
    }
    serve()
  }, { rootMargin: NEAR })
  return watcher
}

/** Whether this picture has loaded on this page before. */
export const artSeen = (url) => seen.has(url)

/** Notes a picture that loaded. */
export function noteArt(url) {
  if (seen.size > 5000) seen.clear()
  seen.add(url)
}

/**
 * Asks for a turn for the picture `el` will draw. `grant` is called when it may be fetched: once
 * `el` is near the window and one of the turns is free. Returns what gives the turn back, to be
 * called when the picture has come, has failed, or is no longer wanted.
 */
export function askTurn(el, grant) {
  const io = watch()
  if (!io || !el) { grant(); return () => {} }
  const entry = { grant, waiting: false, held: false, spent: false, top: 0, late: 0 }
  let over = false
  entries.set(el, entry)
  io.observe(el)
  return () => {
    if (over) return
    over = true
    io.unobserve(el)
    entries.delete(el)
    if (entry.waiting) leave(entry)
    release(entry)
  }
}
