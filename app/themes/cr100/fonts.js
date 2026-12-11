import pixelLatin from './fonts/galmuri9-latin.woff2?url'
import pixelLatinExt from './fonts/galmuri9-latin-ext.woff2?url'
import pixelCyrillic from './fonts/galmuri9-cyrillic.woff2?url'
import pixelBoldLatin from './fonts/galmuri9-bold-latin.woff2?url'
import pixelBoldLatinExt from './fonts/galmuri9-bold-latin-ext.woff2?url'
import pixelBoldCyrillic from './fonts/galmuri9-bold-cyrillic.woff2?url'
import tinyLatin from './fonts/galmuri7-latin.woff2?url'
import tinyLatinExt from './fonts/galmuri7-latin-ext.woff2?url'
import tinyBoldLatin from './fonts/galmuri7-bold-latin.woff2?url'
import tinyBoldLatinExt from './fonts/galmuri7-bold-latin-ext.woff2?url'
import tinyCyrillic from './fonts/tiny5-cyrillic.woff2?url'
import sansLatin from './fonts/notosans-latin.woff2?url'
import sansLatinExt from './fonts/notosans-latin-ext.woff2?url'
import sansCyrillic from './fonts/notosans-cyrillic.woff2?url'

// The screen's faces, all open fonts served with the theme (see THIRD-PARTY-NOTICES.md). Galmuri9
// stands in for the controller's two nine-pixel faces and Galmuri7 for its two seven-pixel ones,
// each drawn on the same pixel grid (nine-pixel capitals at 10px, seven-pixel ones at 8px). Their
// bold weights are made from the regular ones, a pixel wider. Galmuri7 has no Cyrillic, so Tiny5
// sets those captions. Noto Sans is the outline face of titles and the clock. Added through the
// FontFace API, as other themes' faces are, because an installed theme's stylesheet may name no
// file. Scripts these lack fall back along the stack.
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'
const CYRILLIC = 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116'
const FACES = [
  ['CR100 Pixel', '400', [[pixelLatin, LATIN], [pixelLatinExt, LATIN_EXT], [pixelCyrillic, CYRILLIC]]],
  ['CR100 Pixel', '700', [[pixelBoldLatin, LATIN], [pixelBoldLatinExt, LATIN_EXT], [pixelBoldCyrillic, CYRILLIC]]],
  ['CR100 Tiny', '400', [[tinyLatin, LATIN], [tinyLatinExt, LATIN_EXT], [tinyCyrillic, CYRILLIC]]],
  ['CR100 Tiny', '700', [[tinyBoldLatin, LATIN], [tinyBoldLatinExt, LATIN_EXT], [tinyCyrillic, CYRILLIC]]],
  ['CR100 Sans', '100 900', [[sansLatin, LATIN], [sansLatinExt, LATIN_EXT], [sansCyrillic, CYRILLIC]]],
]

let loaded = false
export function loadFaces() {
  if (loaded || typeof FontFace === 'undefined' || !document.fonts) return
  loaded = true
  for (const [family, weight, files] of FACES) {
    for (const [url, unicodeRange] of files) {
      const face = new FontFace(family, `url(${url}) format("woff2")`, { weight, style: 'normal', display: 'swap', unicodeRange })
      document.fonts.add(face)
      face.load().catch(() => {})
    }
  }
}
