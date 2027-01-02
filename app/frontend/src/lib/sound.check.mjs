// Songs of the music library that few browsers play are taken apart by the page (lib/sound): Apple
// Lossless and Windows Media Audio come out as the samples that went in, from the start or from a
// seek, and go to the browser in FLAC that says the same.
import { readFileSync } from 'node:fs'
import { alac } from './sound/alac.js'
import { pieces } from './sound/flac.js'
import { readMp4 } from './sound/mp4.js'
import { reader } from './sound/reader.js'
import { open } from './sound/sources.js'
import { wma } from './sound/wma.js'

let failures = 0
const ok = (fine, what) => { if (!fine) { failures += 1; console.log(`FAIL ${what}`) } }
const is = (got, want, what) => ok(JSON.stringify(got) === JSON.stringify(want), `${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`)
const sound = (name) => { const bytes = new Uint8Array(readFileSync(new URL(`../../../tests/sounds/${name}`, import.meta.url))); return { size: bytes.length, read: async (at, count) => bytes.subarray(at, at + count) } }
const tone = (hz, loud, rate, full) => (i) => loud * full * Math.sin((2 * Math.PI * hz * i) / rate)
// Everything from `time` on: where it begins, whether each stretch follows the one before, and the samples.
async function all(source, time) {
  const out = Array.from({ length: source.channels }, () => [])
  let first = null
  let next = null
  let joined = true
  for await (const { at, samples } of source.from(time)) {
    first ??= at
    joined = joined && (next === null || next === at)
    next = at + samples[0].length
    samples.forEach((channel, n) => { for (const value of channel) out[n].push(value) })
  }
  return { first, joined, out }
}

// --- Apple Lossless -----------------------------------------------------------------------------

{
  const source = await open.alac(sound('lossless16.m4a'))
  is([source.channels, source.bits, source.rate, source.duration], [2, 16, 44100, 0.6], 'what an Apple Lossless file says it is')
  const { first, joined, out } = await all(source, 0)
  is([first, joined, out[0].length, out[1].length], [0, true, 26460, 26460], 'the whole of it')
  const [left, right] = [tone(440, 0.4, 44100, 32768), tone(1000, 0.3, 44100, 32768)]
  ok(out[0].every((v, i) => Math.abs(v - left(i)) <= 1) && out[1].every((v, i) => Math.abs(v - right(i)) <= 1), 'the samples are the ones that went in')
  const late = await all(source, 0.3)
  ok(late.first <= 13230 && late.first > 13230 - 4096, `a seek begins in the packet it falls in, not at ${late.first}`)
  is(late.out[0], out[0].slice(late.first), 'and sounds as it did in passing')
}
{
  const source = await open.alac(sound('lossless24.m4a'))
  const { out } = await all(source, 0)
  is([source.channels, source.bits, source.rate, out[0].length], [1, 24, 96000, 24000], 'twenty-four bits at 96 kHz, in one channel')
  const want = tone(440, 0.4, 96000, 8388608)
  ok(out[0].every((v, i) => Math.abs(v - want(i)) <= 1), 'with nothing lost of them')
}
{
  // A packet of plain samples, which is what an encoder writes where it can save nothing.
  const cookie = new Uint8Array(24)
  new DataView(cookie.buffer).setUint32(0, 4)
  cookie.set([0, 16, 40, 10, 14, 2], 4)
  const bits = ['001', '0000', '000000000000', '0', '00', '1', ...[1, -2, 300, -32768, 32767, 0, -1, 7].map((v) => (v & 0xFFFF).toString(2).padStart(16, '0')), '111'].join('')
  const packet = Uint8Array.from(bits.match(/.{1,8}/g), (byte) => parseInt(byte.padEnd(8, '0'), 2))
  is(alac(cookie).decode(packet).map((channel) => [...channel]), [[1, 300, 32767, -1], [-2, -32768, 0, 7]], 'samples written as they are')
}
{
  // An index at the end of the file, and one that is not there.
  const file = sound('lossless16.m4a')
  const bytes = await file.read(0, file.size)
  await readMp4(async () => new Uint8Array(16), 16).then(() => ok(false, 'no index is no song'), () => {})
  ok((await readMp4(file.read, file.size)).packets.count === 7, 'every packet is found')
  ok(bytes.length === file.size, 'the file is read as it is')
}

