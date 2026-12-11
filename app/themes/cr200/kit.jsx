import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { useHeld } from '../../frontend/src/lib/useHeld.js'
import { rectOf, viewW, viewH, onScreen } from './layout.js'
import { KeyboardPage } from './Keyboard.jsx'
import * as G from './glyphs.jsx'

// CR200's kit: what the controller's screen is made of. Glossy blue buttons, round
// boxes that are ticked or not, sliders with a ring for a knob, menus that slide up
// from the soft buttons, windows that take the screen, questions on a pale slip, and
// a slip for messages. Nothing here knows about Sonos; the screens compose these.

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
      close.current(event)
      swallowNextClick()
    }
    const key = (event) => { if (event.key === 'Escape') { event.stopPropagation(); close.current() } }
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
// handed to the stylesheet as --cr-src, which the sheet does not use at present.
export function SvcImg({ src, className = '' }) {
  return (
    <span className="cr-svcimg" style={{ '--cr-src': `url("${String(src).replace(/["\\\n]/g, encodeURIComponent)}")` }}>
      <img src={src} alt="" className={className || undefined} />
    </span>
  )
}

// A glossy button. `line` is the standard blue, `solid` the brighter blue of the main action,
// and `text` bare words in sky blue.
export function Btn({ children, variant = 'line', size = 'm', icon = null, trailing = null, className = '', type = 'button', selected = null, ...rest }) {
  return (
    <button type={type} className={cx('cr-btn', `cr-btn-${variant}`, `cr-btn-${size}`, className)}
            aria-pressed={selected === null ? undefined : Boolean(selected)} {...rest}>
      {icon && <span className="cr-btn-icon" aria-hidden="true">{icon}</span>}
      {children != null && children !== '' && <span className="cr-btn-label">{children}</span>}
      {trailing && <span className="cr-btn-icon" aria-hidden="true">{trailing}</span>}
    </button>
  )
}

// A glyph alone, as a button.
export function IconBtn({ label, children, selected = null, badge = null, className = '', size = 'm', ...rest }) {
  return (
    <button type="button" className={cx('cr-ibtn', `cr-ibtn-${size}`, className)} aria-label={label} data-tip={label || undefined}
            aria-pressed={selected === null ? undefined : Boolean(selected)} {...rest}>
      {children}
      {badge != null && badge !== 0 && <span className="cr-badge">{badge > 999 ? '999+' : badge}</span>}
    </button>
  )
}

