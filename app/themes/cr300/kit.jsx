import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { useHeld } from '../../frontend/src/lib/useHeld.js'
import { rectOf, viewW, viewH, onScreen } from './layout.js'
import { useFocus, redraw } from './focus.js'
import { KeyboardPage } from './Keyboard.jsx'
import * as G from './glyphs.jsx'
import { crossfade, fading } from './fade.js'

// CR300's kit: what the controller's screen is made of. Rows for the lens, keys, boxes that
// are ticked or not, sliders, menus and windows that take the screen (their name at the left,
// what they hold on the lens at the right), questions, and a slip for messages. Nothing here
// knows about Sonos; the screens compose these.

export function cx(...parts) { return parts.filter(Boolean).join(' ') }

export { onScreen }

// Escape and a press outside close whatever `ref` wraps. The listeners stay put for as long as it
// is open and call whatever `onClose` is current: put back each time the caller drew a new one,
// they could be taken off in the middle of the very Escape that was to close it (another Escape
// listener can answer first and redraw the screen, and Chrome and Safari draw it before the next
// listener runs), and a listener put on mid-event never hears that event.
// A touch that puts a panel away does not also work the button under it: on
// the controller a key pressed with a box up only closes the box. The press
// itself is still handed on, so a panel's own opener can tell its button from
// the rest of the screen; it is the touch's click that is dropped. The
// listener stands outside the panel's own lifetime, since the panel is gone by
// the time the click arrives.
let swallowing = null
function swallowNextClick() {
  const drop = (event) => { event.stopPropagation(); event.preventDefault() }
  document.addEventListener('click', drop, { capture: true, once: true })
  clearTimeout(swallowing)
  swallowing = setTimeout(() => document.removeEventListener('click', drop, { capture: true }), 400)
}

function useDismiss(ref, onClose, enabled = true) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!enabled) return undefined
    const down = (event) => {
      if (!ref.current || ref.current.contains(event.target)) return
      // The case's own dial and keys work the menu (the dial walks it, Back closes it): a hand
      // taking hold of the dial to turn it closed the menu as if it had been pressed away.
      const on = event.target instanceof Element ? event.target : null
      if (on?.closest('.c3-device') && !on.closest('.c3-oled')) return
      crossfade({ back: true })
      close.current(event)
      swallowNextClick()
    }
    const key = (event) => { if (event.key === 'Escape') { event.stopPropagation(); crossfade({ back: true }); close.current() } }
    const id = setTimeout(() => {
      document.addEventListener('pointerdown', down)
      document.addEventListener('keydown', key)
    }, 0)
    return () => {
      clearTimeout(id)
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
    }
  }, [ref, enabled])
}

const LIVE_MS = 90
function useLive(value, onCommit) {
  const [local, setLocal] = useState(value)
  const [dragging, setDragging] = useState(false)
  const sent = useRef({ at: 0, value, timer: null })
  useEffect(() => { if (!dragging) setLocal(value) }, [value, dragging])
  useEffect(() => () => clearTimeout(sent.current.timer), [])
  const send = (next) => {
    clearTimeout(sent.current.timer)
    sent.current = { at: Date.now(), value: next, timer: null }
    onCommit(next)
  }
  const live = (next) => {
    const since = Date.now() - sent.current.at
    if (since >= LIVE_MS) { send(next); return }
    clearTimeout(sent.current.timer)
    sent.current.timer = setTimeout(() => send(next), LIVE_MS - since)
  }
  const [held, setHeld] = useHeld(value)
  const finish = () => { if (!dragging) return; setDragging(false); setHeld(local); if (local !== sent.current.value) send(local) }
  const change = (next) => { setDragging(true); setLocal(next); live(next) }
  return { shown: dragging ? local : (held ?? value), change, finish, dragging }
}

function percent(value, min, max) {
  return Math.max(0, Math.min(100, (((value ?? min) - min) / (max - min)) * 100))
}

// --- the screen ----------------------------------------------------------------------

