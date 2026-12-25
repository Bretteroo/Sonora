// The screen's styles: many ways of lighting the same screen, some dark and some light.
// Basic Black is the screen as it was first drawn, and is what the stylesheet draws when nothing
// here is applied: its entry sets no variable at all. Every other style is a ground, an ink, a
// highlight, and a backdrop drawn to the screen's own geometry (the arc the list's rows start
// on, about the wheel's middle; the 56 pixels of a row; the middle of the left half), and
// everything else the screen needs is worked out from those.
//
// Some of them stand still. The rest are in motion: behind everything on the screen, one
// picture that moves (pictures.js draws it, motion.js stages it to the page). Such a style
// names its picture, the six colors the picture is made of, and a bound: the lightest the
// picture may get on a dark screen, the darkest on a light one. The type is worked out against
// that bound as well as against the ground, so it reads wherever the picture has got to. Where
// a picture cannot be drawn, the style's still picture is worn instead.
//
// Of those that stand still, the first are walls made here, of a few shapes. The later ones have
// a picture as the moving ones do (`drawn`, where those have `motion`), which is drawn once and
// then left as it is.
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
/** What a style's picture is made of: `motion` for one that moves, `drawn` for one drawn once and
 *  left. Null for a style that has only its wall. */
export const paintOf = (style) => style?.motion || style?.drawn || null
/** The worst a style's picture puts behind its type: a gray at its bound. Nothing for one that has
 *  only its wall. */
