// Windows Media Audio, versions 1 and 2, taken apart into samples. No browser plays it, and a
// music library ripped with Windows Media Player is made of it (sound/player.js).
//
// The format is as FFmpeg worked it out, and this is its decoder written again for a page:
// libavcodec/wma.c and wmadec.c, Copyright (c) 2002 The FFmpeg Project, under the GNU Lesser
// General Public License, version 2.1 or later.
//
// The sound is cut into overlapping blocks, and each block is written as how much of every
// pitch is in it (an MDCT). The pitches are in bands. One curve says how loud each band is at
// most, and the rest is small whole numbers, most of them zero, in codes that are shorter for
// those that come up more. At low bit rates, high bands that are as good as noise are written
// only as how loud a noise to make.

import { BANDS, COEFFICIENTS, CRITICAL, CURVES, EXPONENTS, GAINS } from './wmaTables.js'

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
const NOISE = 8192
const SHORTEST = 7

class Bits {
  constructor(bytes, size = bytes.length * 8) { this.bytes = bytes; this.at = 0; this.end = size }

  get left() { return this.end - this.at }

  one() {
    const bit = (this.bytes[this.at >> 3] >> (7 - (this.at & 7))) & 1
    this.at += 1
    return bit
  }

  take(n) {
    let value = 0
    let left = n
    while (left > 0) {
      const free = 8 - (this.at & 7)
      const some = Math.min(free, left)
      value = value * (1 << some) + ((this.bytes[this.at >> 3] >> (free - some)) & ((1 << some) - 1))
      this.at += some
      left -= some
    }
    return value
  }

  /** The number a code stands for, found a bit at a time. */
  code(tree) {
    let node = 0
    do { node = tree[node * 2 + this.one()] } while (node > 0)
    return -node - 1
  }
}

// The codes of a table (wmaTables.js) as a tree: for each node where its two branches go, or,
// below zero, what has been read.
function tree(written) {
  const made = new Int16Array(written.length)
  let nodes = 1
  let code = 0
  for (let i = 0; i < written.length; i += 3) {
    const length = DIGITS.indexOf(written[i])
    const value = DIGITS.indexOf(written[i + 1]) * 62 + DIGITS.indexOf(written[i + 2])
    let node = 0
    for (let bit = 1; bit < length; bit += 1) {
      const side = node * 2 + (Math.floor(code / 2 ** (32 - bit)) & 1)
      if (!made[side]) { made[side] = nodes; nodes += 1 }
      node = made[side]
    }
    made[node * 2 + (Math.floor(code / 2 ** (32 - length)) & 1)] = -value - 1
    code += 2 ** (32 - length)
  }
  return made
}

// What each code of the coefficients stands for: how many zeros come first, and how large it is.
function runs([codes, levels]) {
  const count = codes.length / 3
  const run = new Uint16Array(count)
  const level = new Uint16Array(count)
  let code = 2
  levels.split(',').forEach((many, n) => {
    for (let i = 0; i < Number(many); i += 1) { run[code] = i; level[code] = n + 1; code += 1 }
  })
  return { tree: tree(codes), run, level }
}

