// node frontend/src/lib/cr300motion.check.mjs
// CR300's moving pictures where the graphics card is not to be had: a browser may hand out a context
// that is lost from the start, or lose one before the page is told, and it then makes nothing (null
// for a shader or a program) and throws when it is handed that nothing back. The screen has its
// style's still picture then, and goes on working.
import { startMotion } from '../../../themes/cr300/motion.js'
import { fetchPicture } from '../../../themes/cr300/pictures.js'
import { styleOf } from '../../../themes/cr300/styles.js'

let failed = 0
const ok = (pass, what, detail = '') => { if (!pass) { failed++; console.log(`FAIL ${what}${detail ? `\n      ${detail}` : ''}`) } }

// As much of a page as the engine asks for.
const nothing = () => {}
const listens = { addEventListener: nothing, removeEventListener: nothing }
globalThis.window = { ...listens, devicePixelRatio: 1, matchMedia: () => ({ matches: false, ...listens }) }
globalThis.MutationObserver = class { observe() {} disconnect() {} }
globalThis.requestAnimationFrame = () => 1
globalThis.cancelAnimationFrame = nothing
const flat = new Proxy({}, { set: () => true, get: (_, name) => (
  name === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
    : String(name).startsWith('create') ? () => ({ addColorStop: nothing }) : nothing) })
const canvasOf = (gl) => ({ ...listens, width: 1, height: 1, style: {}, getContext: (kind) => (kind === '2d' ? flat : gl) })
globalThis.document = { hidden: false, createElement: () => canvasOf(null) }
const element = () => ({ ...listens, style: {}, children: [], offsetWidth: 800, offsetHeight: 450, getAttribute: () => 'home', hasAttribute: () => false, toggleAttribute: nothing, setAttribute: nothing,
  removeAttribute: nothing, matches: () => false, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ width: 800, height: 450 }) })
// A context with no card behind it. `told` is whether it owns up to being lost.
const lostContext = (told) => new Proxy({}, { get: (_, name) => {
  if (name === 'isContextLost') return () => told
  if (['shaderSource', 'compileShader', 'attachShader', 'linkProgram'].includes(name)) return (first) => { if (!first) throw new TypeError(`${name}: argument 1 is not an object`) }
  return typeof name === 'string' && /^[A-Z]/.test(name) ? 1 : () => null
} })

const style = styleOf('running-neon')
await fetchPicture(style.motion.picture)
for (const [what, gl] of [['none at all', null], ['one lost from the start', lostContext(true)], ['one lost before the page is told', lostContext(false)]]) {
  const said = []
  try {
    const engine = startMotion({ canvas: canvasOf(gl), was: canvasOf(gl), wrap: element(), oled: element(), onLive: (live) => said.push(live) })
    engine.music({ playing: true, at: 0.5, rate: 0.01 })
    engine.wear(style)
    engine.stop()
    ok(!said.includes(true), `with ${what}, the screen is not told that a picture is up`, JSON.stringify(said))
  } catch (error) { ok(false, `with ${what}, the theme goes on`, String(error)) }
}

if (failed) { console.log(`${failed} failed`); process.exit(1) }
console.log('cr300motion: all passed')
