// The screen's styles: fifty ways of lighting the same screen, twenty-six dark and twenty-four light.
// Basic Black is the screen as it was first drawn, and is what the stylesheet draws when nothing
// here is applied: its entry sets no variable at all. Every other style is a ground, an ink, a
// highlight, and a backdrop drawn to the screen's own geometry (the arc the list's rows start
// on, about the wheel's middle; the 56 pixels of a row; the middle of the left half), and
// everything else the screen needs is worked out from those.
//
// Twenty-five of them stand still. The rest are in motion: behind everything on the screen, one
// picture that moves (pictures.js draws it, motion.js stages it to the page). Such a style
// names its picture, the six colors the picture is made of, and a bound: the lightest the
// picture may get on a dark screen, the darkest on a light one. The type is worked out against
// that bound as well as against the ground, so it reads wherever the picture has got to. Where
// a picture cannot be drawn, the style's still picture is worn instead.
//
// Nothing here knows about React: index.jsx puts the variables on the screen, Setup.jsx lists
// the styles, and a check (frontend/src/lib/cr300styles.check.mjs) holds each one to the same
// contrast.

export const DEFAULT_STYLE = 'basic-black'

// The screen, in its own pixels.
const W = 800
const H = 450
const WX = 984          // the wheel's middle, off the screen to the right
const WY = 243          // and the line the wheel's row stands on
const ARC = 652         // the arc the lens's rows start on
const LX = 152          // the middle of the left half
const ROW = 56
const LINES = [47, 103, 159, 215, 271, 327, 383, 439]   // where one row ends and the next begins

