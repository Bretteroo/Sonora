import { useEffect, useState } from 'react'

// The controller's own settings, kept in this browser as the controller kept them in itself:
// which touches click ('on', 'off', or 'keyboard' for the keyboard's keys alone), how long the
// screen stays lit when nothing touches it (in seconds, one figure for a controller on its
// cradle and one for a controller in the hand), whether picking it up wakes it (the Motion
// Sensor: 'on', 'off', or 'charge' for off while it charges), how bright the screen is, and how
// bright the light behind the case's keys, and whether it stands in its cradle (never on a phone;
// the Theme page sets that one). Settings > Controller Settings changes the rest.

const KEY = 'sonora.cr200.'
export const SLEEP_STEPS = [10, 30, 60, 120, 300, 600, 1800, 3600, 7200, 14400, 18000, 28800, 43200]
const DEFAULTS = { sound: 'on', sleepUndocked: 60, sleepDocked: 300, motion: 'on', screenBrightness: 100, buttonBrightness: 100 }
const EVENT = 'sonora:crprefs'

function read(name) {
  try { return window.localStorage.getItem(KEY + name) } catch { return null }
}

export function readPrefs() {
  const stored = read('sound')
  // An earlier build kept this as '1' or '0'.
  const sound = stored === '0' ? 'off' : ['on', 'off', 'keyboard'].includes(stored) ? stored : DEFAULTS.sound
  const steps = (name) => { const n = Number(read(name)); return SLEEP_STEPS.includes(n) ? n : DEFAULTS[name] }
  const level = (name) => { const raw = read(name); const n = Number(raw); return raw !== null && raw !== '' && n >= 0 && n <= 100 ? n : DEFAULTS[name] }
  const motion = ['on', 'off', 'charge'].includes(read('motion')) ? read('motion') : DEFAULTS.motion
  return { sound, sleepUndocked: steps('sleepUndocked'), sleepDocked: steps('sleepDocked'), motion, screenBrightness: level('screenBrightness'), buttonBrightness: level('buttonBrightness'), docked: read('docked') === '1' }
}

export function writePref(name, value) {
  try { window.localStorage.setItem(KEY + name, String(value)) } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: readPrefs() }))
}

export function usePrefs() {
  const [prefs, setPrefs] = useState(readPrefs)
  useEffect(() => {
    const on = (event) => setPrefs(event.detail || readPrefs())
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [])
  return prefs
}

// Whether an alarm brings the clock up on this controller when it sounds: asked alarm by
// alarm, and kept here, as each controller kept its own answer.
export function showsClock(alarmId) {
  return read(`alarmClock.${alarmId}`) !== '0'
}
export function setShowsClock(alarmId, on) {
  try { window.localStorage.setItem(`${KEY}alarmClock.${alarmId}`, on ? '1' : '0') } catch { /* private mode */ }
}
