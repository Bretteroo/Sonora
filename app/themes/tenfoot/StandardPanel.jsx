import React, { useEffect, useState } from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import * as I from './icons.jsx'
import { cx, IconButton, Menu, MenuItem } from './m3.jsx'

export function StandardPanelTitle({ title, supporting, start, end, className, ref, ...props }) {
  return (
    <div {...props} ref={ref} className={cx('tf-standard-panel-title', className)}>
      {start && React.cloneElement(start, { 'data-panel-start': '' })}
      <div className="tf-standard-panel-heading">
        {typeof title === 'string' ? <h2>{title}</h2> : title}
        {supporting && <div className="tf-standard-panel-supporting">{supporting}</div>}
      </div>
      {end && React.cloneElement(end, { 'data-panel-end': '' })}
    </div>
  )
}

export function StandardSelectionBar({ count, open, onOpen, onClear, disabled }) {
  const { t } = useI18n()
  if (!count) return null
  return (
    <div className="tf-standard-selection-bar">
      <span role="status">{t('tf.selected', { count })}</span>
      <IconButton size="xs" variant="tonal" label={t('desk.browse.actions')} aria-haspopup="menu" aria-expanded={open}
                  data-selection-actions disabled={disabled} onClick={(event) => onOpen(event.currentTarget)}><I.More /></IconButton>
      <IconButton size="xs" label={t('desk.actions.unselectAll')} disabled={disabled} onClick={onClear}>
        <I.Close />
      </IconButton>
    </div>
  )
}

export function panelHeaderRows(header, controls) {
  return [
    controls(header.querySelector('.tf-standard-panel-title')),
    controls(header.querySelector('[data-panel-secondary]')),
  ]
}

export function panelEntryHeaderRow([top, bottom]) {
  return bottom.length ? bottom : top
}

export function closestPanelControl(target, controls) {
  const centre = (element) => {
    const { left, width } = element.getBoundingClientRect()
    return left + width / 2
  }
  const position = centre(target)
  return controls.reduce((best, control) =>
    Math.abs(centre(control) - position) < Math.abs(centre(best) - position) ? control : best, controls[0])
}

// The panels choose the destination row and its action. This function owns the
// circuit at the ends of the header and item rows.
export function movePanelFocus({ key, target, headerRows, rowControls, moveRow, enterList,
                                 thumb, alphabet, firstRow = false }) {
  const previous = key === 'ArrowLeft' || key === 'ArrowUp'
  const delta = previous ? -1 : 1
  const vertical = key === 'ArrowUp' || key === 'ArrowDown'
  const focus = (control) => control?.focus({ preventScroll: true })
  const adjacent = (controls) => controls[controls.indexOf(target) + delta]

  if (rowControls) {
    if (vertical) {
      if (previous && firstRow) focus(closestPanelControl(target, headerRows.findLast((row) => row.length) || []))
      else moveRow(delta)
      return
    }
    const header = panelEntryHeaderRow(headerRows)
    focus(adjacent(rowControls) || (previous ? header.at(-1) : thumb || alphabet || header[0]))
    return
  }

  const availableRows = headerRows.filter((row) => row.length)
  const index = availableRows.findIndex((row) => row.includes(target))
  if (index < 0) return
  const current = availableRows[index]
  if (vertical) {
    const next = availableRows[index + delta]
    if (next) focus(closestPanelControl(target, next))
    else if (!previous) enterList()
  } else {
    const next = adjacent(current) || (previous ? alphabet || thumb : null)
    if (next) focus(next)
    else enterList()
  }
}

export function panelRowAction(controls, action, preferred) {
  if (action === 'first') return controls[0]
  if (action === 'last') return controls.at(-1)
  return controls.find((control) => control.name === action) ||
    controls.find((control) => control.name === preferred) || controls[0]
}

export function visiblePanelRows(viewport, rows, rowElement = (row) => row) {
  const { top, bottom } = viewport.getBoundingClientRect()
  return rows.filter((row) => {
    const rect = rowElement(row).getBoundingClientRect()
    return rect.top < bottom && rect.bottom > top
  })
}

