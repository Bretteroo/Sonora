import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n/index.jsx'
import { useTheme, fadeThemeChange, appearancesOf, thumbnailFor } from '../lib/theme.jsx'
import { isCommand, keyOf } from '../lib/keys.js'
import { countFrames } from '../lib/fpsMeter.js'
import AboutSonora, { requestAbout } from './AboutSonora.jsx'
import icon from '../assets/sonora.png'

// The fast theme switch: a black pill that flies in from the right, near the
// top of the page, on Ctrl+Y (Command+Y on a Mac). Sonora's icon opens About
// Sonora, the list beside it puts a theme on as soon as one is picked (on that
// theme's main page), the sun, the screen, and the moon pick its light look, the
// one the system asks for, or its dark look,
// and the x sends the pill back off the page. The pill can be dragged anywhere
// on the page by the grip at its left end. Nothing in any theme leads to it; the shortcut is
// the only way in.
//
// The list is the pill's own and not the browser's, because a name alone says little about a
// theme: with the list dropped, the line under the pointer (or the one the keys are on) has a card
// beside it, to its left where there is room, with that theme's picture, name, and description. It
// keeps a list box's manners all the same: it is as wide as its longest name, the arrow keys step
// through the themes while it is shut and through the lines while it is dropped, and a letter
// typed goes to the theme that starts with it.
//
// With Shift held as well, the shortcut brings the pill with a frames-per-second count in it,
// between the looks and the x: the rate the page is drawn at. The count has no other way in, and
// the shortcut alone always opens the pill without it.
//
// It belongs to no theme and looks the same in all of them, so it is drawn in a
// shadow root, where no theme's stylesheet reaches, and it is mounted beside
// the themes rather than inside one, so it stays put while they change.

const KEY = 'y'
// Long enough for the pill to clear the page before it is taken away.
const SLIDE_MS = 260

