// The place a big player keeps for a service's reaction buttons, so that the
// player makes room for them in a slide and the buttons then fade in, instead
// of both landing in one frame.
//
// The buttons come from a lookup made for each track, a moment after the
// track itself. Between two tracks of one service the place stays open, with
// the last buttons standing in unseen, so the player does not close up and
// open again at every track; it closes only once the lookup has answered
// without any, or has gone unanswered for a few seconds.
import { useEffect, useRef, useState } from 'react'

const HOLD_MS = 4000

// ratings: the buttons to show now ([] for none). pending: the lookup for
// what is playing has not answered yet.
// open: room is made. shown: the buttons are there to see and press.
// buttons: what to draw, the unseen stand-ins while the place is held.
export function useRatingsSlot(ratings, pending) {
  const shown = ratings.length > 0
  const last = useRef({ open: false, buttons: [] })
  const [expired, setExpired] = useState(false)
  if (shown) last.current.buttons = ratings
  const holding = !shown && pending && last.current.open && !expired
  const open = shown || holding
  useEffect(() => { last.current.open = open })
  useEffect(() => {
    if (!holding) return undefined
    const timer = setTimeout(() => setExpired(true), HOLD_MS)
    return () => clearTimeout(timer)
  }, [holding])
  useEffect(() => { if (shown) setExpired(false) }, [shown])
  return { open, shown, buttons: shown ? ratings : last.current.buttons }
}