// --- color ------------------------------------------------------------------------------------
const rgb = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
const hexOf = (parts) => `#${parts.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
const mix = (a, b, t) => { const [x, y] = [rgb(a), rgb(b)]; return hexOf(x.map((v, i) => v + (y[i] - v) * t)) }
const tint = (color, alpha) => `rgba(${rgb(color).join(', ')}, ${alpha})`
function luminance(color) {
  const [r, g, b] = rgb(color).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** How far apart two colors are, as WCAG reckons it: 1 for the same, 21 for black on white. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
function fromHsl(h, s, l) {
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return hexOf([f(0) * 255, f(8) * 255, f(4) * 255])
}
// The least of the ink that still reads on the ground, between two bounds.
function inkAt(ink, ground, want, least, most) {
  for (let a = least; a < most; a += 0.02) if (contrast(mix(ground, ink, a), ground) >= want) return Number(a.toFixed(2))
  return most
}

function toHsl(color) {
  const [r, g, b] = rgb(color).map((v) => v / 255)
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)]
  const d = max - min
  const l = (max + min) / 2
  if (!d) return [0, 0, l]
  const h = ((max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360
  return [h, d / (1 - Math.abs(2 * l - 1)), l]
}
// The gray that is as light as a bound says: what the type has to read against at the worst.
const grayAt = (y) => { const v = y <= 0.0031308 ? 12.92 * y : 1.055 * y ** (1 / 2.4) - 0.055; return hexOf([v * 255, v * 255, v * 255]) }
/** The worst a style in motion puts behind its type: a gray at its bound. Nothing for a still one. */
export const boundOf = (style) => (style?.motion ? grayAt(style.motion.peak) : null)
// A hue made to read on every one of `grounds`: lighter on a dark screen until it does, deeper on a light one.
function reads(h, s, l, tone, grounds) {
  const ok = (c) => grounds.every((ground) => contrast(c, ground) >= 4.5)
  if (tone === 'light') {
    for (let at = Math.min(l, 0.5); at >= 0.08; at -= 0.02) { const c = fromHsl(h, Math.min(s, 0.85), at); if (ok(c)) return c }
    return fromHsl(h, Math.min(s, 0.85), 0.08)
  }
  for (let at = l; at <= 0.9; at += 0.02) { const c = fromHsl(h, s, at); if (ok(c)) return c }
  return fromHsl(h, s, 0.9)
}

// --- the backdrops ------------------------------------------------------------------------------
// Each is one picture the size of the screen, so that whatever covers the screen (a window, the
// keyboard, the letters of a fast turn) can wear the same picture in the same place.
const n = (v) => Math.round(v * 10) / 10
const arcX = (y, r = ARC) => WX - Math.sqrt(r * r - (y - WY) ** 2)
const picture = (body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`)}")`
const stops = (list) => list.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${alpha}"/>`).join('')
const down = (id, list) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${H}">${stops(list)}</linearGradient>`
const round = (id, cx, cy, r, list) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`
const glow = (id, color, alpha) => `<radialGradient id="${id}">${stops([[0, color, alpha], [1, color, 0]])}</radialGradient>`
const all = (paint) => `<rect width="${W}" height="${H}" fill="${paint}"/>`
// A ring about the wheel's middle: the lens's own arc, further out or further in.
const ring = (r, color, alpha, width = 1, more = '') => `<circle cx="${WX}" cy="${WY}" r="${n(r)}" fill="none" stroke="${color}" stroke-opacity="${alpha}" stroke-width="${width}"${more}/>`
// The two halves of the screen, parted by that arc.
const LENS = `M${n(arcX(0))} 0A${ARC} ${ARC} 0 0 0 ${n(arcX(H))} ${H}H${W}V0Z`
const LEFT = `M0 0H${n(arcX(0))}A${ARC} ${ARC} 0 0 0 ${n(arcX(H))} ${H}H0Z`
// A hairline where each row of the lens meets the next.
const rules = (color, alpha) => `<path d="${LINES.map((y) => `M${n(arcX(y) + 4)} ${y + 0.5}H${W}`).join('')}" stroke="${color}" stroke-opacity="${alpha}" fill="none"/>`
// Squared paper, its heavy lines on the rows' own pitch and one of them down the middle of the screen.
const grid = (color, fine, heavy) => `<pattern id="fine" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="translate(8 5)"><path d="M0 .5H14M.5 0V14" stroke="${color}" stroke-opacity="${fine}" fill="none"/></pattern>`
  + `<pattern id="heavy" width="${ROW}" height="${ROW}" patternUnits="userSpaceOnUse" patternTransform="translate(50 47)"><path d="M0 .5H${ROW}M.5 0V${ROW}" stroke="${color}" stroke-opacity="${heavy}" fill="none"/></pattern>`
  + all('url(#fine)') + all('url(#heavy)')

// The row the wheel is on, as a band from the arc to the screen's edge: a picture of its own,
// laid over the backdrop wherever the screen is a list, and left off while the wheel is on
// something that is no row of it.
const BAND = `M${n(arcX(215))} 215A${ARC} ${ARC} 0 0 0 ${n(arcX(271))} 271H${W}V215Z`
const BAND_LINES = `M${n(arcX(215))} 215.5H${W}M${n(arcX(271))} 270.5H${W}`
const band = ({ fill, line }) => picture(`${fill ? `<path d="${BAND}" fill="${fill}"/>` : ''}${line ? `<path d="${BAND_LINES}" stroke="${line}" fill="none"/>` : ''}`)

// --- the styles ---------------------------------------------------------------------------------
// `accent`: the highlight, or null for one taken from the cover of what plays, with `idle` for
// when nothing does. `lamp`: the same highlight as light, for the ring round the wheel and the
// keys, where it differs from the screen's. `base`: the ground's own picture, worn everywhere;
// `art`: what is drawn over it where the screen is laid out as a list beside a page.
// `band`: the row on the line, picked out. `photo`: in place of `base` and `art`, a picture of the
// screen's size, for a backdrop no drawing here could match.
// `dim` and `faint`: how much of the ink the dimmer type has, for a style that asks for more than
// its ground alone would need.
// `sky`: for a photograph, the same picture in three layers (its sky with `rise` more over it,
// its sun, its land), which the screen pans up into the sky where there is no list (Now Playing's
// stage, the screen at rest), as a drawn style leaves its `art` off there: the sun going `drop`
// further than the land, so it sets behind the hills on the way.
const STYLES_RAW = [
  { id: 'basic-black', name: 'Basic Black', tone: 'dark', ground: '#000000', ink: '#ffffff', accent: null },

  { id: 'midnight-blue', name: 'Midnight Blue', tone: 'dark', ground: '#070c1c', ink: '#eef3ff', accent: null, idle: '#8fb8ff', lamp: '#8fb8ff',
    base: () => `<defs>${down('a', [[0, '#0e1836'], [1, '#050915']])}${round('b', 880, WY, 540, [[0, '#3f6fff', 0.22], [1, '#3f6fff', 0]])}</defs>${all('url(#a)')}${all('url(#b)')}`,
    art: () => [1, 2, 3, 4, 5, 6, 7].map((k) => ring(ARC + 46 * k, '#a9c2ff', n(0.075 - 0.007 * k))).join(''),
    band: { fill: 'rgba(130, 165, 255, 0.09)' } },

  { id: 'slate', name: 'Slate', tone: 'dark', ground: '#161b21', ink: '#eef2f6', accent: null, idle: '#9fd0ff', lamp: '#9fd0ff',
    base: () => `<defs>${down('a', [[0, '#1f262f'], [1, '#10141a']])}</defs>${all('url(#a)')}`,
    art: () => `<path d="${LEFT}" fill="#fff" fill-opacity=".035"/>${ring(ARC - 4, '#000', 0.2, 8)}${rules('#fff', 0.045)}`,
    band: { fill: 'rgba(255, 255, 255, 0.06)' } },

  { id: 'racing-green', name: 'Racing Green', tone: 'dark', ground: '#0a1a12', ink: '#f3f1e6', accent: null, idle: '#e8d9a8', lamp: '#e8d9a8',
    base: () => `<defs>${down('a', [[0, '#123323'], [1, '#07130d']])}<linearGradient id="s" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="${H}">${stops([[0.18, '#fff', 0], [0.3, '#fff', 0.06], [0.36, '#fff', 0.015], [0.42, '#fff', 0]])}</linearGradient>${round('v', 400, 225, 560, [[0.55, '#000', 0], [1, '#000', 0.4]])}</defs>${all('url(#a)')}${all('url(#s)')}${all('url(#v)')}`,
    art: () => `${ring(ARC - 6, '#e8d9a8', 0.5, 1.2)}${ring(ARC - 11, '#e8d9a8', 0.26, 0.8)}`,
    band: { fill: 'rgba(232, 217, 168, 0.07)' } },

  { id: 'ember', name: 'Ember', tone: 'dark', ground: '#110705', ink: '#fff1e4', accent: '#ffa23a',
    base: () => `<defs>${down('a', [[0, '#1d0c06'], [1, '#0a0403']])}${glow('b', '#ff5a14', 0.32)}</defs>${all('url(#a)')}<ellipse cx="400" cy="500" rx="640" ry="250" fill="url(#b)"/>`,
    art: () => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => ring(ARC + 34 * k, '#ff8a3c', n(0.075 - 0.007 * k))).join(''),
    band: { fill: 'rgba(255, 150, 60, 0.09)' } },

  { id: 'aurora', name: 'Aurora', tone: 'dark', ground: '#040d0d', ink: '#eafff7', accent: '#5ef2b8',
    base: () => `<defs>${down('a', [[0, '#07191b'], [1, '#030909']])}${glow('g', '#2dffb0', 0.24)}${glow('v', '#7a5cff', 0.24)}${glow('c', '#17c8ff', 0.12)}</defs>${all('url(#a)')}<ellipse cx="190" cy="-20" rx="470" ry="200" fill="url(#g)"/><ellipse cx="640" cy="0" rx="400" ry="180" fill="url(#v)"/><ellipse cx="430" cy="50" rx="280" ry="110" fill="url(#c)"/>`,
    art: () => [1, 2, 3, 4, 5].map((k) => ring(ARC + 58 * k, '#5ef2b8', n(0.06 - 0.008 * k))).join(''),
    band: { fill: 'rgba(94, 242, 184, 0.07)' } },

  { id: 'deco', name: 'Deco', tone: 'dark', ground: '#070b0a', ink: '#f7eeda', accent: '#e2b659',
    base: () => `<defs>${down('a', [[0, '#0d1514'], [1, '#050807']])}</defs>${all('url(#a)')}`,
    art: () => {
      const rays = []
      for (let deg = 152; deg <= 208; deg += 4) {
        const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
        rays.push(`M${n(WX + (ARC + 16) * c)} ${n(WY + (ARC + 16) * s)}L${n(WX + (ARC + 150) * c)} ${n(WY + (ARC + 150) * s)}`)
      }
      return `<path d="${rays.join('')}" stroke="#e2b659" stroke-opacity=".1" fill="none"/>${ring(ARC + 10, '#e2b659', 0.26)}${ring(ARC + 16, '#e2b659', 0.12)}${ring(ARC + 150, '#e2b659', 0.14)}${ring(ARC + 156, '#e2b659', 0.07)}`
    },
    band: { fill: 'rgba(226, 182, 89, 0.07)', line: 'rgba(226, 182, 89, 0.32)' } },

  { id: 'blueprint', name: 'Blueprint', tone: 'dark', ground: '#0f2c56', ink: '#f2f6ff', accent: '#ffd766',
    base: () => `<defs>${down('a', [[0, '#133768'], [1, '#0b2347']])}</defs>${all('url(#a)')}${grid('#fff', 0.05, 0.1)}`,
    art: () => `${ring(ARC + ROW, '#fff', 0.18, 1, ' stroke-dasharray="3 7"')}${ring(ARC + 2 * ROW, '#fff', 0.12, 1, ' stroke-dasharray="3 7"')}`
      + `<path d="M0 ${WY + 0.5}H${n(arcX(WY) - 10)}" stroke="#fff" stroke-opacity=".16" stroke-dasharray="14 5 2 5" fill="none"/>`
      + `<path d="M${LX - 13} ${WY + 0.5}h26M${LX + 0.5} ${WY - 13}v26" stroke="#fff" stroke-opacity=".3" fill="none"/><circle cx="${LX + 0.5}" cy="${WY + 0.5}" r="6" fill="none" stroke="#fff" stroke-opacity=".3"/>`,
    band: { fill: 'rgba(255, 255, 255, 0.06)', line: 'rgba(255, 255, 255, 0.24)' } },

  { id: 'denim', name: 'Denim', tone: 'dark', ground: '#121c30', ink: '#f1f4fa', accent: '#f2b347',
    base: () => `<defs>${down('a', [[0, '#1a2843'], [1, '#0c1424']])}<pattern id="t" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M-1 6L6 -1M-1 1L1 -1M4 6L6 4" stroke="#c8d6f0" stroke-opacity=".07" stroke-width="1.4"/><path d="M1.5 6L6 1.5M-1 3.5L3.5 -1" stroke="#000" stroke-opacity=".22"/></pattern>${round('f', LX, WY, 330, [[0, '#7d9bd0', 0.16], [1, '#7d9bd0', 0]])}</defs>${all('url(#a)')}${all('url(#t)')}${all('url(#f)')}`,
    art: () => `${ring(ARC - 3, '#000', 0.3, 5)}${ring(ARC - 10, '#f2b347', 0.5, 1.4, ' stroke-dasharray="6 4"')}${ring(ARC - 16, '#f2b347', 0.3, 1.4, ' stroke-dasharray="6 4"')}`,
    band: { fill: 'rgba(242, 179, 71, 0.08)' } },

  { id: 'pinstripe', name: 'Pinstripe', tone: 'dark', ground: '#17191f', ink: '#f1f0ec', accent: null, idle: '#d8c38e', lamp: '#d8c38e',
    // A dark suiting: a fine light stripe on a twill too close to see, and a seam stitched where
    // the lens begins.
    base: () => `<defs>${down('a', [[0, '#1f222a'], [1, '#111318']])}<pattern id="p" width="13" height="13" patternUnits="userSpaceOnUse"><path d="M6.5 0V13" stroke="#e8e2d0" stroke-opacity=".11"/></pattern>`
      + '<filter id="t" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".9 .9" numOctaves="1" seed="3"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 .12 0 0 0 -.04"/></filter>'
      + `</defs>${all('url(#a)')}${all('url(#p)')}<rect width="${W}" height="${H}" filter="url(#t)"/>`,
    art: () => `${ring(ARC - 2, '#000', 0.35, 4)}${ring(ARC - 9, '#d8c38e', 0.42, 1.2, ' stroke-dasharray="5 4"')}`,
    band: { fill: 'rgba(216, 195, 142, 0.07)' } },

  { id: 'carbon', name: 'Carbon', tone: 'dark', ground: '#0b0c0d', ink: '#f3f3f1', accent: null, idle: '#ff6a4d', lamp: '#ff6a4d',
    base: () => `<defs><pattern id="w" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#fff" fill-opacity=".04"/><rect x="4" y="4" width="4" height="4" fill="#fff" fill-opacity=".04"/><path d="M0 4.5h4M4 .5h4" stroke="#000" stroke-opacity=".55"/></pattern>${down('s', [[0, '#fff', 0.05], [0.5, '#fff', 0], [1, '#000', 0.35]])}</defs>${all('url(#w)')}${all('url(#s)')}`,
    art: () => `<defs>${down('d', [[0, '#000', 0.5], [0.54, '#000', 0], [1, '#000', 0.5]])}</defs><path d="${LENS}" fill="url(#d)"/>`,
    band: { fill: 'rgba(255, 255, 255, 0.055)', line: 'rgba(255, 255, 255, 0.1)' } },

  { id: 'chalkboard', name: 'Chalkboard', tone: 'dark', ground: '#1c2a24', ink: '#f2f2ea', accent: null, idle: '#f3df78', lamp: '#f3df78',
    // A slate board wiped down but never clean: the cloud of chalk the duster leaves, its strokes
    // across the board, and two circles drawn freehand about the wheel.
    base: () => `<defs>${down('a', [[0, '#22332b'], [1, '#16211c']])}`
      + '<filter id="c" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".006 .018" numOctaves="4" seed="11"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 .14 0 0 0 -.05"/></filter>'
      + '<filter id="g" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="1" seed="4"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 .3 0 0 0 -.18"/></filter>'
      + `</defs>${all('url(#a)')}<rect width="${W}" height="${H}" filter="url(#c)"/>`
      + '<path d="M-40 120C120 70 260 150 420 96S700 40 860 90M-40 330C150 280 300 360 470 300S720 250 860 300" stroke="#fff" stroke-opacity=".028" stroke-width="70" fill="none" stroke-linecap="round"/>'
      + `<rect width="${W}" height="${H}" filter="url(#g)"/>`,
    art: () => `<defs><filter id="w" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="9"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter></defs>`
      + `<g filter="url(#w)">${ring(ARC + 18, '#f2f2ea', 0.3, 2.2, ' stroke-dasharray="180 6 90 4 240 5"')}${ring(ARC + 26, '#f2f2ea', 0.16, 1.6, ' stroke-dasharray="120 9 300 7"')}</g>`,
    band: { fill: 'rgba(242, 242, 234, 0.07)' } },

  // Afterglow: six soft lights over near-black, drawn by a script (sonora-notes
  // research/cr300-afterglow). It and Running Neon take their colors from Sonora Pocket's wordmark.
  { id: 'afterglow', name: 'Afterglow', tone: 'dark', ground: '#0a0408', ink: '#fff3ea', accent: '#f7a54a', dim: 0.74, faint: 0.52,
    photo: new URL('./screens/afterglow.webp', import.meta.url).href,
    band: { fill: 'rgba(0, 0, 0, 0.36)', line: 'rgba(247, 165, 74, 0.26)' } },

  { id: 'paper-white', name: 'Paper White', tone: 'light', ground: '#f6f4ee', ink: '#1c1b1a', accent: null, idle: '#a8501a', lamp: '#ffb86b',
    base: () => `<defs>${down('a', [[0, '#fcfbf8'], [1, '#eeebe2']])}</defs>${all('url(#a)')}`,
    art: () => `<defs>${round('s', WX, WY, ARC, [[n((ARC - 34) / ARC * 1000) / 1000, '#000', 0], [1, '#000', 0.075]])}</defs><circle cx="${WX}" cy="${WY}" r="${ARC}" fill="url(#s)"/>`,
    band: { fill: 'rgba(0, 0, 0, 0.045)' } },

  { id: 'sky', name: 'Sky', tone: 'light', ground: '#dcecfb', ink: '#0d2238', accent: '#0855b0', lamp: '#6bb4ff',
    base: () => `<defs>${down('a', [[0, '#c0dcf8'], [1, '#f4f9ff']])}${round('s', 900, WY, 440, [[0, '#fff', 0.88], [1, '#fff', 0]])}</defs>${all('url(#a)')}${all('url(#s)')}`,
    art: () => `${ring(ARC + 44, '#fff', 0.7, 1.5)}${ring(ARC + 112, '#fff', 0.5, 1.5)}${ring(ARC + 196, '#fff', 0.34, 1.5)}`,
    band: { fill: 'rgba(255, 255, 255, 0.4)' } },

  { id: 'porcelain', name: 'Porcelain', tone: 'light', ground: '#f3f6fa', ink: '#111a2b', accent: '#1f4bb8', lamp: '#7ea2ff',
    base: () => `<defs>${down('a', [[0, '#ffffff'], [1, '#e6ebf3']])}</defs>${all('url(#a)')}`,
    art: () => `${ring(ARC + 12, '#1f4bb8', 0.3, 1.5)}${ring(ARC + 18, '#1f4bb8', 0.2, 0.75)}${ring(ARC + 62, '#1f4bb8', 0.26, 3, ' stroke-dasharray="0.1 11" stroke-linecap="round"')}${ring(ARC + 106, '#1f4bb8', 0.16, 0.75)}${ring(ARC + 112, '#1f4bb8', 0.22, 1.5)}`,
    band: { fill: 'rgba(31, 75, 184, 0.07)' } },

  // Dune: a photograph of the desert at sundown, lightened toward a pale sand (sonora-notes
  // research/cr300-dune).
  { id: 'dune', name: 'Dune', tone: 'light', ground: '#e2bc9f', ink: '#2e1e0c', accent: '#843510', lamp: '#ffa25e',
    photo: new URL('./screens/dune.webp', import.meta.url).href,
    sky: { rise: 82, drop: 50, sky: new URL('./screens/dune-sky.webp', import.meta.url).href,
      sun: new URL('./screens/dune-sun.webp', import.meta.url).href, land: new URL('./screens/dune-land.webp', import.meta.url).href },
    band: { fill: 'rgba(120, 60, 20, 0.08)' } },

  { id: 'mint', name: 'Mint', tone: 'light', ground: '#e6f5ec', ink: '#0f2a1f', accent: '#0a7650', lamp: '#4fe0a8',
    base: () => `<defs><linearGradient id="a" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="${H}">${stops([[0, '#f4fcf8'], [1, '#d2ecdc']])}</linearGradient></defs>${all('url(#a)')}`,
    art: () => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => `<circle cx="${LX}" cy="${WY}" r="${118 + 52 * k}" fill="none" stroke="#0a7650" stroke-opacity="${n(0.1 - 0.009 * k)}"/>`).join(''),
    band: { fill: 'rgba(10, 118, 80, 0.08)' } },

  { id: 'blossom', name: 'Blossom', tone: 'light', ground: '#fcecf1', ink: '#3a1523', accent: '#b31d58', lamp: '#ff7fb0',
    base: () => `<defs>${down('a', [[0, '#fff7fa'], [1, '#f6d8e3']])}</defs>${all('url(#a)')}`,
    art: () => {
      const flower = (cx, cy, long, wide, alpha) => [0, 72, 144, 216, 288].map((deg) => `<ellipse cx="${cx}" cy="${cy - long / 2}" rx="${wide}" ry="${long / 2}" fill="#b31d58" fill-opacity="${alpha}" transform="rotate(${deg} ${cx} ${cy})"/>`).join('')
      return flower(LX, WY, 210, 58, 0.045) + flower(772, 446, 150, 42, 0.05)
    },
    band: { fill: 'rgba(179, 29, 88, 0.07)' } },

  { id: 'terrazzo', name: 'Terrazzo', tone: 'light', ground: '#f2eee7', ink: '#1e1b17', accent: '#0d5f60', lamp: '#5fd0c8',
    // Chips of stone set in a pale ground, and a brass strip where the lens begins, as a terrazzo
    // floor has its divider strips.
    base: () => {
      const r = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
      const tones = ['#b5562f', '#5c6f7a', '#8a9a6a', '#c9a24a', '#3d3a36']
      const paths = tones.map(() => [])
      for (let i = 0; i < 95; i++) {
        const [x, y, size] = [r(i) * W, r(i + 500) * H, 3 + r(i + 900) ** 2 * 10]
        const sides = 5 + (i % 3)
        const pts = []
        for (let k = 0; k < sides; k++) {
          const a = (k / sides) * 2 * Math.PI + r(i * 7 + k) * 0.8
          const d = size * (0.55 + 0.5 * r(i * 11 + k))
          pts.push(`${Math.round(x + d * Math.cos(a))} ${Math.round(y + d * Math.sin(a))}`)
        }
        paths[Math.floor(r(i + 1300) * tones.length)].push(`M${pts.join('L')}Z`)
      }
      return `<defs>${down('a', [[0, '#f8f5ef'], [1, '#ebe5da']])}</defs>${all('url(#a)')}`
        + tones.map((c, k) => `<path d="${paths[k].join('')}" fill="${c}" fill-opacity="${k === 4 ? 0.2 : 0.28}"/>`).join('')
    },
    art: () => `${ring(ARC + 1, '#a8823a', 0.55, 2)}${ring(ARC + 2.5, '#fff', 0.5)}`,
    band: { fill: 'rgba(13, 95, 96, 0.07)' } },

  { id: 'origami', name: 'Origami', tone: 'light', ground: '#f4efe8', ink: '#1e1a17', accent: '#b0402a', lamp: '#ff9a7a',
    // A sheet of paper folded and opened flat again: big triangular facets, each tipped a little
    // toward or away from the light, with a crisp crease between them.
    base: () => {
      const r = (k) => { const x = Math.sin(k * 91.3 + 47.1) * 43758.5453; return x - Math.floor(x) }
      const [cols, rows, size] = [10, 6, 96]
      const pt = (i, j) => [Math.round(i * size - 40 + (r(i * 31 + j) - 0.5) * 34 + (j % 2) * size / 2), Math.round(j * size * 0.87 - 30 + (r(i * 17 + j * 5 + 3) - 0.5) * 26)]
      const lit = [], dim = []
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const [a, b, c, d] = [pt(i, j), pt(i + 1, j), pt(i, j + 1), pt(i + 1, j + 1)]
        const shift = j % 2 ? [a, d, c, a, b, d] : [a, b, c, b, d, c]
        for (let t = 0; t < 2; t++) {
          const tri = shift.slice(t * 3, t * 3 + 3)
          const v = r(i * 7 + j * 13 + t * 101) - 0.5
          ;(v > 0 ? lit : dim).push([`M${tri.map((p) => p.join(' ')).join('L')}Z`, Math.abs(v)])
        }
      }
      const facets = (list, color, most) => [1, 2, 3].map((k) => `<path d="${list.filter(([, v]) => Math.ceil(v * 6) === k).map(([p]) => p).join('')}" fill="${color}" fill-opacity="${n(most * k / 3 * 100) / 100}"/>`).join('')
      const creases = [...lit, ...dim].map(([p]) => p).join('')
      return `<defs>${down('a', [[0, '#faf6f1'], [1, '#ece5db']])}</defs>${all('url(#a)')}${facets(lit, '#fff', 0.5)}${facets(dim, '#5a3a22', 0.07)}`
        + `<path d="${creases}" stroke="#fff" stroke-opacity=".55" stroke-width=".8" fill="none"/>`
    },
    art: () => `${ring(ARC + 1, '#b0402a', 0.35, 1.2)}${ring(ARC + 4, '#fff', 0.7, 1.5)}`,
    band: { fill: 'rgba(176, 64, 42, 0.07)' } },

  // Linen: a photograph of the cloth in folds, lightened toward a pale paper (sonora-notes
  // research/cr300-linen).
  { id: 'linen', name: 'Linen', tone: 'light', ground: '#e0ccb7', ink: '#2a2017', accent: '#8f3c1b', lamp: '#ff9a6b',
    photo: new URL('./screens/linen.webp', import.meta.url).href,
    band: { fill: 'rgba(90, 60, 20, 0.08)' } },

  { id: 'aluminum', name: 'Aluminum', tone: 'light', ground: '#c9cdd3', ink: '#15171a', accent: null, idle: '#2b5fa8', lamp: '#7fb2ff',
    // What makes metal read as metal and not as gray: hard reflections (a bright band of sky, a
    // darker one of the room) and a grain brushed into it, lighter and darker by turns.
    base: () => `<defs>${down('a', [[0, '#f2f4f7'], [0.16, '#dde1e6'], [0.33, '#b4bac3'], [0.47, '#ccd1d8'], [0.6, '#f8fafc'], [0.68, '#d5dae0'], [0.85, '#a8afb8'], [1, '#c3c8cf']])}`
      + '<filter id="l" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".003 1.4" numOctaves="2" seed="2"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 .25 0 0 0 -.12"/></filter>'
      + '<filter id="d" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".004 1.1" numOctaves="2" seed="8"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .18 0 0 0 -.085"/></filter>'
      + `</defs>${all('url(#a)')}<rect width="${W}" height="${H}" filter="url(#l)"/><rect width="${W}" height="${H}" filter="url(#d)"/>`,
    art: () => `<defs>${down('e', [[0, '#000', 0.08], [0.54, '#fff', 0.18], [1, '#000', 0.08]])}</defs><path d="${LENS}" fill="url(#e)"/>${ring(ARC - 0.5, '#fff', 0.85)}${ring(ARC + 1, '#000', 0.28)}`,
    band: { fill: 'rgba(255, 255, 255, 0.32)', line: 'rgba(0, 0, 0, 0.12)' } },

  { id: 'watercolor', name: 'Watercolor', tone: 'light', ground: '#f5f2ea', ink: '#1a1e26', accent: '#2c4f86', lamp: '#8fb4ff',
    // Washes laid on cold-press paper: soft blooms of indigo, rose, and ochre, darker at the rims
    // where the pigment dried, and the paper's tooth showing through all of it.
    base: () => {
      const r = (k) => { const x = Math.sin(k * 57.7 + 83.3) * 43758.5453; return x - Math.floor(x) }
      const blob = (cx, cy, rad, k) => {
        const pts = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 6.283; const d = rad * (0.7 + 0.5 * r(k * 19 + i)); return [Math.round(cx + d * Math.cos(a)), Math.round(cy + d * 0.8 * Math.sin(a))] })
        const mid = (p, q) => [Math.round((p[0] + q[0]) / 2), Math.round((p[1] + q[1]) / 2)]
        return `M${mid(pts[8], pts[0]).join(' ')}` + pts.map((p, i) => `Q${p.join(' ')} ${mid(p, pts[(i + 1) % 9]).join(' ')}`).join('') + 'Z'
      }
      const washes = [[150, 110, 190, '#3d64a8', 0.16], [90, 380, 170, '#d4708a', 0.14], [430, 60, 150, '#d9a441', 0.15], [330, 330, 140, '#3d64a8', 0.1], [720, 420, 150, '#d9a441', 0.12], [700, 40, 120, '#d4708a', 0.1]]
      return `<defs>${down('a', [[0, '#faf8f2'], [1, '#efebe0']])}`
        + '<filter id="w" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="3" seed="5"/><feDisplacementMap in="SourceGraphic" scale="38"/></filter>'
        + '<filter id="t" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .35 0 0 0 0 .3 0 0 0 0 .22 .3 0 0 0 -.12"/></filter>'
        + `</defs>${all('url(#a)')}<g filter="url(#w)">`
        + washes.map(([x, y, rad, c, alpha], k) => `<path d="${blob(x, y, rad, k)}" fill="${c}" fill-opacity="${alpha}" stroke="${c}" stroke-opacity="${n(alpha * 1.6 * 100) / 100}" stroke-width="2.5"/>`).join('')
        + `</g><rect width="${W}" height="${H}" filter="url(#t)"/>`
    },
    art: () => `${ring(ARC + 2, '#2c4f86', 0.28, 1.4)}${ring(ARC + 7, '#2c4f86', 0.12, 4)}`,
    band: { fill: 'rgba(44, 79, 134, 0.07)' } },

  { id: 'graph-paper', name: 'Graph Paper', tone: 'light', ground: '#fbfbf5', ink: '#1c2632', accent: '#d13f1c', lamp: '#ff8a66',
    base: () => grid('#2a78c8', 0.1, 0.2),
    art: () => ring(ARC + 7, '#d13f1c', 0.32),
    band: { fill: 'rgba(255, 221, 51, 0.4)' } },

  // --- in motion: dark ---------------------------------------------------------------------
  { id: 'midnight-silk', name: 'Midnight Silk', tone: 'dark', ground: '#07051a', ink: '#f3efff', accent: '#b9a2ff', still: ['#120a3a', '#07051a'],
    motion: { picture: 'silk', rings: 0.18, peak: 0.08, colors: ['#05031a', '#2a1a6e', '#8a78e0', '#3a1a5a', '#000000', '#000000'], rim: ['#b9a2ff', 0.45] } },
  // `still`: the ground from its head to its foot, for where the picture cannot be drawn.
  // `motion.colors`: what each of the six is to the picture is said where the picture is drawn
  // (pictures.js). `motion.cover`: what the picture takes from the cover of what plays: the cover
  // itself to draw with (`sharp`; `own` where the picture has its own way of changing covers), the cover
  // itself as a field of color (`image`, lit `reach` times as far as the bound), or its hues put
  // in place of some of the six (`slots`: which color, which of the cover's hues, how light, and
  // how much of its own saturation). `motion.rim`: the light that travels the lens's rim.
  // `motion.rings`: how strong the rings that go out from the cover while the music plays; only
  // where they belong with the picture (water, silk), and none where it isn't set.
  { id: 'lava', name: 'Lava Lamp', tone: 'dark', ground: '#0d0407', ink: '#fff1e6', accent: '#ffa35c', still: ['#1a0610', '#350b08'],
    motion: { picture: 'lava', peak: 0.085, colors: ['#170510', '#34090a', '#8a2a0c', '#7a2c0c', '#c06a1c', '#000000'], rim: ['#ff9a4a', 0.5] } },
  { id: 'warp', name: 'Warp', tone: 'dark', ground: '#01020a', ink: '#eef3ff', accent: '#8fb8ff', still: ['#040818', '#01020a'],
    motion: { picture: 'warp', peak: 0.06, colors: ['#010208', '#0c1a4a', '#3a2a7a', '#000000', '#000000', '#000000'], rim: ['#8fb8ff', 0.45] } },
  { id: 'lissajous', name: 'Lissajous', tone: 'dark', ground: '#0c0702', ink: '#ffe9c4', accent: '#ffb347', still: ['#140b03', '#0a0602'],
    motion: { picture: 'scope', peak: 0.074, colors: ['#0a0602', '#2a1606', '#ffb347', '#ffb347', '#000000', '#000000'], rim: ['#ffb347', 0.45] } },
  { id: 'deep-field', name: 'Deep Field', tone: 'dark', ground: '#03040c', ink: '#eef2ff', accent: '#9fc4ff', still: ['#05071a', '#03040c'],
    motion: { picture: 'field', peak: 0.075, colors: ['#02030a', '#2a3f9a', '#8a2a6a', '#000000', '#000000', '#000000'], rim: ['#9fc4ff', 0.45] } },
  { id: 'city-lights', name: 'City Lights', tone: 'dark', ground: '#05060f', ink: '#fff4e8', accent: '#ffb86a', still: ['#04050f', '#141024'],
    motion: { picture: 'city', peak: 0.085, colors: ['#04050f', '#141024', '#ffb060', '#ff5a6e', '#6aa8ff', '#fff0c8'], rim: ['#ffb86a', 0.45] } },
  { id: 'northern-lights', name: 'Northern Lights', tone: 'dark', ground: '#030a13', ink: '#eafff9', accent: '#6df2c0', still: ['#04101f', '#071a22'],
    motion: { picture: 'lights', peak: 0.09, colors: ['#020611', '#0a1f2e', '#178a5e', '#5a2f9a', '#01040a', '#000000'], rim: ['#6df2c0', 0.5] } },
  { id: 'poolside', name: 'Poolside', tone: 'dark', ground: '#022a52', ink: '#eef6ff', accent: '#8fd0ff', lamp: '#4fd2ff', still: ['#04477e', '#022a52'],
    motion: { picture: 'pool', rings: 0.4, peak: 0.085, colors: ['#00588d', '#4fd2ff', '#003f75', '#00335f', '#000000', '#000000'], rim: ['#5fa8ff', 0.4] } },
  { id: 'long-play', name: 'Long Play', tone: 'dark', ground: '#0b0b0d', ink: '#f4f2ee', accent: null, idle: '#ffb86b', lamp: '#ffb86b', still: ['#161618', '#09090b'],
    motion: { picture: 'record', peak: 0.08, colors: ['#17171a', '#08080a', '#040405', '#d8d8e0', '#b8442a', '#e8d8a8'], rim: ['#ffffff', 0.3],
              cover: { slots: [[4, 0, 0.42, 0.9], [5, 1, 0.66, 0.6]] } } },
  { id: 'halftone', name: 'Halftone', tone: 'dark', ground: '#060606', ink: '#f6f4ee', accent: null, idle: '#ff8a5a', lamp: '#ff8a5a', still: ['#101010', '#060606'],
    motion: { picture: 'halftone', peak: 0.085, colors: ['#040404', '#000000', '#000000', '#000000', '#000000', '#000000'], rim: ['#ffffff', 0.3],
              cover: { sharp: true, idle: ['#c0402a', '#2a60c0', '#e8b040', '#2a9a6a'] } } },
  { id: 'stained-glass', name: 'Stained Glass', tone: 'dark', ground: '#060506', ink: '#fff5e6', accent: null, idle: '#ffc46b', lamp: '#ffc46b', still: ['#140d0a', '#060506'],
    motion: { picture: 'glass', peak: 0.085, colors: ['#030303', '#000000', '#000000', '#000000', '#000000', '#000000'], rim: ['#ffffff', 0.3],
              cover: { sharp: true, reach: 1.6, idle: ['#8a1a2a', '#1a3a8a', '#c98a1a', '#1a6a4a'] } } },
  { id: 'kaleidoscope', name: 'Kaleidoscope', tone: 'dark', ground: '#07060b', ink: '#f6f3ff', accent: null, idle: '#c9a0ff', lamp: '#c9a0ff', still: ['#120c1c', '#07060b'],
    motion: { picture: 'kaleidoscope', peak: 0.085, colors: ['#050408', '#000000', '#000000', '#000000', '#000000', '#000000'], rim: ['#ffffff', 0.3],
              cover: { sharp: true, reach: 1.5, idle: ['#3a1a6e', '#0a3a5a', '#6e1a3a', '#c9a0ff'] } } },
  // Its bound is as high as leaves the highlight its own color.
  { id: 'running-neon', name: 'Running Neon', tone: 'dark', ground: '#0a0408', ink: '#fff3ea', accent: '#f7a54a', dim: 0.74, faint: 0.52, still: ['#0a0408', '#1c0814'],
    band: { fill: 'rgba(0, 0, 0, 0.36)', line: 'rgba(247, 165, 74, 0.26)' },
    motion: { picture: 'trails', peak: 0.065, colors: ['#f7a54a', '#e85a2a', '#f03cd8', '#5c1a3e', '#7a2cf0', '#8c1f4a'], rim: ['#f7a54a', 0.45] } },

  // --- in motion: light --------------------------------------------------------------------
  { id: 'cumulus', name: 'Cumulus', tone: 'light', ground: '#dcebfa', ink: '#0d2238', accent: '#0b56ad', lamp: '#6bb4ff', still: ['#b9d6f4', '#e6f1fc'],
    motion: { picture: 'cumulus', peak: 0.5, colors: ['#74aaea', '#c2dbf5', '#f4f8fd', '#b9c9dc', '#000000', '#fff6d8'], rim: ['#ffffff', 0.5] } },
  { id: 'ridgeline', name: 'Ridgeline', tone: 'light', ground: '#e4ecf2', ink: '#16222e', accent: '#2c5f8a', lamp: '#8fc0ee', still: ['#d3e0ea', '#eef2f5'],
    motion: { picture: 'ridges', peak: 0.46, colors: ['#cfdeea', '#f6efe4', '#c6d3df', '#9db3c6', '#f2f5f8', '#fff3d6'], rim: ['#ffffff', 0.5] } },
  { id: 'shoreline', name: 'Shoreline', tone: 'light', ground: '#efe4d2', ink: '#1e1a14', accent: '#0b6670', lamp: '#5fd8d0', still: ['#f2e8d8', '#cfe6e2'],
    motion: { picture: 'shore', peak: 0.47, colors: ['#f4eadb', '#d9c6a8', '#c6e8e2', '#7fcfd0', '#ffffff', '#000000'], rim: ['#ffffff', 0.5] } },
  { id: 'first-snow', name: 'First Snow', tone: 'light', ground: '#dfe3ec', ink: '#161c2c', accent: '#3d5a9a', lamp: '#9fb8ff', still: ['#c9cfdd', '#e6e9f0'],
    motion: { picture: 'snow', peak: 0.46, colors: ['#c4cbdb', '#e6e9f0', '#b4bccd', '#a3adc2', '#000000', '#000000'], rim: ['#ffffff', 0.5] } },
  { id: 'soap-bubbles', name: 'Soap Bubbles', tone: 'light', ground: '#f1eef2', ink: '#1e1a24', accent: null, idle: '#6a3a9a', lamp: '#d0a0ff', still: ['#f4f2f6', '#e8e6ee'],
    motion: { picture: 'bubbles', peak: 0.47, colors: ['#f5f3f6', '#e4e8f0', '#000000', '#000000', '#000000', '#000000'], rim: ['#ffffff', 0.5] } },
  { id: 'falling-leaves', name: 'Falling Leaves', tone: 'light', ground: '#f3ece0', ink: '#221a12', accent: null, idle: '#a8481e', lamp: '#ffae6a', still: ['#f5efe4', '#ebe0cc'],
    motion: { picture: 'leaves', peak: 0.47, colors: ['#f6f0e5', '#ece1cd', '#f2782a', '#f4b524', '#e4482c', '#5a4630'], rim: ['#ffffff', 0.5] } },
  { id: 'rain-on-glass', name: 'Rain on Glass', tone: 'light', ground: '#e8ece8', ink: '#16201c', accent: null, idle: '#2c6a4a', lamp: '#8fe0b0', still: ['#eef1ee', '#dfe6de'],
    motion: { picture: 'rain', image: new URL('./screens/rain-garden.webp', import.meta.url).href, peak: 0.47, colors: ['#e4edf2', '#d6e4cf', '#6fa86c', '#e690ac', '#ffffff', '#3a4a44'], rim: ['#ffffff', 0.5] } },
  { id: 'mobile', name: 'Mobile', tone: 'light', ground: '#f3efe6', ink: '#1c1a18', accent: null, idle: '#c4452a', lamp: '#ff9a7a', still: ['#f6f2ea', '#ebe5d8'],
    motion: { picture: 'mobile', peak: 0.47, colors: ['#f3efe6', '#e8a23a', '#3a78b8', '#c8503a', '#4a4a4a', '#3a342c'], rim: ['#ffffff', 0.5],
              cover: { slots: [[1, 0, 0.6, 0.75], [2, 1, 0.56, 0.7], [3, 2, 0.6, 0.65]] } } },
  { id: 'sheer-curtain', name: 'Sheer Curtain', tone: 'light', ground: '#f3ede0', ink: '#1e1a12', accent: null, idle: '#9a5a14', lamp: '#ffc070', still: ['#f6f1e6', '#ebe2cf'],
    motion: { picture: 'curtain', peak: 0.47, colors: ['#f8f3e8', '#e6dcc6', '#d2c3a2', '#a89a80', '#fff2cc', '#000000'], rim: ['#ffffff', 0.5] } },
  { id: 'tilework', name: 'Tilework', tone: 'light', ground: '#f1ede4', ink: '#1f1c18', accent: null, idle: '#1f5fa8', lamp: '#7fb2ff', still: ['#f5f1e9', '#e8e2d5'],
    motion: { picture: 'tiles', peak: 0.47, colors: ['#f6f2ea', '#cfc7b6', '#000000', '#000000', '#000000', '#000000'], rim: ['#ffffff', 0.5],
              cover: { sharp: true, own: true, idle: ['#3a78b8', '#e8c060', '#c8503a', '#5aa890'] } } },
  { id: 'pointillist', name: 'Pointillist', tone: 'light', ground: '#f3efe4', ink: '#201e1a', accent: null, idle: '#2a6a9a', lamp: '#8fc8ff', still: ['#f6f2e8', '#ebe6d8'],
    motion: { picture: 'pointillist', peak: 0.47, colors: ['#f5f1e6', '#000000', '#000000', '#000000', '#000000', '#000000'], rim: ['#ffffff', 0.5],
              cover: { sharp: true, idle: ['#e89090', '#90b8e8', '#e8d080', '#98d0a8'] } } },
  { id: 'snake-scales', name: 'Dragon Skin', tone: 'light', ground: '#f2efea', ink: '#1c1b1f', accent: null, idle: '#3a7a8a', lamp: '#8fd8e8', still: ['#f5f2ee', '#e6e1da'],
    motion: { picture: 'scales', peak: 0.47, colors: ['#f6f3ee', '#9a948c', '#ddd6cc', '#7fd6d0', '#b8a0f0', '#f0c880'], rim: ['#ffffff', 0.5] } },
]