// A switch, drawn as a round box that is ticked or empty.
// A choice comes up as a pale box in the middle of the screen: what is being chosen across its
// head, and a wide key for each answer, the one in force marked with a dot.
export function ChoiceBox({ title, options, value, onPick, onClose }) {
  return (
    <Window kind="dialog" title={title} onClose={onClose} className="cr-choice">
      <WindowBar title={title} onClose={onClose} />
      <div className="cr-choice-list" role="menu">
        {options.map((o) => (
          <button key={o.value} type="button" role="menuitemradio" aria-checked={o.value === value} disabled={o.disabled}
                  data-autofocus={o.value === value ? '' : undefined} onClick={() => onPick(o.value)}>
            <span>{o.label}</span>
            {o.value === value && <i className="cr-choice-dot" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </Window>
  )
}

// A setting is a row of the list: its name, and what it is set to in brackets after it. A
// touch brings up the choices.
export function SetRow({ label, shown, disabled, options, value, onPick, className = '', ...rest }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={cx('cr-setrow', className)} disabled={disabled} aria-haspopup="menu" aria-expanded={open} {...rest} onClick={() => setOpen(true)}>
        <span className="cr-setrow-text">{label ? `${label} (${shown})` : shown}</span>
      </button>
      {open && <ChoiceBox title={label || shown} options={options} value={value} onClose={() => setOpen(false)}
                          onPick={(next) => { setOpen(false); if (next !== value) onPick(next) }} />}
    </>
  )
}

// A round box to tick a row with.
export function Tick({ checked, onChange, label }) {
  return (
    <label className="cr-tick" title={label}>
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
    <div className={cx('cr-bar', className)} data-disabled={disabled || undefined} data-dragging={dragging || undefined} data-center={center || undefined}
         style={{ '--cr-pct': pct }}>
      <span className="cr-bar-track" aria-hidden="true"><span className="cr-bar-fill" /><span className="cr-bar-head" /></span>
      {showValue && <output className="cr-bar-value" aria-hidden="true">{text}</output>}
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
    <label className={cx('cr-field', className)} data-disabled={disabled || undefined}>
      {label && <span className="cr-field-label">{label}</span>}
      <span className="cr-field-box">
        {leading && <span className="cr-field-lead" aria-hidden="true">{leading}</span>}
        <input type={type} value={value} placeholder={placeholder} autoFocus={autoFocus} data-autofocus={autoFocus || undefined}
               autoComplete={autoComplete} disabled={disabled} name={name || undefined}
               onFocus={(event) => { if (autoFocus) event.target.select?.() }}
               onChange={(event) => onChange(event.target.value)}
               onKeyDown={(event) => { if (event.key === 'Enter' && onEnter) onEnter() }} />
        {trailing && <span className="cr-field-trail">{trailing}</span>}
      </span>
    </label>
  )
}

// --- menus -------------------------------------------------------------------------

// A menu. The place worked out here (at a point, or against an anchor) is a fallback: the
// stylesheet pins every menu across the screen above the soft buttons, where it slides up.
export function Menu({ x, y, anchor = null, align = 'left', onClose, children, title = '', width = 0, kind = '' }) {
  const ref = useRef(null)
  const [pos, setPos] = useState({ left: x || 0, top: y || 0, ready: false })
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
    <div className="cr-menu cr-screenlike" ref={ref} role="menu" data-kind={kind || undefined} data-ready={pos.ready || undefined} onKeyDown={onKeyDown}
         style={{ left: pos.left, top: pos.top, minWidth: width || undefined }} onContextMenu={(event) => event.preventDefault()}>
      {title && <p className="cr-menu-title">{title}</p>}
      {children}
    </div>,
    onScreen(),
  )
}

export function MenuItem({ children, onSelect, disabled = false, icon = null, checked = null, danger = false, note = '', trailing = null, place = '' }) {
  return (
    <button type="button" role={checked === null ? 'menuitem' : 'menuitemradio'} className="cr-menu-item"
            aria-checked={checked === null ? undefined : checked} disabled={disabled} data-danger={danger || undefined} data-place={place || undefined} title={note || undefined}
            onClick={(event) => { event.stopPropagation(); onSelect?.() }}>
      <span className="cr-menu-mark" aria-hidden="true">{checked ? <G.Check size={12} /> : icon}</span>
      <span className="cr-menu-label">{children}</span>
      {trailing && <span className="cr-menu-trail">{trailing}</span>}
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
    <SetRow label={rowLabel || label} shown={text(current?.label) ?? ''} disabled={disabled} options={options} value={current?.value} className={cx('cr-select', className)} {...rest}
            onPick={(next) => onChange?.({ target: { value: next } })} />
  )
}

// --- windows -------------------------------------------------------------------------

// A window over the controller's screen. `dialog` asks one thing, on a pale slip in the
// middle; `panel` holds a page of its own (a room's sound, Info & Options) and `full` an
// editor (the alarm editor, adding a service), and both take the whole screen under the
// status bar. Closing waits 80 ms for the layer to fade. Escape and a press on the dim area
// around a dialog close it, and focus goes in and comes back.
const WindowExit = React.createContext(null)
export function Window({ kind = 'dialog', title = '', onClose, children, className = '', nav = null, navStyle = 'normal' }) {
  const { t } = useI18n()
  const ref = useRef(null)
  const [exiting, setExiting] = useState(false)
  const leaving = useRef(false)
  const exit = useCallback((then) => {
    if (leaving.current) return
    leaving.current = true
    setExiting(true)
    setTimeout(() => (then || onClose)?.(), 80)
  }, [onClose])
  const exitRef = useRef(exit)
  exitRef.current = exit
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
    <div className={cx('cr-layer', `cr-layer-${kind}`)} role="presentation" data-exiting={exiting || undefined}
         onPointerDown={(event) => { if (event.target === event.currentTarget) exit() }}>
      <div className={cx('cr-window', 'cr-screenlike', `cr-window-${kind}`, className)} role="dialog" aria-modal="true" aria-label={title || undefined} ref={ref} tabIndex={-1}>
        <WindowExit.Provider value={exit}>{children}</WindowExit.Provider>
        {/* A page that fills the screen keeps the button bar under it: Back steps out of the page
            (or back within it, where the page has somewhere to go back to), and a page may name
            keys of its own. The bar is gray, or charcoal under a page of settings. */}
        {kind === 'panel' && (
          <footer className="cr-window-nav" data-style={navStyle}>
            {(nav || [{ pos: 'l', back: true }]).filter(Boolean).map((b) => (
              <button key={b.pos} type="button" className="cr-nav" data-pos={b.pos} disabled={b.disabled || undefined} aria-label={b.back ? t('common.back') : b.text}
                      onClick={b.onPress || (() => { const inner = ref.current?.querySelector('.cr-window-back'); if (inner) inner.click(); else exit() })}>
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
    <header className="cr-window-bar">
      {back && <IconBtn label={t('common.back')} onClick={back} className="cr-window-back"><G.Back size={12} /></IconBtn>}
      <div className="cr-window-titles">
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {children}
      {onClose && <IconBtn label={t('common.close')} onClick={() => (exit ? exit(onClose) : onClose())} className="cr-window-close"><G.Close size={12} /></IconBtn>}
    </header>
  )
}

function ExitBtn({ onClose, children }) {
  const exit = React.useContext(WindowExit)
  return <Btn variant="line" onClick={() => (exit ? exit(onClose) : onClose?.())}>{children}</Btn>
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
                    backLabel={t('common.back')} spaceLabel={t('cr.space')} onBack={onClose}
                    onDone={([typed]) => { if (typed && (input.allowSame || typed !== (input.initial || ''))) onConfirm(typed); else onClose() }} />
    )
  }
  return (
    <Window kind="dialog" title={title} onClose={onClose} className="cr-confirm">
      <WindowBar title={title} onClose={onClose} />
      <div className="cr-window-body">
        {icon && <span className="cr-confirm-icon" aria-hidden="true">{icon}</span>}
        {body && <p>{body}</p>}
        {input && <Field label={input.label || title} value={value} autoFocus placeholder={input.placeholder || ''} onChange={setValue} onEnter={submit} />}
        {children}
      </div>
      <footer className="cr-window-actions">
        {cancelable && <ExitBtn onClose={onClose}>{cancelLabel || t('common.cancel')}</ExitBtn>}
        <Btn variant="solid" data-danger={danger || undefined} disabled={!ok || disabled} onClick={submit}>{action}</Btn>
      </footer>
    </Window>
  )
}

// --- lists and states ------------------------------------------------------------------

export function Row({ lead = null, title, sub = '', over = '', trail = null, onClick, selected = false, disabled = false, className = '', ...rest }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} className={cx('cr-li', onClick && 'cr-li-action', className)} onClick={onClick}
         data-selected={selected || undefined} disabled={onClick ? disabled : undefined} aria-disabled={!onClick && disabled ? true : undefined} {...rest}>
      {lead && <span className="cr-li-lead">{lead}</span>}
      <span className="cr-li-text">
        {over && <span className="cr-li-over">{over}</span>}
        <span className="cr-li-title">{title}</span>
        {sub && <span className="cr-li-sub">{sub}</span>}
      </span>
      {trail && <span className="cr-li-trail">{trail}</span>}
    </Tag>
  )
}

// Something under way: a turning ring and its words. The stylesheet draws the ring on the
// outer span and hides the eight marks inside it.
export function Busy({ label = '', inline = false }) {
  return (
    <div className={cx('cr-busy', inline && 'cr-busy-inline')} role="status" aria-label={label || undefined}>
      <span className="cr-busy-blocks" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></span>
      {label && <span className="cr-busy-label">{label}</span>}
    </div>
  )
}

// The messages: what just happened, and the notices the system raised, newest last, each on a
// pale slip over the body. One that can be dismissed goes at a press anywhere on it, or on its
// button.
export function Ticker({ items, onDismiss }) {
  const { t } = useI18n()
  return (
    <div className="cr-ticker" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className="cr-ticker-line" data-kind={item.kind || undefined} role="status" data-dismissible={item.dismissible || undefined}
             data-leaving={item.leaving || undefined} aria-hidden={item.leaving || undefined}
             title={item.dismissible ? t('common.dismiss') : undefined} onClick={item.dismissible ? () => onDismiss(item) : undefined}>
          <span className="cr-ticker-sign" aria-hidden="true">*</span>
          <span className="cr-ticker-text">
            {item.title && <strong>{item.title}</strong>}
            <span>{item.text}</span>
          </span>
          {item.dismissible && <IconBtn size="s" label={t('common.dismiss')} onClick={(event) => { event.stopPropagation(); onDismiss(item) }}><G.Close size={14} /></IconBtn>}
        </div>
      ))}
    </div>
  )
}
