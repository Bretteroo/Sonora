import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { onScreen } from './layout.js'
import { keySound } from './sound.js'

// The controller's own keyboard, for a screen with no keys under it: three rows of pale keys
// of 44 by 65 on a brushed gray ground of 241, darker keys for shift and backspace at the ends
// of the third row, and a dark bar of five keys in the button bar's place (back, the figures,
// the space, and the key that finishes). It types into whatever value it is handed; a keyboard
// on the desk types into the same value.
const LETTERS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const FIGURES = ['1234567890', '-/:;()&@"', ".,?!'#+"]
// More figures behind the shift key: what a share's path or a password may need.
const SIGNS = ['[]{}%^*=_\\', '|~<>$`@"', ".,?!'#+"]

function BackArrow() {
  return <svg viewBox="0 0 41 35" width="41" height="35" aria-hidden="true"><path d="M0 17.5 18 0v10.5h23v14H18V35z" fill="currentColor" /></svg>
}

// The keys and the bar under them. `done` is what the last key of the bar shows: a looking
// glass for a search, or a word.
function Keys({ onType, onErase, onBack, onDone, backLabel, doneLabel, doneText = '', spaceLabel, canDone = true }) {
  const [shift, setShift] = useState(false)
  const [figures, setFigures] = useState(false)
  const rows = figures ? (shift ? SIGNS : FIGURES) : LETTERS
  const type = (ch) => { keySound('key'); onType(shift && !figures ? ch.toUpperCase() : ch); if (!figures) setShift(false) }
  const key = (ch) => (
    <button key={ch} type="button" className="cr-kb-key" onPointerDown={(event) => event.preventDefault()} onClick={() => type(ch)}>
      {shift && !figures ? ch.toUpperCase() : ch}
    </button>
  )
  return (
    <div className="cr-kb" role="group" aria-label={spaceLabel}>
      <div className="cr-kb-keys">
        <div className="cr-kb-row">{[...rows[0]].map(key)}</div>
        <div className="cr-kb-row">{[...rows[1]].map(key)}</div>
        <div className="cr-kb-row">
          <button type="button" className="cr-kb-key cr-kb-wide" aria-pressed={shift} onPointerDown={(event) => event.preventDefault()} onClick={() => setShift((v) => !v)} aria-label="Shift">
            <svg viewBox="0 0 24 26" width="24" height="26" aria-hidden="true"><path d="M12 1 23 15h-6v10H7V15H1z" fill="currentColor" /></svg>
          </button>
          {[...rows[2]].map(key)}
          <button type="button" className="cr-kb-key cr-kb-wide cr-kb-back" onPointerDown={(event) => event.preventDefault()} onClick={() => { keySound('key'); onErase() }} aria-label="Backspace">
            <svg viewBox="0 0 30 22" width="30" height="22" aria-hidden="true"><path d="M1 11 12 1h4L7.5 11 16 21h-4z" fill="currentColor" /></svg>
          </button>
        </div>
      </div>
      <div className="cr-kb-bar">
        <button type="button" onClick={onBack} aria-label={backLabel}><BackArrow /></button>
        <button type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => { setFigures((v) => !v); setShift(false) }}>{figures ? 'ABC' : '.?123'}</button>
        <button type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => type(' ')}>{spaceLabel}</button>
        <span />
        <button type="button" onClick={onDone} disabled={!canDone} aria-label={doneLabel}>
          {doneText || <svg viewBox="0 0 34 35" width="30" height="31" aria-hidden="true"><circle cx="13" cy="13" r="9.5" fill="none" stroke="currentColor" strokeWidth="4" /><path d="M20 20 31 31" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /></svg>}
        </button>
      </div>
    </div>
  )
}

// Under a search: the keys alone, typing into the search's own field.
export default function Keyboard({ value, onChange, onBack, onDone, backLabel, doneLabel, spaceLabel }) {
  // A keyboard on the desk types here too.
  const latest = useRef({ value, onChange, onBack })
  latest.current = { value, onChange, onBack }
  useEffect(() => {
    const key = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const now = latest.current
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); now.onBack() }
      else if (event.key === 'Backspace') { event.preventDefault(); now.onChange(now.value.slice(0, -1)) }
      else if (event.key.length === 1) { event.preventDefault(); now.onChange(now.value + event.key) }
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [])
  return createPortal(
    <Keys onType={(ch) => onChange(value + ch)} onErase={() => onChange(value.slice(0, -1))} onBack={onBack} onDone={onDone}
          backLabel={backLabel} doneLabel={doneLabel} spaceLabel={spaceLabel} />,
    onScreen(),
  )
}

// A page to type on: one white field to each thing asked for (a name; or a path, a user name,
// and a password), what is wanted written in blue in the field until something is typed, and
// the keyboard under them. The last key of the bar finishes; the first goes back, and nothing
// is kept.
export function KeyboardPage({ fields, onDone, onBack, doneText = 'OK', backLabel = 'Back', spaceLabel = 'space', allowEmpty = false }) {
  const [values, setValues] = useState(() => fields.map((f) => f.initial || ''))
  const [at, setAt] = useState(0)
  const latest = useRef({ values, at })
  latest.current = { values, at }
  const set = (index, next) => setValues((prev) => prev.map((v, i) => (i === index ? next : v)))
  const type = (ch) => set(latest.current.at, latest.current.values[latest.current.at] + ch)
  const erase = () => set(latest.current.at, latest.current.values[latest.current.at].slice(0, -1))
  const ready = allowEmpty || Boolean(values[0].trim())
  const finish = () => { if (allowEmpty || latest.current.values[0].trim()) onDone(latest.current.values.map((v) => v.trim())) }
  // A keyboard on the desk types here too.
  useEffect(() => {
    const key = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onBack() }
      else if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); finish() }
      else if (event.key === 'Backspace') { event.preventDefault(); erase() }
      else if (event.key === 'Tab') { event.preventDefault(); setAt((i) => (i + 1) % fields.length) }
      else if (event.key.length === 1) { event.preventDefault(); type(event.key) }
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="cr-kbpage" role="dialog" aria-modal="true" aria-label={fields[0]?.prompt || ''}>
      {fields.map((field, index) => {
        const value = values[index]
        const shown = field.secret ? '•'.repeat(value.length) : value
        return (
          <div key={field.prompt} className="cr-kbfield" data-active={at === index || undefined} style={{ top: 58 + index * 90 }}
               role="textbox" aria-label={field.prompt} tabIndex={0} onClick={() => setAt(index)}>
            {value ? <span className="cr-kbfield-text">{shown}{at === index && <i className="cr-kbfield-caret" aria-hidden="true" />}</span>
              : <span className="cr-kbfield-hint">{at === index && <i className="cr-kbfield-caret" aria-hidden="true" />}{field.prompt}</span>}
            {value && <button type="button" className="cr-kbfield-clear" aria-label={field.prompt} onClick={(event) => { event.stopPropagation(); setAt(index); set(index, '') }}>
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M1 1 11 11M11 1 1 11" stroke="currentColor" strokeWidth="2.4" /></svg>
            </button>}
          </div>
        )
      })}
      <Keys onType={type} onErase={erase} onBack={onBack} onDone={finish} canDone={ready}
            backLabel={backLabel} doneLabel={doneText} doneText={doneText} spaceLabel={spaceLabel} />
    </div>,
    onScreen(),
  )
}
