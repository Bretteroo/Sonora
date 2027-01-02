// The audio output of the page itself: one <audio> element, wrapped.
//
// This is what the "This browser" room plays through. It is deliberately a
// single element rather than one per room: the page is one output, so two
// rooms playing at once through it would just be two streams over each other.
//
// Nothing here talks to Sonos. State is reported through subscribers so the
// virtual room can present a transport the way a real one does.

import { api } from './api.js'
import { listZone, rowItem, setBrowserQueue } from './browserQueue.js'
import { setBrowserItem } from './browserItem.js'

const listeners = new Set()

let element = null
// The HLS player, only when a stream needs one, or what feeds the element a song in a format the
// browser does not play (sound/player.js). Loaded on demand so that neither is in the bundle
// every page pays for.
let hls = null
// What is left of a playlist: a station often opens with a pre-roll and puts
// the live stream after it, and a speaker plays the entries in turn.
let rest = []
let nextTrack = null
// An album or playlist's way to a given track (index from 0), beside
// nextTrack; null for a station, which has no list.
let jumpTrack = null
// The list's own Next, kept apart from nextTrack: a station playing beside
// the list has a Next of its own (or none), and a double-click back into the
// list needs the list's again.
let listNext = null
// The service the list came from, for the same reason.
let listService = ''
// How the list's source is opened again at one of its tracks, for when the
// server no longer holds the list: after a reload, or hours of a station
// playing beside it. Null for a list built here by Add to Queue, which has
// no source to ask again.
let reopenList = null
let ticker = null
// How many loads there have been, for one to know whether it is still the last.
let loads = 0
// What the last load was asked to play, so that Play after Stop can start it
// again: Stop drops the element's source to end the connection, and a
// speaker's Play after Stop goes back to the station.
let lastLoad = null
// Told of a song of the list this room cannot play (its title, service, and reason), as the room
// goes on past it (`going`) or stops for want of another. One picked by hand is answered by
// whoever gave the list's jump.
let unplayed = null
export function onUnplayed(fn) {
  unplayed = fn
  return () => { if (unplayed === fn) unplayed = null }
}
// What the server answered a turn of the list with, passed on to the reader.
function tell(more, quiet = false) {
  if (!more) return
  if (more.url) { if (more.passed?.length) unplayed?.(more.passed[0], true) }
  else if (!quiet && more.reason && more.reason !== 'ended') unplayed?.(more, false)
}
// Hands the list back to a server that no longer answers for it: one that was restarted, or that
// let it go after some hours. It comes to true where the server took it.
let handBack = null
export function onForgotten(fn) {
  handBack = fn
  return () => { if (handBack === fn) handBack = null }
}
// Whether nothing is said if what is loaded now fails: something else follows it by itself.
let quietly = false
// The page could not play what it was given. The element's own error codes say little a person
// can act on; that it did not play, and what it was, is told to the reader. The element and its
// play() each report the same failure, so it is told once.
function failed() {
  if (!replaced() && !renewed() && !passedBy()) giveUp()
}
// A station whose next song can be asked for by what it follows goes on past one that will not
// play, as a speaker does, and names it unless it has no name, as an ad has none. So many of them
// running are no song's fault.
const PASSES = 3
let passes = 0
function passedBy() {
  if (!current.program || !nextTrack || passes >= PASSES) return false
  passes += 1
  if (current.program.named) unplayed?.({ title: current.title, service: current.service, reason: 'no-sound' }, true)
  const { url } = current
  current = { ...current, state: 'TRANSITIONING' }
  emit()
  advance().then(() => { if (current.url === url && !coming) giveUp() })
  return true
}
function giveUp() {
  // A player of HLS that has given up stays given up: Play is to start another.
  detachHls()
  if (placed()) resumeAt = current.position
  const news = current.error !== 'playback' && !quietly
  current = { ...current, state: 'STOPPED', error: 'playback' }
  emit()
  if (news) unplayed?.({ title: current.title, service: current.service, reason: 'no-sound' }, false)
}
// Autoplay policies: a play() not started by a click is refused, and the room shows stopped rather
// than pretending.
function blocked() {
  current = { ...current, state: 'STOPPED', error: 'blocked' }
  emit()
}
// Whether another is on its way in place of what has just failed. It is then told that what came
// before it is over, unless it is the same thing asked for anew.
function replaced() {
  if (!coming || coming.fade) return false
  if (!coming.anew) coming.over = true
  return true
}
// A paused room whose connection is lost stays as it is, silent, until Play goes back to it.
function resting() {
  if (current.state !== 'PAUSED_PLAYBACK' || coming) return false
  detachHls()
  return true
}
// When an address from before was last gone back to, by Play or for something cut off under way.
// It may have run out: Sonora forgets its own when it restarts and after some hours, and a
// service's can expire. Should it fail, its source is asked for a new one, once, before anyone is
// told of a failure. A browser holds up to a minute of a paused stream, so this counts for a
// little longer than that.
let stale = null
const STALE_MS = 90000
function renewed() {
  const since = stale
  stale = null
  if (since === null || performance.now() - since > STALE_MS || !(listed() || lastLoad?.again)) return false
  renew()
  return true
}
async function renew() {
  const inIt = listed()
  const mine = want(inIt ? current.queueIndex : -1, { anew: true, title: current.title })
  current = { ...current, state: 'TRANSITIONING' }
  emit()
  if (!await answering(mine)) {
    if (mine.gone) return
    coming = null
    // Paused meanwhile, it stays so, as a paused room does whose connection is lost.
    if (!mine.held) giveUp()
    return
  }
  if (inIt) await go(current.queueIndex, null, { turn: mine })
  else await lastLoad.again(mine)
  if (coming === mine) cameToNothing(mine)
}
// Whether Sonora is there to be asked. When it restarts it ends every stream it was passing on, and
// is a moment in coming back, so it is waited for, about as long as a restart can take.
const AWAY_MS = 180000
const after = (ms, value) => new Promise((done) => { setTimeout(() => done(value), ms) })
async function answering(mine) {
  const until = performance.now() + AWAY_MS
  while (!mine.gone) {
    if (await Promise.race([api.health().then((now) => Boolean(now?.ok), () => false), after(5000, false)])) return !mine.gone
    if (performance.now() > until) return false
    await after(2000)
  }
  return false
}
// Where a song goes on from once it plays again, in seconds: the room shows it there meanwhile,
// and Play goes back there should it fail. 0 for one that plays from its start.
let resumeAt = 0
let resumeTimer = null
// Whether what plays is kept from being heard: the start of a song on its way to that place.
let hushed = false
function hush(on) { hushed = on; applyLevel() }
// Not at once: a jump asked for in the moment a track starts is the one seen to fail.
function goOn() {
  if (!hushed || resumeTimer) return
  resumeTimer = setTimeout(() => {
    resumeTimer = null
    if (!element || element.error) return
    if (resumeAt) {
      element.currentTime = resumeAt
      current = { ...current, position: Math.floor(resumeAt) }
      resumeAt = 0
      emit()
    }
    if (!element.seeking) hush(false)
  }, 900)
}
// The next of a station's addresses, with its titles read from there.
function turnTo(next) {
  broadcast = true
  element.src = next
  element.play().catch(() => {})
  watchTitle(current.url, current.title, false, next)
}
// Nothing at all after twenty seconds is a failure, whatever the element and the library have to
// say about it: the next of a station's addresses has its turn, or that was the last of them.
function lookIn(nth) {
  setTimeout(() => {
    if (nth !== loads || current.state !== 'TRANSITIONING' || element?.readyState > 0) return
    const next = rest.shift()
    if (next) { turnTo(next); lookIn(nth) } else failed()
  }, 20000)
}
// Set on a page that may reach no server but Sonora (lib/themeCode.js): gives
// Sonora's address for a stream that was going to be played from its own.
let through = null
const direct = (url) => /^https?:/i.test(url || '') && !url.startsWith(window.location.origin)
// How long the service says the loaded track is, in seconds: 0 for a station,
// and wherever it does not say.
let stated = 0
// The loaded track's length as the element first read it from the file, in seconds: 0 until it
// has, and for a stream with no length. A browser may shorten its own figure to wherever the
// data ran out, so the first reading is the one an early end is judged against.
let firstLength = 0
// Whether what is loaded has begun to arrive.
let arrived = false
// How many times running it has been cut off short of its end, and where: played on past there, it
// starts from none.
let short = 0
let shortAt = 0
// Whether what plays is known for a broadcast though a length was read: hls.js gives one a length,
// which grows, and a station can open with a greeting that has one.
let broadcast = false
// Whether what is loaded has places to go to: a song or a book, and no broadcast. A browser can
// read a length for a station too, that of the little it has of it so far, so where the service
// states none the length has to be a long one.
const placed = () => firstLength > 0 && !broadcast
  && (stated > 0 || listed() || !current.station || Boolean(current.program) || firstLength > 300)