// (Named CSS, it hides the browser's own CSS object in this file: that one is window.CSS here.)
const CSS = `
:host { all: initial; position: fixed; top: 14px; right: 14px; z-index: 2147483647; max-width: calc(100vw - 28px); }
.pill {
  display: flex; align-items: center; gap: 8px; box-sizing: border-box; max-width: 100%;
  padding: 6px 8px 6px 4px; border-radius: 999px;
  background: #000; color: #fff; border: 1px solid rgb(255 255 255 / 0.16);
  box-shadow: 0 8px 28px rgb(0 0 0 / 0.45), 0 1px 3px rgb(0 0 0 / 0.5);
  font: 500 14px/1.2 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  user-select: none; -webkit-user-select: none;
  transform: translateX(calc(100% + 40px + var(--away, 0px)));
  transition: transform ${SLIDE_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.pill[data-in] { transform: none; }
@media (prefers-reduced-motion: reduce) { .pill { transition: none; } }
button { all: unset; box-sizing: border-box; flex: none; display: grid; place-items: center; border-radius: 50%; cursor: pointer; }
/* Six dots to take hold of the pill by. */
.grip { flex: none; cursor: grab; touch-action: none; display: grid; grid-template-columns: repeat(2, 3px); gap: 3px; padding: 6px 2px 6px 8px; color: rgb(255 255 255 / 0.45); }
.grip i { width: 3px; height: 3px; border-radius: 50%; background: currentColor; }
.grip:hover, .pill[data-held] .grip { color: rgb(255 255 255 / 0.7); }
.pill[data-held], .pill[data-held] .grip { cursor: grabbing; }
.about { width: 36px; height: 36px; }
.about img { display: block; width: 36px; height: 36px; border-radius: 50%; }
.close { width: 30px; height: 30px; color: rgb(255 255 255 / 0.75); }
.close:hover { color: #fff; background: rgb(255 255 255 / 0.14); }
.mode {
  position: relative; flex: none; display: flex; align-items: center; height: 30px; padding: 2px; box-sizing: border-box; gap: 2px;
  border-radius: 999px; background: #1c1c1e; border: 1px solid rgb(255 255 255 / 0.22);
}
/* The lit circle behind the look chosen: yellow for light, gray for the system's, blue for dark. */
.mode::before {
  content: ''; position: absolute; top: 2px; left: 2px; width: 24px; height: 24px; border-radius: 50%;
  background: #f5c542; transform: translateX(calc(var(--at, 0) * 26px)); transition: transform 160ms ease, background-color 160ms ease;
}
.mode[data-at='system']::before { --at: 1; background: #c9ccd3; }
.mode[data-at='dark']::before { --at: 2; background: #6f8cff; }
.mode button { position: relative; width: 24px; height: 24px; color: rgb(255 255 255 / 0.55); }
.mode button:hover { color: #fff; }
.mode button[aria-checked='true'] { color: #000; }
.mode button svg { display: block; }
.mode[data-off] { opacity: 0.35; }
.mode[data-off] button { cursor: default; }
.mode[data-off]::before { display: none; }
.mode[data-off] button[aria-checked='true'] { color: inherit; }
@media (prefers-reduced-motion: reduce) { .mode::before { transition: none; } }
.about:hover img { filter: brightness(1.12); }
/* The frame count, in a cell of its own width so the pill does not shift as the figure changes. */
.fps { flex: none; min-width: 7ch; padding: 0 2px; font: 600 12px/1 ui-monospace, monospace; white-space: pre; text-align: right; color: rgb(255 255 255 / 0.86); }
.pick { position: relative; flex: 0 1 auto; min-width: 0; max-width: 100%; }
/* Every theme's name is in it, one over another and only the chosen one seen, so it is as wide
   as the longest and the pill keeps its size from theme to theme. */
.picked {
  display: grid; align-items: center; box-sizing: border-box; min-width: 0; max-width: 100%; height: 34px; margin: 0;
  padding: 0 32px 0 14px; border-radius: 999px; border: 1px solid rgb(255 255 255 / 0.22);
  background: #1c1c1e url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1.5 1.5 6 6l4.5-4.5' fill='none' stroke='%23fff' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 12px center;
  color: #fff; font: inherit; white-space: nowrap; cursor: pointer;
}
.picked span { grid-area: 1 / 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.picked span[aria-hidden] { visibility: hidden; }
.picked:hover, .pick[data-open] .picked { background-color: #2a2a2d; }
:is(button, .picked):focus-visible { outline: 2px solid #6ab0ff; outline-offset: 2px; }
/* The list, dropped under the name (over it where there is no room under), and the card's frame of
   reference: the card stands beside this box. */
.drop { position: absolute; z-index: 1; top: calc(100% + 8px); left: 0; min-width: 100%; }
.drop[data-up] { top: auto; bottom: calc(100% + 8px); }
.menu {
  box-sizing: border-box; margin: 0; padding: 6px; list-style: none; max-height: var(--room, 60vh); overflow-y: auto; overscroll-behavior: contain;
  border-radius: 16px; background: #1c1c1e; border: 1px solid rgb(255 255 255 / 0.22);
  box-shadow: 0 8px 28px rgb(0 0 0 / 0.45), 0 1px 3px rgb(0 0 0 / 0.5);
  scrollbar-width: thin; scrollbar-color: rgb(255 255 255 / 0.3) transparent;
}
.menu li { position: relative; padding: 7px 14px 7px 30px; border-radius: 10px; white-space: nowrap; cursor: pointer; }
.menu li[data-at] { background: rgb(255 255 255 / 0.14); }
/* A tick on the theme that is on. */
.menu li[aria-selected='true']::before {
  content: ''; position: absolute; left: 11px; top: 50%; width: 9px; height: 5px;
  border: solid #fff; border-width: 0 0 2px 2px; transform: translateY(-75%) rotate(-45deg);
}
/* The card: a theme's picture over its name and description, level with its line. It is only to
   look at. The name is in the list beside it as well; here it says whose picture this is. */
.card {
  position: absolute; top: 0; right: calc(100% + 10px); width: 288px; box-sizing: border-box; padding: 8px;
  border-radius: 16px; background: #000; border: 1px solid rgb(255 255 255 / 0.16);
  box-shadow: 0 8px 28px rgb(0 0 0 / 0.45), 0 1px 3px rgb(0 0 0 / 0.5);
  pointer-events: none; animation: card-in 120ms ease-out;
}
.card[data-side='right'] { right: auto; left: calc(100% + 10px); }
.card img { display: block; width: 100%; height: auto; aspect-ratio: 16 / 10; object-fit: cover; border-radius: 9px; background: #1c1c1e; }
.card p { margin: 0; padding: 2px 6px 4px; font-weight: 400; font-size: 13px; line-height: 1.4; color: rgb(255 255 255 / 0.86); white-space: normal; }
.card .name { padding: 2px 6px 4px; font-weight: 600; font-size: 15px; line-height: 1.25; color: #fff; white-space: normal; }
.card img + .name { padding-top: 10px; }
.card .name + p { padding-top: 0; }
@keyframes card-in { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .card { animation: none; } }
`