export const boundOf = (style) => (paintOf(style) ? grayAt(paintOf(style).peak) : null)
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

  // --- drawn once: dark ---------------------------------------------------------------------
  // `drawn` is all that `motion` is below (its picture, its bound, its six colors, its rim), for a
  // picture that does not move. `words`: for one that is busy at the lower left, how much of the ground
  // to let in there on Now Playing, under the small type below the cover.
  { id: 'nero-marquina', name: 'Nero Marquina', tone: 'dark', ground: '#08080a', ink: '#f6f6f8', accent: '#d8dbe4', still: ['#17171b', '#08080a'],
    drawn: { picture: 'neromarquina', peak: 0.075, colors: ['#050506', '#121215', '#232329', '#ffffff', '#3a3a44', '#ffffff'], rim: ['#ffffff', 0.26] } },
  { id: 'portoro', name: 'Portoro', tone: 'dark', ground: '#080705', ink: '#fbf6ea', accent: '#eebc62', still: ['#1b160d', '#080705'],
    drawn: { picture: 'portoro', peak: 0.075, colors: ['#050403', '#14110c', '#4a3714', '#ffc45c', '#8a661e', '#fff0cc'], rim: ['#ffce7a', 0.34] } },
  { id: 'verde', name: 'Verde', tone: 'dark', ground: '#04100b', ink: '#eefaf3', accent: '#8fe3b4', still: ['#0f2d20', '#04100b'],
    drawn: { picture: 'verde', peak: 0.08, colors: ['#020a07', '#0b2a1d', '#17503a', '#d8ffe8', '#2d7a58', '#eafff2'], rim: ['#b8f0d0', 0.26] } },
  { id: 'lapis', name: 'Lapis', tone: 'dark', ground: '#050a24', ink: '#eff3ff', accent: '#ffce72', still: ['#122a78', '#050a24'],
    drawn: { picture: 'lapis', peak: 0.075, colors: ['#030822', '#0c2070', '#1c46b8', '#ffcf6a', '#6f96e8', '#ffffff'], rim: ['#ffd98a', 0.36] } },
  { id: 'galaxy-granite', name: 'Galaxy Granite', tone: 'dark', ground: '#09090b', ink: '#f7f6f4', accent: '#f0c084', still: ['#1c1b1e', '#09090b'],
    drawn: { picture: 'galaxygranite', peak: 0.075, colors: ['#060607', '#17171b', '#2b2a30', '#ffcf92', '#c9d4ff', '#ffffff'], rim: ['#ffe2bc', 0.3] } },
  { id: 'gunmetal', name: 'Gunmetal', tone: 'dark', ground: '#0b0d10', ink: '#f2f5f8', accent: '#9fc4e8', still: ['#252a31', '#0b0d10'],
    drawn: { picture: 'gunmetal', peak: 0.085, colors: ['#090b0e', '#1e2329', '#3c454f', '#76838f', '#2b3a4a', '#f4faff'], rim: ['#d4e4f2', 0.34] } },
  { id: 'oxblood', name: 'Oxblood', tone: 'dark', ground: '#17070a', ink: '#fff2ee', accent: '#ffab94', still: ['#43121a', '#17070a'],
    drawn: { picture: 'oxblood', peak: 0.08, colors: ['#130507', '#4a1119', '#74202a', '#a8434a', '#e8cfae', '#ffffff'], rim: ['#ffc8b4', 0.26] } },
  { id: 'quilted', name: 'Quilted', tone: 'dark', ground: '#0a0a0c', ink: '#f7f5f2', accent: '#ff8a5c', still: ['#222226', '#0a0a0c'],
    drawn: { picture: 'quilted', peak: 0.075, colors: ['#060607', '#1a1a1d', '#303035', '#5a5a62', '#ff7a42', '#ffffff'], rim: ['#ffb494', 0.28] } },
  { id: 'herringbone', name: 'Herringbone', tone: 'dark', ground: '#0d0e10', ink: '#f4f4f2', accent: '#d8c49c', still: ['#2c2e32', '#0d0e10'],
    drawn: { picture: 'herringbone', peak: 0.085, colors: ['#090a0b', '#222428', '#54575c', '#7d7f82', '#8a4a30', '#ffffff'], rim: ['#e8e0cc', 0.24] } },
  { id: 'damask', name: 'Damask', tone: 'dark', ground: '#14060c', ink: '#fff0f4', accent: '#f5a3b8', still: ['#3a1020', '#14060c'],
    drawn: { picture: 'damask', peak: 0.075, colors: ['#22080f', '#2c0b16', '#5a1a30', '#8a3450', '#c8a060', '#ffffff'], rim: ['#ffc4d2', 0.24] } },
  { id: 'tolex', name: 'Tolex', tone: 'dark', ground: '#0a0a0b', ink: '#f6f5f2', accent: '#ecc67c', still: ['#212123', '#0a0a0b'],
    drawn: { picture: 'tolex', peak: 0.075, colors: ['#050506', '#18181a', '#35353a', '#ecd9a8', '#b8893a', '#ffffff'], rim: ['#ffe2a8', 0.2] } },
  { id: 'sashiko', name: 'Sashiko', tone: 'dark', ground: '#070d1e', ink: '#f2f5ff', accent: '#b8ccff', still: ['#16264e', '#070d1e'],
    drawn: { picture: 'sashiko', peak: 0.07, colors: ['#060b1a', '#10204a', '#1a2f66', '#eaf0ff', '#2a4484', '#ffffff'], rim: ['#d6e2ff', 0.2] } },
  { id: 'supergraphic', name: 'Supergraphic', tone: 'dark', ground: '#120b07', ink: '#fff4e6', accent: '#ffb648', still: ['#3a1a0c', '#120b07'],
    drawn: { picture: 'supergraphic', peak: 0.085, colors: ['#1c0f08', '#4a1c10', '#8a2f14', '#c25a16', '#e09a2c', '#f0d8a0'], rim: ['#ffd48a', 0.2] } },
  { id: 'basalt', name: 'Basalt', tone: 'dark', ground: '#0a0c0e', ink: '#f2f5f6', accent: '#9fd0d8', still: ['#262c31', '#0a0c0e'],
    drawn: { picture: 'basalt', peak: 0.085, colors: ['#07090a', '#1c2125', '#3a434a', '#6c7a80', '#2c4a4c', '#eaf6f6'], rim: ['#cfe8ea', 0.22] } },
  { id: 'acoustic-foam', name: 'Acoustic Foam', tone: 'dark', ground: '#0b0b0d', ink: '#f4f4f6', accent: '#ff7a6a', still: ['#242428', '#0b0b0d'],
    drawn: { picture: 'acousticfoam', peak: 0.075, colors: ['#060607', '#1a1a1d', '#34343a', '#52525a', '#a02a20', '#ffffff'], rim: ['#ffb4a8', 0.24] } },
  { id: 'microgroove', name: 'Microgroove', tone: 'dark', ground: '#08080a', ink: '#f6f5f8', accent: '#ffb46a', still: ['#1c1c22', '#08080a'],
    drawn: { picture: 'microgroove', peak: 0.075, colors: ['#050506', '#131318', '#2a2a33', '#7a88b0', '#c08a5a', '#ffffff'], rim: ['#ffd8b0', 0.3] } },
  { id: 'perforated', name: 'Perforated', tone: 'dark', ground: '#0c0d0f', ink: '#f4f6f8', accent: '#ffb072', still: ['#2a2d31', '#0c0d0f'],
    drawn: { picture: 'perforated', peak: 0.08, colors: ['#0a0b0d', '#24272b', '#3c4147', '#ff9a4a', '#ff5a2a', '#ffffff'], rim: ['#ffd0a8', 0.26] } },
  { id: 'versailles', name: 'Versailles', tone: 'dark', ground: '#130b06', ink: '#fdf3e6', accent: '#edb878', still: ['#3a2212', '#130b06'],
    drawn: { picture: 'versailles', peak: 0.085, colors: ['#0c0603', '#33200f', '#5e3b1c', '#8f6030', '#1c1008', '#ffe0b0'], rim: ['#ffdcaa', 0.24] } },
  { id: 'byzantium', name: 'Byzantium', tone: 'dark', ground: '#0a0a18', ink: '#fdf6e4', accent: '#f4c86a', still: ['#22245a', '#0a0a18'],
    drawn: { picture: 'byzantium', peak: 0.075, colors: ['#07081a', '#141a52', '#2a3fa0', '#f0b848', '#1f7a6a', '#fff0b8'], rim: ['#ffdf8a', 0.3] } },
  { id: 'bathymetry', name: 'Bathymetry', tone: 'dark', ground: '#04111c', ink: '#eaf7ff', accent: '#7fdcf0', still: ['#0f4460', '#04111c'],
    drawn: { picture: 'bathymetry', peak: 0.08, colors: ['#030c16', '#08263c', '#0f4a66', '#2a8aa0', '#8adce8', '#ffffff'], rim: ['#b4ecf6', 0.26] } },
  { id: 'arcade-carpet', name: 'Arcade Carpet', tone: 'dark', ground: '#0a0814', ink: '#f8f4ff', accent: '#ff7ad8', still: ['#1c1440', '#0a0814'],
    drawn: { picture: 'arcadecarpet', peak: 0.07, colors: ['#070510', '#120d28', '#ff3ea8', '#2ee6e0', '#ffd23a', '#8a5aff'], rim: ['#ffb0ea', 0.26] } },
  { id: 'nightfall', name: 'Nightfall', tone: 'dark', ground: '#0a0a1c', ink: '#fdf3ee', accent: '#ffad7a', still: ['#0c1030', '#4a1f1c'],
    drawn: { picture: 'nightfall', peak: 0.085, colors: ['#060818', '#141a44', '#4a2450', '#b04a34', '#ff9a4a', '#ffe0b0'], rim: ['#ffd0a4', 0.24] } },
  { id: 'plum', name: 'Plum', tone: 'dark', ground: '#160719', ink: '#fdf0fc', accent: '#f0a4e6', still: ['#4a1a50', '#160719'],
    drawn: { picture: 'plum', peak: 0.085, colors: ['#0f0412', '#2f0f36', '#5a1f62', '#94408f', '#1c0a2c', '#ffd0f4'], rim: ['#ffc4f2', 0.28] } },
  { id: 'merlot', name: 'Merlot', tone: 'dark', ground: '#160408', ink: '#fff0f0', accent: '#ff9f9f', still: ['#4a0c16', '#160408'],
    drawn: { picture: 'merlot', peak: 0.08, colors: ['#0d0204', '#360711', '#701022', '#c0283c', '#ff8a70', '#ffe0d8'], rim: ['#ffb8b4', 0.28] } },
  { id: 'petrol', name: 'Petrol', tone: 'dark', ground: '#03141a', ink: '#eafaff', accent: '#7fdcec', still: ['#0c4250', '#03141a'],
    drawn: { picture: 'petrol', peak: 0.08, colors: ['#020c10', '#06303c', '#0e5668', '#3a98a8', '#041c2a', '#d0f8ff'], rim: ['#b0ecf6', 0.3] } },
  { id: 'graphite', name: 'Graphite', tone: 'dark', ground: '#101113', ink: '#f4f5f6', accent: '#c4ccd6', still: ['#33363a', '#101113'],
    drawn: { picture: 'graphite', peak: 0.085, colors: ['#0b0c0d', '#26282b', '#4a4e54', '#82888f', '#17181a', '#ffffff'], rim: ['#e4eaf0', 0.24] } },
  { id: 'ultraviolet', name: 'Ultraviolet', tone: 'dark', ground: '#0b0522', ink: '#f6f0ff', accent: '#c4a2ff', still: ['#3a12a0', '#0b0522'],
    drawn: { picture: 'ultraviolet', peak: 0.08, colors: ['#06031a', '#2410a0', '#7a1cd8', '#e0309c', '#1030d0', '#ffffff'], rim: ['#dcc4ff', 0.26] } },
  { id: 'abyss', name: 'Abyss', tone: 'dark', ground: '#020f18', ink: '#e8f9ff', accent: '#74d8ea', still: ['#0e4a60', '#020f18'],
    drawn: { picture: 'abyss', peak: 0.08, colors: ['#01060c', '#04283c', '#0f5e74', '#5ac0cc', '#02121c', '#e0ffff'], rim: ['#a8ecf4', 0.24] } },
  { id: 'northern-pines', name: 'Northern Pines', tone: 'dark', ground: '#07110f', ink: '#eef8f5', accent: '#a4e0cc', still: ['#2c4a48', '#07110f'],
    drawn: { picture: 'northernpines', peak: 0.085, colors: ['#030807', '#12302c', '#2f5a56', '#6f9a96', '#0a1c1a', '#ffffff'], rim: ['#cceee4', 0.22] } },
  { id: 'blue-hour', name: 'Blue Hour', tone: 'dark', ground: '#060d1e', ink: '#eff5ff', accent: '#ffc98a', still: ['#22406e', '#060d1e'],
    drawn: { picture: 'bluehour', peak: 0.085, colors: ['#040914', '#12264c', '#2f5486', '#7f9cc4', '#ffc070', '#ffffff'], rim: ['#cfe0fa', 0.24] } },
  { id: 'milky-way', name: 'Milky Way', tone: 'dark', ground: '#05070f', ink: '#f2f5ff', accent: '#b4c8ff', still: ['#182038', '#05070f'],
    drawn: { picture: 'milkyway', peak: 0.075, colors: ['#030409', '#0e1630', '#3a3a62', '#a07a70', '#d8a890', '#ffffff'], rim: ['#d4e0ff', 0.24] } },
  { id: 'smoke', name: 'Smoke', tone: 'dark', ground: '#08090c', ink: '#f3f5f9', accent: '#b8c6e0', still: ['#20242e', '#08090c'],
    drawn: { picture: 'smoke', peak: 0.08, colors: ['#050608', '#11141b', '#3a4458', '#8a9ab8', '#5a4a6a', '#ffffff'], rim: ['#dce6f8', 0.24] } },
  { id: 'dichroic', name: 'Dichroic', tone: 'dark', ground: '#080812', ink: '#f6f4ff', accent: '#ffb48a', still: ['#1e1c3c', '#080812'],
    drawn: { picture: 'dichroic', peak: 0.08, colors: ['#05050c', '#12122a', '#ff5a3a', '#2a7aff', '#20c8a0', '#d04aff'], rim: ['#e4dcff', 0.26] } },
  { id: 'monstera', name: 'Monstera', tone: 'dark', ground: '#04100a', ink: '#eefaf2', accent: '#a4e88a', still: ['#123a24', '#04100a'],
    drawn: { picture: 'monstera', peak: 0.08, colors: ['#020906', '#0a2a1a', '#175236', '#3a8a4e', '#7ac06a', '#e8ffe0'], rim: ['#c4f0c0', 0.22] } },
  { id: 'cyanotype', name: 'Cyanotype', tone: 'dark', ground: '#041230', ink: '#f0f6ff', accent: '#b4d4ff', still: ['#103a80', '#041230'],
    drawn: { picture: 'cyanotype', peak: 0.085, colors: ['#030e28', '#08245c', '#14469a', '#e4f0ff', '#5a90d8', '#ffffff'], rim: ['#d0e4ff', 0.22] } },
  { id: 'ginkgo', name: 'Ginkgo', tone: 'dark', ground: '#0a0f1e', ink: '#fbf6e8', accent: '#f4ce6a', still: ['#1e2a4a', '#0a0f1e'],
    drawn: { picture: 'ginkgo', peak: 0.07, colors: ['#080c18', '#142038', '#24365a', '#f0c448', '#b8862a', '#fff4c0'], rim: ['#ffe6a0', 0.24] } },
  { id: 'linocut', name: 'Linocut', tone: 'dark', ground: '#0a0e16', ink: '#f6f4ec', accent: '#f0c070', still: ['#1c2a40', '#0a0e16'],
    drawn: { picture: 'linocut', peak: 0.075, colors: ['#070a10', '#131d30', '#2c4468', '#f4ead0', '#f0c070', '#ffffff'], rim: ['#f8e8c4', 0.2] } },

  // --- drawn once: light --------------------------------------------------------------------
  { id: 'calacatta', name: 'Calacatta', tone: 'light', ground: '#f6f4f0', ink: '#16171a', accent: '#8a5a14', lamp: '#ffd08a', still: ['#fbfaf7', '#e6e2dc'],
    drawn: { picture: 'calacatta', peak: 0.42, colors: ['#fcfbf8', '#e9e6e1', '#b4b0ac', '#8a8784', '#e0b468', '#ffffff'], rim: ['#ffffff', 0.7] } },
  { id: 'white-oak', name: 'White Oak', tone: 'light', ground: '#f5ecdf', ink: '#231a10', accent: '#8a5212', lamp: '#ffd09a', still: ['#faf3e8', '#e6d4ba'],
    drawn: { picture: 'whiteoak', peak: 0.44, colors: ['#fbf4e8', '#eedcc2', '#d8bc94', '#b8925f', '#f3e6d2', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'rose-quartz', name: 'Rose Quartz', tone: 'light', ground: '#fbeaee', ink: '#2a1319', accent: '#a82e52', lamp: '#ffb0c6', still: ['#fff4f6', '#f2cdd6'],
    drawn: { picture: 'rosequartz', peak: 0.45, colors: ['#fff6f7', '#fbd9e0', '#f2b2c0', '#e88ba2', '#fff0e8', '#ffffff'], rim: ['#ffffff', 0.7] } },
  { id: 'snowdrift', name: 'Snowdrift', tone: 'light', ground: '#f1f5fb', ink: '#131a26', accent: '#2a5aa8', lamp: '#b0ccff', still: ['#fbfcff', '#d8e2f2'],
    drawn: { picture: 'snowdrift', peak: 0.45, colors: ['#fefeff', '#eaf0fa', '#c4d3ea', '#93abd2', '#fff0e2', '#ffffff'], rim: ['#ffffff', 0.7] } },
  { id: 'cable-knit', name: 'Cable Knit', tone: 'light', ground: '#f7f0e4', ink: '#201911', accent: '#8a4a1c', lamp: '#ffc79c', still: ['#fcf7ee', '#e6d9c2'],
    drawn: { picture: 'cableknit', peak: 0.44, colors: ['#fdf9f1', '#f2e8d6', '#d9c8aa', '#b39c78', '#fffaf0', '#ffffff'], rim: ['#ffffff', 0.55] } },
  { id: 'eyelet', name: 'Eyelet', tone: 'light', ground: '#f3f6fb', ink: '#161a24', accent: '#3a5aa8', lamp: '#b8ccff', still: ['#fcfdff', '#dbe3f2'],
    drawn: { picture: 'eyelet', peak: 0.48, colors: ['#ffffff', '#f1f4fa', '#d3dbea', '#a9b8d4', '#b8d0f2', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'boomerang', name: 'Boomerang', tone: 'light', ground: '#e9f4f1', ink: '#13201e', accent: '#b03c20', lamp: '#ffb298', still: ['#f6fbf9', '#cde4de'],
    drawn: { picture: 'boomerang', peak: 0.42, colors: ['#eef8f4', '#8ed0c4', '#ff9c84', '#f7cf6a', '#a0a8b4', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'atomic-age', name: 'Atomic Age', tone: 'light', ground: '#f8f0e2', ink: '#201812', accent: '#0f6a70', lamp: '#98f0f4', still: ['#fdf8ee', '#ecdcc0'],
    drawn: { picture: 'atomicage', peak: 0.42, colors: ['#fbf4e6', '#f08a5c', '#58b8b0', '#f2c452', '#8a7a6a', '#ffffff'], rim: ['#ffffff', 0.55] } },
  { id: 'memphis', name: 'Memphis', tone: 'light', ground: '#fdeef0', ink: '#1f1620', accent: '#0f5fa0', lamp: '#a0d4ff', still: ['#fff7f7', '#fbd8dc'],
    drawn: { picture: 'memphis', peak: 0.42, colors: ['#ffe9ea', '#ff8aa4', '#4cc4c0', '#ffd24a', '#8a6cff', '#3a3444'], rim: ['#ffffff', 0.6] } },
  { id: 'de-stijl', name: 'De Stijl', tone: 'light', ground: '#f6f5f0', ink: '#141416', accent: '#b01c14', lamp: '#ffa49c', still: ['#fbfaf6', '#e6e5de'],
    drawn: { picture: 'destijl', peak: 0.42, colors: ['#fbfaf5', '#ecebe4', '#ff5a44', '#4a86e8', '#ffd23a', '#2a2a2e'], rim: ['#ffffff', 0.4] } },
  { id: 'swiss', name: 'Swiss', tone: 'light', ground: '#f6f4f0', ink: '#16161a', accent: '#c02214', lamp: '#ffa596', still: ['#fbfaf8', '#e8e4de'],
    drawn: { picture: 'swiss', peak: 0.42, colors: ['#faf8f4', '#ff5a3c', '#ff8a6c', '#eae6de', '#ffb89c', '#ffffff'], rim: ['#ffffff', 0.5] } },
  { id: 'parquet', name: 'Parquet', tone: 'light', ground: '#f6ead8', ink: '#22180c', accent: '#8a4a10', lamp: '#ffcb94', still: ['#fbf3e6', '#e6cfac'],
    drawn: { picture: 'parquet', peak: 0.43, colors: ['#fbf1e0', '#eed6b2', '#d9b483', '#b88c54', '#f4e0c0', '#ffffff'], rim: ['#ffffff', 0.55] } },
  { id: 'bargello', name: 'Bargello', tone: 'light', ground: '#fbf0ec', ink: '#25151a', accent: '#a02c5a', lamp: '#ffb0d0', still: ['#fff8f4', '#f4d8d4'],
    drawn: { picture: 'bargello', peak: 0.42, colors: ['#fff8f0', '#ffc6b0', '#ff9a96', '#e87aa6', '#a88ad0', '#6cb0c8'], rim: ['#ffffff', 0.55] } },
  { id: 'confetti', name: 'Confetti', tone: 'light', ground: '#fbf8f4', ink: '#1c181c', accent: '#b02c6a', lamp: '#ffb0d8', still: ['#fffdfa', '#f2eae2'],
    drawn: { picture: 'confetti', peak: 0.43, colors: ['#fffdf9', '#ff8aa8', '#ffcf52', '#5cc8b4', '#6ea4f0', '#c08af0'], rim: ['#ffffff', 0.55] } },
  { id: 'delft', name: 'Delft', tone: 'light', ground: '#f0f4fa', ink: '#121a2c', accent: '#1f479c', lamp: '#acc8ff', still: ['#fbfcfe', '#d6e0f2'],
    drawn: { picture: 'delft', peak: 0.42, colors: ['#fbfcfe', '#e8eef8', '#a4bce4', '#5a80c8', '#d0dcf0', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'willow', name: 'Willow', tone: 'light', ground: '#f3f1e2', ink: '#1c2014', accent: '#4a6a1c', lamp: '#d4f09a', still: ['#f9f7ec', '#dce0c4'],
    drawn: { picture: 'willow', peak: 0.42, colors: ['#f8f5e8', '#dfe6cc', '#a8bc8c', '#7a9468', '#c8a878', '#ffffff'], rim: ['#ffffff', 0.55] } },
  { id: 'magnolia', name: 'Magnolia', tone: 'light', ground: '#eaf2f8', ink: '#1a1c24', accent: '#a03a64', lamp: '#ffb0d2', still: ['#f6fafd', '#d2e2ee'],
    drawn: { picture: 'magnolia', peak: 0.44, colors: ['#f6fafd', '#d6e6f2', '#fff6fa', '#ea7ba6', '#8a7670', '#c8d8a8'], rim: ['#ffffff', 0.6] } },
  { id: 'dawn', name: 'Dawn', tone: 'light', ground: '#fdeee6', ink: '#24181c', accent: '#a83a30', lamp: '#ffb4a4', still: ['#dfe6f6', '#ffdcc4'],
    drawn: { picture: 'dawn', peak: 0.45, colors: ['#cfdcf4', '#f2e4ee', '#ffd4bc', '#ffb48a', '#fff3d0', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'cotton-candy', name: 'Cotton Candy', tone: 'light', ground: '#fbeef6', ink: '#221824', accent: '#a8348a', lamp: '#ffb4ee', still: ['#d4e6ff', '#ffdcec'],
    drawn: { picture: 'cottoncandy', peak: 0.47, colors: ['#c4e0ff', '#ffc4e0', '#fff0f8', '#e0ccff', '#ffe4d0', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'apricot', name: 'Apricot', tone: 'light', ground: '#fee8d4', ink: '#2a180c', accent: '#a83c0c', lamp: '#ffb890', still: ['#fff2e4', '#ffcfa4'],
    drawn: { picture: 'apricot', peak: 0.45, colors: ['#fff4e8', '#ffdcbc', '#ffc090', '#ffa468', '#ffe6d6', '#ffffff'], rim: ['#ffffff', 0.7] } },
  { id: 'morning-fog', name: 'Morning Fog', tone: 'light', ground: '#eef1f3', ink: '#161a1e', accent: '#2f5f7a', lamp: '#b0e0fa', still: ['#f8fafb', '#d2dadf'],
    drawn: { picture: 'morningfog', peak: 0.44, colors: ['#f8fafb', '#dfe6ea', '#b4c2ca', '#8b9ea8', '#fdf0e2', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'glacier', name: 'Glacier', tone: 'light', ground: '#e8f3fa', ink: '#0f1c26', accent: '#0f5a8a', lamp: '#9cd8ff', still: ['#f8fcff', '#bfdef0'],
    drawn: { picture: 'glacier', peak: 0.43, colors: ['#fafdff', '#d2eaf6', '#96cbe6', '#5ca4d0', '#c0f0ee', '#ffffff'], rim: ['#ffffff', 0.7] } },
  { id: 'above-the-clouds', name: 'Above the Clouds', tone: 'light', ground: '#eef5fd', ink: '#141c28', accent: '#1f56a0', lamp: '#a8ccff', still: ['#a8d0f8', '#fdf6f0'],
    drawn: { picture: 'abovetheclouds', peak: 0.44, colors: ['#8cc0f4', '#d4e8fc', '#ffffff', '#c4d4ec', '#fff0dc', '#ffffff'], rim: ['#ffffff', 0.7] } },
  { id: 'sherbet', name: 'Sherbet', tone: 'light', ground: '#fdeee8', ink: '#251820', accent: '#a83460', lamp: '#ffb4d0', still: ['#fff4e4', '#f8d4ec'],
    drawn: { picture: 'sherbet', peak: 0.46, colors: ['#fff2dc', '#ffb08c', '#ff9cc0', '#c0a4f4', '#ffdc8c', '#a4dcf0'], rim: ['#ffffff', 0.6] } },
  { id: 'shallows', name: 'Shallows', tone: 'light', ground: '#e2f6f4', ink: '#0e2022', accent: '#0a6672', lamp: '#90f0fa', still: ['#f2fcf8', '#a8e4e0'],
    drawn: { picture: 'shallows', peak: 0.43, colors: ['#fdf4e0', '#c8f0e4', '#86dcd8', '#54bccc', '#ffffff', '#ffffff'], rim: ['#ffffff', 0.7] } },
  { id: 'vortex-street', name: 'Vortex Street', tone: 'light', ground: '#f3f7fa', ink: '#121c26', accent: '#a83a34', lamp: '#ffb4a8', still: ['#fbfdfe', '#dce8f0'],
    drawn: { picture: 'vortexstreet', peak: 0.43, colors: ['#fafcfd', '#e6eff5', '#2f86b8', '#e8705c', '#9cc8e0', '#f8c4b4'], rim: ['#ffffff', 0.6] } },
  { id: 'hypotrochoid', name: 'Hypotrochoid', tone: 'light', ground: '#fafaf6', ink: '#1a1c20', accent: '#2458a8', lamp: '#a8d0ff', still: ['#fefefb', '#e9e9e2'],
    drawn: { picture: 'hypotrochoid', peak: 0.43, words: 0.52, colors: ['#fefefc', '#f1f1ec', '#2f6fd0', '#e04a5c', '#2f9c74', '#9050c8'], rim: ['#ffffff', 0.6] } },
  { id: 'newtons-method', name: "Newton's Method", tone: 'light', ground: '#f7f5f8', ink: '#1c1a26', accent: '#9a3a68', lamp: '#ffb4d8', still: ['#fdfcfe', '#e8e2ec'],
    drawn: { picture: 'newtonsmethod', peak: 0.45, colors: ['#fdfcfd', '#f8a8b4', '#a4cdf4', '#fbdc94', '#ffffff', '#b8a4dc'], rim: ['#ffffff', 0.6] } },
  { id: 'koch-snowflake', name: 'Koch Snowflake', tone: 'light', ground: '#eff5fb', ink: '#121c2a', accent: '#2a5a9c', lamp: '#a8d0ff', still: ['#fafdff', '#d4e2f2'],
    drawn: { picture: 'kochsnowflake', peak: 0.44, colors: ['#fbfdff', '#dfeaf6', '#a8c8ec', '#bcb8ec', '#8cb4e0', '#ffffff'], rim: ['#ffffff', 0.7] } },
  { id: 'gray-code', name: 'Gray Code', tone: 'light', ground: '#faf6ef', ink: '#201a18', accent: '#a83c22', lamp: '#ffb896', still: ['#fefcf7', '#ece4d8'],
    drawn: { picture: 'graycode', peak: 0.44, words: 0.52, colors: ['#fefcf7', '#f07850', '#f4a45c', '#f7c878', '#6cb8bc', '#4a90b8'], rim: ['#ffffff', 0.6] } },
  { id: 'reuleaux', name: 'Reuleaux', tone: 'light', ground: '#fcf7ec', ink: '#241e1a', accent: '#a83e28', lamp: '#ffbc98', still: ['#fffcf5', '#f0e6d4'],
    drawn: { picture: 'reuleaux', peak: 0.43, colors: ['#fffcf5', '#f4806c', '#f4c04c', '#5cb4ac', '#88b4e0', '#f4a8b8'], rim: ['#ffffff', 0.6] } },
  { id: 'hyperbolic', name: 'Hyperbolic', tone: 'light', ground: '#f0f8f7', ink: '#12211f', accent: '#1c6a68', lamp: '#94f0ea', still: ['#fafefd', '#cfe6e4'],
    drawn: { picture: 'hyperbolic', peak: 0.44, colors: ['#fdfffe', '#d4eeea', '#8cd0cc', '#6cb0cc', '#f8d898', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'truchet', name: 'Truchet', tone: 'light', ground: '#f9f6fb', ink: '#201828', accent: '#80308c', lamp: '#f0b4fc', still: ['#fefcff', '#e8def0'],
    drawn: { picture: 'truchet', peak: 0.45, words: 0.52, colors: ['#ffffff', '#f8a89c', '#f0a0cc', '#b4a4f0', '#94c4f4', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'golden-section', name: 'Golden Section', tone: 'light', ground: '#fbf6ee', ink: '#241c18', accent: '#a4441c', lamp: '#ffc094', still: ['#fefbf5', '#f0e4d2'],
    drawn: { picture: 'goldensection', peak: 0.44, colors: ['#fefbf5', '#f6b888', '#f48470', '#64b0b0', '#b4d4d0', '#f8d890'], rim: ['#ffffff', 0.6] } },
  { id: 'platonic-solids', name: 'Platonic Solids', tone: 'light', ground: '#f8f6f3', ink: '#1e1c22', accent: '#6a3c94', lamp: '#d8b8ff', still: ['#fdfcfa', '#e8e2dc'],
    drawn: { picture: 'platonicsolids', peak: 0.44, colors: ['#fdfcfa', '#f07860', '#e8b040', '#4cb09c', '#a068c8', '#4c8cd4'], rim: ['#ffffff', 0.6] } },
  { id: 'wave-field', name: 'Wave Field', tone: 'light', ground: '#f3f6fd', ink: '#141a2c', accent: '#8a3490', lamp: '#f0b8ff', still: ['#fcfdff', '#dce4f8'],
    drawn: { picture: 'wavefield', peak: 0.43, words: 0.52, colors: ['#fbfcff', '#e4ebfa', '#4c7ce8', '#a06ce0', '#f07ca8', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'sombrero', name: 'Sombrero', tone: 'light', ground: '#f3f8f7', ink: '#13211f', accent: '#a03c3c', lamp: '#ffb4a8', still: ['#fbfefd', '#d6e8e4'],
    drawn: { picture: 'sombrero', peak: 0.44, colors: ['#fbfefd', '#8cc8dc', '#a4dcc0', '#f8dc90', '#f49080', '#ffffff'], rim: ['#ffffff', 0.6] } },
  { id: 'menger-sponge', name: 'Menger Sponge', tone: 'light', ground: '#f9f5f1', ink: '#241c1c', accent: '#9c4430', lamp: '#ffbca4', still: ['#fefcf9', '#eadfd8'],
    drawn: { picture: 'mengersponge', peak: 0.45, colors: ['#fffdf8', '#f8e0c8', '#f4b8a8', '#c0b4d8', '#a8b8dc', '#ffffff'], rim: ['#ffffff', 0.6] } },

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
  { id: 'plasma-globe', name: 'Plasma Globe', tone: 'dark', ground: '#07040f', ink: '#f6efff', accent: '#d3a2ff', still: ['#120826', '#07040f'],
    motion: { picture: 'plasma', peak: 0.075, colors: ['#040209', '#1c0a48', '#7a34ff', '#ff5aa8', '#ffe2f6', '#000000'], rim: ['#c08aff', 0.6] } },
  { id: 'moon-jellies', name: 'Moon Jellies', tone: 'dark', ground: '#030818', ink: '#eaf2ff', accent: '#ff9fd0', still: ['#0a2450', '#030818'],
    motion: { picture: 'jellies', peak: 0.08, colors: ['#020613', '#0b2f66', '#5a8cff', '#ff7ac2', '#d8e6ff', '#000000'], rim: ['#8fb8ff', 0.5] } },
  { id: 'laser-show', name: 'Laser Show', tone: 'dark', ground: '#03050a', ink: '#effff6', accent: '#5dffa6', still: ['#061018', '#03050a'],
    motion: { picture: 'laser', peak: 0.08, colors: ['#020308', '#1aff7a', '#2f6bff', '#ff2fa0', '#0a1a2a', '#000000'], rim: ['#5dffa6', 0.45] } },
  { id: 'moonlight', name: 'Moonlight', tone: 'dark', ground: '#040812', ink: '#eef3ff', accent: '#ffe2ae', still: ['#0a1428', '#040812'],
    motion: { picture: 'moonlight', peak: 0.08, colors: ['#03060f', '#122544', '#fff0d2', '#7f98c8', '#050a16', '#000000'], rim: ['#ffe9c4', 0.45] } },
  { id: 'sky-lanterns', name: 'Sky Lanterns', tone: 'dark', ground: '#080611', ink: '#fff2e2', accent: '#ffb04c', still: ['#0c0a22', '#2a1218'],
    motion: { picture: 'lanterns', peak: 0.08, colors: ['#050510', '#1a1638', '#ff8a2a', '#ffd98a', '#7a2a18', '#000000'], rim: ['#ffb04c', 0.45] } },
  { id: 'dance-floor', name: 'Dance Floor', tone: 'dark', ground: '#07050d', ink: '#fbf4ff', accent: null, idle: '#ff5ab4', lamp: '#ff5ab4', still: ['#140a22', '#07050d'],
    motion: { picture: 'dancefloor', peak: 0.085, colors: ['#040308', '#ff2f8f', '#2fb8ff', '#ffb52e', '#1a0f2c', '#ffffff'], rim: ['#ffffff', 0.35],
      cover: { slots: [[1, 0, 0.55, 2.0], [2, 1, 0.55, 2.0], [3, 2, 0.58, 2.0]] } } },
  { id: 'fiber-optic', name: 'Fiber Optic', tone: 'dark', ground: '#05040d', ink: '#f5f1ff', accent: '#7fe0ff', still: ['#0e0a24', '#05040d'],
    motion: { picture: 'fiberoptic', peak: 0.075, colors: ['#030208', '#22e0ff', '#7a3cff', '#ff3fa8', '#ffb347', '#120a30'], rim: ['#7fe0ff', 0.45] } },
  { id: 'sea-sparkle', name: 'Sea Sparkle', tone: 'dark', ground: '#030812', ink: '#ebf7ff', accent: '#6fd8ff', still: ['#071a30', '#030812'],
    motion: { picture: 'seasparkle', peak: 0.08, colors: ['#02050c', '#0a2342', '#0a6cff', '#5ff0ff', '#071320', '#c9dcff'], rim: ['#6fd8ff', 0.5] } },
  { id: 'night-flight', name: 'Night Flight', tone: 'dark', ground: '#05060d', ink: '#fff5e8', accent: '#ffbe6a', still: ['#0c1226', '#05060d'],
    motion: { picture: 'nightflight', peak: 0.075, colors: ['#03040a', '#18244a', '#ff9a3c', '#dfe9ff', '#ff3b30', '#2a3350'], rim: ['#ffbe6a', 0.45] } },
  { id: 'incense', name: 'Incense', tone: 'dark', ground: '#060709', ink: '#f7f5f0', accent: '#ffb27a', still: ['#101318', '#060709'],
    motion: { picture: 'incense', peak: 0.085, colors: ['#040507', '#141a22', '#9fc0e6', '#ff6a2a', '#d8a8e0', '#000000'], rim: ['#ffb27a', 0.4] } },
  { id: 'synthwave', name: 'Synthwave', tone: 'dark', ground: '#09040f', ink: '#fff0fb', accent: '#ff8ad0', still: ['#1a0834', '#09040f'],
    motion: { picture: 'synthwave', peak: 0.08, colors: ['#05020a', '#2a0a5a', '#ff2a9a', '#ffc24a', '#22d8ff', '#ff5a3c'], rim: ['#ff8ad0', 0.5] } },
  { id: 'orrery', name: 'Orrery', tone: 'dark', ground: '#07080e', ink: '#fff5e3', accent: '#f2c272', still: ['#121627', '#07080e'],
    motion: { picture: 'orrery', peak: 0.085, colors: ['#05060b', '#131a30', '#d9a048', '#ffe6b4', '#4a8ad8', '#d8603a'], rim: ['#f2c272', 0.45] } },
  { id: 'mainframe', name: 'Mainframe', tone: 'dark', ground: '#040806', ink: '#f0fff6', accent: null, idle: '#5dff9a', lamp: '#5dff9a', still: ['#08140d', '#040806'],
    motion: { picture: 'mainframe', peak: 0.075, colors: ['#020503', '#3dff8a', '#000000', '#000000', '#000000', '#000000'], rim: ['#ffffff', 0.3],
      cover: { sharp: true, idle: ['#0a5a34', '#1fae62', '#8affc0', '#0e3f5a'] } } },
  { id: 'rings-of-saturn', name: 'Rings of Saturn', tone: 'dark', ground: '#07060a', ink: '#fff6e8', accent: '#ffd08c', still: ['#171310', '#07060a'],
    motion: { picture: 'saturn', peak: 0.085, colors: ['#030306', '#f0d2a0', '#b89268', '#fff2d6', '#6a5a78', '#000000'], rim: ['#ffe6bc', 0.2] } },
  { id: 'solar-flare', name: 'Solar Flare', tone: 'dark', ground: '#0b0301', ink: '#fff4e4', accent: '#ffb84a', still: ['#050201', '#3a1002'],
    motion: { picture: 'solarflare', peak: 0.085, glass: 0.26, colors: ['#030101', '#8a1200', '#ff4a00', '#ff9a14', '#ffe9a8', '#000000'], rim: ['#ffb84a', 0.35] } },
  { id: 'low-orbit', name: 'Low Orbit', tone: 'dark', ground: '#04060c', ink: '#ffffff', dim: 0.86, faint: 0.7, accent: '#8fd4ff', still: ['#060d1c', '#04060c'],
    motion: { picture: 'loworbit', image: new URL('./screens/earth-night.webp', import.meta.url).href, round: true, gray: true, peak: 0.1, glass: 0.4, halo: 1, colors: ['#010206', '#071228', '#ffb45a', '#3f9cff', '#57e0a0', '#fff4e0'], rim: ['#7fc8ff', 0.35] } },
  { id: 'harmonics', name: 'Harmonics', tone: 'dark', ground: '#04050c', ink: '#f2f6ff', accent: '#86c8ff', still: ['#0a1030', '#04050c'],
    motion: { picture: 'harmonics', peak: 0.08, colors: ['#020309', '#2a5cff', '#18d8d0', '#b44cff', '#ff4a8a', '#ffb24a'], rim: ['#86c8ff', 0.45] } },
  { id: 'late-show', name: 'Late Show', tone: 'dark', ground: '#06070a', ink: '#f4f7ff', accent: null, idle: '#8fc4ff', lamp: '#8fc4ff', still: ['#10141c', '#06070a'],
    motion: { picture: 'lateshow', peak: 0.085, colors: ['#030405', '#9fc4ff', '#000000', '#000000', '#000000', '#000000'], rim: ['#ffffff', 0.35],
      cover: { sharp: true, reach: 1.7, idle: ['#14406a', '#6a2a8a', '#e0a040', '#2a8a7a'] } } },
  { id: 'night-train', name: 'Night Train', tone: 'dark', ground: '#05070d', ink: '#f3f3ee', accent: '#ffcf8a', still: ['#101a2e', '#05070d'],
    motion: { picture: 'nighttrain', peak: 0.075, colors: ['#04060c', '#1a2c4c', '#ffc070', '#dfe8f4', '#060a10', '#ff6a4a'], rim: ['#ffcf8a', 0.4] } },
  { id: 'maelstrom', name: 'Maelstrom', tone: 'dark', ground: '#030b10', ink: '#ecfaff', accent: '#7fe0e6', still: ['#0a2a34', '#030b10'],
    motion: { picture: 'maelstrom', peak: 0.08, colors: ['#010406', '#0a3a48', '#1f8a94', '#d8f6f4', '#0a5a4a', '#000000'], rim: ['#7fe0e6', 0.45] } },
  { id: 'planisphere', name: 'Planisphere', tone: 'dark', ground: '#050a18', ink: '#fff6e0', accent: '#f0c878', still: ['#0b1836', '#050a18'],
    motion: { picture: 'planisphere', peak: 0.08, colors: ['#03060f', '#10265a', '#e0b060', '#fff2cc', '#7fa8e0', '#5a3a1c'], rim: ['#f0c878', 0.35] } },
  { id: 'night-cab', name: 'Night Cab', tone: 'dark', ground: '#07060f', ink: '#fff5f2', accent: '#ff86b4', still: ['#1a1238', '#07060f'],
    motion: { picture: 'nightcab', peak: 0.08, colors: ['#04030a', '#1c1846', '#ffb04a', '#ff2f74', '#22c8ff', '#2ee6a0'], rim: ['#ff86b4', 0.4] } },
  { id: 'spiral-galaxy', name: 'Spiral Galaxy', tone: 'dark', ground: '#04050c', ink: '#f4f1ff', accent: '#ffcf96', still: ['#1c1c3c', '#04050c'],
    motion: { picture: 'galaxy', peak: 0.085, colors: ['#020308', '#1a2f78', '#6f9cff', '#ffc98a', '#ff5f8f', '#ffffff'], rim: ['#ffdcae', 0.4] } },
  { id: 'snow-globe', name: 'Snow Globe', tone: 'dark', ground: '#070b18', ink: '#f6f4ff', accent: '#ffc877', still: ['#1c2a4e', '#070b18'],
    motion: { picture: 'snowglobe', peak: 0.085, colors: ['#050817', '#1d2f5e', '#8ea6d8', '#ffb55c', '#0a1226', '#ffffff'], rim: ['#ffd9a0', 0.4] } },
  { id: 'rose-window', name: 'Rose Window', tone: 'dark', ground: '#07060d', ink: '#fff6e8', accent: '#ffc65e', still: ['#231c46', '#07060d'],
    motion: { picture: 'rosewindow', peak: 0.085, colors: ['#040309', '#1f3cff', '#ff1f3c', '#ffb52e', '#12b886', '#8a2bff'], rim: ['#ffcf7a', 0.4] } },
  { id: 'downtown', name: 'Downtown', tone: 'dark', ground: '#06070f', ink: '#f7f5ff', accent: '#ffc46a', still: ['#1b1d40', '#06070f'],
    motion: { picture: 'downtown', peak: 0.08, colors: ['#030409', '#1b2452', '#ffbe62', '#ff3f8e', '#2fd8ff', '#fff2d6'], rim: ['#ffd08a', 0.4] } },
  { id: 'night-blossoms', name: 'Night Blossoms', tone: 'dark', ground: '#080611', ink: '#fff3f7', accent: '#ff9ec4', still: ['#2c1a3e', '#080611'],
    motion: { picture: 'nightblossoms', peak: 0.085, colors: ['#04030b', '#1d1440', '#ff8fbe', '#ffd6e6', '#2a1016', '#ffb45c'], rim: ['#ffc4dc', 0.4] } },
  { id: 'heads-up', name: 'Heads-Up', tone: 'dark', ground: '#03070d', ink: '#eefaff', accent: '#4fd8ff', still: ['#0b2a3e', '#03070d'],
    motion: { picture: 'headsup', peak: 0.07, colors: ['#010409', '#0a3a5a', '#3fd0ff', '#ffa23a', '#ff3d52', '#d8f6ff'], rim: ['#7fe0ff', 0.45] } },
  { id: 'earthrise', name: 'Earthrise', tone: 'dark', ground: '#060608', ink: '#f7f7f8', accent: '#8cc4ff', still: ['#26262a', '#060608'],
    motion: { picture: 'earthrise', image: new URL('./screens/earth-moon.webp', import.meta.url).href, round: true, gray: true, peak: 0.085, colors: ['#010103', '#cfc8bf', '#6c6660', '#4d9dff', '#ffffff', '#3f9a5a'], rim: ['#ffffff', 0.3] } },
  { id: 'nixie', name: 'Nixie', tone: 'dark', ground: '#0a0604', ink: '#fff2e2', accent: '#ff9a4a', still: ['#3a1a08', '#0a0604'],
    motion: { picture: 'nixie', peak: 0.085, colors: ['#030201', '#ff5a14', '#ffb060', '#6a5cff', '#8a8f98', '#ffffff'], rim: ['#ffb070', 0.45] } },
  { id: 'serpent', name: 'Serpent', tone: 'dark', ground: '#030a08', ink: '#effff6', accent: '#4be0a0', still: ['#0d3a2c', '#030a08'],
    motion: { picture: 'serpent', peak: 0.085, colors: ['#010504', '#12a06a', '#d8a52a', '#0a3f58', '#e8462c', '#f2ffe0'], rim: ['#a8ffd8', 0.4] } },
  { id: 'double-helix', name: 'Double Helix', tone: 'dark', ground: '#04070f', ink: '#eefaff', accent: '#5fe6d2', still: ['#0f3a4c', '#04070f'],
    motion: { picture: 'helix', peak: 0.08, colors: ['#010308', '#2fd8d0', '#4a7bff', '#ff5f9e', '#ffc24f', '#8dff9a'], rim: ['#a0f4ff', 0.4] } },
  { id: 'rush-hour', name: 'Rush Hour', tone: 'dark', ground: '#07080d', ink: '#f6f7ff', accent: '#ffb347', still: ['#2c2430', '#07080d'],
    motion: { picture: 'rushhour', peak: 0.085, colors: ['#030407', '#ffefd2', '#ff2d3a', '#ff9c3a', '#36405e', '#35d6c6'], rim: ['#ffd9a0', 0.4] } },
  { id: 'linked-rings', name: 'Linked Rings', tone: 'dark', ground: '#06040c', ink: '#f8f2ff', accent: '#ff9ad2', still: ['#160a26', '#06040c'],
    motion: { picture: 'linkedrings', peak: 0.075, colors: ['#030208', '#ff8a2a', '#ff2f8a', '#a03cff', '#2f6cff', '#1fd0c4'], rim: ['#ff9ad2', 0.45] } },
  { id: 'loxodrome', name: 'Loxodrome', tone: 'dark', ground: '#0a0406', ink: '#fff4ee', accent: '#ffa06a', still: ['#280a14', '#0a0406'],
    motion: { picture: 'loxodrome', peak: 0.075, colors: ['#050204', '#ffa030', '#ff4a30', '#ff2f8a', '#8a3cff', '#2f8cff'], rim: ['#ffa06a', 0.45] } },
  { id: 'pursuit', name: 'Pursuit', tone: 'dark', ground: '#05040c', ink: '#f6f2ff', accent: '#b79aff', still: ['#140c30', '#05040c'],
    motion: { picture: 'pursuit', peak: 0.075, colors: ['#030208', '#ff9a3c', '#ff3c7a', '#a23cff', '#3c6cff', '#1fd8e0'], rim: ['#b79aff', 0.45] } },
  { id: 'slipstream', name: 'Slipstream', tone: 'dark', ground: '#04050c', ink: '#f2f5ff', accent: '#8fb0ff', still: ['#0c1436', '#04050c'],
    motion: { picture: 'slipstream', peak: 0.075, colors: ['#020308', '#1fd8e8', '#3c6cff', '#a03cff', '#ff3ca0', '#ffa03c'], rim: ['#8fb0ff', 0.45] } },

  // --- in motion: light --------------------------------------------------------------------
  { id: 'cumulus', name: 'Cumulus', tone: 'light', ground: '#dcebfa', ink: '#0d2238', accent: '#0b56ad', lamp: '#6bb4ff', still: ['#b9d6f4', '#e6f1fc'],
    motion: { picture: 'cumulus', peak: 0.5, colors: ['#74aaea', '#c2dbf5', '#f4f8fd', '#b9c9dc', '#000000', '#fff6d8'], rim: ['#ffffff', 0.5] } },
  { id: 'ridgeline', name: 'Ridgeline', tone: 'light', ground: '#e4ecf2', ink: '#16222e', accent: '#2c5f8a', lamp: '#8fc0ee', still: ['#d3e0ea', '#eef2f5'],
    motion: { picture: 'ridges', peak: 0.46, colors: ['#cfdeea', '#f6efe4', '#c6d3df', '#9db3c6', '#f2f5f8', '#fff3d6'], rim: ['#ffffff', 0.5] } },
  { id: 'shoreline', name: 'Shoreline', tone: 'light', ground: '#efe4d2', ink: '#1e1a14', accent: '#0b6670', lamp: '#5fd8d0', still: ['#f2e8d8', '#cfe6e2'],
    motion: { picture: 'shore', peak: 0.47, colors: ['#f4eadb', '#d9c6a8', '#c6e8e2', '#7fcfd0', '#ffffff', '#000000'], rim: ['#ffffff', 0.5] } },
  { id: 'first-snow', name: 'First Snow', tone: 'light', ground: '#dfe3ec', ink: '#161c2c', accent: '#3d5a9a', lamp: '#9fb8ff', still: ['#c9cfdd', '#e6e9f0'],
    motion: { picture: 'snow', peak: 0.46, colors: ['#c4cbdb', '#e6e9f0', '#b4bccd', '#a3adc2', '#000000', '#000000'], rim: ['#ffffff', 0.5] } },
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
  { id: 'dappled-shade', name: 'Dappled Shade', tone: 'light', ground: '#f0e9dd', ink: '#1d1a16', accent: '#7a4a12', lamp: '#ffce85', still: ['#f8f1e5', '#ddd5cb'],
    motion: { picture: 'dapple', peak: 0.44, colors: ['#fff7e8', '#c3bcba', '#ffdcae', '#a39c9f', '#000000', '#000000'], rim: ['#ffffff', 0.5] } },
  { id: 'koi-pond', name: 'Koi Pond', tone: 'light', ground: '#d8ebe0', ink: '#10231c', accent: '#a8330f', lamp: '#ff9a66', still: ['#e2f1e8', '#c4e0d2'],
    motion: { picture: 'koi', peak: 0.42, colors: ['#e6f5ec', '#a5d6c2', '#ff5a1f', '#2f3a3c', '#a9d67a', '#ffc83c'], rim: ['#ffffff', 0.5] } },
  { id: 'marbled-paper', name: 'Marbled Paper', tone: 'light', ground: '#f1e8d8', ink: '#201712', accent: '#8a2f1a', lamp: '#ffa88a', still: ['#f5eddf', '#e6d8c0'],
    motion: { picture: 'marbled', peak: 0.41, colors: ['#fbf4e4', '#ee7f63', '#6fb1d6', '#f0bf4e', '#8fc3a4', '#3f4a63'], rim: ['#ffffff', 0.5] } },
  { id: 'balloon-fiesta', name: 'Balloon Fiesta', tone: 'light', ground: '#e6eef5', ink: '#17202b', accent: null, idle: '#b8431f', lamp: '#ffb27a', still: ['#c6def2', '#f9e6d2'],
    motion: { picture: 'balloons', peak: 0.41, colors: ['#a9cef0', '#fbe3cd', '#ef6a44', '#f6bd3d', '#3f97b8', '#c3cfda'], rim: ['#ffffff', 0.5],
      cover: { slots: [[2, 0, 0.6, 1.7], [3, 1, 0.62, 1.7], [4, 2, 0.5, 1.5]] } } },
  { id: 'block-party', name: 'Block Party', tone: 'light', ground: '#ebebef', ink: '#17171d', accent: null, idle: '#a8385a', lamp: '#ffa0ba', still: ['#f3f3f6', '#dcdce3'],
    motion: { picture: 'blocks', peak: 0.4, colors: ['#ffffff', '#c9cad6', '#ff7a6b', '#ffc25c', '#8f91a6', '#eceaf4'], rim: ['#ffffff', 0.5],
      cover: { slots: [[2, 0, 0.66, 1.7], [3, 1, 0.68, 1.7]] } } },
  { id: 'bauhaus', name: 'Bauhaus', tone: 'light', ground: '#f3ebdc', ink: '#1b1917', accent: null, idle: '#b0341f', lamp: '#ffa38f', still: ['#f7f1e5', '#ebe0cc'],
    motion: { picture: 'bauhaus', peak: 0.41, colors: ['#f6efe1', '#f0ae2c', '#ec5b3a', '#4c8fbe', '#e6d9c0', '#5b5750'], rim: ['#ffffff', 0.5],
      cover: { slots: [[2, 0, 0.6, 1.7], [1, 1, 0.62, 1.7], [3, 2, 0.52, 1.5]] } } },
  { id: 'cloud-nine', name: 'Cloud Nine', tone: 'light', ground: '#f8e6e2', ink: '#2a1a26', accent: '#9a2f5c', lamp: '#ff9fc0', still: ['#cfe0f6', '#fbe0d2'],
    motion: { picture: 'cloudnine', peak: 0.42, colors: ['#b4d2f4', '#ffe9d4', '#fff8f2', '#f7bcc0', '#b9a8d6', '#fff0c4'], rim: ['#ffffff', 0.55] } },
  { id: 'ink-in-water', name: 'Ink in Water', tone: 'light', ground: '#eff1f4', ink: '#13151f', accent: '#3b3a9a', lamp: '#a8b0ff', still: ['#f6f7f9', '#dde1ea'],
    motion: { picture: 'inkwater', peak: 0.4, colors: ['#fafbfc', '#e0a838', '#20d090', '#e6eaf0', '#e86028', '#000000'], rim: ['#ffffff', 0.5] } },
  { id: 'holo-foil', name: 'Holo Foil', tone: 'light', ground: '#ecebf2', ink: '#17151f', accent: '#5a2fa0', lamp: '#cda8ff', still: ['#f5f4f9', '#dcdbe8'],
    motion: { picture: 'holofoil', peak: 0.41, colors: ['#f4f4f8', '#b9bccb', '#ffffff', '#000000', '#000000', '#000000'], rim: ['#ffffff', 0.6] } },
  { id: 'guilloche', name: 'Guilloche', tone: 'light', ground: '#f0f1e8', ink: '#14201c', accent: '#0f5f4c', lamp: '#8fe8cc', still: ['#f6f7f0', '#e0e8dc'],
    motion: { picture: 'guilloche', peak: 0.41, colors: ['#f8f8f1', '#1f8a6e', '#c2476a', '#3a6fb8', '#e2eadc', '#c99a3a'], rim: ['#ffffff', 0.5] } },
  { id: 'seigaiha', name: 'Seigaiha', tone: 'light', ground: '#eef0ea', ink: '#12202e', accent: '#1f4f8f', lamp: '#8fbcff', still: ['#f5f4ec', '#d3dfe8'],
    motion: { picture: 'seigaiha', peak: 0.41, colors: ['#fbf8ee', '#3f74b8', '#6fb4c8', '#f2b544', '#ee7258', '#dfe9ee'], rim: ['#ffffff', 0.5] } },
  { id: 'patchwork', name: 'Patchwork', tone: 'light', ground: '#f3ebdf', ink: '#201914', accent: null, idle: '#a8344a', lamp: '#ff9fb2', still: ['#f8f2e8', '#e8dccb'],
    motion: { picture: 'patchwork', peak: 0.41, colors: ['#f8f1e6', '#e85a56', '#f3b548', '#4f9ab8', '#7fb08a', '#8a7a6c'], rim: ['#ffffff', 0.5],
      cover: { slots: [[1, 0, 0.6, 1.6], [2, 1, 0.64, 1.6], [3, 2, 0.54, 1.5]] } } },
  { id: 'parasol', name: 'Parasol', tone: 'light', ground: '#f8ead8', ink: '#25170f', accent: null, idle: '#b0341f', lamp: '#ffa588', still: ['#fdf4e6', '#f3dcc2'],
    motion: { picture: 'parasol', peak: 0.41, colors: ['#fff6e6', '#f08a66', '#e8583c', '#b98a58', '#c9b094', '#7fae9c'], rim: ['#ffffff', 0.4],
      cover: { slots: [[1, 0, 0.7, 1.6], [2, 0, 0.58, 1.7], [5, 1, 0.62, 1.4]] } } },
  { id: 'slot-canyon', name: 'Slot Canyon', tone: 'light', ground: '#f8ddc4', ink: '#2a150b', accent: '#8f3010', lamp: '#ffa878', still: ['#fff0dc', '#f0b892'],
    motion: { picture: 'slotcanyon', peak: 0.41, colors: ['#fff2dc', '#f6b27e', '#ea7f56', '#c9869a', '#ffd9a0', '#b8604a'], rim: ['#ffffff', 0.5] } },
  { id: 'coil', name: 'Coil', tone: 'light', ground: '#f3f4f6', ink: '#17181c', accent: null, idle: '#5a3ab0', lamp: '#c0a8ff', still: ['#f9fafb', '#e2e4e9'],
    motion: { picture: 'coil', peak: 0.41, colors: ['#f9fafb', '#d8dce3', '#8b93a0', '#ffffff', '#000000', '#000000'], rim: ['#ffffff', 0.5] } },
  { id: 'kites', name: 'Kites', tone: 'light', ground: '#eaf2f8', ink: '#13202c', accent: '#b23a24', lamp: '#ffab8f', still: ['#f4f8fb', '#c9e0ee'],
    motion: { picture: 'kites', peak: 0.42, colors: ['#eef6fb', '#9ccbea', '#ef5a40', '#f6b93a', '#2f9d95', '#7a62c8'], rim: ['#ffffff', 0.55] } },
  { id: 'sundial', name: 'Sundial', tone: 'light', ground: '#f3eee2', ink: '#211c14', accent: '#8a5418', lamp: '#ffd08a', still: ['#faf6ec', '#e2d9c4'],
    motion: { picture: 'sundial', peak: 0.42, colors: ['#fbf6ea', '#e9dcc0', '#8a7a62', '#d08a20', '#7fa35a', '#fffaf0'], rim: ['#ffffff', 0.55] } },
  { id: 'fresh-tracks', name: 'Fresh Tracks', tone: 'light', ground: '#eef3f9', ink: '#141c2a', accent: '#b0321f', lamp: '#ffa593', still: ['#f8fafd', '#d3dfee'],
    motion: { picture: 'freshtracks', peak: 0.42, colors: ['#fbfcfe', '#bdd0ea', '#8fabd6', '#2f8a55', '#ff5a3c', '#ffb52e'], rim: ['#ffffff', 0.55] } },
  { id: 'azulejos', name: 'Azulejos', tone: 'light', ground: '#f3f5f6', ink: '#14192a', accent: '#1f4796', lamp: '#a4c4ff', still: ['#fafbfb', '#cfdcee'],
    motion: { picture: 'azulejos', peak: 0.41, colors: ['#fbfbf7', '#e2e6e6', '#2450b4', '#7fa6de', '#f0b83c', '#ffffff'], rim: ['#ffffff', 0.55] } },
  { id: 'peloton', name: 'Peloton', tone: 'light', ground: '#f3f3e6', ink: '#1c1d14', accent: '#a8391c', lamp: '#ffb090', still: ['#f9f8ee', '#dfe2b8'],
    motion: { picture: 'peloton', peak: 0.42, colors: ['#f8f6ea', '#dcd8cc', '#f2cf5a', '#9cc75c', '#e8b070', '#5f8f4a'], rim: ['#ffffff', 0.55] } },
  { id: 'conservatory', name: 'Conservatory', tone: 'light', ground: '#eff5ea', ink: '#12210f', accent: '#22642e', lamp: '#a4e59a', still: ['#f7faf3', '#cfe4c4'],
    motion: { picture: 'conservatory', peak: 0.41, colors: ['#f7fbf3', '#c9e6d8', '#8cc95a', '#3f9450', '#1f6b45', '#fff3c4'], rim: ['#ffffff', 0.55] } },
  { id: 'gondolas', name: 'Gondolas', tone: 'light', ground: '#eef3f8', ink: '#17202c', accent: '#b2371f', lamp: '#ffa98f', still: ['#f8fafc', '#cfdfee'],
    motion: { picture: 'gondolas', peak: 0.42, colors: ['#f6f9fc', '#a9cdec', '#8aa9c8', '#4f8a78', '#ff5b3a', '#ffbe3c'], rim: ['#ffffff', 0.55] } },
  { id: 'knotwork', name: 'Knotwork', tone: 'light', ground: '#f7f0df', ink: '#241c12', accent: null, idle: '#8a3a1c', lamp: '#ffbb8f', still: ['#fcf7ea', '#e9dcbf'],
    motion: { picture: 'knotwork', peak: 0.41, colors: ['#fbf5e6', '#ecdfc2', '#d8583e', '#3f8f8a', '#e2ab3c', '#5a4632'], rim: ['#ffffff', 0.5],
      cover: { slots: [[2, 0, 0.58, 1.7], [3, 1, 0.54, 1.7], [4, 2, 0.62, 1.6]] } } },
  { id: 'donut-shop', name: 'Donut Shop', tone: 'light', ground: '#fdf1ee', ink: '#2a1a1c', accent: '#b22a5c', lamp: '#ffa6c6', still: ['#fff8f5', '#f8dcd8'],
    motion: { picture: 'donuts', peak: 0.42, colors: ['#fff5f0', '#fbdcd6', '#ff8fb4', '#ffd66a', '#8fdcc0', '#e9b27a'], rim: ['#ffffff', 0.6] } },
  { id: 'window-cat', name: 'Window Cat', tone: 'light', ground: '#f6f3ea', ink: '#1e1c18', accent: '#a8501a', lamp: '#ffc08f', still: ['#fcfaf3', '#dfe6d6'],
    motion: { picture: 'windowcat', peak: 0.41, colors: ['#fbf7ec', '#cfe6f2', '#a8d490', '#f0923c', '#c85f1c', '#ffffff'], rim: ['#ffffff', 0.55] } },
  { id: 'terra-incognita', name: 'Terra Incognita', tone: 'light', ground: '#f6eedc', ink: '#261c10', accent: '#8a4218', lamp: '#ffc294', still: ['#fbf5e6', '#e2d2b0'],
    motion: { picture: 'terraincognita', image: new URL('./screens/world-map.webp', import.meta.url).href, round: true, gray: true, peak: 0.41, colors: ['#faf3e0', '#e6d5b0', '#a8c4c0', '#c98a5a', '#6a4a2c', '#d8a83c'], rim: ['#ffffff', 0.5] } },
  { id: 'first-class', name: 'First Class', tone: 'light', ground: '#f7f2e6', ink: '#211d18', accent: '#9c2f2a', lamp: '#ff9c94', still: ['#fcf9f1', '#e8dfca'],
    motion: { picture: 'firstclass', peak: 0.41, colors: ['#faf6ea', '#e2574a', '#3f86b8', '#4f9a62', '#eaa93a', '#8d6ab4'], rim: ['#ffffff', 0.55],
      cover: { slots: [[1, 0, 0.58, 1.7], [2, 1, 0.54, 1.7]] } } },
  { id: 'murmuration', name: 'Murmuration', tone: 'light', ground: '#fbf1ea', ink: '#241c28', accent: '#9a3f5c', lamp: '#ff9fbc', still: ['#fff8ef', '#e6cfd8'],
    motion: { picture: 'murmuration', peak: 0.41, colors: ['#fff4e2', '#ffd2ab', '#f4b3b8', '#b9b6de', '#5c4a62', '#ffffff'], rim: ['#ffffff', 0.5] } },
  { id: 'snapshots', name: 'Snapshots', tone: 'light', ground: '#f6f3ee', ink: '#1f1c1a', accent: '#8f3f22', lamp: '#ffab8c', still: ['#fcfaf7', '#e0d6ca'],
    motion: { picture: 'snapshots', peak: 0.41, colors: ['#faf7f2', '#e2d8cc', '#e8745a', '#4f94b8', '#eebc56', '#7fae78'], rim: ['#ffffff', 0.55], cover: { sharp: true, reach: 1.5 } } },
  { id: 'ink-wash', name: 'Ink Wash', tone: 'light', ground: '#f6f3ea', ink: '#1c1d20', accent: '#b0301f', lamp: '#ff9a88', still: ['#fcfaf4', '#ddd9ce'],
    motion: { picture: 'inkwash', peak: 0.41, colors: ['#fbf9f1', '#e6e1d4', '#3a3f48', '#6a7480', '#d8442e', '#ffffff'], rim: ['#ffffff', 0.45] } },
  { id: 'curve-stitching', name: 'Curve Stitching', tone: 'light', ground: '#f6f3ee', ink: '#0f0d14', accent: '#8a1f6e', lamp: '#ff9ad8', still: ['#fbf9f5', '#ebe5ee'],
    motion: { picture: 'curvestitch', peak: 0.42, colors: ['#fbf9f4', '#ff2f6e', '#ff8a1f', '#7a3cff', '#1f8cff', '#00b39a'], rim: ['#ffffff', 0.5] } },
  { id: 'ruled-surface', name: 'Ruled Surface', tone: 'light', ground: '#f3f4f6', ink: '#0d1016', accent: '#1f5a9a', lamp: '#8cc8ff', still: ['#fafbfc', '#dfe5ec'],
    motion: { picture: 'ruledsurface', peak: 0.42, colors: ['#f9fafb', '#ff3c6e', '#ff9a1f', '#0fae9c', '#2a7cff', '#9a4cff'], rim: ['#ffffff', 0.5] } },
  { id: 'torsion', name: 'Torsion', tone: 'light', ground: '#f6f3f3', ink: '#120e12', accent: '#a02f6a', lamp: '#ffa6d0', still: ['#fcfafa', '#eae0e6'],
    motion: { picture: 'torsion', peak: 0.42, colors: ['#fcfaf9', '#ff7a5a', '#ffb45a', '#ff7ab0', '#9a7aff', '#5ab8ff'], rim: ['#ffffff', 0.5] } },
  { id: 'impossible', name: 'Impossible', tone: 'light', ground: '#f4f3f6', ink: '#100f18', accent: '#3a4ab0', lamp: '#a8b6ff', still: ['#fbfafc', '#e2e2ec'],
    motion: { picture: 'impossible', peak: 0.42, colors: ['#fbfafc', '#ff8aa8', '#ffc06a', '#6ad4c4', '#7aa6ff', '#b48aff'], rim: ['#ffffff', 0.5] } },
  { id: 'penrose', name: 'Penrose', tone: 'light', ground: '#f3f2f6', ink: '#100f18', accent: '#5a2fa8', lamp: '#c4aaff', still: ['#f9f8fb', '#e4e2ee'],
    motion: { picture: 'penrose', peak: 0.42, colors: ['#fbfafc', '#ff7a9a', '#ffb25a', '#58cdbb', '#639aff', '#ad78ff'], rim: ['#ffffff', 0.5] } },
  { id: 'swell', name: 'Swell', tone: 'light', ground: '#f5f3f0', ink: '#100e14', accent: '#a83a2a', lamp: '#ffb49a', still: ['#fcfaf8', '#e9e3e6'],
    motion: { picture: 'swell', peak: 0.42, colors: ['#fcfaf7', '#ff3c5a', '#ff8a2a', '#c04cff', '#3c7cff', '#00b8b0'], rim: ['#ffffff', 0.5] } },
  { id: 'sea-of-clouds', name: 'Sea of Clouds', tone: 'light', ground: '#fbf1ec', ink: '#221c28', accent: '#a0405a', lamp: '#ffb0c4', still: ['#dfe8f6', '#ffe2cc'],
    motion: { picture: 'cloudsea', peak: 0.42, colors: ['#bcd4f0', '#ffe4cc', '#ffffff', '#c4bcd8', '#ffc4a8', '#8c8ca8'], rim: ['#ffffff', 0.55] } },
  { id: 'rain-rings', name: 'Rain Rings', tone: 'light', ground: '#eaf1f4', ink: '#141e26', accent: '#1f5f8a', lamp: '#a4dcff', still: ['#f6fafb', '#c8dbe4'],
    motion: { picture: 'rainrings', peak: 0.42, colors: ['#f4f8fa', '#c4dbe8', '#8fb8d0', '#ffe2d0', '#d8c8ea', '#ffb0c0'], rim: ['#ffffff', 0.6] } },
  { id: 'chiffon', name: 'Chiffon', tone: 'light', ground: '#fbf3f2', ink: '#221a22', accent: '#a03468', lamp: '#ffb0d4', still: ['#fffaf8', '#f0dce4'],
    motion: { picture: 'chiffon', peak: 0.42, colors: ['#fffaf6', '#ff9cb0', '#ffc896', '#b8a4f4', '#8ccdf0', '#ffb0d8'], rim: ['#ffffff', 0.6] } },
  { id: 'plumage', name: 'Plumage', tone: 'light', ground: '#f6f1f0', ink: '#201a20', accent: '#8a3a64', lamp: '#ffb4d8', still: ['#fcfaf8', '#e4dade'],
    motion: { picture: 'plumage', peak: 0.42, colors: ['#fffdfa', '#f3dcd8', '#c8c4e4', '#a4bcd8', '#ecb8c8', '#8c8cb0'], rim: ['#ffffff', 0.55] } },
]

// A style with a picture wears a plain ground where none can be drawn, has the row on the line
// (unless it brings its own) as a pane of darker glass (lighter, on a light screen) between two
// hairlines, and has a highlight that reads against its bound as well as its ground.
for (const style of STYLES_RAW) {
  if (!paintOf(style)) continue
  const light = style.tone === 'light'
  const [head, foot] = style.still
  style.base = () => `<defs>${down('a', [[0, head], [1, foot]])}</defs>${all('url(#a)')}`
  style.art = () => ''
  if (style.accent) style.accent = reads(...toHsl(style.accent), style.tone, [style.ground, boundOf(style)])
  style.band ??= { fill: light ? 'rgba(255, 255, 255, 0.44)' : 'rgba(0, 0, 0, 0.3)', line: tint(style.accent || style.ink, light ? 0.2 : 0.26) }
  Object.freeze(paintOf(style))
}

/** Every style there is, by name, which is how the Style page lists each kind of them: a style may
 *  stand anywhere among its own kind above. */
export const STYLES = STYLES_RAW.map(({ base, art, ...rest }) => Object.freeze({ ...rest })).sort((a, b) => a.name.localeCompare(b.name, 'en'))
const PLAIN = STYLES.find((style) => style.id === DEFAULT_STYLE)
const DRAW = new Map(STYLES_RAW.map((style) => [style.id, style]))

/** The style of that name, or Basic Black for a name that is not one. */
export const styleOf = (id) => STYLES.find((style) => style.id === id) || PLAIN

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
  const paint = paintOf(style)
  if (paint) {
    // The dimmer inks, made to read on the picture at its bound as they do on the ground.
    const edge = boundOf(style)
    vars['--c3-dim'] = tint(ink, Math.max(style.dim ?? 0, inkAt(ink, ground, 5, 0.62, 0.94), inkAt(ink, edge, 4.5, 0.62, 0.94)))
    vars['--c3-faint'] = tint(ink, Math.max(style.faint ?? 0, inkAt(ink, ground, 3.2, 0.38, 0.84), inkAt(ink, edge, 3, 0.38, 0.84)))
    // The lens as glass over the picture: the ground, part of the way, and further toward its rim. A
    // picture that moves lights the rim itself; over one that doesn't, the rim is a line.
    const through = paint.glass ?? (light ? 0.5 : 0.46)
    vars['--c3-glass-pic'] = picture(`<defs>${round('s', WX, WY, ARC, [[n(((ARC - 46) / ARC) * 1000) / 1000, ground, 0], [1, ground, 0.3]])}</defs><path d="${LENS}" fill="${ground}" fill-opacity="${through}"/><circle cx="${WX}" cy="${WY}" r="${ARC}" fill="url(#s)"/>${style.drawn ? ring(ARC - 0.5, paint.rim?.[0] || ink, paint.rim?.[1] ?? 0.2) : ''}`)
    // A page that is all words has the picture much further off.
    vars['--c3-quiet'] = String(paint.quiet ?? 0.76)
    // And one that does not move is told apart from the words of the player by as much of the ground as this.
    if (style.drawn) vars['--c3-hush'] = light ? '0.62' : '0.52'
    if (paint.words) vars['--c3-words'] = String(paint.words)
    // Where a picture goes well past its bound (a globe with the sun on it, and its cities by night), the type has
    // a soft shade of the ground to stand in: a wider one where there is no glass between the two.
    if (paint.halo) {
      const shade = (...reach) => reach.map((far) => `0 0 ${far}px ${tint(ground, paint.halo)}`).join(', ')
      vars['--c3-halo'] = shade(2, 3, 6)
      vars['--c3-halo-bare'] = shade(2, 3, 6, 10, 18)
    }
  }
  fixed.set(style.id, Object.freeze(vars))
  return fixed.get(style.id)
}

/** A color taken from a cover (Home.jsx gives it as hsl), lit again so that it reads on this
 *  ground: lighter on a dark one where it was too deep, and deep on a light one. `edge`: a
 *  second ground it must read on as well (the bound of a style's picture). */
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
export const swatchOf = (id) => { const style = styleOf(id); return style.accent || (paintOf(style) ? relit(idleOf(style), style.ground, style.tone, boundOf(style)) : style.idle) || '#ffb86b' }
