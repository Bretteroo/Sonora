import React, { useRef, useState } from 'react'
import SceneEditorPanel from '../../frontend/src/components/SceneEditorPanel.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import * as I from './icons.jsx'
import { IconButton, Select, Sheet } from './m3.jsx'
import { closestPanelControl, movePanelFocus, StandardPanelTitle } from './StandardPanel.jsx'
import { renderedControlRows } from './navigation.js'

export default function SceneEditor({ scene, households, busy, tried, onBack, onClose, onSave, onTry, onEnd }) {
  const { t } = useI18n()
  const title = t(scene?.id ? 'scenes.editTitle' : 'scenes.addTitle')
  const [adjusting, setAdjusting] = useState(null)
  const header = useRef(null)
  const body = useRef(null)
  const lastControl = useRef(null)
  const isHours = (control) => control.inputMode === 'numeric' && control.getAttribute('aria-label') === t('scenes.hours')
  const onKeyDown = (event) => {
    const { target, key, currentTarget } = event
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.nativeEvent.isComposing || !currentTarget.contains(target)) return

    const range = target.matches('input[type="range"]')
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const vertical = key === 'ArrowUp' || key === 'ArrowDown'
    if (range && (key === 'Enter' || (target === adjusting && key === 'Backspace'))) {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) setAdjusting(target === adjusting ? null : target)
      return
    }
    if (target === adjusting && horizontal) return
    if (!(horizontal || vertical) || target.closest('[role="listbox"], [role="menu"]')) return

    const [top = [], bottom = []] = renderedControlRows(header.current)
    const headerRows = [top, bottom]
    const rows = renderedControlRows(body.current)
    const index = rows.findIndex((row) => row.includes(target))
    if (index < 0 && !headerRows.some((row) => row.includes(target))) return

    event.preventDefault()
    event.stopPropagation()
    if (key === 'ArrowDown' && target.matches('.scene-card-head > .scene-link')) {
      const group = target.closest('.scene-group')
      const hours = rows.flat().find((control) => group?.contains(control) && isHours(control))
      if (hours) {
        hours.focus()
        return
      }
    }
    movePanelFocus({
      key,
      target,
      headerRows,
      rowControls: rows[index],
      firstRow: index === 0,
      moveRow: (delta) => {
        const nextRow = rows[index + delta] || []
        const enteringDuration = delta > 0 && target.inputMode !== 'numeric'
        const hours = enteringDuration && nextRow.find(isHours)
        ;(hours || closestPanelControl(target, nextRow))?.focus()
      },
      enterList: () => {
        const previous = lastControl.current
        const destination = rows.some((row) => row.includes(previous)) ? previous : rows[0]?.[0]
        destination?.focus()
      },
    })
  }
  return (
    <Sheet title={title} onClose={onBack} className="tf-scene-editor tf-player-popup">
      <div className="tf-scene-editor-panel" onKeyDownCapture={onKeyDown} data-adjusting={Boolean(adjusting) || undefined}
           style={{ '--tf-scene-room-hint': JSON.stringify(t('scenes.saveNeedsRooms')) }}
           onBlur={(event) => { if (event.target === adjusting) setAdjusting(null) }}>
        <header ref={header}>
          <StandardPanelTitle title={title}
            start={<IconButton label={t('common.back')} onClick={onBack}><I.Back /></IconButton>}
            end={<IconButton label={t('common.close')} onClick={onClose}><I.Close /></IconButton>} />
        </header>
        <div ref={body} className="tf-sheet-body" onFocus={(event) => {
          if (event.currentTarget.contains(event.target) && !event.target.closest('[role="listbox"], [role="menu"]')) {
            lastControl.current = event.target
          }
        }}>
          <SceneEditorPanel heading={false} Select={Select} menuClass="tf-select"
                            scene={scene} households={households} busy={busy} tried={tried}
                            onCancel={onBack} onSave={onSave} onTry={onTry} onEnd={onEnd} />
        </div>
      </div>
    </Sheet>
  )
}