// A style in motion wears its still picture where no moving one can be drawn, has the row on the
// line (unless it brings its own) as a pane of darker glass (lighter, on a light screen) between two
// hairlines, and has a
// highlight that reads against its bound as well as its ground.
for (const style of STYLES_RAW) {
  if (!style.motion) continue
  const light = style.tone === 'light'
  const [head, foot] = style.still
  style.base = () => `<defs>${down('a', [[0, head], [1, foot]])}</defs>${all('url(#a)')}`
  style.art = () => ''
  if (style.accent) style.accent = reads(...toHsl(style.accent), style.tone, [style.ground, boundOf(style)])
  style.band ??= { fill: light ? 'rgba(255, 255, 255, 0.44)' : 'rgba(0, 0, 0, 0.3)', line: tint(style.accent || style.ink, light ? 0.2 : 0.26) }
  Object.freeze(style.motion)
}

export const STYLES = STYLES_RAW.map(({ base, art, ...rest }) => Object.freeze({ ...rest }))
const DRAW = new Map(STYLES_RAW.map((style) => [style.id, style]))

/** The style of that name, or Basic Black for a name that is not one. */
export const styleOf = (id) => STYLES.find((style) => style.id === id) || STYLES[0]

// How much of the ink is mixed into the ground for each surface: Basic Black's own grays, read
// as shares of white in black.
const SURFACES = { cover: 0.055, plate: 0.067, tile: 0.082, defart: 0.09, 'defart-mark': 0.37, hud: 0.1, initials: 0.106, 'kb-key': 0.11, 'kb-clear': 0.133, 'kb-wide': 0.165, 'kb-down': 0.23, node: 0.42, glyph: 0.24 }

