// The two kinds of file the page takes apart, each as one thing to be read from any moment on.

import { alac } from './alac.js'
import { objects, readAsf } from './asf.js'
import { readMp4 } from './mp4.js'
import { wma } from './wma.js'

// For surround sound Apple puts the center first, and FLAC the front two.
const SEATS = { 3: [1, 2, 0], 5: [1, 2, 0, 3, 4], 6: [1, 2, 0, 5, 3, 4] }

async function fromMp4({ read, size }) {
  const { cookie, scale, duration, packets } = await readMp4(read, size)
  const decoder = alac(cookie)
  const { channels, bits, rate } = decoder
  const seats = SEATS[channels]
  return {
    channels, bits, rate, duration,
    /** The song from `time` on, in seconds: {at, samples}, `at` counted in samples. */
    async* from(time) {
      for (let n = packets.find(time * scale); n < packets.count; n += 1) {
        const [at, length] = packets.at(n)
        const samples = decoder.decode(await read(at, length))
        yield { at: Math.round((packets.when(n) * rate) / scale), samples: seats ? seats.map((seat) => samples[seat]) : samples }
      }
    },
  }
}

async function fromAsf({ read, size }) {
  const asf = await readAsf(read, size)
  if (asf.tag !== 0x160 && asf.tag !== 0x161) throw new Error('not a Windows Media sound that is known')
  const decoder = wma({ ...asf, version: asf.tag === 0x160 ? 1 : 2 })
  const { channels, bits, rate, early, late, frame } = decoder
  // Where a superframe's first whole frame belongs, in samples from the song's start.
  const place = (when, into = 0) => Math.round((when / 1000 - asf.lead + into) * rate) - early + late
  const timeOf = async (n) => {
    for await (const { when } of objects(asf, n)) return place(when)
    return Infinity
  }
  // Packets take the same time each only in a file of one bit rate, so the place is closed in on.
  async function packetAt(wanted) {
    let low = 0
    let high = asf.packets - 1
    let guess = Math.floor((wanted / (asf.duration * rate)) * asf.packets)
    for (let tries = 0; low < high && tries < 12; tries += 1) {
      const n = Math.max(low, Math.min(high, guess))
      const here = await timeOf(n)
      if (here > wanted) high = Math.max(low, n - 1)
      else { low = n; if (wanted - here < rate) break }
      guess = tries < 6 && here !== Infinity ? n + Math.round(((wanted - here) / (asf.duration * rate)) * asf.packets) : Math.ceil((low + high) / 2)
      if (guess <= low && here <= wanted) guess = low + 1
    }
    return low
  }
  return {
    channels, bits, rate, duration: Math.max(0, asf.duration - early / rate),
    async* from(time) {
      decoder.reset()
      const wanted = Math.round(time * rate)
      // A frame needs the one before it to be whole.
      const start = wanted > 0 ? await packetAt(wanted - 2 * frame) : 0
      let opening = start === 0 // whether nothing was read yet, and the reading is from the start
      let half = false          // whether the next frame to come out has only half of what belongs in it
      let at = null             // where what comes out of the decoder next belongs
      let heard = start ? null : 0  // how far the song has been given out
      // Each stretch in its place: what is before the song or was given already is left out, and
      // where there is nothing, silence is, as a hole would stop the song.
      function* laid(samples) {
        const count = samples[0].length
        const skip = heard - at
        if (skip < 0) { yield { at: heard, samples: samples.map(() => new Int32Array(-skip)) }; heard = at }
        if (skip < count) { yield { at: heard, samples: samples.map((channel) => channel.subarray(Math.max(0, skip))) }; heard = at + count }
        at += count
      }
      for await (const { when, data } of objects(asf, start)) {
        for (let part = 0; part + asf.align <= data.length; part += asf.align) {
          let samples
          if (at === null) {
            at = opening ? -early : place(when, (part * 8) / asf.bitRate)
            // The first after a start in the middle, as the one before it is missing.
            half = !opening
            opening = false
          }
          try { samples = decoder.decode(data.subarray(part, part + asf.align)) } catch {
            // A damaged stretch. The song goes on after it at its own time.
            decoder.reset()
            at = null
            continue
          }
          if (!samples[0].length) { if (!decoder.begun) at = null; continue }
          if (half) {
            half = false
            if (heard === null) heard = at + frame
            samples = samples.map((channel) => channel.subarray(frame))
            at += frame
            if (!samples[0].length) continue
          }
          yield* laid(samples)
        }
      }
      if (at !== null && heard !== null) yield* laid(decoder.end())
    },
  }
}

export const open = { alac: fromMp4, wma: fromAsf }
