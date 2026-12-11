// A frames-per-second count, for checking how smoothly the screen draws. It counts the browser's
// own frames over each half second: the rate the page is painted at, whatever a theme draws in it.
// The fast theme switch shows the figure, and its shortcut with Shift held is the only way to it.
//
// The first figure is taken over a few frames, so there is something to show almost at once.
const FIRST_MS = 100
const EVERY_MS = 500

/** Counts frames, handing `tell` the rate each time it is worked out, until the function it
 *  returns is called. */
export function countFrames(tell) {
  let frame = 0
  let frames = 0
  let since = 0
  let told = false
  const tick = (now) => {
    // The first frame only starts the clock, so the first figure counts whole frames.
    if (!since) { since = now; frame = requestAnimationFrame(tick); return }
    frames += 1
    if (now - since >= (told ? EVERY_MS : FIRST_MS)) {
      tell(Math.round((frames * 1000) / (now - since)))
      frames = 0
      since = now
      told = true
    }
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
