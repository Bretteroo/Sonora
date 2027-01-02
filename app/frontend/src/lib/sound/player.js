// Plays what a browser cannot play itself: a song of the music library in Apple Lossless or
// Windows Media Audio. It is taken apart in a worker and fed to the same audio element that
// plays everything else, so the room's controls, its clock, and its levels know no difference.

import { TYPE } from './flac.js'

// How a browser says it plays one itself, as Safari does Apple Lossless.
const OWN = { alac: 'audio/mp4; codecs="alac"', wma: 'audio/x-ms-wma' }

const Source = typeof window === 'undefined' ? null : window.MediaSource || window.ManagedMediaSource || null

/** Whether `kind` has to be taken apart for this element to play it, and can be. */
export function takenApart(el, kind) {
  return Boolean(OWN[kind]) && !el.canPlayType(OWN[kind]) && Boolean(Source?.isTypeSupported(TYPE))
}

// How far ahead the song is made ready, in seconds and in bytes: a browser holds about 12 MB of
// sound at the least. What was played is let go of after a while.
const AHEAD = 30
const ROOM = 8 * 1024 * 1024
const BEHIND = 20
const LONGEST = 4

export class Fed {
  constructor(el, url, kind, onFail) {
    this.el = el
    this.onFail = onFail
    this.run = 0
    this.asked = false          // whether a piece is on its way
    this.over = false           // whether there is none after those that came
    this.jobs = []              // what is to be done to the buffer, one thing at a time
    this.length = 0.5           // how long the next piece is to be: short at first, to begin soon
    this.ahead = AHEAD
    this.media = new Source()
    this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    this.worker.onmessage = ({ data }) => this.told(data)
    this.worker.onerror = (event) => { event.preventDefault?.(); this.fail(event.message) }
    this.worker.postMessage({ url: new URL(url, window.location.href).href, kind })
    this.opening = new Promise((done) => { this.media.addEventListener('sourceopen', done, { once: true }) })
    this.look = () => this.more()
    this.seek = () => this.sought()
    el.addEventListener('timeupdate', this.look)
    el.addEventListener('waiting', this.look)
    el.addEventListener('seeking', this.seek)
    // One that the system may take back wants it said that the sound goes nowhere else.
    if (Source !== window.MediaSource) el.disableRemotePlayback = true
    this.address = URL.createObjectURL(this.media)
    el.src = this.address
  }

  fail(why) {
    if (!this.worker) return
    console.warn(`this song could not be taken apart: ${why}`)
    this.onFail()
  }

  async told({ failed, opening, duration, weight, run, bytes, over }) {
    if (failed) { this.fail(failed); return }
    if (opening) {
      await this.opening
      if (!this.worker) return
      URL.revokeObjectURL(this.address)
      this.ahead = Math.min(AHEAD, ROOM / weight)
      try {
        this.buffer = this.media.addSourceBuffer(TYPE)
        this.media.duration = duration
      } catch (error) { this.fail(error); return }
      this.buffer.addEventListener('updateend', () => this.work())
      this.buffer.addEventListener('error', () => this.fail('the browser would not have it'))
      this.jobs.push(() => this.buffer.appendBuffer(opening))
      this.work()
      this.start(this.el.currentTime || 0)
      return
    }
    if (run !== this.run) return
    this.asked = false
    this.over = over
    if (bytes) this.jobs.push(() => this.add(bytes))
    if (over) this.jobs.push(() => { if (this.media.readyState === 'open') this.media.endOfStream() })
    this.work()
    this.more()
  }

  start(time) {
    this.run += 1
    this.over = false
    this.asked = true
    this.length = 0.5
    this.worker.postMessage({ run: this.run, from: time, seconds: this.length })
  }

  /** The next thing to be done to the buffer, once the last is. */
  work() {
    if (!this.buffer || this.buffer.updating) return
    const job = this.jobs.shift()
    if (!job) { this.more(); return }
    try { job() } catch (error) { this.fail(error); return }
    if (!this.buffer.updating) this.work()
  }

  add(bytes) {
    try { this.buffer.appendBuffer(bytes) } catch (error) {
      if (error?.name !== 'QuotaExceededError') throw error
      // Full: it is put in once some of the song has been played and let go of.
      this.full = bytes
      this.ahead = Math.max(5, this.ahead / 2)
    }
  }

  held() {
    const { buffered, currentTime } = this.el
    for (let i = 0; i < buffered.length; i += 1) {
      if (buffered.start(i) <= currentTime + 0.05 && buffered.end(i) > currentTime) return buffered.end(i) - currentTime
    }
    return 0
  }

  more() {
    if (!this.buffer || !this.worker || this.buffer.updating || this.jobs.length) return
    const { currentTime, buffered } = this.el
    if (buffered.length && buffered.start(0) < currentTime - BEHIND * 2) {
      this.jobs.push(() => this.buffer.remove(0, currentTime - BEHIND))
      this.work()
      return
    }
    if (this.full) {
      if (this.held() > this.ahead) return
      const bytes = this.full
      this.full = null
      this.jobs.push(() => this.add(bytes))
      this.work()
      return
    }
    if (this.asked || this.over || this.held() > this.ahead) return
    this.asked = true
    this.length = Math.min(LONGEST, this.length * 2, this.ahead / 2)
    this.worker.postMessage({ run: this.run, seconds: this.length })
  }

  sought() {
    if (!this.buffer || this.held() > 0) { this.more(); return }
    const time = this.el.currentTime
    this.jobs = [() => this.buffer.remove(0, Infinity)]
    this.full = null
    this.start(time)
    this.work()
  }

  destroy() {
    const { el, worker } = this
    if (!worker) return
    this.worker = null
    worker.terminate()
    el.removeEventListener('timeupdate', this.look)
    el.removeEventListener('waiting', this.look)
    el.removeEventListener('seeking', this.seek)
    URL.revokeObjectURL(this.address)
    el.removeAttribute('src')
    el.load()
  }
}
