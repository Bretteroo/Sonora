import latin from './fonts/arimo-latin.woff2?url'
import latinExt from './fonts/arimo-latin-ext.woff2?url'
import markLatin from './fonts/notosans-latin.woff2?url'

// The face the screen is set in: Arimo, an open grotesque with the proportions
// of the one the controller used, under the Apache License (see
// THIRD-PARTY-NOTICES.md) and served by Sonora with the theme, so the screen
// reads the same on every device. One file to a script carries both weights,
// the regular of lists and titles and the bold of buttons and labels. Added
// through the FontFace API, as other themes' faces are, because an installed
// theme's stylesheet may name no file. Other scripts fall back along the stack.
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'
const FACES = [
  [latinExt, LATIN_EXT],
  [latin, LATIN],
]

let loaded = false
export function loadFaces() {
  if (loaded || typeof FontFace === 'undefined' || !document.fonts) return
  loaded = true
  for (const [url, unicodeRange] of FACES) {
    const face = new FontFace('CR200 Sans', `url(${url}) format("woff2")`, { weight: '400 700', style: 'normal', display: 'swap', unicodeRange })
    document.fonts.add(face)
    face.load().catch(() => {})
  }
  // The lettering on the case: Noto Sans (OFL, see THIRD-PARTY-NOTICES.md), Latin only,
  // since the mark spells one word.
  const mark = new FontFace('CR200 Mark', `url(${markLatin}) format("woff2")`, { weight: '100 900', style: 'normal', display: 'swap', unicodeRange: LATIN })
  document.fonts.add(mark)
  mark.load().catch(() => {})
}
