// What a service asks to be told of the listening, for a station of its own played in This browser.
//
// A speaker reports each song it plays: once it has started, every so often where the service wants
// that, and when it is over, with how long it was heard. The service pays for the song by it, and
// counts what an account may still hear. The page is the player here, so it keeps the same count
// and Sonora passes it on (POST /api/stream/{session}/played).

// A song heard for less than this is not reported, as no speaker would.
const HEARD_MS = 1000
// A song paused this long is reported as over.
const GONE_MS = 30 * 60 * 1000

function send(session, body) {
  try {
    // keepalive lets the last report outlive the page.
    fetch(`/api/stream/${encodeURIComponent(session)}/played`, {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).catch(() => {})
  } catch { /* a report that cannot be sent is not worth the music */ }
}

const uuid = () => {
  try { return crypto.randomUUID() } catch { /* a page not served over https has none */ }
  const hex = () => Math.floor(Math.random() * 16).toString(16)
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, hex)
}

/** Follow the room (localOut) and report. Gives back how to stop. `post` and `now` are for a check. */
export function followPlays(room, { post = send, now = () => performance.now(), page = globalThis.window } = {}) {
  // The playing being counted: which song, since when, and how much of it was heard.
  let it = null

  const place = (t) => it.position + (it.mark === null ? 0 : t - it.at)
  const heard = (t) => it.heard + (it.mark === null ? 0 : t - it.mark)
  const tell = (kind, t, more = {}) => post(it.session, {
    item: it.item, playing: it.id, kind, position: Math.round(place(t)), start: Math.round(it.start),
    played: Math.round(heard(t)), since: Math.round(t - it.began), ...more })

  const over = (skipped = false) => {
    if (!it) return
    const t = now()
    clearTimeout(it.timer)
    if (heard(t) > HEARD_MS) tell('final', t, skipped ? { skipped: true } : {})
    it = null
  }

  const follow = (out) => {
    const t = now()
    const { program } = out
    const key = program?.session && out.url ? `${program.session} ${program.item} ${out.url}` : ''
    if (it && it.key !== key) over(program?.came === 'skip')
    const sounds = out.state === 'PLAYING'
    if (!key || (!it && !sounds)) return
    // The element's own place: a song in pieces is counted through them for the reader only.
    const position = Math.max(0, (out.position - (out.offset || 0)) * 1000)
    const at = out.positionAt ?? t
    if (!it) {
      it = { key, session: program.session, item: program.item, id: uuid(), began: t, mark: t, heard: 0, position, at, start: position,
             next: program.first === null || program.first === undefined ? (program.every || Infinity) : Math.max(program.first, program.first ? HEARD_MS : 0),
             every: program.every ? Math.max(program.every, 10000) : 0, timer: null }
    } else if (sounds && it.mark === null) {
      clearTimeout(it.timer)
      Object.assign(it, { mark: t, position, at, start: position })
      if (it.paused && program.presses) tell('play', t)
      it.paused = false
    } else if (!sounds && it.mark !== null) {
      const [was, came] = [place(t), heard(t)]
      Object.assign(it, { heard: came, position: was, mark: null })
      if (out.state === 'PAUSED_PLAYBACK') {
        it.paused = true
        if (program.presses) tell('pause', t)
        it.timer = setTimeout(() => over(), GONE_MS)
      }
    } else if (sounds) Object.assign(it, { position, at })
    // Stopped, not paused: there is no going on with this playing of it.
    if (out.state === 'STOPPED') { over(); return }
    if (it.mark !== null && heard(t) >= it.next) {
      tell('update', t)
      it.next = it.every ? it.next + it.every * Math.max(1, Math.ceil((heard(t) - it.next + 1) / it.every)) : Infinity
    }
  }

  const leave = () => over()
  page?.addEventListener?.('pagehide', leave)
  const off = room.subscribe(follow)
  return () => { off(); page?.removeEventListener?.('pagehide', leave); over() }
}
