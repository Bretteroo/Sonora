import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as G from './glyphs.jsx'
import { GLIDE_EVENT, GLIDE_FRAME, GLIDE_MS, HOP_EVENT } from './glide.js'
import { SCENE_H } from './layout.js'
import { fitMenu } from '../../frontend/src/lib/fitMenu.js'
import living from './backdrops/living.webp'
import study from './backdrops/study.webp'
import canyon from './backdrops/canyon.webp'
import cabin from './backdrops/cabin.webp'
import coast from './backdrops/coast.webp'
import dusk from './backdrops/dusk.webp'
import grail from './backdrops/grail.webp'
import islavista from './backdrops/islavista.webp'
import cantina from './backdrops/cantina.webp'
import urban from './backdrops/urban.webp'
import construction from './backdrops/construction.webp'
import timemachine from './backdrops/timemachine.webp'

// Scenes for the docked controller to stand in: a tabletop in a room, seen level and head on, as
// the cradle is drawn. `base` is how far down the picture (as a share of its height) the cradle's
// foot meets the tabletop; the picture is sized and placed so that line lands under the cradle,
// whatever the window, and still covers all of it. `scale`, where a scene has one, draws it that
// much bigger about the cradle's foot, for a scene framed wider than the rest, whose things would
// otherwise look small beside the controller.
export const BACKDROPS = [
  { id: 'living', src: living, base: 0.795 },
  { id: 'study', src: study, base: 0.802 },
  { id: 'canyon', src: canyon, base: 0.781 },
  { id: 'cabin', src: cabin, base: 0.792 },
  { id: 'coast', src: coast, base: 0.8 },
  { id: 'dusk', src: dusk, base: 0.785 },
  { id: 'grail', src: grail, base: 0.79 },
  { id: 'islavista', src: islavista, base: 0.78 },
  { id: 'cantina', src: cantina, base: 0.81 },
  { id: 'urban', src: urban, base: 0.85 },
  { id: 'construction', src: construction, base: 0.705, scale: 1.4 },
  { id: 'timemachine', src: timemachine, base: 0.612, scale: 1.125 },
]
// How long one scene takes to give way to another.
const FADE_MS = 600
const IMAGE_W = 1672
const IMAGE_H = 941
// This controller's own choice, kept in this browser across reloads and changes of theme (the
// other controller keeps its own): the living room until another is chosen, and 'none' for none.
const KEY = 'sonora.cr200.backdrop'
const EVENT = 'sonora:crbackdrop'
const DEFAULT = 'living'

const read = () => {
  let v = null
  try { v = window.localStorage.getItem(KEY) } catch { /* the default, then */ }
  if (v === 'none') return ''
  return BACKDROPS.some((b) => b.id === v) ? v : DEFAULT
}
/** What layout.js needs to stand the case on a scene's tabletop, or null for none. */
export const standFor = (id) => {
  const pick = BACKDROPS.find((b) => b.id === id)
  return pick ? { base: pick.base, aspect: IMAGE_W / IMAGE_H, scale: pick.scale || 1 } : null
}

/** The room light the controller and cradle take on in a scene (the same warm light in every one),
 *  or null for none. */
const ROOM_LIGHT = '#806040'
export const tintFor = (id) => (BACKDROPS.some((b) => b.id === id) ? ROOM_LIGHT : null)

/** The id of the scene given once its picture has loaded and can be drawn, else null; for what is
 *  to wait for it (the cradle's shadows on the tabletop come with the picture, not before it). */
export function useSceneReady(id) {
  const [ready, setReady] = useState(null)
  useEffect(() => {
    const pick = BACKDROPS.find((b) => b.id === id)
    if (!pick) return undefined
    let gone = false
    const img = new Image()
    img.src = pick.src
    ;(img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => { if (!gone) setReady(id) })
    return () => { gone = true }
  }, [id])
  return ready
}

