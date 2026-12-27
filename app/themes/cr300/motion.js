// What draws a style in motion (styles.js): one picture under everything on the screen, drawn by
// the graphics card (pictures.js) thirty times a second, and staged to whatever the screen is
// showing. Nothing here knows about React: MotionWall.jsx hands it the canvas and tells it what
// plays, and it reads the rest off the screen itself.
//
// What it tells a picture, besides the time:
//   - which page is up: a list on the lens, a page that is all words, or one that has the whole
//     picture to itself (the clock; Now Playing with its list put away; the screen at rest in
//     its cradle);
//   - where the cover of what plays stands on the Now Playing page, so a picture can be staged
//     about it (a record half out of its sleeve, a lamp trained on it, snow lying along its top),
//     and where it stands among the rooms at Home: in some, while the music plays, rings go out from it;
//   - how far through its song the music is, and whether it plays at all: paused, a picture slows
//     almost to a stop, and a record stops turning;
//   - how many rows of a list have gone by under the wheel or a finger, so that what is near in a
//     picture passes quicker than what is far; a turn of the wheel stirs the picture, too, and it
//     settles again when the wheel rests. Nothing else carries it: a page that opens or closes
//     leaves the picture where it is, whatever row it begins on, and one set about the cover stays
//     where it was when the page has none;
//   - a number for the day, so each day has hills and a sky of its own, and the cover of what
//     plays: as a soft field of color for the pictures made of it, as two or three of its
//     colors for the ones lit by it, and as the cover itself (a hundred and twenty-eight points
//     across) for the ones that draw with it;
//   - what time it is here, for one with a clock in it, and which way the sun is from the earth, for
//     one with the earth in it.
//
// Nothing in a picture starts over. Another room brought into view, or another song begun, and
// whatever was moving goes on from where it was: only the colors taken from the cover change, and
// they go from the old to the new by degrees. A new song in the room in view has its moment
// besides (a flare of the lights, a brighter beam), and a picture that is of the music itself
// goes over to another figure for it (u_tune).
//
// A style that stands still may have a picture as well (styles.js, `drawn`). It is drawn once, told
// nothing of the above, and nothing runs after that until the screen is shown at another size.
//
// The screen's own surfaces (the lens as glass, the row on the line, a page of words) are not
// drawn here but laid over the picture by the stylesheet, where their edges stay sharp however
// coarsely the picture under them is drawn; this only says which of them are wanted.

import { VERTEX, programOf, pictureOf, fetchPicture } from './pictures.js'
import { paintOf } from './styles.js'
import { sunlight } from './sunlight.js'
import { FADE_MS } from '../../frontend/src/lib/crossfade.js'

// A record turns at 33 1/3 while the music plays (pictures.js, Long Play).
const RPM = 100 / 3
const W = 800
const H = 450
const FRAME_MS = 1000 / 30
const SIDE = 32                 // the cover, as a field of color: this many points each way
const FINE = 128                // and as itself, for the pictures that draw with it
const OVER_S = 1.4              // how long one cover takes to give way to the next in those, in seconds, where no cover on the page sets the pace
const HELD_MS = 3000            // how long a new cover is kept back for the page's own to begin changing
const WRAP_MS = 1600            // how long the picture takes to fade from over itself when its clock starts over
const SLOW_S = 0.6              // how long a record takes to come out of its sleeve or go back in, in seconds
const RING_R = 74              // half the side of the cover among the rooms at Home, in the screen's pixels
const HUE_S = 0.55              // how quickly the colors taken from a cover go over to another's, in seconds
const WRAP = 4 * 3600           // the picture's clock starts over after this long, under a fade
const COMING_MS = 150           // how long the last picture stays up for one that has to be fetched
// A still picture is drawn this many times, each this far aside (in points of the canvas), and the
// whole laid together, which makes its edges smooth. The first alone does for the moment it takes.
const ASIDE = [[1, -3], [-1, 3], [5, 1], [-3, -5], [-5, 5], [-7, -1], [3, 7], [7, -7]].map(([x, y]) => [x / 16, y / 16])
const STILL_DAY = 431.7         // the day it always is in one
const LOOK_MS = 1500            // how often the screen is looked at, to see if it is another size
const COVER = '.c3-layer, .c3-menu, .c3-kbpage, .c3-sliderpop-layer'
/** The wheel says so here when it turns (focus.js): how many stops, and which way. */
export const TURN_EVENT = 'sonora:c3turn'
/** And a list, when rows of it have gone by under the wheel or a finger: how many, and which way. */
export const ROWS_EVENT = 'sonora:c3rows'
const SWAY = 1 / 15             // how far a row carries the picture, as an angle: a quarter turn brings it to the end of its way
const LEASH = 3                 // how many rows it lets the list get ahead, however fast that goes by

// --- color ----------------------------------------------------------------------------------
const toLight = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const lightOf = (hex) => [1, 3, 5].map((i) => toLight(parseInt(hex.slice(i, i + 2), 16) / 255))
function hslLight(h, s, l) {
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return [f(0), f(8), f(4)].map(toLight)
}

