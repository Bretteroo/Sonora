import React, {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react'
import { flushSync } from 'react-dom'
import { THEMES, DEFAULT_THEME } from '../../../themes/index.js'
import { api } from './api.js'
import { APP } from './meta.js'
import { agreed, agree, codeAllowed, runThemeCode, stalled } from './themeCode.js'

// The theming engine.
//
// A theme here is not a palette swap. Several replicate existing products
// whose layouts and user flows differ fundamentally: one is a single-column
// web player, another is a three-pane desktop application. So Sonora has no
// shell of its own -- every theme brings one and composes the shared state
// itself -- and the engine only handles selection, persistence, and publishing
// design tokens as CSS custom properties.

const ThemeContext = createContext(null)
const STORAGE_KEY = 'sonora.theme'
// Light, dark or follow the system. A theme that declares `variants` -- a
// light or dark set of tokens laid over its base -- answers to it; one that
// declares none has one appearance and keeps it whatever is chosen, which is
// what the setting promises ("where supported"). Solarized is the first with
// both.
const APPEARANCE_KEY = 'sonora.appearance'
//: Set when a theme is chosen from the theme chooser, cleared by the theme it
//: names once it has opened its own theme page (useThemeLanding below).
const LANDING_KEY = 'sonora.themeLanding'
// The same, for a theme chosen from the fast theme switch: it opens on its main page.
const HOME_KEY = 'sonora.themeHome'
// The background an installed theme last had, to open its next page on: the
// theme itself arrives a moment after the page does.
const GROUND_KEY = 'sonora.themeGround'
//: The longest a page waits for an installed theme before wearing the default.
const ARRIVE_MS = 5000

// The themes that come with Sonora are as new as the Sonora serving them, so each
// shows its version; a theme installed from a file keeps the version it carries.
const BUILT_IN = Object.fromEntries(Object.entries(THEMES).map(([id, entry]) => [id, { ...entry, version: APP.version }]))

// Puts a theme on as a cross-fade: the page as it was fades into the page in
// the new theme. The browser photographs both (a view transition), so the
// swap itself still happens in one render. Elements a theme names for its own
// transitions (the lyrics art) are unnamed while it runs, or they would fly
// from where one theme draws them to where the other does. Without view
// transitions, or with reduced motion asked for, the change is immediate.
// A theme that cannot be shown whole the moment it is put on says so as it first draws, with a
// promise that settles once it can (CR300 keeps its controller out of sight until the cradle it
// stands in has been drawn). The change of theme then waits for it, for no longer than
// HOLD_MS, before the new theme's picture is taken: the theme being left stays up meanwhile,
// and the fade is to the new one whole, where it used to be to a part of it with the rest
// arriving afterwards.
const HOLD_MS = 1500
const holds = new Set()
export function holdThemeFade(promise) {
  if (!promise || typeof promise.then !== 'function') return
  holds.add(promise)
  const drop = () => { holds.delete(promise) }
  promise.then(drop, drop)
}

export function fadeThemeChange(change) {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || still || document.visibilityState !== 'visible') { change(); return }
  const root = document.documentElement
  root.classList.add('theme-fading')
  const done = () => root.classList.remove('theme-fading')
  try {
    const fade = document.startViewTransition(async () => {
      flushSync(change)
      // the new theme's fonts, before the browser takes the second picture;
      // not for long, though: a font still on its way after a quarter of a
      // second (one took ten in Firefox) loads in place after the fade
      await Promise.race([document.fonts?.ready, new Promise((done) => setTimeout(done, 250))])
      // and the theme itself, where it has asked for a moment (holdThemeFade, above)
      if (holds.size) await Promise.race([Promise.allSettled([...holds]), new Promise((done) => setTimeout(done, HOLD_MS))])
    })
    fade.finished.then(done, done)
  } catch {
    done()
    change()
  }
}

export const APPEARANCES = ['light', 'dark', 'system']