/** The scene chosen in this browser ('' for none), kept current. */
export function useBackdrop() {
  const [id, setId] = useState(read)
  useEffect(() => {
    const on = () => setId(read())
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [])
  const choose = (next) => {
    try { window.localStorage.setItem(KEY, next || 'none') } catch { /* this session only */ }
    setId(next)
    window.dispatchEvent(new Event(EVENT))
  }
  return [id, choose]
}

/** The chosen scene behind the case, shown while it stands docked. `boxRef` is the cradle's box,
 *  whose foot is the line the tabletop is placed on. */
// How far the view is drawn back for a change of scene just now ({ k, x, y }, see HOP_EVENT), or
// null. Kept here and not in the layer, which is made afresh for the scene coming in.
let hop = null

export function BackdropLayer({ id, shown, boxRef, zoomEvent }) {
  const ref = useRef(null)
  const pick = BACKDROPS.find((b) => b.id === id)
  // Where the picture was last put, in the window's pixels, and whether the next placing is to be
  // glided to (glide.js says so before it changes the size).
  const last = useRef(null)
  // The same, as last set on the layer, for the scene that gives way when the choice changes.
  const lastStyle = useRef(null)
  // The scene `last` was worked out for.
  const placedFor = useRef(null)
  const glide = useRef(false)
  useEffect(() => {
    // Good only for the change it comes before: a size chosen again changes nothing, and no later
    // placing is to glide on its account.
    const on = (event) => { glide.current = event.detail?.ms ? performance.now() : false }
    window.addEventListener(GLIDE_EVENT, on)
    return () => window.removeEventListener(GLIDE_EVENT, on)
  }, [])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !pick) return undefined
    let frame = 0
    // A glide under way: where the picture sets off from and goes to, and where it is drawn now.
    let sliding = null
    let slideEnd = 0
    // Until a glide has run its course the cradle is drawn mid-move, and a placing then would
    // take where it is passing for where it stands: anything asked meanwhile waits for the end.
    let busyUntil = 0
    let wait = 0
    const local = (at, r, k) => ({ backgroundSize: `${at.w / k}px ${at.h / k}px`, backgroundPosition: `${(at.x - r.left) / k}px ${(at.y - r.top) / k}px` })
    // A placing as it is drawn while the view is drawn back: smaller, about the same point, by
    // as much as the controller is, but never so small that the picture uncovers an edge of the
    // window.
    const drawn = (at, r) => {
      if (!hop || !at) return at
      const least = Math.max((hop.x - r.left) / Math.max(1, hop.x - at.x), (r.right - hop.x) / Math.max(1, at.x + at.w - hop.x),
        (hop.y - r.top) / Math.max(1, hop.y - at.y), (r.bottom - hop.y) / Math.max(1, at.y + at.h - hop.y))
      const k = Math.min(1, Math.max(hop.k, least))
      return { w: at.w * k, h: at.h * k, x: hop.x - (hop.x - at.x) * k, y: hop.y - (hop.y - at.y) * k }
    }
    const onHop = (event) => {
      hop = event.detail || null
      const r = el.getBoundingClientRect()
      if (!last.current || !r.width || !el.offsetWidth) return
      lastStyle.current = local(drawn(last.current, r), r, r.width / el.offsetWidth)
      Object.assign(el.style, lastStyle.current)
    }
    const place = () => {
      const box = boxRef.current?.getBoundingClientRect()
      const r = el.getBoundingClientRect()
      if (!box || !r.width || !r.height || !el.offsetWidth) return
      // Worked out in the window's pixels and set in the layer's own, which the page's zoom
      // (or its transform) scales.
      const k = r.width / el.offsetWidth
      const W = r.width
      const H = r.height
      const aspect = IMAGE_W / IMAGE_H
      const mid = (box.left + box.right) / 2
      // How tall the picture must be to reach every edge of the window with the cradle's foot on
      // its line and its middle under the cradle's.
      const need = Math.max(H, (2 * Math.max(mid - r.left, r.right - mid)) / aspect,
        (box.bottom - r.top) / pick.base, (r.bottom - box.bottom) / (1 - pick.base))
      // The room and the controller keep one proportion at every size and in every window:
      // SCENE_H tall per unit of the case's scale (k). In a scene the case is never smaller than
      // the size at which that covers the window (layout.js sceneFloor); `need` only takes over
      // where the case stands off its line, so the window is always covered.
      const h = Math.max(SCENE_H * k * (pick.scale || 1), need)
      const w = h * aspect
      const to = { w, h, x: mid - w / 2, y: box.bottom - pick.base * h }
      // A glide cut short sets off again from where the picture was then drawn, as the controller does.
      // A scene just put in has no placing of its own to set off from: the last was for the scene
      // it replaces.
      const fresh = placedFor.current !== pick
      placedFor.current = pick
      const from = sliding?.now || last.current
      last.current = to
      sliding = null
      clearTimeout(slideEnd)
      lastStyle.current = local(drawn(to, r), r, k)
      const moved = from && (Math.abs(from.h - to.h) > 0.5 || Math.abs(from.x - to.x) > 0.5 || Math.abs(from.y - to.y) > 0.5)
      if (glide.current && moved && fresh) {
        // It comes in where it stands for the controller's new place and, while the controller
        // glides there, is drawn under the cradle wherever the cradle is drawn (GLIDE_FRAME). With
        // no glide to follow (the case stays put), that is where it stays.
        sliding = { to, box, now: to }
        Object.assign(el.style, lastStyle.current)
        busyUntil = performance.now() + GLIDE_MS
        slideEnd = setTimeout(endSlide, GLIDE_MS + 250)
      } else if (glide.current && moved) {
        // Drawn at every frame of the controller's own glide (GLIDE_FRAME), at the same point of
        // it, from where the picture was to where it now is. Run on a clock of its own, it was
        // done while the controller was still on its way.
        sliding = { from, to, now: from }
        Object.assign(el.style, local(drawn(from, r), r, k))
        busyUntil = performance.now() + GLIDE_MS
        slideEnd = setTimeout(endSlide, GLIDE_MS + 250)
      } else Object.assign(el.style, lastStyle.current)
      glide.current = false
    }
    const drawAt = (at) => {
      const r = el.getBoundingClientRect()
      if (!r.width || !el.offsetWidth) return
      Object.assign(el.style, local(drawn(at, r), r, r.width / el.offsetWidth))
    }
    // The glide over (or left with no frames to come): the picture where it now stands.
    const endSlide = () => {
      clearTimeout(slideEnd)
      if (!sliding) return
      sliding = null
      if (last.current) drawAt(last.current)
    }
    const onFrame = (event) => {
      if (!sliding) return
      const left = event.detail?.left
      // A new glide laid out: one still under way from before it, that this one has not taken
      // over from, is put where it was going.
      if (left == null) { if (sliding.stale) endSlide(); return }
      const p = 1 - left
      const { from, to, box } = sliding
      if (box) {
        const b = boxRef.current?.getBoundingClientRect()
        const s = b?.width && box.width ? b.width / box.width : 1
        sliding.now = b ? { w: to.w * s, h: to.h * s, x: b.left + (to.x - box.left) * s, y: b.top + (to.y - box.top) * s } : to
      } else sliding.now = { w: from.w + (to.w - from.w) * p, h: from.h + (to.h - from.h) * p, x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p }
      drawAt(sliding.now)
      if (left <= 0) endSlide()
    }
    // A glide stopped for a change put in at once leaves nothing to wait for.
    const onGlide = (event) => { if (sliding) sliding.stale = true; if (!event.detail?.ms) busyUntil = 0 }
    const later = () => {
      cancelAnimationFrame(frame)
      clearTimeout(wait)
      const left = busyUntil - performance.now()
      if (left > 0) wait = setTimeout(later, left + 30)
      else frame = requestAnimationFrame(place)
    }
    // A change of size is placed at once, so the picture changes in the frame the controller
    // does (and a glide starts with the controller's); anything else (the window resized, the
    // cradle laid out) on the next frame, or after a glide.
    const onZoom = () => {
      if (glide.current && performance.now() - glide.current < 100) { cancelAnimationFrame(frame); clearTimeout(wait); place() } else { glide.current = false; if (performance.now() >= busyUntil) { cancelAnimationFrame(frame); clearTimeout(wait); place() } else later() }
    }
    later()
    window.addEventListener('resize', later)
    window.addEventListener(zoomEvent, onZoom)
    window.addEventListener(HOP_EVENT, onHop)
    window.addEventListener(GLIDE_FRAME, onFrame)
    window.addEventListener(GLIDE_EVENT, onGlide)
    return () => { cancelAnimationFrame(frame); clearTimeout(wait); clearTimeout(slideEnd); window.removeEventListener('resize', later); window.removeEventListener(zoomEvent, onZoom); window.removeEventListener(HOP_EVENT, onHop); window.removeEventListener(GLIDE_FRAME, onFrame); window.removeEventListener(GLIDE_EVENT, onGlide) }
  }, [pick, boxRef, zoomEvent, shown])
  // A change of scene is a crossfade: the scene that was stays where it was, under the new one
  // fading in over it, or fades out itself when the choice is none. `gone` is that scene (its
  // picture and placing), or { src: null } when a scene comes where there was none.
  const [gone, setGone] = useState(null)
  const was = useRef(pick)
  useLayoutEffect(() => {
    const before = was.current
    was.current = pick
    if (before === pick || !shown) return undefined
    const at = lastStyle.current
    setGone(before ? { src: before.src, size: at?.backgroundSize || '', position: at?.backgroundPosition || '', out: !pick } : { src: null })
    const id = setTimeout(() => setGone(null), FADE_MS + 50)
    return () => clearTimeout(id)
  }, [pick]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!pick && !gone) return null
  return (
    <>
      {gone?.src && (
        <div className="cr-backdrop cr-backdrop-gone" data-shown={shown || undefined} data-out={gone.out || undefined} aria-hidden="true"
             style={{ backgroundImage: `url(${gone.src})`, backgroundSize: gone.size, backgroundPosition: gone.position }} />
      )}
      {pick && <div ref={ref} className="cr-backdrop" data-shown={shown || undefined} data-fading={gone ? '' : undefined} style={{ backgroundImage: `url(${pick.src})` }} aria-hidden="true" />}
    </>
  )
}

