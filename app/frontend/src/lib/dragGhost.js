import { useLayoutEffect } from 'react'

// Where a dragged queue row's stand-in is drawn: under the pointer, its
// middle at `x` and its top at `top` in the window, and kept within the sides
// of the list it is dragged in. The stand-in is fixed in place, and its rules
// say the middle of the window, which is nowhere near a list that sits to
// one side; and an ancestor that contains fixed boxes (a size container, a
// transformed one) moves a fixed box's left and top to its own corner. So
// the stand-in is measured as it lands and moved by what it is out by,
// before it is painted.
export function useGhostPlace(ghost, list, x, top) {
  useLayoutEffect(() => {
    const el = ghost.current
    const within = list.current
    if (!el || !within) return
    el.style.translate = ''
    const row = within.getBoundingClientRect()
    const at = el.getBoundingClientRect()
    // An ancestor drawn scaled: the stand-in's own units are not the window's.
    const scale = el.offsetWidth ? at.width / el.offsetWidth || 1 : 1
    const half = at.width / 2
    const mid = row.width > at.width ? Math.min(Math.max(x ?? row.left + row.width / 2, row.left + half), row.right - half)
      : row.left + row.width / 2
    const dx = mid - (at.left + half)
    // A theme that already sets the top in its own units leaves `top` out.
    const dy = top == null ? 0 : top - at.top
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) el.style.translate = `${dx / scale}px ${dy / scale}px`
  })
}
