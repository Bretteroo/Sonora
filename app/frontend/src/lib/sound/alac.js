// Apple Lossless, taken apart into samples. Few browsers but Safari play it, and a music
// library may be full of it (sound/player.js).
//
// Written from Apple's own description of the format, which it published with its decoder
// under the Apache License 2.0 (https://github.com/macosforge/alac): a packet holds one
// frame, most often 4096 samples of each channel. The two channels of a pair are mixed into
// one that carries most of the sound and one that carries little, each is predicted from its
// own past by a filter that keeps adjusting itself, and what the prediction missed is
// written in as few bits as it needs.

class Bits {
  constructor(bytes) { this.bytes = bytes; this.at = 0 }

  /** The 32 bits from `at` on, without taking them. */
  word(at = this.at) {
    const b = this.bytes
    const i = at >> 3
    const off = at & 7
    const high = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0
    return off ? ((high << off) | (b[i + 4] >> (8 - off))) >>> 0 : high
  }

  take(n) {
    if (!n) return 0
    const value = this.word() >>> (32 - n)
    this.at += n
    return value
  }

  signed(n) { return (this.take(n) << (32 - n)) >> (32 - n) }

  get left() { return this.bytes.length * 8 - this.at }
}

// What the prediction missed, a number at a time. The width of each is guessed from how large
// those before it were, and a run of zeros is written as its length.
function residuals(bits, out, count, { start, rate, limit, width }) {
  const { bytes } = bits
  const most = (1 << limit) - 1
  let { at } = bits
  let mean = start
  let least = 0
  let n = 0
  while (n < count) {
    let i = at >> 3
    let off = at & 7
    let word = (bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]
    if (off) word = (word << off) | (bytes[i + 4] >> (8 - off))
    let k = 31 - Math.clz32((mean >>> 9) + 3)
    if (k > limit) k = limit
    let value = Math.clz32(~word)
    if (value >= 9) {
      bits.at = at + 9
      value = bits.take(width)
      at = bits.at
    } else {
      at += value + 1
      if (k > 1) {
        const rest = (word << (value + 1)) >>> (32 - k)
        value *= (1 << k) - 1
        at += k - 1
        if (rest >= 2) { value += rest - 1; at += 1 }
      }
    }
    const coded = value + least
    out[n] = (coded >>> 1) ^ -(coded & 1)
    n += 1
    mean = value > 0xFFFF ? 0xFFFF : (Math.imul(rate, coded) + mean - (Math.imul(rate, mean) >>> 9)) >>> 0
    least = 0
    if (mean < 128 && n < count) {
      least = 1
      const wide = Math.clz32(mean) - 24 + ((mean + 16) >> 6)
      i = at >> 3
      off = at & 7
      word = (bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]
      if (off) word = (word << off) | (bytes[i + 4] >> (8 - off))
      let zeros = Math.clz32(~word)
      if (zeros >= 9) {
        bits.at = at + 9
        zeros = bits.take(16)
        at = bits.at
      } else {
        at += zeros + wide
        const rest = (word << (zeros + 1)) >>> (32 - wide)
        zeros *= ((1 << wide) - 1) & most
        if (rest >= 2) { zeros += rest - 1; at += 1 }
      }
      const end = Math.min(count, n + zeros)
      out.fill(0, n, end)
      n = end
      if (zeros >= 65535) least = 0
      mean = 0
    }
  }
  bits.at = at
}

// The samples again, from what was predicted of them and what that missed.
function predicted(missed, out, count, filter, order, width, shift) {
  const up = 32 - width
  out[0] = missed[0]
  if (!order) {
    for (let i = 1; i < count; i += 1) out[i] = missed[i]
    return
  }
  const plain = order === 31 ? count : Math.min(count, order + 1)
  for (let i = 1; i < plain; i += 1) out[i] = ((missed[i] + out[i - 1]) << up) >> up
  if (order === 31) return
  const half = shift ? 1 << (shift - 1) : 0
  for (let i = order + 1; i < count; i += 1) {
    const base = out[i - order - 1]
    let sum = half
    for (let k = 0, at = i - 1; k < order; k += 1, at -= 1) sum = (sum + Math.imul(filter[k], out[at] - base)) | 0
    let error = missed[i]
    out[i] = ((error + base + (sum >> shift)) << up) >> up
    if (error > 0) {
      for (let k = order - 1; k >= 0 && error > 0; k -= 1) {
        const gap = base - out[i - 1 - k]
        if (gap > 0) filter[k] -= 1
        else if (gap < 0) filter[k] += 1
        error -= (order - k) * ((gap < 0 ? -gap : gap) >> shift)
      }
    } else if (error < 0) {
      for (let k = order - 1; k >= 0 && error < 0; k -= 1) {
        const gap = base - out[i - 1 - k]
        if (gap > 0) filter[k] += 1
        else if (gap < 0) filter[k] -= 1
        error -= (order - k) * ((gap > 0 ? -gap : gap) >> shift)
      }
    }
  }
}

