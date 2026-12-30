// What the page-only room keeps for the next visit is there when the page is: its level, its play mode, and Crossfade.
import { strict as assert } from 'node:assert'
const kept = { 'sonora.browser.crossfade': '1', 'sonora.browser.mode': 'REPEAT_ALL', 'sonora.browser.level': '{"volume":12,"muted":true}' }
globalThis.window = globalThis
globalThis.location = { origin: 'http://sonora.example', href: 'http://sonora.example/' }
globalThis.localStorage = { getItem: (key) => kept[key] ?? null, setItem(key, value) { kept[key] = value } }
globalThis.sessionStorage = globalThis.localStorage
globalThis.addEventListener = () => {}
globalThis.document = { createElement: () => ({ addEventListener() {} }), querySelector: () => null, body: { appendChild() {} } }
const { localOut } = await import('./localOut.js')
const { volume, muted, playMode, crossfade } = localOut.state
assert.deepEqual({ volume, muted, playMode, crossfade }, { volume: 12, muted: true, playMode: 'REPEAT_ALL', crossfade: true })
localOut.setCrossfade(false)
assert.equal(kept['sonora.browser.crossfade'], '0')
console.log('localOutKept: ok')
process.exit(0)
