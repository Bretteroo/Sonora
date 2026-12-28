import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { api } from '../../frontend/src/lib/api.js'
import { APP } from '../../frontend/src/lib/meta.js'
import { zoneLabel } from '../../frontend/src/lib/timezones.js'
import { useServiceLink } from '../../frontend/src/lib/useServiceLink.js'
import { playersOf, playerLabel } from '../../frontend/src/lib/players.js'
import { useRemoveChoice } from '../../frontend/src/lib/useRemoveChoice.js'
import { useLibrarySettings } from '../../frontend/src/lib/useLibrarySettings.js'
import { useCloudAccount } from '../../frontend/src/lib/useCloudAccount.js'
import { serviceLinkedMessage } from '../../frontend/src/lib/serviceLinkedMessage.js'
import { readLibraryPrefs, writeLibraryPrefs, FOLDER_SORTS } from '../../frontend/src/lib/libraryPrefs.js'
import { canStereoPair } from '../../frontend/src/lib/rooms.js'
import ThemeChooser from '../../frontend/src/components/ThemeChooser.jsx'
import { useTheme, thumbnailFor, APPEARANCES } from '../../frontend/src/lib/theme.jsx'
import deviceGlyph from '../../frontend/src/components/DeviceGlyphs.jsx'
import SpeakerUpdateNotice from '../../frontend/src/components/SpeakerUpdateNotice.jsx'
import { versionLabel, updateForPlayer, updateNoticeText, speakerUpdateTitle, updateTitle } from '../../frontend/src/lib/version.js'
import RoomMark from './roomicons.jsx'
import { Window, Bar, Confirm, Busy, Select, Row, SetRow, SvcImg, Toggle, Slide } from './kit.jsx'
import { Page, PickerPage, SliderPop } from './pages.jsx'
import { KeyboardPage } from './Keyboard.jsx'
import { useBack } from './back.js'
import { householdOf, useSpeakerUpdates } from './house.js'
import { usePrefs, writePref, ALWAYS, NEVER, KEEP_STEPS, PLAYER_SLEEP_STEPS, SLEEP_STEPS } from './prefs.js'
import { styleOf } from './styles.js'
import StylePage from './StylePage.jsx'
import { onPhone } from './dock.jsx'
import { keySound } from './sound.js'
import Flag from './flags.jsx'
import * as G from './glyphs.jsx'
import { DOOM_TITLE } from './Doom.jsx'
import { MarqueeProvider, MarqueeText } from '../../frontend/src/lib/marquee.jsx'

// Settings: a list of what there is to set, each row leading to a list of its own, and a row
// that holds a setting showing what it is set to at its far end. A setting with a few answers
// brings them up as a list; a time comes up on a page of steppers, a level on a slider, a name
// on the keyboard, and anything that takes several steps on pages of its own. Everything is of
// the system the room in hand belongs to.

// How long, in the reader's words: 10 seconds, 1 minute, 2 hours.
function durationLabel(t, seconds) {
  if (seconds < 60) return t('c3.dur.seconds', { count: seconds })
  if (seconds === 60) return t('c3.dur.minute')
  if (seconds < 3600) return t('desk.sleep.minutes', { count: seconds / 60 })
  return t.plural('desk.sleep.hours', seconds / 3600)
}

function Screen({ title, children, page = '' }) {
  return (
    <div className="c3-setup-page" data-c3-page={page || title}>
      <header className="c3-header"><h1>{title}</h1></header>
      <div className="c3-listing">{children}</div>
    </div>
  )
}
const Go = ({ title, sub = '', lead = null, ...rest }) => <Row title={title} sub={sub} lead={lead} trail={<span className="c3-dirtag">›</span>} {...rest} />
const Switch = ({ label, checked, onChange, disabled = false }) => <Toggle label={label} on={checked} onChange={onChange} disabled={disabled} />

// The Settings row that took the controller to another program (Alarms & Timers, Scenes, Doom):
// Settings is drawn anew on the way back, and begins on that row again, as it does on the row of
// any page of Settings' own, without the wheel being seen to go there.
let awayRow = ''
/** Settings opened afresh (its key, or a page of it asked for): it begins at the top again. */
export function forgetSettingsRow() { awayRow = '' }

export default function SetupProgram({ households, zones, activeZone, page, setPage, onMessage, onLinkService, onServicesChanged, servicesVersion, onLock, onTurnOff, onRestart, onAlarms, onScenes, onDoom }) {
  const { t } = useI18n()
  const [stack, setStack] = useState([{ id: 'root' }])
  const at = stack[stack.length - 1]
  const push = useCallback((id, more = {}) => setStack((prev) => [...prev, { id, ...more }]), [])
  const pop = useCallback(() => setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev)), [])
  useBack(pop, stack.length > 1)
  // Chosen just now from the theme chooser: open on the page that holds it.
  // Or come to from Now Playing for the room in hand: its settings, or, for rooms playing
  // together, those rooms to choose one of. Back from there leaves Settings.
  useEffect(() => {
    if (!page) return
    if (page === 'root') setStack([{ id: 'root' }])
    else if (page === 'appearance') setStack([{ id: 'root' }, { id: 'controller' }, { id: 'theme' }])
    else if (page.room) setStack([{ id: 'room', uuid: page.room }])
    else if (page.rooms) setStack([{ id: 'rooms', only: page.rooms }])
    setPage('')
  }, [page]) // eslint-disable-line react-hooks/exhaustive-deps
  // The system a page is of: the one chosen on the way to it, where the house has two (an S1
  // and an S2: each keeps its own library, services, and clock), else the room in hand's.
  const several = new Set(households.map((h) => h.generation).filter(Boolean)).size > 1
  const household = (at.hh && households.find((h) => h.id === at.hh)) || (activeZone && householdOf(households, activeZone.uuid)) || households[0] || null
  // To a page that is one system's: straight there, or by way of the choice of system.
  const perSystem = (id, title) => (several ? push('system', { next: id, title }) : push(id))
  const hzone = household?.zone_uuids?.find((u) => zones[u]) || ''
  const speakerUpdates = useSpeakerUpdates(households)
  const [appUpdate, setAppUpdate] = useState(null)
  useEffect(() => { api.appUpdate().then((r) => setAppUpdate(r?.available ? r : null)).catch(() => {}) }, [])
  const pending = Boolean(household && speakerUpdates.updates[household.id]?.pending) || Boolean(appUpdate)
  const ctx = { households, zones, household, hzone, push, pop, onMessage, t, several }
  const [backTo] = useState(() => { const was = awayRow; awayRow = ''; return was })
  const away = (row, go) => () => { awayRow = row; go() }
  const begin = (row) => (backTo === row ? { 'data-autofocus': '' } : {})

  if (at.id === 'system') {
    return (
      <MarqueeProvider enabled style="bounce">
      <Screen title={at.title} page={`system:${at.next}`}>
        {households.map((h) => (
          <Go key={h.id} title={h.generation || h.id} sub={<MarqueeText>{h.zone_uuids.map((u) => zones[u]?.name).filter(Boolean).sort((a, b) => a.localeCompare(b)).join(', ')}</MarqueeText>}
              onClick={() => push(at.next, { hh: h.id })} />
        ))}
      </Screen>
      </MarqueeProvider>
    )
  }
  // Manage Music Sources: the system's library and its services, once the system is chosen.
  if (at.id === 'sources') {
    return (
      <Screen key="sources" title={several && household?.generation ? t('c3.set.manageSourcesGen', { gen: household.generation }) : t('c3.set.manageSources')}>
        <Go title={t('c3.set.manageLibrary')} onClick={() => push('library', { hh: at.hh })} />
        <Go title={t('c3.set.manageServices')} onClick={() => push('services', { hh: at.hh })} />
      </Screen>
    )
  }
  if (at.id === 'library') return <LibraryMenu {...ctx} />
  // Manage Services is the two lists of music services and nothing more: it opens straight onto
  // them, with no page between that held one row.
  if (at.id === 'services') {
    return (
      <Screen key="services" title={several && household?.generation ? t('c3.set.manageServicesGen', { gen: household.generation }) : t('c3.set.manageServices')}>
        <Go title={t('c3.set.myServices')} onClick={() => push('myServices', { hh: at.hh })} />
        <Go title={t('c3.set.availableServices')} onClick={() => push('availableServices', { hh: at.hh })} />
      </Screen>
    )
  }
  if (at.id === 'myServices') return <MyServices {...ctx} gen={several ? household?.generation || '' : ''} version={servicesVersion} onChanged={onServicesChanged} onLinkService={onLinkService} />
  if (at.id === 'availableServices') return <AvailableServices {...ctx} gen={several ? household?.generation || '' : ''} version={servicesVersion} onLinkService={onLinkService} />
  if (at.id === 'rooms') return <RoomList {...ctx} only={at.only} />
  if (at.id === 'room') return <RoomMenu {...ctx} uuid={at.uuid} />
  if (at.id === 'controller') return <ControllerMenu {...ctx} onLock={onLock} />
  if (at.id === 'controllerPower') return <ControllerPower t={t} />
  if (at.id === 'controllerAdvanced') return <ControllerAdvanced {...ctx} onTurnOff={onTurnOff} onRestart={onRestart} />
  if (at.id === 'theme') return <ThemePage />
  if (at.id === 'time') return <TimeMenu {...ctx} />
  return (
    <>
      <Screen title={t('common.settings')}>
        <Go title={t('scenes.title')} data-c3-say={t('c3.set.say.scenes')} onClick={away('scenes', onScenes)} {...begin('scenes')} />
        <Go title={t('desk.browse.alarmsTimers')} data-c3-say={t('c3.set.say.alarms')} onClick={away('alarms', onAlarms)} {...begin('alarms')} />
        <Go title={t('c3.setup.appearance')} data-c3-say={t('c3.set.say.controller')} onClick={() => push('controller')} />
        <Go title={t(pending ? 'c3.set.onlineUpdatesAvailable' : 'c3.set.onlineUpdates')} data-c3-say={t('c3.set.say.updates')} onClick={() => setStack((prev) => [...prev, { id: 'updates' }])} />
        <Go title={t('c3.set.manageSources')} data-c3-say={t('c3.set.say.sources')} onClick={() => perSystem('sources', t('c3.set.manageSources'))} />
        <Go title={t('desk.prefs.roomSettings')} data-c3-say={t('c3.set.say.rooms')} onClick={() => push('rooms')} />
        <Go title={t('desk.prefs.dateTime')} data-c3-say={t('c3.set.say.time')} onClick={() => perSystem('time', t('desk.prefs.dateTime'))} />
        <Go title={t('desk.about.title')} data-c3-say={t('c3.set.say.about')} onClick={() => push('about')} />
        <Go title={DOOM_TITLE} data-c3-say={t('c3.set.say.doom')} onClick={away('doom', onDoom)} {...begin('doom')} />
      </Screen>
      {at.id === 'about' && <AboutPage households={households} zones={zones} appUpdate={appUpdate} onClose={pop} />}
      {at.id === 'updates' && <UpdatesPage households={households} zones={zones} updates={speakerUpdates} appUpdate={appUpdate} onClose={pop} onMessage={onMessage} />}
    </>
  )
}

