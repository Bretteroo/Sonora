import React, { forwardRef, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { holdThemeFade } from '../../frontend/src/lib/theme.jsx'
import { GLIDE_FRAME, HOP_EVENT } from './glide.js'

// The cradle the controller stood in, and the controller going into it and coming out of it. The
// cradle itself is modeled and rendered in 3D (cradle3d.js) into a canvas under the controller;
// here are the canvas, the box that says where the cradle sits, and the motion.

/** How far the cradle reaches past each side of the case, in the case's pixels. */
export const DOCK_BOX = { l: 34, r: 34, t: 0, b: 40 }
/** How far above its seat the controller hangs before it goes in, and so where the eye is on the
 *  two of them seated. */
export const DOCK_DROP = 300

/** Where the cradle sits under the case: an unseen box of its size (1268 by 188), placed by the
 *  sheet, that the rendered cradle is drawn over. */
export const CradleBox = forwardRef(function CradleBox({ state }, ref) {
  return <div ref={ref} className="c3-cradle" data-state={state} aria-hidden="true" />
})

/** The canvas the cradle is rendered into, over the whole window and under the controller. */
export const CradleCanvas = forwardRef(function CradleCanvas(props, ref) {
  return <canvas ref={ref} className="c3-cradle-gl" aria-hidden="true" />
})

// Whether the page is on a phone, where the cradle never shows and the controller is never on it.
export const onPhone = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)

// The battery while the controller stands in its cradle: charging, to full two hours after it goes in. The
// computer's own level where the browser says it, else a charge that starts at four fifths when the
// controller goes in and climbs from there. Out of the cradle, the browser's figure as before.
const FULL_MS = 2 * 3600 * 1000
export function useCradleBattery(docked, battery) {
  const [level, setLevel] = useState(0.8)
  useEffect(() => {
    if (!docked) return undefined
    const start = 0.8
    const since = Date.now()
    setLevel(start)
    const timer = setInterval(() => setLevel(Math.min(1, start + (1 - start) * (Date.now() - since) / FULL_MS)), 20000)
    return () => clearInterval(timer)
  }, [docked])
  if (!docked) return battery
  const now = battery ? battery.level : level
  return { charging: now < 0.995, level: now }
}