// From `n` pitches to 2n samples, by way of a Fourier transform of a quarter of that length.
function transform(n) {
  const quarter = n / 2
  const cos = new Float64Array(quarter)
  const sin = new Float64Array(quarter)
  const turn = new Uint16Array(quarter)
  const wheel = new Float64Array(quarter)
  const bits = Math.log2(quarter)
  for (let i = 0; i < quarter; i += 1) {
    const angle = (Math.PI * (i + 1 / 8)) / n
    cos[i] = -Math.cos(angle)
    sin[i] = -Math.sin(angle)
    for (let b = 0; b < bits; b += 1) if (i & (1 << b)) turn[i] |= 1 << (bits - 1 - b)
    if (i < quarter / 2) { wheel[i * 2] = Math.cos((2 * Math.PI * i) / quarter); wheel[i * 2 + 1] = Math.sin((2 * Math.PI * i) / quarter) }
  }
  const re = new Float64Array(quarter)
  const im = new Float64Array(quarter)
  return (pitches, out) => {
    for (let k = 0; k < quarter; k += 1) {
      const a = pitches[n - 1 - 2 * k]
      const b = pitches[2 * k]
      re[turn[k]] = a * cos[k] - b * sin[k]
      im[turn[k]] = a * sin[k] + b * cos[k]
    }
    for (let half = 1, step = quarter; half < quarter; half *= 2) {
      step /= 2
      for (let from = 0; from < quarter; from += half * 2) {
        for (let i = 0, w = 0; i < half; i += 1, w += step * 2) {
          const x = from + i
          const y = x + half
          const r = re[y] * wheel[w] - im[y] * wheel[w + 1]
          const m = re[y] * wheel[w + 1] + im[y] * wheel[w]
          re[y] = re[x] - r
          im[y] = im[x] - m
          re[x] += r
          im[x] += m
        }
      }
    }
    for (let k = 0; k < quarter; k += 1) {
      const r = im[k] * sin[k] - re[k] * cos[k]
      const m = im[k] * cos[k] + re[k] * sin[k]
      // The middle half comes from here in pairs, and the two ends are its mirror.
      const low = quarter + 2 * k
      const high = quarter + n - 1 - 2 * k
      out[low] = r
      out[high] = m
      if (low < n) out[n - 1 - low] = -r
      else out[3 * n - 1 - low] = r
      if (high < n) out[n - 1 - high] = -m
      else out[3 * n - 1 - high] = m
    }
  }
}

const log2 = (n) => 31 - Math.clz32(n | 1)

/** A decoder for a stream described so: `bitRate` in bits a second, `align` the bytes of one
 * superframe, and `extra` the few bytes the format adds to its description. */
