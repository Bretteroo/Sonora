import { useEffect, useRef, useSyncExternalStore } from 'react'

// The Back key steps out of whatever was gone into last. A screen with somewhere to go
// back to says so here while it has, and the shell's Back asks the newest of them first.
const stack = []
const listeners = new Set()
const tell = () => listeners.forEach((fn) => fn())

export function useBack(handler, active = true) {
  const latest = useRef(handler)
  latest.current = handler
  useEffect(() => {
    if (!active) return undefined
    const entry = { run: () => latest.current?.() }
    stack.push(entry)
    tell()
    return () => { const at = stack.indexOf(entry); if (at >= 0) stack.splice(at, 1); tell() }
  }, [active])
}

// True when something took the press.
export function goBack() {
  const top = stack[stack.length - 1]
  if (!top) return false
  top.run()
  return true
}

// True when a screen has somewhere to go back to, without going there.
export function canGoBack() {
  return stack.length > 0
}

export function useBackDepth() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => stack.length, () => 0)
}