// The rendered cradle (cradle3d.js, loaded only when it is wanted): the canvas it is drawn into, an
// unseen box of its size where it sits under the case, and the handle the motion moves it by.
// `state`: 'off' (not there), 'coming' (there, unseen until it flies in), or 'on'.
// How long after the theme comes up before its cradle is built in the page's idle time.
const SETTLE_MS = 4000
export function useCradleView({ canvasRef, boxRef, state, drop, zoomEvent }) {
  const view = useRef(null)
  const handle = useRef(null)
  const stateNow = useRef(state)
  const want = useRef(null)
  stateNow.current = state
  if (!handle.current) {
    const fresh = () => { let resolve; const ready = new Promise((r) => { resolve = r }); return { ready, resolve } }
    let wait = fresh()
    // Asked to draw every frame before it was made (the motion starts while it loads): kept, and
    // passed on when it is.
    let busy = 0
    // Whether it stands in a room (Backdrop.jsx), kept until it is made.
    let roomWanted = false
    // The case's color, which the cradle shares (black or white), kept until it is made.
    let finishWanted = false
    handle.current = {
      get busy() { return busy },
      get inRoom() { return roomWanted },
      get dark() { return finishWanted },
      get ready() { return wait.ready },
      pose: (f) => view.current?.pose(f),
      draw: () => view.current?.draw(),
      below: (z) => view.current?.below(z) ?? 0,
      show: (on) => view.current?.show(on),
      pivot: () => view.current?.pivot() ?? null,
      room: (on) => { roomWanted = on; view.current?.room(on) },
      finish: (dark) => { finishWanted = dark; view.current?.finish(dark) },
      active: (on) => { busy = Math.max(0, busy + (on ? 1 : -1)); view.current?.active(on) },
      _done: () => wait.resolve(),
      _reset: () => { wait = fresh() },
    }
  }
  // Made once the page is idle (or at once, if the cradle is wanted now) and kept, so going into
  // the cradle never waits for it; never on a phone.
  useEffect(() => {
    if (onPhone()) return undefined
    let gone = false
    let made = null
    let making = null
    const make = () => (making ??= import('./cradle3d.js').then((m) => {
      if (gone || made) return
      if (!canvasRef.current || !boxRef.current) { handle.current._done(); return }
      made = m.createCradleView({ canvas: canvasRef.current, box: boxRef.current, drop, zoomEvent, glideEvent: GLIDE_FRAME })
      made.state(stateNow.current)
      if (handle.current.busy) made.active(true)
      made.finish(handle.current.dark)
      made.room(handle.current.inRoom)
      view.current = made
      // Posed by hand from the console for checking the drawing: canvas.cradle.pose({...}).
      canvasRef.current.cradle = made
      // Its first picture drawn before anyone waiting is told it is there.
      made.draw()
      handle.current._done()
    }).catch((exc) => { console.warn('cradle', exc); handle.current._done() }))
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1500))
    const cancel = window.cancelIdleCallback ?? clearTimeout
    // Not before the page has settled: a theme just put on leaves the page idle while the change
    // waits for its fonts, and the cradle built then held the change's cross-fade back by half a
    // second (and would stutter the coming-on animation after it).
    let id = null
    const settle = stateNow.current === 'off' ? setTimeout(() => { id = idle(make) }, SETTLE_MS) : (make(), null)
    // Wanted before the page was idle: made at once.
    want.current = make
    return () => { gone = true; clearTimeout(settle); if (id != null) cancel(id); made?.dispose(); view.current = null; want.current = null; handle.current._reset() }
  }, [])
  useEffect(() => { if (state !== 'off') want.current?.() }, [state])
  useEffect(() => { view.current?.state(state) }, [state])
  return handle.current
}

// Whether the page should still be held back on opening: with the controller in its cradle, the
// two appear together, so the page is unseen until the rendered cradle has drawn its first picture
// (or, should it never come, for at most three seconds).
export function useWaitForCradle(cradle, wanted) {
  const [waiting, setWaiting] = useState(() => Boolean(wanted) && !onPhone())
  // A change of theme waits too (lib/theme.jsx, holdThemeFade): the theme being left stays up
  // until the controller is on the page in its cradle, and the one fades into the other whole.
  // Told once the page has been drawn without the wait, so the picture taken has it all.
  const shown = useRef(null)
  useLayoutEffect(() => {
    if (waiting && !shown.current) holdThemeFade(new Promise((resolve) => { shown.current = resolve }))
    if (!waiting && shown.current) { shown.current(); shown.current = null }
  }, [waiting])
  useLayoutEffect(() => () => { shown.current?.(); shown.current = null }, [])
  useEffect(() => {
    if (!waiting) return undefined
    let done = false
    const finish = () => { if (!done) { done = true; setWaiting(false) } }
    cradle.ready.then(finish)
    const timer = setTimeout(finish, 3000)
    return () => { done = true; clearTimeout(timer) }
  }, [])
  return waiting
}

// --- the motion ------------------------------------------------------------------------------
// Going in: the view draws back, the cradle flies in from below, seen from above at first, and turns to face the front a
// little under the controller, the controller slides down into it and clicks home, and the view
// closes in on the two together. Coming out is the same backwards: the view draws back, the
// controller lifts clear, the cradle flies away, and the view closes in on the controller alone.
//
// The view is moved with a transform on the page's root and the controller with one of its own;
// the cradle is drawn where the motion poses it. At the end the real layout of the new state is put in place in one
// step, under a transform that makes it look exactly as the last frame did, and that transform is
// then eased away, so nothing jumps.

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })
/** How long the controller takes to slide down into the cradle, at a pace of 1. */
export const LOWER_MS = 760