// --- Windows Media Audio ------------------------------------------------------------------------

for (const [name, version] of [['media1.wma', 1], ['media2.wma', 2]]) {
  const source = await open.wma(sound(name))
  is([source.channels, source.bits, source.rate], [2, 16, 44100], `what version ${version} says it is`)
  const { first, joined, out } = await all(source, 0)
  is([first, joined], [0, true], `version ${version} begins at its start and has no holes`)
  // It is not without loss, and begins a fixed while later than the tone did: that is found first.
  const [left, right] = [tone(440, 0.4, 44100, 32768), tone(1000, 0.3, 44100, 32768)]
  const from = 6000
  const close = (samples, want, shift) => { let signal = 0; let noise = 0; for (let i = from; i < from + 12000; i += 1) { signal += want(i + shift) ** 2; noise += (samples[i] - want(i + shift)) ** 2 } return 10 * Math.log10(signal / noise) }
  let best = [-Infinity, 0]
  for (let shift = -4100; shift <= 4100; shift += 1) { const fit = Math.min(close(out[1], right, shift), close(out[0], left, shift)); if (fit > best[0]) best = [fit, shift] }
  ok(best[0] > 30, `version ${version} sounds like what went in: ${best[0].toFixed(0)} dB at ${best[1]}`)
  const late = await all(source, 0.3)
  ok(late.first <= 13230 && late.first > 13230 - 12000, `a seek begins a little before its place, not at ${late.first}`)
  const apart = late.out[0].slice(0, 6000).map((v, i) => Math.abs(v - out[0][late.first + i]))
  // Its packets tell the time in thousandths of a second, so a seek can be that much off.
  let least = Infinity
  for (let shift = -50; shift <= 50; shift += 1) least = Math.min(least, Math.max(...late.out[0].slice(100, 5000).map((v, i) => Math.abs(v - out[0][late.first + 100 + i + shift]))))
  ok(apart.length && least <= 2, `and sounds as it did in passing, ${least} apart`)
}

{
  // The frames of media2.wma after its first, laid out as Microsoft's encoders lay them: most begin
  // in one superframe and end in the next, some of which hold no whole one. In one none begins, and
  // the last frame has no superframe after it.
  const whole = (await all(await open.wma(sound('media2.wma')), 0)).out[0].slice(2048)
  const source = await open.wma(sound('media3.wma'))
  const { first, joined, out } = await all(source, 0)
  is([first, joined, out[0].length], [0, true, whole.length], 'frames that run on come out whole, the last one too')
  ok(out[0].every((v, i) => v === whole[i]), 'and sound as they do each in a superframe of its own')
  for (let time = 0.01; time < 0.5; time += 0.04) {
    const late = await all(source, time)
    const like = (shift) => late.out[0].every((v, i) => v === (whole[late.first + shift + i] ?? v))
    ok(late.joined && late.first <= time * 44100 && late.out[0].length < whole.length - late.first + 250, `a seek to ${time.toFixed(2)} begins before it: at ${late.first}`)
    ok(Array.from({ length: 501 }, (_, i) => i - 250).some(like), `and sounds as it did in passing, from ${time.toFixed(2)} on`)
  }
}
{
  // Four short blocks, written by hand. The right channel comes in with the second of them, and is
  // told to go by its last curve, which was before the reading began.
  const frame = Uint8Array.from('a93b80000825e9bb121e04bd0800'.match(/../g), (byte) => parseInt(byte, 16))
  const [left, right] = wma({ version: 2, channels: 2, rate: 44100, bitRate: 128000, align: frame.length, extra: [0, 0, 0, 0, 5, 0] }).decode(frame)
  ok(left.some(Boolean) && !right.some(Boolean), 'a channel without a curve yet is silent, and the other is heard')
}

// --- as FLAC in an MP4 --------------------------------------------------------------------------