export function wma({ version, channels, rate, bitRate, align, extra }) {
  if (!(channels === 1 || channels === 2) || !(rate > 0 && rate <= 50000) || !bitRate || !align) throw new Error('not one that is known')
  const at = version === 1 ? 2 : 4
  const flags = extra.length >= at + 2 ? extra[at] | (extra[at + 1] << 8) : 0
  const coded = Boolean(flags & 1)
  const reservoir = Boolean(flags & 2)
  const varied = Boolean(flags & 4) && !(version === 2 && extra.length >= 8 && flags === 0xD)

  const frameBits = rate <= 16000 ? 9 : rate <= 22050 || (rate <= 32000 && version === 1) ? 10 : 11
  const frame = 1 << frameBits
  const sizes = varied ? Math.min(((flags >> 3) & 3) + 1 + (bitRate / channels >= 32000 ? 2 : 0), frameBits - SHORTEST) + 1 : 1

  // What is left to noise, and from which pitch up, by the rate and by how many bits there are.
  const near = version === 2 ? [44100, 22050, 16000, 11025, 8000].find((hz) => rate >= hz) || rate : rate
  const each = bitRate / (channels * rate)
  const apart = channels === 2 ? each * 1.6 : each
  const offsetBits = log2(Math.floor((each * frame) / 8 + 0.5)) + 2
  let noisy = true
  let high = rate * 0.5
  if (near === 44100) { if (apart >= 0.61) noisy = false; else high *= 0.4 } else if (near === 22050) {
    if (apart >= 1.16) noisy = false
    else high *= apart >= 0.72 ? 0.7 : 0.6
  } else if (near === 16000) high *= each > 0.5 ? 0.5 : 0.3
  else if (near === 11025) high *= 0.7
  else if (near === 8000) {
    if (each <= 0.625) high *= 0.5
    else if (each > 0.75) noisy = false
    else high *= 0.65
  } else high *= each >= 0.8 ? 0.75 : each >= 0.6 ? 0.6 : 0.5

  const first = version === 1 ? 3 : 0
  // How each length of block is cut up into bands.
  const shapes = Array.from({ length: sizes }, (_, n) => {
    const length = frame >> n
    let bands = []
    const known = version === 2 && frameBits - SHORTEST - n < 3 && BANDS.find(([hz]) => rate >= hz)
    if (known) bands = known[1][frameBits - SHORTEST - n]
    else {
      let last = 0
      for (const hz of CRITICAL) {
        const end = Math.min(length, version === 1 ? Math.floor((length * 2 * hz + (rate >> 1)) / rate)
          : Math.floor((length * 2 * hz + rate * 2) / (4 * rate)) * 4)
        if (version === 1 || end > last) bands.push(end - last)
        if (end >= length) break
        last = end
      }
    }
    const end = (frame - Math.floor((frame * 9) / 100)) >> n
    const start = Math.floor((length * 2 * high) / rate + 0.5)
    const highs = []
    let place = 0
    for (const band of bands) {
      const from = Math.max(place, start)
      place += band
      const to = Math.min(place, end)
      if (to > from) highs.push(to - from)
    }
    const window = Float64Array.from({ length }, (__, i) => Math.sin(((i + 0.5) * Math.PI) / (2 * length)))
    return { length, bands, end, start, highs, window, turn: transform(length) }
  })

  const noise = new Float64Array(NOISE)
  const noiseLevel = coded ? 0.02 : 0.04
  for (let i = 0, seed = 1; i < NOISE; i += 1) {
    seed = (Math.imul(seed, 314159) + 1) | 0
    noise[i] = (seed / 2147483648) * Math.sqrt(3) * noiseLevel
  }
  let noiseAt = 0
  const some = () => { const value = noise[noiseAt]; noiseAt = (noiseAt + 1) & (NOISE - 1); return value }

  const pair = rate >= 32000 ? (apart < 0.72 ? 0 : apart < 1.16 ? 1 : 2) : 2
  const codes = [runs(COEFFICIENTS[pair * 2]), runs(COEFFICIENTS[pair * 2 + 1])]
  const exponentTree = coded ? tree(EXPONENTS) : null
  const gainTree = noisy ? tree(GAINS) : null
  const waves = coded ? null : Float64Array.from({ length: frame }, (_, i) => 2 * Math.cos((Math.PI * i) / frame))

  const parts = Array.from({ length: channels }, () => ({
    out: new Float64Array(frame * 2), curve: new Float64Array(frame), most: 1, curveSize: 0, known: false,
    numbers: new Int32Array(frame), pitches: new Float64Array(frame), here: false, coded: [], gains: [], count: 0 }))
  const block = new Float64Array(frame * 2)

  let bits = null
  let fresh = true          // whether the lengths of blocks are told from the start
  let before = 0
  let now = 0
  let next = 0
  let kept = new Uint8Array(0)
  let keptSkip = 0

  function curveOf(part, shape) {
    const { curve } = part
    let most = 0
    if (!coded) {
      const points = CURVES.map((table, i) => table[bits.take(i === 0 || i >= 8 ? 3 : 4)])
      for (let i = 0; i < shape.length; i += 1) {
        let p = 0.5
        let q = 0.5
        for (let j = 1; j < points.length; j += 2) {
          q *= waves[i] - points[j - 1]
          p *= waves[i] - points[j]
        }
        curve[i] = (p * p * (2 - waves[i]) + q * q * (2 + waves[i])) ** -0.25
        if (curve[i] > most) most = curve[i]
      }
      part.most = most
      return
    }
    let place = 0
    let band = 0
    let loud = 36
    const fill = () => {
      const value = 10 ** (loud / 16)
      if (value > most) most = value
      curve.fill(value, place, place + shape.bands[band])
      place += shape.bands[band]
      band += 1
    }
    if (version === 1) { loud = bits.take(5) + 10; fill() }
    while (place < shape.length && band < shape.bands.length) {
      loud += bits.code(exponentTree) - 60
      if (loud < -60 || loud > 95) throw new Error('louder than there is')
      fill()
    }
    part.most = most
  }

  function numbersOf(part, { tree: codeTree, run, level }, count, length, wide) {
    const { numbers } = part
    numbers.fill(0, 0, length)
    let i = 0
    for (; i < count; i += 1) {
      const code = bits.code(codeTree)
      if (code === 1) break
      let value
      if (code > 1) { i += run[code]; value = level[code] } else { value = bits.take(wide); i += bits.take(frameBits) }
      numbers[i & (length - 1)] = bits.one() ? value : -value
    }
    if (i > count) throw new Error('more than fits')
  }

  function pitchesOf(part, shape, size, loud) {
    const { curve, curveSize, numbers, pitches } = part
    const on = (i) => curve[(i << size) >> curveSize]
    const scale = (1 / (shape.length / 2)) * (version === 1 ? Math.sqrt(shape.length / 2) : 1)
    const plain = (10 ** (loud * 0.05) / part.most) * scale
    if (!noisy) {
      pitches.fill(0, 0, shape.length)
      for (let i = 0; i < part.count; i += 1) if (numbers[i]) pitches[first + i] = numbers[i] * on(i) * plain
      return
    }
    for (let i = 0; i < first; i += 1) pitches[i] = some() * on(i) * plain
    const powers = []
    let from = (shape.start << size) >> curveSize
    let last = 0
    shape.highs.forEach((count, n) => {
      if (part.coded[n]) {
        let sum = 0
        for (let i = 0; i < count; i += 1) sum += curve[from + ((i << size) >> curveSize)] ** 2
        powers[n] = sum / count
        last = n
      }
      from += (count << size) >> curveSize
    })
    from = (first << size) >> curveSize
    let place = first
    let number = 0
    for (let n = -1; n < shape.highs.length; n += 1) {
      const count = n < 0 ? shape.start - first : shape.highs[n]
      if (n >= 0 && part.coded[n]) {
        const mute = ((Math.sqrt(powers[n] / powers[last]) * 10 ** (part.gains[n] * 0.05)) / (part.most * noiseLevel)) * scale
        for (let i = 0; i < count; i += 1) pitches[place + i] = some() * curve[from + ((i << size) >> curveSize)] * mute
      } else {
        for (let i = 0; i < count; i += 1) pitches[place + i] = (numbers[number + i] + some()) * curve[from + ((i << size) >> curveSize)] * plain
        number += count
      }
      place += count
      from += (count << size) >> curveSize
    }
    const top = plain * curve[from + (-(1 << size) >> curveSize)]
    for (; place < shape.length; place += 1) pitches[place] = some() * top
  }

  // A block among its neighbors: where two meet, one fades out as the other fades in, over the
  // length of the shorter.
  function lay(out, from, shape) {
    const { length } = shape
    const ahead = shapes[Math.max(before, now)]
    let gap = (length - ahead.length) / 2
    for (let i = 0; i < ahead.length; i += 1) out[from + gap + i] += block[gap + i] * ahead.window[i]
    for (let i = gap + ahead.length; i < length; i += 1) out[from + i] = block[i]
    const after = shapes[Math.max(next, now)]
    gap = (length - after.length) / 2
    const half = from + length
    for (let i = 0; i < gap; i += 1) out[half + i] = block[length + i]
    for (let i = 0; i < after.length; i += 1) out[half + gap + i] = block[length + gap + i] * after.window[after.length - 1 - i]
    out.fill(0, half + gap + after.length, half + length)
  }

  function blockAt(place) {
    if (varied) {
      const wide = log2(sizes - 1) + 1
      if (fresh) { fresh = false; before = bits.take(wide); now = bits.take(wide) } else { before = now; now = next }
      next = bits.take(wide)
      if (before >= sizes || now >= sizes || next >= sizes) throw new Error('a block of no known length')
    }
    const shape = shapes[now]
    if (place + shape.length > frame) throw new Error('a block too many')
    const joined = channels === 2 && bits.one()
    let any = false
    for (const part of parts) { part.here = Boolean(bits.one()); any = any || part.here }
    if (any) {
      let loud = 1
      let more
      do {
        if (bits.left < 7) throw new Error('it ends here')
        more = bits.take(7)
        loud += more
      } while (more === 127)
      const wide = loud < 15 ? 13 : loud < 32 ? 12 : loud < 40 ? 11 : loud < 45 ? 10 : 9
      const sounding = parts.filter((part) => part.here)
      for (const part of sounding) {
        part.count = shape.end - first
        if (noisy) {
          part.coded = shape.highs.map((count) => {
            const left = bits.one()
            if (left) part.count -= count
            return left
          })
        }
      }
      if (noisy) {
        for (const part of sounding) {
          let gain = null
          part.gains = part.coded.map((left) => {
            if (left) gain = gain === null ? bits.take(7) - 19 : gain + bits.code(gainTree) - 18
            return gain
          })
        }
      }
      if (now === 0 || bits.one()) {
        for (const part of sounding) { curveOf(part, shape); part.curveSize = now; part.known = true }
      }
      parts.forEach((part, n) => {
        if (part.here) numbersOf(part, codes[n === 1 && joined ? 1 : 0], part.count, shape.length, wide)
        if (version === 1 && channels === 2) bits.at = (bits.at + 7) & ~7
      })
      for (const part of sounding) {
        // One that goes by its last curve is silent if that was before the reading started.
        if (part.known) pitchesOf(part, shape, now, loud)
        else part.pitches.fill(0, 0, shape.length)
      }
      if (joined && parts[1].here) {
        const [one, two] = parts
        if (!one.here) { one.pitches.fill(0, 0, shape.length); one.here = true }
        for (let i = 0; i < shape.length; i += 1) {
          const sum = one.pitches[i]
          const difference = two.pitches[i]
          one.pitches[i] = sum + difference
          two.pitches[i] = sum - difference
        }
      }
    }
    parts.forEach((part, n) => {
      if (part.here) shape.turn(part.pitches, block)
      // With the two joined, a second that is silent is the same as the first.
      else if (!(joined && n === 1)) block.fill(0, 0, shape.length * 2)
      lay(part.out, frame / 2 + place - shape.length / 2, shape)
    })
    return shape.length
  }

  function frameInto(out, from) {
    for (let place = 0; place < frame;) place += blockAt(place)
    parts.forEach((part, n) => {
      const samples = out[n]
      for (let i = 0; i < frame; i += 1) samples[from + i] = Math.max(-32768, Math.min(32767, Math.round(part.out[i])))
      part.out.copyWithin(0, frame)
      part.out.fill(0, frame)
    })
  }

  const blank = (many) => parts.map(() => new Int32Array(many * frame))

  return {
    channels, bits: 16, rate, frame,
    /** How many samples come out before the sound itself begins. */
    early: frame * 2,
    /** How long after the time a superframe is given the first whole frame of it belongs, where
     * it is where the reading starts: one may begin with the end of a frame from before. */
    late: reservoir ? frame * 2 : 0,
    /** Whether a frame has begun that the next superframe ends. */
    get begun() { return kept.length > 0 },
    /** One superframe's samples: an Int32Array for each channel, which may be empty. */
    decode(packet) {
      bits = new Bits(packet, Math.min(packet.length, align) * 8)
      if (!reservoir) { const out = blank(1); frameInto(out, 0); return out }
      // It says how many frames begin in it, and how many of its bits are the end of one that began
      // before. The last to begin is only whole with the next superframe. Where none begins, what
      // comes after that end is nothing.
      bits.at += 4
      const begins = bits.take(4)
      const rest = bits.take(offsetBits + 3)
      if (rest > bits.left) throw new Error('more than it holds')
      const out = blank((kept.length ? 1 : 0) + Math.max(0, begins - 1))
      const start = bits.at
      let from = 0
      if (kept.length) {
        // The end of the frame the last superframe left off in.
        const whole = new Uint8Array(kept.length + ((rest + 7) >> 3) + 8)
        whole.set(kept)
        for (let i = 0, left = rest; left > 0; i += 1, left -= 8) whole[kept.length + i] = bits.take(Math.min(8, left)) << Math.max(0, 8 - left)
        const spare = bits
        bits = new Bits(whole, kept.length * 8 + rest)
        bits.at = keptSkip
        frameInto(out, from)
        bits = spare
        from += frame
      }
      bits.at = start + rest
      fresh = true
      for (let n = 1; n < begins; n += 1) { frameInto(out, from); from += frame }
      keptSkip = bits.at & 7
      kept = begins ? packet.slice(bits.at >> 3, align) : new Uint8Array(0)
      return out
    },
    /** What is still to sound after the last of it. */
    end() {
      const out = blank(kept.length ? 2 : 1)
      let from = 0
      if (kept.length) {
        // The last frame to begin has no superframe after it. It is whole already, or never will be.
        const before = parts.map((part) => part.out.slice())
        bits = new Bits(kept)
        bits.at = keptSkip
        try { frameInto(out, 0) } catch { bits.at = Infinity }
        if (bits.left < 0) parts.forEach((part, n) => part.out.set(before[n]))
        else from = frame
      }
      return parts.map((part, n) => {
        for (let i = 0; i < frame; i += 1) out[n][from + i] = Math.max(-32768, Math.min(32767, Math.round(part.out[i])))
        return out[n].subarray(0, from + frame)
      })
    },
    /** Forget what came before, to go on from somewhere else. */
    reset() {
      kept = new Uint8Array(0)
      keptSkip = 0
      fresh = true
      for (const part of parts) { part.out.fill(0); part.known = false }
    },
  }
}
