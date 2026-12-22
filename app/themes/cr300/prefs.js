import { useEffect, useState } from 'react'

// The controller's own settings, kept in this browser as a controller keeps them in itself:
// which touches click ('on', 'off', or 'keyboard' for the keyboard's keys alone), how long the
// screen stays lit when nothing touches it (in seconds, or NEVER to dim at all, one figure for a controller on its
// cradle and one for a controller in the hand), how long Now Playing then stays on dimmed while
// music plays (again one figure for each; NEVER for not at all, ALWAYS for as long as it plays), how
// long the dimmed clock stays before the screen goes black (or NEVER), whether picking it up wakes it (the Motion
// Sensor: 'on', 'off', or 'charge' for off while it charges), how bright the screen is, and how
// bright the light behind the case's keys, which way round the wheel goes down a list (to the
// right as it comes, or to the left with Invert Scroll Wheel on), and whether it stands in its
// cradle (never on a phone; the Theme page sets that one), and which style the screen wears
// (styles.js; Basic Black where none was chosen). Settings > Controller Settings changes the rest.

const KEY = 'sonora.cr300.'
export const NEVER = 0
export const SLEEP_STEPS = [10, 30, 60, 120, 300, 600, 1800, 3600, 7200, 14400, 18000, 28800, 43200, NEVER]
export const ALWAYS = -1
export const KEEP_STEPS = [NEVER, 300, 600, 1800, 3600, 7200, 14400, ALWAYS]
export const PLAYER_SLEEP_STEPS = [300, 600, 900, 1800, 3600, 7200, 14400, NEVER]
const DEFAULTS = { sound: 'on', sleepUndocked: 60, sleepDocked: 300, keepUndocked: 0, keepDocked: ALWAYS, playerSleep: 1800, motion: 'on', screenBrightness: 100, buttonBrightness: 100 }
const EVENT = 'sonora:c3prefs'

function read(name) {
  try { return window.localStorage.getItem(KEY + name) } catch { return null }
}

export function readPrefs() {
  const stored = read('sound')
  // An earlier build kept this as '1' or '0'.
  const sound = stored === '0' ? 'off' : ['on', 'off', 'keyboard'].includes(stored) ? stored : DEFAULTS.sound
  // Nothing stored is not the 0 that Number makes of it.
  const steps = (name, of = SLEEP_STEPS) => { const raw = read(name); const n = Number(raw); return raw && of.includes(n) ? n : DEFAULTS[name] }
  const level = (name) => { const raw = read(name); const n = Number(raw); return raw !== null && raw !== '' && n >= 0 && n <= 100 ? n : DEFAULTS[name] }
  const motion = ['on', 'off', 'charge'].includes(read('motion')) ? read('motion') : DEFAULTS.motion
  return { sound, sleepUndocked: steps('sleepUndocked'), sleepDocked: steps('sleepDocked'),
    keepUndocked: steps('keepUndocked', KEEP_STEPS), keepDocked: steps('keepDocked', KEEP_STEPS), playerSleep: steps('playerSleep', PLAYER_SLEEP_STEPS), motion, screenBrightness: level('screenBrightness'), buttonBrightness: level('buttonBrightness'), docked: read('docked') === '1', invertWheel: read('invertWheel') === '1', splitRings: read('splitRings') === '1', style: read('style') || '' }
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

// A style being tried on (Controller Settings > Style): the screen wears the one the wheel is on,
// and goes back to the one kept when the page is left without a choice. Kept here and not with
// the settings above, since it is of this moment and nothing to remember.
const TRY = 'sonora:c3style'
let tried = ''
export function tryStyle(id) {
  if (tried === (id || '')) return
  tried = id || ''
  window.dispatchEvent(new Event(TRY))
}
export function useTriedStyle() {
  const [id, setId] = useState(tried)
  useEffect(() => {
    const on = () => setId(tried)
    window.addEventListener(TRY, on)
    on()
    return () => window.removeEventListener(TRY, on)
  }, [])
  return id
}

// Whether an alarm brings the clock up on this controller when it sounds: asked alarm by
// alarm, and kept here, as each controller kept its own answer.
export function showsClock(alarmId) {
  return read(`alarmClock.${alarmId}`) !== '0'
}
export function setShowsClock(alarmId, on) {
  try { window.localStorage.setItem(`${KEY}alarmClock.${alarmId}`, on ? '1' : '0') } catch { /* private mode */ }
}