// --- the music library ---------------------------------------------------------------------

const ALBUM_ARTIST_OPTIONS = ['ITUNES', 'WMP', 'NONE']
function clockLabel(hhmm, language) {
  const [h, m] = String(hhmm || '02:00').split(':').map(Number)
  return new Date(2024, 0, 1, h || 0, m || 0).toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })
}
const twelveHour = (language) => Boolean(new Intl.DateTimeFormat(language, { hour: 'numeric' }).resolvedOptions().hour12)

function LibraryMenu({ households, household, t, several }) {
  const { language } = useI18n()
  const lib = useLibrarySettings(households, { section: 'library', initial: household?.id || null })
  useEffect(() => { if (household && lib.activeTab !== household.id) lib.setTab(household.id) }, [household?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [prefs, setPrefs] = useState(readLibraryPrefs)
  const [open, setOpen] = useState('')
  const data = lib.data
  return (
    <>
      <Screen title={several && household?.generation ? t('c3.set.manageLibraryGen', { gen: household.generation }) : t('c3.set.manageLibrary')}>
        {!data && !lib.error && <Busy label={t('desk.browse.loading')} />}
        {lib.error && <p className="c3-error">{lib.error}</p>}
        {data && (
          <>
            <Go title={t('c3.set.librarySetup')} onClick={() => setOpen('shares')} />
            <Row title={t(data.indexing ? 'c3.set.updatingIndex' : 'desk.library.updateNow')} disabled={data.indexing || lib.busy} onClick={() => setOpen('scan')} />
            <Switch label={t('c3.set.scheduleIndex')} checked={lib.scheduled} disabled={lib.busy} onChange={(on) => lib.apply({ daily_refresh: on ? `${lib.scheduleTime}:00` : '' })} />
            <Row title={`${t('c3.set.indexTime')} (${clockLabel(lib.scheduleTime, language)})`} disabled={!lib.scheduled || lib.busy} onClick={() => setOpen('time')} />
            <SetRow label={t('c3.set.compilations')} disabled={lib.busy}
                    value={ALBUM_ARTIST_OPTIONS.includes(data.album_artist_option) ? data.album_artist_option : 'WMP'}
                    shown={t(`desk.library.group.${ALBUM_ARTIST_OPTIONS.includes(data.album_artist_option) ? data.album_artist_option : 'WMP'}`)}
                    options={ALBUM_ARTIST_OPTIONS.map((o) => ({ value: o, label: t(`desk.library.group.${o}`) }))}
                    onPick={(next) => lib.apply({ album_artist_option: next })} />
            <Switch label={t('c3.set.contributing')} checked={prefs.contributing} onChange={(on) => setPrefs(writeLibraryPrefs({ contributing: on }))} />
            <SetRow label={t('c3.sortFoldersBy')} shown={t(`desk.library.sort.${prefs.folderSort}`)} value={prefs.folderSort}
                    options={FOLDER_SORTS.map((o) => ({ value: o, label: t(`desk.library.sort.${o}`) }))}
                    onPick={(next) => setPrefs(writeLibraryPrefs({ folderSort: next }))} />
            {data.index_error && <p className="c3-error">{t('desk.library.indexError', { error: data.index_error })}</p>}
          </>
        )}
      </Screen>
      {open === 'shares' && <SharesPage lib={lib} title={several && household?.generation ? t('c3.set.librarySetupGen', { gen: household.generation }) : t('c3.set.librarySetup')} onClose={() => setOpen('')} />}
      {open === 'scan' && (
        <Confirm title={t('c3.set.scanAsk')} action={t('c3.set.scanNow')} onClose={() => setOpen('')}
                 onConfirm={() => { setOpen(''); lib.apply({ refresh: true }) }} />
      )}
      {open === 'time' && (
        <PickerPage title={t('c3.set.indexTime')} value={lib.scheduleTime} hour12={twelveHour(language)} onClose={() => setOpen('')}
                    onDone={(time) => { setOpen(''); lib.apply({ daily_refresh: `${time}:00` }) }} />
      )}
    </>
  )
}

// Music Library Setup: the shared folders the system reads its music from, each a row of the
// lens like the one that adds another, so all of them follow its arc. A press on one offers to
// remove it.
function SharesPage({ lib, title, onClose }) {
  const { t } = useI18n()
  const [step, setStep] = useState('')
  const [removing, setRemoving] = useState(null)
  const name = (s) => s.path || s.title || ''
  if (step === 'how') {
    return (
      <Page key="how" title={t('c3.set.addShare')} text={t('c3.set.addShareHow')} onClose={() => setStep('')} nav={[{ pos: 'l', back: true, onPress: () => setStep('') }]}
            options={[{ label: t('c3.set.enterShare'), onPick: () => setStep('type') }]} />
    )
  }
  if (step === 'type') {
    return (
      <KeyboardPage fields={[{ prompt: t('c3.set.sharePath') }, { prompt: t('c3.set.shareUser') }, { prompt: t('c3.set.sharePass'), secret: true }]}
                    doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('c3.space')} onBack={() => setStep('how')}
                    onDone={([path, user, pass]) => { lib.apply({ add_path: path, add_username: user, add_password: pass }); setStep('added') }} />
    )
  }
  if (step === 'added') {
    return <Page key="added" title={t('c3.set.addShare')} text={t('c3.set.shareAdded')} onClose={() => setStep('')} options={[{ label: t('common.done'), onPick: () => setStep('') }]} />
  }
  return (
    <Page key="shares" title={title} onClose={onClose} list>
      <p className="c3-wiz-sub">{t('c3.set.sharesHead')}</p>
      <div className="c3-wiz-options">
        {lib.shares.map((s) => {
          const going = lib.removingPhase(s)
          return (
            <button key={s.id} type="button" className="c3-lens-row" disabled={Boolean(going) || lib.busy}
                    onClick={() => setRemoving(s)}>
              <span className="c3-row-lead" aria-hidden="true"><G.Folder size={22} /></span>
              <span className="c3-row-text"><span className="c3-row-title">{name(s)}</span>
                {going && <span className="c3-row-sub">{t('desk.library.removing')}</span>}</span>
            </button>
          )
        })}
        {lib.pending.map((p) => (
          <div key={p.path} className="c3-lens-row" role="status">
            <span className="c3-row-lead" aria-hidden="true"><G.Folder size={22} /></span>
            <span className="c3-row-text"><span className="c3-row-title">{p.path}</span>
              <span className="c3-row-sub">{p.state === 'failed' ? (p.hint || t('desk.library.addFailedWhy')) : p.state === 'indexing' ? t('c3.set.updatingIndex') : t('desk.library.adding')}</span></span>
          </div>
        ))}
        <button type="button" className="c3-lens-row c3-row-add" disabled={lib.busy} onClick={() => setStep('how')}>
          <span className="c3-row-lead" aria-hidden="true"><G.Plus size={22} /></span>
          <span className="c3-row-text"><span className="c3-row-title">{t('c3.set.addShare')}</span></span>
        </button>
      </div>
      {removing && (
        <Confirm title={t('desk.library.removeBody', { folder: name(removing) })} action={t('desk.library.remove')} disabled={lib.busy}
                 onConfirm={() => { lib.remove(removing); setRemoving(null) }} onClose={() => setRemoving(null)} />
      )}
    </Page>
  )
}

// --- music services ---------------------------------------------------------------------------

function useServiceLists(household, version) {
  const { servicesEpoch } = useSystem()
  const [lists, setLists] = useState(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let canceled = false
    api.services().then((r) => {
      if (canceled) return
      const all = r.households || []
      const hh = all.find((h) => h.household === household?.id) || all[0]
      const logos = {}
      for (const each of all) for (const svc of each.in_use || []) if (svc.icon && svc.id != null) logos[svc.id] = svc.icon
      const used = new Set((hh?.in_use || []).map((s) => s.id))
      setLists({
        mine: [...(hh?.in_use || [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || (a.nickname || '').localeCompare(b.nickname || '')),
        available: (hh?.available || []).filter((s) => !used.has(s.id) || s.auth !== 'Anonymous')
          .map((s) => ({ ...s, icon: s.icon || logos[s.id] || '', in_use: used.has(s.id) })).sort((a, b) => a.name.localeCompare(b.name)),
      })
    }).catch(() => { if (!canceled) setLists({ mine: [], available: [] }) })
    return () => { canceled = true }
  }, [household?.id, version, servicesEpoch, tick])
  return { lists, reload: () => setTick((v) => v + 1) }
}
const serviceMark = (s) => <span className="c3-source-icon">{s.icon ? <SvcImg src={s.icon} /> : <span className="c3-initials">{s.initials}</span>}</span>

function MyServices({ household, hzone, t, version, onChanged, onLinkService, onMessage, gen = '' }) {
  const { lists, reload } = useServiceLists(household, version)
  const [picked, setPicked] = useState(null)
  const [removing, setRemoving] = useState(null)
  return (
    <>
      <Screen title={gen ? t('c3.set.myServicesGen', { gen }) : t('c3.set.myServices')}>
        {!lists ? <Busy label={t('desk.browse.loading')} />
          : lists.mine.length === 0 ? <p className="c3-announce">{t('c3.services.none')}</p>
          : lists.mine.map((s) => (
            <Row key={`${s.id}-${s.account_id ?? ''}`} lead={serviceMark(s)} title={s.name} sub={s.nickname && s.nickname !== s.name ? s.nickname : ''}
                 trail={<span className="c3-dirtag">›</span>} onClick={() => setPicked(s)} />
          ))}
      </Screen>
      {picked && !removing && (
        <Page title={picked.name} text={t('c3.set.selectFollowing')} onClose={() => setPicked(null)}
              options={[
                picked.auth !== 'Anonymous' && { label: t('desk.prefs.reauthorize'), onPick: () => { const s = picked; setPicked(null); onLinkService?.({ sid: s.id, householdId: household?.id, name: s.name, account: s.account_id ?? '', auth: s.auth, reauthorize: Boolean(s.sonora_linked) }) } },
                { label: t('c3.set.deleteAccount'), onPick: () => setRemoving(picked) },
              ]} />
      )}
      {removing && (
        <RemoveService service={removing} zone={hzone} gen={household?.generation} onClose={() => { setRemoving(null); setPicked(null) }}
                       onDone={() => { reload(); onChanged?.(); onMessage?.(t('c3.serviceRemoved', { service: removing.name })) }} />
      )}
    </>
  )
}

// Delete Account: asked first, then done, then said. Where the service is both linked here
// and on the Sonos system, the page asks which of the two it should go from.
export function RemoveService({ service, zone, gen, onClose, onDone }) {
  const { t } = useI18n()
  const [state, setState] = useState('ask')
  const c = useRemoveChoice({ sid: service.id, zone, accountId: service.account_id ?? '', sonoraLinked: service.sonora_linked, onSystem: service.on_system, onDone: () => { setState('done'); onDone() } })
  const run = useRef(false)
  // The choice is made by the key pressed; the removal starts once the choice has settled.
  useEffect(() => { if (state === 'going' && !run.current) { run.current = true; c.submit() } }, [state, c.sonora, c.sonos]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c.error) setState('failed') }, [c.error])
  if (state === 'going') return <Page title={service.name} text={t('c3.set.removing')} onClose={onClose} nav={[]} />
  if (state === 'done') return <Page title={service.name} text={t('c3.set.removed')} onClose={onClose} options={[{ label: t('common.done'), onPick: onClose }]} />
  if (state === 'failed') return <Page title={service.name} text={t('services.removeFailed', { service: service.name, error: c.error })} onClose={onClose} />
  const only = (sonora, sonos) => () => { c.setSonora(sonora); c.setSonos(sonos); setState('going') }
  return (
    <Page title={service.name} onClose={onClose}
          text={c.single ? t('c3.set.removeAsk', { service: service.name }) : t('services.removeChoose', { service: service.name })}
          options={c.single ? [{ label: t('desk.grouping.noneYes'), onPick: () => setState('going') }, { label: t('scenes.quiet.no'), onPick: onClose }]
            : [{ label: `${t('services.removeSonora')} + ${t('services.removeSonos', { gen })}`, onPick: only(true, true) },
               { label: t('services.removeSonora'), sub: t('services.removeSonoraSub'), onPick: only(true, false) },
               { label: t('services.removeSonos', { gen }), sub: t('services.removeSonosSub'), onPick: only(false, true) }]} />
  )
}

