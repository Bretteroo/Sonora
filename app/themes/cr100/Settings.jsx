import React, { useState } from 'react'
import { api } from '../../frontend/src/lib/api.js'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { useTheme, fadeThemeChange, thumbnailFor } from '../../frontend/src/lib/theme.jsx'
import { menu, msg, picker, slider, about, updatePanel } from './popups.jsx'
import ListView, { useBrowse } from './ListView.jsx'
import { nav } from './nav.js'
import { usePrefs, writePref, SLEEP_UNDOCKED, SLEEP_DOCKED, DEEP_SLEEP } from './prefs.js'
import { onPhone } from './dock.jsx'
import { updateBuilds } from '../../frontend/src/lib/version.js'

// System Settings, which on the controller's last software was short: its own settings, the
// speakers' updates, and About. A setting is a row that reads "Name (value)".

/** What About My Sonos System says: this controller, then every player. */
export function aboutLines(zones, households, t) {
  const lines = [t('c1.about.controller'), t('c1.about.theme'), t('c1.about.site'), '']
  const players = Object.values(zones).filter((z) => !z.local).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  for (const z of players) {
    const household = households.find((h) => h.zone_uuids.includes(z.uuid))
    lines.push('---------------------------------', `${z.model || t('c1.about.player')}: ${z.name}`)
    if (z.serial) lines.push(t('c1.about.serial', { v: z.serial }))
    if (z.software_version) lines.push(t('c1.about.version', { v: z.software_version }))
    if (household?.generation) lines.push(t('c1.about.system', { v: household.generation }))
    if (z.host) lines.push(t('c1.about.ip', { v: z.host }))
  }
  return lines
}

/** Forgets everything this controller keeps in the browser, and starts it again. */
export function factoryReset() {
  try { for (const key of Object.keys(window.localStorage)) if (key.startsWith('sonora.cr100.')) window.localStorage.removeItem(key) } catch { /* private mode */ }
  window.dispatchEvent(new Event('sonora:c1off'))
}
/** Turn Off Controller: asked first; then dark until a key is pressed. */
export async function turnOff(t) {
  const pick = await menu({ prompt: t('c1.turnOffAsk'), rows: [t('common.ok'), t('common.cancel')] })
  if (pick === 0) window.dispatchEvent(new Event('sonora:c1off'))
}
export async function askFactoryReset(t) {
  const pick = await menu({ prompt: t('c1.factoryResetAsk'), rows: [t('common.ok'), t('common.cancel')], initial: 1 })
  if (pick === 0) factoryReset()
}

const span = (seconds, t) => (seconds < 60 ? t('c1.secondsN', { n: seconds }) : seconds === 60 ? t('c1.minute1') : seconds < 3600 ? t('c1.minutesN', { n: seconds / 60 }) : seconds === 3600 ? t('c1.hour1') : t('c1.hoursN', { n: seconds / 3600 }))

// Every system is checked, S1 and S2 alike, whichever room is in hand (This Browser too).
// The firmware's Sonos Update panel: contacting Sonos, then up to date, or the update offered,
// then updating until the system no longer waits for it. The speakers do not say how far an
// update has got, so the bar stands at the tenth the controller showed as it began.
export const runUpdates = ({ households, t }) => updatePanel(async ({ show, alive }) => {
  const header = t('c1.ouTitle')
  await show({ kind: 'progress', header, prompt: t('c1.ouChecking'), bar: 0 })
  const read = () => Promise.all((households || []).map((h) => api.softwareUpdate(h.id).then((state) => ({ h, state })).catch(() => ({ h, state: null }))))
  const states = await read()
  if (!alive()) return
  // A newer Sonora is said first, on a page of its own, as the controller's extra-information page.
  const app = await api.appUpdate().catch(() => null)
  if (app?.available && await show({ kind: 'info', header: 'Sonora', message: `${t('about.updateAvailable', { version: app.latest })}${'\n\n'}${t('c1.ouTouchOk')}`, wait: true }) == null) return
  if (states.length && states.every(({ state }) => !state)) {
    await show({ kind: 'error', header, title: t('c1.ouUnable'), message: t('c1.ouCheckInternet'), wait: true, back: true })
    return
  }
  const waiting = states.filter(({ state }) => state?.pending)
  if (!waiting.length) {
    await show({ kind: 'complete', header, title: t('c1.ouUpToDate'), prompt: `${t('c1.ouNoneAvailable')}${'\n\n'}${t('c1.ouTouchOk')}`, wait: true })
    return
  }
  const builds = waiting.flatMap(({ state }) => updateBuilds(state).map((build) => build.label))
  const pick = await show({ kind: 'confirm', header, message: `${t('c1.ouWarn')}${'\n\n'}${t('c1.ouUpdateNow')}${builds.length ? ` (${builds.join(', ')})` : ''}`, menu: [t('c1.yes'), t('c1.no')] })
  if (pick !== 0) return
  await show({ kind: 'progress', header, prompt: t('c1.ouUpdating'), sub: t('c1.ouInitiating'), caution: t('c1.ouCaution'), bar: 10 })
  const done = await Promise.all(waiting.map(({ h }) => api.startSoftwareUpdate(h.id).catch(() => null)))
  if (!done.some((each) => each?.started?.length)) {
    await show({ kind: 'error', header, title: t('c1.genericError'), message: '', wait: true, back: true })
    return
  }
  // Until nothing waits, checked every ten seconds; players restarting may not answer meanwhile.
  for (let tries = 0; tries < 240 && alive(); tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10000))
    const now = await Promise.all(waiting.map(({ h }) => api.softwareUpdate(h.id).catch(() => null)))
    if (now.every((state) => state && !state.pending)) break
  }
  if (alive()) await show({ kind: 'complete', header, title: t('c1.ouComplete'), prompt: t('c1.ouTouchOk'), wait: true })
})

function SettingsNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t, zones, households } = ctx
  const updates = () => runUpdates({ households, t })
  const rows = [
    { title: t('c1.controllerSettings'), more: true, ok: () => ctx.push({ kind: 'controller', title: t('c1.controllerSettings') }) },
    { title: t('c1.onlineUpdates'), ok: updates },
    { title: t('c1.aboutSystem'), ok: () => about({ title: t('c1.about'), lines: aboutLines(zones, households, t) }) },
  ]
  // These lists keep the Music menu's keys: View Clock, nothing, View Queue.
  return <ListView node={node} title={node.title} rows={rows} soft1={{ label: t('c1.viewClock'), run: () => nav.clock(true) }} {...view} />
}

function ControllerNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t } = ctx
  const prefs = usePrefs()
  const { theme, themes, selectTheme, appearance, setAppearance, systemDark } = useTheme()
  const choose = async (name, values, labels, prompt = '') => {
    const pick = await menu({ prompt, rows: labels, initial: Math.max(0, values.indexOf(prefs[name])) })
    if (pick != null) writePref(name, values[pick])
  }
  const level = (name, title, keys) => async () => {
    if (keys) window.dispatchEvent(new CustomEvent('sonora:c1keys', { detail: true }))
    await slider({ title, min: 0, max: 39, value: prefs[name], minLabel: t('c1.min'), maxLabel: t('c1.max'), centered: true, onChange: (v) => writePref(name, v) })
    if (keys) window.dispatchEvent(new CustomEvent('sonora:c1keys', { detail: false }))
  }
  const okLabels = { menu: t('c1.showMenu'), now: t('c1.playNow'), end: t('c1.addToEnd') }
  const rows = [
    { title: t('c1.okButtonRow', { v: okLabels[prefs.okButton] }), ok: () => choose('okButton', ['menu', 'now', 'end'], [okLabels.menu, okLabels.now, okLabels.end], t('c1.okButtonAsk')) },
    { title: t('c1.clickRow', { v: prefs.click === 'on' ? t('c1.on') : t('c1.off') }), ok: () => choose('click', ['on', 'off'], [t('c1.on'), t('c1.off')]) },
    { title: t('c1.sleepUndockedRow', { v: span(prefs.sleepUndocked, t) }), ok: () => choose('sleepUndocked', SLEEP_UNDOCKED, SLEEP_UNDOCKED.map((s) => span(s, t))) },
    { title: t('c1.sleepDockedRow', { v: span(prefs.sleepDocked, t) }), ok: () => choose('sleepDocked', SLEEP_DOCKED, SLEEP_DOCKED.map((s) => span(s, t))) },
    { title: t('c1.screenBrightness'), ok: level('screenBrightness', t('c1.screenBrightness'), false) },
    { title: t('c1.buttonBrightness'), ok: level('buttonBrightness', t('c1.buttonBrightness'), true) },
    { title: t('c1.advancedSettings'), more: true, ok: () => ctx.push({ kind: 'advanced', title: t('c1.advancedSettings') }) },
    // Not the controller's: the way to another of Sonora's themes.
    { title: t('c1.themeRow', { v: theme.name }), ok: async () => {
      // The list opens on the theme being worn, and the still beside it is of whichever the wheel
      // is on, so the reader sees the theme before taking it.
      const got = await picker({
        title: t('c1.themePrompt'), rows: themes.map((x) => x.name),
        initial: Math.max(0, themes.findIndex((x) => x.id === theme.id)),
        still: (i) => thumbnailFor(themes[i], appearance, systemDark), stillEmpty: t('desk.prefs.themeNoShot'),
      })
      // Faded across, as a theme is put on everywhere else.
      if (got?.index != null && themes[got.index] && themes[got.index].id !== theme.id) { const id = themes[got.index].id; fadeThemeChange(() => selectTheme(id)) }
    } },
    { title: `${t('common.appearance')} (${t(`common.appearance${appearance[0].toUpperCase()}${appearance.slice(1)}`)})`, ok: async () => {
      const all = ['light', 'dark', 'system']
      const pick = await menu({ rows: [t('common.appearanceLight'), t('common.appearanceDark'), t('common.appearanceSystem')], initial: Math.max(0, all.indexOf(appearance)) })
      // Faded across, as every theme's appearance change is.
      if (pick != null && all[pick] !== appearance) fadeThemeChange(() => setAppearance(all[pick]))
    } },
    // Not the controller's either: whether it stands in its cradle, which it then goes into or
    // comes out of on the spot, and is charged and timed as a docked controller was. Not on a phone.
    !onPhone() && { title: t('c1.controllerModeRow', { v: prefs.docked ? t('c1.docked') : t('c1.undocked') }), ok: async () => {
      const pick = await menu({ rows: [t('c1.undocked'), t('c1.docked')], initial: prefs.docked ? 1 : 0 })
      if (pick != null && (pick === 1) !== prefs.docked) writePref('docked', pick === 1 ? '1' : '0')
    } },
  ].filter(Boolean)
  // These lists keep the Music menu's keys: View Clock, nothing, View Queue.
  return <ListView node={node} title={node.title} rows={rows} soft1={{ label: t('c1.viewClock'), run: () => nav.clock(true) }} {...view} />
}

