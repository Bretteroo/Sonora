// Keeps a popup menu inside the window: when the menu would run past an edge, it is cut to the
// room there is and scrolls instead. Works on a menu drawn under CSS zoom or turned a quarter turn
// with its controller, by measuring how its own height lands on the screen.

const MARGIN = 8

export function fitMenu(menu) {
  if (!menu) return
  menu.style.maxHeight = ''
  const rect = menu.getBoundingClientRect()
  const own = menu.offsetHeight
  if (!own || !rect.width || !rect.height) return
  // Turned a quarter turn, the menu's height runs across the screen.
  const across = Math.abs(rect.width / own - rect.height / menu.offsetWidth) < Math.abs(rect.height / own - rect.width / menu.offsetWidth)
  const scale = (across ? rect.width : rect.height) / own
  const over = across
    ? Math.max(MARGIN - rect.left, rect.right - (window.innerWidth - MARGIN), 0)
    : Math.max(MARGIN - rect.top, rect.bottom - (window.innerHeight - MARGIN), 0)
  if (over <= 0) return
  menu.style.maxHeight = `${Math.max(own - over / scale, 0)}px`
  const on = menu.querySelector('[aria-checked="true"]')
  if (on) on.scrollIntoView({ block: 'nearest' })
}