function readStoredAppearance() {
  try {
    const stored = window.localStorage.getItem(APPEARANCE_KEY)
    if (APPEARANCES.includes(stored)) return stored
  } catch { /* the default is fine */ }
  return 'system'
}

function systemPrefersDark() {
  try { return window.matchMedia('(prefers-color-scheme: dark)').matches } catch { return false }
}

// The variants a theme offers, in the setting's own words.
export function appearancesOf(theme) {
  return Object.keys(theme?.variants || {}).filter((k) => k === 'light' || k === 'dark')
}

// Which of a theme's own variants an appearance setting comes down to, or
// null where the theme has none. "system" follows the browser.
export function variantFor(theme, appearance, systemDark) {
  const resolved = appearance === 'system' ? (systemDark ? 'dark' : 'light') : appearance
  return theme?.variants?.[resolved] ? resolved : null
}

// The still to show for a theme: the one its variant carries when that
// variant has its own, else the theme's.
export function thumbnailFor(theme, appearance, systemDark) {
  const variant = variantFor(theme, appearance, systemDark)
  return (variant && theme?.variants?.[variant]?.thumbnail) || theme?.thumbnail || ''
}

// Themes that were renamed (Hi-Fi 2 became Hi-Fi when the first Hi-Fi was
// retired): a browser that saved the old id lands on the new one.
const RENAMED = { strata: 'sedona', nocturne: 'outrun', desktop: 'macos', hifi2: 'hifi', km2: 'karaoke' }

function readStoredTheme() {
  try {
    const stored = RENAMED[window.localStorage.getItem(STORAGE_KEY)] || window.localStorage.getItem(STORAGE_KEY)
    // An id that is not a built-in is kept rather than discarded: it may
    // belong to an installed theme, whose package has not been fetched yet on
    // the first paint. Resolution below falls back to the default for as long
    // as nothing answers to it, so a theme that was deleted still lands
    // somewhere without the stored id being rewritten from under the reader.
    if (stored) return stored
  } catch {
    // Private browsing and blocked storage both land here; the default is fine.
  }
  return DEFAULT_THEME
}

function applyTokens(tokens, colorScheme) {
  const root = document.documentElement
  // Clear tokens from the previous theme so a partial palette cannot inherit
  // stale values from the one before it.
  for (const name of Array.from(root.style)) {
    if (name.startsWith('--t-')) root.style.removeProperty(name)
  }
  for (const [key, value] of Object.entries(tokens || {})) {
    root.style.setProperty(`--t-${key}`, value)
  }
  root.style.colorScheme = colorScheme || 'light dark'
}

// A theme installed as a file rather than compiled in. The package carries
// tokens, a stylesheet and its own layout, which is what gives it a shape --
// it cannot borrow one from a theme, because a theme that another theme needs
// in order to work is not a theme you can install on its own.
//
// The layout travels on the theme and App draws it with LayoutShell; importing
// that here made a cycle -- theme.jsx to LayoutShell to the shared dialogs to
// ThemeChooser and back to theme.jsx -- which works until module ordering
// shifts and then does not. Nothing in a package executes: the CSS is injected
// and the tokens are published, and that is the whole of its reach.
function fromPackage(pkg) {
  return ({
    id: pkg.id,
    name: pkg.name,
    version: pkg.version,
    thumbnail: pkg.thumbnail || '',
    description: pkg.description || '',
    colorScheme: pkg.colorScheme || 'light dark',
    tokens: pkg.tokens || {},
    // Optional light/dark token sets, data like the rest; a package's CSS
    // keys its own variant rules on :root[data-appearance].
    variants: pkg.variants && typeof pkg.variants === 'object' ? pkg.variants : undefined,
    css: pkg.css || '',
    installed: true,
    layout: pkg.layout,
    codeHash: pkg.codeHash || '',
    // This code as it was installed this time, which is what is agreed to.
    codeInstall: pkg.codeHash ? `${pkg.codeHash}@${pkg.installedAt || ''}` : '',
    // Where the theme is published, and the newer version found there, if any.
    repository: pkg.repository || '',
    update: pkg.update || '',
  })
}

