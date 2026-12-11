import { readPrefs } from './prefs.js'

// The controller's click: a short tick under each touch of the screen and each
// press of a key on the case. It is made here, from a burst of noise through a
// narrow filter with a fast decay, about a twentieth of a second long; no
// recording is used. Set in Settings > Controller Settings, and silent until the page
// has been touched, as a browser requires.

let context = null
let noise = null

function audio() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!Ctx) return null
  if (!context) {
    try { context = new Ctx() } catch { return null }
    const length = Math.round(context.sampleRate * 0.06)
    noise = context.createBuffer(1, length, context.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
  }
  if (context.state === 'suspended') context.resume().catch(() => {})
  return context
}

// `kind` is 'down', 'up', or 'key' (a key of the keyboard on the screen); only a press sounds.
// `weight` is how hard: a key of the case a little more than a touch of the screen. With the
// sounds set to the keyboard alone, only its keys click.
//
// The two are not the same tick. Measured off the controller's own recordings, a press of the
// screen runs about 58 ms around 3 kHz, while a key of the on-screen keyboard is a third as
// long and twice as bright, near 6 kHz.
export function keySound(kind = 'down', weight = 1) {
  const wanted = readPrefs().sound
  if (kind === 'up' || wanted === 'off' || (wanted === 'keyboard' && kind !== 'key')) return
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const typed = kind === 'key'
  const now = ctx.currentTime
  const source = ctx.createBufferSource()
  source.buffer = noise
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = typed ? 5800 : 2900
  band.Q.value = typed ? 1.1 : 1.4
  const length = typed ? 0.022 : 0.055
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.22 * Math.min(1.6, Math.max(0.4, weight)), now + 0.002)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + length)
  source.connect(band).connect(gain).connect(ctx.destination)
  source.start(now)
  source.stop(now + length + 0.005)
}

// The controller going into its cradle: a soft knock as it lands and a snap as it seats, a few
// hundredths of a second apart; coming out, the snap alone and quieter. Noise through filters,
// no recording. Only with the controller's sounds on.
function burst(ctx, at, { type, freq, q, peak, decay }) {
  const source = ctx.createBufferSource()
  source.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.frequency.value = freq
  filter.Q.value = q
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.003)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay)
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start(at)
  source.stop(at + Math.min(0.058, decay + 0.01))
}
export function seatSound(lift = false) {
  if (readPrefs().sound !== 'on') return
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime
  if (!lift) burst(ctx, now, { type: 'lowpass', freq: 220, q: 0.8, peak: 0.9, decay: 0.05 })
  burst(ctx, now + (lift ? 0 : 0.03), { type: 'bandpass', freq: 3100, q: 2.2, peak: lift ? 0.18 : 0.32, decay: 0.035 })
  burst(ctx, now + (lift ? 0.012 : 0.045), { type: 'bandpass', freq: 1500, q: 3, peak: lift ? 0.08 : 0.16, decay: 0.045 })
}

// The panel that slides up from the foot of a list, and the one going back down: about a
// quarter of a second of filtered noise, swelling as it arrives and fading as it leaves, with
// the filter sweeping the same way (the controller's own pair run 246 ms around 2.3 kHz).
export function slideSound(out = false) {
  if (readPrefs().sound !== 'on') return
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime
  const span = 0.245
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.Q.value = 0.9
  band.frequency.setValueAtTime(out ? 2900 : 1500, now)
  band.frequency.exponentialRampToValueAtTime(out ? 1500 : 2900, now + span)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  if (out) {
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + span)
  } else {
    gain.gain.exponentialRampToValueAtTime(0.03, now + span * 0.55)
    gain.gain.exponentialRampToValueAtTime(0.12, now + span * 0.85)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + span)
  }
  source.connect(band).connect(gain).connect(ctx.destination)
  source.start(now)
  source.stop(now + span + 0.01)
}

// A track struck out of the queue: a tick, then a body a little lower and longer, the way the
// controller's delete sound is shaped (274 ms, the weight of it a third of the way in).
export function deleteSound() {
  if (readPrefs().sound !== 'on') return
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime
  burst(ctx, now, { type: 'bandpass', freq: 2600, q: 2, peak: 0.1, decay: 0.03 })
  burst(ctx, now + 0.07, { type: 'bandpass', freq: 1400, q: 1.2, peak: 0.34, decay: 0.055 })
  burst(ctx, now + 0.16, { type: 'bandpass', freq: 900, q: 1.6, peak: 0.08, decay: 0.05 })
}

// The cradle, with the controller in it, set down on a wooden tabletop (when the scene is changed):
// the low thud of the solid hitting the table, the table's own hollow knock a little above it, and a
// short bright tick of the hard plastic's edge, no recording used. `weight` is how hard it lands,
// 1 for the first touch and less for each bounce after it. Silent when the controller's sounds are.
export function dropSound(weight = 1) {
  if (readPrefs().sound !== 'on') return
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime
  const w = Math.max(0.05, Math.min(1, weight))
  // The thud: a low tone falling as it dies, as a body settling on a board does.
  const body = ctx.createOscillator()
  body.type = 'sine'
  body.frequency.setValueAtTime(150, now)
  body.frequency.exponentialRampToValueAtTime(82, now + 0.09)
  const bodyGain = ctx.createGain()
  bodyGain.gain.setValueAtTime(0.0001, now)
  bodyGain.gain.exponentialRampToValueAtTime(0.55 * w, now + 0.004)
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12)
  body.connect(bodyGain).connect(ctx.destination)
  body.start(now)
  body.stop(now + 0.14)
  // The table's knock, and the edge's tick.
  burst(ctx, now, { type: 'bandpass', freq: 680, q: 5, peak: 0.5 * w, decay: 0.055 })
  burst(ctx, now + 0.002, { type: 'bandpass', freq: 2300, q: 2.5, peak: 0.16 * w, decay: 0.02 })
}

/** Wakes the page's sound ahead of a sound that must land on its moment (dropSound): a browser lets a
 *  page's sound start only some way after it is asked, and the first knock was lost to that. */
export function wakeSound() { audio() }