/** A decoder for the track whose sample entry holds `cookie`, the 24 bytes ALAC describes itself in. */
export function alac(cookie) {
  const view = new DataView(cookie.buffer, cookie.byteOffset, cookie.byteLength)
  const length = view.getUint32(0)
  const depth = cookie[5]
  const [rate, start, limit, channels] = [cookie[6], cookie[7], cookie[8], cookie[9]]
  const missed = new Int32Array(length)
  const mixed = [new Int32Array(length), new Int32Array(length)]
  // 20 and 32 bits are no size a browser plays, and go out as 24.
  const bits = depth > 16 ? 24 : 16

  function part(from, out, pair) {
    from.at += 16
    const partial = from.take(1)
    const low = from.take(2) * 8
    const raw = from.take(1)
    const count = partial ? from.take(32) : length
    if (count > length) throw new Error('a frame longer than it says')
    const width = depth - low + (pair ? 1 : 0)
    if (raw) {
      for (let i = 0; i < count; i += 1) {
        for (const channel of out) channel[i] = from.signed(depth)
      }
      return count
    }
    const mixBits = from.take(8)
    const mix = from.signed(8)
    const ways = out.map(() => {
      const mode = from.take(4)
      const shift = from.take(4)
      const factor = from.take(3)
      const filter = new Int16Array(from.take(5))
      const order = filter.length
      for (let i = 0; i < order; i += 1) filter[i] = from.signed(16)
      return { mode, shift, factor, filter, order }
    })
    const lows = new Bits(from.bytes)
    lows.at = from.at
    from.at += low * out.length * count
    ways.forEach(({ mode, shift, factor, filter, order }, n) => {
      residuals(from, missed, count, { start, rate: (rate * factor) >> 2, limit, width })
      if (mode) predicted(missed, missed, count, filter, 31, width, 0)
      predicted(missed, mixed[n], count, filter, order, width, shift)
    })
    const [first, second] = mixed
    const [left, right] = out
    if (pair && mix) {
      for (let i = 0; i < count; i += 1) {
        const apart = second[i]
        const one = first[i] + apart - ((mix * apart) >> mixBits)
        left[i] = one
        right[i] = one - apart
      }
    } else {
      left.set(first.subarray(0, count))
      if (pair) right.set(second.subarray(0, count))
    }
    if (low) {
      for (let i = 0; i < count; i += 1) {
        left[i] = (left[i] << low) | lows.take(low)
        if (pair) right[i] = (right[i] << low) | lows.take(low)
      }
    }
    return count
  }

  return {
    channels, bits, rate: view.getUint32(20), length,
    /** One packet's samples: an Int32Array for each channel. */
    decode(packet) {
      // A few bytes more than there are, so that the reader may look past the end.
      const padded = new Uint8Array(packet.length + 8)
      padded.set(packet)
      const from = new Bits(padded)
      const out = []
      let count = 0
      while (out.length < channels && from.at < packet.length * 8) {
        const kind = from.take(3)
        if (kind === 7) break
        if (kind === 4) {
          from.at += 4
          const align = from.take(1)
          let size = from.take(8)
          if (size === 255) size += from.take(8)
          if (align) from.at = (from.at + 7) & ~7
          from.at += size * 8
        } else if (kind === 6) {
          let size = from.take(4)
          if (size === 15) size += from.take(8) - 1
          from.at += size * 8
        } else if (kind === 0 || kind === 1 || kind === 3) {
          const made = Array.from({ length: kind === 1 ? 2 : 1 }, () => new Int32Array(length))
          count = part(from, made, kind === 1)
          out.push(...made)
        } else throw new Error(`a part of kind ${kind}`)
      }
      if (out.length < channels) throw new Error('fewer channels than it says')
      const fit = depth === 20 ? (v) => v << 4 : depth === 32 ? (v) => v >> 8 : null
      return out.map((channel) => (fit ? channel.subarray(0, count).map(fit) : channel.subarray(0, count)))
    },
  }
}