export function preferredVisiblePanelRow(viewport, rows, isRemembered, isPreferred) {
  const { top, bottom } = viewport.getBoundingClientRect()
  const visible = []
  const whole = []
  for (const row of rows) {
    const bounds = row.getBoundingClientRect()
    if (!bounds.height || bounds.top >= bottom || bounds.bottom <= top) continue
    visible.push(row)
    if (bounds.top >= top && bounds.bottom <= bottom) whole.push(row)
  }
  const candidates = whole.length ? whole : visible
  return visible.find(isRemembered) || (isPreferred && visible.find(isPreferred)) ||
    candidates[Math.floor(candidates.length / 2)]
}

export function revealPanelRow(viewport, row) {
  const viewTop = viewport.getBoundingClientRect().top + viewport.clientTop
  const viewBottom = viewTop + viewport.clientHeight
  const { top, bottom } = row.getBoundingClientRect()
  if (top < viewTop) viewport.scrollTop += top - viewTop
  else if (bottom > viewBottom) viewport.scrollTop += bottom - viewBottom
}

// Return true once the request is resolved or no longer owns focus.
export function finishPendingRowFocus(request, row, { valid, cancel, focus, alternateFocus = false, allowDetached = false }) {
  const active = document.activeElement
  const ownsFocus = active === request.origin || alternateFocus ||
    (allowDetached && active === document.body && !request.origin?.isConnected)
  if (!valid || !ownsFocus) {
    cancel()
    return true
  }
  if (!row) return false
  cancel()
  focus(row, request.action)
  return true
}

export function StandardRowMoveButton({ direction, unavailable, onMove, ...props }) {
  const { t } = useI18n()
  const up = direction < 0
  return (
    <IconButton {...props} size="xs" label={t(up ? 'tf.moveUp' : 'tf.moveDown')}
                aria-disabled={unavailable || undefined} data-tenfoot-focus-disabled={unavailable || undefined}
                onClick={(event) => {
                  event.stopPropagation()
                  if (!unavailable) onMove(event.currentTarget)
                }}>{up ? <I.Up /> : <I.Down />}</IconButton>
  )
}

// Render the leading controls in their visual order so Tab and arrow traversal
// agree: selection first when available, then the row's primary action.
export function StandardRowStart({ selection, action }) {
  if (!selection && !action) return null
  return (
    <span className="tf-standard-row-start">
      {selection || <span className="tf-standard-selection-space" aria-hidden="true" />}
      {action}
    </span>
  )
}

export function StandardRowOptions({ actions, suspended = false, ...props }) {
  const { t } = useI18n()
  const [anchor, setAnchor] = useState(null)
  const available = actions.filter((action) => !action.disabled)
  const single = available.length === 1 ? available[0] : null
  useEffect(() => {
    if ((available.length < 2 || suspended) && anchor) {
      anchor.focus({ preventScroll: true })
      setAnchor(null)
    }
  }, [available.length, anchor, suspended])
  const close = () => {
    anchor?.focus({ preventScroll: true })
    setAnchor(null)
  }
  if (!available.length) return null
  return (
    <>
      <IconButton {...props} {...single?.buttonProps} data-row-options size="xs" label={single?.label || t('desk.browse.actions')}
        aria-label={single?.ariaLabel || single?.label || t('desk.browse.actions')}
        aria-haspopup={single ? undefined : 'menu'} aria-expanded={single ? undefined : Boolean(anchor)}
        onClick={(event) => {
          event.stopPropagation()
          if (suspended) return
          if (single) single.select(event.currentTarget)
          else setAnchor(event.currentTarget)
        }}>{single ? single.icon : <I.More />}</IconButton>
      {!single && anchor && !suspended && <Menu anchor={anchor} align="right" onClose={() => setAnchor(null)}>
        {actions.map(({ id, label, ariaLabel, icon, disabled, danger, select }) => (
          <MenuItem key={id} ariaLabel={ariaLabel} icon={icon} disabled={disabled} danger={danger} onSelect={() => {
            close()
            select(anchor)
          }}>{label}</MenuItem>
        ))}
      </Menu>}
    </>
  )
}