// --- the cover ------------------------------------------------------------------------------
// Read once for each: its colors as a soft field, the two or three hues that stand out in it,
// and how light the lightest of the field is.
const COVERS = new Map()
function blur(data) {
  let from = new Float32Array(data.length)
  for (let i = 0; i < data.length; i += 1) from[i] = data[i]
  let to = new Float32Array(data.length)
  const at = (v) => Math.max(0, Math.min(SIDE - 1, v))
  for (let pass = 0; pass < 2; pass += 1) {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      for (let y = 0; y < SIDE; y += 1) {
        for (let x = 0; x < SIDE; x += 1) {
          for (let c = 0; c < 3; c += 1) {
            let sum = 0
            for (let k = -2; k <= 2; k += 1) sum += from[(at(y + k * dy) * SIDE + at(x + k * dx)) * 4 + c]
            to[(y * SIDE + x) * 4 + c] = sum / 5
          }
        }
      }
      [from, to] = [to, from]
    }
  }
  const out = new Uint8Array(data.length)
  let most = 0
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c += 1) out[i + c] = Math.round(from[i + c])
    out[i + 3] = 255
    most = Math.max(most, 0.2126 * (from[i] / 255) ** 2.2 + 0.7152 * (from[i + 1] / 255) ** 2.2 + 0.0722 * (from[i + 2] / 255) ** 2.2)
  }
  return { pixels: out, most }
}
// Twelve bins round the color wheel, each point weighing in by how vivid and how light it is:
// the heaviest, then the heaviest of those well away from it, and so on.
function huesOf(data) {
  const bins = Array.from({ length: 12 }, () => ({ w: 0, x: 0, y: 0, s: 0 }))
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255]
    const max = Math.max(r, g, b)
    const d = max - Math.min(r, g, b)
    if (d < 0.12 || max < 0.2) continue
    const h = (((max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) + 360) % 360
    const w = (d / max) * d * (0.4 + max)
    const bin = bins[Math.floor(h / 30) % 12]
    bin.w += w; bin.x += Math.cos((h * Math.PI) / 180) * w; bin.y += Math.sin((h * Math.PI) / 180) * w; bin.s += (d / max) * w
  }
  const found = []
  const taken = new Set()
  for (let n = 0; n < 3; n += 1) {
    let best = -1
    bins.forEach((bin, i) => { if (!taken.has(i) && bin.w > (found.length ? 0.5 : 1.2) && (best < 0 || bin.w > bins[best].w)) best = i })
    if (best < 0) break
    const bin = bins[best]
    found.push({ h: ((Math.atan2(bin.y, bin.x) * 180) / Math.PI + 360) % 360, s: Math.max(0.35, Math.min(1, bin.s / bin.w)) })
    for (const near of [-1, 0, 1]) taken.add((best + near + 12) % 12)
  }
  return found
}
function readCover(url) {
  if (!url) return Promise.resolve(null)
  if (COVERS.has(url)) return Promise.resolve(COVERS.get(url))
  return new Promise((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    const done = (found) => {
      if (COVERS.size > 24) COVERS.clear()
      COVERS.set(url, found)
      resolve(found)
    }
    img.onload = () => {
      try {
        const c = document.createElement('canvas')
        c.width = SIDE; c.height = SIDE
        const g = c.getContext('2d', { willReadFrequently: true })
        const side = Math.min(img.naturalWidth, img.naturalHeight)
        g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIDE, SIDE)
        const { data } = g.getImageData(0, 0, SIDE, SIDE)
        const big = document.createElement('canvas')
        big.width = FINE; big.height = FINE
        const bg = big.getContext('2d', { willReadFrequently: true })
        bg.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, FINE, FINE)
        done({ ...blur(data), hues: huesOf(data), sharp: new Uint8Array(bg.getImageData(0, 0, FINE, FINE).data) })
      } catch { done(null) }
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}
// With nothing playing, a field made of the style's own colors stands in for a cover.
function standIn(colors) {
  const from = colors.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)))
  const data = new Uint8ClampedArray(SIDE * SIDE * 4)
  for (let y = 0; y < SIDE; y += 1) {
    for (let x = 0; x < SIDE; x += 1) {
      const [u, v] = [x / (SIDE - 1), y / (SIDE - 1)]
      for (let c = 0; c < 3; c += 1) {
        data[(y * SIDE + x) * 4 + c] = (from[0][c] * (1 - u) + from[1][c] * u) * (1 - v) + (from[2][c] * (1 - u) + from[3 % from.length][c] * u) * v
      }
      data[(y * SIDE + x) * 4 + 3] = 255
    }
  }
  return { ...blur(data), hues: [], sharp: standInSharp(colors) }
}
// And a picture of them to draw with: the same four colors as a ground, with a few discs and
// rings of them on it, so that what folds, tiles, or prints a cover has shapes to work on.
function standInSharp(colors) {
  const c = document.createElement('canvas')
  c.width = FINE; c.height = FINE
  const g = c.getContext('2d', { willReadFrequently: true })
  const wash = g.createLinearGradient(0, 0, FINE, FINE)
  wash.addColorStop(0, colors[0]); wash.addColorStop(1, colors[1 % colors.length])
  g.fillStyle = wash
  g.fillRect(0, 0, FINE, FINE)
  const shapes = [[0.3, 0.34, 0.26, 2, false], [0.72, 0.62, 0.3, 3, false], [0.62, 0.24, 0.13, 0, false], [0.24, 0.78, 0.16, 1, false], [0.5, 0.5, 0.42, 2, true], [0.82, 0.86, 0.1, 3, true]]
  for (const [x, y, r, pick, ring] of shapes) {
    g.beginPath()
    g.arc(x * FINE, y * FINE, r * FINE, 0, 2 * Math.PI)
    if (ring) { g.lineWidth = 0.035 * FINE; g.strokeStyle = colors[pick % colors.length]; g.stroke() } else { g.fillStyle = colors[pick % colors.length]; g.fill() }
  }
  return new Uint8Array(g.getImageData(0, 0, FINE, FINE).data)
}