function AdvancedNode({ node, ...view }) {
  const ctx = useBrowse()
  const { t } = ctx
  const prefs = usePrefs()
  const { language, languages, selectLanguage } = useI18n()
  const [, setTick] = useState(0)
  const motion = { on: t('c1.on'), off: t('c1.off'), charge: t('c1.offWhileCharging') }
  const rows = [
    { title: t('c1.deepSleepRow', { v: span(prefs.deepSleep, t) }), ok: async () => { const p = await menu({ rows: DEEP_SLEEP.map((s) => span(s, t)), initial: Math.max(0, DEEP_SLEEP.indexOf(prefs.deepSleep)) }); if (p != null) writePref('deepSleep', DEEP_SLEEP[p]) } },
    { title: t('c1.motionRow', { v: motion[prefs.motion] }), ok: async () => { const all = ['on', 'off', 'charge']; const p = await menu({ rows: all.map((k) => motion[k]), initial: all.indexOf(prefs.motion) }); if (p != null) writePref('motion', all[p]) } },
    { title: t('c1.languageRow', { v: languages.find((l) => l.code === language)?.name || language }), ok: async () => {
      const got = await picker({ title: t('c1.languageRow', { v: languages.find((l) => l.code === language)?.name || language }), rows: languages.map((l) => l.name), initial: Math.max(0, languages.findIndex((l) => l.code === language)) })
      if (got?.index != null && languages[got.index] && languages[got.index].code !== language) { selectLanguage(languages[got.index].code); setTick((v) => v + 1) }
    } },
    { title: t('c1.turnOff'), ok: () => turnOff(t) },
    { title: t('c1.factoryReset'), ok: () => askFactoryReset(t) },
  ]
  // These lists keep the Music menu's keys: View Clock, nothing, View Queue.
  return <ListView node={node} title={node.title} rows={rows} soft1={{ label: t('c1.viewClock'), run: () => nav.clock(true) }} {...view} />
}

export const SETTINGS_NODES = { settings: SettingsNode, controller: ControllerNode, advanced: AdvancedNode }