const fixed = new Map()
/** Everything about a style that does not change with the music: the screen's variables, each
 *  under its own name. Nothing for Basic Black. */
export function styleTokens(id) {
  const style = styleOf(id)
  if (style.id === DEFAULT_STYLE) return {}
  if (fixed.has(style.id)) return fixed.get(style.id)
  const { ground, ink, tone } = style
  const light = tone === 'light'
  const draw = DRAW.get(style.id)
  // A style drawn from a photograph wears it for both: it has no art to leave off.
  const photo = draw.photo ? `url("${draw.photo}")` : null
  const [base, art] = photo ? ['', ''] : [draw.base(), draw.art()]
  const vars = {
    '--c3-ink': ink,
    '--c3-ink-rgb': rgb(ink).join(', '),
    '--c3-dim': tint(ink, style.dim ?? inkAt(ink, ground, 5, 0.62, 0.9)),
    '--c3-faint': tint(ink, style.faint ?? inkAt(ink, ground, 3.2, 0.38, 0.72)),
    '--c3-line': tint(ink, 0.14),
    '--c3-ground': ground,
    '--c3-ground-rgb': rgb(ground).join(', '),
    // A key's own face: a little off the ground, lifted on a light screen and sunk on a dark one.
    '--c3-face': light ? mix(ground, '#ffffff', 0.6) : mix(ground, ink, 0.05),
    '--c3-wall': photo || picture(base + art),
    '--c3-calm': photo || (base ? picture(base) : 'none'),
    '--c3-art-shadow': light ? `0 1px 2px ${tint(ink, 0.12)}, 0 8px 20px ${tint(ink, 0.16)}` : '0 8px 22px rgba(0, 0, 0, 0.45)',
    '--c3-art-edge': tint(ink, light ? 0.1 : 0.06),
  }
  for (const [name, share] of Object.entries(SURFACES)) vars[`--c3-${name}`] = mix(ground, ink, share)
  if (light) {
    // The warnings as they read on a light ground, and no light spilling from what is lit.
    Object.assign(vars, { '--c3-warn': '#955000', '--c3-danger': '#c22a2a', '--c3-danger-line': 'rgba(194, 42, 42, 0.5)', '--c3-error': '#b3261e', '--c3-glow': 'transparent' })
  }
  if (style.band) vars['--c3-band-pic'] = band(style.band)
  if (draw.sky) {
    const { sky, sun, land, rise, drop } = draw.sky
    // The row the wheel is on goes over them too, so it is there while the sky pans back down
    // over the list; where there is no list it is drawn at no size at all.
    const tall = `800px ${H + rise}px`
    Object.assign(vars, { '--c3-calm-pic': `${vars['--c3-band-pic'] || 'none'}, url("${land}"), url("${sun}"), url("${sky}")`,
                          '--c3-calm-size': `${W}px ${H}px, ${tall}, ${tall}, ${tall}`, '--c3-calm-size-bare': `0px 0px, ${tall}, ${tall}, ${tall}`,
                          '--c3-calm-from': `0 0, 0 ${-rise}px`, '--c3-calm-to': `0 0, 0 0, 0 ${drop}px, 0 0` })
  }
  if (style.motion) {
    // The dimmer inks, made to read on the picture at its bound as they do on the ground.
    const edge = boundOf(style)
    vars['--c3-dim'] = tint(ink, Math.max(style.dim ?? 0, inkAt(ink, ground, 5, 0.62, 0.94), inkAt(ink, edge, 4.5, 0.62, 0.94)))
    vars['--c3-faint'] = tint(ink, Math.max(style.faint ?? 0, inkAt(ink, ground, 3.2, 0.38, 0.84), inkAt(ink, edge, 3, 0.38, 0.84)))
    // The lens as glass over the picture: the ground, part of the way, and further toward its rim.
    const through = style.motion.glass ?? (light ? 0.5 : 0.46)
    vars['--c3-glass-pic'] = picture(`<defs>${round('s', WX, WY, ARC, [[n(((ARC - 46) / ARC) * 1000) / 1000, ground, 0], [1, ground, 0.3]])}</defs><path d="${LENS}" fill="${ground}" fill-opacity="${through}"/><circle cx="${WX}" cy="${WY}" r="${ARC}" fill="url(#s)"/>`)
    // A page that is all words has the picture much further off.
    vars['--c3-quiet'] = String(style.motion.quiet ?? 0.76)
  }
  fixed.set(style.id, Object.freeze(vars))
  return fixed.get(style.id)
}

