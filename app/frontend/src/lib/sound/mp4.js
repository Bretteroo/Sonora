// The index of an MP4 that holds one Apple Lossless track: where each packet of it is, and when.

const text = (b, at) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3])
const wide = (view, at) => view.getUint32(at) * 4294967296 + view.getUint32(at + 4)

function* boxes(b, from, to) {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let at = from
  while (at + 8 <= to) {
    let size = view.getUint32(at)
    let head = 8
    if (size === 1) { size = wide(view, at + 8); head = 16 } else if (size === 0) size = to - at
    if (size < head) return
    yield { kind: text(b, at + 4), from: at + head, to: Math.min(to, at + size) }
    at += size
  }
}

function inside(b, box, ...path) {
  let here = box
  for (const kind of path) {
    here = here && [...boxes(b, here.from, here.to)].find((found) => found.kind === kind)
  }
  return here || null
}

/** The `moov` of a file: {bytes, from, to}. `read(at, count)` gives the file's bytes. */
async function index(read, size) {
  let at = 0
  while (at + 8 <= size) {
    const head = await read(at, 16)
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength)
    let length = view.getUint32(0)
    if (length === 1) length = wide(view, 8)
    else if (length === 0) length = size - at
    if (text(head, 4) === 'moov') return { bytes: await read(at, length), from: 8, to: length }
    if (length < 8) break
    at += length
  }
  throw new Error('no index')
}

/** {cookie, scale, packets: {count, at(i) -> [offset, size], when(i) -> time, find(time) -> i}, duration} */
export async function readMp4(read, size) {
  const { bytes: b, ...moov } = await index(read, size)
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  for (const trak of [...boxes(b, moov.from, moov.to)].filter((box) => box.kind === 'trak')) {
    const mdia = inside(b, trak, 'mdia')
    const stbl = mdia && inside(b, mdia, 'minf', 'stbl')
    const stsd = stbl && inside(b, stbl, 'stsd')
    const entry = stsd && [...boxes(b, stsd.from + 8, stsd.to)].find((box) => box.kind === 'alac')
    if (!entry) continue
    // QuickTime's own kind of entry says a little more before what it holds.
    const own = { from: entry.from + 28 + [0, 16, 36][view.getUint16(entry.from + 8)], to: entry.to }
    const config = inside(b, own, 'alac') || inside(b, own, 'wave', 'alac')
    if (!config) throw new Error('no description')
    const mdhd = inside(b, mdia, 'mdhd').from
    const scale = view.getUint32(mdhd + (b[mdhd] === 1 ? 20 : 12))
    const table = (kind) => {
      const box = inside(b, stbl, kind)
      return box ? { at: box.from + 8, count: view.getUint32(box.from + 4) } : null
    }
    const sizes = inside(b, stbl, 'stsz').from
    const same = view.getUint32(sizes + 4)
    const count = view.getUint32(sizes + 8)
    const size_ = (i) => same || view.getUint32(sizes + 12 + i * 4)
    const long = table('co64')
    const chunks = long || table('stco')
    const runs = table('stsc')
    const offsets = new Float64Array(count)
    let packet = 0
    for (let r = 0; r < runs.count && packet < count; r += 1) {
      const first = view.getUint32(runs.at + r * 12)
      const each = view.getUint32(runs.at + r * 12 + 4)
      const last = r + 1 < runs.count ? view.getUint32(runs.at + r * 12 + 12) : chunks.count + 1
      for (let c = first; c < last && packet < count; c += 1) {
        let at = long ? wide(view, chunks.at + (c - 1) * 8) : view.getUint32(chunks.at + (c - 1) * 4)
        for (let n = 0; n < each && packet < count; n += 1) { offsets[packet] = at; at += size_(packet); packet += 1 }
      }
    }
    const times = new Float64Array(count + 1)
    const lengths = table('stts')
    let at = 0
    let when = 0
    for (let r = 0; r < lengths.count; r += 1) {
      const many = view.getUint32(lengths.at + r * 8)
      const length = view.getUint32(lengths.at + r * 8 + 4)
      for (let n = 0; n < many && at < count; n += 1) { times[at] = when; when += length; at += 1 }
    }
    times.fill(when, at)
    return {
      cookie: b.slice(config.from + 4, config.from + 28), scale, duration: when / scale,
      packets: {
        count, at: (i) => [offsets[i], size_(i)], when: (i) => times[i],
        find(time) {
          let low = 0
          let high = count - 1
          while (low < high) { const mid = (low + high + 1) >> 1; if (times[mid] <= time) low = mid; else high = mid - 1 }
          return Math.max(0, low)
        },
      },
    }
  }
  throw new Error('no Apple Lossless in it')
}
