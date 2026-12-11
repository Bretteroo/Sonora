import { useSyncExternalStore } from 'react'
import { closeAllPopups } from './popups.jsx'

// Where the controller is: on the Rooms menu or on the music side, and there on a list or on
// Now Playing; whether the clock is up; and what slides over the screen (the queue, or one of
// the Rooms menu's panels). Going anywhere closes every box first, as on the original.

let state = { view: 'rooms', content: 'browse', root: 0, clock: false, slide: '', dir: 'right' }
const listeners = new Set()
function set(patch) { state = { ...state, ...patch }; listeners.forEach((fn) => fn()) }

export const nav = {
  get: () => state,
  rooms() { closeAllPopups(); set({ view: 'rooms', clock: false, slide: '' }) },
  /** The Music menu at its top. */
  musicRoot() { closeAllPopups(); set({ view: 'music', content: 'browse', root: state.root + 1, clock: false, slide: '', dir: 'left' }) },
  /** The music lists as they were left. */
  browse() { set({ view: 'music', content: 'browse', dir: 'left' }) },
  nowPlaying() { closeAllPopups(); set({ view: 'music', content: 'np', slide: '', dir: 'right' }) },
  clock(on) { set({ clock: on }) },
  slide(name) { set({ slide: name }) },
}

export function useNav() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => state, () => state)
}