// A music service's logo, shown in its own colors and fitted to its box. Its address is also
// handed to the stylesheet as --c3-src, which the sheet does not use at present.
export function SvcImg({ src, className = '' }) {
  return (
    <span className="c3-svcimg" style={{ '--c3-src': `url("${String(src).replace(/["\\\n]/g, encodeURIComponent)}")` }}>
      <img src={src} alt="" className={className || undefined} />
    </span>
  )
}

// A key drawn on the screen: a capsule. `line` is outlined, `solid` is filled white for the
// main action, and `text` is bare words in the screen's color.
export function Btn({ children, variant = 'line', size = 'm', icon = null, trailing = null, className = '', type = 'button', selected = null, ...rest }) {
  return (
    <button type={type} className={cx('c3-btn', `c3-btn-${variant}`, `c3-btn-${size}`, className)}
            aria-pressed={selected === null ? undefined : Boolean(selected)} {...rest}>
      {icon && <span className="c3-btn-icon" aria-hidden="true">{icon}</span>}
      {children != null && children !== '' && <span className="c3-btn-label">{children}</span>}
      {trailing && <span className="c3-btn-icon" aria-hidden="true">{trailing}</span>}
    </button>
  )
}

// A glyph alone, as a button.
export function IconBtn({ label, children, selected = null, badge = null, className = '', size = 'm', ...rest }) {
  return (
    <button type="button" className={cx('c3-ibtn', `c3-ibtn-${size}`, className)} aria-label={label} data-tip={label || undefined}
            aria-pressed={selected === null ? undefined : Boolean(selected)} {...rest}>
      {children}
      {badge != null && badge !== 0 && <span className="c3-badge">{badge > 999 ? '999+' : badge}</span>}
    </button>
  )
}