function AvailableServices({ household, t, version, onLinkService, gen = '' }) {
  const { lists } = useServiceLists(household, version)
  return (
    <Screen title={gen ? t('c3.set.availableServicesGen', { gen }) : t('c3.set.availableServices')}>
      {!lists ? <Busy label={t('desk.browse.loading')} /> : <ServiceRows services={lists.available} t={t} onPick={(svc) => onLinkService?.({ sid: svc.id, name: svc.name, householdId: household?.id, auth: svc.auth, icon: svc.icon })} />}
    </Screen>
  )
}

// The services that can be added: a logo, the name, and how it signs in.
export function ServiceRows({ services, onPick, t }) {
  return services.map((svc) => {
    const unpairable = svc.pairable === false
    return (
      <Row key={svc.id} lead={serviceMark(svc)} title={svc.name} disabled={unpairable}
           sub={unpairable ? t('desk.add.appOnly') : svc.in_use ? t('desk.add.another') : t(`desk.add.auth.${svc.auth}`)}
           onClick={() => { if (!unpairable) onPick(svc) }} />
    )
  })
}

// Adding a service, or signing one in again. The controller has no browser: the service's
// own page is opened on a computer or a phone, with the code shown here, and this page goes on
// by itself once the service says the account is linked.
export function LinkServiceWindow({ households, preset, onClose, onLinked }) {
  const { t } = useI18n()
  const { zones } = useSystem()
  const presetZone = (households.find((h) => h.id === preset.householdId)?.zone_uuids || []).find((u) => zones[u]) || ''
  const link = useServiceLink({ onLinked, openBrowser: false })
  const name = preset.name
  const title = name
  const begin = () => link.start({ id: preset.sid, name, auth: preset.auth }, presetZone, preset.account || '', Boolean(preset.reauthorize))
  const done = [{ label: t('common.done'), onPick: onClose }]
  // The service's own picture, large, on every page of the way, as the list it was chosen from
  // showed it. Beside the wide pages' words it stands at the right and they go round it.
  const art = (side) => preset.icon ? <span className="c3-preview-pic c3-link-art" data-logo="" data-side={side || undefined}><SvcImg src={preset.icon} /></span> : null
  if (link.status === 'idle') {
    return (
      <Page title={title} onClose={onClose} className="c3-linkstart"
            options={[{ label: t(preset.reauthorize ? 'desk.prefs.reauthorize' : 'c3.link.setUp', { service: name }), disabled: !presetZone, onPick: begin }]}>
        {art(false)}
        <p className="c3-link-name"><strong>{name}</strong></p>
        {preset.auth && <p>{t(`desk.add.auth.${preset.auth}`)}</p>}
      </Page>
    )
  }
  const words = (text) => <>{art(true)}{String(text).split('\n').map((line, i) => (line ? <p key={i}>{line}</p> : <p key={i} className="c3-wiz-gap" />))}</>
  if (link.status === 'starting') return <Page title={title} onClose={onClose}>{words(t(preset.auth === 'Anonymous' ? 'desk.add.linking' : 'desk.add.starting', { service: name }))}</Page>
  if (link.status === 'needsApp') return <Page title={title} onClose={onClose}>{words(t('desk.add.needsApp', { service: name }))}</Page>
  if (link.status === 'failed') return <Page title={title} onClose={onClose}>{words(t('desk.add.failed', { service: name, error: link.error }))}</Page>
  if (link.status === 'done') {
    const said = serviceLinkedMessage(t, { name, zone: link.chosen?.zone, households, registered: link.registered })
    return <Page title={title} onClose={onClose} options={done}>{art(false)}{said.text.replace('{link}', said.linkText).split('\n').map((line, i) => (line ? <p key={i}>{line}</p> : <p key={i} className="c3-wiz-gap" />))}</Page>
  }
  // Waiting: the code, where to take it, and that this page will go on by itself.
  return (
    <Page title={title} onClose={onClose}>
      {art(true)}
      {link.link?.show_link_code ? (
        <>
          <p>{t('c3.link.enterCode')}</p>
          <p className="c3-wiz-code">{link.link.link_code}</p>
          <p>{t('c3.link.visit')}</p>
        </>
      ) : <p>{t('c3.link.visitOnly')}</p>}
      {/* The one place a finger reaches past the keys: the controller has no browser, but the
          screen it is drawn on does, so the address opens in a new tab when clicked. */}
      <p className="c3-wiz-strong">{link.link?.reg_url && <a className="c3-wiz-link" href={link.link.reg_url} target="_blank" rel="noopener noreferrer" data-c3-skip="">{link.link.reg_url}</a>}</p>
      <p className="c3-wiz-gap" />
      <p>{t('c3.link.refresh', { service: name })}</p>
    </Page>
  )
}

// --- rooms ---------------------------------------------------------------------------------------

// Every room of every system, whatever room is in hand: a room's settings are its own, and the
// controller is one controller for the whole house. Where the house has both S1 and S2 rooms,
// each room says which it is; a house that is all one or all the other has nothing to tell apart.
function RoomList({ zones, households, push, t, only = null }) {
  // `only`: the rooms of one group, come to from Now Playing.
  const rooms = Object.values(zones).filter((z) => !z.local && (!only || only.includes(z.uuid))).sort((a, b) => a.name.localeCompare(b.name))
  const several = new Set(households.map((h) => h.generation).filter(Boolean)).size > 1
  return (
    <Screen title={t('desk.prefs.roomSettings')}>
      {rooms.map((room) => (
        <Row key={room.uuid} lead={<span className="c3-zone-icon c3-zone-icon-s"><RoomMark uri={room.room_icon} size={38} /></span>} title={room.name}
             sub={several ? householdOf(households, room.uuid)?.generation || '' : ''}
             trail={<span className="c3-dirtag">›</span>} onClick={() => push('room', { uuid: room.uuid })} />
      ))}
    </Screen>
  )
}

// The names the controller offers for a room, each with the picture the speakers keep beside
// it: choosing one gives the room both. A name typed by hand leaves the picture as it is.
const ROOM_NAMES = [['bathroom'], ['bedroom'], ['den'], ['dining'], ['family'], ['foyer'], ['garage'], ['garden'], ['guestroom'], ['hallway'], ['kitchen'],
  ['library'], ['living'], ['lounge', 'living'], ['masterbedroom'], ['media'], ['office'], ['patio'], ['playroom'], ['pool'], ['portable'], ['tvroom']]

// What a room's own speakers add to its sound, by the name the speakers give each, in the order
// Music Equalization lists them: a level with its range, a switch, or a choice of a few. Each is
// offered only where the room reports it.
const EQ_EXTRAS = [
  ['level', 'HeightChannelLevel', 'desk.room.heightLevel', -10, 10],
  ['switch', 'SubEnable', 'desk.room.sub'],
  ['level', 'SubGain', 'desk.room.subLevel', -15, 15],
  ['choice', 'SubPolarity', 'desk.room.subPhase', [[0, '0°'], [1, '180°']]],
  ['switch', 'SurroundEnable', 'desk.room.surround'],
  ['level', 'SurroundLevel', 'desk.room.surroundLevel', -15, 15],
  ['level', 'MusicSurroundLevel', 'desk.room.musicSurroundLevel', -15, 15],
  ['choice', 'AudioDelayLeftRear', 'desk.room.surroundDistanceLeft', [[0, 'desk.room.distanceFar'], [1, 'desk.room.distanceMid'], [2, 'desk.room.distanceNear']]],
  ['choice', 'AudioDelayRightRear', 'desk.room.surroundDistanceRight', [[0, 'desk.room.distanceFar'], [1, 'desk.room.distanceMid'], [2, 'desk.room.distanceNear']]],
  ['level', 'AudioDelay', 'desk.room.audioDelay', 0, 5],
  ['switch', 'NightMode', 'desk.room.nightSound'],
  ['switch', 'DialogLevel', 'desk.room.speech'],
]
const SPEECH_LEVELS = [[1, 'desk.room.levelLow'], [2, 'desk.room.levelMedium'], [3, 'desk.room.levelHigh'], [4, 'desk.room.levelMax']]