// The loaded track's length. The service's figure stands from the moment the
// track is loaded, and goes on standing while the element's own measurement
// agrees with it to within a couple of seconds: the lyrics are looked up by
// this number, so it has to be there before the file's header is, and must
// not then shift by a rounding. An element that measures something else is
// believed over the service. One that measures nothing (a browser gives no
// length for some files, and none at all until the header has arrived) leaves
// the service's figure where it is; with neither, 0, which reads as live.
export function trackLength(measured, said) {
  const own = Number.isFinite(measured) && measured > 0 ? measured : 0
  if (!own) return said
  return said && Math.abs(own - said) < 2 ? said : Math.floor(own)
}
const lengthOf = (el) => trackLength(el ? el.duration : 0, stated)
// The page cannot read a stream's own metadata, so a stream that carries
// titles comes through Sonora, which notes them as it passes (/api/stream/
// title). Asked every ten seconds while it plays; three empty answers in a
// row and the stream is taken to have none.
let titleTimer = null
// `from` is where the sound is coming from now, where a station has several addresses.
function watchTitle(url, station, isHls, from = url) {
  if (titleTimer) { clearTimeout(titleTimer); titleTimer = null }
  if (!url || isHls) return
  let empty = 0
  const ask = async () => {
    titleTimer = null
    if (current.url !== url) return
    if (current.state === 'PLAYING' || current.state === 'TRANSITIONING') {
      let title = ''
      try { title = (await api.streamTitle(from, station))?.title || '' } catch { title = '' }
      if (current.url !== url) return
      empty = title ? 0 : empty + 1
      if (title !== current.streamText) { current = { ...current, streamText: title }; emit() }
      if (empty >= 3) return
    }
    titleTimer = setTimeout(ask, 10000)
  }
  titleTimer = setTimeout(ask, 3000)
}
// What the audio is, read by the backend from the stream's own opening as it
// reads a speaker's: the encoding, the bitrate and whether it varies, and
// the sample format. It replaces what the service stated, which is less and
// sometimes wrong. Asked once per stream, after the audio has been started.
function readFormat(url, seconds, others = []) {
  if (!url) return
  // The room's badges wait for this, so they arrive together; it ends
  // whether or not anything could be read.
  const done = (read) => {
    if (current.url !== url) return
    const found = read && (read.codec || read.bitrate)
    current = found
      ? { ...current, audioPending: false, audioCodec: read.codec || '', audioBitrate: read.bitrate || current.audioBitrate,
          audioVariable: read.variable ?? null, audioSampleRate: read.sample_rate || 0,
          audioBitDepth: read.bit_depth || 0, audioLossless: read.lossless ?? null }
      : { ...current, audioPending: false }
    emit()
  }
  // A station's list may open with a second of silence ahead of the stream,
  // which says nothing; the entries after it are asked in turn.
  const ask = (address, later) => api.streamFormat(address, seconds).then((read) => {
    if (read && (read.codec || read.bitrate)) return read
    return later.length && current.url === url ? ask(later[0], later.slice(1)) : null
  })
  ask(url, others.filter((other) => other && other !== url).slice(0, 2)).then(done, () => done(null))
}
// What the room last played, kept across a reload (browserRecall.js puts it
// back): shown stopped, and started again on Play by asking the backend for a
// fresh stream, since the resolved stream URL does not outlive its session.
let replay = null
// A replay under way, as the promise of it: a jump it leads to does not start another (they would
// go round for ever), and a song picked meanwhile waits for it.
let replaying = null
// What the room has been asked for and is waiting on: a place in its list (`index`), or -1 for a
// station's next song and for something not of the list. The last press counts: an answer to
// anything asked before it is let go of (`gone`), and Next and Previous count from the song on its
// way rather than the one still playing. A Pause pressed meanwhile is kept (`held`), and the song
// then comes in paused. `was` is how the room stood before the first of the presses, `over` that
// the song playing has come to its end since, and `fade` marks a crossfade's asking early, which
// is the room's own doing and no press.
let coming = null
function want(index = -1, more = {}) {
  const was = coming ? coming.was : current.state
  letGo()
  coming = { index, held: false, gone: false, over: false, was, ...more }
  return coming
}
function letGo() {
  if (coming) coming.gone = true
  coming = null
}
// What was asked for came to nothing, and nothing was let go of to ask: what was playing plays
// on, the list's own song as much as a station beside it, and a room that was not playing is as it
// was. One whose song had come to its end has stopped, or goes on from it as it would have.
function cameToNothing(mine) {
  if (mine.gone || coming !== mine) return undefined
  coming = null
  if (mine.over && !mine.held) return afterEnd(false)
  const sounding = Boolean(element && current.url && !element.paused && !element.ended && !element.error)
  const over = Boolean(element && current.url && (element.ended || element.error))
  const state = sounding ? 'PLAYING' : over || mine.was === 'STOPPED' || !current.url ? 'STOPPED'
    : mine.held || mine.was === 'TRANSITIONING' ? 'PAUSED_PLAYBACK' : mine.was
  if (state !== current.state) { current = { ...current, state }; emit() }
  return undefined
}
// A Web Audio analyser on the element, made the first time a display asks
// for one (analyser() below). This is the one room whose sound the page
// itself plays, and so the one a level display can honestly show, for the
// sources the page is allowed to read (see readable()).
let audioCtx = null
let analyserNode = null
// One analyser per channel beside the main one, for a pair of level meters.
let channelNodes = null
let splitterNode = null
// The element the analysers listen to, and its source node. Web Audio can
// only read audio the page is allowed to read: a stream from another origin
// that sends no CORS headers (a Plex server's plex.direct address) comes out
// of a routed element as silence, while the element still reports playing.
// So only a same-origin source, or an HLS stream the
// page assembles itself, is ever routed; any other source plays from an
// element that never was, and the level displays say there is nothing to read.
let graphElement = null
let graphSource = null
function readable(url, isHls) {
  if (isHls) return true
  try { return new URL(url, window.location.href).origin === window.location.origin } catch { return false }
}
// Swap out an element that is routed through Web Audio for a fresh one, for
// a source it could not play aloud. A routed element cannot be unrouted.
function retire() {
  const old = element
  if (!old) return
  element = null
  dispose(old)
}
function dispose(el) {
  try { el.pause(); el.removeAttribute('src'); el.load() } catch { /* already gone */ }
  el.remove()
}
function wakeAudio() {
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
}
const SAVED_LEVEL = 'sonora.browser.level'
function savedLevel() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(SAVED_LEVEL) || 'null')
    return raw && Number.isFinite(raw.volume) ? raw : null
  } catch { return null }
}
function saveLevel() {
  try { window.localStorage.setItem(SAVED_LEVEL, JSON.stringify({ volume: current.volume, muted: current.muted })) } catch { /* fine */ }
}
// The room's play mode, named as a speaker names them. It steers a track
// playing out of the room's list and nothing else: a station playing beside
// the list has a Next of its own.
const MODES = ['NORMAL', 'REPEAT_ALL', 'REPEAT_ONE', 'SHUFFLE', 'SHUFFLE_NOREPEAT', 'SHUFFLE_REPEAT_ONE']
const SAVED_MODE = 'sonora.browser.mode'
function savedMode() {
  try {
    const raw = window.localStorage.getItem(SAVED_MODE)
    return MODES.includes(raw) ? raw : null
  } catch { return null }
}
// Read as the room is first made, below, so it is named before that.
const SAVED_CROSSFADE = 'sonora.browser.crossfade'
let current = {
  url: '',
  // The service URI the room was asked to play, kept beside the resolved
  // audio URL. The panes classify what is playing from it -- a station is
  // labeled Station / On Now, a track Song / Artist / Album -- so without it
  // the browser room drew a station as though it were a track.
  mediaUri: '',
  title: '',
  sub: '',
  // What the stream itself says is on (its ICY title), which is what a
  // speaker prints on the Information line.
  streamText: '',
  artist: '',
  album: '',
  art: '',
  service: '',
  // The service's id, the playing item's id there, the room the source was
  // browsed from, and whose account it is where the service has more than
  // one: what the panes' rating buttons are asked for by.
  serviceId: 0,
  itemId: '',
  fromZone: '',
  account: '',
  //  Seconds. `duration` is 0 for a live stream, which has none.
  position: 0,
  duration: 0,
  // Whether a station or a book has another track after this one.
  hasNext: false,
  // What a station says may be done while this song of its plays, and what it wants to be told of
  // the listening, for a service that says (backend, _program_rules). Null for anything else.
  program: null,
  // The station's own picture, and whether its song was let go in a long pause (keepPlace): the
  // station alone is then what the room shows (browserRoom.js).
  stationArt: '',
  lapsed: false,
  // How much of the song was in pieces before the one playing, in seconds.
  offset: 0,
  // An album or playlist playing here: its tracks, shaped like a speaker's
  // queue items, and the place of the one playing (from 0). Null otherwise.
  queue: null,
  queueIndex: -1,
  // Whether what plays came out of that list. A station or a stream plays
  // beside the list and leaves it as it was, the way a speaker's queue stays
  // while radio plays.
  inList: false,
  // The server's session for that list, which edits and Save name.
  session: null,
  state: 'STOPPED',   // STOPPED | PLAYING | PAUSED_PLAYBACK | TRANSITIONING
  volume: 35,
  muted: false,
  error: '',
  // True while what is shown is only remembered: nothing is loaded, and Play
  // resolves it again.
  restored: false,
  // Whether the page may read what it plays, for a level display (see
  // readable() below).
  readable: false,
  // One of MODES. SHUFFLE alone repeats the list, as on a speaker.
  playMode: 'NORMAL',
  // Whether a track of the list overlaps the next one's start, as a
  // speaker's Crossfade does.
  crossfade: false,
}
{
  const level = typeof window === 'undefined' ? null : savedLevel()
  if (level) current = { ...current, volume: Math.max(0, Math.min(100, Math.round(level.volume))), muted: Boolean(level.muted) }
  const mode = typeof window === 'undefined' ? null : savedMode()
  if (mode) current = { ...current, playMode: mode }
  try { if (typeof window !== 'undefined' && window.localStorage.getItem(SAVED_CROSSFADE) === '1') current = { ...current, crossfade: true } } catch { /* fine */ }
}