// A switch, drawn as a round box that is ticked or empty.
// A choice takes the screen: what is being chosen at the left, and a row of the lens for each
// answer, the one in force marked with a dot.
// `say`: what the setting does, kept at the left whichever answer the wheel is on. `fromRow`: the
// choices are for the row whose press brought them up (a song's, a favorite's), and what that row
// had at the left, its picture and who it is by, stays there (index.jsx's Preview).
export function ChoiceBox({ title, options, value, onPick, onClose, detail = null, say = '', fromRow = false }) {
  // What the wheel is on, for a choice that has something to show for each answer (`detail`,
  // drawn at the left under what is being chosen: a theme's picture and what it says of itself).
  const { el } = useFocus()
  const on = detail ? (el?.closest?.('.c3-choice-list > button')?.getAttribute('data-value') ?? value) : null
  return (
    <Window kind="dialog" title={title} onClose={onClose} className="c3-choice">
      <WindowBar title={title} onClose={onClose} />
      {detail && <div className="c3-choice-detail" aria-hidden="true">{detail(on)}</div>}
      <div className="c3-choice-list c3-lens" role="menu" data-c3-from={fromRow ? '' : undefined}>
        {options.map((o) => (
          <button key={o.value} type="button" role="menuitemradio" aria-checked={o.value === value} disabled={o.disabled} data-value={o.value} data-c3-say={say || undefined}
                  data-autofocus={o.value === value ? '' : undefined} onClick={() => onPick(o.value)}>
            <span>{o.label}</span>
            {o.value === value && <i className="c3-choice-dot" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </Window>
  )
}

// A setting is a row of the list: its name, and what it is set to at the row's far end. A
// press brings up the choices. `say`: what it does, at the left on its row and on its choices.
export function SetRow({ label, shown, disabled, options, value, onPick, className = '', detail = null, say = '', ...rest }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={cx('c3-setrow', className)} disabled={disabled} aria-haspopup="menu" aria-expanded={open} data-c3-say={say || undefined} {...rest} onClick={() => setOpen(true)}>
        <span className="c3-setrow-text">{label || shown}</span>
        {label && <span className="c3-row-trail">{shown}</span>}
      </button>
      {open && <ChoiceBox title={label || shown} options={options} value={value} detail={detail} say={say} onClose={() => setOpen(false)}
                          onPick={(next) => { setOpen(false); if (next !== value) onPick(next) }} />}
    </>
  )
}

// A setting that is on or off: a row saying which, and a press turns it about. No list of the
// two answers comes up for it.
// `say`: what the setting does, and `picture`: a picture of it, both at the left while the row is
// on the line (index.jsx's Preview); the picture is never drawn in the row itself.
export function Toggle({ label, on, onChange, disabled = false, className = '', picture = null, say = '' }) {
  const { t } = useI18n()
  return (
    <button type="button" className={cx('c3-lens-row c3-toggle', className)} aria-pressed={Boolean(on)} disabled={disabled} data-c3-say={say || undefined} onClick={() => onChange(!on)}>
      <span className="c3-row-text"><span className="c3-row-title">{label}</span></span>
      <span className="c3-row-trail">{t(on ? 'win.alarm.on' : 'win.alarm.off')}</span>
      {picture && <span className="c3-row-picture" data-c3-picture hidden>{picture}</span>}
    </button>
  )
}

// A round box to tick a row with.
export function Tick({ checked, onChange, label }) {
  return (
    <label className="c3-tick" title={label}>
      <input type="checkbox" checked={Boolean(checked)} onChange={onChange} aria-label={label} />
      <span aria-hidden="true" />
    </label>
  )
}

// A level as a slider: a thin track, lit as far as what is set, with a ring for a knob. A
// fine-stepped bar (the EQ glides in twentieths) still moves a whole step per key.
export function Bar({ value, onCommit, label, min = 0, max = 100, step = 1, disabled = false, format = null, wheelStep = null, showValue = true, className = '', center = false }) {
  const { shown, change, finish, dragging } = useLive(value, onCommit)
  const pct = percent(shown, min, max)
  const text = format ? format(shown) : Math.round(shown ?? min)
  return (
    <div className={cx('c3-bar', className)} data-disabled={disabled || undefined} data-dragging={dragging || undefined} data-center={center || undefined}
         style={{ '--c3-pct': pct }}>
      <span className="c3-bar-track" aria-hidden="true"><span className="c3-bar-fill" /><span className="c3-bar-head" /></span>
      {showValue && <output className="c3-bar-value" aria-hidden="true">{text}</output>}
      <input type="range" min={min} max={max} step={step} value={shown ?? min} aria-label={label} disabled={disabled} data-wheel-step={wheelStep || undefined}
             aria-valuetext={String(text)}
             onChange={(event) => change(Number(event.target.value))}
             onKeyDown={(event) => {
               if (step >= 1) return
               const by = { ArrowRight: 1, ArrowUp: 1, PageUp: 1, ArrowLeft: -1, ArrowDown: -1, PageDown: -1 }[event.key]
               if (by === undefined) return
               event.preventDefault()
               change(Math.max(min, Math.min(max, Math.round(shown ?? min) + by)))
             }}
             onPointerUp={finish} onKeyUp={finish} onBlur={finish} />
    </div>
  )
}

// A text field: its label above, the entry under it.
export function Field({ label, value, onChange, onEnter = null, type = 'text', placeholder = '', autoFocus = false, autoComplete = 'off', className = '', leading = null, trailing = null, disabled = false, name = '' }) {
  return (
    <label className={cx('c3-field', className)} data-disabled={disabled || undefined}>
      {label && <span className="c3-field-label">{label}</span>}
      <span className="c3-field-box">
        {leading && <span className="c3-field-lead" aria-hidden="true">{leading}</span>}
        <input type={type} value={value} placeholder={placeholder} autoFocus={autoFocus} data-autofocus={autoFocus || undefined}
               autoComplete={autoComplete} disabled={disabled} name={name || undefined}
               onFocus={(event) => { if (autoFocus) event.target.select?.() }}
               onChange={(event) => onChange(event.target.value)}
               onKeyDown={(event) => { if (event.key === 'Enter' && onEnter) onEnter() }} />
        {trailing && <span className="c3-field-trail">{trailing}</span>}
      </span>
    </label>
  )
}

// --- menus -------------------------------------------------------------------------

// A menu. The place worked out here (at a point, or against an anchor) is a fallback: the
// stylesheet gives every menu the whole screen, its name at the left and its items on the lens.
// `fromRow` as for a ChoiceBox.
export function Menu({ x, y, anchor = null, align = 'left', onClose, children, title = '', width = 0, kind = '', fromRow = false }) {
  const ref = useRef(null)
  const [pos, setPos] = useState({ left: x || 0, top: y || 0, ready: false })
  const [instant] = useState(followsAnother)
  useEffect(() => () => { coverGone = performance.now() }, [])
  useLayoutEffect(() => () => crossfade({ sure: true }), [])
  useDismiss(ref, onClose)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const rect = rectOf(el)
    let left = x ?? 0
    let top = y ?? 0
    if (anchor) {
      const a = rectOf(anchor)
      left = align === 'right' ? a.right - rect.width : a.left
      top = a.bottom + 2
      if (top + rect.height > viewH() - 8) top = Math.max(8, a.top - rect.height - 2)
    }
    left = Math.max(8, Math.min(left, viewW() - rect.width - 8))
    top = Math.max(8, Math.min(top, viewH() - rect.height - 8))
    setPos({ left, top, ready: true })
  }, [x, y, anchor, align])
  // The menu takes focus when it opens, on its checked item or its first; the arrow keys walk
  // its items and Escape hands focus back to what opened it.
  const items = () => [...(ref.current?.querySelectorAll('[role^="menuitem"]:not(:disabled)') || [])]
  useEffect(() => {
    if (!pos.ready) return
    const list = items()
    ;(list.find((el) => el.getAttribute('aria-checked') === 'true') || list[0])?.focus({ preventScroll: false })
  }, [pos.ready]) // eslint-disable-line react-hooks/exhaustive-deps
  const onKeyDown = (event) => {
    const list = items()
    const at = list.indexOf(document.activeElement)
    const go = (i) => { event.preventDefault(); list[(i + list.length) % list.length]?.focus() }
    if (event.key === 'ArrowDown') go(at + 1)
    else if (event.key === 'ArrowUp') go(at < 0 ? list.length - 1 : at - 1)
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(list.length - 1)
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose?.(); anchor?.focus?.() }
    else if (event.key === 'Tab') { onClose?.() }
  }
  return createPortal(
    <div className="c3-menu c3-screenlike" ref={ref} role="menu" data-kind={kind || undefined} data-instant={instant || undefined} data-ready={pos.ready || undefined} onKeyDown={onKeyDown}
         style={{ left: pos.left, top: pos.top, minWidth: width || undefined }} onContextMenu={(event) => event.preventDefault()}>
      <button type="button" hidden data-c3-back tabIndex={-1} onClick={() => onClose?.()} />
      {title && <p className="c3-menu-title">{title}</p>}
      <div className="c3-menu-list c3-lens" data-c3-from={fromRow ? '' : undefined}>{children}</div>
    </div>,
    onScreen(),
  )
}

