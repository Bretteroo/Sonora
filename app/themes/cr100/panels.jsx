import React, { useEffect, useRef, useState } from 'react'
import { useKeys } from './engine.js'
import { windowFor } from './popups.jsx'
import { Battery, Signal } from './glyphs.jsx'

// Pieces more than one screen uses: the two status marks in their dark tile, the panel that
// slides up over a screen, and the bookkeeping of a list the wheel walks.

/** Battery over signal, in the dark tile at the top right of every screen. */
export function Status({ bars, online = true }) {
  return (
    <span className="c1-status" aria-hidden="true">
      <Battery bars={bars} />
      <Signal bars={online ? 4 : 0} />
    </span>
  )
}

/** A list's highlight and window. `count` rows, `visible` at a time. `at` is clamped as the list
 *  changes; `move(by)` answers whether the highlight moved (so the caller can click). */
export function useList(count, visible, { initial = 0, key = '' } = {}) {
  const [state, setState] = useState(() => {
    const at = Math.max(0, Math.min(initial, Math.max(0, count - 1)))
    return { at, top: windowFor(at, Math.max(0, at - Math.floor(visible / 2)), visible, count), key }
  })
  let { at, top } = state
  if (state.key !== key) { at = Math.max(0, Math.min(initial, Math.max(0, count - 1))); top = windowFor(at, 0, visible, count) }
  if (at > count - 1) at = Math.max(0, count - 1)
  top = windowFor(at, top, visible, count)
  if (at !== state.at || top !== state.top || state.key !== key) setState({ at, top, key })
  const live = useRef({})
  live.current = { at, top, count }
  const set = (next, nextTop) => {
    const n = Math.max(0, Math.min(next, Math.max(0, live.current.count - 1)))
    const moved = n !== live.current.at
    setState({ at: n, top: windowFor(n, nextTop ?? live.current.top, visible, live.current.count), key })
    return moved
  }
  return { at, top, move: (by) => set(live.current.at + by), set }
}

/** A panel that slides up over the screen from the bottom, and down again when `open` goes
 *  false; `onClosed` is told when it has gone. Keys are held off while it moves, and the soft-key
 *  names are hidden, as on the controller. */
export function SlidePanel({ open, onClosed, level, className = '', children }) {
  const [phase, setPhase] = useState('in')
  useEffect(() => {
    if (!open) { setPhase('out'); const timer = setTimeout(() => onClosed?.(), className.includes('c1-queue') ? 417 : 583); return () => clearTimeout(timer) }
    // In place at 583 ms; the controller called the move done a frame later, and only then took keys.
    const timer = setTimeout(() => setPhase('up'), 667)
    return () => clearTimeout(timer)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  useKeys(level + 0.5, () => true, { active: phase !== 'up', hideSoft: true })
  return <div className={`c1-slidein ${className} is-${phase}`}>{children}</div>
}
