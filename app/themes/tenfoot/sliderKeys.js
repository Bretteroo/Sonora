// Handle adjustment mode keys. The slider's owner decides how to apply or undo a value.
export function handleSliderModeKey(event, { active, onStart, onCommit, onCancel }) {
  if (event.defaultPrevented) return false
  let action
  if (event.key === 'Enter') action = active ? onCommit : onStart
  else if (active && event.key === 'Backspace') action = onCommit
  else if (active && event.key === 'Escape') action = onCancel
  if (!action) return false

  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) action()
  return true
}
