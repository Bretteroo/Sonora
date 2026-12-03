import vtLatin from './fonts/vt323-latin.woff2?url'
import vtLatinExt from './fonts/vt323-latin-ext.woff2?url'
import mxLatin from './fonts/michroma-latin.woff2?url'
import mxLatinExt from './fonts/michroma-latin-ext.woff2?url'
import emoji from './fonts/noto-emoji.woff2?url'

// The two faces Severed is set in, both under the SIL Open Font License (see
// THIRD-PARTY-NOTICES.md) and served by Sonora with the theme: VT323, a
// terminal's bitmap face, for everything on the screen, and Michroma, a wide
// grotesque, for what is printed on the plastic. Added through the FontFace
// API, as Material Girl's and Hi-Fi's are, because an installed theme's
// stylesheet may name no file. Other scripts fall back along each stack.
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'
// Emoji on the screen are drawn in one color, the phosphor's, like every other
// character there: a station or a playlist may carry them in its name, and
// the system's own were drawn in full color on a one-color tube. They are
// Noto Emoji's outlines (also under the SIL Open Font License) redrawn on
// this screen's own grid, thirteen of VT323's pixels a side, so an emoji is
// as coarse as the letters beside it. The face is part of the screen's
// family for the emoji code points alone, and is fetched only when one of
// them is drawn.
const EMOJI = 'U+203C, U+2049, U+2139, U+2194-2199, U+21A9-21AA, U+231A-231B, U+2328, U+23CF, U+23E9-23F3, U+23F8-23FA, U+24C2, U+25AA-25AB, U+25B6, U+25C0, U+25FB-25FE, U+2600-2604, U+260E, U+2611, U+2614-2615, U+2618, U+261D, U+2620, U+2622-2623, U+2626, U+262A, U+262E-262F, U+2638-263A, U+2640, U+2642, U+2648-2653, U+265F-2660, U+2663, U+2665-2666, U+2668, U+267B, U+267E-267F, U+2692-2697, U+2699, U+269B-269C, U+26A0-26A1, U+26A7, U+26AA-26AB, U+26B0-26B1, U+26BD-26BE, U+26C4-26C5, U+26C8, U+26CE-26CF, U+26D1, U+26D3-26D4, U+26E9-26EA, U+26F0-26F5, U+26F7-26FA, U+26FD, U+2702, U+2705, U+2708-270D, U+270F, U+2712, U+2714, U+2716, U+271D, U+2721, U+2728, U+2733-2734, U+2744, U+2747, U+274C, U+274E, U+2753-2755, U+2757, U+2763-2764, U+2795-2797, U+27A1, U+27B0, U+27BF, U+2934-2935, U+2B05-2B07, U+2B1B-2B1C, U+2B50, U+2B55, U+3030, U+303D, U+3297, U+3299, U+FE0E-FE0F, U+1F004, U+1F0CF, U+1F170-1F171, U+1F17E-1F17F, U+1F18E, U+1F191-1F19A, U+1F1E6-1F1FF, U+1F201-1F202, U+1F21A, U+1F22F, U+1F232-1F23A, U+1F250-1F251, U+1F300-1F321, U+1F324-1F393, U+1F396-1F397, U+1F399-1F39B, U+1F39E-1F3F0, U+1F3F3-1F3F5, U+1F3F7-1F4FD, U+1F4FF-1F53D, U+1F549-1F54E, U+1F550-1F567, U+1F56F-1F570, U+1F573-1F57A, U+1F587, U+1F58A-1F58D, U+1F590, U+1F595-1F596, U+1F5A4-1F5A5, U+1F5A8, U+1F5B1-1F5B2, U+1F5BC, U+1F5C2-1F5C4, U+1F5D1-1F5D3, U+1F5DC-1F5DE, U+1F5E1, U+1F5E3, U+1F5E8, U+1F5EF, U+1F5F3, U+1F5FA-1F64F, U+1F680-1F6C5, U+1F6CB-1F6D2, U+1F6D5-1F6D7, U+1F6DC-1F6E5, U+1F6E9, U+1F6EB-1F6EC, U+1F6F0, U+1F6F3-1F6FC, U+1F7E0-1F7EB, U+1F7F0, U+1F90C-1F93A, U+1F93C-1F945, U+1F947-1F9FF, U+1FA70-1FA7C, U+1FA80-1FA88, U+1FA90-1FABD, U+1FABF-1FAC5, U+1FACE-1FADB, U+1FAE0-1FAE8, U+1FAF0-1FAF8, U+E0030-E0039, U+E0061-E007A, U+E007F, U+FE4E5-FE4EE, U+FE82C, U+FE82E-FE837'

const FACES = [
  ['Severed Screen', vtLatinExt, LATIN_EXT],
  ['Severed Screen', vtLatin, LATIN],
  ['Severed Panel', mxLatinExt, LATIN_EXT],
  ['Severed Panel', mxLatin, LATIN],
]

let loaded = false
export function loadFaces() {
  if (loaded || typeof FontFace === 'undefined' || !document.fonts) return
  loaded = true
  for (const [family, url, unicodeRange] of FACES) {
    const face = new FontFace(family, `url(${url}) format("woff2")`, { weight: '400', style: 'normal', display: 'swap', unicodeRange })
    document.fonts.add(face)
    face.load().catch(() => {})
  }
  document.fonts.add(new FontFace('Severed Screen', `url(${emoji}) format("woff2")`, { weight: '400', style: 'normal', display: 'swap', unicodeRange: EMOJI }))
}
