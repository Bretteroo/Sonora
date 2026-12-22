import React, { useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'

export default function Scrollbar({ viewportRef, viewportId, label, content, onReturn, onManualScroll, onArrowLeft, onArrowRight, disabled = false }) {
  const { t } = useI18n()
  const barRef = useRef(null)
  const trackRef = useRef(null)
  const thumbRef = useRef(null)
  const repeat = useRef(null)
  const dragRef = useRef(null)
  const callbacks = useRef(null)
  callbacks.current = { onReturn, onManualScroll }
  const [metrics, setMetrics] = useState({ top: 0, max: 0, viewport: 0, height: 0 })

  const update = () => {
    const viewport = viewportRef.current
    if (!viewport) return
    const max = disabled ? 0 : Math.max(0, viewport.scrollHeight - viewport.clientHeight)
    if (!max && barRef.current?.contains(document.activeElement)) {
      callbacks.current.onReturn()
    }
    const next = { top: viewport.scrollTop, max, viewport: viewport.clientHeight, height: trackRef.current?.clientHeight || 0 }
    setMetrics((previous) => previous.top === next.top && previous.max === next.max &&
      previous.viewport === next.viewport && previous.height === next.height ? previous : next)
  }

  useLayoutEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return undefined
    const observer = new ResizeObserver(update)
    observer.observe(viewport)
    if (viewport.firstElementChild) observer.observe(viewport.firstElementChild)
    if (trackRef.current) observer.observe(trackRef.current)
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => { frame = 0; update() })
    }
    viewport.addEventListener('scroll', onScroll)
    update()
    return () => { cancelAnimationFrame(frame); observer.disconnect(); viewport.removeEventListener('scroll', onScroll) }
  }, [viewportRef, content, disabled]) // eslint-disable-line react-hooks/exhaustive-deps

  const scroll = (amount) => {
    const viewport = viewportRef.current
    if (!viewport) return
    callbacks.current.onManualScroll?.()
    viewport.scrollTop += amount
  }
  const onKeyDown = (event) => {
    const { key, target } = event
    if (target !== thumbRef.current || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return
    event.preventDefault()
    event.stopPropagation()
    if (key === 'ArrowLeft') {
      if (event.repeat) return
      if (onArrowLeft) onArrowLeft()
      else callbacks.current.onReturn()
    } else if (key === 'ArrowRight') {
      if (!event.repeat) onArrowRight?.()
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      const now = performance.now()
      if (!event.repeat || repeat.current?.key !== key || now - repeat.current.last > 250) {
        repeat.current = { key, start: now, last: now }
      }
      repeat.current.last = now
      const elapsed = now - repeat.current.start
      const step = elapsed < 400 ? 80
        : Math.min(Math.max(80, (viewportRef.current?.clientHeight || 80) - 80), elapsed < 900 ? 240 : Infinity)
      scroll(key === 'ArrowDown' ? step : -step)
    }
  }
  const thumbHeight = metrics.max ? Math.min(metrics.height, Math.max(24, metrics.height * metrics.viewport / (metrics.viewport + metrics.max))) : metrics.height
  const thumbTop = metrics.max ? (metrics.height - thumbHeight) * metrics.top / metrics.max : 0
  const movePointer = (event) => {
    const viewport = viewportRef.current
    const track = trackRef.current
    if (!viewport || !track || !dragRef.current) return
    const travel = track.clientHeight - thumbHeight
    callbacks.current.onManualScroll?.()
    if (travel > 0) viewport.scrollTop = Math.max(0, Math.min(1, (event.clientY - track.getBoundingClientRect().top - dragRef.current.offset) / travel)) * metrics.max
  }

  return (
    <div className="tf-scrollbar" ref={barRef} data-hidden={!metrics.max || undefined} inert={!metrics.max}
         onKeyDown={onKeyDown}>
      <div className="tf-scroll-track" ref={trackRef}
           onPointerDown={(event) => {
             if (event.button !== 0) return
             const thumb = thumbRef.current
             dragRef.current = { offset: event.target === thumb ? event.clientY - thumb.getBoundingClientRect().top : thumbHeight / 2 }
             event.currentTarget.setPointerCapture(event.pointerId)
             thumb?.focus({ preventScroll: true })
             movePointer(event)
           }}
           onPointerMove={(event) => { if (dragRef.current) movePointer(event) }}
           onPointerUp={() => { dragRef.current = null }}
           onLostPointerCapture={() => { dragRef.current = null }}>
        <div className="tf-scroll-thumb" ref={thumbRef} role="scrollbar" tabIndex={0} data-tenfoot-scroll-control="thumb"
             aria-controls={viewportId} aria-orientation="vertical"
             aria-label={label} aria-description={t('tf.scrollThumbInstructions')}
             aria-valuemin={0} aria-valuemax={Math.round(metrics.max)} aria-valuenow={Math.round(metrics.top)}
             style={{ top: thumbTop, height: thumbHeight }} onBlur={() => { repeat.current = null }} />
      </div>
    </div>
  )
}
