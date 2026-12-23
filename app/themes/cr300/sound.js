import { readPrefs } from './prefs.js'

// The controller's sounds: a short tick under each press of a key on the case and
// each key of the keyboard on its screen, a softer one for each detent of the
// wheel, and the knocks of going into the cradle and being set down. All are made
// here, from bursts of noise through narrow filters with fast decays; no recording
// is used. Set in Settings > Controller Settings, and silent until the page has
// been touched, as a browser requires.

let context = null
let noise = null
let impulse = null

function audio() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!Ctx) return null
  if (!context) {
    try { context = new Ctx() } catch { return null }
    const length = Math.round(context.sampleRate * 0.06)
    noise = context.createBuffer(1, length, context.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
    // One sample at full height and nothing after it: what the wheel's tick is struck from.
    impulse = context.createBuffer(1, 64, context.sampleRate)
    impulse.getChannelData(0)[0] = 1
  }
  if (context.state === 'suspended') context.resume().catch(() => {})
  return context
}

// `kind` is 'down', 'up', or 'key' (a key of the keyboard on the screen); only a press sounds.
// `weight` is how hard. With the sounds set to the keyboard alone, only its keys click.
//
// The two are not the same tick: a key of the case runs about 55 ms around 3 kHz, while a key
// of the on-screen keyboard is a third as long and twice as bright, near 6 kHz.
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

// The controller coming on ("Bloom"): two notes a fifth apart swell from nothing with the octave
// under them, a third joins to make the chord major, a filter opens over the lot, and a glitter
// of small bells falls and rises across it. Oscillators and struck sines; no recording. Only
// with the controller's sounds on, and only where the browser will let the page sound (it will
// not before the page has been touched).
function bootBell(ctx, freq, at, level, decay) {
  // A struck sine with two faint overtones that die sooner.
  for (const [mul, k] of [[1, 1], [2.76, 0.28], [5.4, 0.1]]) {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq * mul
    const gain = ctx.createGain()
    const length = decay / (mul > 1 ? 2 : 1)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level * k, at + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.005 + length)
    osc.connect(gain).connect(ctx.destination)
    osc.start(at)
    osc.stop(at + decay + 0.1)
  }
}
export function bootSound() {
  if (readPrefs().sound !== 'on') return
  const ctx = audio()
  if (!ctx) return
  const go = () => {
    const now = ctx.currentTime + 0.05
    const E3 = 164.81
    const B3 = 246.94
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 0.7
    filter.frequency.setValueAtTime(200, now)
    filter.frequency.exponentialRampToValueAtTime(3000, now + 2.1)
    const out = ctx.createGain()
    out.gain.setValueAtTime(0.0001, now)
    out.gain.exponentialRampToValueAtTime(0.13, now + 1.5)
    out.gain.exponentialRampToValueAtTime(0.078, now + 2.24)
    out.gain.exponentialRampToValueAtTime(0.0001, now + 3.2)
    filter.connect(out).connect(ctx.destination)
    // [pitch, level, when it comes in, detune, wave]
    for (const [freq, level, at, detune, type] of [[E3, 0.55, 0, -6, 'sawtooth'], [E3, 0.55, 0, 6, 'sawtooth'], [B3, 0.45, 0.15, 0, 'sawtooth'],
      [E3 / 2, 0.6, 0, 0, 'triangle'], [E3 * 2 * 1.26, 0.4, 0.9, 0, 'sawtooth']]) {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.detune.value = detune
      osc.frequency.value = freq
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, now + at)
      gain.gain.exponentialRampToValueAtTime(level, now + at + 0.45)
      osc.connect(gain).connect(filter)
      osc.start(now + at)
      osc.stop(now + 3.3)
    }
    // The glitter: down the chord and up again, past where it began.
    const E6 = 1318.51
    ;[1975.53, E6 * 1.26, E6, 987.77, E6, E6 * 1.26, 1975.53, 2637.02].forEach((freq, i) => bootBell(ctx, freq, now + 1.3 + i * 0.085, 0.036, 0.5))
  }
  if (ctx.state === 'running') go()
  else ctx.resume().then(() => { if (ctx.state === 'running') go() }).catch(() => {})
}

/** Wakes the page's sound ahead of a sound that must land on its moment (dropSound): a browser lets a
 *  page's sound start only some way after it is asked, and the first knock was lost to that. */
export function wakeSound() { audio() }

// The wheel's tick, one for each turn that moved something (focus.js turn): it stops at the end of
// a list, so the ear knows the end before the eye does. Made as the CR100 theme makes its click, a single
// sample-wide pulse through sharp resonances, so the two are plainly kin; but this wheel is
// metal on a spring where that one was a sounder behind plastic, so it rings half as high again
// (3,600 hertz over 1,800, where that click is 2,400 over 1,205), more narrowly, and at about
// half the level: a small tick. A fast turn runs them together into a purr, so a tick that
// comes on the heels of another is held under it. Only with the controller's sounds on.
let lastDetent = 0
export function detentSound() {
  if (readPrefs().sound !== 'on') return
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime
  const level = now - lastDetent < 0.045 ? 0.6 : 1
  lastDetent = now
  const source = ctx.createBufferSource()
  source.buffer = impulse
  const ring = ctx.createBiquadFilter()
  ring.type = 'bandpass'
  ring.frequency.value = 3600
  ring.Q.value = 14
  const body = ctx.createBiquadFilter()
  body.type = 'bandpass'
  body.frequency.value = 1800
  body.Q.value = 7
  const high = ctx.createGain()
  high.gain.value = 2.6 * level
  const low = ctx.createGain()
  low.gain.value = 1.1 * level
  source.connect(ring).connect(high).connect(ctx.destination)
  source.connect(body).connect(low).connect(ctx.destination)
  source.start(now)
}
