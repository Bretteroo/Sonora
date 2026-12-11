import { useEffect, useState } from 'react'

// The controller's own settings, kept in this browser as the controller kept them in itself:
// what OK does on a track ('menu', 'now', or 'end'), whether the keys and wheel click, how long
// the screen stays lit when nothing is pressed (in seconds, one figure for a controller in the
// hand and one for a controller on its charger), how long it then sleeps before it shuts down,
// whether moving the pointer wakes it as moving the controller did ('on', 'off', or 'charge' for
// off while charging), how bright the screen and the light behind the keys are (0 to 39, the
// controller's forty steps), the last choice made in the OK menu, and whether it stands in its
// cradle (never on a phone). Controller Settings changes them.

const KEY = 'sonora.cr100.'
export const SLEEP_UNDOCKED = [10, 30, 60, 120, 300, 3600]
export const SLEEP_DOCKED = [60, 300, 600, 1800, 3600, 18000]
export const DEEP_SLEEP = [3600, 7200, 14400, 28800, 43200]
const DEFAULTS = { okButton: 'menu', click: 'on', sleepUndocked: 60, sleepDocked: 300, deepSleep: 14400, motion: 'on', screenBrightness: 39, buttonBrightness: 39, okLast: 'now' }
const EVENT = 'sonora:c1prefs'

function read(name) {
  try { return window.localStorage.getItem(KEY + name) } catch { return null }
}

export function readPrefs() {
  const pick = (name, allowed) => { const v = read(name); return allowed.includes(v) ? v : DEFAULTS[name] }
  const level = (name, max) => { const raw = read(name); const n = Number(raw); return raw !== null && raw !== '' && n >= 0 && n <= max ? Math.round(n) : DEFAULTS[name] }
  const steps = (name, allowed) => { const n = Number(read(name)); return allowed.includes(n) ? n : DEFAULTS[name] }
  return {
    okButton: pick('okButton', ['menu', 'now', 'end']),
    click: pick('click', ['on', 'off']),
    sleepUndocked: steps('sleepUndocked', SLEEP_UNDOCKED),
    sleepDocked: steps('sleepDocked', SLEEP_DOCKED),
    deepSleep: steps('deepSleep', DEEP_SLEEP),
    motion: pick('motion', ['on', 'off', 'charge']),
    screenBrightness: level('screenBrightness', 39),
    buttonBrightness: level('buttonBrightness', 39),
    okLast: pick('okLast', ['now', 'next', 'add', 'replace']),
    docked: read('docked') === '1',
  }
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

// Whether an alarm brings the clock up on this controller when it sounds: asked alarm by alarm
// and kept here, as each controller kept its own answer.
export function showsClock(alarmId) {
  return read(`alarmClock.${alarmId}`) !== '0'
}
export function setShowsClock(alarmId, on) {
  try { window.localStorage.setItem(`${KEY}alarmClock.${alarmId}`, on ? '1' : '0') } catch { /* private mode */ }
}