const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength)
const find = (b, kind) => { for (let i = 0; i + 4 <= b.length; i += 1) if (String.fromCharCode(...b.subarray(i, i + 4)) === kind) return i + 4; return -1 }
function unpacked(piece, wide, channels) {
  const v = view(piece)
  const run = find(piece, 'trun')
  const count = v.getUint32(run + 4)
  let at = find(piece, 'moof') - 8 + v.getUint32(run + 8)
  const out = Array.from({ length: channels }, () => [])
  const places = []
  for (let n = 0; n < count; n += 1) {
    const [length, size] = [v.getUint32(run + 12 + n * 8), v.getUint32(run + 16 + n * 8)]
    const frame = piece.subarray(at, at + size)
    let here = 4
    let lead = frame[here]
    here += 1
    if (lead >= 0xC0) { let more = Math.clz32(~(lead << 24)) - 1; lead &= (1 << (6 - more)) - 1; while (more) { lead = lead * 64 + (frame[here] & 63); here += 1; more -= 1 } }
    places.push([lead, length, (frame[here] << 8 | frame[here + 1]) + 1])
    here += (frame[2] & 15) === 13 ? 5 : 3
    for (const channel of out) { here += 1; for (let i = 0; i < length; i += 1) { let value = 0; for (let b = 0; b < wide; b += 1) value = value << 8 | frame[here + b]; channel.push(value << (32 - wide * 8) >> (32 - wide * 8)); here += wide } }
    ok(here + 2 === size, 'a frame is as long as it says')
    at += size
  }
  return { out, places, time: v.getUint32(find(piece, 'tfdt') + 4) * 4294967296 + v.getUint32(find(piece, 'tfdt') + 8) }
}
for (const [bits, rate, channels] of [[16, 44100, 2], [24, 192000, 2], [16, 11025, 1]]) {
  const mp4 = pieces({ channels, bits, rate })
  ok(find(mp4.opening, 'fLaC') > 0 && find(mp4.opening, 'dfLa') > 0, 'it opens by saying it is FLAC')
  const samples = Array.from({ length: channels }, (_, c) => Int32Array.from({ length: 10000 }, (__, i) => ((i * 7919 + c * 31) % 2 ** bits) - 2 ** (bits - 1)))
  const at = 4294967296 + 5
  const { out, places, time } = unpacked(mp4.piece(samples, at), bits / 8, channels)
  is(out.map((channel) => channel.length), samples.map(() => 10000), 'every sample is in it')
  ok(out.every((channel, n) => channel.every((value, i) => value === samples[n][i])), `${bits} bits come back as they were`)
  ok(time === at && places.every(([place, length, said], n) => length === said && place === at + places.slice(0, n).reduce((sum, [, before]) => sum + before, 0)), 'each frame in its place, however late in the song')
}

// --- read a stretch at a time -------------------------------------------------------------------

{
  const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i % 251)
  const asked = []
  let down = false
  globalThis.fetch = async (_url, { headers }) => {
    const [from, to] = headers.Range.slice(6).split('-').map(Number)
    asked.push(from)
    if (down) return { status: 502, headers: new Headers() }
    return { status: 206, headers: new Headers({ 'Content-Range': `bytes ${from}-${to}/1000` }), arrayBuffer: async () => bytes.slice(from, to + 1).buffer }
  }
  const file = await reader('/a', 100)
  is([file.size, [...await file.read(95, 10)], [...await file.read(995, 50)]], [1000, [...bytes.slice(95, 105)], [...bytes.slice(995)]], 'across two stretches, and no further than the end')
  asked.length = 0
  for (let at = 200; at < 500; at += 20) await file.read(at, 20)
  is(asked, [300, 400, 500], 'each stretch is asked for once, and the next ahead of time')
  down = true
  await file.read(700, 10).then(() => ok(false, 'a server that fails is told of'), () => {})
  down = false
  is([...await file.read(700, 3)], [...bytes.slice(700, 703)], 'and asked again')
}

if (failures) process.exit(1)
console.log('sound: all passed')