const PACKAGE_STYLE = 'sonora-theme-package'

function applyPackageCss(css) {
  let tag = document.getElementById(PACKAGE_STYLE)
  if (!css) { if (tag) tag.remove(); return }
  if (!tag) {
    tag = document.createElement('style')
    tag.id = PACKAGE_STYLE
    document.head.append(tag)
  }
  tag.textContent = css
}

export function ThemeProvider({ children }) {
  const [themeId, setThemeId] = useState(readStoredTheme)
  // Hidden themes unlocked on this page. Held in memory only: a reload or a
  // new visit hides them again, though one in use stays in use.
  const [unlocked, setUnlocked] = useState(() => new Set())
  // Installed packages arrive after the first paint; until then the built-ins
  // are the whole list, which is why a saved id that belongs to a package
  // falls back to the default for that moment and then resolves.
  const [packages, setPackages] = useState({})
  const [listed, setListed] = useState(false)
  useEffect(() => {
    let canceled = false
    api.themes().then((r) => {
      if (canceled) return
      const map = {}
      for (const pkg of r?.items || []) map[pkg.id] = fromPackage(pkg)
      setPackages(map)
    }).catch(() => { /* the built-ins are enough */ }).finally(() => { if (!canceled) setListed(true) })
    return () => { canceled = true }
  }, [])

  // Themes that bring code, once this browser has agreed to it and it has run:
  // { id: { install, entry } }. Until then such a theme is listed but not worn.
  const [programs, setPrograms] = useState({})
  const [codeAsk, setCodeAsk] = useState(null)
  const all = useMemo(() => {
    const list = { ...BUILT_IN, ...packages }
    for (const [id, { install, entry }] of Object.entries(programs)) {
      if (list[id]?.codeInstall !== install) continue
      const variants = {}
      for (const key of Object.keys(entry.variants || {})) {
        variants[key] = { ...entry.variants[key], thumbnail: list[id].variants?.[key]?.thumbnail || '' }
      }
      list[id] = { ...list[id], tokens: entry.tokens || list[id].tokens, strings: entry.strings,
                   localOutput: entry.localOutput, Shell: entry.Shell, layout: undefined,
                   variants: Object.keys(variants).length ? variants : list[id].variants }
    }
    return list
  }, [packages, programs])
  const wanted = all[themeId]
  const theme = (wanted && (!wanted.codeHash || wanted.Shell) ? wanted : null) ?? BUILT_IN[DEFAULT_THEME]

  // What stands in the way of a theme that brings code, or '' when this
  // browser has agreed to this very code and may run it.
  const standing = (pkg) => (!codeAllowed() ? 'ingress' : stalled(pkg) ? 'stalled' : agreed(pkg) ? '' : 'new')
  const start = useCallback((pkg, then) => runThemeCode(pkg)
    .then((entry) => {
      setPrograms((prev) => ({ ...prev, [pkg.id]: { install: pkg.codeInstall, entry } }))
      then?.()
    })
    .catch((error) => setCodeAsk({ pkg, why: 'failed', detail: error?.message || String(error) })), [])
  // A page opened on such a theme: the default theme is worn until it is ready.
  const waiting = wanted?.codeHash && !wanted.Shell ? wanted : null
  useEffect(() => {
    if (!waiting) return
    const why = standing(waiting)
    if (why) setCodeAsk({ pkg: waiting, why }); else start(waiting)
  }, [waiting?.id, waiting?.codeInstall]) // eslint-disable-line react-hooks/exhaustive-deps

  // A page opened on an installed theme shows nothing of the default one while
  // it waits: for the list of what is installed, and then for the theme's code.
  // Over for good once the theme is on, has to be asked about, or is not there.
  const [arriving, setArriving] = useState(() => !BUILT_IN[themeId])
  const here = !arriving || (listed && !(waiting && !codeAsk))
  useLayoutEffect(() => { if (here) setArriving(false) }, [here])
  useEffect(() => {
    const late = setTimeout(() => setArriving(false), ARRIVE_MS)
    return () => clearTimeout(late)
  }, [])

  const [appearance, setAppearanceState] = useState(readStoredAppearance)
  const [systemDark, setSystemDark] = useState(systemPrefersDark)
  useEffect(() => {
    let media
    try { media = window.matchMedia('(prefers-color-scheme: dark)') } catch { return undefined }
    const onChange = (event) => setSystemDark(event.matches)
    media.addEventListener?.('change', onChange)
    return () => media.removeEventListener?.('change', onChange)
  }, [])
  const resolved = appearance === 'system' ? (systemDark ? 'dark' : 'light') : appearance
  // The variant worn: the one asked for when the theme has it, else nothing
  // (the theme's base is its only look).
  const variant = theme.variants?.[resolved] || null


  const setAppearance = useCallback((value) => {
    if (!APPEARANCES.includes(value)) return
    setAppearanceState(value)
    try { window.localStorage.setItem(APPEARANCE_KEY, value) } catch { /* session only */ }
  }, [])

  // `land`: chosen from the theme chooser, so the new theme opens on its own
  // theme page rather than wherever it was last left.
  // `home`: chosen from the fast theme switch, so the new theme opens on its main page.
  const selectTheme = useCallback((id, { land = false, home = false } = {}) => {
    const next = all[id]
    if (!next) return
    const wear = () => {
      if (land || home) {
        try { window.sessionStorage.setItem(land ? LANDING_KEY : HOME_KEY, id) } catch { /* it opens where it was */ }
      }
      setThemeId(id)
      try {
        window.localStorage.setItem(STORAGE_KEY, id)
      } catch {
        // Selection still applies for this session even if it cannot persist.
      }
      // A theme's code cannot be taken back off the page. Leaving one is no
      // reason to load the page again, which would stop what this browser is
      // playing: the limits it ran under stay until the next load, and every
      // theme works within them.
    }
    if (!next.codeHash || next.Shell) { wear(); return }
    // One that brings code: the theme on now stays on while the question is
    // asked and the code is fetched.
    const go = () => start(next, () => fadeThemeChange(wear))
    const why = standing(next)
    if (why) setCodeAsk({ pkg: next, why, go }); else go()
  }, [all, start])

  // Unlock every hidden theme until the page reloads, and switch to the first.
  const unlockHidden = useCallback(() => {
    const hidden = Object.values(BUILT_IN).filter((entry) => entry.hidden).map((entry) => entry.id)
    if (!hidden.length) return
    setUnlocked(new Set([...unlocked, ...hidden]))
    fadeThemeChange(() => selectTheme(hidden[0]))
  }, [unlocked, selectTheme])

  // Installed themes are listed after the built-ins, so the shipped set keeps
  // its order and an upload appends rather than shuffling the list. A hidden
  // theme is listed once unlocked, or while it is the one in use.
  const value = useMemo(() => ({
    theme,
    themeId: theme.id,
    arriving: !here,
    codeAsk,
    answerCodeAsk: (yes) => {
      if (!codeAsk) return
      const { pkg, go } = codeAsk
      setCodeAsk(null)
      if (yes) { agree(pkg); if (go) go(); else start(pkg) }
      // Asked as the page opened: there is no theme to go back to but this one.
      else if (themeId === pkg.id) selectTheme(DEFAULT_THEME)
    },
    themes: [...Object.values(BUILT_IN), ...Object.values(packages)]
      .filter((entry) => !entry.hidden || unlocked.has(entry.id) || entry.id === theme.id),
    unlockHidden,
    reloadThemes: () => api.themes().then((r) => {
      const map = {}
      for (const pkg of r?.items || []) map[pkg.id] = fromPackage(pkg)
      setPackages(map)
    }).catch(() => {}),
    selectTheme,
    appearance,
    setAppearance,
    resolvedAppearance: resolved,
    wornVariant: variant,
    //: Whether the browser is asking for dark, for a chooser that wants to
    //: show what "system" comes down to right now.
    systemDark,
    // Whether the theme in hand answers to the setting at all.
    appearanceSupported: Boolean(variant) || appearancesOf(theme).length > 0,
  }), [theme, packages, here, codeAsk, start, selectTheme, unlocked, unlockHidden, all, appearance, setAppearance, resolved, variant, systemDark])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) throw new Error('useTheme must be used inside ThemeProvider')
  return value
}