// A product's picture: its own render, as Sonora keeps it (fetched from Sonos once, by the
// backend, and served from there); the small icon the player serves of itself where there is no
// render of the model or it would not come; and Sonora's own drawing of the product last.
function ProductPicture({ uuid, facts, model }) {
  const sources = [facts?.picture, api.playerIcon(uuid)].filter(Boolean)
  const [failed, setFailed] = useState(0)
  useEffect(() => setFailed(0), [facts?.picture])
  const src = sources[failed]
  // A new color's picture is loaded first, then crossfades in over the old one, which goes once
  // it has faded out.
  const [shown, setShown] = useState(src)
  const [prev, setPrev] = useState('')
  useEffect(() => {
    if (!src || src === shown) return undefined
    if (!shown) { setShown(src); return undefined }
    let live = true
    const next = new Image()
    next.onload = () => { if (live) { setPrev(shown); setShown(src) } }
    next.onerror = () => { if (live) setFailed((n) => n + 1) }
    next.src = src
    return () => { live = false }
  }, [src, shown])
  if (facts === undefined) return null
  if (!src) { const Drawing = deviceGlyph(model); return <Drawing width={120} height={120} /> }
  const icon = api.playerIcon(uuid)
  const drawn = shown || src
  return (
    <span className="c3-pic-swap">
      <img key={drawn} data-render={drawn !== icon ? '' : undefined} src={drawn} alt="" onError={() => setFailed((n) => n + 1)} />
      {prev && <img key={`out|${prev}`} className="c3-pic-out" data-render={prev !== icon ? '' : undefined} src={prev} alt="" onAnimationEnd={() => setPrev('')} />}
    </span>
  )
}

function RoomMenu({ uuid, zones, households, t }) {
  const { zoneList, actions } = useSystem()
  const zone = zones[uuid]
  const [extras, setExtras] = useState(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState('')
  useEffect(() => {
    let canceled = false
    setExtras(null)
    api.roomSettings(uuid).then((r) => { if (!canceled) setExtras(r) }).catch(() => { if (!canceled) setExtras({ eq: {} }) })
    return () => { canceled = true }
  }, [uuid])
  // What the product says of itself (its model, its color, and where its picture is), for the
  // left of the page: undefined until it has answered, null if it will not.
  const [facts, setFacts] = useState(undefined)
  useEffect(() => {
    let canceled = false
    setFacts(undefined)
    api.playerDetails(uuid).then((r) => { if (!canceled) setFacts(r || null) }).catch(() => { if (!canceled) setFacts(null) })
    return () => { canceled = true }
  }, [uuid])
  // A pair's other half answers for itself: the two can be of different colors.
  const halves = (householdOf(households, uuid)?.players || []).filter((p) => p.zone === uuid)
  const otherId = halves.find((p) => p.uuid !== uuid)?.uuid || ''
  const [otherFacts, setOtherFacts] = useState(undefined)
  // The speakers the room is made of, each with its own answer: a pair's halves left then right,
  // each told by its L or R, as each has its own color, serial, limit, and version.
  const sides = otherId
    ? [...halves].sort((a, b) => (a.role || '').localeCompare(b.role || ''))
        .map((p) => (p.uuid === uuid ? { id: p.uuid, role: p.role, f: facts, set: setFacts } : { id: p.uuid, role: p.role, f: otherFacts, set: setOtherFacts }))
    : [{ id: uuid, role: '', f: facts, set: setFacts }]
  const tag = (name, role) => (role ? `${name} (${role})` : name)
  useEffect(() => {
    let canceled = false
    setOtherFacts(undefined)
    if (otherId) api.playerDetails(otherId).then((r) => { if (!canceled) setOtherFacts(r || null) }).catch(() => { if (!canceled) setOtherFacts(null) })
    return () => { canceled = true }
  }, [otherId])
  if (!zone) return <Screen title={t('desk.prefs.roomSettings')} />
  // Nothing of the page is shown until all of it can be: its rows are what the room reports,
  // and drawn as each answer came they arrived a few at a time.
  if (!extras || facts === undefined) return <Screen title={zone.name}><Busy label={t('desk.browse.loading')} /></Screen>
  const apply = async (patch) => {
    setBusy(true)
    try { const next = await api.setRoomSettings(uuid, patch); if (next) setExtras(next) } catch { /* the notice carries it */ }
    setBusy(false)
  }
  const eq = extras?.eq || {}
  const has = (key) => Boolean(extras) && key in extras
  const base = (model) => (model || '').replace(/ \(Gen \d\)$/, '')
  // A pair is two of one model in one system.
  const home = householdOf(households, uuid)
  const candidates = zoneList.filter((z) => z.uuid !== zone.uuid && (!home || home.zone_uuids.includes(z.uuid)) && !z.paired && base(z.model) === base(zone.model) && canStereoPair(z) && canStereoPair(zone))
  return (
    <>
      <Screen title={zone.name}>
        {/* What the room is made of, at the left: the product's picture, twice over for a pair,
            and its model and color under it. */}
        <div className="c3-room-pic" aria-hidden="true" data-pair={zone.paired || undefined}>
          <span className="c3-room-pic-art">
            {/* Each half of a pair drawn from its own answer, left then right, as each can be of
                its own color. */}
            {(zone.paired && !otherId ? [...sides, ...sides] : sides)
              .map(({ id, f }, i) => <ProductPicture key={`${i}|${id}`} uuid={id} facts={f} model={zone.model} />)}
          </span>
          <span className="c3-room-pic-name">{[facts?.model || zone.model, otherId ? '' : facts?.color].filter(Boolean).join(' · ')}</span>
          {/* And what the product says of itself, as the system's own details list it. */}
          <dl className="c3-room-facts">
            {sides.flatMap(({ id, role, f }) => [
              [tag(t('desk.about.serial'), role), f?.serial || (id === uuid ? zone.serial : '')],
              [tag(t('c3.room.color'), role), f ? f.color || t('c3.room.colorUnknown') : ''],
              [tag(t('c3.room.maxVolume'), role), f?.max_volume != null ? `${f.max_volume}%` : ''],
              [tag(t('desk.about.version'), role), [f?.generation, versionLabel(f?.display_version || zone.display_version, f?.software_version || zone.software_version)].filter(Boolean).join(' ')],
            ]).filter(([, value]) => value).map(([name, value]) => <React.Fragment key={name}><dt>{name}</dt><dd>{value}</dd></React.Fragment>)}
          </dl>
        </div>
        <Row title={`${t('desk.prefs.roomName')} (${zone.name})`} onClick={() => setOpen('name')} />
        {/* The picture the speakers keep for the room: shown at the row's end, and changed from a list. */}
        <button type="button" className="c3-lens-row" onClick={() => setOpen('icon')}>
          <span className="c3-row-text"><span className="c3-row-title">{t('c3.set.roomIcon')}</span></span>
          <span className="c3-row-trail c3-room-icon"><RoomMark uri={zone.room_icon} size={30} /></span>
        </button>
        <Switch label={t(zone.paired ? 'c3.set.statusLights' : 'c3.set.statusLight')} checked={Boolean(extras?.status_light)} disabled={!extras || busy} onChange={(on) => apply({ status_light: on })} />
        <Go title={t('c3.set.musicEq')} onClick={() => setOpen('eq')} />
        {/* A product that does not say what color it is (an older board) is told here, from the
            colors its model came in; its picture is then of that color. */}
        {/* Each half of a pair is told on its own row, by its L or R. */}
        {sides.map(({ id, role, f, set }) => f && f.online !== false && !f.color_reported && f.colors?.length > 0 && (
          <SetRow key={id} label={tag(t('c3.room.color'), role)} shown={f.colors.find((c) => c.key === f.color_choice)?.name || t('c3.room.colorUnknown')} value={f.color_choice || ''}
                  options={[...(f.color_choice ? [] : [{ value: '', label: t('c3.room.colorUnknown') }]), ...f.colors.map((c) => ({ value: c.key, label: c.name }))]}
                  onPick={(next) => api.setPlayerColor(id, next).then((r) => set(r || null)).catch(() => {})} />
        ))}
        {has('line_in_level') && (
          <>
            <Row title={`${t('desk.room.lineInName')} (${extras.line_in_name || ''})`} onClick={() => setOpen('lineInName')} />
            <SetRow label={t('desk.room.lineInLevel')} shown={t('c3.set.level', { n: extras.line_in_level })} value={String(extras.line_in_level)} disabled={busy}
                    options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: t('c3.set.level', { n: i + 1 }) }))}
                    onPick={(next) => apply({ line_in_level: Number(next) })} />
          </>
        )}
        {has('autoplay_room') && (
          <>
            <SetRow label={t('desk.room.autoplayRoom')} shown={zones[extras.autoplay_room]?.name || t('desk.room.autoplayOff')} value={extras.autoplay_room || ''} data-on={extras.autoplay_room ? '' : undefined} disabled={busy}
                    options={[{ value: '', label: t('desk.room.autoplayOff') }, ...zoneList.filter((z) => !z.local).map((z) => ({ value: z.uuid, label: z.name }))]}
                    onPick={(next) => apply({ autoplay_room: next })} />
            {/* Rows a setting brings out open under it and close back into it. */}
            <Slide open={Boolean(extras.autoplay_room)}>
              <Switch label={t('desk.room.autoplayLinked')} checked={Boolean(extras.autoplay_linked)} disabled={busy} onChange={(on) => apply({ autoplay_linked: on })} />
              <Switch label={t('desk.room.autoplayUseVolume')} checked={Boolean(extras.autoplay_use_volume)} disabled={busy} onChange={(on) => apply({ autoplay_use_volume: on })} />
              <Slide open={Boolean(extras.autoplay_room && extras.autoplay_use_volume)}>
                <Row title={t('desk.room.autoplayVolume')} onClick={() => setOpen('autoplayVolume')} />
              </Slide>
            </Slide>
          </>
        )}
        {has('tv_autoplay') && <Switch label={t('desk.room.tvAutoplay')} checked={Boolean(extras.tv_autoplay)} disabled={busy} onChange={(on) => apply({ tv_autoplay: on })} />}
        {has('tv_autoplay') && (
          <Slide open={Boolean(extras.tv_autoplay)}>
            <Switch label={t('desk.room.tvUngroup')} checked={Boolean(extras.tv_autoplay_ungroup)} disabled={busy} onChange={(on) => apply({ tv_autoplay_ungroup: on })} />
          </Slide>
        )}
        {has('ir_light') && <Switch label={t('desk.room.irLight')} checked={Boolean(extras.ir_light)} disabled={busy} onChange={(on) => apply({ ir_light: on })} />}
        {has('ir_repeater') && <Switch label={t('desk.room.irRepeater')} checked={Boolean(extras.ir_repeater)} disabled={busy} onChange={(on) => apply({ ir_repeater: on })} />}
        {zone.paired ? <Row title={t('desk.room.separate')} onClick={() => setOpen('separate')} />
          : canStereoPair(zone) ? <Row title={t('desk.room.createPair')} onClick={() => setOpen('pair')} /> : null}
      </Screen>
      {open === 'name' && (
        <Page title={t('desk.prefs.roomName')} list onClose={() => setOpen('')}
              options={[
                { key: 'new', label: t('c3.room.enterNew'), lead: <G.Edit size={22} />, onPick: () => setOpen('typeName') },
                ...ROOM_NAMES.map(([key, icon = key]) => {
                  const label = t(`c3.room.${key}`)
                  return { key, label, current: label === zone.name, onPick: () => { setOpen(''); apply({ name: label !== zone.name ? label : undefined, icon: `x-rincon-roomicon:${icon}` }) } }
                }),
              ]} />
      )}
      {open === 'icon' && (
        <Page title={t('c3.set.roomIcon')} list onClose={() => setOpen('')} className="c3-iconlist"
              options={ROOM_NAMES.filter(([key, icon = key]) => icon === key).map(([key]) => {
                const uri = `x-rincon-roomicon:${key}`
                return { key, label: t(`c3.room.${key}`), lead: <RoomMark uri={uri} size={34} />, current: zone.room_icon === uri, onPick: () => { setOpen(''); if (zone.room_icon !== uri) apply({ icon: uri }) } }
              })} />
      )}
      {open === 'typeName' && (
        <KeyboardPage fields={[{ prompt: t('c3.queue.enterNew'), initial: zone.name }]} doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('c3.space')}
                      onBack={() => setOpen('name')} onDone={([name]) => { setOpen(''); if (name && name !== zone.name) actions.rename(uuid, name) }} />
      )}
      {open === 'lineInName' && (
        <KeyboardPage fields={[{ prompt: t('desk.room.lineInName'), initial: extras?.line_in_name || '' }]} doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('c3.space')}
                      onBack={() => setOpen('')} onDone={([name]) => { setOpen(''); if (name && name !== extras?.line_in_name) apply({ line_in_name: name }) }} />
      )}
      {open === 'autoplayVolume' && <SliderPop title={t('desk.room.autoplayVolume')} value={extras?.autoplay_volume ?? 0} onClose={() => setOpen('')} onCommit={(v) => apply({ autoplay_volume: v })} />}
      {open === 'eq' && <EqWindow zone={zone} extras={extras} busy={busy} apply={apply} onClose={() => setOpen('')} />}
      {open === 'separate' && (
        <Confirm title={t('desk.room.separateBody', { room: zone.name })} action={t('desk.room.separate')}
                 onConfirm={() => { setOpen(''); actions.separateStereoPair(uuid) }} onClose={() => setOpen('')} />
      )}
      {open === 'pair' && (
        <Page title={t('desk.room.stereoPair')} onClose={() => setOpen('')} text={candidates.length ? t('desk.room.pairWith') : t('c3.noPairCandidates')}
              options={candidates.map((z) => ({ label: z.name, onPick: () => setOpen(`pair:${z.uuid}`) }))} />
      )}
      {open.startsWith('pair:') && zones[open.slice(5)] && (
        <Confirm title={t('desk.room.pairBody', { left: zone.name, right: zones[open.slice(5)].name })} action={t('desk.room.createPair')}
                 onConfirm={() => { const right = open.slice(5); setOpen(''); actions.createStereoPair(uuid, right) }} onClose={() => setOpen('')} />
      )}
    </>
  )
}