const shuffles = () => current.playMode.startsWith('SHUFFLE')
// 'one', 'all', or '' for no repeat.
const repeats = () => (current.playMode.endsWith('REPEAT_ONE') ? 'one'
  : (current.playMode === 'SHUFFLE' || current.playMode === 'REPEAT_ALL' ? 'all' : ''))
// Whether what plays is a track of the room's list, which is what the modes steer.
const listed = () => Array.isArray(current.queue) && current.inList
  && current.queueIndex >= 0 && current.queueIndex < current.queue.length
// The place in the list the room is on its way to, or else at: what Next and Previous count from.
// -1 where neither is of the list.
const headed = () => Boolean(coming && !coming.fade && coming.index >= 0 && coming.index < (current.queue?.length || 0))
const standing = () => (headed() ? coming.index : listed() ? current.queueIndex : -1)

// The shuffled order: the list's places (from 0) in the order they play. It is
// made for one list (orderRows) and remembers each row by a key (orderKeys),
// so a list that is added to, trimmed, or rearranged keeps the turns of the
// rows still in it. The place in the order is never kept; it is wherever the
// track playing stands.
let order = null
let orderRows = null
let orderKeys = null
// True while the list's source is being opened again at one of its tracks (see go()).
let reopening = false
function forgetOrder() { order = null; orderRows = null; orderKeys = null }
const pick = (n) => Math.floor(Math.random() * n)
// The same track twice in a list is two rows, told apart by which one it is.
function rowKeys(rows) {
  const seen = new Map()
  return rows.map((row) => {
    const id = row.uri || `${row.title}\n${row.artist}`
    const n = seen.get(id) || 0
    seen.set(id, n + 1)
    return `${n}\n${id}`
  })
}
function playOrder() {
  const rows = current.queue
  if (!Array.isArray(rows) || !rows.length) { forgetOrder(); return [] }
  if (order && orderRows === rows) return order
  const keys = rowKeys(rows)
  const place = new Map(keys.map((key, i) => [key, i]))
  const at = current.inList ? current.queueIndex : -1
  const turns = order ? order.map((was) => place.get(orderKeys[was])).filter((i) => i !== undefined) : []
  const have = new Set(turns)
  // The track playing opens an order made around it.
  if (at >= 0 && !have.has(at)) { turns.unshift(at); have.add(at) }
  for (let i = 0; i < rows.length; i += 1) {
    if (have.has(i)) continue
    const from = turns.indexOf(at) + 1
    // A row put straight after the track playing (Play Next) has the next
    // turn. Any other new row takes a turn at random among those to come,
    // which from an empty order is a plain shuffle.
    if (order && at >= 0 && i === at + 1) turns.splice(from, 0, i)
    else turns.splice(from + pick(turns.length - from + 1), 0, i)
  }
  order = turns
  orderRows = rows
  orderKeys = keys
  return order
}
// Where the list goes after the track playing, or the one on its way: a place in it, -1 for
// nowhere (the order has run out), or null where what plays has no place there (a station, or a
// track taken out of the list) and its own Next decides. The page names the place it goes to, in
// the list's own order as in a shuffled one: the server's own place is wherever it last answered
// for, which a press since may have let go of.
function following() {
  const at = standing()
  if (at < 0 || !(jumpTrack || reopenList || replaying)) return null
  const rows = current.queue
  const round = repeats() === 'all'
  if (!shuffles()) return at + 1 < rows.length ? at + 1 : round ? 0 : -1
  const turns = playOrder()
  const pos = turns.indexOf(at)
  if (pos + 1 < turns.length) return turns[pos + 1]
  if (!round) return -1
  // Round again in a new order, which does not open with the track just played.
  const again = []
  for (let i = 0; i < rows.length; i += 1) again.splice(pick(again.length + 1), 0, i)
  if (again.length > 1 && again[0] === at) {
    const other = 1 + pick(again.length - 1)
    again[0] = again[other]
    again[other] = at
  }
  order = again
  orderRows = rows
  orderKeys = rowKeys(rows)
  return again[0]
}
// The places with their turns after `index`, for a song this room cannot play to be passed over:
// on to the end, and round from the start where the list repeats.
function later(index) {
  const turns = shuffles() ? playOrder() : current.queue.map((_, i) => i)
  const at = turns.indexOf(index)
  return at < 0 ? [] : [...turns.slice(at + 1), ...(repeats() === 'all' ? turns.slice(0, at) : [])]
}
// A track picked by hand takes the next turn, and the tracks not yet played keep theirs.
function pull(index) {
  if (index === current.queueIndex && current.inList) return
  const turns = playOrder()
  const was = turns.indexOf(index)
  if (was < 0) return
  const here = current.inList ? turns.indexOf(current.queueIndex) : -1
  turns.splice(was, 1)
  turns.splice(here < 0 ? 0 : (was < here ? here : here + 1), 0, index)
}
// Crossfade. With it on, a track of the room's list asks for the next one
// CROSS_S seconds before its end. The element still playing is set aside and
// fades out under a fresh element playing the next track, at even power (the
// old at cos(w*pi/2), the new at sin(w*pi/2)) so the middle does not dip. A
// next track that comes late finds the tail at full level and follows it with
// no cut; with nothing to follow, the tail plays out. A station never
// crossfades: it has no list to fade between.
// About what a speaker overlaps: measured on an S1 speaker, the next track starts 11.5 to 12 s before
// the end of the one playing, whatever its length.
const CROSS_S = 12
// The address whose end is being crossed, while its next track is asked for.
let crossing = ''
// The address a crossing was last tried for, so it is tried once.
let crossedFor = ''
// The element fading out, with its Web Audio source and HLS player if it had them.
let outgoing = null
let outgoingSource = null
let outgoingHls = null
let fadeTimer = null
let fadeLen = 0
// What each element's level is multiplied by while they overlap.
let inGain = 1
let outGain = 1
// The element set aside was routed through the analysers, so its successor should be too.
let reroute = false
const unit = (n) => Math.max(0, Math.min(1, n))
function applyLevel() {
  const base = current.volume / 100
  if (element) { element.volume = unit(base * inGain); element.muted = current.muted || hushed }
  if (outgoing) { outgoing.volume = unit(base * outGain); outgoing.muted = current.muted }
}
// Whether the end of what plays is one to cross: a track of the list, not
// repeated on itself, with a track to go to after it.
function crossable() {
  if (!current.crossfade || !listed() || repeats() === 'one' || rest.length) return false
  const rows = current.queue
  const round = repeats() === 'all'
  if (shuffles()) return round || playOrder().indexOf(current.queueIndex) + 1 < rows.length
  return (round && current.queueIndex + 1 >= rows.length) || (Boolean(nextTrack) && current.queueIndex + 1 < rows.length)
}
function maybeCross(el) {
  if (outgoing || crossing || coming || crossedFor === current.url || el.paused || !crossable()) return
  const length = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : current.duration
  const left = length - (el.currentTime || 0)
  // A track barely longer than the overlap is left to end as it is.
  if (!(length > CROSS_S * 2) || left > CROSS_S || left <= 0.3) return
  const url = current.url
  crossedFor = url
  crossing = url
  Promise.resolve(afterEnd(true)).finally(() => { if (crossing === url) crossing = '' })
}
// The one playing is set aside for the one after it: to fade out under it, or, where the two are to
// join (lookAhead), to play its last moment out.
function handOff(joining = false) {
  const el = element
  outgoing = el
  element = null
  el.removeAttribute('id')
  if (el === graphElement) { outgoingSource = graphSource; graphSource = null; graphElement = null; reroute = true }
  outgoingHls = hls
  hls = null
  outGain = 1
  inGain = joining ? 1 : 0
  fadeLen = 0
  const done = () => { if (outgoing === el) endFade() }
  el.addEventListener('ended', done)
  el.addEventListener('error', done)
  fadeTimer = joining ? setTimeout(done, 2000) : setInterval(fadeStep, 50)
  crossing = ''
}
function fadeStep() {
  const old = outgoing
  if (!old) return
  const length = Number.isFinite(old.duration) && old.duration > 0 ? old.duration : 0
  const left = length ? length - old.currentTime : 0
  if (!length || old.ended || old.paused || left <= 0.05) { endFade(); return }
  const el = element
  // The fade runs from when the next track is heard to the end of this one.
  if (!(el && !el.paused && el.currentTime > 0 && el.readyState > 2)) { outGain = 1; inGain = 0; applyLevel(); return }
  if (!fadeLen) fadeLen = Math.min(CROSS_S, left)
  const w = unit(1 - left / fadeLen)
  outGain = Math.cos(w * Math.PI / 2)
  inGain = Math.sin(w * Math.PI / 2)
  applyLevel()
}
// The reader has paused, or moved within the track: a crossfade under way ends, one only asked for
// is let go of, and the track's end is crossed when it comes round again.
function uncross() {
  endFade()
  if (coming?.fade) letGo()
  crossedFor = ''
}
// The overlap ends at once: the tail is let go and the new track is at full level.
function endFade() {
  crossing = ''
  if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = null }
  const old = outgoing
  outgoing = null
  if (outgoingHls) { try { outgoingHls.destroy() } catch { /* already gone */ } outgoingHls = null }
  if (old) dispose(old)
  if (outgoingSource) { try { outgoingSource.disconnect() } catch { /* gone with its element */ } outgoingSource = null }
  inGain = 1
  outGain = 1
  fadeLen = 0
  applyLevel()
}