export function MenuItem({ children, onSelect, disabled = false, icon = null, checked = null, danger = false, note = '', trailing = null, place = '' }) {
  return (
    <button type="button" role={checked === null ? 'menuitem' : 'menuitemradio'} className="c3-menu-item"
            aria-checked={checked === null ? undefined : checked} disabled={disabled} data-danger={danger || undefined} data-place={place || undefined} title={note || undefined}
            onClick={(event) => { event.stopPropagation(); onSelect?.() }}>
      <span className="c3-menu-mark" aria-hidden="true">{checked ? <G.Check size={12} /> : icon}</span>
      <span className="c3-menu-label">{children}</span>
      {trailing && <span className="c3-menu-trail">{trailing}</span>}
    </button>
  )
}

// A dropdown: the chosen value on a button, the choices in a menu. It takes <option>
// children and calls onChange with an event-like { target: { value } }, so it drops in where
// a <select> was.
export function Select({ value, onChange, disabled = false, children, label = '', rowLabel = '', className = '', ...rest }) {
  const options = React.Children.toArray(children).flatMap((child) => (child?.type === 'optgroup' ? React.Children.toArray(child.props.children) : [child]))
    .filter((child) => child && child.type === 'option')
    .map((child) => ({ value: String(child.props.value ?? ''), label: child.props.children, disabled: Boolean(child.props.disabled) }))
  const current = options.find((o) => o.value === String(value ?? '')) || options[0]
  const text = (node) => (Array.isArray(node) ? node.join('') : node)
  return (
    <SetRow label={rowLabel || label} shown={text(current?.label) ?? ''} disabled={disabled} options={options} value={current?.value} className={cx('c3-select', className)} {...rest}
            onPick={(next) => onChange?.({ target: { value: next } })} />
  )
}