/** A color taken from a cover (Home.jsx gives it as hsl), lit again so that it reads on this
 *  ground: lighter on a dark one where it was too deep, and deep on a light one. `edge`: a
 *  second ground it must read on as well (a style in motion's bound). */
export function relit(color, ground, tone, edge = null) {
  const m = /^hsl\(([\d.]+) ([\d.]+)% ([\d.]+)%\)$/.exec(color || '')
  if (!m) return color
  return reads(Number(m[1]), Number(m[2]) / 100, Number(m[3]) / 100, tone, edge ? [ground, edge] : [ground])
}

// A style's highlight for when nothing plays, as the cover's color is given (hsl), so that it is lit the same way.
const idleOf = (style) => { const [h, sat, l] = toHsl(style.idle); return `hsl(${h.toFixed(1)} ${(sat * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%)` }
const lit = new Map()
/** A style as the screen wears it while `cover` is the color of what plays (null for none):
 *  `vars` for the screen, and `lamp`, the highlight as light, for the case. Basic Black has no
 *  variables, and its lamp is the cover's color as it always was. */
export function styleFor(id, cover) {
  const style = styleOf(id)
  if (style.id === DEFAULT_STYLE) return { style, vars: null, lamp: cover || undefined }
  const key = `${style.id}|${cover || ''}`
  if (lit.has(key)) return lit.get(key)
  const accent = style.accent || relit(cover || idleOf(style), style.ground, style.tone, boundOf(style))
  const worn = { style, lamp: style.accent ? style.lamp || style.accent : cover || style.lamp || undefined,
                 vars: { ...styleTokens(style.id), '--c3-accent': accent, '--c3-on-accent': onAccent(accent) } }
  if (lit.size > 60) lit.clear()
  lit.set(key, worn)
  return worn
}

// What is written on the highlight: black or white, whichever reads better.
function onAccent(accent) {
  const flat = /^#[0-9a-f]{6}$/i.test(accent) ? accent : null
  if (!flat) return '#000'
  return contrast('#000000', flat) >= contrast('#ffffff', flat) ? '#000' : '#fff'
}

/** A style's highlight as it stands with nothing playing, for a list of the styles. */
export const swatchOf = (id) => { const style = styleOf(id); return style.accent || (style.motion ? relit(idleOf(style), style.ground, style.tone, boundOf(style)) : style.idle) || '#ffb86b' }