// The song a station hands over next, where it says what may be done with its songs: asked for a
// little before the one playing ends, and given an element of its own to load in, so that one
// follows the other with no hole between them. Some stations cut a song into pieces, to be heard as
// one. `of` is the address it is to follow, `more` what the server said, and `el` the element,
// silent until load takes it up.
const AHEAD_S = 12
// How long before the end the next is started. An element that is ready is that long in making its
// first sound: about 50 ms in Firefox and 10 in Chromium.
const LEAD_MS = 60
let ahead = null
// Whether this browser lets no element sound by itself but one a press has started, as Safari does:
// one song then follows another on the one element, with the moment of silence that takes.
let alone = false
function lookAhead(el) {
  if (!current.program || !nextTrack || coming || el.paused || listed()) return
  const length = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : current.duration
  const left = length - (el.currentTime || 0)
  if (!(left > 0 && left <= AHEAD_S)) return
  if (ahead?.of !== current.url) { getReady(); return }
  if (!ahead.el || ahead.timer || left > 1) return
  const mine = ahead
  mine.timer = setTimeout(() => {
    mine.timer = null
    if (ahead === mine && el === element && !el.paused && !el.ended && !coming) afterEnd(false)
  }, Math.max(0, left * 1000 - LEAD_MS))
}
async function getReady() {
  dropAhead()
  const mine = { of: current.url, more: null, el: null, timer: null }
  ahead = mine
  const more = await nextTrack({ why: 'early', at: current.program.item }).catch(() => null)
  if (ahead !== mine || !more?.url) return
  mine.more = more
  // HLS is played by a library, and a page that may reach only Sonora has the address turned.
  if (alone || more.hls || more.hold || (through && direct(more.url))) return
  mine.el = make()
  mine.el.preload = 'auto'
  mine.el.src = more.url
}
function dropAhead() {
  const was = ahead
  ahead = null
  if (was?.timer) clearTimeout(was.timer)
  if (was?.el) dispose(was.el)
}
// Another element takes the place of the one before it.
function takeOver(el, able) {
  if (element) {
    if (element === graphElement && able) reroute = true
    retire()
  }
  element = el
  el.id = 'sonora-local-out'
  applyLevel()
}

// What subscribers are told. Next is offered while the list has somewhere to
// go: one that does not repeat ends with its last row, or shuffled, with its
// last turn.
function snapshot() {
  // When the reported whole second began, on the page's clock, so a reader can tell exactly how
  // far into the song the music is at any moment rather than to the nearest second: words and a
  // video kept in step with the song need that.
  const el = element
  const positionAt = el && Number.isFinite(el.currentTime)
    ? performance.now() - Math.max(0, el.currentTime - (current.position || 0)) * 1000 : null
  // A song in pieces has no length anybody has said.
  const base = { ...current, positionAt, duration: current.program?.unsaid ? 0 : current.duration }
  const place = standing()
  if (place < 0 || !(current.hasNext || headed()) || repeats() === 'all') return base
  const at = shuffles() ? playOrder().indexOf(place) : place
  return { ...base, hasNext: at + 1 < current.queue.length }
}

// The clock, while something plays: the position is passed on once a second,
// enough for a position bar and few enough renders that the rest of the
// interface does not feel it. It is looked at four times as often, so the
// new second is reported within a quarter of a second of starting. Looked at
// once a second, it was reported up to a second late whenever play resumed
// partway through one, and words timed to the music ran that far behind.
function clock(on) {
  if (ticker) { clearInterval(ticker); ticker = null }
  if (!on) return
  ticker = setInterval(() => {
    const el = element
    // One that failed is no longer where it was, and one on its way to a place is not there yet.
    if (!el || el.error) return
    maybeCross(el)
    lookAhead(el)
    const position = resumeAt ? current.position : Math.floor(el.currentTime || 0)
    if (short && position > shortAt + 10) short = 0
    const duration = lengthOf(el)
    if (position === current.position && duration === current.duration) return
    current = { ...current, position, duration }
    emit()
  }, 250)
}

function emit() {
  const now = snapshot()
  for (const listener of listeners) listener(now)
}

function audio() {
  if (element) return element
  if (typeof document === 'undefined') return null
  element = make()
  element.id = 'sonora-local-out'
  applyLevel()
  return element
}
// What the element has found out about what it holds.
function measured() {
  if (element.readyState > 0) arrived = true
  if (!firstLength && Number.isFinite(element.duration) && element.duration > 0) firstLength = element.duration
  const duration = lengthOf(element)
  if (duration === current.duration) return
  current = { ...current, duration }
  emit()
}
function make() {
  const el = document.createElement('audio')
  // A retired element (see retire()) may still fire an event or two as it
  // is taken down, and one made ready speaks for nobody yet (lookAhead);
  // only the current one speaks for the room.
  const mine = (fn) => (...args) => { if (el === element) fn(...args) }
  el.preload = 'none'
  // A stream is live: never let the browser try to resume from a cached point.
  el.autoplay = false
  el.addEventListener('playing', mine(() => {
    current = { ...current, state: 'PLAYING', error: '', lapsed: false }
    pausedAt = 0
    passes = 0
    clock(true)
    emit()
    goOn()
  }))
  el.addEventListener('seeked', mine(() => { if (hushed && !resumeAt) hush(false) }))
  el.addEventListener('loadedmetadata', mine(measured))
  el.addEventListener('durationchange', mine(measured))
  el.addEventListener('pause', mine(() => {
    // A track that plays to its end is paused by the browser a moment before
    // the browser says it has ended. `ended` speaks for that; reported as a
    // pause, the end of a song would look like someone stopping it.
    if (element.ended) { clock(false); return }
    // Pausing a live stream and pausing a track look the same to the element;
    // the room reports PAUSED and picks up from live on the next play.
    if (current.state !== 'STOPPED') { clock(false); keepPlace(); current = { ...current, state: 'PAUSED_PLAYBACK' }; emit() }
  }))
  el.addEventListener('waiting', mine(() => { current = { ...current, state: 'TRANSITIONING' }; emit() }))
  el.addEventListener('ended', mine(() => {
    // An element that failed is moved to its end by the browser and says it has ended, which
    // is the failure's doing and no end; and an end told of after the element was given
    // something new belongs to what it held before.
    if (element.error || !element.ended) return
    const next = rest.shift()
    if (next) { turnTo(next); return }
    // A track that stops well short of its own length has not ended.
    const at = element.currentTime || 0
    if (!coming && at < firstLength - 5 && takenUp(at)) return
    short = 0
    afterEnd(false)
  }))
  el.addEventListener('error', mine(() => {
    if (resting()) return
    // A station's list is often the same stream several ways over, so a
    // failure moves to the next entry before it is called a failure.
    const next = rest.shift()
    if (next) { turnTo(next); return }
    if (!replaced() && !takenUp()) failed()
  }))
  // In the page rather than detached: the element is then inspectable, and a
  // browser treats a document's own media element consistently.
  document.body.appendChild(el)
  return el
}

