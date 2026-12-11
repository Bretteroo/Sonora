import { useEffect } from 'react'
import {
  Hct, MaterialDynamicColors, QuantizerCelebi, SchemeTonalSpot, Score, argbFromRgb, hexFromArgb,
} from '@material/material-color-utilities'
import { FADE_MS } from '../../frontend/src/lib/crossfade.js'

// Dynamic color, the Material You way: the playing artwork picks the seed every role in the
// scheme is built from.
//
// The scheme is Material's own, from Material Color Utilities (Apache-2.0): the cover's pixels are
// quantized and scored as Android does, so the seed is a color that is really in the art, and the
// tonal-spot scheme of the 2025 (Expressive) spec turns it into every role at its exact tone, in
// gamut, for light and for dark. Both sets are written into one style element, so the variant
// switch in mg.css keeps working. mg.css carries an OKLCH approximation of the same scheme for the
// moment before this runs. It used to be the scheme: hue and chroma from an average of the cover,
// tones by OKLCH lightness, tertiary turned the wrong way round the wheel.
//
// A change of scheme is faded, never made at once: every role moves from the color it shows to
// its new one over the time a cover takes to fade across to the next (FADE_MS), so the colors and
// the picture change together. The browser does the fading. Each role is registered as a color (a
// custom property it holds only as text jumps from one value to the next), and a transition on the
// root carries all of them. Writing the in-between colors from script, a new sheet every frame,
// had every rule matched again each time and took a frame from about 16 ms to about 40 for as
// long as the fade ran; under the transition a frame takes about 20 (Firefox 153, 1043 elements
// on the page).

export const DYNAMIC_KEY = 'sonora.mg.dynamic'
// Material's baseline seed, the purple of the reference scheme.
const BASELINE = 0xff6750a4

export function readDynamic() {
  try { return window.localStorage.getItem(DYNAMIC_KEY) !== '0' } catch { return true }
}
export function writeDynamic(on) {
  try { window.localStorage.setItem(DYNAMIC_KEY, on ? '1' : '0') } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent('sonora:mgdynamic', { detail: on }))
}

const ROLES = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer', 'inversePrimary',
  'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer',
  'error', 'onError', 'errorContainer', 'onErrorContainer',
  'surface', 'surfaceDim', 'surfaceBright', 'surfaceContainerLowest', 'surfaceContainerLow',
  'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest',
  'onSurface', 'onSurfaceVariant', 'outline', 'outlineVariant', 'inverseSurface', 'inverseOnSurface',
]
const cssName = (role) => `--mg-${role.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`

// A checkbox's check in the scheme's on-primary, as an image: the native checkboxes Material Girl
// restyles (in shared panels such as the alarm editor) draw no glyph of their own once their
// appearance is removed, and a data URI cannot read a custom property.
export function checkGlyph(hex) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'><path d='M4.5 9.3l3 3 6-6.6' fill='none' stroke='${hex}' stroke-width='2'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

// Every role's color for a seed, light and dark, each as [red, green, blue].
const tables = new Map()
function rolesOf(seed) {
  if (!tables.has(seed)) {
    const of = (dark) => {
      const scheme = new SchemeTonalSpot(Hct.fromInt(seed), dark, 0, '2025')
      return ROLES.map((role) => {
        const argb = MaterialDynamicColors[role].getArgb(scheme)
        return [(argb >> 16) & 255, (argb >> 8) & 255, argb & 255]
      })
    }
    tables.set(seed, { light: of(false), dark: of(true) })
  }
  return tables.get(seed)
}

const hex = (color) => `#${color.map((v) => v.toString(16).padStart(2, '0')).join('')}`
const ON_PRIMARY = ROLES.indexOf('onPrimary')
const declarations = (colors) => `${colors.map((color, i) => `${cssName(ROLES[i])}: ${hex(color)};`).join(' ')} --mg-check-glyph: ${checkGlyph(hex(colors[ON_PRIMARY]))};`
const schemeCss = ({ light, dark }) => `:root[data-theme='materialgirl'] { ${declarations(light)} }\n`
  + `:root[data-theme='materialgirl'][data-variant='dark'] { ${declarations(dark)} }`

// The roles as colors. The registration lives in the scheme's own style element, so it comes and
// goes with dynamic color, and the sheet it sits in gives every role a value, so the initial one
// here is never seen.
const REGISTERED = ROLES.map((role) => `@property ${cssName(role)} { syntax: '<color>'; inherits: true; initial-value: #000; }`).join('\n')
// The fade, eased as a cover's is. It is in the sheet only while one scheme gives way to another:
// left there it would also fade the switch between light and dark, which is made at once.
const FADE = `:root[data-theme='materialgirl'] { transition: ${ROLES.map((role) => `${cssName(role)} ${FADE_MS}ms ease-in-out`).join(', ')}; }`

// The scheme the style element holds, and the timer that takes the fade's rule out again.
let shown = null
let settle = 0

function show(seed) {
  let el = document.getElementById('mg-scheme')
  const first = !el || !shown
  if (!el) {
    el = document.createElement('style')
    el.id = 'mg-scheme'
    document.head.appendChild(el)
  }
  const to = rolesOf(seed)
  if (!first && shown === to) return
  clearTimeout(settle)
  shown = to
  const plain = `${REGISTERED}\n${schemeCss(to)}`
  // The first scheme of a visit has nothing to fade from.
  if (first) {
    el.textContent = plain
    return
  }
  el.textContent = `${REGISTERED}\n${FADE}\n${schemeCss(to)}`
  settle = setTimeout(() => { el.textContent = plain }, FADE_MS + 200)
}

function clear() {
  clearTimeout(settle)
  shown = null
  document.getElementById('mg-scheme')?.remove()
}

const seeds = new Map()

// The artwork's seed as Android picks a wallpaper's: its pixels quantized to at most 128 colors
// and scored for how well each would carry a scheme. A cover with nothing usable (gray, black and
// white) gives null, and the baseline stands.
export function seedFromImage(src) {
  if (!src) return Promise.resolve(null)
  if (seeds.has(src)) return Promise.resolve(seeds.get(src))
  return new Promise((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      try {
        const size = 64
        const canvas = document.createElement('canvas')
        canvas.width = size; canvas.height = size
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0, size, size)
        const { data } = ctx.getImageData(0, 0, size, size)
        const pixels = []
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 255) continue
          pixels.push(argbFromRgb(data[i], data[i + 1], data[i + 2]))
        }
        const ranked = Score.score(QuantizerCelebi.quantize(pixels, 128), { desired: 1, fallbackColorARGB: 0, filter: true })
        const seed = ranked[0] ? ranked[0] : null
        seeds.set(src, seed)
        resolve(seed)
      } catch { resolve(null) }
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}

// Builds the scheme from `src`, or from the baseline when there is no art, the art has no usable
// color, or dynamic color is off. Removed when the shell unmounts, so another theme never inherits
// the roles.
export function useDynamicColor(src, enabled) {
  useEffect(() => {
    let canceled = false
    const apply = (seed) => { if (!canceled) show(seed || BASELINE) }
    if (!enabled || !src) apply(null)
    else seedFromImage(src).then(apply)
    return () => { canceled = true }
  }, [src, enabled])
  useEffect(() => clear, [])
}
