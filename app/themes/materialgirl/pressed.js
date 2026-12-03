// The pressed look of Material Girl's buttons, kept by the pointer itself.
//
// The sheet used to key it to :active. On a phone that state can outlast
// the tap: a transport button that is switched off for a moment while the
// track changes came back still squared off, with its neighbors narrowed,
// and stayed that way until something else was touched. So the control under
// the pointer is marked `data-pressed` from the moment it goes down to the
// moment it lifts, leaves, or is taken away, and the sheet reads that.
import { useEffect } from 'react'

const PRESSABLE = 'button, [role="button"], label, .mg-tile, .mg-li-action'

export function usePressedMarks() {
  useEffect(() => {
    let held = null
    const release = () => {
      if (held) held.removeAttribute('data-pressed')
      held = null
    }
    const press = (target) => {
      release()
      const control = target instanceof Element ? target.closest(PRESSABLE) : null
      if (!control) return
      held = control
      control.setAttribute('data-pressed', '')
    }
    const down = (event) => { if (event.button === 0 || event.pointerType !== 'mouse') press(event.target) }
    // The pointer sliding off the control lets go of it, as it does natively.
    const move = (event) => {
      if (!held || event.pointerType === 'mouse') return
      const under = document.elementFromPoint(event.clientX, event.clientY)
      if (!under || !held.contains(under)) release()
    }
    const out = (event) => { if (held && event.pointerType === 'mouse' && !held.contains(event.relatedTarget)) release() }
    const keyDown = (event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) press(event.target) }
    const keyUp = (event) => { if (event.key === ' ' || event.key === 'Enter') release() }
    const hidden = () => { if (document.hidden) release() }
    const options = { capture: true, passive: true }
    document.addEventListener('pointerdown', down, options)
    document.addEventListener('pointermove', move, options)
    document.addEventListener('pointerout', out, options)
    for (const type of ['pointerup', 'pointercancel', 'dragstart', 'scroll']) document.addEventListener(type, release, options)
    document.addEventListener('keydown', keyDown, options)
    document.addEventListener('keyup', keyUp, options)
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('blur', release)
    return () => {
      release()
      document.removeEventListener('pointerdown', down, options)
      document.removeEventListener('pointermove', move, options)
      document.removeEventListener('pointerout', out, options)
      for (const type of ['pointerup', 'pointercancel', 'dragstart', 'scroll']) document.removeEventListener(type, release, options)
      document.removeEventListener('keydown', keyDown, options)
      document.removeEventListener('keyup', keyUp, options)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('blur', release)
    }
  }, [])
}
