import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { scrollPaneOf } from '../lib/letterIndex.js'

// A long list drawn in part. A list of thousands of rows kept whole made
// every page that arrived cost more than the last: each one redrew all the
// rows before it. Here only the rows near what is on screen are drawn, and
// the rest is two gaps of the height those rows would have, so the scroll
// bar and the place in the list stay as they were with every row present.
//
// `useRowWindow(holder, count)` watches the element the rows are direct
// children of. It answers `from` and `to` (draw rows from..to-1), the gaps'
// heights `lead` and `tail`, and `scrollTo(i)`, which brings row i to the top
// whether or not it is drawn. A list shorter than START is drawn whole. Rows
// are taken to be the same height, in one column or a grid of equal columns;
// the height and the columns are read off the rows as drawn (`rows`, a
// selector for them among the holder's children). `first` bounds how many
// rows a long list draws before it has been measured, and `ready` says when
// it has been.
const START = 200
const STEP = 10

// A theme may draw itself scaled (a transform or zoom on an ancestor): what
// getBoundingClientRect measures is then not what a height in a style means.
// This is how many measured pixels one styled pixel takes.
const scaleOf = (el) => {
  // The holder may have no box of its own (display: contents); a row has.
  const box = el.offsetHeight > 0 ? el : [...el.children].find((kid) => kid.offsetHeight > 0 && !kid.dataset.rowGap) || el
  const drawn = box.getBoundingClientRect().height
  return box.offsetHeight > 0 && drawn > 0 ? drawn / box.offsetHeight : 1
}

const rowsIn = (el, rows) => el.querySelectorAll(rows.split(',').map((part) => `:scope > ${part.trim()}`).join(', '))

function viewOf(el) {
  const pane = scrollPaneOf(el)
  const page = pane === document.scrollingElement || pane === document.documentElement
  return { pane, top: page ? 0 : pane.getBoundingClientRect().top, bottom: page ? window.innerHeight : pane.getBoundingClientRect().bottom }
}