// --- windows -------------------------------------------------------------------------

// A window over the controller's screen. `dialog` asks one thing; `panel` holds a page of its
// own (a room's sound, Info & Options) and `full` an editor (the alarm editor, adding a
// service). Each takes the whole screen under the status line, its name at the left and what
// it holds on the lens. Closing fades it from over what it leaves. Escape and the case's Back
// key close it, and focus goes in and comes back.
const WindowExit = React.createContext(null)
// A menu or a window that takes the place of another (Info & Options chosen from a menu) is
// there at once: faded in, it let the list under the two show through for a moment between them.
let coverGone = 0
const followsAnother = () => fading() || performance.now() - coverGone < 300
  || Boolean(document.querySelector('.c3-oled:not(.c3-ghost) .c3-menu'))

export function Window({ kind = 'dialog', title = '', onClose, children, className = '', nav = null, navStyle = 'normal' }) {
  const { t } = useI18n()
  const ref = useRef(null)
  const [instant] = useState(followsAnother)
  useEffect(() => () => { coverGone = performance.now() }, [])
  // Taken away, however it was closed (by Back, by a choice made in it, by whatever opened it
  // once its work was done), it fades from over what it leaves: the copy is made here, while
  // the window is still on the screen.
  useLayoutEffect(() => () => crossfade({ sure: true }), [])
  const leaving = useRef(false)
  // Closing is a page turned back: a copy of the window fades from over whatever it leaves
  // (fade.js), and the window itself is gone at once.
  const exit = useCallback((then) => {
    if (leaving.current) return
    leaving.current = true
    crossfade({ back: true })
    ;(then || onClose)?.()
  }, [onClose])
  const exitRef = useRef(exit)
  exitRef.current = exit
  // Still here after a render, it is showing whatever replaced what was left (React keeps one
  // window for two pages drawn in the same place), and that one can be left in its turn.
  useEffect(() => { leaving.current = false })
  useEffect(() => {
    const key = (event) => { if (event.key === 'Escape') { event.stopPropagation(); exitRef.current() } }
    document.addEventListener('keydown', key)
    const previous = document.activeElement
    const first = ref.current?.querySelector('[data-autofocus]')
    if (first) first.focus?.()
    else ref.current?.focus?.()
    return () => { document.removeEventListener('keydown', key); previous?.focus?.() }
  }, [])
  return createPortal(
    <div className={cx('c3-layer', `c3-layer-${kind}`)} role="presentation" data-instant={instant || undefined}
         onPointerDown={(event) => { if (event.target === event.currentTarget) exit() }}>
      <div className={cx('c3-window', 'c3-screenlike', `c3-window-${kind}`, className)} role="dialog" aria-modal="true" aria-label={title || undefined} ref={ref} tabIndex={-1}>
        {/* What the case's Back key presses: back within the page where it has somewhere to go
            back to, else out of it. */}
        <button type="button" hidden data-c3-back tabIndex={-1} onClick={() => { const inner = ref.current?.querySelector('.c3-window-back'); if (inner) inner.click(); else exit() }} />
        <WindowExit.Provider value={exit}>{children}</WindowExit.Provider>
        {/* A page's way back, kept here unseen for whatever asks for it by name: the case's Back
            key does the same thing. (A page's own actions are rows of its list, never keys at the
            left.) */}
        {kind === 'panel' && (
          <footer className="c3-window-nav" data-style={navStyle}>
            {(nav || [{ pos: 'l', back: true }]).filter(Boolean).map((b) => (
              <button key={b.pos} type="button" className="c3-nav c3-chip" data-pos={b.pos} hidden={b.back || undefined} disabled={b.disabled || undefined} aria-label={b.back ? t('common.back') : b.text}
                      onClick={b.onPress || (() => { const inner = ref.current?.querySelector('.c3-window-back'); if (inner) inner.click(); else exit() })}>
                {b.back ? <svg viewBox="0 0 41 35" width="41" height="35" aria-hidden="true"><path d="M0 17.5 18 0v10.5h23v14H18V35z" fill="currentColor" /></svg> : <span>{b.text}</span>}
              </button>
            ))}
          </footer>
        )}
      </div>
    </div>,
    onScreen(),
  )
}