// The middle of a level is marked, and a drag that ends near it settles on it.
const detentOf = (min, max) => Math.max(1, (max - min) / 40)
const settle = (raw, mid, detent) => (Math.abs(raw - mid) < detent ? mid : Math.round(raw))
const stepOf = (raw, min, max) => (min + max === 0 ? settle(raw, 0, detentOf(min, max)) : Math.round(raw))
function Tone({ label, value, min, max, onChange, minLabel = '-', maxLabel = '+' }) {
  const sent = useRef(value)
  const commit = (raw) => { const n = stepOf(raw, min, max); if (n !== sent.current) { sent.current = n; onChange(n) } }
  useEffect(() => { sent.current = value }, [value])
  return (
    <div className="c3-tone">
      <span className="c3-tone-label">{label}</span>
      <span className="c3-tone-end">{minLabel}</span>
      <Bar min={min} max={max} step={0.05} value={value} label={label} onCommit={commit} center={min + max === 0} />
      <span className="c3-tone-end">{maxLabel}</span>
    </div>
  )
}

// Music Equalization: bass, treble, and balance on sliders, loudness on or off, then whatever
// the room's own speakers add (a soundbar's height, its sub and surrounds, its settings for the
// television; Trueplay; the touch controls), and a last row that puts the first four back as they
// came. Each takes effect as it is set; Back leaves the page.
function EqWindow({ zone, extras, busy, apply, onClose }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const uuid = zone.uuid
  const [ask, setAsk] = useState(false)
  if (zone.fixed_output) return <Page title={t('c3.set.musicEq')} text={t('desk.prefs.eqFixed')} onClose={onClose} />
  const eq = extras?.eq || {}
  const flag = (key, label, on, set) => <Toggle key={key} label={label} on={on} disabled={busy} onChange={set} />
  const name = (text) => (text.startsWith('desk.') ? t(text) : text)
  return (
    <Window kind="panel" navStyle="settings" title={t('c3.set.musicEq')} onClose={onClose} className="c3-wiz c3-roomsettings c3-eq">
      <header className="c3-wiz-head"><h2>{`${t('c3.set.musicEq')} - ${zone.name}`}</h2></header>
      <div className="c3-window-body c3-lens" data-tab="sound" data-balance={zone.has_balance !== false || undefined}>
        <div className="c3-stack">
          <Tone label={t('desk.prefs.bass')} value={zone.bass ?? 0} min={-10} max={10} onChange={(v) => actions.setTone(uuid, { bass: v })} />
          <Tone label={t('desk.prefs.treble')} value={zone.treble ?? 0} min={-10} max={10} onChange={(v) => actions.setTone(uuid, { treble: v })} />
          {zone.has_balance !== false && (
            <Tone label={t('desk.prefs.balance')} value={zone.balance ?? 0} min={-100} max={100} minLabel={t('desk.prefs.left')} maxLabel={t('desk.prefs.right')} onChange={(v) => actions.setTone(uuid, { balance: v })} />
          )}
          {/* Loudness is a row like the rest: a press turns it on or off, and it says which. */}
          <Toggle label={t('desk.prefs.loudness')} on={Boolean(zone.loudness)} onChange={(on) => actions.setTone(uuid, { loudness: on })} />
          {EQ_EXTRAS.filter(([, key]) => key in eq).map(([kind, key, label, a, b]) => (
            kind === 'level' ? <Tone key={key} label={t(label)} value={eq[key] ?? 0} min={a} max={b} minLabel={a < 0 ? '-' : ''} maxLabel={a < 0 ? '+' : ''} onChange={(v) => apply({ eq: { [key]: v } })} />
              : kind === 'switch' ? flag(key, t(label), eq[key] === 1, (on) => apply({ eq: { [key]: on ? 1 : 0 } }))
              : <SetRow key={key} label={t(label)} shown={name(a.find(([v]) => v === eq[key])?.[1] || '')} value={String(eq[key])} disabled={busy}
                        options={a.map(([v, text]) => ({ value: String(v), label: name(text) }))} onPick={(next) => apply({ eq: { [key]: Number(next) } })} />
          ))}
          {/* The level only means something while Speech Enhancement is on. */}
          {extras && 'speech_level' in extras && (
            <Slide open={eq.DialogLevel === 1}>
              <SetRow label={t('desk.room.speechLevel')} shown={t(SPEECH_LEVELS.find(([v]) => v === (extras.speech_level ?? 1))?.[1] || 'desk.room.levelLow')} value={String(extras.speech_level ?? 1)} disabled={busy}
                      options={SPEECH_LEVELS.filter(([v]) => v < 4 || extras.speech_max).map(([v, key]) => ({ value: String(v), label: t(key) }))} onPick={(next) => apply({ speech_level: Number(next) })} />
            </Slide>
          )}
          {extras && 'trueplay' in extras && flag('trueplay', t('desk.room.trueplay'), Boolean(extras.trueplay), (on) => apply({ trueplay: on }))}
          {extras && 'button_lock' in extras && flag('button_lock', t('desk.room.touchControls'), !extras.button_lock, (on) => apply({ button_lock: !on }))}
          <button type="button" className="c3-lens-row" onClick={() => setAsk(true)}>
            <span className="c3-row-text"><span className="c3-row-title">{t('c3.set.resetAll')}</span></span>
          </button>
        </div>
      </div>
      {ask && (
        <Confirm title={t('c3.set.resetAsk')} body={`${t('c3.set.musicEq')} - ${zone.name}`} action={t('c3.set.resetAll')} onClose={() => setAsk(false)}
                 onConfirm={() => { setAsk(false); actions.setTone(uuid, { bass: 0, treble: 0, balance: 0, loudness: true }) }} />
      )}
    </Window>
  )
}

// --- the controller's own settings ---------------------------------------------------------------