// --- the engine -----------------------------------------------------------------------------
// How far a record stands out of its sleeve (pictures.js, Long Play), in the screen's pixels: half
// out of the cover at its usual size, and most of the way in beside a cover grown large, so that it
// stops short of the song's words.
const sleeved = (art) => {
  const big = Math.min(1, Math.max(0, (art.r - 84) / 66))
  return art.r * (0.94 - 0.66 * big * big * (3 - 2 * big))
}
const ease = (from, to, dt, tau) => from + (to - from) * (1 - Math.exp(-dt / tau))
// A number for a name: the same name, the same number.
function numberOf(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) }
  return ((h >>> 0) % 99991) / 99.991
}
// A number for the day, read once: where the hills stand and the clouds lie is the day's, and
// no room or song moves them.
function dayNumber() {
  const day = new Date()
  return numberOf(`${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`)
}

// The time of day here, in seconds since midnight.
function timeOfDay() {
  const d = new Date()
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000
}
// A canvas to copy the picture onto. On a phone it is kept in ordinary memory and not on the
// graphics card: there Firefox gave a new canvas the last one's memory, and had it on the screen
// before the new picture was in it, so that going from one style to the next showed, for a moment,
// the style before them both.
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
const paper = (canvas) => canvas.getContext('2d', { willReadFrequently: TOUCH })
// How many figures a picture of the music itself has to draw (pictures.js, the oscilloscope's).
const FIGURES = 5

/** Starts drawing on `canvas`, a child of `wrap`, itself in the screen `oled`. `was` is a second
 *  canvas over the first, for the picture to fade from over itself the once in hours that its
 *  clock starts over, and for a still picture to be laid together on. `onLive(true)` once a
 *  picture is on the screen, `onLive(false)` if none can be (no graphics card to draw with, or a
 *  picture it will not take): the screen then wears the style's still picture.
 *  Returns `wear(style)`, `hours(twelve)`, `subject({ cover, song, room })`,
 *  `music({ playing, at, rate })`, `gentle(bool)`, and `stop()`. */