export function useRowWindow(holder, count, { rows = '[data-item]', first = 0 } = {}) {
  const [win, setWin] = useState(null)
  const shape = useRef(null)
  const held = useRef(null)
  const place = useCallback(() => {
    const el = holder.current
    if (!el || count < START) { shape.current = null; setWin((was) => (was ? null : was)); return }
    const drawn = rowsIn(el, rows)
    const k = scaleOf(el)
    if (drawn.length > 1) {
      const top = drawn[0].getBoundingClientRect().top
      let cols = 1
      while (cols < drawn.length && Math.abs(drawn[cols].getBoundingClientRect().top - top) < 1) cols++
      // The step from one line of rows to the next: the middle one of those
      // drawn, so a heading set between two rows does not stretch it.
      const steps = []
      for (let i = cols; i < drawn.length; i += cols) steps.push(drawn[i].getBoundingClientRect().top - drawn[i - cols].getBoundingClientRect().top)
      steps.sort((a, b) => a - b)
      const pitch = steps.length ? steps[steps.length >> 1] / k : shape.current?.pitch || 0
      // A reading within half a pixel of the last is the last: the window
      // must not move for a rounding difference.
      const was = shape.current
      const gap = parseFloat(getComputedStyle(el).rowGap) || 0
      if (pitch > 1) shape.current = { pitch: was && was.cols === cols && Math.abs(was.pitch - pitch) < 0.5 ? was.pitch : pitch, cols, gap }
    }
    const s = shape.current
    if (!s) return
    const view = viewOf(el)
    const tall = Math.max(200, view.bottom - view.top) / k
    // Where row 0 would be: above the first row drawn by the leading gap.
    const gapEl = el.querySelector(':scope > [data-row-gap="lead"]')
    const start = drawn.length
      ? drawn[0].getBoundingClientRect().top - (gapEl ? gapEl.getBoundingClientRect().height + s.gap * k : 0)
      : el.getBoundingClientRect().top
    const above = (view.top - start) / k
    const lines = Math.ceil(count / s.cols)
    const first = Math.max(0, Math.floor((above - tall * 1.5) / s.pitch / STEP) * STEP)
    const last = Math.min(lines, Math.ceil((above + tall * 2.5) / s.pitch / STEP) * STEP)
    const from = Math.min(first * s.cols, Math.max(0, count - s.cols))
    const to = Math.max(from, Math.min(count, last * s.cols))
    // The row at the top of the view is remembered, to be put back where it
    // was once the window has moved: the gaps are an estimate.
    const before = Number(gapEl?.dataset.rows || 0)
    held.current = null
    for (let i = 0; i < drawn.length; i++) {
      const box = drawn[i].getBoundingClientRect()
      if (box.bottom > view.top) { if (before + i >= from && before + i < to) held.current = { row: before + i, top: box.top }; break }
    }
    setWin((was) => (was && was.from === from && was.to === to && was.pitch === s.pitch && was.cols === s.cols
      ? was : { from, to, pitch: s.pitch, cols: s.cols, gap: s.gap }))
  }, [holder, count, rows])
  const shown = useRef(null)
  useLayoutEffect(() => {
    const el = holder.current
    const at = held.current
    held.current = null
    if (el && at && win && shown.current !== win) {
      const before = Number(el.querySelector(':scope > [data-row-gap="lead"]')?.dataset.rows || 0)
      const row = rowsIn(el, rows)[at.row - before]
      const moved = row ? row.getBoundingClientRect().top - at.top : 0
      if (Math.abs(moved) > 0.5) viewOf(el).pane.scrollTop += moved / scaleOf(el)
    }
    shown.current = win
    place()
  })
  useEffect(() => {
    let frame = 0
    const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; place() }) }
    window.addEventListener('scroll', soon, { capture: true, passive: true })
    window.addEventListener('resize', soon)
    // Rows that change height after they are drawn (a font or a picture arriving) move the rest.
    const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(soon)
    if (holder.current) sized?.observe(holder.current)
    return () => {
      sized?.disconnect()
      window.removeEventListener('scroll', soon, { capture: true })
      window.removeEventListener('resize', soon)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [place])
  const scrollTo = useCallback((i, block = 'start') => {
    const el = holder.current
    if (!el) return
    const s = shape.current
    const drawn = rowsIn(el, rows)
    const lead = Number(el.querySelector(':scope > [data-row-gap="lead"]')?.dataset.rows || 0)
    if (drawn[i - lead]) { drawn[i - lead].scrollIntoView({ block }); return }
    if (!s) return
    const k = scaleOf(el)
    const wanted = el.getBoundingClientRect().top + Math.floor(i / s.cols) * s.pitch * k
    const view = viewOf(el)
    view.pane.scrollTop += (wanted - (block === 'center' ? (view.top + view.bottom - s.pitch * k) / 2 : view.top)) / k
  }, [holder, rows])
  const on = Boolean(win) && count >= START
  const from = on ? Math.min(win.from, count) : 0
  // With `first`, a long list not yet measured is drawn that many rows deep
  // and no further: a list handed thousands of rows at once (a queue opened
  // after it was read) otherwise drew them all for the one measurement.
  const unmeasured = !on && count >= START && first > 0
  const to = on ? Math.min(Math.max(win.to, from), count) : unmeasured ? Math.min(count, first) : count
  return {
    from, to, scrollTo,
    // Whether what is drawn is settled: a short list drawn whole, or a long one measured.
    ready: !unmeasured,
    // The holder's own gap between rows follows each of the two, so each is that much shorter.
    lead: on ? Math.max(0, Math.ceil(from / win.cols) * win.pitch - win.gap) : 0,
    tail: on ? Math.max(0, Math.ceil((count - to) / win.cols) * win.pitch - win.gap) : 0,
  }
}

// One of the two gaps: before the rows drawn (`rows` says how many it stands
// for) or after them. Nothing is drawn for a gap of no height, so a short
// list has the same children it always had.
export function RowGap({ height, rows = 0, lead = false, as: Tag = 'div' }) {
  if (!(height > 0)) return null
  return <Tag data-row-gap={lead ? 'lead' : 'tail'} data-rows={rows} aria-hidden="true"
              style={{ height, gridColumn: '1 / -1', flexShrink: 0, margin: 0, padding: 0, border: 0, listStyle: 'none' }} />
}
