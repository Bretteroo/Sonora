// The container Windows Media is kept in: what the sound in it is, and its packets.
//
// Written from Microsoft's published description, the Advanced Systems Format Specification.
// The file is cut into packets of one length. A packet holds one or more payloads, and a
// payload a whole superframe of the sound, several, or a piece of one.

const HEADER = '3026b2758e66cf11a6d900aa0062ce6c'
const FILE = 'a1dcab8c47a9cf118ee400c00c205365'
const STREAM = '9107dcb7b7a9cf118ee600c00c205365'
const AUDIO = '409e69f84d5bcf11a8fd00805f5c442b'
const SPREAD = '50cdc3bf8f61cf118bb200aa00b4e220'
const DATA = '3626b2758e66cf11a6d900aa0062ce6c'

const id = (b, at) => Array.from(b.subarray(at, at + 16), (n) => n.toString(16).padStart(2, '0')).join('')

/** `read(at, count)` gives the file's bytes. Gives back the sound's description, and
 * `packet(n)`, which gives the payloads of one packet: [{object, offset, size, when, data}]. */
export async function readAsf(read, size) {
  const top = await read(0, 30)
  if (id(top, 0) !== HEADER) throw new Error('not one')
  const length = Number(new DataView(top.buffer, top.byteOffset).getBigUint64(16, true))
  const b = await read(0, length + 50)
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const long = (at) => Number(view.getBigUint64(at, true))
  let file = null
  let sound = null
  for (let at = 30; at + 24 <= length;) {
    const kind = id(b, at)
    const own = at + 24
    if (kind === FILE) file = { packets: long(own + 32), plays: long(own + 40) / 1e7, lead: long(own + 56) / 1000, packet: view.getUint32(own + 68, true) }
    if (kind === STREAM && !sound && id(b, own) === AUDIO) {
      const said = own + 54
      const check = view.getUint32(own + 40, true)
      const fixed = said + check
      const spread = id(b, own + 16) === SPREAD && view.getUint32(own + 44, true) >= 8
      sound = {
        stream: view.getUint16(own + 48, true) & 127, tag: view.getUint16(said, true), channels: view.getUint16(said + 2, true),
        rate: view.getUint32(said + 4, true), bitRate: view.getUint32(said + 8, true) * 8, align: view.getUint16(said + 12, true),
        extra: b.slice(said + 18, said + 18 + view.getUint16(said + 16, true)),
        // Pieces of several superframes dealt out in turn, so that losing one packet is heard less.
        span: spread ? b[fixed] : 1, row: spread ? view.getUint16(fixed + 1, true) : 0, chunk: spread ? view.getUint16(fixed + 3, true) : 0,
      }
    }
    at += Math.max(24, long(at + 16))
  }
  if (!file || !sound || id(b, length) !== DATA) throw new Error('nothing to play in it')
  const from = length + 50
  const packets = Math.min(file.packets || Infinity, Math.floor((size - from) / file.packet))

  const number = (v, at, kind) => (kind === 1 ? v.getUint8(at) : kind === 2 ? v.getUint16(at, true) : kind === 3 ? v.getUint32(at, true) : 0)
  const width = [0, 1, 2, 4]

  async function packet(n) {
    const p = await read(from + n * file.packet, file.packet)
    const v = new DataView(p.buffer, p.byteOffset, p.byteLength)
    let at = p[0] & 0x80 ? 1 + (p[0] & 15) : 0
    const kinds = p[at]
    const fields = p[at + 1]
    at += 2
    const said = number(v, at, (kinds >> 5) & 3); at += width[(kinds >> 5) & 3]
    at += width[(kinds >> 1) & 3]
    const empty = number(v, at, (kinds >> 3) & 3); at += width[(kinds >> 3) & 3]
    const sent = v.getUint32(at, true); at += 6
    const end = Math.min(p.length, said || p.length) - empty
    const many = kinds & 1 ? p[at] & 63 : 1
    const sized = kinds & 1 ? p[at] >> 6 : 0
    if (kinds & 1) at += 1
    const found = []
    for (let i = 0; i < many && at < end; i += 1) {
      const stream = p[at] & 127; at += 1
      const object = number(v, at, (fields >> 4) & 3); at += width[(fields >> 4) & 3]
      let offset = number(v, at, (fields >> 2) & 3); at += width[(fields >> 2) & 3]
      const extra = number(v, at, fields & 3); at += width[fields & 3]
      let whole = 0
      let when = sent
      let step = -1
      if (extra === 1) { when = offset; offset = 0; step = p[at] } else if (extra >= 8) { whole = v.getUint32(at, true); when = v.getUint32(at + 4, true) }
      at += extra
      const count = kinds & 1 ? number(v, at, sized) : end - at
      if (kinds & 1) at += width[sized]
      if (stream === sound.stream) {
        // A payload of many small objects, each with its own length ahead of it.
        if (step >= 0) for (let here = at, nth = 0; here < at + count; here += p[here] + 1, nth += 1) {
          found.push({ object: object + nth, offset: 0, size: p[here], when: when + nth * step, data: p.subarray(here + 1, here + 1 + p[here]) })
        } else found.push({ object, offset, size: whole || count, when, data: p.subarray(at, at + count) })
      }
      at += count
    }
    return found
  }

  function apart(object) {
    const { span, row, chunk } = sound
    if (span <= 1 || !chunk || object.length !== row * span) return object
    const out = new Uint8Array(object.length)
    for (let to = 0; to < object.length; to += chunk) {
      const off = to / chunk
      const here = (Math.floor(off / span) + ((off % span) * row) / chunk) * chunk
      out.set(object.subarray(here, here + chunk), to)
    }
    return out
  }

  return { ...sound, packets, lead: file.lead, duration: Math.max(0, file.plays - file.lead), packet, apart }
}

/** The whole objects of the sound from packet `n` on, one after another: {when, data}, in ms and bytes. */
export async function* objects(asf, n = 0) {
  let open = null
  for (let i = n; i < asf.packets; i += 1) {
    for (const piece of await asf.packet(i)) {
      if (piece.offset === 0) open = { object: piece.object, when: piece.when, data: new Uint8Array(piece.size), got: 0 }
      if (!open || open.object !== piece.object || piece.offset !== open.got) { open = null; continue }
      open.data.set(piece.data.subarray(0, open.data.length - open.got), open.got)
      open.got += piece.data.length
      if (open.got >= open.data.length) { yield { when: open.when, data: asf.apart(open.data), packet: i }; open = null }
    }
  }
}
