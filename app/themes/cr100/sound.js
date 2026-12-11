import { readPrefs } from './prefs.js'

// The controller's two sounds, both from the one small sounder behind its case.
//
// The click, under every key press and every step of the wheel that moves something: the
// controller sent the sounder a single pulse a few hundred-thousandths of a second long, so what
// was heard was the sounder itself ringing down, not a tone. Made here as one sample-wide impulse
// through a sharp resonance near the tone the same sounder beeped at, dying in a few thousandths
// of a second. The beep, when the controller starts: a square wave at 1,205 hertz for a little
// under a quarter of a second. No recording is used. Silent until the page has been touched, as
// a browser requires, and the click is silent when Click Sound is off.

let context = null
let impulse = null

function audio() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!Ctx) return null
  if (!context) {
    try { context = new Ctx() } catch { return null }
    impulse = context.createBuffer(1, 64, context.sampleRate)
    impulse.getChannelData(0)[0] = 1
  }
  if (context.state === 'suspended') context.resume().catch(() => {})
  return context
}

export function click() {
  if (readPrefs().click === 'off') return
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime
  const source = ctx.createBufferSource()
  source.buffer = impulse
  const ring = ctx.createBiquadFilter()
  ring.type = 'bandpass'
  ring.frequency.value = 2400
  ring.Q.value = 9
  const body = ctx.createBiquadFilter()
  body.type = 'bandpass'
  body.frequency.value = 1205
  body.Q.value = 5
  const gain = ctx.createGain()
  gain.gain.value = 5
  const low = ctx.createGain()
  low.gain.value = 2.2
  source.connect(ring).connect(gain).connect(ctx.destination)
  source.connect(body).connect(low).connect(ctx.destination)
  source.start(now)
}

export function beep(ms = 228) {
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime
  const tone = ctx.createOscillator()
  tone.type = 'square'
  tone.frequency.value = 1205
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.05, now)
  gain.gain.setValueAtTime(0.05, now + ms / 1000 - 0.004)
  gain.gain.linearRampToValueAtTime(0, now + ms / 1000)
  tone.connect(gain).connect(ctx.destination)
  tone.start(now)
  tone.stop(now + ms / 1000)
}

// The controller going into its cradle: a soft knock as it lands and a snap as it seats, a few
// hundredths of a second apart; coming out, the snap alone and quieter. Noise through filters,
// no recording. Silent when Click Sound is off, as the key clicks are.
let rattle = null
function noiseBuffer(ctx) {
  if (!rattle) {
    rattle = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.25), ctx.sampleRate)
    const data = rattle.getChannelData(0)
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
  }
  return rattle
}
function burst(ctx, at, { type, freq, q, peak, decay }) {
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer(ctx)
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
  source.stop(at + decay + 0.02)
}
export function seatSound(lift = false) {
  if (readPrefs().click === 'off') return
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime
  if (!lift) burst(ctx, now, { type: 'lowpass', freq: 220, q: 0.8, peak: 0.9, decay: 0.14 })
  burst(ctx, now + (lift ? 0 : 0.035), { type: 'bandpass', freq: 3100, q: 2.2, peak: lift ? 0.18 : 0.32, decay: 0.035 })
  burst(ctx, now + (lift ? 0.012 : 0.05), { type: 'bandpass', freq: 1500, q: 3, peak: lift ? 0.08 : 0.16, decay: 0.05 })
}

// The cradle, with the controller in it, set down on a wooden tabletop (when the scene is changed):
// the low thud of the solid hitting the table, the table's own hollow knock a little above it, and a
// short bright tick of the hard plastic's edge, no recording used. `weight` is how hard it lands,
// 1 for the first touch and less for each bounce after it. Silent when the controller's sounds are.
export function dropSound(weight = 1) {
  if (readPrefs().click === 'off') return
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
