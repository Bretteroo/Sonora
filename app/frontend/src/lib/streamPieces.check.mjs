// node frontend/src/lib/streamPieces.check.mjs
//
// A browser that leaves HLS to the page (Firefox on a computer) says so whenever it asks for something
// to play, and Sonora then fetches such a stream's pieces: a script's own request for them would tell
// the service the address the page is open at.
import assert from 'node:assert/strict'

const asked = []
globalThis.localStorage = { getItem: () => null }
globalThis.fetch = async (_url, { headers } = {}) => {
  asked.push(headers?.['X-Sonora-Pieces'] || '')
  return { ok: true, status: 200, json: async () => ({}) }
}
for (const [plays, says] of [['', '1'], ['maybe', '']]) {
  globalThis.Audio = class { canPlayType(kind) { return kind === 'application/vnd.apple.mpegurl' ? plays : 'probably' } }
  const { api } = await import(`./api.js?plays=${plays}`)
  asked.length = 0
  await api.streamUrl('x-sonosapi-stream:s1')
  await api.streamNext('session', { why: 'next', at: 'item' })
  await api.streamJump('session', 2)
  await api.streamJump('session', 2, [3])
  await api.state()
  assert.deepEqual(asked, [says, says, says, says, ''])
}
console.log('streamPieces: ok')