// What follows the end of a track: at its real end, or CROSS_S seconds short
// of it for a crossfade (`crossing`), when what plays goes on sounding until
// the next track is there to fade under.
function afterEnd(crossing) {
  // One is on its way already, picked before the end or asked for early: that is waited for.
  if (!crossing && coming) { coming.over = true; return undefined }
  // The list's modes come first: one track over again, or the place the
  // shuffled or repeating list goes to next.
  if (!crossing && listed() && repeats() === 'one') {
    element.currentTime = 0
    element.play().catch(() => {})
    current = { ...current, position: 0 }
    emit()
    return undefined
  }
  const to = following()
  if (to !== null) {
    if (to >= 0) return go(to, later(to), { by: crossing ? 'fade' : 'end' })
    if (!crossing) { current = { ...current, state: 'STOPPED' }; emit() }
    return undefined
  }
  // A station serves one track at a time: ask for the next, as a speaker
  // does, rather than falling silent after one song.
  if (nextTrack) return advance(crossing)
  if (!crossing) { current = { ...current, state: 'STOPPED' }; emit() }
  return undefined
}

// Whether something that was cut off under way goes on: its connection gave out, its address has
// run out, or a jump within a song found nothing there to play. It is loaded again, a song to be
// taken up where it was, and by a new address where this one no longer answers (see renewed). A
// song that stops at that place once more is begun from its start, before it is called a failure or
// an end.
function takenUp(at = current.position) {
  const song = placed()
  if (!arrived || lastLoad?.url !== current.url || short >= (song ? 2 : 1)) return false
  short += 1
  shortAt = song ? at : 0
  stale = short === 1 ? performance.now() : null
  // Lost again before it was back at its place, the place is not what was wrong.
  takeUp(song && (short === 1 || resumeAt) ? at : 0)
  return true
}
// Load what is loaded over again, to go on from a place in it.
function takeUp(at) {
  return localOut.load({ ...lastLoad, duration: lastLoad.duration || (placed() ? firstLength : 0),
                         queueIndex: current.queueIndex, inList: current.inList, offset: current.offset, stale, at })
}

// The next song of what serves them one at a time, with no places to name: a station, or a list
// whose playing track was taken out of it. With nothing after it the track plays on, as a
// speaker's does when Next is pressed on the last of its queue. Asked for the sake of a crossfade
// (`fade`), it does too, and why there is nothing is said at its end.
// `why` is what a station may want to know: whether the song came to its end (`next`), or was left
// for the one after it (`skip`), which it may refuse. What was made ready follows an end only.
async function advance(fade = false, why = 'next') {
  const asked = nextTrack
  const mine = want(-1, { fade, more: 0 })
  let more = null
  let ask = asked
  let at = current.program?.item || ''
  let got = why === 'next' && ahead?.of === current.url ? ahead.more : null
  for (;;) {
    if (!got) try { got = await ask({ why, at }) } catch { got = null }
    // A station begun afresh has a way on of its own.
    if (got?.next) ask = got.next
    // Something else may have been asked for while this was in flight, or the station swapped for
    // something else; only the answer to the current one is used.
    if (mine.gone) return undefined
    if (asked !== nextTrack) return cameToNothing(mine)
    if (!more || got?.url) more = got
    // Next pressed again meanwhile is one more song on, asked for once this one is answered: the
    // two asked for at once can both be answered with the same song.
    if (!mine.more || !got?.url) break
    mine.more -= 1
    at = got.program?.item || at
    got = null
  }
  tell(more, fade)
  if (!more || !more.url) return cameToNothing(mine)
  // A station's limit on playing with nobody there: its next song waits for a press.
  if (more.hold) mine.held = true
  // A track of a list says which service it is from; a station's need not.
  return localOut.load({ ...more, service: more.service || current.service, next: ask, turn: mine, came: why })
}
// A station keeps a listener's place through a pause for so long (`program.pause`: five seconds for
// one, an hour for another), and says after that where to go on from. A speaker lets go of the song
// then, and shows the station alone; so does this room.
let pausedAt = 0
let keeping = null
const expired = () => Boolean(current.program?.pause && pausedAt && nextTrack)
  && performance.now() - pausedAt > current.program.pause * 1000
function keepPlace() {
  pausedAt = performance.now()
  clearTimeout(keeping)
  if (!current.program?.pause) return
  keeping = setTimeout(() => { if (current.state === 'PAUSED_PLAYBACK' && !coming && expired()) lapse() }, current.program.pause * 1000 + 100)
}
function lapse(state = current.state) {
  current = { ...current, state, lapsed: Boolean(current.station) }
  emit()
  // Many a favorite says nothing of its station's picture: the service is asked for it.
  const of = lastLoad
  if (current.stationArt || !of?.picture) return
  of.picture().catch(() => '').then((art) => {
    if (!art || of !== lastLoad) return
    lastLoad = { ...of, stationArt: art }
    current = { ...current, stationArt: art }
    emit()
  })
}
async function goOnFrom() {
  const { item } = current.program
  const mine = want()
  lapse('TRANSITIONING')
  const more = await nextTrack({ why: 'resume', at: item }).catch(() => null)
  if (mine.gone) return undefined
  if (more?.url && (!more.program?.same || more.at)) return localOut.load({ ...more, next: more.next || nextTrack, turn: mine })
  tell(more)
  const { held } = mine
  cameToNothing(mine)
  // Refused, or paused again meanwhile, it is asked anew at the next press.
  if (held || (more && !more.url && more.reason !== 'ended')) return undefined
  // The same song, and no word of where in it: it goes on from where it was left.
  pausedAt = 0
  return localOut.play()
}

function detachHls() {
  if (!hls) return
  try { hls.destroy() } catch { /* already gone */ }
  hls = null
}

// The server's list edits, for a list the page holds alone. `index` is the place of the
// track playing (-1 for none); it moves with the track, and is -1 once that track is removed.
// Places count from 0, a move's `insert_before` in the list as it was.
export function editRows(queue, index, edit) {
  const rows = [...queue]
  let at = index
  if (edit.action === 'remove') {
    const i = Number(edit.index)
    if (i < 0 || i >= rows.length) return { queue: rows, index: at }
    rows.splice(i, 1)
    at = at === i ? -1 : at > i ? at - 1 : at
  } else if (edit.action === 'move') {
    const start = Number(edit.start)
    const count = Math.max(1, Number(edit.count) || 1)
    const moved = rows.splice(start, count)
    let before = Number(edit.insert_before)
    if (before > start) before -= count
    before = Math.max(0, Math.min(rows.length, before))
    rows.splice(before, 0, ...moved)
    if (at >= start && at < start + count) at = before + (at - start)
    else if (at >= 0) {
      if (at >= start + count) at -= count
      if (at >= before) at += count
    }
  } else if (edit.action === 'clear') {
    rows.length = 0
    at = -1
  }
  return { queue: rows.map((row, i) => ({ ...row, track_number: i + 1 })), index: at }
}

// Starts for real what a reload brought back, at a place in its list where one was picked.
async function begin(index = -1) {
  const start = replay
  const row = index >= 0 ? current.queue[index] : null
  const mine = want(row ? index : current.inList ? current.queueIndex : -1)
  current = { ...current, state: 'TRANSITIONING' }
  emit()
  replaying = Promise.resolve().then(() => start(row?.uri, row ? index : undefined, mine))
  try { await replaying } catch { /* it came to nothing, below */ } finally { replaying = null }
  cameToNothing(mine)
}

