import React, { useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'

export function ActiveSliderThumb({ value, position }) {
  return (
    <span className="tf-active-slider-thumb" aria-hidden="true" style={{ '--tf-active-thumb-position': position + '%' }}>
      {value}
    </span>
  )
}

// The alarm and scene forms render native range inputs in shared Sonora markup.
export function NativeSliderThumb({ input }) {
  const [geometry, setGeometry] = useState(null)
  const parent = input.parentElement
  useLayoutEffect(() => {
    const update = () => {
      const field = input.getBoundingClientRect()
      const box = parent.getBoundingClientRect()
      const min = Number(input.min)
      const max = Number(input.max)
      setGeometry({
        left: field.left - box.left + parent.scrollLeft,
        top: field.top - box.top + parent.scrollTop,
        width: field.width,
        height: field.height,
        value: input.value,
        position: max > min ? 100 * (Number(input.value) - min) / (max - min) : 0,
      })
    }
    const observer = new ResizeObserver(update)
    observer.observe(input)
    observer.observe(parent)
    input.addEventListener('input', update)
    input.addEventListener('change', update)
    update()
    return () => {
      observer.disconnect()
      input.removeEventListener('input', update)
      input.removeEventListener('change', update)
    }
  }, [input, parent])
  if (!geometry) return null
  const { value, position, ...style } = geometry
  return createPortal(
    <span className="tf-native-slider-thumb" aria-hidden="true" style={style}>
      <ActiveSliderThumb value={value} position={position} />
    </span>,
    parent,
  )
}