// The menu's opening (the CSS's cr-menu-open): each of its two parts takes UNFURL_MS on the CSS
// "ease" curve, and a row coming into view fades in over ROW_FADE_MS.
const UNFURL_MS = 250
const ROW_FADE_MS = 140
/** How far along the "ease" curve (0.25, 0.1, 0.25, 1) is at `u` of its time. */
function easeAt(u) {
  const at = (a, b, v) => 3 * a * v * (1 - v) ** 2 + 3 * b * v * v * (1 - v) + v ** 3
  let lo = 0
  let hi = 1
  for (let n = 0; n < 24; n += 1) { const mid = (lo + hi) / 2; if (at(0.25, 0.25, mid) < u) lo = mid; else hi = mid }
  return at(0.1, 1, (lo + hi) / 2)
}
/** How far through its time the "ease" curve (0.25, 0.1, 0.25, 1) is when it has gone `y` of the
 *  way: the curve worked backwards. */
function easeBack(y) {
  const at = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3
  let lo = 0
  let hi = 1
  for (let n = 0; n < 24; n += 1) { const mid = (lo + hi) / 2; if (at(0.1, 1, mid) < y) lo = mid; else hi = mid }
  return at(0.25, 0.25, (lo + hi) / 2)
}

// The corner's buttons coming and going: faded by the page and not by a CSS transition, which
// WebKit drops when the same change resizes them (docking changes the case's size and, with it,
// theirs). The sheet holds where each ends up; this draws the way there, from wherever it is now.
const FADE_AWAY_MS = 300
export function useFadeAway(ref, away, { inDelay = 0, outDelay = 0 } = {}) {
  const first = useRef(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (first.current) { first.current = false; return }
    if (!el?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const running = el.getAnimations().find((a) => a.id === 'fade-away')
    const from = running ? Number(getComputedStyle(el).opacity) : (away ? 1 : 0)
    running?.cancel()
    const fade = el.animate([{ opacity: from, visibility: 'visible' }, { opacity: away ? 0 : 1, visibility: 'visible' }],
      { duration: FADE_AWAY_MS, delay: running ? 0 : (away ? outDelay : inDelay), easing: 'ease', fill: 'backwards' })
    fade.id = 'fade-away'
  }, [away]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** A button of its own at the bottom right, above the size's, while the controller is docked:
 *  pressed, it opens the scenes beside it, each a small picture with its name, and None. */
export function BackdropButton({ value, onPick, t, away = false }) {
  const [open, setOpen] = useState(false)
  useEffect(() => { if (away) setOpen(false) }, [away])
  // Whether the menu has finished unfurling: its scrollbar is drawn only then.
  const [settled, setSettled] = useState(false)
  useLayoutEffect(() => { if (!open) setSettled(false) }, [open])
  // Still drawn while it closes, for the closing to be seen; gone once that has run.
  const [shown, setShown] = useState(false)
  useLayoutEffect(() => { if (open) setShown(true) }, [open])
  const boxRef = useRef(null)
  const menuRef = useRef(null)
  // Docked, it comes first and the zoom after it; undocked, it goes last.
  useFadeAway(boxRef, away, { outDelay: FADE_AWAY_MS })
  // A list taller than the window scrolls rather than running off it.
  useLayoutEffect(() => {
    if (!open) return undefined
    const fit = () => {
      const menu = menuRef.current
      fitMenu(menu)
      // The menu opens out to the left as one empty gray row beside the button, at the foot of the
      // list, its corners rounded as the menu's are; then it unfurls upward (the CSS's cr-menu-open).
      const last = menu?.lastElementChild
      if (last) {
        // The gray row is the button's height, level with it.
        const button = menu.nextElementSibling?.getBoundingClientRect()
        const r = menu.getBoundingClientRect()
        const k = r.height / (menu.offsetHeight || r.height || 1)
        const band = button ? Math.max(0, (button.top - r.top) / k) : 0
        menu.style.setProperty('--cr-menu-top', `${band}px`)
        menu.style.setProperty('--cr-menu-bottom', `${button ? Math.max(0, (r.bottom - button.bottom) / k) : 0}px`)
        // The row and the piece behind the button (the CSS's ::after) come out as one: a single edge
        // sets off from the button's middle on the "ease" curve, through the piece and then along the
        // row, and back the same way. Each of the two is given the timing that keeps it at that edge.
        // The piece runs from the button's middle across the gap that keeps the menu off the buttons
        // above.
        const join = button ? (button.width / 2 + Math.max(0, button.left - r.right)) / k : 0
        const strip = menu.offsetWidth
        if (join > 0 && strip > 0) {
          const run = join + strip
          const curve = (f) => `linear(${Array.from({ length: 33 }, (_, i) => `${f(i / 32).toFixed(4)} ${(i * 100 / 32).toFixed(3)}%`).join(', ')})`
          const outward = (u) => run * easeAt(u)
          const inward = (u) => run * (1 - easeAt(u))
          menu.style.setProperty('--cr-strip-in', curve((u) => Math.max(0, outward(u) - join) / strip))
          menu.style.setProperty('--cr-strip-out', curve((u) => 1 - Math.max(0, inward(u) - join) / strip))
          menu.parentElement?.style.setProperty('--cr-join-in', curve((u) => Math.min(outward(u), join) / join))
          menu.parentElement?.style.setProperty('--cr-join-out', curve((u) => 1 - Math.min(inward(u), join) / join))
        }
        // Each row fades in as the unfurling reaches its middle, none before the gray row is all the
        // way out, and out as the folding is about to pass it: the times that takes, the opening's
        // ease worked backwards.
        for (const row of menu.children) {
          const mid = row.offsetTop - menu.scrollTop + row.offsetHeight / 2
          const share = Math.min(1, Math.max(0, (band - mid) / (band + 40)))
          row.style.setProperty('--cr-row-in', `${Math.round(UNFURL_MS + Math.max(0, UNFURL_MS * easeBack(share) - ROW_FADE_MS / 2))}ms`)
          row.style.setProperty('--cr-row-out', `${Math.max(0, Math.round(UNFURL_MS * easeBack(1 - share) - ROW_FADE_MS))}ms`)
        }
      }
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [open])
  useEffect(() => {
    if (!open) return undefined
    const away = (event) => { if (!boxRef.current?.contains(event.target)) setOpen(false) }
    const key = (event) => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); boxRef.current?.querySelector('.cr-scener')?.focus() } }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key, true) }
  }, [open])
  const name = (id) => (id ? t(`cr.backdrop.${id}`) : t('cr.backdropNone'))
  const label = `${t('cr.backdrop')}: ${name(value)}`
  return (
    <div className="cr-size cr-scene" ref={boxRef} data-away={away || undefined} aria-hidden={away || undefined} inert={away || undefined}>
      {(open || shown) && (
        <div ref={menuRef} className="cr-size-menu cr-scene-menu" role="menu" aria-label={t('cr.backdrop')} data-closing={open ? undefined : ''} data-settled={settled || undefined}
             onAnimationEnd={(event) => { if (event.target !== event.currentTarget) return; if (open) setSettled(true); else setShown(false) }}>
          {/* None first, then the scenes by name, as the page's language sorts them. */}
          {['', ...BACKDROPS.map((b) => b.id).sort((x, y) => name(x).localeCompare(name(y), document.documentElement.lang || undefined))].map((id) => {
            const scene = BACKDROPS.find((b) => b.id === id)
            return (
              <button key={id || 'none'} type="button" role="menuitemradio" aria-checked={id === value} className="cr-size-pick cr-scene-pick"
                      onClick={() => { onPick(id); setOpen(false) }}>
                <span className="cr-scene-thumb" style={scene ? { backgroundImage: `url(${scene.src})` } : undefined} />
                {name(id)}
              </button>
            )
          })}
        </div>
      )}
      <button type="button" className="cr-sizer cr-scener" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <G.Backdrop />
      </button>
    </div>
  )
}