/**
 * @param {object} o
 * @param {boolean} o.toDocked going in (true) or coming out
 * @param {HTMLElement} o.root the page's root, held still to the pointer while it moves
 * @param {HTMLElement} [o.stage] what is moved as the view: the root unless the root paints the
 *   page's ground, which would then shrink with it
 * @param {HTMLElement} o.caseEl the controller
 * @param {{ready: Promise<void>, pose: Function, draw: Function, below: Function, show: Function, active: Function}} o.cradle the
 *   rendered cradle (useCradleView): drawn, unseen, before going in
 * @param {number} o.drop how far above its seat the controller hangs before it goes in
 * @param {{w:number,h:number}} o.box the whole of what is in view in its widest state, in case pixels
 * @param {() => number} o.zoom the page's scale now
 * @param {() => void} o.commit puts the new state's layout in place, at once
 * @param {boolean} o.reduced the system asks for less motion: a short fade instead
 * @param {() => void} o.onSeat the click as the controller goes home
 * @param {() => void} [o.onLower] told as the controller starts down into the cradle, which takes
 *   LOWER_MS at this pace
 * @param {() => void} o.onLift the sound as it comes away
 * @param {number} [o.pace] how long it all takes, against the times written here: 0.5 is twice as fast
 * @param {(scale: number|null) => void} [o.onZoom] told each frame how much smaller than its own size
 *   the view now draws the page (null when the motion is over), in step with what is drawn
 * @param {number} [o.lift] how much higher than its undocked place the controller waits while the
 *   cradle comes and goes, so it stands clear of what is on the cradle's face
 */