// The room the card wants beside the list, and the least it keeps from the page's edges.
const CARD_GAP = 10
const EDGE = 8

export default function ThemeSwitch() {
  const { t } = useI18n()
  const { theme, themes, themeId, selectTheme, appearance, setAppearance, systemDark, codeAsk } = useTheme()
  // The theme just picked, shown from the moment it is picked: the theme itself changes only
  // inside the cross-fade, after the page as it was has been photographed (a theme that holds
  // the fade back, as CR300 does for its cradle, makes that a while), and bound to the theme
  // alone the list showed the new name, then the old one again, then the new.
  const [picked, setPicked] = useState(null)
  useEffect(() => { setPicked(null) }, [themeId, codeAsk])
  // A theme with one look has nothing to switch between.
  const twoLooks = appearancesOf(theme).length === 2
  // 'out' is not drawn at all; 'entering' and 'leaving' are drawn off the page.
  const [stage, setStage] = useState('out')
  // Whether the pill carries the frame count, and the cell its figure is written to.
  const [fps, setFps] = useState(false)
  const fpsRef = useRef(null)
  const shownNow = useRef({ stage, fps })
  shownNow.current = { stage, fps }
  const [about, setAbout] = useState(false)
  const [root, setRoot] = useState(null)
  const list = useRef(null)
  const hostRef = useRef(null)
  // The list of themes: whether it is dropped, the line lit in it, and the theme whose card is
  // out (the line under the pointer, or the one the keys are on; none when the list was dropped
  // with the pointer and it has not reached a line yet).
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(null)
  const [shown, setShown] = useState(null)
  // Where the list drops: over the name when there is no room under it, no taller than the room
  // there is, and moved aside when it would pass the page's edge.
  const [drop, setDrop] = useState({ up: false, room: 400, shift: 0 })
  // Where the card stands, worked out for one theme at a time: which side of the list, and how
  // far down it.
  const [cardAt, setCardAt] = useState(null)
  const [scrolled, setScrolled] = useState(0)
  const dropRef = useRef(null)
  const menuRef = useRef(null)
  const cardRef = useRef(null)
  const pickRef = useRef(null)
  const typed = useRef({ text: '', when: 0 })
  // Where the pointer last was when it moved over a line of the list.
  const pointer = useRef({ x: -1, y: -1 })
  const current = picked ?? themeId
  const choose = (id) => {
    setOpen(false)
    setShown(null)
    if (id === current) return
    setPicked(id)
    fadeThemeChange(() => selectTheme(id, { home: true }))
  }
  const openList = (byKeys) => { setAt(current); setShown(byKeys ? current : null); setOpen(true) }
  const closeList = () => { setOpen(false); setShown(null) }
  // How far the pill has been dragged from its corner, and the drag under way.
  const moved = useRef({ x: 0, y: 0 })
  const drag = useRef(null)
  const [held, setHeld] = useState(false)

  // Put the pill where it was dragged to, never past an edge of the page. The
  // way out is still off the right side, however far left the pill sits.
  const place = (x, y) => {
    const host = hostRef.current
    if (!host) return
    const box = host.getBoundingClientRect()
    const left = box.left - moved.current.x
    const top = box.top - moved.current.y
    const nx = Math.min(window.innerWidth - box.width - left, Math.max(-left, x))
    const ny = Math.min(window.innerHeight - box.height - top, Math.max(-top, y))
    moved.current = { x: Math.min(nx, 0), y: Math.max(ny, 0) }
    host.style.translate = `${moved.current.x}px ${moved.current.y}px`
    host.style.setProperty('--away', `${-moved.current.x}px`)
  }
  const onDown = (event) => {
    if (event.button !== 0 || !event.target.closest('.grip')) return
    drag.current = { id: event.pointerId, x: event.clientX - moved.current.x, y: event.clientY - moved.current.y }
    event.currentTarget.setPointerCapture(event.pointerId)
    setHeld(true)
    event.preventDefault()
  }
  const onUp = (event) => {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    setHeld(false)
  }
  const onMove = (event) => {
    if (drag.current?.id !== event.pointerId) return
    // A button let go where the page could not see it ends the drag here.
    if (!event.buttons) { onUp(event); return }
    place(event.clientX - drag.current.x, event.clientY - drag.current.y)
  }
  // A page made smaller keeps the pill on it.
  useEffect(() => {
    const fit = () => place(moved.current.x, moved.current.y)
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  // One host for the life of the page, with the pill's own styles inside it.
  useEffect(() => {
    const host = document.createElement('div')
    host.dataset.sonoraSwitch = ''
    const shadow = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = CSS
    shadow.append(style)
    // Beside the body rather than in it, and undoing whatever zoom the page's root carries: a theme
    // that zooms the page to fit (Hi-Fi, Severed) or scales the body instead (where text has a
    // floor) would otherwise draw the pill at its size, and the pill is the same in every theme.
    document.documentElement.append(host)
    const unzoom = () => {
      const z = parseFloat(document.documentElement.style.zoom) || 1
      host.style.zoom = z === 1 ? '' : String(1 / z)
    }
    unzoom()
    const watch = new MutationObserver(unzoom)
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
    hostRef.current = host
    setRoot(shadow)
    return () => { watch.disconnect(); hostRef.current = null; host.remove() }
  }, [])

  useEffect(() => {
    const onKey = (event) => {
      if (!isCommand(event) || event.altKey || keyOf(event) !== KEY) return
      // Ctrl+Y is redo where text is being typed, and stays so.
      const typing = event.target?.isContentEditable || ['INPUT', 'TEXTAREA'].includes(event.target?.tagName)
      if (typing) return
      event.preventDefault()
      event.stopPropagation()
      const up = shownNow.current.stage === 'in' || shownNow.current.stage === 'entering'
      // With Shift: the pill with its frame count. It comes in with one, takes one on if it is
      // already in without, and leaves when it is in with one.
      if (event.shiftKey) {
        if (event.repeat) return
        if (up && shownNow.current.fps) setStage('leaving')
        else { setFps(true); if (!up) setStage('entering') }
        return
      }
      // Alone: the pill as it always was, in without the count or out.
      if (!up) setFps(false)
      setStage(up ? 'leaving' : 'entering')
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  // The list's keys, while it holds the keyboard. They are taken at the window, ahead of the
  // theme's own shortcuts: a theme sees a key from in here as coming from the pill's host and not
  // from a list, and would act on the arrows itself.
  const keys = useRef(null)
  keys.current = (event) => {
    const el = list.current
    if (!el || event.composedPath()[0] !== el || isCommand(event)) return
    const ids = themes.map((entry) => entry.id)
    const i = Math.max(0, ids.indexOf(open ? at ?? current : current))
    const go = (to) => {
      const id = ids[Math.min(ids.length - 1, Math.max(0, to))]
      if (id === undefined) return
      if (open) { setAt(id); setShown(id) } else choose(id)
    }
    const steps = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: ids.length - 1, PageDown: i + 8, PageUp: i - 8 }
    if (!open) Object.assign(steps, { ArrowRight: i + 1, ArrowLeft: i - 1 })
    if (event.altKey) {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      if (open) closeList(); else openList(true)
    } else if (event.key in steps) go(steps[event.key])
    else if (event.key === 'Enter' || event.key === ' ') { if (open) choose(at ?? current); else openList(true) }
    else if (event.key === 'Escape' && open) closeList()
    else if (event.key === 'Tab') { closeList(); return }
    else if (event.key.length === 1) {
      // A letter goes to the next theme that starts with it; letters typed quickly spell out more of a name.
      const letter = event.key.toLowerCase()
      const text = event.timeStamp - typed.current.when > 700 ? letter : typed.current.text + letter
      typed.current = { text, when: event.timeStamp }
      const from = text.length === 1 ? i + 1 : i
      const order = [...ids.slice(from), ...ids.slice(0, from)]
      const hit = order.find((id) => (themes.find((entry) => entry.id === id)?.name || '').toLowerCase().startsWith(text))
      // With the list shut, a number or a ? that is no part of a name is the theme's, for a shortcut of
      // its own. Where the theme has one, the keyboard goes back to the page for the keys that follow.
      if (!open && /^[0-9?]$/.test(letter) && !(hit && text.length > 1)) {
        typed.current = { text: '', when: 0 }
        setTimeout(() => { if (event.defaultPrevented) el.blur() })
        return
      }
      if (hit) go(ids.indexOf(hit))
    } else return
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  useEffect(() => {
    const onKey = (event) => keys.current(event)
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  // A press anywhere else shuts the list, and so does the pill leaving.
  useEffect(() => {
    if (!open) return undefined
    const down = (event) => { if (!event.composedPath().includes(pickRef.current)) closeList() }
    window.addEventListener('pointerdown', down, true)
    return () => window.removeEventListener('pointerdown', down, true)
  }, [open])
  useEffect(() => { if (stage !== 'in') closeList() }, [stage])

  // Every picture is fetched as the list drops, so a card has its picture when it comes out.
  useEffect(() => {
    if (!open) return
    for (const entry of themes) {
      const src = thumbnailFor(entry, appearance, systemDark)
      if (src) new Image().src = src
    }
  }, [open, themes, appearance, systemDark])

  // Where the list drops, measured once it is drawn and before it is seen.
  useLayoutEffect(() => {
    const name = list.current
    const box = dropRef.current
    if (!open || !name || !box) return
    const n = name.getBoundingClientRect()
    const below = window.innerHeight - n.bottom - 8 - EDGE
    const above = n.top - 8 - EDGE
    const wanted = menuRef.current?.scrollHeight ?? 0
    const up = below < Math.min(wanted, 240) && above > below
    const b = box.getBoundingClientRect()
    const left = b.left - drop.shift
    const shift = Math.round(Math.max(EDGE - left, Math.min(0, window.innerWidth - EDGE - (left + b.width))))
    const room = Math.max(120, Math.floor(up ? above : below))
    if (up !== drop.up || room !== drop.room || shift !== drop.shift) setDrop({ up, room, shift })
  }, [open, drop])

  // The lit line is kept in sight. The list alone is scrolled, never the page.
  useLayoutEffect(() => {
    const menu = menuRef.current
    const row = open && at ? menu?.querySelector(`[data-id="${window.CSS.escape(at)}"]`) : null
    if (!row) return
    if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop - 6
    else if (row.offsetTop + row.offsetHeight > menu.scrollTop + menu.clientHeight) menu.scrollTop = row.offsetTop + row.offsetHeight - menu.clientHeight + 6
  }, [open, at])

  // The card: to the left of the list where it fits, else to the right, else not shown; level with
  // its line, and moved up or down as far as it takes to be whole on the page.
  const info = open && shown ? themes.find((entry) => entry.id === shown) : null
  const shot = info ? thumbnailFor(info, appearance, systemDark) : ''
  const carded = Boolean(info && (shot || info.description))
  useLayoutEffect(() => {
    const box = dropRef.current
    const card = cardRef.current
    const row = carded ? menuRef.current?.querySelector(`[data-id="${window.CSS.escape(shown)}"]`) : null
    if (!box || !card || !row) { if (cardAt) setCardAt(null); return }
    const b = box.getBoundingClientRect()
    const r = row.getBoundingClientRect()
    const side = b.left - card.offsetWidth - CARD_GAP >= EDGE ? 'left' : window.innerWidth - b.right - card.offsetWidth - CARD_GAP >= EDGE ? 'right' : null
    const top = Math.min(Math.max(r.top, EDGE), Math.max(EDGE, window.innerHeight - card.offsetHeight - EDGE))
    const next = { id: shown, side, y: Math.round(top - b.top) }
    if (!cardAt || cardAt.id !== next.id || cardAt.side !== next.side || cardAt.y !== next.y) setCardAt(next)
  }, [carded, shown, shot, drop, scrolled]) // eslint-disable-line react-hooks/exhaustive-deps
  const placed = cardAt && cardAt.id === shown && cardAt.side ? cardAt : null

  // Drawn off the page first, so there is somewhere to slide in from; the list
  // takes the keyboard, and the arrow keys then step through the themes.
  useEffect(() => {
    if (stage === 'entering') {
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => {
        setStage('in')
        list.current?.focus({ preventScroll: true })
      }))
      return () => cancelAnimationFrame(frame)
    }
    if (stage === 'leaving') {
      const timer = setTimeout(() => setStage('out'), SLIDE_MS)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [stage])

  const close = () => { list.current?.blur(); setStage('leaving') }

  // The count runs only while it is shown, and is gone with the pill.
  useEffect(() => { if (stage === 'out') setFps(false) }, [stage])
  const counting = fps && stage !== 'out' && Boolean(root)
  useEffect(() => {
    if (!counting) return undefined
    return countFrames((rate) => { if (fpsRef.current) fpsRef.current.textContent = `${rate} fps` })
  }, [counting])

  return (
    <>
      {root && stage !== 'out' && createPortal(
        <div className="pill" role="toolbar" aria-label={t('common.theme')} data-in={stage === 'in' || undefined}
             data-held={held || undefined} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span className="grip" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
          <button type="button" className="about" aria-label={t('about.menu')} title={t('about.menu')} onClick={() => { if (!requestAbout()) setAbout(true) }}>
            <img src={icon} alt="" draggable="false" />
          </button>
          <div className="pick" ref={pickRef} data-open={open || undefined}>
            <div ref={list} className="picked" role="combobox" tabIndex={0} aria-label={t('common.theme')} aria-haspopup="listbox" aria-expanded={open}
                 aria-controls="sonora-theme-list" aria-activedescendant={open && at ? `sonora-theme-${at}` : undefined}
                 aria-describedby={placed ? 'sonora-theme-card' : undefined}
                 onClick={() => { if (open) closeList(); else openList(false) }} onBlur={closeList}>
              {themes.map((entry) => <span key={entry.id} aria-hidden={entry.id === current ? undefined : 'true'}>{entry.name}</span>)}
              {!themes.some((entry) => entry.id === current) && <span>{theme?.name}</span>}
            </div>
            {/* A press in the list must not take the keyboard from the name above it. */}
            {open && (
              <div className="drop" ref={dropRef} data-up={drop.up || undefined} onMouseDown={(event) => event.preventDefault()}
                   style={{ '--room': `${drop.room}px`, translate: drop.shift ? `${drop.shift}px 0` : undefined }}>
                <ul className="menu" ref={menuRef} id="sonora-theme-list" role="listbox" aria-label={t('common.theme')}
                    onScroll={() => setScrolled((n) => n + 1)} onPointerLeave={() => setShown(null)}>
                  {themes.map((entry) => {
                    // The line under a mouse is lit and its card comes out; a finger has no hovering to do.
                    // Only a pointer that has moved counts: when the keys scroll the list under one that
                    // is resting on it, the line that arrives there must not take the light from them.
                    const over = (event) => {
                      if (event.pointerType === 'touch' || (event.clientX === pointer.current.x && event.clientY === pointer.current.y)) return
                      pointer.current = { x: event.clientX, y: event.clientY }
                      if (shown !== entry.id) { setAt(entry.id); setShown(entry.id) }
                    }
                    return (
                      <li key={entry.id} id={`sonora-theme-${entry.id}`} data-id={entry.id} role="option" aria-selected={entry.id === current}
                          data-at={entry.id === at || undefined} onPointerMove={over} onClick={() => choose(entry.id)}>{entry.name}</li>
                    )
                  })}
                </ul>
                {carded && (
                  <div className="card" ref={cardRef} id="sonora-theme-card" data-side={placed?.side}
                       style={placed ? { top: placed.y } : { visibility: 'hidden' }}>
                    {shot && <img src={shot} alt="" width={320} height={200} draggable="false" />}
                    <div className="name">{info.name}</div>
                    {info.description && <p>{info.description}</p>}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="mode" role="radiogroup" aria-label={t('common.appearance')} data-at={appearance} data-off={!twoLooks || undefined}>
            {[
              ['light', 'common.appearanceLight', <svg key="i" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="2.6" fill="currentColor" /><path d="M7 .8v1.8M7 11.4v1.8M.8 7h1.8M11.4 7h1.8M2.6 2.6l1.3 1.3M10.1 10.1l1.3 1.3M2.6 11.4l1.3-1.3M10.1 3.9l1.3-1.3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>],
              ['system', 'common.appearanceSystem', <svg key="i" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="1.2" y="2" width="11.6" height="7.8" rx="1.3" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M5 12.4h4M7 9.8v2.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>],
              ['dark', 'common.appearanceDark', <svg key="i" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M11.9 8.6A5.3 5.3 0 0 1 5.4 2.1a5.3 5.3 0 1 0 6.5 6.5z" fill="currentColor" /></svg>],
            ].map(([value, label, glyph]) => (
              <button key={value} type="button" role="radio" aria-checked={appearance === value} disabled={!twoLooks}
                      aria-label={t(label)} title={t(label)}
                      onClick={() => { if (appearance !== value) fadeThemeChange(() => setAppearance(value)) }}>{glyph}</button>
            ))}
          </div>
          {fps && <span className="fps" ref={fpsRef} aria-hidden="true" />}
          <button type="button" className="close" aria-label={t('common.close')} title={t('common.close')} onClick={close}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9m0-9l-9 9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </button>
        </div>, root)}
      {about && <AboutSonora onClose={() => setAbout(false)} />}
    </>
  )
}
