import { useLayoutEffect } from 'react'

const selector = '[data-tenfoot-panel]'
const commands = new WeakMap()

export function usePanelNavigation(root, handlers) {
  useLayoutEffect(() => {
    const panel = root.current?.closest(selector)
    if (!panel || !handlers) return
    commands.set(panel, handlers)
    return () => {
      if (commands.get(panel) === handlers) commands.delete(panel)
    }
  })
}

export function focusPlayerPanel(player, opening = false, expectedPanel) {
  const panel = player?.querySelector(selector)
  const focusEntry = commands.get(panel)?.focusEntry
  if (!focusEntry || (expectedPanel && panel.dataset.tenfootPanel !== expectedPanel)) return false
  focusEntry(opening)
  return true
}

export function backPlayerPanel(player) {
  const back = commands.get(player?.querySelector(selector))?.back
  if (!back) return false
  back()
  return true
}