// Play the list's track at a place (from 0), whoever asked: a double-click, or the modes. The
// modes give the places with their turns after it (`after`), and it is passed over for the first
// of those this room can play; one picked by hand plays or is said not to. `by` is what asked: a
// 'press', the 'end' of the track before, or a 'fade' into it. `turn` is something already asked
// for (want) that this is the rest of, and whoever asked for it says when it came to nothing.
async function go(index, after = null, { by = 'press', turn = null } = {}) {
  if (turn?.gone) return undefined
  if (current.restored && replay && current.queue?.[index] && !replaying) return begin(index)
  if (!current.queue?.[index]) return undefined
  const mine = turn || want(index, { fade: by === 'fade' })
  mine.index = index
  if (by === 'press') { current = { ...current, state: 'TRANSITIONING' }; emit() }
  // The list a reload brought back is still being handed to the server, and nothing in it can be
  // asked for until it is.
  if (!turn && replaying) {
    await replaying.catch(() => null)
    if (mine.gone) return undefined
  }
  const nothing = () => (turn ? undefined : cameToNothing(mine))
  const row = current.queue?.[index]
  let asked = jumpTrack
  let back = reopenList
  if (!row || (!asked && !back)) return nothing()
  const beside = !current.inList
  let more = null
  if (asked) { try { more = await asked(index, after, mine) } catch { more = null } }
  if (mine.gone) return undefined
  // Nobody answers for the list: it is handed back as the page shows it, with whatever was added
  // to it or moved, and asked again.
  if (asked && !more && asked === jumpTrack && await handBack?.()) {
    if (mine.gone) return undefined
    asked = jumpTrack
    back = null
    try { more = await asked(index, after, mine) } catch { more = null }
    if (mine.gone) return undefined
  }
  if (asked !== jumpTrack) return nothing()
  if (after) tell(more, by === 'fade')
  if (more && more.url) {
    // Back in the list, whatever was playing beside it: the list's own
    // Next and the track's own service, not the station's.
    return localOut.load({ ...more, service: more.service || (beside ? listService : '') || current.service,
                           next: (beside ? listNext : null) || nextTrack || listNext, inList: true, turn: mine })
  }
  // It would not have the list back, so the list's source is opened again at
  // this track. It is the same list come back, so a shuffled order stands.
  // A track it would not give is another matter: its source would say the same.
  if (back && !more) {
    reopening = true
    try { if (await back(row.uri, mine)) return undefined } finally { reopening = false }
  } else if (!more && by === 'press' && !mine.gone) unplayed?.({ title: row.title, service: current.service, reason: 'no-sound' }, false)
  return nothing()
}

function moveTo(seconds) {
  uncross()
  const el = audio()
  const length = el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : stated
  if (!el || !length) return
  const to = Math.max(0, Math.min(length, Number(seconds) || 0))
  short = 0
  // A song that is being taken up again, or has failed, goes there once it plays.
  if (resumeAt || coming?.anew || el.error) resumeAt = to
  else el.currentTime = to
  current = { ...current, position: Math.floor(resumeAt || el.currentTime) }
  emit()
}