// Puts the theme on the page: its stylesheet, tokens and the root's data-theme and appearance
// marks. Drawn ahead of the shell (main.jsx), so this runs before the shell's own layout effects:
// a theme that measures itself as it first draws (Severed's volume row) does so under its own
// stylesheet, which applies only once data-theme names it. Put on later, as an effect of the
// provider, the stylesheet came after those measurements on a change of theme, and Severed's
// fader was left the width the previous theme's rules gave its keys.
export function ThemeRoot() {
  const { theme, wornVariant: variant, resolvedAppearance: resolved } = useTheme()
  useLayoutEffect(() => {
    applyPackageCss(theme.css || '')
    applyTokens({ ...(theme.tokens || {}), ...(variant?.tokens || {}) },
                variant?.colorScheme || theme.colorScheme)
    const root = document.documentElement
    root.dataset.theme = theme.id
    // A package drawn by the layout renderer: the renderer's sheets key on it.
    if (theme.layout) root.dataset.layout = ''
    else delete root.dataset.layout
    // What was asked for, and what this theme is actually wearing: CSS keys
    // variant rules on the second, so a one-look theme is never half-swapped.
    root.dataset.appearance = resolved
    if (variant) root.dataset.variant = resolved
    else delete root.dataset.variant
    // The page title is the app's name, whatever the theme; themes do not
    // rename the tab.
    document.title = 'Sonora'
  }, [theme, variant, resolved])
  // Kept as the page is left, when whatever colors the theme works out for
  // itself have long settled.
  useEffect(() => {
    if (!theme.installed) return undefined
    const keep = () => {
      const color = [document.body, document.documentElement].map((el) => window.getComputedStyle(el).backgroundColor)
        .find((value) => value && value !== 'transparent' && !/, 0\)$/.test(value))
      try { if (color) window.localStorage.setItem(GROUND_KEY, color) } catch { /* the page's own, then */ }
    }
    window.addEventListener('pagehide', keep)
    return () => window.removeEventListener('pagehide', keep)
  }, [theme])
  return null
}

