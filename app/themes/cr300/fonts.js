import latin from './fonts/roboto-flex-latin.woff2?url'
import latinExt from './fonts/roboto-flex-latin-ext.woff2?url'
import cyrillic from './fonts/roboto-flex-cyrillic.woff2?url'
import cyrillicExt from './fonts/roboto-flex-cyrillic-ext.woff2?url'

// The face the screen and the case are set in: Roboto Flex, under the SIL Open Font License (see
// THIRD-PARTY-NOTICES.md), served by Sonora with the theme so the screen reads the same on every
// device. It is one variable font, and the controller uses it light, which is most of its look:
// the sheet asks for the weight line by line. These files vary in weight and optical size only,
// so the sheet asks for no width. Added through the FontFace API, as other themes' faces are,
// because an installed theme's stylesheet may name no file. Other scripts fall back along the
// stack.
const FACES = [
  [cyrillicExt, 'U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F'],
  [cyrillic, 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116'],
  [latinExt, 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'],
  [latin, 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'],
]

let loaded = false
export function loadFaces() {
  if (loaded || typeof FontFace === 'undefined' || !document.fonts) return
  loaded = true
  for (const [url, unicodeRange] of FACES) {
    const face = new FontFace('CR300 Sans', `url(${url}) format("woff2")`, { weight: '100 1000', style: 'normal', display: 'swap', unicodeRange })
    document.fonts.add(face)
    face.load().catch(() => {})
  }
}
