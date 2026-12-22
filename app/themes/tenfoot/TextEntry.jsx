import React, { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import OnScreenKeyboard from './OnScreenKeyboard.jsx'
import { isManagedTextField } from './textEntry.js'

export default function TextEntry({ children, ...props }) {
  const { t } = useI18n()
  const [entry, setEntry] = useState(null)

  const inline = useRef(null)

  const openKeyboard = (target) => {
    target.focus({ preventScroll: true })
    setEntry({
      target,
      value: target.value,
      label: target.getAttribute('aria-label') || target.labels?.[0]?.textContent.trim() || target.placeholder || t('tf.textEntry'),
    })
  }
  const finishInline = (target) => {
    inline.current = null
    target.readOnly = true
    target.setAttribute('aria-haspopup', 'dialog')
    delete target.dataset.tenfootEditing
  }
  const startInline = (target) => {
    if (inline.current?.target === target) return
    if (inline.current) finishInline(inline.current.target)
    inline.current = { target, original: target.value }
    target.readOnly = false
    target.removeAttribute('aria-haspopup')
    target.dataset.tenfootEditing = ''
  }
  const startTouchEdit = (target) => {
    // Make the field editable within the tap so the browser can open its keyboard.
    startInline(target)
    target.focus()
  }
  const writeValue = (target, value) => {
    const prototype = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    // Use the native setter so controlled React fields receive the change.
    flushSync(() => {
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(target, value)
      target.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const onKeyDown = (event) => {
    const { target, key } = event
    if (entry || !isManagedTextField(target)) return
    const editing = inline.current?.target === target
    if (editing) {
      if (key === 'Tab') return
      if (!event.nativeEvent.isComposing && target.hasAttribute('data-tenfoot-vertical-exit') &&
          (key === 'ArrowUp' || key === 'ArrowDown') && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        finishInline(target)
        return
      }
      event.stopPropagation()
      if (event.nativeEvent.isComposing || (key !== 'Escape' && key !== 'Enter')) return
      if (key === 'Enter' && target instanceof HTMLTextAreaElement && !event.ctrlKey) return
      event.preventDefault()
      if (event.repeat) return
      const { original } = inline.current
      finishInline(target)
      if (key === 'Escape') writeValue(target, original)
      return
    }
    const altGraph = event.getModifierState('AltGraph')
    const typed = (!event.ctrlKey && !event.metaKey && !event.altKey || altGraph) && [...key].length === 1
    const erase = key === 'Backspace' && target.value.length > 0
    if (!target.hasAttribute('data-tenfoot-explicit-edit') &&
        (typed || erase || key === 'Process' || event.nativeEvent.isComposing)) {
      startInline(target)
      if (erase && target.selectionStart === 0 && target.selectionEnd === 0) {
        const end = target.value.length
        target.setSelectionRange(end, end)
      }
      event.stopPropagation()
    } else if (key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) openKeyboard(target)
    }
  }
  const commit = (text) => {
    const { target } = entry
    if (target.isConnected) {
      writeValue(target, target.maxLength >= 0 ? text.slice(0, target.maxLength) : text)
    }
    setEntry(null)
  }

  return (
    <div {...props} onKeyDownCapture={onKeyDown}
         onFocusCapture={(event) => {
           if (!isManagedTextField(event.target) || inline.current?.target === event.target) return
           event.target.readOnly = true
           event.target.setAttribute('aria-haspopup', 'dialog')
         }}
         onBlurCapture={(event) => {
           if (inline.current?.target === event.target) finishInline(event.target)
         }}
         onPointerUpCapture={(event) => {
           if (!entry && (event.pointerType === 'touch' || event.pointerType === 'pen') &&
               isManagedTextField(event.target)) startTouchEdit(event.target)
         }}
         onClickCapture={(event) => {
           if (entry || inline.current?.target === event.target || !isManagedTextField(event.target)) return
           const { pointerType, sourceCapabilities } = event.nativeEvent
           if (pointerType === 'touch' || pointerType === 'pen' || sourceCapabilities?.firesTouchEvents) {
             startTouchEdit(event.target)
             return
           }
           event.preventDefault()
           event.stopPropagation()
           openKeyboard(event.target)
         }}
         onPasteCapture={(event) => {
           if (!entry && inline.current?.target !== event.target && isManagedTextField(event.target) &&
               !event.target.hasAttribute('data-tenfoot-explicit-edit')) startInline(event.target)
         }}>
      {children}
      {entry && (
        <OnScreenKeyboard label={entry.label} value={entry.value}
                          masked={entry.target.type === 'password'} multiline={entry.target instanceof HTMLTextAreaElement}
                          numeric={entry.target.inputMode === 'numeric'} maxLength={entry.target.maxLength}
                          onDone={commit} onClose={() => setEntry(null)} />
      )}
    </div>
  )
}
