// Samples as a page's audio element can be fed them: FLAC, in the pieces of an MP4.
//
// A MediaSource takes no plain samples, and FLAC is the one thing without loss that every
// browser lets it take. Nothing is pressed smaller here. FLAC has a way to write samples just
// as they are, which costs next to nothing to make and to read, and the pieces never leave the page.
//
// FLAC: https://www.rfc-editor.org/rfc/rfc9639. In an MP4: https://github.com/xiph/flac/blob/master/doc/isoflac.txt

const sums8 = new Uint8Array(256)
const sums16 = new Uint16Array(256)
for (let i = 0; i < 256; i += 1) {
  let a = i
  let b = i << 8
  for (let n = 0; n < 8; n += 1) {
    a = a & 128 ? (a << 1) ^ 7 : a << 1
    b = b & 32768 ? (b << 1) ^ 0x8005 : b << 1
  }
  sums8[i] = a
  sums16[i] = b
}

const RATES = { 88200: 1, 176400: 2, 192000: 3, 8000: 4, 16000: 5, 22050: 6, 24000: 7, 32000: 8, 44100: 9, 48000: 10, 96000: 11 }

// A number the way UTF-8 writes a letter, which is how a frame says where in the song it is.
function spelled(n) {
  if (n < 128) return [n]
  const out = []
  let left = n
  let room = 64
  do { out.unshift(128 | (left % 64)); left = Math.floor(left / 64); room /= 2 } while (left >= room)
  return [(256 - room * 2) | left, ...out]
}

function frame(samples, from, count, at, { bits, rate }) {
  const wide = bits / 8
  const where = spelled(at)
  const own = RATES[rate]
  const head = [0xFF, 0xF9, 0x70 | (own ?? 13), ((samples.length - 1) << 4) | (bits === 24 ? 12 : 8), ...where, (count - 1) >> 8, (count - 1) & 255]
  if (!own) head.push(rate >> 8, rate & 255)
  head.push(head.reduce((sum, byte) => sums8[sum ^ byte], 0))
  const out = new Uint8Array(head.length + samples.length * (1 + count * wide) + 2)
  out.set(head)
  let to = head.length
  for (const channel of samples) {
    out[to] = 2                     // as it is, and nothing left out
    to += 1
    if (wide === 2) {
      for (let i = from; i < from + count; i += 1) { const v = channel[i]; out[to] = v >> 8; out[to + 1] = v; to += 2 }
    } else {
      for (let i = from; i < from + count; i += 1) { const v = channel[i]; out[to] = v >> 16; out[to + 1] = v >> 8; out[to + 2] = v; to += 3 }
    }
  }
  let sum = 0
  for (let i = 0; i < to; i += 1) sum = ((sum << 8) ^ sums16[(sum >> 8) ^ out[i]]) & 0xFFFF
  out[to] = sum >> 8
  out[to + 1] = sum & 255
  return out
}

const four = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const two = (n) => [(n >> 8) & 255, n & 255]
const letters = (text) => Array.from(text, (c) => c.charCodeAt(0))
const box = (kind, ...parts) => { const inside = parts.flat(); return [...four(8 + inside.length), ...letters(kind), ...inside] }
const zeros = (n) => new Array(n).fill(0)
const SAME = [0, 1, 0, 0, ...zeros(12), 0, 1, 0, 0, ...zeros(12), 64, 0, 0, 0]

export const TYPE = 'audio/mp4; codecs="flac"'

/** How many samples go in a frame at most. */
const LONGEST = 4608

/** Pieces of an MP4 for sound of one kind: what it opens with, and then `piece(samples, at)`
 * for each stretch of it, `at` being how many samples into the song it begins. */
export function pieces({ channels, bits, rate }) {
  const about = [...two(16), ...two(LONGEST), ...zeros(6),
    (rate >> 12) & 255, (rate >> 4) & 255, ((rate & 15) << 4) | ((channels - 1) << 1) | ((bits - 1) >> 4), ((bits - 1) & 15) << 4, ...zeros(4), ...zeros(16)]
  // A rate too high for the place it has is given as the largest even part of it that fits.
  let shown = rate
  while (shown > 65535) shown /= 2
  const entry = box('fLaC', zeros(6), two(1), zeros(8), two(channels), two(bits), zeros(4), two(Math.floor(shown)), zeros(2),
    box('dfLa', zeros(4), [0x80, 0, 0, 34], about))
  const opening = new Uint8Array([
    ...box('ftyp', letters('isom'), four(512), letters('isomiso6mp41')),
    ...box('moov',
      box('mvhd', zeros(12), four(rate), zeros(4), [0, 1, 0, 0, 1, 0], zeros(10), SAME, zeros(24), four(2)),
      box('trak',
        box('tkhd', [0, 0, 0, 3], zeros(8), four(1), zeros(20), [1, 0, 0, 0], SAME, zeros(8)),
        box('mdia',
          box('mdhd', zeros(12), four(rate), zeros(4), [0x55, 0xC4, 0, 0]),
          box('hdlr', zeros(8), letters('soun'), zeros(13)),
          box('minf', box('smhd', zeros(8)), box('dinf', box('dref', zeros(4), four(1), box('url ', [0, 0, 0, 1]))),
            box('stbl', box('stsd', zeros(4), four(1), entry), box('stts', zeros(8)), box('stsc', zeros(8)), box('stsz', zeros(12)), box('stco', zeros(8)))))),
      box('mvex', box('trex', zeros(4), four(1), four(1), zeros(12)))),
  ])
  let number = 0
  return {
    opening,
    piece(samples, at) {
      const frames = []
      const count = samples[0].length
      for (let from = 0; from < count;) {
        // A frame may not be shorter than 16, unless the song ends there.
        const left = count - from
        const size = left > LONGEST && left < LONGEST + 16 ? LONGEST - 16 : Math.min(LONGEST, left)
        frames.push({ size, bytes: frame(samples, from, size, at + from, { bits, rate }) })
        from += size
      }
      number += 1
      const table = frames.flatMap(({ size, bytes }) => [...four(size), ...four(bytes.length)])
      const made = (offset) => box('moof', box('mfhd', zeros(4), four(number)), box('traf',
        box('tfhd', [0, 2, 0, 0], four(1)),
        box('tfdt', [1, 0, 0, 0], four(Math.floor(at / 4294967296)), four(at % 4294967296)),
        box('trun', [0, 0, 3, 1], four(frames.length), four(offset), table)))
      const head = made(made(0).length + 8)
      const size = frames.reduce((sum, { bytes }) => sum + bytes.length, 0)
      const out = new Uint8Array(head.length + 8 + size)
      out.set(head)
      out.set([...four(size + 8), ...letters('mdat')], head.length)
      let to = head.length + 8
      for (const { bytes } of frames) { out.set(bytes, to); to += bytes.length }
      return out
    },
  }
}
