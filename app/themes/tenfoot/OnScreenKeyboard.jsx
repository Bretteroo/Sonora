import React, { useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { Sheet } from './m3.jsx'

const letters = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const digits = ['123', '456', '789', '0']
const symbols = ['1234567890', '@#&%+*=!?', '.,:;_-()/']
const moreLetters = ['æœßøåðþ', 'çłđıŋĳ', 'šžčřňťď']
const accents = {
  a: 'aáàâãäåāăą', c: 'cçćč', d: 'dďđð', e: 'eéèêëēėęě', g: 'gğģ',
  i: 'iíìîïīįı', l: 'lłĺľ', n: 'nñńň', o: 'oóòôõöøōő', r: 'rŕř',
  s: 'sśšşșß', t: 'tťţțþ', u: 'uúùûüūůűų', y: 'yýÿ', z: 'zžźż',
}
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null
const chars = (text) => segmenter ? [...segmenter.segment(text)].map(({ segment }) => segment) : Array.from(text)

export default function OnScreenKeyboard({ label, value, onDone, onClose, masked = false, multiline = false, numeric = false, maxLength = -1 }) {
  const { t } = useI18n()
  const fieldId = React.useId()
  const [draft, setDraft] = useState(value)
  const [shift, setShift] = useState('off')
  const [layout, setLayout] = useState('letters')
  const [accent, setAccent] = useState(null)
  const [fieldFocused, setFieldFocused] = useState(false)
  const field = useRef(null)
  const keys = useRef(null)
  const preview = useRef(null)
  const marker = useRef(null)
  const lastKey = useRef(null)
  const nextKey = useRef(null)
  const [selection, setSelection] = useState({ start: numeric ? 0 : value.length, end: value.length })

  useLayoutEffect(() => {
    field.current.setSelectionRange(selection.start, selection.end)
    const view = preview.current
    const cursor = marker.current
    if (view && cursor) {
      if (cursor.offsetLeft < view.scrollLeft) view.scrollLeft = cursor.offsetLeft
      else if (cursor.offsetLeft > view.scrollLeft + view.clientWidth - 16) {
        view.scrollLeft = cursor.offsetLeft - view.clientWidth + 16
      }
    }
  }, [draft, selection, fieldFocused])

  useLayoutEffect(() => {
    if (!nextKey.current) return
    const buttons = [...keys.current.querySelectorAll('button')]
    const target = buttons.find((button) => button.dataset.key === nextKey.current) || buttons[0]
    nextKey.current = null
    target?.focus({ preventScroll: true })
  }, [accent, layout])

  const replace = (text, start = selection.start, end = selection.end) => {
    if (numeric) {
      text = text.replace(/\D/g, '')
      if (maxLength >= 0) text = text.slice(0, Math.max(0, maxLength - draft.length + end - start))
    }
    setDraft(draft.slice(0, start) + text + draft.slice(end))
    setSelection({ start: start + text.length, end: start + text.length })
  }
  const remove = (backwards) => {
    if (selection.start !== selection.end) { replace(''); return }
    const at = selection.start
    if (backwards && at > 0) replace('', at - chars(draft.slice(0, at)).at(-1).length, at)
    else if (!backwards && at < draft.length) replace('', at, at + chars(draft.slice(at))[0].length)
  }
  const moveCaret = (backwards) => {
    const { start, end } = selection
    const at = start !== end ? (backwards ? start : end)
      : backwards ? start - (chars(draft.slice(0, start)).at(-1)?.length || 0)
        : end + (chars(draft.slice(end))[0]?.length || 0)
    setSelection({ start: at, end: at })
  }

  const preceding = chars(draft.slice(0, selection.start)).at(-1)
  const variants = preceding && accents[preceding.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')]
  const closeAccent = () => { nextKey.current = 'accent'; setAccent(null) }
  const openAccent = () => {
    if (!variants || selection.start !== selection.end) return
    const upper = preceding !== preceding.toLowerCase()
    const options = [...new Set(chars(variants).map((letter) => upper ? (letter === 'ß' ? 'ẞ' : letter.toUpperCase()) : letter))]
    nextKey.current = 'accent-0'
    setAccent({ options, start: selection.start - preceding.length, end: selection.start })
  }
  const changeLayout = (next, key) => { nextKey.current = key; setLayout(next) }
  const action = (id, label, run, options = {}) => ({ id, label, run, ...options })
  const characterRows = (numeric ? digits : layout === 'letters' ? letters : layout === 'symbols' ? symbols : moreLetters)
    .map((row) => chars(row).map((letter) => {
      const shown = shift !== 'off' ? (letter === 'ß' ? 'ẞ' : letter.toUpperCase()) : letter
      return action('key-' + letter, shown, () => {
        replace(shown)
        if (shift === 'once' && layout !== 'symbols') setShift('off')
      })
    }))
  const rows = accent ? [
    accent.options.map((letter, i) => action('accent-' + i, letter, () => {
      replace(letter, accent.start, accent.end)
      closeAccent()
    })),
    [action('accent-back', t('common.back'), closeAccent)],
  ] : [
    ...characterRows,
    ...(numeric ? [] : [[
      action('shift', t(shift === 'locked' ? 'tf.oskCapsLock' : 'tf.oskShift'),
        () => setShift((current) => ({ off: 'once', once: 'locked', locked: 'off' })[current]),
        { pressed: shift !== 'off' }),
      action('symbols', layout === 'symbols' ? 'ABC' : '123?!', () => changeLayout(layout === 'symbols' ? 'letters' : 'symbols', 'symbols')),
      action('more', layout === 'more' ? 'ABC' : t('tf.oskMoreLetters'), () => changeLayout(layout === 'more' ? 'letters' : 'more', 'more')),
      action('accent', t('tf.oskAccent'), openAccent, { disabled: masked || !variants || selection.start !== selection.end }),
    ]]),
    [
      action('cancel', t('common.cancel'), onClose),
      ...(numeric ? [] : [
        action('caret-left', '←', () => moveCaret(true), { aria: t('tf.oskCaretLeft') }),
        action('caret-right', '→', () => moveCaret(false), { aria: t('tf.oskCaretRight') }),
        action('space', t('tf.oskSpace'), () => replace(' '), { wide: true }),
      ]),
      action('backspace', t('tf.oskBackspace'), () => remove(true), { compact: '⌫' }),
      action('delete', t('tf.oskDelete'), () => remove(false), { compact: '⌦' }),
      action('done', t('common.done'), () => onDone(draft), { done: true }),
    ],
  ]
  const focusKey = () => {
    const previous = lastKey.current
    if (previous?.isConnected && !previous.disabled) previous.focus({ preventScroll: true })
    else keys.current.querySelector('button:not(:disabled)')?.focus({ preventScroll: true })
  }
  const onKeyDown = (event) => {
    if (event.nativeEvent.isComposing) { event.stopPropagation(); return }
    const { key, target } = event
    const typing = target === field.current
    const consume = () => { event.preventDefault(); event.stopPropagation() }
    if (key === 'Escape') {
      consume()
      if (!event.repeat) (accent ? closeAccent : onClose)()
      return
    }
    if (key === 'Tab') {
      consume()
      if (typing) focusKey()
      else field.current.focus()
      return
    }
    if (typing) {
      if (key === 'ArrowDown' || (key === 'Enter' && (!multiline || event.ctrlKey))) {
        consume()
        if (key === 'ArrowDown') focusKey()
        else if (!event.repeat) {
          if (accent) closeAccent()
          else onDone(draft)
        }
      } else event.stopPropagation()
      return
    }
    if (key === 'Enter' && event.repeat) { consume(); return }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) {
      consume()
      const row = target.closest('[data-osk-row]')
      if (!row) return
      const buttons = (container) => [...container.querySelectorAll('button:not(:disabled)')]
      const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
      if (horizontal) {
        const choices = buttons(row)
        choices[choices.indexOf(target) + (key === 'ArrowLeft' ? -1 : 1)]?.focus()
        return
      }
      const adjacent = key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling
      if (!adjacent && key === 'ArrowUp') { field.current.focus(); return }
      if (!adjacent) return
      const center = (button) => {
        const rect = button.getBoundingClientRect()
        return rect.left + rect.width / 2
      }
      const x = center(target)
      buttons(adjacent).reduce((nearest, button) =>
        !nearest || Math.abs(center(button) - x) < Math.abs(center(nearest) - x) ? button : nearest, null)?.focus()
      return
    }
    if (key === 'Backspace' || key === 'Delete') {
      consume()
      if (accent) closeAccent()
      remove(key === 'Backspace')
    } else if ((!event.ctrlKey && !event.metaKey && !event.altKey || event.getModifierState('AltGraph')) && chars(key).length === 1) {
      consume()
      if (accent) closeAccent()
      if (!numeric || /^[0-9]$/.test(key)) replace(key)
    }
  }

  const Input = multiline ? 'textarea' : 'input'
  const visibleText = (text) => masked ? '•'.repeat(chars(text).length) : text
  return (
    <Sheet title={label} onClose={onClose} className={numeric ? "tf-osk tf-osk-numeric" : "tf-osk"}>
      <div className="tf-osk-content" onKeyDown={onKeyDown}>
        <label className="tf-osk-label" htmlFor={fieldId}>{label}</label>
        <div className="tf-osk-input-wrap" data-key-focus={!fieldFocused || undefined}>
          <Input id={fieldId} ref={field} type={multiline ? undefined : masked ? 'password' : 'text'} value={draft} inputMode={numeric ? "numeric" : undefined} onFocus={() => setFieldFocused(true)}
                 onBlur={() => setFieldFocused(false)} onSelect={(event) => {
                   const input = event.currentTarget
                   setSelection({ start: input.selectionStart, end: input.selectionEnd })
                 }} onChange={(event) => {
                   const input = event.currentTarget
                   const clean = (text) => {
                     if (!numeric) return text
                     const onlyDigits = text.replace(/\D/g, '')
                     return maxLength >= 0 ? onlyDigits.slice(0, maxLength) : onlyDigits
                   }
                   setDraft(clean(input.value))
                   setSelection({
                     start: clean(input.value.slice(0, input.selectionStart)).length,
                     end: clean(input.value.slice(0, input.selectionEnd)).length,
                   })
                   if (accent) setAccent(null)
                 }} />
          {!fieldFocused && <div className="tf-osk-preview" ref={preview} aria-hidden="true">
            {visibleText(draft.slice(0, selection.start))}<span ref={marker} className="tf-osk-caret" />
            <span className="tf-osk-selection">{visibleText(draft.slice(selection.start, selection.end))}</span>{visibleText(draft.slice(selection.end))}
          </div>}
        </div>
        <div className="tf-osk-keys" ref={keys}>
          {rows.map((row, i) => (
            <div className="tf-osk-row" data-osk-row key={i}>
              {row.map((button) => (
                <button type="button" className="tf-osk-key" key={button.id} data-key={button.id}
                        data-autofocus={button.done || undefined} data-wide={button.wide || undefined}
                        data-done={button.done || undefined} disabled={button.disabled} aria-pressed={button.pressed}
                        aria-label={button.aria || (button.compact ? button.label : undefined)}
                        onFocus={(event) => { lastKey.current = event.currentTarget }} onClick={button.run}>
                  {button.compact ? (
                    <>
                      <span className="tf-osk-key-full">{button.label}</span>
                      <span className="tf-osk-key-compact" aria-hidden="true">{button.compact}</span>
                    </>
                  ) : button.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Sheet>
  )
}
