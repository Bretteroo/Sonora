// Takes a file apart away from the page, which goes on moving meanwhile, and hands the sound
// over in pieces as they are asked for (sound/player.js).

import { pieces } from './flac.js'
import { reader } from './reader.js'
import { open } from './sources.js'

// How much of a file is asked for at a time. A Windows Media song is a tenth of a lossless one.
const STRETCH = { alac: 512 * 1024, wma: 96 * 1024 }

let source = null
let mp4 = null
let run = 0
let coming = null
let spare = null

const say = (message, ...moved) => self.postMessage(message, moved)
const failed = (error) => say({ failed: String(error?.message || error) })

// About `seconds` of the song in one piece, as soon as there is that much of it.
async function next(mine, seconds) {
  const taken = []
  let at = null
  let count = 0
  let over = false
  while (count < seconds * source.rate) {
    const got = spare ? { value: spare } : await coming.next()
    spare = null
    if (mine !== run) return
    if (got.done) { over = true; break }
    const { at: here, samples } = got.value
    if (at === null) at = here
    else if (here !== at + count) { spare = got.value; break }
    taken.push(samples)
    count += samples[0].length
  }
  let bytes = null
  if (count) {
    const whole = taken.length === 1 ? taken[0] : taken[0].map((_, channel) => {
      const all = new Int32Array(count)
      let to = 0
      for (const samples of taken) { all.set(samples[channel], to); to += samples[channel].length }
      return all
    })
    bytes = mp4.piece(whole, at)
  }
  say({ run: mine, bytes, over }, ...(bytes ? [bytes.buffer] : []))
}

// One thing at a time, in the order it was asked for.
let turn = Promise.resolve()
self.onmessage = ({ data }) => {
  if (data.run !== undefined && data.run > run) run = data.run
  turn = turn.then(async () => {
    if (data.url) {
      source = await open[data.kind](await reader(data.url, STRETCH[data.kind]))
      mp4 = pieces(source)
      const { rate, channels, bits, duration } = source
      say({ opening: mp4.opening, duration, weight: (rate * channels * bits) / 8 }, mp4.opening.buffer)
      return
    }
    if (data.run !== run) return
    if (data.from !== undefined) { coming = source.from(data.from); spare = null }
    await next(data.run, data.seconds)
  }).catch(failed)
}