// What a page shows while an installed theme is on its way (`arriving`).
export function ThemeGround() {
  const [color] = useState(() => { try { return window.localStorage.getItem(GROUND_KEY) || 'Canvas' } catch { return 'Canvas' } })
  return <div style={{ position: 'fixed', inset: 0, background: color, colorScheme: systemPrefersDark() ? 'dark' : 'light' }} />
}

/**
 * Open this theme's own theme page, once, when it has just been chosen from
 * the theme chooser. Every theme calls it with whatever opens the page holding
 * its ThemeChooser; a theme put on any other way (a reload, the dev switch)
 * opens as it was left.
 */
export function useThemeLanding(open) {
  useArrival(LANDING_KEY, open)
}

/**
 * Show this theme's main page, once, when it has just been chosen from the
 * fast theme switch. A theme that remembers which of its pages was open calls
 * it with whatever shows the main one; a theme that always opens on its main
 * page has no need to.
 */
export function useThemeHome(open) {
  useArrival(HOME_KEY, open)
}

function useArrival(key, open) {
  const { themeId } = useTheme()
  const latest = useRef(open)
  latest.current = open
  useEffect(() => {
    let wanted = null
    try { wanted = window.sessionStorage.getItem(key) } catch { return }
    if (!wanted || wanted !== themeId) return
    try { window.sessionStorage.removeItem(key) } catch { /* fine */ }
    latest.current()
  }, [themeId, key])
}
