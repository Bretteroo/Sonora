import { usePanelNavigation } from './panelNavigation.js'
import { useId, useRef } from 'react'
import { movePanelFocus, panelEntryHeaderRow, panelHeaderRows, panelRowAction, visiblePanelRows } from './StandardPanel.jsx'

const buttons = (scope) => [...(scope?.querySelectorAll('button:not(:disabled)') || [])]
const focus = (control) => control?.focus({ preventScroll: true })

export function usePanelListNavigation({
  header, list, viewport = () => list.current, rowSelector, rowKey,
  activeSelector, preferredRow,
  controls = buttons, rowControls = controls, preferredAction, memoryKey = '',
  playerPanel = false, onClose, firstRowUp, entryControl,
}) {
  const panel = useRef(null)
  const listId = useId()
  const memory = useRef(new Map())
  const remembered = () => memory.current.get(memoryKey)
  const rows = () => [...(viewport()?.querySelectorAll(rowSelector) || [])]
  const headerRows = () => panelHeaderRows(header.current, controls)
  const headerRow = () => panelEntryHeaderRow(headerRows())
  const rowAction = (row, action) => panelRowAction(rowControls(row), action, preferredAction)
  const preferred = (available) => available.find((row) => rowKey(row) === remembered()?.id) ||
    preferredRow?.(available) || (activeSelector && available.find((row) => row.querySelector(activeSelector)))
  const focusVisible = (action = remembered()?.action) => {
    const visible = visiblePanelRows(viewport(), rows())
    focus(rowAction(preferred(visible) || visible[Math.floor(visible.length / 2)], action) || headerRow()[0])
  }
  const focusEntry = ({ fallback = true, control } = {}) => {
    const available = rows()
    ;(control || rowAction(preferred(available) || available[0], remembered()?.action) ||
      (fallback ? headerRow()[0] : null))?.focus()
  }

  usePanelNavigation(panel, playerPanel ? {
    focusEntry: (opening) => opening ? focusEntry() : focusVisible(),
    back: onClose,
  } : null)

  const onFocus = (event) => {
    const target = event.target
    if (!panel.current.contains(target)) return
    const row = target.closest(rowSelector)
    if (!row) return
    const id = rowKey(row)
    const previous = remembered()
    memory.current.set(memoryKey, { id, action: target.name || (previous?.id === id ? previous.action : undefined) })
  }
  const onKeyDown = (event) => {
    const { target, key } = event
    if (!panel.current.contains(target) || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (key === 'Escape' || key === 'Backspace') {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) onClose()
      return
    }
    if (key === 'Enter' && event.repeat) { event.preventDefault(); return }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key) || target.closest('.tf-scrollbar')) return
    event.preventDefault()
    event.stopPropagation()
    const row = target.closest(rowSelector)
    const available = rows()
    const firstRow = row === available[0]
    if (firstRow && key === 'ArrowUp' && firstRowUp) {
      focus(firstRowUp())
      return
    }
    movePanelFocus({
      key, target, headerRows: headerRows(),
      thumb: panel.current.querySelector('.tf-scrollbar:not([inert]) .tf-scroll-thumb'),
      rowControls: row ? rowControls(row) : null, firstRow,
      moveRow: (delta) => rowAction(available[available.indexOf(row) + delta], target.name)?.focus(),
      enterList: () => focusEntry({ fallback: false, control: entryControl?.() }),
    })
  }
  return { panel, listId, rows, headerRows, headerRow, rowAction, remembered, onFocus, onKeyDown,
    focus, focusEntry, focusVisible, focusHeader: () => focus(headerRow()[0]) }
}
