import { useEffect, useState } from 'react'

// A service's rating icon drawn as a stencil in the button's own ink. The icons are white line
// art made for a dark skin, so on a pale bar they could hardly be seen.
//
// The glyph sits small in the middle of a larger image (AccuRadio's star is 16px
// of a 40x32 PNG), which at button size left it a few pixels across. Where the glyph's ink lies
// is read once per image, and the stencil is scaled so that ink fills the glyph's box. The
// image's own opacity is kept: a service may tell selected from not by it alone.
const GLYPH_BOXES = new Map()
function useGlyphBox(url) {
  const [box, setBox] = useState(() => GLYPH_BOXES.get(url) || null)
  useEffect(() => {
    if (!url || GLYPH_BOXES.has(url)) { setBox(GLYPH_BOXES.get(url) || null); return undefined }
    let live = true
    const img = new Image()
    img.onload = () => {
      try {
        const c = document.createElement('canvas')
        c.width = img.naturalWidth; c.height = img.naturalHeight
        const g = c.getContext('2d'); g.drawImage(img, 0, 0)
        const { data } = g.getImageData(0, 0, c.width, c.height)
        let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
        for (let y = 0; y < c.height; y += 1) {
          for (let x = 0; x < c.width; x += 1) {
            if (data[(y * c.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
          }
        }
        const found = x1 < 0 ? null : { w: c.width, h: c.height, x0, y0, iw: x1 - x0 + 1, ih: y1 - y0 + 1 }
        GLYPH_BOXES.set(url, found)
        if (live) setBox(found)
      } catch { GLYPH_BOXES.set(url, null) }
    }
    img.src = url
    return () => { live = false }
  }, [url])
  return box
}

/** The custom properties a mask is drawn from: --<prefix>-rating-icon, -size, and -pos.
 *  `other` is the icon's other state: a service may draw a given rating as a disc with the glyph
 *  cut out of it, so both states are drawn at the scale at which the larger fits. */
export function useRatingStencil(url, size, prefix, other = '') {
  const box = useGlyphBox(url)
  const twin = useGlyphBox(other)
  const style = { [`--${prefix}-rating-icon`]: `url("${url}")` }
  if (box) {
    const k = size / Math.max(box.iw, box.ih, twin?.iw || 0, twin?.ih || 0)
    style[`--${prefix}-rating-size`] = `${box.w * k}px ${box.h * k}px`
    style[`--${prefix}-rating-pos`] = `${size / 2 - (box.x0 + box.iw / 2) * k}px ${size / 2 - (box.y0 + box.ih / 2) * k}px`
  }
  return style
}