// Home's rings as the Separate Rings setting would leave them, still: every room on one ring, or
// the S1 rooms on a ring and the S2 rooms on a ring of their own outside it. Drawn in Home's own
// measures and marks: the room the wheel is on, one playing, and a group of three. Each ring
// says which system it is.
function RingsPicture({ split }) {
  const c = 150
  const at = (r, deg) => [c + r * Math.cos((deg * Math.PI) / 180), c + r * Math.sin((deg * Math.PI) / 180)]
  const arcPath = (r, from, to) => { const [x1, y1] = at(r, from); const [x2, y2] = at(r, to); return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}` }
  const rings = split
    ? [{ r: 116, n: 5, start: 0, on: 0, playing: 2, group: 3, tag: 'S1', tagAt: 180 }, { r: 141, n: 4, start: 45, on: -1, playing: 1, group: -1, tag: 'S2', tagAt: 270 }]
    : [{ r: 128, n: 9, start: 0, on: 0, playing: 3, group: 5, tag: 'S1 + S2', tagAt: 260 }]
  const gauge = split ? 96 : 104
  const width = split ? 11 : 13
  return (
    <svg viewBox="-6 -6 312 312" width="240" height="240">
      <path className="c3-orbit-gauge" d={arcPath(gauge, 130, 410)} />
      <path className="c3-orbit-level" d={arcPath(gauge, 130, 410)} pathLength="100" style={{ strokeDasharray: '38 200' }} />
      {rings.map((ring) => (
        <g key={ring.r}>
          <circle className="c3-orbit-ring" cx={c} cy={c} r={ring.r} />
          {Array.from({ length: ring.n }, (_, i) => {
            const mid = ring.start + (i * 360) / ring.n
            const span = i === ring.group ? 14 * (128 / ring.r) : 0
            return (
              <g key={i} className="c3-orbit-node" data-on={i === ring.on ? '' : undefined} data-playing={i === ring.playing ? '' : undefined}>
                <path className="c3-orbit-body" style={{ strokeWidth: i === ring.on ? width + 6 : width }}
                      d={span ? arcPath(ring.r, mid - span / 2, mid + span / 2) : `M${at(ring.r, mid).map((v) => v.toFixed(1)).join(' ')}h0.01`} />
                {span > 0 && [-1, 0, 1].map((k) => { const [x, y] = at(ring.r, mid + (k * span) / 2); return <circle key={k} className="c3-orbit-bead" cx={x} cy={y} r={2.2} /> })}
              </g>
            )
          })}
        </g>
      ))}
      {/* Which system each ring is, on the ring, between two rooms. */}
      {rings.map((ring) => {
        const [x, y] = at(ring.r, ring.tagAt)
        const w = ring.tag.length * 9 + 14
        return (
          <g key={ring.tag}>
            <rect x={x - w / 2} y={y - 11} width={w} height={22} rx="11" style={{ fill: 'var(--c3-ink)' }} />
            <text x={x} y={y + 5} textAnchor="middle" style={{ fill: 'var(--c3-ground)', fontSize: '15px', fontWeight: 600 }}>{ring.tag}</text>
          </g>
        )
      })}
    </svg>
  )
}

function ControllerMenu({ push, t, onLock, households }) {
  const prefs = usePrefs()
  const [open, setOpen] = useState('')
  const sounds = { on: t('win.alarm.on'), off: t('win.alarm.off'), keyboard: t('c3.set.keyboardOnly') }
  return (
    <>
      <Screen title={t('c3.setup.appearance')}>
        {/* The screen's style: the row says which it wears, and a press brings up the list of them. */}
        <button type="button" className="c3-setrow" aria-haspopup="menu" aria-expanded={open === 'style'} data-c3-say={t('c3.set.styleSay')} onClick={() => setOpen('style')}>
          <span className="c3-setrow-text">{t('c3.set.style')}</span>
          <span className="c3-row-trail">{styleOf(prefs.style).name}</span>
        </button>
        <Row title={t('c3.lock')} data-c3-say={t('c3.set.lockSay')} onClick={() => setOpen('lock')} />
        <SetRow label={t('c3.set.sounds')} data-c3-say={t('c3.set.soundsSay')} shown={sounds[prefs.sound]} value={prefs.sound} data-on={prefs.sound !== 'off' || undefined} options={Object.entries(sounds).map(([value, label]) => ({ value, label }))}
                onPick={(next) => { writePref('sound', next); setTimeout(() => keySound(next === 'keyboard' ? 'key' : 'down'), 0) }} />
        {/* Which way round the wheel goes down a list: a press turns it about. */}
        <Toggle label={t('c3.set.invertWheel')} on={prefs.invertWheel} say={t(prefs.invertWheel ? 'c3.set.invertWheelOn' : 'c3.set.invertWheelOff')} onChange={(on) => writePref('invertWheel', on ? '1' : '0')} />
        {/* Home's ring of rooms as two, the S2 rooms on a ring of their own outside the S1 rooms:
            only a house with both has anything to part, and only there is it offered. */}
        {new Set(households.map((h) => h.generation).filter(Boolean)).size > 1 && (
          <Toggle label={t('c3.set.splitRings')} on={prefs.splitRings} picture={<RingsPicture split={prefs.splitRings} />} say={t(prefs.splitRings ? 'c3.set.splitRingsOn' : 'c3.set.splitRingsOff')} onChange={(on) => writePref('splitRings', on ? '1' : '0')} />
        )}
        <Go title={t('c3.set.power')} data-c3-say={t('c3.set.powerSay')} onClick={() => push('controllerPower')} />
        <Go title={t('c3.set.brightness')} data-c3-say={t('c3.set.brightnessSay')} onClick={() => setOpen('brightness')} />
        <Go title={t('c3.set.advanced')} data-c3-say={t('c3.set.advancedSay')} onClick={() => push('controllerAdvanced')} />
        <Go title={t('c3.set.sonoraTheme')} data-c3-say={t('c3.set.sonoraThemeSay')} onClick={() => push('theme')} />
      </Screen>
      {open === 'style' && <StylePage onClose={() => setOpen('')} />}
      {open === 'lock' && (
        <Page title={t('c3.lock')} text={t('c3.set.lockText')} onClose={() => setOpen('')}
              options={[{ label: t('c3.lock'), onPick: () => { setOpen(''); onLock?.() } }]} />
      )}
      {/* The screen's brightness and the keys', on one page, a slider to each. The keys light
          while it is open, so there is something to see the second by. */}
      {open === 'brightness' && (
        <Window kind="panel" navStyle="settings" title={t('c3.set.brightness')} onClose={() => setOpen('')} className="c3-wiz c3-roomsettings c3-eq">
          <KeysLit />
          <header className="c3-wiz-head"><h2>{t('c3.set.brightness')}</h2></header>
          <div className="c3-window-body c3-lens">
            <div className="c3-stack">
              <Tone label={t('c3.set.screenBrightness')} value={prefs.screenBrightness} min={0} max={100} minLabel="" maxLabel="" onChange={(v) => writePref('screenBrightness', v)} />
              <Tone label={t('c3.set.buttonBrightness')} value={prefs.buttonBrightness} min={0} max={100} minLabel="" maxLabel="" onChange={(v) => writePref('buttonBrightness', v)} />
            </div>
          </div>
        </Window>
      )}
    </>
  )
}

// While the brightnesses are being set, the keys light at the level chosen, even in a bright
// room where they would be dark, so there is something to see.
function KeysLit() {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('sonora:c3keys', { detail: true }))
    return () => window.dispatchEvent(new CustomEvent('sonora:c3keys', { detail: false }))
  }, [])
  return null
}

// What the screen does when left alone: when it dims, how long Now Playing stays on after that
// while music plays, and when the dimmed clock gives way to black. The first two are set apart
// for a controller out of its cradle and one in it.
function ControllerPower({ t }) {
  const prefs = usePrefs()
  const [open, setOpen] = useState('')
  const label = (s) => (s === ALWAYS ? t('c3.set.always') : s === NEVER ? t('c3.set.never') : durationLabel(t, s))
  const row = (name, steps, title, say) => (
    <SetRow label={title} shown={label(prefs[name])} value={String(prefs[name])} options={steps.map((s) => ({ value: String(s), label: label(s) }))}
            onPick={(next) => writePref(name, next)} say={say} />
  )
  const pair = (title, say, undocked, docked, steps) => (
    <Page title={title} list onClose={() => setOpen('')}>
      {row(undocked, steps, t('c3.undocked'), say)}
      {row(docked, steps, t('c3.docked'), say)}
    </Page>
  )
  return (
    <>
      <Screen title={t('c3.set.power')}>
        <Go title={t('c3.set.screenOff')} data-c3-say={t('c3.set.displaySleepSay')} onClick={() => setOpen('screen')} />
        <Go title={t('c3.set.keepNow')} data-c3-say={t('c3.set.keepNowSay')} onClick={() => setOpen('keep')} />
        {row('playerSleep', PLAYER_SLEEP_STEPS, t('c3.set.playerSleep'), t('c3.set.playerSleepSay'))}
      </Screen>
      {open === 'screen' && pair(t('c3.set.screenOff'), t('c3.set.displaySleepSay'), 'sleepUndocked', 'sleepDocked', SLEEP_STEPS)}
      {open === 'keep' && pair(t('c3.set.keepNow'), t('c3.set.keepNowSay'), 'keepUndocked', 'keepDocked', KEEP_STEPS)}
    </>
  )
}

function ControllerAdvanced({ t, onTurnOff, onRestart }) {
  const { language, languages, selectLanguage } = useI18n()
  const prefs = usePrefs()
  const [open, setOpen] = useState('')
  const current = languages.find((l) => l.code === language)
  const motion = { on: t('win.alarm.on'), off: t('win.alarm.off'), charge: t('c3.set.offWhileCharging') }
  const account = useCloudAccount()
  return (
    <>
      <Screen title={t('c3.set.advanced')}>
        <Row title={t('account.title')} sub={account.known ? (account.signedIn ? account.email : t('c3.set.notSignedIn')) : ''} onClick={() => setOpen('account')} />
        <SetRow label={t('c3.set.motion')} shown={motion[prefs.motion]} value={prefs.motion} data-on={prefs.motion !== 'off' || undefined} options={Object.entries(motion).map(([value, label]) => ({ value, label }))}
                onPick={(next) => writePref('motion', next)} />
        <Row title={`${t('common.language')} (${current?.name || language})`} onClick={() => setOpen('language')} />
        <Row title={t('c3.set.turnOff')} onClick={() => setOpen('off')} />
        <Row title={t('c3.set.restart')} onClick={() => setOpen('restart')} />
      </Screen>
      {open === 'language' && (
        <Page title={t('common.language')} list onClose={() => setOpen('')} detail={(code) => <Flag code={code || language} />}
              options={languages.map((l) => ({ key: l.code, label: l.name, current: l.code === language, onPick: () => { setOpen(''); if (l.code !== language) selectLanguage(l.code) } }))} />
      )}
      {open === 'account' && <AccountPage account={account} t={t} onClose={() => setOpen('')} />}
      {open === 'off' && (
        <Confirm title={t('c3.set.turnOffText')} action={t('c3.set.turnOffAction')} onClose={() => setOpen('')} onConfirm={() => { setOpen(''); onTurnOff?.() }} />
      )}
      {open === 'restart' && (
        <Confirm title={t('c3.set.restartText')} action={t('c3.set.restartAction')} onClose={() => setOpen('')} onConfirm={() => { setOpen(''); onRestart?.() }} />
      )}
    </>
  )
}

// The Sonos account: what signing in is for and that it is optional, then who is signed in, and
// on the lens the one thing to do about it. Signing in asks for the email and the password on the
// controller's keyboard; the password goes to Sonos once and is not kept.
function AccountPage({ account, t, onClose }) {
  const [step, setStep] = useState('')
  const { signedIn, email, busy, error, signIn, signOut } = account
  if (step === 'type') {
    return (
      <KeyboardPage fields={[{ prompt: t('account.email') }, { prompt: t('account.password'), secret: true }]}
                    doneText={t('account.signIn')} backLabel={t('common.back')} spaceLabel={t('c3.space')} onBack={() => setStep('')}
                    onDone={([address, password]) => { setStep(''); signIn(address, password) }} />
    )
  }
  if (busy) {
    return (
      <Page key="busy" title={t('account.title')} onClose={onClose}>
        <Busy label={signedIn ? '' : t('account.signingIn')} />
      </Page>
    )
  }
  const said = [signedIn ? t('account.signedInAs', { email }) : '', error].filter(Boolean)
  const text = [t('account.blurb'), t('account.optional'), ...said].join('\n\n')
  return (
    <Page key={signedIn ? 'in' : 'out'} title={t('account.title')} text={text} onClose={onClose}
          options={[signedIn ? { label: t('account.signOut'), onPick: signOut } : { label: t('account.signIn'), onPick: () => setStep('type') }]} />
  )
}

// The theme picked in the chooser and not yet put on, for the rows beside it.
const InHand = React.createContext({ looking: '', setLooking: () => {} })

// The one page that is Sonora's and not the controller's: the theme chooser every theme
// carries, which is the way out of this one.
function ThemeField({ label, children, hint = '' }) {
  const { themes, themeId, systemDark } = useTheme()
  const { looking } = React.useContext(InHand)
  // A dropdown is the controller's own settings row and writes the label into itself,
  // "Theme (CR300)", so it wants no second label standing over it. Everything else -- the
  // appearance buttons -- keeps the label above, the way the rest of the settings read.
  const kids = React.Children.toArray(children)
  if (kids.length === 1 && React.isValidElement(kids[0]) && (kids[0].type === Select || kids[0].type === ThemeSelect)) {
    return (
      <>
        {React.cloneElement(kids[0], { rowLabel: label })}
        {hint && <p className="c3-dim">{hint}</p>}
      </>
    )
  }
  // A setting the chooser draws as a row of keys, one of them pressed (Light, Dark, System), is
  // a row here like any other: its name, what it is set to, and a press brings up the answers.
  if (kids.length === 1 && React.isValidElement(kids[0]) && kids[0].props.role === 'group') {
    const keys = React.Children.toArray(kids[0].props.children).filter(React.isValidElement)
    const options = keys.map((key, i) => ({ value: String(i), label: key.props.children }))
    const on = keys.findIndex((key) => key.props['aria-pressed'])
    // Held, like the theme, until Apply is pressed.
    const pick = (next) => keys[Number(next)]?.props.onClick?.()
    // At the left of the answers, the picture of the theme in hand under the appearance the wheel is on,
    // as the list of themes shows a theme's: System shows the one the system would choose now.
    const entry = themes.find((it) => it.id === (looking || themeId))
    const detail = keys.length === APPEARANCES.length && entry ? (at) => {
      const shot = thumbnailFor(entry, APPEARANCES[Number(at)] || APPEARANCES[on], systemDark)
      return shot ? <img key={shot} src={shot} alt="" /> : null
    } : null
    return <SetRow label={label} shown={options[on]?.label ?? ''} value={String(on)} options={options} onPick={pick} detail={detail} />
  }
  return (
    <div className="c3-setting">
      <span className="c3-setting-label">{label}</span>
      <div className="c3-setting-value">{children}</div>
      {hint && <p className="c3-dim">{hint}</p>}
    </div>
  )
}
// The theme chooser's dropdowns. The one that chooses a theme (its answers are all themes) shows,
// at the left of its list, the picture of the theme the wheel is on and what that theme says of
// itself, so a theme can be looked at before it is chosen.
function ThemeSelect(props) {
  const { themes, appearance, systemDark } = useTheme()
  const { setLooking } = React.useContext(InHand)
  const { languages } = useI18n()
  const ids = React.Children.toArray(props.children).map((child) => String(child?.props?.value ?? ''))
  const ofThemes = ids.length > 1 && ids.every((id) => themes.some((entry) => entry.id === id))
  const detail = ofThemes ? (id) => {
    const entry = themes.find((it) => it.id === id)
    if (!entry) return null
    const shot = thumbnailFor(entry, appearance, systemDark)
    return (
      <>
        {shot && <img key={shot} src={shot} alt="" />}
        {entry.description && <p>{entry.description}</p>}
      </>
    )
  } : null
  // The language is set in one place, Controller Settings > Advanced Settings, where each has its
  // flag: the chooser's own list of languages is left out of this page.
  if (ids.length > 1 && ids.every((id) => languages.some((l) => l.code === id))) return null
  if (ofThemes) return <Select {...props} detail={detail} onChange={(event) => { setLooking(event.target.value); props.onChange(event) }} />
  return <Select {...props} detail={detail} />
}

// What the chooser offers to do is a row of the list, where the wheel can stop on it; the column at
// the left only says what the theme is.
function ThemeAction({ kind, label, shown, onClick }) {
  return (
    <button type="button" className="c3-lens-row c3-theme-action" data-kind={kind} onClick={onClick}>
      <span className="c3-row-text"><span className="c3-row-title">{label}</span></span>
      <span className="c3-row-trail">{shown}</span>
    </button>
  )
}

function ThemePage() {
  const { t } = useI18n()
  const prefs = usePrefs()
  const [looking, setLooking] = useState('')
  const inHand = React.useMemo(() => ({ looking, setLooking }), [looking])
  return (
    <InHand.Provider value={inHand}>
    <div className="c3-setup-page" data-page="appearance" data-c3-page="theme">
      <header className="c3-header"><h1>{t('c3.set.sonoraTheme')}</h1></header>
      <div className="c3-stack">
        <ThemeChooser Field={ThemeField} Select={ThemeSelect} changed={false} onApply={() => {}} Action={ThemeAction} Ask={Confirm} classes={{
          select: 'c3-select', button: 'c3-btn c3-btn-line c3-btn-s', primary: 'c3-btn c3-btn-solid c3-btn-s',
          preview: 'c3-theme-preview', version: 'c3-theme-version', blurb: 'c3-dim',
          noshot: 'c3-theme-noshot', actions: 'c3-inline', error: 'c3-error', manage: 'c3-theme-manage',
        }} />
        {/* Whether the controller stands in its cradle: it goes in or comes out on the spot, and is
            charged and timed as a docked controller was. Not on a phone. */}
        {!onPhone() && (
          <Select rowLabel={t('c3.controllerMode')} value={prefs.docked ? 'docked' : 'undocked'} onChange={(event) => writePref('docked', event.target.value === 'docked' ? '1' : '0')}>
            <option value="undocked">{t('c3.undocked')}</option>
            <option value="docked">{t('c3.docked')}</option>
          </Select>
        )}
      </div>
    </div>
    </InHand.Provider>
  )
}

// --- date and time -----------------------------------------------------------------------------------

const DATE_FORMATS = ['MDY', 'DMY', 'YMD']
const TIME_FORMATS = ['12H', '24H']
function formatClock(local, timeFormat, dateFormat) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(local || '')
  if (!m) return { date: local || '', time: '', iso: '', hhmm: '' }
  const [, y, mo, d, hh, mi] = m
  const date = dateFormat === 'DMY' ? `${d}/${mo}/${y}` : dateFormat === 'YMD' ? `${y}/${mo}/${d}` : `${mo}/${d}/${y}`
  let time = `${hh}:${mi}`
  if (timeFormat !== '24H') { const h = Number(hh); time = `${((h + 11) % 12) + 1}:${mi} ${h < 12 ? 'AM' : 'PM'}` }
  return { date, time, iso: `${y}-${mo}-${d}`, hhmm: `${hh}:${mi}` }
}
function TimeMenu({ hzone, t }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState('')
  const load = useCallback(() => {
    if (!hzone) return
    api.timeSettings(hzone).then((r) => { setData(r); setError('') }).catch((exc) => setError(exc.message))
  }, [hzone])
  useEffect(() => { setData(null); load() }, [load])
  useEffect(() => { const id = setInterval(load, 30000); return () => clearInterval(id) }, [load])
  const apply = async (patch) => {
    setError(''); setBusy(true)
    try { setData(await api.setTime({ zone: hzone, ...patch })) } catch (exc) { setError(exc.message) }
    setBusy(false)
  }
  // A system that keeps its time server always sets its clock from the Internet, so it is
  // offered no switch for it.
  const fixed = Boolean(data?.server_fixed)
  const internet = fixed || Boolean(data?.server)
  const clock = data ? formatClock(data.local, data.time_format, data.date_format) : null
  const zoneEntry = data?.zones.find((z) => z.index === data.index)
  return (
    <>
      <Screen title={t('desk.prefs.dateTime')}>
        {!data && !error && <Busy label={t('desk.time.loading')} />}
        {error && <p className="c3-error">{error}</p>}
        {data && (
          <>
            <Row title={`${t('desk.time.timeZone')} (${zoneEntry ? zoneLabel(zoneEntry) : t('desk.time.notSet')})`} disabled={busy} onClick={() => setOpen('zone')} />
            {zoneEntry?.dst && <Switch label={t('c3.set.dst')} checked={Boolean(data.auto_dst)} disabled={busy} onChange={(on) => apply({ auto_dst: on })} />}
            {!fixed && <Switch label={t('c3.set.internetTime')} checked={internet} disabled={busy} onChange={(on) => apply({ internet_time: on })} />}
            {!internet && <Row title={`${t('desk.time.date')} (${clock.date})`} disabled={busy} onClick={() => setOpen('date')} />}
            {!internet && <Row title={`${t('desk.time.time')} (${clock.time})`} disabled={busy} onClick={() => setOpen('time')} />}
            <SetRow label={t('desk.time.dateFormat')} shown={DATE_FORMATS.includes(data.date_format) ? t(`desk.time.fmt.${data.date_format}`) : t('desk.time.notSet')} value={data.date_format} disabled={busy}
                    options={DATE_FORMATS.map((f) => ({ value: f, label: t(`desk.time.fmt.${f}`) }))} onPick={(next) => apply({ date_format: next })} />
            <SetRow label={t('desk.time.timeFormat')} shown={TIME_FORMATS.includes(data.time_format) ? t(`desk.time.fmt.${data.time_format}`) : t('desk.time.notSet')} value={data.time_format} disabled={busy}
                    options={TIME_FORMATS.map((f) => ({ value: f, label: t(`desk.time.fmt.${f}`) }))} onPick={(next) => apply({ time_format: next })} />
          </>
        )}
      </Screen>
      {open === 'zone' && data && (
        <Page title={t('desk.time.timeZone')} list onClose={() => setOpen('')}
              options={data.zones.map((z) => ({ key: String(z.index), label: zoneLabel(z), current: z.index === data.index, onPick: () => { setOpen(''); if (z.index !== data.index) apply({ index: z.index }) } }))} />
      )}
      {open === 'date' && clock && (
        <PickerPage kind="date" title={t('desk.time.date')} value={clock.iso} onClose={() => setOpen('')}
                    onDone={(date) => { setOpen(''); apply({ desired_time: `${date} ${clock.hhmm}:00` }) }} />
      )}
      {open === 'time' && clock && (
        <PickerPage title={t('desk.time.time')} value={clock.hhmm} hour12={data.time_format !== '24H'} onClose={() => setOpen('')}
                    onDone={(time) => { setOpen(''); apply({ desired_time: `${clock.iso} ${time}:00` }) }} />
      )}
    </>
  )
}

// --- about, and updates --------------------------------------------------------------------------------

// About My Sonos System: the controller first, then every product of every system, each with
// its serial number, its software, its hardware, and its address.
function AboutPage({ households, zones, appUpdate, onClose }) {
  const { t } = useI18n()
  const rule = '---------------------------------'
  return (
    <Page title={t('desk.about.title')} onClose={onClose} className="c3-about">
      <p>{`${APP.name} ${APP.version}`}{appUpdate ? ` (${t('about.updateAvailable', { version: appUpdate.latest })})` : ''}</p>
      <p>{t('about.license', { license: APP.license })}</p>
      <p>{APP.source}</p>
      <p>{`${window.location.origin}/third-party-notices`}</p>
      <p>{t('about.trademark')}</p>
      {households.map((h) => playersOf(h, Object.values(zones)).map((p) => (
        <React.Fragment key={`${h.id}-${p.uuid}-${p.role || ''}`}>
          <p>{rule}</p>
          <p>{`${playerLabel(p)}: ${p.model || ''}`}</p>
          {p.serial && <p>{`${t('desk.about.serial')}: ${p.serial}`}</p>}
          <p>{`${t('desk.about.version')}: ${versionLabel(p.display_version, p.software_version)}`}</p>
          {p.hardware_version && <p>{`${t('desk.about.hardware')}: ${p.hardware_version}`}</p>}
          <p>{`${t('desk.about.address')}: ${p.host || ''}`}</p>
        </React.Fragment>
      )))}
    </Page>
  )
}

// Online Updates: what is waiting for the speakers of the system in hand, with a key to start
// it, and whether a newer Sonora is out.
function UpdatesPage({ households, zones, updates, appUpdate, onClose, onMessage }) {
  const { t } = useI18n()
  const several = new Set(households.map((h) => h.generation).filter(Boolean)).size > 1
  const state = households.map((h) => { const mine = updates.updates[h.id] || null; return { h, mine, installing: mine?.updating?.length > 0 } })
  const waiting = state.filter(({ mine, installing }) => mine?.pending && !installing)
  // Every system's waiting update in one notice, a block per system.
  const news = [
    state.some(({ installing }) => installing) ? t('desk.update.started') : '',
    waiting.length ? updateNoticeText(t, households, waiting.map(({ h, mine }) => ({ household: h.id, update: mine }))) : '',
    appUpdate ? `${t('about.updateAvailable', { version: appUpdate.latest })}\n${APP.releases || APP.source}` : '',
  ].map((line) => String(line || '').trim()).filter(Boolean)
  // Update All on a system, or, with `player`, the one speaker pressed in the table.
  const start = async (h, player = '') => {
    const done = await api.startSoftwareUpdate(h.id, player).catch(() => null)
    if (done?.started?.length) { onMessage?.(t('desk.update.started')); if (!player) updates.clear(h.id) }
    onClose()
  }
  // At the left, a line for Sonora and one for the speakers (one for each system where the house
  // has both): a ticked box where it is up to date, a caution where an update waits or installs.
  const status = [
    { key: 'app', label: APP.name, ok: !appUpdate },
    ...(several
      ? [...new Set(households.map((h) => h.generation).filter(Boolean))].sort().map((gen) => ({
          key: gen, label: t('c3.set.devicesGen', { gen }), ok: !state.some(({ h, mine, installing }) => h.generation === gen && (mine?.pending || installing)) }))
      : [{ key: 'devices', label: t('c3.set.devices'), ok: !state.some(({ mine, installing }) => mine?.pending || installing) }]),
  ]
  const [one, setOne] = useState(null)
  // Update All asks first: the warning that playback stops while each room updates.
  const [all, setAll] = useState(null)
  // At the left, what there is to say: that an update waits, or that the system is up to date.
  // On the list, the way to start an update that waits (where the page opens), and then every
  // product of every system as a table: the room, what it is, and the software it runs.
  return (
    <Window kind="panel" navStyle="settings" title={t('c3.set.onlineUpdates')} onClose={onClose} className="c3-wiz c3-roomsettings c3-eq c3-updates">
      <header className="c3-wiz-head"><h2>{t('c3.set.onlineUpdates')}</h2></header>
      <div className="c3-updates-say" data-news={news.length > 0 || undefined}>
        <ul className="c3-updates-status">
          {status.map(({ key, label, ok }) => (
            <li key={key} data-ok={ok || undefined}>
              <span className="c3-updates-mark" role="img" aria-label={t(ok ? 'c3.set.statusOk' : 'c3.set.statusDue')}>{ok ? <G.Check size={14} /> : <G.Warning size={20} />}</span>
              <span>{label}</span>
            </li>
          ))}
        </ul>
        <p className="c3-updates-sum" data-ok={status.every(({ ok }) => ok) || undefined}>{t(status.every(({ ok }) => ok) ? 'c3.set.upToDate' : 'c3.set.updatesDue')}</p>
        {news.length > 0 && <div className="c3-updates-news">{news.join('\n\n').split('\n').map((line, i) => <p key={i}>{line || '\u00a0'}</p>)}</div>}
      </div>
      <div className="c3-window-body c3-lens">
        {waiting.map(({ h }, i) => (
          <button key={`go-${h.id}`} type="button" className="c3-lens-row c3-updates-go" data-autofocus={i === 0 ? '' : undefined} onClick={() => setAll(h)}>
            <span className="c3-row-lead" aria-hidden="true"><G.Update size={22} /></span>
            <span className="c3-row-text"><span className="c3-row-title">{several ? `${t('desk.update.all')} (${h.generation})` : t('desk.update.all')}</span></span>
          </button>
        ))}
        {/* Sonora itself heads the table: the version running, and a newer one where there is one. */}
        <Row title={APP.name} data-due={appUpdate ? '' : undefined}
             trail={(
               <span className="c3-updates-version">
                 <span>{APP.version}</span>
                 {appUpdate && <em><G.Update size={13} />{appUpdate.latest}</em>}
               </span>
             )} />
        {households.map((h) => (
          <React.Fragment key={h.id}>
            {several && <p className="c3-lens-head">{h.generation}</p>}
            {playersOf(h, Object.values(zones)).map((p) => {
              // Which products the update is for, and which are taking it now, by the names the
              // system gives them.
              const mine = updates.updates[h.id]
              const named = (list) => (list || []).some((name) => name === p.name || name === playerLabel(p) || name === zones[p.uuid]?.name)
              const going = named(mine?.updating)
              // The player's own target, which for a legacy player is not the system's.
              const target = (mine?.targets || []).find((each) => each.uuid === p.uuid)
              const due = !going && Boolean(mine?.pending) && Boolean(target)
              // A press on a speaker that has an update asks to update that one alone.
              return (
                <Row key={`${p.uuid}-${p.role || ''}`} title={playerLabel(p)} sub={p.model || ''} data-due={due || undefined}
                     onClick={due ? () => setOne({ h, player: p, update: updateForPlayer(mine, p.uuid) }) : undefined}
                     trail={(
                       <span className="c3-updates-version">
                         <span>{versionLabel(p.display_version, p.software_version)}</span>
                         {going && <em>{t('desk.update.started')}</em>}
                         {due && <em><G.Update size={13} />{versionLabel(target.display, target.version)}</em>}
                       </span>
                     )} />
              )
            })}
          </React.Fragment>
        ))}
      </div>
      {all && (
        <Confirm title={updateTitle(t, [{ household: all.id, update: updates.updates[all.id] }])} body={t('desk.update.interrupt')}
                 action={t('desk.update.all')} cancelLabel={t('desk.update.notNow')} onClose={() => setAll(null)}
                 onConfirm={() => { const h = all; setAll(null); start(h) }} />
      )}
      {one && (
        <Confirm title={speakerUpdateTitle(households, one.h.id, playerLabel(one.player))}
                 action={t('desk.update.start')} cancelLabel={t('desk.update.notNow')} onClose={() => setOne(null)}
                 onConfirm={() => { const ask = one; setOne(null); start(ask.h, ask.player.uuid) }}>
          <SpeakerUpdateNotice households={households} pending={[{ household: one.h.id, update: one.update }]} one notes={false} />
        </Confirm>
      )}
    </Window>
  )
}