// A window's title row: the way back, the title, its actions, and close.
export function WindowBar({ title, sub = '', onClose = null, back = null, children }) {
  const { t } = useI18n()
  const exit = React.useContext(WindowExit)
  return (
    <header className="c3-window-bar">
      {back && <button type="button" hidden tabIndex={-1} aria-label={t('common.back')} onClick={back} className="c3-window-back" />}
      <div className="c3-window-titles">
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {children}
      {onClose && <IconBtn label={t('common.close')} onClick={() => (exit ? exit(onClose) : onClose())} className="c3-window-close" data-c3-skip><G.Close size={14} /></IconBtn>}
    </header>
  )
}

function ExitRow({ onClose, children }) {
  const exit = React.useContext(WindowExit)
  return <button type="button" className="c3-lens-row" onClick={() => (exit ? exit(onClose) : onClose?.())}><span className="c3-row-text"><span className="c3-row-title">{children}</span></span></button>
}

// A dialog asking one thing, or asking for a name when `input` is set.
export function Confirm({ title, body, action, cancelLabel, onConfirm, onClose, danger = false, input = null, disabled = false, cancelable = true, icon = null, children }) {
  const { t } = useI18n()
  const [value, setValue] = useState(input?.initial || '')
  const ok = input ? value.trim() && (input.allowSame || value.trim() !== (input.initial || '')) : true
  const submit = () => { if (ok && !disabled) onConfirm(input ? value.trim() : undefined) }
  // A name is typed on the controller's own keyboard, on a page to itself.
  if (input) {
    return (
      <KeyboardPage fields={[{ prompt: input.prompt || body || input.label || title, initial: input.initial || '' }]} doneText={t('common.ok')}
                    backLabel={t('common.back')} spaceLabel={t('c3.space')} onBack={onClose}
                    onDone={([typed]) => { if (typed && (input.allowSame || typed !== (input.initial || ''))) onConfirm(typed); else onClose() }} />
    )
  }
  return (
    <Window kind="dialog" title={title} onClose={onClose} className={cx('c3-confirm', String(title || '').length > 44 && 'c3-confirm-long')}>
      <WindowBar title={title} onClose={onClose} />
      <div className="c3-window-say">
        {icon && <span className="c3-confirm-icon" aria-hidden="true">{icon}</span>}
        {body && <p>{body}</p>}
        {input && <Field label={input.label || title} value={value} autoFocus placeholder={input.placeholder || ''} onChange={setValue} onEnter={submit} />}
        {children}
      </div>
      <footer className="c3-window-actions c3-lens">
        <button type="button" className="c3-lens-row" data-autofocus="" data-danger={danger || undefined} disabled={!ok || disabled} onClick={submit}><span className="c3-row-text"><span className="c3-row-title">{action}</span></span></button>
        {cancelable && <ExitRow onClose={onClose}>{cancelLabel || t('common.cancel')}</ExitRow>}
      </footer>
    </Window>
  )
}

// --- lists and states ------------------------------------------------------------------

export function Row({ lead = null, title, sub = '', over = '', trail = null, onClick, selected = false, disabled = false, className = '', ...rest }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} className={cx('c3-li', onClick && 'c3-li-action', className)} onClick={onClick}
         data-selected={selected || undefined} disabled={onClick ? disabled : undefined} aria-disabled={!onClick && disabled ? true : undefined} {...rest}>
      {lead && <span className="c3-li-lead">{lead}</span>}
      <span className="c3-li-text">
        {over && <span className="c3-li-over">{over}</span>}
        <span className="c3-li-title">{title}</span>
        {sub && <span className="c3-li-sub">{sub}</span>}
      </span>
      {trail && <span className="c3-li-trail">{trail}</span>}
    </Tag>
  )
}