export function startMotion({ canvas, was, wrap, oled, onLive = () => {} }) {
  let gl = null
  let texture = null
  // The cover itself, and the one before it, which it takes the place of by degrees.
  let sleeve = null
  let sleeveWas = null
  let photo = null        // the style's photograph, if it brings one
  let photoOf = ''        // the address it was read from
  let photoOn = 0         // and whether it came
  let print = { of: '', image: null } // the one last fetched, until the card has it
  let sleeveBytes = null
  let wasBytes = null
  let over = 1
  let overFor = OVER_S
  // A new song's cover, read and waiting for the cover on the page to begin fading to it.
  let held = null
  let heldAt = 0
  // The page's own cover, fading to a new picture: when that was last seen, and the fade itself
  // while the picture here is going over with it.
  let fadeSeen = -1e9
  let lead = null
  const programs = new Map()
  let style = null
  let wanted = null       // the style last asked for, which may be waiting for its picture
  let waiting = 0
  let look = null
  let pic = null
  let live = false
  let stopped = false
  let lost = false
  let raf = 0
  let last = 0
  let clock = 60
  let spin = 0          // a record's turn, in radians, kept within one turn
  let grade = 1
  let slow = { n: 0, sum: 0 }
  let sized = 0
  let laid = 0            // how many times over the still picture has been drawn
  let begun = 0           // and when the first of them was
  let fresh = true        // whether the picture has yet to be put in its place (put)
  let gentle = false
  // What is wanted, and where each has got to on its way there.
  const want = { lens: 0, quiet: 0, band: false, rows: 0, gone: 0, art: null, ring: null, playing: 0 }
  const now = { lens: 0, playing: 0, progress: 0.5, toward: 0.5, rows: 0, gone: 0, stir: 0, moment: 0, art: 0, about: 0, out: 0, ax: 110, ay: 132, ar: 84, ring: 0, rx: 152, ry: 243, rr: RING_R }
  const seed = dayNumber()
  let twelve = true       // whether a clock goes round every twelve hours here, or twenty-four
  // The figure a picture of the music draws, the one it drew before, and how far it has gone
  // over from that one to this (0 to 1).
  const tune = { now: Math.floor(seed) % FIGURES, was: 0, over: 1 }
  let artEl = null
  let ringEl = null
  let dirty = true
  let dark = false
  let song = { at: null, rate: 0, stamp: 0 }
  let subject = { cover: '', song: '', room: '' }
  let cover = null        // what was read of the cover in use, or null for none
  let asked = 0
  // The style's six colors and the cover as a field of color: where each is going, and where
  // each has got to on its way there, which is what is drawn.
  let colors = null
  let shown = null
  let field = null
  let fieldNow = null
  let fieldMoving = false
  const fieldBytes = new Uint8Array(SIDE * SIDE * 4)
  let gain = 1
  let first = true

  const report = (ok) => { if (live !== ok) { live = ok; onLive(ok) } }

  function build() {
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' })
    // A browser whose graphics card is not to be had may hand out a context that is lost already. It
    // makes nothing, and the screen has its style's still picture, as where there is none at all.
    if (gl?.isContextLost()) gl = null
    if (!gl) return false
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const make = () => {
      const made = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, made)
      for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value)
      return made
    }
    sleeve = make()
    sleeveWas = make()
    texture = make()
    photo = make()
    photoOf = ''
    photoOn = 0
    programs.clear()
    return true
  }

  function programFor(name) {
    if (programs.has(name)) return programs.get(name)
    const picture = pictureOf(name)
    let made = null
    if (picture) {
      const shader = (type, text) => {
        const s = gl.createShader(type)
        // (None, once the context is lost, which it can be before the page is told.)
        if (!s) return null
        gl.shaderSource(s, text)
        gl.compileShader(s)
        if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s
        console.warn(`cr300 motion: ${name} would not compile:\n${gl.getShaderInfoLog(s)}`)
        return null
      }
      const [v, f] = [shader(gl.VERTEX_SHADER, VERTEX), shader(gl.FRAGMENT_SHADER, programOf(picture))]
      const program = v && f ? gl.createProgram() : null
      if (program) {
        gl.attachShader(program, v)
        gl.attachShader(program, f)
        gl.bindAttribLocation(program, 0, 'a_at')
        gl.linkProgram(program)
        if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
          const at = {}
          for (const u of ['res', 'time', 'page', 'move', 'place', 'art', 'ring', 'spin', 'seed', 'hours', 'sun', 'tune', 'look', 'rim', 'ground', 'c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'cover', 'coverLook', 'sleeve', 'sleeveWas', 'photo', 'photoOn', 'shift']) at[u] = gl.getUniformLocation(program, `u_${u}`)
          made = { program, at }
        } else console.warn(`cr300 motion: ${name} would not link:\n${gl.getProgramInfoLog(program)}`)
      }
    }
    programs.set(name, made)
    return made
  }

  // The style's six colors, with those it takes from the cover put in their places.
  function recolor() {
    if (!look) return
    colors = look.colors.map(lightOf)
    const hues = cover?.hues || []
    for (const [slot, pick, l, s] of look.cover?.slots || []) {
      if (!hues.length) continue
      const hue = hues[pick % hues.length]
      colors[slot] = hslLight(hue.h, Math.min(1, hue.s * s), l)
    }
  }
  // The cover as a field of color, and how far its light is to be lifted.
  function refield() {
    if (!look) return
    field = cover || standIn(look.cover?.idle || look.colors)
    look.gain = Math.min(8, (look.cover?.reach || 1) * look.peak / Math.max(field.most, 0.004))
    // The cover's own light brought up to full, for a picture that prints with it on a light ground.
    look.norm = Math.min(6, 1 / Math.max(field.most, 0.05))
    fieldMoving = true
    if (field.sharp && field.sharp !== sleeveBytes) {
      wasBytes = sleeveBytes || field.sharp
      sleeveBytes = field.sharp
      over = 0
      uploadSleeve()
    }
  }
  function uploadSleeve() {
    if (!gl || !sleeveBytes) return
    for (const [unit, made, bytes] of [[gl.TEXTURE1, sleeve, sleeveBytes], [gl.TEXTURE2, sleeveWas, wasBytes || sleeveBytes]]) {
      gl.activeTexture(unit)
      gl.bindTexture(gl.TEXTURE_2D, made)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FINE, FINE, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    }
    gl.activeTexture(gl.TEXTURE0)
  }
  // A photograph the style's picture paints from. It is fetched before the picture is drawn, as the
  // picture itself is; one that does not come is done without.
  const fetchPhoto = (url) => new Promise((done) => {
    const image = new Image()
    image.onload = () => done(image)
    image.onerror = () => done(null)
    image.src = url
  })
  // It is given to the card once, with mipmaps, so that the picture can ask for it as soft as it
  // likes. It must be a power of two each way. `round`: its left edge meets its right, as a map of a
  // globe's does. `gray`: it is all one channel, and is kept as one, in a quarter of the room.
  function usePhoto({ image: url = '', round = false, gray = false }) {
    if (photoOf === url) return
    const { image } = print
    print = { of: '', image: null }
    photoOf = url
    photoOn = url && image ? 1 : 0
    if (!photoOn) return
    const kind = gray ? gl.LUMINANCE : gl.RGBA
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, photo)
    gl.texImage2D(gl.TEXTURE_2D, 0, kind, kind, gl.UNSIGNED_BYTE, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, round ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.activeTexture(gl.TEXTURE0)
  }
  function upload() {
    if (!gl || !fieldNow) return
    for (let i = 0; i < fieldBytes.length; i += 1) fieldBytes[i] = fieldNow[i]
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIDE, SIDE, 0, gl.RGBA, gl.UNSIGNED_BYTE, fieldBytes)
  }
  // The colors as they are to be, drawn at once: for a style just put on, and for the first
  // cover it is told of.
  function settle() {
    if (!colors || !field) return
    shown = colors.map((c) => [...c])
    fieldNow = Float32Array.from(field.pixels)
    fieldMoving = false
    gain = look.gain
    over = 1
    upload()
  }
  // Each a little nearer to where it is going. The field is thirty-two points a side: small
  // enough to be gone over, and handed to the graphics card again, at every frame it changes in.
  function blend(dt) {
    if (!shown || !fieldNow) { settle(); return }
    const k = 1 - Math.exp(-dt / HUE_S)
    for (let i = 0; i < shown.length; i += 1) for (let c = 0; c < 3; c += 1) shown[i][c] += (colors[i][c] - shown[i][c]) * k
    gain += (look.gain - gain) * k
    // In step with the page's cover, it is that fade's own clock that is read.
    const led = lead?.playState === 'running' ? Number(lead.currentTime) / FADE_MS : null
    if (led == null) lead = null
    over = led != null && Number.isFinite(led) ? Math.min(1, Math.max(0, led)) : Math.min(1, over + dt / overFor)
    if (!fieldMoving) return
    let far = 0
    for (let i = 0; i < fieldNow.length; i += 1) {
      const d = field.pixels[i] - fieldNow[i]
      fieldNow[i] += d * k
      if (d > far) far = d; else if (-d > far) far = -d
    }
    if (far < 0.6) { fieldNow.set(field.pixels); fieldMoving = false }
    if (look.cover?.image) upload()
  }

  function resize() {
    const r = oled.getBoundingClientRect()
    const scale = (Math.hypot(r.width, r.height) / Math.hypot(W, H)) * (window.devicePixelRatio || 1)
    const q = look?.still ? Math.max(0.5, Math.min(2, scale || 1)) : Math.max(0.5, Math.min(1.5, scale || 1)) * (pic?.fine ? 1 : 0.5) * grade
    const [w, h] = [Math.max(160, Math.round(W * q)), Math.max(90, Math.round(H * q))]
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; laid = 0 }
  }

  // Which page is up, read off the screen whenever it has changed.
  function readPage() {
    dirty = false
    dark = oled.hasAttribute('data-dark')
    const layer = oled.querySelector(':scope > .c3-oled-layer')
    const covers = layer ? [...layer.children].filter((el) => el.matches(COVER) && !el.hasAttribute('data-exiting') && el.getClientRects().length > 0) : []
    const top = covers[covers.length - 1] || null
    const main = oled.querySelector(':scope > .c3-main')
    const program = oled.getAttribute('data-program') || ''
    const quiet = top ? top.matches('.c3-kbpage, .c3-sliderpop-layer') || Boolean(top.matches('.c3-layer') && top.querySelector('.c3-wiz-wide'))
      : Boolean(main?.querySelector('.c3-library[data-kb]'))
    // The screen at rest in its cradle, and Now Playing with its list put away, have the whole
    // picture to themselves, as the clock has.
    const rest = oled.hasAttribute('data-rest')
    const staged = rest || (oled.hasAttribute('data-stage') && !top)
    const lens = !quiet && !staged && !(program === 'clock' && !top)
    want.lens = lens ? 1 : 0
    want.quiet = quiet ? 1 : 0
    want.band = lens && !oled.hasAttribute('data-c3-off')
    artEl = (rest ? oled.querySelector(':scope > .c3-asleep') : top || main)?.querySelector('.c3-np-art') || null
    ringEl = (!rest && !top && main?.querySelector('.c3-orbit-cover')) || null
    wrap.toggleAttribute('data-lens', lens)
    wrap.toggleAttribute('data-quiet', quiet)
    wrap.toggleAttribute('data-band', want.band)
  }
  // Where the cover stands, in the screen's own pixels whatever size the screen is shown at.
  function placeOf(from) {
    if (!from?.isConnected) return null
    let [x, y, el] = [0, 0, from]
    for (let n = 0; el && el !== oled && n < 16; n += 1) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent }
    const unit = W / (oled.offsetWidth || W)
    const half = (from.offsetWidth / 2) * unit
    return el === oled && half > 8 ? { x: x * unit + half, y: y * unit + half, r: half } : null
  }
  function readArt() {
    want.art = placeOf(artEl)
    want.ring = placeOf(ringEl)
  }

  function draw() {
    if (!gl || lost || !pic || !shown) return false
    const made = programFor(look.picture)
    if (!made) return false
    const { program, at } = made
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.useProgram(program)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, sleeve)
    gl.uniform1i(at.sleeve, 1)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, sleeveWas)
    gl.uniform1i(at.sleeveWas, 2)
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, photo)
    gl.uniform1i(at.photo, 3)
    gl.uniform1f(at.photoOn, photoOn)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.uniform1i(at.cover, 0)
    gl.uniform2f(at.res, canvas.width, canvas.height)
    if (look.still) {
      gl.uniform2f(at.shift, ...ASIDE[laid % ASIDE.length])
      gl.uniform1f(at.time, 0)
      gl.uniform4f(at.page, 0, 0, 0, 0)
      gl.uniform4f(at.move, 0, 0, 0, 0)
      gl.uniform1f(at.place, 0.5)
    } else {
      gl.uniform2f(at.shift, 0, 0)
      gl.uniform1f(at.time, clock)
      gl.uniform4f(at.page, now.lens, want.quiet, now.playing, now.progress)
      gl.uniform4f(at.move, now.about, now.rows, now.stir, now.moment)
      // To one end of its way and back again, so every row moves it, however long the list.
      gl.uniform1f(at.place, 0.5 + 0.5 * Math.sin(now.gone * SWAY))
    }
    gl.uniform4f(at.art, now.ax, now.ay, now.ar, now.art)
    gl.uniform4f(at.ring, now.rx, now.ry, now.rr, now.ring)
    gl.uniform1f(at.spin, spin)
    gl.uniform1f(at.seed, look.still ? STILL_DAY : seed)
    gl.uniform2f(at.hours, timeOfDay(), twelve ? 1 : 0)
    if (at.sun) gl.uniform3f(at.sun, ...sunlight(Date.now()))
    gl.uniform4f(at.tune, tune.now, tune.was, tune.over, 0)
    gl.uniform4f(at.look, look.peak, look.rings, now.out, look.light ? 1 : 0)
    gl.uniform4f(at.rim, look.rim[0], look.rim[1], look.rim[2], look.rim[3])
    gl.uniform3fv(at.ground, look.ground)
    shown.forEach((c, i) => gl.uniform3fv(at[`c${i}`], c))
    // (In step with the page's cover, it goes over on the same curve: slowly off, slowly home.)
    gl.uniform4f(at.coverLook, gain || 1, overFor < OVER_S ? over * over * (3 - 2 * over) : over, look.norm || 1, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return true
  }

  // The still picture, drawn once more, a part of a point aside from the last time, and laid with
  // the others on the second canvas, which is the one that is seen.
  function lay() {
    if (!draw()) return false
    if (!laid) { was.width = canvas.width; was.height = canvas.height }
    const g = paper(was)
    g.globalAlpha = 1 / (laid + 1)
    g.drawImage(canvas, 0, 0)
    laid += 1
    return true
  }
  function rest() { cancelAnimationFrame(raf); raf = 0 }
  function wake() { if (!raf && !stopped) raf = requestAnimationFrame(frame) }

  // The picture as it stands is put over the one being drawn, and fades from over it: for the
  // once in hours that the picture's clock starts over, which would otherwise be a jump. One put
  // there while another is still fading is the two as they looked together.
  function keep() {
    if (!live || dark || !was) return
    if (!draw()) return
    const g = paper(was)
    const left = Number(getComputedStyle(was).opacity) || 0
    let old = null
    if (left > 0.02 && was.width === canvas.width && was.height === canvas.height) {
      old = document.createElement('canvas')
      old.width = was.width; old.height = was.height
      old.getContext('2d').drawImage(was, 0, 0)
    }
    if (was.width !== canvas.width || was.height !== canvas.height) { was.width = canvas.width; was.height = canvas.height }
    g.globalAlpha = 1
    g.drawImage(canvas, 0, 0)
    if (old) { g.globalAlpha = left; g.drawImage(old, 0, 0) }
    was.style.transition = 'none'
    was.style.opacity = '1'
    void was.offsetWidth
    was.style.transition = `opacity ${WRAP_MS}ms ease`
    was.style.opacity = '0'
  }

  // A picture drawn with the cover changes it as the page does: the page's own cover (Art.jsx)
  // waits for its picture and then fades across to it (a copy of the old one over the new,
  // fading away), and the picture behind goes over at the same moment and over the same time.
  // With no cover on the page, or none that fades, it does not wait long.
  const pageCover = () => (artEl?.isConnected ? artEl : ringEl?.isConnected ? ringEl : null)
  const pageFade = () => {
    const copy = pageCover()?.querySelector('[data-ghost]')
    return (typeof copy?.getAnimations === 'function' && copy.getAnimations()[0]) || null
  }
  const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

  // The page's cover often has its picture first, and has begun fading by the time the cover
  // is read here, so its fade is looked for on every frame, and one seen a moment ago counts.
  function watchCover() {
    const fade = pageFade()
    const t = performance.now()
    if (fade) fadeSeen = t
    if (!held) return
    const recent = t - fadeSeen < 1500
    if (pageCover() && !recent && !still() && t - heldAt < HELD_MS) return
    const go = held
    held = null
    go()
    // (A picture that changes in its own way, tile by tile, takes its own time over it.)
    if (!recent || look?.cover?.own) return
    overFor = FADE_MS / 1000
    lead = fade
  }

  // How far through its song the room in hand is by now; half way, where the song has no length.
  const along = () => (song.at === null ? 0.5 : Math.max(0, Math.min(1, song.at + (song.rate * (performance.now() - song.stamp)) / 1000)))

  // Puts the picture where the wheel and the song have it now, all at once: for one with no moving
  // picture before it. What step() goes over stands still while a still picture is worn, so this
  // one would set off from wherever the last to move was left, or from nowhere, and slide into its
  // place.
  function put() {
    const by = gentle ? 0 : 1
    Object.assign(now, { rows: by * want.rows, gone: by * want.gone, stir: 0, moment: 0, toward: along() })
    now.progress = now.toward
    tune.over = 1
  }

  function step(dt) {
    if (dirty) readPage()
    // (Once more at its first frame: what plays is told a moment after the style is put on.)
    if (fresh) { put(); fresh = false }
    readArt()
    watchCover()
    now.lens = ease(now.lens, want.lens, dt, 0.09)
    now.playing = ease(now.playing, want.playing, dt, 0.7)
    // The cover is where it stands on the page, at once: one that moves on its page (Now Playing
    // putting its list away) is moved by the page itself, a little at each frame. Whether it is there
    // at all is at once, too: a page that brings it or takes it away fades over the one before it, and
    // the picture as it was then with it (fade.js).
    now.art = want.art ? 1 : 0
    now.ring = want.ring ? 1 : 0
    if (want.art) Object.assign(now, { ax: want.art.x, ay: want.art.y, ar: want.art.r })
    if (want.ring) Object.assign(now, { rx: want.ring.x, ry: want.ring.y, rr: want.ring.r })
    // With neither cover on the page, the ring's cover is taken to be its usual size again, not
    // the size it last grew to on its way to the big player.
    else if (!want.art) now.rr = RING_R
    // A picture set about the cover is set about the last there was: a page with none leaves it there.
    if (want.art || want.ring) now.about = now.art
    // How far a record is out of its sleeve, the cover, at its own slower pace and not the page's.
    if (want.art) now.out = ease(now.out, sleeved(want.art), dt, SLOW_S)
    else if (want.ring) now.out = 0
    now.rows = gentle ? 0 : ease(now.rows, want.rows, dt, 0.3)
    now.gone = gentle ? 0 : ease(now.gone, want.gone, dt, 0.2)
    now.stir = gentle ? 0 : ease(now.stir, 0, dt, 1.1)
    now.moment = Math.max(0, now.moment - dt / 5)
    // How far through its song: followed in two steps, so that when another song takes its place
    // (or another room is taken in hand) what goes by it sets off slowly and arrives slowly.
    now.toward = ease(now.toward, along(), dt, 1.5)
    now.progress = ease(now.progress, now.toward, dt, 1.5)
    tune.over = Math.min(1, tune.over + dt / 2.6)
    blend(dt)
    const pace = (0.3 + 0.7 * now.playing) * (1 + 2.2 * now.stir)
    clock += dt * pace
    spin = (spin + dt * now.playing * RPM * ((2 * Math.PI) / 60)) % (2 * Math.PI)
    if (clock > WRAP) { keep(); clock = 60 }
  }

  function frame(time) {
    if (stopped) return
    raf = requestAnimationFrame(frame)
    const since = time - last
    if (since < FRAME_MS - 3) return
    last = time
    if (dirty) readPage()
    if (look?.still) {
      if (dark || lost || !pic) { rest(); return }
      resize()
      if (!laid) begun = time
      // (On a slow graphics card, half as many will do.)
      if (laid < ASIDE.length && (laid < ASIDE.length / 2 || time - begun < 1000)) report(lay())
      else rest()
      return
    }
    if (dark || document.hidden || lost || !pic) return
    step(Math.min(0.1, since / 1000))
    if (time - sized > 900) { sized = time; resize() }
    if (!draw()) { report(false); return }
    report(true)
    // Coming slowly, the picture is drawn coarser: it is soft enough to stand that, and a page
    // that answers the wheel late is not worth any picture.
    if (since < 400) { slow.n += 1; slow.sum += since }
    if (slow.n >= 90) {
      // (at the next frame, just before it is drawn: a canvas is empty from when its size changes)
      if (slow.sum / slow.n > 52 && grade > 0.45) { grade *= 0.75; sized = 0 }
      slow = { n: 0, sum: 0 }
    }
  }

  const onTurn = (event) => {
    const n = Number(event.detail) || 0
    if (!n || gentle) return
    want.rows += n
    now.stir = Math.min(1, now.stir + 0.3 * Math.abs(n))
  }
  const onRows = (event) => {
    if (!gentle) want.gone = Math.max(now.gone - LEASH, Math.min(now.gone + LEASH, want.gone + (Number(event.detail) || 0)))
  }
  const onLost = (event) => { event.preventDefault(); lost = true; report(false) }
  const onBack = () => {
    lost = false
    if (!build()) return
    upload()
    uploadSleeve()
    dirty = true
    laid = 0
    if (paintOf(style)?.image) wear(wanted)
    wake()
  }
  const watch = new MutationObserver(() => { dirty = true; wake() })
  const looking = setInterval(() => { if (look?.still) wake() }, LOOK_MS)

  // The fade from one page to the next (fade.js) copies the screen, and a copied canvas is
  // blank: it asks here for the picture as it stands.
  canvas.c3snap = (target) => {
    if (!live || (!look.still && !draw())) return
    target.width = canvas.width
    target.height = canvas.height
    paper(target)?.drawImage(look.still ? was : canvas, 0, 0)
  }

  if (build()) {
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onBack)
    window.addEventListener(TURN_EVENT, onTurn)
    window.addEventListener(ROWS_EVENT, onRows)
    watch.observe(oled, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-program', 'data-c3-off', 'data-dark', 'data-rest', 'data-stage', 'data-kb', 'data-exiting', 'hidden', 'data-c3-page'] })
    raf = requestAnimationFrame(frame)
  } else onLive(false)

  // The style to draw: its picture, its colors, its bound.
  function wear(next) {
    const m = paintOf(next)
    if (!gl || !m) return
    wanted = next
    clearTimeout(waiting)
    const { picture: name, image: url } = m
    const found = pictureOf(name)
    const pictured = !url || photoOf === url || print.of === url
    if (!found || !pictured) {
      // It has to be fetched, or the photograph it paints from has. What was drawn stays up a
      // moment, so that one that comes at once takes its place directly; for one that is longer
      // in coming, or never comes, the screen has its style's still picture.
      const without = () => { pic = null; report(false) }
      waiting = setTimeout(without, COMING_MS)
      Promise.all([found || fetchPicture(name), pictured ? null : fetchPhoto(url)]).then(([came, image]) => {
        if (stopped || wanted !== next) return
        if (!pictured) print = { of: url, image }
        if (came) wear(next)
        else { clearTimeout(waiting); without() }
      })
      return
    }
    style = next
    if (!live || look.still) fresh = true
    const rim = lightOf(m.rim?.[0] || style.ink)
    look = { picture: m.picture, colors: m.colors, peak: m.peak, light: style.tone === 'light', ground: lightOf(style.ground), cover: m.cover || null,
             rim: [...rim, m.rim?.[1] ?? 0], rings: m.rings ?? 0, gain: 1, still: Boolean(style.drawn) }
    pic = found
    usePhoto(m)
    recolor()
    refield()
    settle()
    resize()
    dirty = true
    // Drawn at once, so the screen never shows a frame of the still picture on the way.
    readPage()
    now.lens = want.lens
    if (fresh) put()
    readArt()
    if (want.art) Object.assign(now, { ax: want.art.x, ay: want.art.y, ar: want.art.r, art: 1 })
    laid = 0
    begun = performance.now()
    report(look.still ? lay() : draw())
    was.style.transition = 'none'
    was.style.opacity = look.still ? '1' : '0'
    wake()
  }

  return {
    wear,
    /** Whether a clock goes round every twelve hours, in the language the screen is in. */
    hours(isTwelve) { twelve = Boolean(isTwelve) },
    /** What is in view: its cover's address (or none), a name for what plays (its album), and the
     *  room it plays in. Nothing in the picture starts over for it: the colors taken from the
     *  cover go over to the new cover's by degrees, and whatever was moving goes on. A new song
     *  in the same room has its moment besides, and a picture of the music itself another figure;
     *  another room brought into view has neither. */
    subject({ cover: url = '', song: name = '', room = '' }) {
      if (url === subject.cover && name === subject.song) { subject.room = room; return }
      const same = room === subject.room
      const turned = () => {
        if (first || !same) return
        now.moment = 1
        // Another figure than the one it draws, and which other is the song's own.
        Object.assign(tune, { was: tune.now, now: (tune.now + 1 + Math.floor(numberOf(name || url)) % (FIGURES - 1)) % FIGURES, over: 0 })
      }
      if (url === subject.cover) { turned(); first = false; subject = { cover: url, song: name, room }; return }
      const mine = asked += 1
      subject = { cover: url, song: subject.song, room }
      readCover(url).then((found) => {
        if (stopped || mine !== asked) return
        const apply = () => {
          turned()
          subject = { cover: url, song: name, room }
          cover = found
          overFor = OVER_S
          lead = null
          recolor()
          refield()
          if (first) settle()
          first = false
        }
        // Another song in the same room, behind a picture drawn with the cover: kept back until
        // the cover on the page begins to change (watchCover). Anything else is put on at once.
        held = null
        if (first || !same || !look?.cover?.sharp) apply()
        else { held = apply; heldAt = performance.now() }
      })
    },
    /** The music: whether the room in view plays; how far through its song the room in hand is
     *  (0 to 1, or null where the song has no length), and how fast that grows, per second (none
     *  while it is paused). */
    music({ playing = false, at = null, rate = 0 }) {
      want.playing = playing ? 1 : 0
      song = { at, rate, stamp: performance.now() }
    },
    /** Less motion asked for: the picture still drifts, but nothing answers the wheel. */
    gentle(on) { gentle = Boolean(on) },
    /** For a test: the picture as it is at `seconds` on its clock, drawn now. */
    at(seconds) {
      if (held) { const go = held; held = null; go() }
      clock = seconds
      if (dirty) readPage()
      step(0)
      settle()
      tune.over = 1
      Object.assign(now, { lens: want.lens, playing: want.playing })
      if (want.art) now.out = sleeved(want.art)
      return draw()
    },
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      clearInterval(looking)
      clearTimeout(waiting)
      watch.disconnect()
      window.removeEventListener(TURN_EVENT, onTurn)
      window.removeEventListener(ROWS_EVENT, onRows)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onBack)
      delete canvas.c3snap
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