export const localOut = {
  subscribe(listener) {
    listeners.add(listener)
    listener(snapshot())
    return () => listeners.delete(listener)
  },

  get state() {
    return snapshot()
  },

  /** Point the output at a URL and start it. */
  async load({ url, urls = null, title = '', sub = '', artist = '', album = '', art = '',
               service = '', mediaUri = '', station = '', stationArt = '', picture = null, hls: isHls = false, decode = '', next = null,
               queue, queueIndex = -1, jump, session, reopen = null, inList,
               serviceId = 0, itemId = '', fromZone = '', account = '', duration = 0, audioMime = '', audioBitrate = 0, turn = null,
               again = null, stale: aged = null, at = null, quiet = false, program = null, came = '', offset = null }) {
    // What this is the answer to (asking), or a new thing asked for.
    const mine = turn || want()
    if (mine.gone) return
    if (through && direct(url)) {
      const own = await through(url, isHls)
      if (own) {
        url = own
        // What follows it (a pre-roll, then the station) goes the same way.
        urls = urls && [own, ...(await Promise.all(urls.slice(1).map((next) => through(next, false)))).filter(Boolean)]
      }
      if (mine.gone) return
    }
    if (coming === mine) coming = null
    const ready = ahead?.el && ahead.more.url === url && !ahead.el.error ? ahead.el : null
    if (ready) { clearTimeout(ahead.timer); ahead = null } else dropAhead()
    const nth = (loads += 1)
    const { held } = mine
    const able = typeof window !== 'undefined' && readable(url, isHls)
    // The next track of a crossfade starts on an element of its own while the
    // one before it fades out; anything else played ends a fade under way.
    const before = element
    const sounding = element && !element.paused && !element.ended
    if (crossing && crossing === current.url && sounding) handOff()
    else if (ready && sounding && came === 'next') handOff(true)
    else endFade()
    crossedFor = ''
    if (ready) takeOver(ready, able)
    else if (!able && element && element === graphElement) retire()
    const el = audio()
    if (!el) return
    wakeAudio()
    // `undefined` keeps the list already held. A next or a jump within the
    // list answers without it, and so does a station, a stream, or a lone
    // track, which plays beside the list as radio plays beside a speaker's
    // queue: the queue is still there afterwards. Only a new list or Clear
    // Queue replaces it. A list there would be no way back into (no session
    // on the server and no source to open again) does go.
    const fresh = queue !== undefined
    // A new list is shuffled anew, around the track it starts with.
    if (fresh && !reopening) forgetOrder()
    const inIt = inList === undefined ? (fresh ? Boolean(queue) : current.inList) : Boolean(inList)
    const list = fresh ? queue : (inIt || current.session || reopenList ? current.queue : null)
    const kept = !list ? null : (session === undefined ? current.session : session)
    if (jump !== undefined) jumpTrack = jump
    if (fresh && list) { listNext = next; listService = service; reopenList = reopen }
    if (!list) { jumpTrack = null; listNext = null; listService = ''; reopenList = null }
    const within = Boolean(list) && inIt
    // How much of this song has been heard in pieces before this one.
    const anew = mine.anew && title === mine.title
    const heard = offset ?? (anew ? current.offset : program?.part && current.program ? current.offset + (firstLength || current.position) : 0)
    stated = Math.max(0, Math.floor(Number(duration) || 0))
    firstLength = 0
    arrived = false
    broadcast = false
    // A song given a new address goes on from where it was, and anything else begins at its start:
    // a station asked anew has gone on to another song.
    const from = at ?? (anew ? resumeAt : 0)
    if (at === null && !mine.anew) short = 0
    resumeAt = from > 2 ? from : 0
    if (resumeTimer) { clearTimeout(resumeTimer); resumeTimer = null }
    hush(resumeAt > 0)
    // The list is not kept here: Play after Stop keeps whatever list the
    // room holds by then, which an edit may have changed.
    lastLoad = { url, urls, title, sub, artist, album, art, service, mediaUri, station, stationArt, picture, hls: isHls, decode, next,
                 serviceId, itemId, fromZone, account, duration: stated, audioMime, audioBitrate, again, program }
    stale = aged
    nextTrack = next
    replay = null
    quietly = quiet
    current = { ...current, url, title, sub, artist, album, art, service, mediaUri, station, stationArt, lapsed: false, serviceId, itemId, fromZone,
                account, audioMime, audioBitrate, audioPending: Boolean(url), audioCodec: '', audioVariable: null, audioSampleRate: 0, audioBitDepth: 0,
                audioLossless: null, restored: false, readable: able,
                program: program ? { ...program, came, unsaid: !stated } : null, offset: heard,
                position: Math.floor(resumeAt), duration: stated, hasNext: Boolean(next), streamText: '',
                queue: list || null, queueIndex: within ? queueIndex : -1, inList: within, session: kept,
                error: '', state: held ? 'PAUSED_PLAYBACK' : 'TRANSITIONING' }
    if (held) { clock(false); keepPlace() }
    // The level displays hold the analyser they were given; the new element is
    // routed to it, as the one it follows was.
    if (reroute) { reroute = false; if (able) localOut.analyser() }
    emit()
    watchTitle(program ? '' : url, title, isHls)
    readFormat(url, stated, urls || [])
    detachHls()
    rest = (urls || []).slice(1)
    if (isHls && !el.canPlayType('application/vnd.apple.mpegurl')) {
      // Several services publish their stations as HLS -- iHeartRadio does,
      // and Amazon's tracks arrive that way -- and no browser but Safari
      // plays a manifest natively.
      try {
        const { default: Hls } = await import('hls.js')
        if (current.url !== url || el !== element) return
        if (Hls.isSupported()) {
          hls = new Hls({ enableWorker: true })
          // A manifest that will not load leaves the element at readyState 0
          // with no error of its own, so the room would sit on "connecting"
          // for ever. hls.js knows, and says so here.
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data?.fatal && !resting() && (replaced() || !takenUp())) failed()
          })
          hls.on(Hls.Events.LEVEL_LOADED, (_event, data) => { broadcast = Boolean(data?.details?.live) })
          hls.loadSource(url)
          hls.attachMedia(el)
        } else {
          el.src = url
        }
      } catch {
        el.src = url
      }
    } else if (ready) {
      measured()
    } else if (decode) {
      // A song of the music library that few browsers play, most often one in Apple Lossless.
      const { Fed, takenApart } = await import('./sound/player.js').catch(() => ({}))
      if (current.url !== url || el !== element) return
      if (takenApart?.(el, decode)) hls = new Fed(el, url, decode, () => { if (!resting() && (replaced() || !takenUp())) failed() })
      else el.src = url
    } else {
      el.src = url
    }
    // Pause was pressed while it was on its way: it waits at its start.
    if (held && current.url === url && current.state === 'PAUSED_PLAYBACK') return
    lookIn(nth)
    const given = el.src
    try {
      await el.play()
    } catch (exc) {
      // Paused, or taken over by something else, before it was heard: no failure of its own.
      if (exc?.name === 'AbortError' || current.url !== url) return
      if (exc?.name === 'NotAllowedError' && ready && before) {
        alone = true
        endFade()
        takeOver(before, able)
        document.body.appendChild(before)
        before.src = url
        try { await before.play() } catch (again) { if (again?.name === 'NotAllowedError') blocked(); else if (again?.name !== 'AbortError') failed() }
        return
      }
      if (exc?.name !== 'NotAllowedError') {
        // Nor is it one while a station's list has another stream to try.
        if (!rest.length && el.src === given) failed()
        return
      }
      blocked()
    }
  },

  /**
   * From now on play every stream by way of Sonora, `ask(url, hls)` giving its
   * address, and move what is playing over to it, a track at the same place.
   */
  async passThrough(ask) {
    through = ask
    if (coming || !lastLoad || !direct(current.url) || !['PLAYING', 'TRANSITIONING'].includes(current.state)) return
    const at = Number.isFinite(element?.duration) ? element.currentTime : 0
    await localOut.load({ ...lastLoad, queueIndex: current.queueIndex, inList: current.inList, offset: current.offset })
    if (at > 2) moveTo(at)
  },

  /**
   * The analyser the page's audio runs through, for a level display, or null
   * where Web Audio is missing. Routing the element through it is for good:
   * its sound then goes out by way of the context, which is woken whenever
   * the room is played.
   */
  analyser() {
    if (!current.readable) return null
    const el = audio()
    if (!el) return null
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return null
    try {
      if (!audioCtx) {
        audioCtx = new Ctx()
        analyserNode = audioCtx.createAnalyser()
        analyserNode.fftSize = 4096
        analyserNode.smoothingTimeConstant = 0.72
        analyserNode.connect(audioCtx.destination)
        // The channels are only listened to, never played: the splitter's
        // outputs end at their analysers.
        splitterNode = audioCtx.createChannelSplitter(2)
        channelNodes = [0, 1].map((channel) => {
          const node = audioCtx.createAnalyser()
          node.fftSize = 2048
          splitterNode.connect(node, channel)
          return node
        })
      }
      if (graphElement !== el) {
        if (graphSource) { try { graphSource.disconnect() } catch { /* gone with its element */ } }
        graphSource = audioCtx.createMediaElementSource(el)
        graphSource.connect(analyserNode)
        graphSource.connect(splitterNode)
        graphElement = el
      }
    } catch {
      return null
    }
    wakeAudio()
    return analyserNode
  },

  /** The left and right channels' analysers, for level meters, or null. */
  channelAnalysers() {
    return localOut.analyser() ? channelNodes : null
  },

  /**
   * Show what the room last played, stopped, after a reload. `again` starts
   * it for real when Play is pressed.
   */
  restore({ title = '', sub = '', artist = '', album = '', art = '', service = '', serviceId = 0, mediaUri = '', station = '',
            fromZone = '', queue = null, queueIndex = -1, inList, duration = 0 }, again, reopen = null) {
    if (current.url || current.state !== 'STOPPED') return
    replay = again
    // The album's list comes back as it was, stopped; it has no session yet,
    // so a double-click in it or Play starts the album again at that track.
    // `reopen` is the way back into it once a station that was playing
    // beside it has been started again.
    const list = Array.isArray(queue) && queue.length ? queue : null
    const within = Boolean(list) && (inList === undefined ? queueIndex >= 0 : Boolean(inList))
    listNext = null
    listService = ''
    reopenList = list ? reopen : null
    // The service it came from names the room's service badge, and is in its address where it was
    // not kept (a save from before it was); the item's id is not kept, so nothing is asked of the
    // service until it plays again.
    current = { ...current, title, sub, artist, album, art, service, mediaUri, station, restored: true,
                serviceId: Number(serviceId) || Number((/[?&]sid=(\d+)/.exec(mediaUri || '') || [])[1]) || 0,
                itemId: '', fromZone, account: '',
                duration: Number(duration) || 0, position: 0,
                queue: list, queueIndex: within ? queueIndex : -1, inList: within, session: null }
    emit()
  },

  /**
   * Put a track back in place of the one just loaded, keeping the station it came from and what
   * follows it: after a reload a station serves a new song, and the one that was playing is
   * taken up again in its place. If it will not play, the station goes on without it.
   */
  async retake({ url, title = '', sub = '', artist = '', album = '', art = '', duration = 0 }) {
    if (coming || !lastLoad || !url || url === current.url) return
    await localOut.load({ ...lastLoad, url, urls: null, title, sub, artist, album, art, duration,
                          queueIndex: current.queueIndex, inList: current.inList, quiet: true })
  },

  async play() {
    wakeAudio()
    const el = audio()
    // A song on its way plays when it is here, and the one before it plays until then.
    if (coming && !coming.fade) {
      coming.held = false
      if (el && current.url && el.getAttribute('src') && !el.ended && !el.error) {
        if (el.paused) await el.play().catch(() => {})
      } else if (current.state !== 'TRANSITIONING') { current = { ...current, state: 'TRANSITIONING' }; emit() }
      return
    }
    if (el && !current.url && replay) return begin()
    if (!el || !current.url) return
    // Stopped, the element holds no source any more; starting it again is a
    // load of what it last played, as a speaker's Play after Stop is.
    // So is starting an element that failed: it will not play what it holds again.
    // And so is one left where its data ran out, short of the track's end.
    const cutShort = el.ended && firstLength > 0 && el.currentTime < firstLength - 5
    if (((!el.getAttribute('src') && !hls) || el.error || cutShort) && lastLoad) {
      short = 0
      stale = performance.now()
      // A song that lost its connection, paused or playing, goes on from where it was.
      await takeUp(resumeAt || (current.state === 'PAUSED_PLAYBACK' && placed() ? current.position : 0))
      return
    }
    if (el.paused && expired()) { await goOnFrom(); return }
    if (el.paused) stale = performance.now()
    try {
      await el.play()
      // An element already playing says nothing new when asked to play, so a room that had
      // lost track of it is put right here.
      if (!el.paused && !el.ended && current.state !== 'PLAYING' && el.readyState > 2) {
        current = { ...current, state: 'PLAYING', error: '', lapsed: false }
        clock(true)
        emit()
      }
    } catch (exc) {
      // Paused again before it was heard, which is no failure.
      if (exc?.name === 'AbortError') return
      if (exc?.name !== 'NotAllowedError') { failed(); return }
      blocked()
    }
  },

  pause() {
    // The song playing is the one paused, where it is, and not the next.
    uncross()
    const el = audio()
    if (el) el.pause()
    if (!coming) return
    // The next song comes in paused. With the one before it at its end there is no sound to pause,
    // and the room is paused all the same.
    coming.held = true
    clock(false)
    current = { ...current, state: current.url ? 'PAUSED_PLAYBACK' : 'STOPPED' }
    emit()
  },

  stop() {
    endFade()
    letGo()
    dropAhead()
    const el = audio()
    detachHls()
    rest = []
    nextTrack = null
    clock(false)
    if (el) {
      el.pause()
      // Dropping the source ends the connection to the station rather than
      // leaving it buffering in the background.
      el.removeAttribute('src')
      el.load()
    }
    if (titleTimer) { clearTimeout(titleTimer); titleTimer = null }
    // Nothing is loaded now; Play loads it again (lastLoad). A song keeps its
    // length meanwhile, as one stopped on a speaker does.
    stated = 0
    resumeAt = 0
    current = { ...current, state: 'STOPPED', position: 0, hasNext: false, streamText: '' }
    emit()
  },

  /** Move within the current track, where it may be. Seconds; a live stream ignores it. */
  seek(seconds) {
    if (current.program?.seek !== false) moveTo(seconds)
  },

  /**
   * The next track, as the speaker's Next does: the list's next turn under
   * its modes, otherwise whatever the station, book, or list serves next.
   */
  next() {
    // A song its station will not have skipped, an ad for one, plays on.
    if (current.program?.skip === false && !coming) return undefined
    endFade()
    // Something without places is on its way: a station's song, and this is one more of them, or
    // something new, which nothing is known to come after yet.
    if (coming && !coming.fade && coming.index < 0) {
      if (coming.more !== undefined) { coming.more += 1; coming.held = false }
      return undefined
    }
    if (!current.hasNext && !headed()) return undefined
    const to = following()
    if (to === null) return nextTrack ? advance(false, 'skip') : undefined
    return to >= 0 ? go(to, later(to)) : undefined
  },

  /** Crossfade on or off, kept for the next visit as the play mode is. */
  setCrossfade(on) {
    const want = Boolean(on)
    if (want === current.crossfade) return
    current = { ...current, crossfade: want }
    try { window.localStorage.setItem(SAVED_CROSSFADE, want ? '1' : '0') } catch { /* fine */ }
    emit()
  },

  /** One of the speaker's play modes, for the room's list. */
  setPlayMode(mode) {
    if (!MODES.includes(mode) || mode === current.playMode) return
    const was = shuffles()
    current = { ...current, playMode: mode }
    // Shuffle switched on makes its order around the track playing; switched
    // off, the list carries on from that track in its own order.
    if (shuffles() !== was) forgetOrder()
    try { window.localStorage.setItem(SAVED_MODE, mode) } catch { /* fine */ }
    emit()
  },

  /**
   * Play one track of the album or playlist, by its place (from 0): a
   * double-click in the queue, as on a speaker.
   */
  async jump(index, turn = null) {
    endFade()
    // Picked again while it is on its way, it is the one song asked for.
    if (!turn && headed() && coming.index === index && !coming.held) return undefined
    if (shuffles() && current.queue?.[index]) pull(index)
    return go(index, null, { turn })
  },

  /**
   * Something new is about to be asked for in the room's name (an album, a station). What this
   * gives back goes with it to `load` as its `turn`: `gone` is then true if the reader has asked
   * for something else since, or stopped the room, and the answer is not for them any more.
   */
  asking() { return want() },

  /** What was asked for so came to nothing. */
  cameToNothing(turn) { cameToNothing(turn) },

  /**
   * An edit of the album or playlist's list (remove / move, places from 0):
   * the server applies it to its session, so Next and a double-click follow
   * the list as it now is, and answers with the list.
   */
  // A track added to a list the page holds with no session on the server (a list restored
  // with the page): into the page's copy, at the end or after the track playing.
  addRow(row, next = false) {
    const rows = Array.isArray(current.queue) ? [...current.queue] : []
    const at = next && current.queueIndex >= 0 ? current.queueIndex + 1 : rows.length
    rows.splice(at, 0, row)
    const queue = rows.map((r, i) => ({ ...r, track_number: i + 1 }))
    current = { ...current, queue }
    emit()
    return { queue, index: current.queueIndex ?? -1 }
  },

  // The track of the list that is on, as an edit names it to the server: the server's own place is
  // wherever it last answered for, which the room may have let go of.
  place() { return listed() ? { at: current.queueIndex, on: current.queue[current.queueIndex].uri || '' } : {} },

  async editQueue(edit) {
    if (current.session) {
      try {
        const answer = await api.streamQueueEdit(current.session, { ...edit, ...localOut.place() })
        // The server's place is the list's last track played, which is not what
        // plays while a station is on beside the list.
        current = { ...current, queue: answer.queue, queueIndex: answer.playing && current.inList ? answer.index : -1 }
        emit()
        return answer
      } catch (error) {
        // A server that no longer holds the list (it was restarted, or the list sat idle)
        // answers 404; the list the page holds is edited instead, below.
        if (error?.status !== 404) throw error
        current = { ...current, session: '' }
      }
    }
    // No list on the server: a list restored with the page, or one the server let go. The
    // edit is made to the page's own copy, by the server's rules, and the copy is what is
    // shown, kept, and played from (a jump into it opens its source again at that track).
    if (!Array.isArray(current.queue)) throw new Error('nothing to edit')
    const done = editRows(current.queue, current.queueIndex ?? -1, edit)
    current = { ...current, queue: done.queue, queueIndex: done.index }
    emit()
    return { queue: done.queue, index: done.index, playing: done.index >= 0 }
  },

  /**
   * Hold a list the room was handed (Add to Queue, Play Next): shown as its
   * queue, with a double-click following it. `playing` says the track
   * playing is in the list, so Next follows it too; a station playing keeps
   * its own Next, and a room playing nothing starts the list from Play.
   */
  adopt({ session, queue, queueIndex = -1, playing = false, next = null, jump = null, service = '' }) {
    if (jump) jumpTrack = jump
    if (next) listNext = next
    // A list started here has no source of its own to open again.
    if (session !== current.session) { reopenList = null; listService = service }
    if (playing && next) {
      nextTrack = next
      if (lastLoad) lastLoad = { ...lastLoad, next }
    }
    // Play on a room holding a list it has not started begins it where the room stands: on the
    // track it shows, where that track is in the list (a list brought back with the page and
    // handed over again, as adding a song to it does). Otherwise what Play was already going to
    // start, the song a reload brought back, is kept; and a room with neither begins the list at
    // its top, or with the first turn of a shuffled one.
    if (!current.url) {
      const shown = Array.isArray(queue) && queueIndex >= 0 && queueIndex < queue.length ? queueIndex : -1
      if (shown >= 0) replay = async (_uri, _index, turn) => { await go(shown, null, { turn }); return Boolean(current.url) }
      else if (!replay) replay = async (_uri, _index, turn) => { const first = shuffles() ? (playOrder()[0] ?? 0) : 0; await go(first, later(first), { turn }); return Boolean(current.url) }
    }
    current = { ...current, queue, queueIndex, inList: playing || current.inList, session, restored: false,
                hasNext: Boolean(nextTrack) }
    emit()
  },

  /** Clear Queue: the room stops and holds nothing, as a speaker does. */
  async clearQueue() {
    if (current.session) await api.streamQueueEdit(current.session, { action: 'clear' }).catch(() => null)
    localOut.stop()
    nextTrack = null
    jumpTrack = null
    listNext = null
    listService = ''
    reopenList = null
    lastLoad = null
    // What a reload brought back to be played again is cleared with the rest: Play on the
    // empty room starts nothing.
    replay = null
    forgetOrder()
    current = { ...current, url: '', mediaUri: '', title: '', sub: '', artist: '', album: '', art: '', station: '', stationArt: '', lapsed: false,
                service: '', serviceId: 0, itemId: '', fromZone: '', account: '', duration: 0, program: null, offset: 0,
                streamText: '', hasNext: false, restored: false, queue: null, queueIndex: -1, inList: false, session: null }
    emit()
    return true
  },

  /** Save Queue: the list as a Sonos playlist, written through a speaker: a new one, or over
   *  the one named by `objectId`. */
  async saveQueue(title, objectId = '') {
    if (!current.session) throw new Error('nothing to save')
    return api.streamSave(current.session, { title, zone: listZone(current.queue, current.fromZone), object_id: objectId })
  },

  /**
   * Previous, as a player means it: within an album, the track before when
   * this one has barely begun; otherwise back to the top of this one.
   */
  previous() {
    if (current.program?.back === false) return undefined
    uncross()
    // A song on its way has barely begun either.
    const place = standing()
    if (place >= 0 && (headed() || current.position < 3)) {
      // The turns before this one, the last of them first: one this room cannot play is passed over.
      const turns = shuffles() ? playOrder() : current.queue.map((_, i) => i)
      const [to, ...before] = turns.slice(0, Math.max(0, turns.indexOf(place))).reverse()
      if (to !== undefined) return go(to, before)
    }
    if (coming && !coming.fade) return undefined
    const el = audio()
    if (el) { el.currentTime = 0; resumeAt = 0; current = { ...current, position: 0 }; emit() }
    return undefined
  },

  setVolume(level) {
    const clamped = Math.max(0, Math.min(100, Math.round(level)))
    current = { ...current, volume: clamped }
    audio()
    applyLevel()
    saveLevel()
    emit()
  },

  setMute(muted) {
    current = { ...current, muted: Boolean(muted) }
    audio()
    applyLevel()
    saveLevel()
    emit()
  },
}

// The queue panes read the browser room's queue through api.queue.
setBrowserQueue((start = 0, count = 200) => {
  const list = current.queue || []
  return { items: list.slice(start, start + count).map((row) => rowItem(row, current.serviceId, current.fromZone)), total: list.length }
})

setBrowserItem(() => ({ sid: current.url ? current.serviceId : 0, item: current.itemId, zone: current.fromZone, account: current.account }))