export async function cradleMotion({ toDocked, root, stage = root, caseEl, cradle, drop, box, zoom, commit, reduced, onSeat, onLift, onLower = null, pace = 1, onZoom = null, lift = 0 }) {
  // Every move and pause in it, at the pace asked for (1 as drawn, 0.5 twice as fast).
  const ms = (n) => n * pace
  const running = []
  const stop = () => { for (const a of running.splice(0)) a.cancel() }
  // Everything that moves is moved here, frame by frame, in one loop: the view, the controller, and
  // the cradle (posed { y, z, rx, rz, s }: down, toward the eye, tipped, turned, and scaled), and
  // then the cradle is drawn, so the three never fall out of step however slow the page is (the
  // browser's own animations of the view and the controller would run on ahead of the drawing).
  // Each move's timing, easing and all, comes from an animation with no target.
  const moving = new Set()
  let looping = false
  const loop = () => {
    for (const m of [...moving]) m.step()
    cradle.draw()
    if (moving.size) requestAnimationFrame(loop)
    else looping = false
  }
  const tween = (frames, options, apply, undo) => new Promise((resolve) => {
    const timing = new Animation(new KeyframeEffect(null, [], { fill: 'forwards', ...options }), document.timeline)
    const offsets = frames.map((f, i) => f.offset ?? (i === 0 ? 0 : i === frames.length - 1 ? 1 : (i / (frames.length - 1))))
    const m = {
      step: () => {
        const p = timing.effect.getComputedTiming().progress ?? 1
        let i = 1
        while (i < frames.length - 1 && offsets[i] < p) i += 1
        const k = offsets[i] > offsets[i - 1] ? Math.min(1, Math.max(0, (p - offsets[i - 1]) / (offsets[i] - offsets[i - 1]))) : 1
        apply(frames[i - 1], frames[i], k)
        if (timing.playState === 'finished') { moving.delete(m); resolve() }
      },
      cancel: () => { timing.cancel(); moving.delete(m); undo?.(); resolve() },
    }
    moving.add(m)
    running.push(m)
    timing.play()
    m.step()
    if (!looping) { looping = true; requestAnimationFrame(loop) }
  })
  const mix = (a, b, k) => a + (b - a) * k
  // A transform moved from one frame to the next: its numbers in step, its words as they are
  // ('none' standing for the same functions at rest).
  const numbers = (s) => s.split(/(-?\d*\.?\d+(?:e-?\d+)?)/)
  const css = (a, b, k) => {
    const rest = (t) => t.replace(/translate\([^)]*\)/, 'translate(0px, 0px)').replace(/scale\([^)]*\)/, 'scale(1)').replace(/translateY\([^)]*\)/, 'translateY(0px)')
    const from = numbers(a === 'none' ? rest(b) : a)
    const to = numbers(b === 'none' ? rest(a) : b)
    return from.map((part, i) => (i % 2 ? String(mix(Number(part), Number(to[i]), k)) : part)).join('')
  }
  const run = (el, frames, options) => {
    if (frames.some((f) => f.transform === undefined)) {
      const a = el.animate(frames, { fill: 'forwards', ...options })
      running.push(a)
      return a.finished.catch(() => {})
    }
    return tween(frames, options, (a, b, k) => {
      const now = css(a.transform, b.transform, k)
      el.style.transform = now
      if (el === stage) onZoom?.(Number(/scale\(([^)]+)\)/.exec(now)?.[1] ?? 1))
    }, () => { el.style.transform = '' })
  }
  const fly = (frames, options) => {
    if (frames.some((f) => f.visibility)) cradle.show(true)
    return tween(frames, options, (a, b, k) => {
      cradle.pose(Object.fromEntries(Object.keys(a.transform).map((key) => [key, mix(a.transform[key], b.transform[key], k)])))
    }, () => { cradle.pose(null); cradle.show(null) })
  }
  // The case's own moves: `y` is how far it is below where it started.
  const moveCase = (steps, options) => run(caseEl, steps.map((st) => ({ transform: `translateY(${st.y}px)`, ...(st.offset != null ? { offset: st.offset } : {}) })), options)
  root.style.pointerEvents = 'none'
  stage.style.transformOrigin = '0 0'
  try {
    if (reduced) {
      await run(root, [{ opacity: 1 }, { opacity: 0 }], { duration: ms(160), easing: 'ease-in' })
      stop()
      root.style.opacity = '0'
      commit()
      await run(root, [{ opacity: 0 }, { opacity: 1 }], { duration: ms(220), easing: 'ease-out' })
      return
    }
    // The view draws back far enough to see the controller, the cradle, and the room between
    // them, and centers on all of that together.
    const z0 = zoom()
    const vw = window.innerWidth / z0
    const vh = window.innerHeight / z0
    // No further than that: a controller already small in a scene stays its size.
    const back = Math.min(1, 0.85 * Math.min(vw / box.w, vh / (box.h + drop + lift)))
    const placed = stage.getBoundingClientRect()
    const where = caseEl.getBoundingClientRect()
    const cx = (window.innerWidth / 2 - placed.left) / z0
    const cy = (window.innerHeight / 2 - placed.top) / z0
    const sx = (where.left + where.width / 2 - placed.left) / z0
    const top = (where.top - placed.top) / z0 - (toDocked ? 0 : drop) - lift
    const sy = top + (box.h + drop + lift) / 2
    const view = (k) => `translate(${cx - k * sx}px, ${cy - k * sy}px) scale(${k})`
    // The rendered cradle gets ready while the view draws back, and from now to the end is drawn
    // every frame, so it keeps up with the view as well as with its own flight.
    cradle.active(true)
    await Promise.all([run(stage, [{ transform: 'none' }, { transform: view(back) }], { duration: ms(700), easing: 'cubic-bezier(0.45, 0, 0.25, 1)' }), cradle.ready])

    // Far off: below the bottom of the window, however big the window is, and deep.
    const under = Math.max(drop + 1500, cradle.below(-520))
    const far = (turn) => ({ y: under, z: -520, rx: -58, rz: turn, s: 0.8 })
    const at = (y, rx = 0, rz = 0) => ({ y, z: 0, rx, rz, s: 1 })
    if (toDocked) {
      // The cradle flies up from below, turning to face the front, and settles under the controller
      // (which rises a little out of its way meanwhile, if asked to).
      await Promise.all([lift && moveCase([{ y: 0 }, { y: 0, offset: 0.25 }, { y: -lift }], { duration: ms(1500), easing: 'ease-in-out' }), fly([
        { transform: far(-11), visibility: 'visible' },
        { transform: at(drop - 22, 7, 1.2), visibility: 'visible', offset: 0.74 },
        { transform: at(drop + 5, -2, -0.3), visibility: 'visible', offset: 0.9 },
        { transform: at(drop), visibility: 'visible' },
      ], { duration: ms(1600), easing: 'cubic-bezier(0.3, 0.45, 0.3, 1)' })])
      await wait(ms(140))
      // The controller slides down into it, slowly at first, and drops home with a click.
      onLower?.()
      await moveCase([
        { y: -lift },
        { y: -lift + (drop + lift) * 0.16, offset: 0.32 },
        { y: drop },
      ], { duration: ms(LOWER_MS), easing: 'cubic-bezier(0.5, 0, 0.75, 0.6)' })
      // At first touch it bounces: a little hop, a smaller one, and it settles, each arc a
      // parabola, while the cradle gives a little under it.
      onSeat?.()
      fly([{ transform: at(drop), visibility: 'visible' }, { transform: at(drop + 3), visibility: 'visible' }, { transform: at(drop), visibility: 'visible' }], { duration: ms(170), easing: 'ease-out' })
      const hop = drop * 0.03
      const arcs = [[0, 0.64, hop], [0.64, 1, hop * 0.25]]
      const bounce = Array.from({ length: 33 }, (_, i) => {
        const t = i / 32
        const [a, b, h] = arcs.find(([, end]) => t <= end)
        const u = (t - a) / (b - a)
        return { y: drop - h * 4 * u * (1 - u), offset: t }
      })
      await moveCase(bounce, { duration: ms(460), easing: 'linear' })
      await wait(ms(260))
    } else {
      // The controller comes away: a little press down to free it, then up and clear.
      onLift?.()
      await moveCase([
        { y: 0 },
        { y: 4, offset: 0.1 },
        { y: -(drop + lift) * 0.1, offset: 0.3 },
        { y: -drop - lift },
      ], { duration: ms(820), easing: 'cubic-bezier(0.3, 0, 0.2, 1)' })
      await wait(ms(120))
      // The cradle drops away and flies off (and the controller settles back to its own place).
      await Promise.all([lift && moveCase([{ y: -drop - lift }, { y: -drop - lift, offset: 0.3 }, { y: -drop }], { duration: ms(1300), easing: 'ease-in-out' }), fly([
        { transform: at(0) },
        { transform: at(-16, 6, 0.8), offset: 0.2 },
        { transform: far(11) },
      ], { duration: ms(1300), easing: 'cubic-bezier(0.6, 0, 0.75, 0.5)' })])
      await wait(ms(120))
    }

    // The new layout, put in under a transform matching this last frame, then eased into place.
    const seen = caseEl.getBoundingClientRect()
    stop()
    commit()
    const z = zoom()
    const home = caseEl.getBoundingClientRect()
    const origin = stage.getBoundingClientRect()
    const k = seen.width / home.width
    const x = (seen.left - origin.left) / z - k * ((home.left - origin.left) / z)
    const y = (seen.top - origin.top) / z - k * ((home.top - origin.top) / z)
    await run(stage, [{ transform: `translate(${x}px, ${y}px) scale(${k})` }, { transform: 'none' }], { duration: ms(900), easing: 'cubic-bezier(0.35, 0, 0.2, 1)' })
  } finally {
    stop()
    cradle.active(false)
    root.style.opacity = ''
    stage.style.transformOrigin = ''
    onZoom?.(null)
    root.style.pointerEvents = ''
  }
}

