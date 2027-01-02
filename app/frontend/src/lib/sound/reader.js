// A file on Sonora's server, read a stretch at a time. What was read is kept for a moment, and
// what comes after it is fetched ahead, so that a song seldom waits for it.

const KEPT = 4

export async function reader(url, stretch) {
  const held = new Map()
  async function ask(from) {
    const answer = await fetch(url, { headers: { Range: `bytes=${from}-${from + stretch - 1}` } })
    if (answer.status !== 206) throw new Error(`the server answered ${answer.status}`)
    return { bytes: new Uint8Array(await answer.arrayBuffer()), size: Number((answer.headers.get('Content-Range') || '').split('/')[1]) }
  }
  function part(n) {
    let found = held.get(n)
    if (!found) {
      found = ask(n * stretch)
      // One that failed is asked for again the next time it is wanted.
      found.catch(() => { if (held.get(n) === found) held.delete(n) })
    }
    held.delete(n)
    held.set(n, found)
    while (held.size > KEPT) held.delete(held.keys().next().value)
    return found
  }
  const { size } = await part(0)
  let last = 0
  return {
    size,
    /** `count` bytes from `at`; fewer only at the end of the file. */
    async read(at, count) {
      const end = Math.min(size, at + count)
      const first = Math.floor(at / stretch)
      const to = Math.floor(Math.max(at, end - 1) / stretch)
      const wanted = []
      for (let n = first; n <= to; n += 1) wanted.push(part(n))
      // Read on from one stretch to the next, the one after is wanted soon.
      if (to === last + 1 && (to + 1) * stretch < size) part(to + 1)
      last = to
      const out = first === to ? null : new Uint8Array(Math.max(0, end - at))
      for (let n = first; n <= to; n += 1) {
        const { bytes } = await wanted[n - first]
        const from = Math.max(at, n * stretch) - n * stretch
        const piece = bytes.subarray(from, Math.min(end - n * stretch, bytes.length))
        if (!out) return piece
        out.set(piece, n * stretch + from - at)
      }
      return out
    },
  }
}