// Something under way: a turning ring and its words. The stylesheet draws the ring on the
// outer span and hides the eight marks inside it.
export function Busy({ label = '', inline = false }) {
  // What it waited for takes its place by the same fade a page turns with: the copy is made as
  // the ring goes, before the rows are drawn.
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    return () => { if (!inline && el?.closest('.c3-oled')) crossfade({ sure: true }) }
  }, [inline])
  return (
    <div className={cx('c3-busy', inline && 'c3-busy-inline')} role="status" aria-label={label || undefined} ref={ref}>
      <span className="c3-busy-blocks" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></span>
      {label && <span className="c3-busy-label">{label}</span>}
    </div>
  )
}

// The messages: what just happened, and the notices the system raised, one at a time, as a
// caption at the head of the lens: a word in small capitals in the screen's color saying what it
// is, the message under it in white, and a hairline of light under that. A message that goes by
// itself (`timed`) shows how long it has left by its hairline, which runs out from the right; one
// that can be dismissed goes at a press anywhere on it. The ring of light round the wheel
// flashes once as each arrives (index.jsx).
export function Ticker({ items, onDismiss }) {
  const { t } = useI18n()
  return (
    <div className="c3-ticker" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className="c3-ticker-line" data-kind={item.kind || undefined} role="status" data-dismissible={item.dismissible || undefined}
             data-leaving={item.leaving || undefined} aria-hidden={item.leaving || undefined}
             data-timed={item.timed || undefined}
             title={item.dismissible ? t('common.dismiss') : undefined} onClick={item.dismissible ? () => onDismiss(item) : undefined}>
          <span className="c3-ticker-sign" aria-hidden="true">*</span>
          <span className="c3-ticker-text">
            {item.title && <strong>{item.title}</strong>}
            <span>{item.text}</span>
          </span>
          {item.dismissible && <IconBtn size="s" label={t('common.dismiss')} onClick={(event) => { event.stopPropagation(); onDismiss(item) }}><G.Close size={14} /></IconBtn>}
        </div>
      ))}
    </div>
  )
}

// Rows that open under the row above them and close back into it: the rows below move down and
// up with them, round the drum. Rows put away cannot be stopped on while they go.
const SLIDE_MS = 240
export function Slide({ open, children }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(open)
  const first = useRef(true)
  if (open && !shown) setShown(true)
  useLayoutEffect(() => {
    const box = ref.current
    if (first.current) { first.current = false; return undefined }
    if (!box) return undefined
    const full = box.scrollHeight
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (still) {
      box.style.height = ''
      if (!open) setShown(false)
      redraw(box)
      return undefined
    }
    const from = open ? 0 : full
    const to = open ? full : 0
    const start = performance.now()
    let frame = 0
    const step = (now) => {
      const p = Math.min(1, (now - start) / SLIDE_MS)
      const e = 1 - (1 - p) ** 3
      box.style.height = `${(from + (to - from) * e).toFixed(2)}px`
      redraw(box)
      if (p < 1) { frame = requestAnimationFrame(step); return }
      // Closed, it stays cut off and unseen until it is gone: without its cut, the rows drawn
      // round the drum outside its place showed for a frame.
      if (!open) { box.style.height = '0px'; box.style.visibility = 'hidden'; setShown(false); return }
      box.style.height = ''
      box.style.clipPath = ''
      redraw(box)
    }
    // Cut off at its foot only while it moves: at rest its rows are drawn round the drum, which
    // carries them beyond their own places.
    box.style.clipPath = 'inset(0 -400px 0 -400px)'
    box.style.height = `${from}px`
    box.style.visibility = ''
    redraw(box)
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown) return null
  return <div ref={ref} className="c3-slide" data-c3-skip={!open || undefined}>{children}</div>
}