// The kinds of rise and drop the last scene change made (sceneHop), for the next to differ from.
const lastHop = { rise: null, fall: null }
const pickOther = (kinds, last) => {
  const left = kinds.filter((k) => k !== last)
  return left[Math.floor(Math.random() * left.length)]
}

/**
 * The cradle, with the controller in it, lifted a little off the table while `change` puts in the
 * new scene, held there while the scenes crossfade, and set down again: tipping a degree or two as
 * it comes, landing on one corner, leveling, and settling with a small bounce. The 3D cradle and
 * the case are moved together, about the same point, so they stay as one.
 * @param {{caseEl: HTMLElement, cradle: object, change: () => void, hold: number, onLand?: (weight: number) => void}} o
 *   `onLand` is told each time it meets the table, on the frame it does, how hard (1 the first time).
 */
export async function sceneHop({ caseEl, cradle, change, hold, onLand = null, gap = 40, zoom = null }) {
  const p = cradle.pivot?.()
  if (!caseEl || !p) { change(); return }
  const r = caseEl.getBoundingClientRect()
  // How many of the window's pixels one of the case's own is. Asked of the layout (`zoom`), since
  // not every browser measures a zoomed box's own width in its own pixels.
  const z = zoom?.() || r.width / (caseEl.offsetWidth || r.width)
  // The case turns about the cradle's own turning point, in its own (unzoomed) pixels.
  caseEl.style.transformOrigin = `${(p.x - r.left) / z}px ${(p.y - r.top) / z}px`
  // The cradle's own turning point is near the case's top, and turned about it a tall controller
  // swung its foot well off to the side, a swing more than a tip. It turns instead about the middle
  // of the controller and cradle together, `drop` below that point: the same turn about the
  // cradle's point, with the case and cradle moved back by what it swung them.
  const drop = ((r.top + p.bottom) / 2 - p.y) / z
  // The view draws back as the controller rises, wherever the whole of it and its cradle would
  // not otherwise be in the window at the top of the hop (see below, where the height of the hop
  // is known): `small` is how small the two are drawn there, 1 for as they are. The view is all
  // the way back early in the rise and stays so until they are nearly down (`s`, from 0 to 1, is
  // how far back the move has it), and is never less far back than the share of the hop's height
  // (`high`) their higher corner has gained, lifted and tipped. They are made smaller about
  // `about`, a point in the window chosen so that they end up inside it, and the lift and drift
  // are smaller by as much, so the hop is as high against the room as it would be undrawn. And
  // at no frame is the view less far back than keeps their top in the window (or as near it as
  // it stands at rest, where it stands out of it), however the lift runs ahead of the drawing
  // back: `floor` is that edge.
  let small = 1
  let about = { x: p.x, y: p.y }
  const floor = Math.min(r.top, gap)
  const put = (x0, y0, rz, s = 0) => {
    const a = (rz * Math.PI) / 180
    const up = -y0 * z + (r.width / 2) * Math.abs(Math.sin(a))
    let k = small < 1 ? 1 + (small - 1) * Math.min(1, Math.max(0, s, up / high)) : 1
    const fall = about.y - r.top + up
    if (small < 1 && fall > 0) k = Math.max(small, Math.min(k, (about.y - floor) / fall))
    const x = x0 * k + drop * k * Math.sin(a) + ((1 - k) * (about.x - p.x)) / z
    const y = y0 * k + drop * k * (1 - Math.cos(a)) + ((1 - k) * (about.y - p.y)) / z
    const moved = x || y || rz || k !== 1
    caseEl.style.transform = moved ? `translate(${x}px, ${y}px) rotate(${rz}deg)${k !== 1 ? ` scale(${k})` : ''}` : ''
    cradle.pose(moved ? { x, y, z: 0, rx: 0, rz, s: k, up: Math.max(0, -y0), view: k !== 1 ? { k, x: about.x, y: about.y } : null } : null)
    // The room behind draws back with them (Backdrop.jsx), about the same point.
    if (small < 1) window.dispatchEvent(new CustomEvent(HOP_EVENT, { detail: k !== 1 ? { k, x: about.x, y: about.y } : null }))
    cradle.draw()
  }
  // Every hop its own: how high, how fast, which way it drifts and tips and how far, how it sways
  // while it hangs, and how it comes down and bounces, each picked at random within its bounds.
  const rnd = (least, most) => least + Math.random() * (most - least)
  const side = () => (Math.random() < 0.5 ? -1 : 1)
  const LIFT = rnd(60, 85)
  const RISE = rnd(210, 320)
  const DRIFT = side() * rnd(0, 9)
  // The rise and the drop are each one of a few kinds, and never the kind the last hop had, so no
  // two hops in a row rise alike or come down alike: tipped left or right, overshooting its tip
  // and settling back or not; and landing on its left end, its right end, or nearly flat.
  const rise = pickOther(['left', 'right', 'left over', 'right over'], lastHop.rise)
  const fall = pickOther(['left', 'right', 'flat'], lastHop.fall)
  lastHop.rise = rise
  lastHop.fall = fall
  const TIP = (rise.startsWith('left') ? -1 : 1) * rnd(0.6, 2.2)
  const OVER = rise.endsWith('over') ? TIP * rnd(1.3, 1.7) : TIP
  const SWAY = rnd(0.2, 0.7)
  // Down: the end that leads is the one that lands first (a turn to the right sets the right end low).
  const LEAD = fall === 'flat' ? side() * rnd(0.1, 0.35) : (fall === 'left' ? -1 : 1) * rnd(0.8, 2.2)
  const FALL = rnd(480, 640)
  const TOUCH = rnd(0.66, 0.76)
  const HOP = rnd(2.5, 7)
  const ROCK = side() * rnd(0, 0.5)
  // The whole of the controller and its cradle is in the window at the top of the hop, with `gap`
  // clear on every side: at a large size, or in a small window, they would otherwise reach past
  // its edges, and the hop would carry the controller out by the top. What has to fit is the two
  // as they stand, and above them the lift and what the higher corner gains by tipping. They keep
  // their foot where it is as far as that leaves them inside, and are otherwise moved in.
  const tip = (r.width / 2) * Math.sin((Math.max(Math.abs(OVER), Math.abs(TIP) + SWAY) * Math.PI) / 180)
  const high = (LIFT + 4) * z + tip
  const box = { l: Math.min(r.left, p.left ?? r.left), r: Math.max(r.right, p.right ?? r.right), t: r.top - high, b: Math.max(p.bottom, r.bottom) }
  const room = { w: window.innerWidth - 2 * gap, h: window.innerHeight - 2 * gap }
  const inside = box.l >= gap && box.r <= window.innerWidth - gap && box.t >= gap && box.b <= window.innerHeight - gap
  if (!inside && room.w > 0 && room.h > 0) {
    // Small enough to fit across, and to fit between the window's top and where their foot is (or
    // the window's bottom, where the foot is below it): they may be small enough for the window
    // as they are and still stand too high in it for the hop.
    const foot = Math.min(box.b, window.innerHeight - gap)
    small = Math.max(0.2, Math.min(1, room.w / (box.r - box.l), (foot - gap) / (box.b - box.t)))
    if (small < 1) {
      const w = (box.r - box.l) * small
      const h = (box.b - box.t) * small
      // Where its left and top come to: in the middle of the window across, and with its foot
      // kept down, brought inside the window where that leaves it out.
      const left = (window.innerWidth - w) / 2
      const top = Math.min(window.innerHeight - gap - h, Math.max(gap, box.b - h))
      about = { x: (left - small * box.l) / (1 - small), y: (top - small * box.t) / (1 - small) }
      // Marked while the view is drawn back, for what cannot be drawn at a size between two.
      caseEl.dataset.drawn = ''
    }
  }
  const run = (frames, duration) => new Promise((resolve) => {
    const t0 = performance.now()
    const landed = new Set()
    const step = (now) => {
      const k = Math.min(1, (now - t0) / duration)
      let i = 1
      while (i < frames.length - 1 && frames[i].at < k) i += 1
      const a = frames[i - 1]
      const b = frames[i]
      const u = b.at > a.at ? Math.min(1, Math.max(0, (k - a.at) / (b.at - a.at))) : 1
      const e = (b.ease || ((v) => v))(u)
      const mix = (key) => (a[key] ?? 0) + ((b[key] ?? 0) - (a[key] ?? 0)) * e
      put(mix('x'), mix('y'), mix('rz'), mix('s'))
      // On the frame it reaches a point where it meets the table, the sound of it: one sound for a
      // frame that has passed more than one (a slow page), the hardest of them.
      let hit = 0
      frames.forEach((f, n) => { if (f.land && k >= f.at && !landed.has(n)) { landed.add(n); hit = Math.max(hit, f.land) } })
      if (hit) onLand?.(hit)
      if (k < 1) requestAnimationFrame(step); else resolve()
    }
    requestAnimationFrame(step)
  })
  const out = (v) => 1 - (1 - v) ** 3
  const inn = (v) => v * v
  const inOut = (v) => (v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2)
  cradle.active(true)
  try {
    await run([
      { at: 0, x: 0, y: 0, rz: 0, s: 0 },
      { at: OVER === TIP ? 1 : 0.7, x: DRIFT * 0.8, y: -LIFT * (OVER === TIP ? 1 : 0.97), rz: OVER, s: 1, ease: out },
      ...(OVER === TIP ? [] : [{ at: 1, x: DRIFT, y: -LIFT, rz: TIP, s: 1, ease: inOut }]),
    ], RISE)
    change()
    // Hanging while the scenes crossfade: a slow sway, never quite still.
    await run([
      { at: 0, x: DRIFT, y: -LIFT, rz: TIP, s: 1 },
      { at: 0.5, x: DRIFT, y: -LIFT - rnd(0, 3), rz: TIP + side() * SWAY, s: 1, ease: inOut },
      { at: 1, x: DRIFT, y: -LIFT, rz: TIP, s: 1, ease: inOut },
    ], hold)
    await run([
      { at: 0, x: DRIFT, y: -LIFT, rz: TIP, s: 1 },
      // tipping as it comes down, one end leading, and drifting back over its place
      { at: TOUCH * 0.62, x: DRIFT * 0.35, y: -LIFT * rnd(0.38, 0.52), rz: LEAD, s: 1, ease: inOut },
      // that end touches, and the other comes down to meet the table (the view coming back)
      { at: TOUCH, x: 0, y: 0, rz: LEAD / 4, s: 0.55, ease: inn, land: 1 },
      { at: TOUCH + 0.1, x: 0, y: 0, rz: 0, s: 0.3, ease: inOut },
      // a small bounce, a little rocked, and a smaller one
      { at: TOUCH + 0.18, x: 0, y: -HOP, rz: ROCK, s: 0.18, ease: out },
      { at: 0.96, x: 0, y: 0, rz: 0, s: 0.04, ease: inn, land: 0.35 },
      { at: 0.985, x: 0, y: -HOP * 0.22, rz: 0, ease: out },
      { at: 1, x: 0, y: 0, rz: 0, ease: inn, land: 0.12 },
    ], FALL)
  } finally {
    delete caseEl.dataset.drawn
    put(0, 0, 0)
    caseEl.style.transformOrigin = ''
    cradle.active(false)
  }
}
