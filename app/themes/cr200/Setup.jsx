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
import { serviceLinkedMessage } from '../../frontend/src/lib/serviceLinkedMessage.js'
import { readLibraryPrefs, writeLibraryPrefs, FOLDER_SORTS } from '../../frontend/src/lib/libraryPrefs.js'
import { canStereoPair } from '../../frontend/src/lib/rooms.js'
import ThemeChooser from '../../frontend/src/components/ThemeChooser.jsx'
import { versionLabel, updateNoticeText, updateTitle } from '../../frontend/src/lib/version.js'
import RoomMark from './roomicons.jsx'
import { Update as UpdateGlyph } from './glyphs.jsx'
import { Window, Bar, Confirm, Busy, Select, Row, SetRow, SvcImg } from './kit.jsx'
import { Page, PickerPage, SliderPop } from './pages.jsx'
import { KeyboardPage } from './Keyboard.jsx'
import { useBack } from './back.js'
import { householdOf, useSpeakerUpdates } from './house.js'
import { usePrefs, writePref, SLEEP_STEPS } from './prefs.js'
import { onPhone } from './dock.jsx'
import { keySound } from './sound.js'

// Settings, as the controller lays them out: a list of what there is to set, each row leading
// to a list of its own, and a row that holds a setting reading "Name (Value)". A setting with
// a few answers brings them up in a box; a time comes up on a page of steppers, a level on a
// slider, a name on the keyboard, and anything that takes several steps on white pages of its
// own. Everything is of the system the room in hand belongs to.

// How long, in the reader's words: 10 seconds, 1 minute, 2 hours.
function durationLabel(t, seconds) {
  if (seconds < 60) return t('cr.dur.seconds', { count: seconds })
  if (seconds === 60) return t('cr.dur.minute')
  if (seconds < 3600) return t('desk.sleep.minutes', { count: seconds / 60 })
  return t.plural('desk.sleep.hours', seconds / 3600)
}

function Screen({ title, children }) {
  return (
    <div className="cr-setup-page">
      <header className="cr-header"><h1>{title}</h1></header>
      <div className="cr-listing">{children}</div>
    </div>
  )
}
const Go = ({ title, sub = '', lead = null, ...rest }) => <Row title={title} sub={sub} lead={lead} trail={<span className="cr-dirtag">›</span>} {...rest} />
const onOff = (t) => [{ value: 'on', label: t('win.alarm.on') }, { value: 'off', label: t('win.alarm.off') }]
function Switch({ label, checked, onChange, disabled = false }) {
  const { t } = useI18n()
  return <SetRow label={label} shown={t(checked ? 'win.alarm.on' : 'win.alarm.off')} value={checked ? 'on' : 'off'} disabled={disabled} options={onOff(t)} onPick={(next) => onChange(next === 'on')} />
}

export default function SetupProgram({ households, zones, activeZone, page, setPage, onMessage, onLinkService, onServicesChanged, servicesVersion, onLock, onTurnOff }) {
  const { t } = useI18n()
  const [stack, setStack] = useState([{ id: 'root' }])
  const at = stack[stack.length - 1]
  const push = useCallback((id, more = {}) => setStack((prev) => [...prev, { id, ...more }]), [])
  const pop = useCallback(() => setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev)), [])
  useBack(pop, stack.length > 1)
  // Chosen just now from the theme chooser: open on the page that holds it.
  useEffect(() => {
    if (page !== 'appearance') return
    setStack([{ id: 'root' }, { id: 'controller' }, { id: 'theme' }])
    setPage('')
  }, [page]) // eslint-disable-line react-hooks/exhaustive-deps
  const household = (activeZone && householdOf(households, activeZone.uuid)) || households[0] || null
  const hzone = household?.zone_uuids?.find((u) => zones[u]) || ''
  const speakerUpdates = useSpeakerUpdates(households)
  const [appUpdate, setAppUpdate] = useState(null)
  useEffect(() => { api.appUpdate().then((r) => setAppUpdate(r?.available ? r : null)).catch(() => {}) }, [])
  const pending = households.some((h) => speakerUpdates.updates[h.id]?.pending) || Boolean(appUpdate)
  const ctx = { households, zones, household, hzone, push, pop, onMessage, t }

  if (at.id === 'library') return <LibraryMenu {...ctx} />
  if (at.id === 'services') return <Screen title={t('cr.set.manageServices')}><Go title={t('cr.set.musicServices')} onClick={() => push('musicServices')} /></Screen>
  if (at.id === 'musicServices') {
    return (
      <Screen title={t('cr.set.musicServices')}>
        <Go title={t('cr.set.myServices')} onClick={() => push('myServices')} />
        <Go title={t('cr.set.availableServices')} onClick={() => push('availableServices')} />
      </Screen>
    )
  }
  if (at.id === 'myServices') return <MyServices {...ctx} version={servicesVersion} onChanged={onServicesChanged} onLinkService={onLinkService} />
  if (at.id === 'availableServices') return <AvailableServices {...ctx} version={servicesVersion} onLinkService={onLinkService} />
  if (at.id === 'rooms') return <RoomList {...ctx} />
  if (at.id === 'room') return <RoomMenu {...ctx} uuid={at.uuid} />
  if (at.id === 'controller') return <ControllerMenu {...ctx} onLock={onLock} />
  if (at.id === 'controllerAdvanced') return <ControllerAdvanced {...ctx} onTurnOff={onTurnOff} />
  if (at.id === 'theme') return <ThemePage />
  if (at.id === 'advanced') return <AdvancedMenu {...ctx} />
  if (at.id === 'time') return <TimeMenu {...ctx} />
  return (
    <>
      <Screen title={t('common.settings')}>
        <Go title={t('cr.set.manageLibrary')} onClick={() => push('library')} />
        <Go title={t('cr.set.manageServices')} onClick={() => push('services')} />
        <Go title={t('desk.prefs.roomSettings')} onClick={() => push('rooms')} />
        <Go title={t('cr.setup.appearance')} onClick={() => push('controller')} />
        <Go title={t(pending ? 'cr.set.onlineUpdatesAvailable' : 'cr.set.onlineUpdates')} onClick={() => setStack((prev) => [...prev, { id: 'updates' }])} />
        <Go title={t('cr.set.advanced')} onClick={() => push('advanced')} />
        <Go title={t('desk.prefs.dateTime')} onClick={() => push('time')} />
        <Go title={t('desk.about.title')} onClick={() => push('about')} />
      </Screen>
      {at.id === 'about' && <AboutPage households={households} zones={zones} appUpdate={appUpdate} onClose={pop} />}
      {at.id === 'updates' && <UpdatesPage households={households} updates={speakerUpdates} appUpdate={appUpdate} onClose={pop} onMessage={onMessage} />}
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

function LibraryMenu({ households, household, t }) {
  const { language } = useI18n()
  const lib = useLibrarySettings(households, { section: 'library' })
  useEffect(() => { if (household && lib.activeTab !== household.id) lib.setTab(household.id) }, [household?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [prefs, setPrefs] = useState(readLibraryPrefs)
  const [open, setOpen] = useState('')
  const data = lib.data
  return (
    <>
      <Screen title={t('cr.set.manageLibrary')}>
        {!data && !lib.error && <Busy label={t('desk.browse.loading')} />}
        {lib.error && <p className="cr-error">{lib.error}</p>}
        {data && (
          <>
            <Go title={t('cr.set.librarySetup')} onClick={() => setOpen('shares')} />
            <Row title={t(data.indexing ? 'cr.set.updatingIndex' : 'desk.library.updateNow')} disabled={data.indexing || lib.busy} onClick={() => setOpen('scan')} />
            <Switch label={t('cr.set.scheduleIndex')} checked={lib.scheduled} disabled={lib.busy} onChange={(on) => lib.apply({ daily_refresh: on ? `${lib.scheduleTime}:00` : '' })} />
            <Row title={`${t('cr.set.indexTime')} (${clockLabel(lib.scheduleTime, language)})`} disabled={!lib.scheduled || lib.busy} onClick={() => setOpen('time')} />
            <SetRow label={t('cr.set.compilations')} disabled={lib.busy}
                    value={ALBUM_ARTIST_OPTIONS.includes(data.album_artist_option) ? data.album_artist_option : 'WMP'}
                    shown={t(`desk.library.group.${ALBUM_ARTIST_OPTIONS.includes(data.album_artist_option) ? data.album_artist_option : 'WMP'}`)}
                    options={ALBUM_ARTIST_OPTIONS.map((o) => ({ value: o, label: t(`desk.library.group.${o}`) }))}
                    onPick={(next) => lib.apply({ album_artist_option: next })} />
            <Switch label={t('cr.set.contributing')} checked={prefs.contributing} onChange={(on) => setPrefs(writeLibraryPrefs({ contributing: on }))} />
            {data.index_error && <p className="cr-error">{t('desk.library.indexError', { error: data.index_error })}</p>}
          </>
        )}
      </Screen>
      {open === 'shares' && <SharesPage lib={lib} onClose={() => setOpen('')} />}
      {open === 'scan' && (
        <Confirm title={t('cr.set.scanAsk')} action={t('cr.set.scanNow')} onClose={() => setOpen('')}
                 onConfirm={() => { setOpen(''); lib.apply({ refresh: true }) }} />
      )}
      {open === 'time' && (
        <PickerPage title={t('cr.set.indexTime')} value={lib.scheduleTime} hour12={twelveHour(language)} onClose={() => setOpen('')}
                    onDone={(time) => { setOpen(''); lib.apply({ daily_refresh: `${time}:00` }) }} />
      )}
    </>
  )
}

// Music Library Setup: the shared folders the system reads its music from. A touch on one
// offers to remove it; the long key along the foot adds another.
function SharesPage({ lib, onClose }) {
  const { t } = useI18n()
  const [selected, setSelected] = useState(null)
  const [step, setStep] = useState('')
  const [removing, setRemoving] = useState(null)
  const chosen = lib.shares.find((s) => s.id === selected) || null
  const name = (s) => s.path || s.title || ''
  if (step === 'how') {
    return (
      <Page title={t('cr.set.addShare')} text={`${t('cr.set.addShareHow')}\n\n${t('desk.library.keepsLogin')}`} onClose={() => setStep('')} nav={[{ pos: 'l', back: true, onPress: () => setStep('') }]}
            options={[{ label: t('cr.set.enterShare'), onPick: () => setStep('type') }]} />
    )
  }
  if (step === 'type') {
    return (
      <KeyboardPage fields={[{ prompt: t('cr.set.sharePath') }, { prompt: t('cr.set.shareUser') }, { prompt: t('cr.set.sharePass'), secret: true }]}
                    doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('cr.space')} onBack={() => setStep('how')}
                    onDone={([path, user, pass]) => { lib.apply({ add_path: path, add_username: user, add_password: pass }); setStep('added') }} />
    )
  }
  if (step === 'added') {
    return <Page title={t('cr.set.addShare')} text={t('cr.set.shareAdded')} onClose={() => setStep('')} nav={[{ pos: 'm', text: t('common.done'), onPress: () => setStep('') }]} />
  }
  return (
    <Page title={t('cr.set.librarySetup')} onClose={onClose} list
          nav={[{ pos: 'l', back: true, onPress: onClose },
                chosen ? { pos: 'm', text: t('desk.library.remove'), disabled: lib.busy, onPress: () => setRemoving(chosen) }
                  : { pos: 'm', text: t('cr.set.addShare'), disabled: lib.busy, onPress: () => setStep('how') }]}>
      <p className="cr-wiz-sub">{t('cr.set.sharesHead')}</p>
      <div className="cr-wiz-options" role="listbox">
        {lib.shares.map((s) => {
          const going = lib.removingPhase(s)
          return (
            <button key={s.id} type="button" role="option" aria-selected={selected === s.id} className="cr-wiz-option" data-selected={selected === s.id || undefined} disabled={Boolean(going)}
                    onClick={() => setSelected(selected === s.id ? null : s.id)}>
              <span>{name(s)}</span>
              {going && <small>{t('desk.library.removing')}</small>}
            </button>
          )
        })}
        {lib.pending.map((p) => (
          <div key={p.path} className="cr-wiz-option" role="status">
            <span>{p.path}</span>
            <small>{p.state === 'failed' ? (p.hint || t('desk.library.addFailedWhy')) : p.state === 'indexing' ? t('cr.set.updatingIndex') : t('desk.library.adding')}</small>
          </div>
        ))}
      </div>
      {removing && (
        <Confirm title={t('desk.library.removeBody', { folder: name(removing) })} action={t('desk.library.remove')} disabled={lib.busy}
                 onConfirm={() => { lib.remove(removing); setRemoving(null); setSelected(null) }} onClose={() => setRemoving(null)} />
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
const serviceMark = (s) => <span className="cr-source-icon">{s.icon ? <SvcImg src={s.icon} /> : <span className="cr-initials">{s.initials}</span>}</span>

function MyServices({ household, hzone, t, version, onChanged, onLinkService, onMessage }) {
  const { lists, reload } = useServiceLists(household, version)
  const [picked, setPicked] = useState(null)
  const [removing, setRemoving] = useState(null)
  return (
    <>
      <Screen title={t('cr.set.myServices')}>
        {!lists ? <Busy label={t('desk.browse.loading')} />
          : lists.mine.length === 0 ? <p className="cr-announce">{t('cr.services.none')}</p>
          : lists.mine.map((s) => (
            <Row key={`${s.id}-${s.account_id ?? ''}`} lead={serviceMark(s)} title={s.name} sub={s.nickname && s.nickname !== s.name ? s.nickname : ''}
                 trail={<span className="cr-dirtag">›</span>} onClick={() => setPicked(s)} />
          ))}
      </Screen>
      {picked && !removing && (
        <Page title={picked.name} text={t('cr.set.selectFollowing')} onClose={() => setPicked(null)}
              options={[
                picked.auth !== 'Anonymous' && { label: t('desk.prefs.reauthorize'), onPick: () => { const s = picked; setPicked(null); onLinkService?.({ sid: s.id, householdId: household?.id, name: s.name, account: s.account_id ?? '', auth: s.auth, reauthorize: Boolean(s.sonora_linked) }) } },
                { label: t('cr.set.deleteAccount'), onPick: () => setRemoving(picked) },
              ]} />
      )}
      {removing && (
        <RemoveService service={removing} zone={hzone} gen={household?.generation} onClose={() => { setRemoving(null); setPicked(null) }}
                       onDone={() => { reload(); onChanged?.(); onMessage?.(t('cr.serviceRemoved', { service: removing.name })) }} />
      )}
    </>
  )
}

// Delete Account: asked first, then done, then said. Where the service is both linked here
// and on the Sonos system, the page asks which of the two it should go from.
function RemoveService({ service, zone, gen, onClose, onDone }) {
  const { t } = useI18n()
  const [state, setState] = useState('ask')
  const c = useRemoveChoice({ sid: service.id, zone, accountId: service.account_id ?? '', sonoraLinked: service.sonora_linked, onSystem: service.on_system, onDone: () => { setState('done'); onDone() } })
  const run = useRef(false)
  // The choice is made by the key pressed; the removal starts once the choice has settled.
  useEffect(() => { if (state === 'going' && !run.current) { run.current = true; c.submit() } }, [state, c.sonora, c.sonos]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c.error) setState('failed') }, [c.error])
  if (state === 'going') return <Page title={service.name} text={t('cr.set.removing')} onClose={onClose} nav={[]} />
  if (state === 'done') return <Page title={service.name} text={t('cr.set.removed')} onClose={onClose} nav={[{ pos: 'm', text: t('common.done'), onPress: onClose }]} />
  if (state === 'failed') return <Page title={service.name} text={t('services.removeFailed', { service: service.name, error: c.error })} onClose={onClose} />
  const only = (sonora, sonos) => () => { c.setSonora(sonora); c.setSonos(sonos); setState('going') }
  return (
    <Page title={service.name} onClose={onClose}
          text={c.single ? t('cr.set.removeAsk', { service: service.name }) : t('services.removeChoose', { service: service.name })}
          options={c.single ? [{ label: t('desk.grouping.noneYes'), onPick: () => setState('going') }, { label: t('scenes.quiet.no'), onPick: onClose }]
            : [{ label: `${t('services.removeSonora')} + ${t('services.removeSonos', { gen })}`, onPick: only(true, true) },
               { label: t('services.removeSonora'), sub: t('services.removeSonoraSub'), onPick: only(true, false) },
               { label: t('services.removeSonos', { gen }), sub: t('services.removeSonosSub'), onPick: only(false, true) }]} />
  )
}

function AvailableServices({ household, t, version, onLinkService }) {
  const { lists } = useServiceLists(household, version)
  return (
    <Screen title={t('cr.set.availableServices')}>
      {!lists ? <Busy label={t('desk.browse.loading')} /> : <ServiceRows services={lists.available} t={t} onPick={(svc) => onLinkService?.({ sid: svc.id, name: svc.name, householdId: household?.id, auth: svc.auth, icon: svc.icon })} />}
    </Screen>
  )
}

// The services that can be added: a logo, the name, and how it signs in.
export function ServiceRows({ services, onPick, t }) {
  return services.map((svc) => (
    <Row key={svc.id} lead={serviceMark(svc)} title={svc.name}
         sub={svc.in_use ? t('desk.add.another') : t(`desk.add.auth.${svc.auth}`)} onClick={() => onPick(svc)} />
  ))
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
  const done = [{ pos: 'm', text: t('common.done'), onPress: onClose }]
  if (link.status === 'idle') {
    return (
      <Page title={title} onClose={onClose} className="cr-linkstart"
            options={[{ label: t(preset.reauthorize ? 'desk.prefs.reauthorize' : 'cr.link.setUp', { service: name }), disabled: !presetZone, onPick: begin }]}>
        <p className="cr-link-name">{preset.icon && <span className="cr-source-icon"><SvcImg src={preset.icon} /></span>}<strong>{name}</strong></p>
        {preset.auth && <p>{t(`desk.add.auth.${preset.auth}`)}</p>}
      </Page>
    )
  }
  if (link.status === 'starting') return <Page title={title} text={t(preset.auth === 'Anonymous' ? 'desk.add.linking' : 'desk.add.starting', { service: name })} onClose={onClose} />
  if (link.status === 'needsApp') return <Page title={title} text={t('desk.add.needsApp', { service: name })} onClose={onClose} />
  if (link.status === 'failed') return <Page title={title} text={t('desk.add.failed', { service: name, error: link.error })} onClose={onClose} />
  if (link.status === 'done') {
    const said = serviceLinkedMessage(t, { name, zone: link.chosen?.zone, households, registered: link.registered })
    return <Page title={title} text={said.text.replace('{link}', said.linkText)} onClose={onClose} nav={done} />
  }
  // Waiting: the code, where to take it, and that this page will go on by itself.
  return (
    <Page title={title} onClose={onClose}>
      {link.link?.show_link_code ? (
        <>
          <p>{t('cr.link.enterCode')}</p>
          <p className="cr-wiz-code">{link.link.link_code}</p>
          <p>{t('cr.link.visit')}</p>
        </>
      ) : <p>{t('cr.link.visitOnly')}</p>}
      <p className="cr-wiz-strong">{link.link?.reg_url}</p>
      <p className="cr-wiz-gap" />
      <p>{t('cr.link.refresh', { service: name })}</p>
    </Page>
  )
}

// --- rooms ---------------------------------------------------------------------------------------

function RoomList({ zones, household, push, t }) {
  const rooms = Object.values(zones).filter((z) => !z.local && (!household || household.zone_uuids.includes(z.uuid))).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Screen title={t('desk.prefs.roomSettings')}>
      {rooms.map((room) => (
        <Row key={room.uuid} lead={<span className="cr-zone-icon cr-zone-icon-s"><RoomMark uri={room.room_icon} size={38} /></span>} title={room.name}
             trail={<span className="cr-dirtag">›</span>} onClick={() => push('room', { uuid: room.uuid })} />
      ))}
    </Screen>
  )
}

// The names the controller offers for a room, each with the picture the speakers keep beside
// it: choosing one gives the room both. A name typed by hand leaves the picture as it is.
const ROOM_NAMES = [['bathroom'], ['bedroom'], ['den'], ['dining'], ['family'], ['foyer'], ['garage'], ['garden'], ['guestroom'], ['hallway'], ['kitchen'],
  ['library'], ['living'], ['lounge', 'living'], ['masterbedroom'], ['media'], ['office'], ['patio'], ['playroom'], ['pool'], ['portable'], ['tvroom']]

// The settings a soundbar's own speakers add, by the name the speakers give each: a switch, or
// a level with its range.
const EQ_SWITCHES = { SubEnable: 'desk.room.sub', SurroundEnable: 'desk.room.surround' }
const EQ_LEVELS = { SubGain: ['desk.room.subLevel', -15, 15], SurroundLevel: ['desk.room.surroundLevel', -15, 15], AudioDelay: ['desk.room.audioDelay', 0, 5] }

function RoomMenu({ uuid, zones, t }) {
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
  if (!zone) return <Screen title={t('desk.prefs.roomSettings')} />
  const apply = async (patch) => {
    setBusy(true)
    try { setExtras(await api.setRoomSettings(uuid, patch)) } catch { /* the notice carries it */ }
    setBusy(false)
  }
  const eq = extras?.eq || {}
  const has = (key) => Boolean(extras) && key in extras
  const base = (model) => (model || '').replace(/ \(Gen \d\)$/, '')
  const candidates = zoneList.filter((z) => z.uuid !== zone.uuid && !z.paired && base(z.model) === base(zone.model) && canStereoPair(z) && canStereoPair(zone))
  const level = EQ_LEVELS[open] || null
  return (
    <>
      <Screen title={zone.name}>
        <Row title={`${t('desk.prefs.roomName')} (${zone.name})`} onClick={() => setOpen('name')} />
        <Switch label={t(zone.paired ? 'cr.set.statusLights' : 'cr.set.statusLight')} checked={Boolean(extras?.status_light)} disabled={!extras || busy} onChange={(on) => apply({ status_light: on })} />
        <Go title={t('cr.set.musicEq')} onClick={() => setOpen('eq')} />
        {has('line_in_level') && (
          <>
            <Row title={`${t('desk.room.lineInName')} (${extras.line_in_name || ''})`} onClick={() => setOpen('lineInName')} />
            <SetRow label={t('desk.room.lineInLevel')} shown={t('cr.set.level', { n: extras.line_in_level })} value={String(extras.line_in_level)} disabled={busy}
                    options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: t('cr.set.level', { n: i + 1 }) }))}
                    onPick={(next) => apply({ line_in_level: Number(next) })} />
          </>
        )}
        {has('autoplay_room') && (
          <>
            <SetRow label={t('desk.room.autoplayRoom')} shown={zones[extras.autoplay_room]?.name || t('desk.room.autoplayOff')} value={extras.autoplay_room || ''} disabled={busy}
                    options={[{ value: '', label: t('desk.room.autoplayOff') }, ...zoneList.filter((z) => !z.local).map((z) => ({ value: z.uuid, label: z.name }))]}
                    onPick={(next) => apply({ autoplay_room: next })} />
            {extras.autoplay_room && <Switch label={t('desk.room.autoplayLinked')} checked={Boolean(extras.autoplay_linked)} disabled={busy} onChange={(on) => apply({ autoplay_linked: on })} />}
            {extras.autoplay_room && <Switch label={t('desk.room.autoplayUseVolume')} checked={Boolean(extras.autoplay_use_volume)} disabled={busy} onChange={(on) => apply({ autoplay_use_volume: on })} />}
            {extras.autoplay_room && extras.autoplay_use_volume && <Row title={t('desk.room.autoplayVolume')} onClick={() => setOpen('autoplayVolume')} />}
          </>
        )}
        {has('tv_autoplay') && <Switch label={t('desk.room.tvAutoplay')} checked={Boolean(extras.tv_autoplay)} disabled={busy} onChange={(on) => apply({ tv_autoplay: on })} />}
        {has('tv_autoplay') && extras.tv_autoplay && <Switch label={t('desk.room.tvUngroup')} checked={Boolean(extras.tv_autoplay_ungroup)} disabled={busy} onChange={(on) => apply({ tv_autoplay_ungroup: on })} />}
        {has('ir_light') && <Switch label={t('desk.room.irLight')} checked={Boolean(extras.ir_light)} disabled={busy} onChange={(on) => apply({ ir_light: on })} />}
        {has('ir_repeater') && <Switch label={t('desk.room.irRepeater')} checked={Boolean(extras.ir_repeater)} disabled={busy} onChange={(on) => apply({ ir_repeater: on })} />}
        {Object.entries(EQ_SWITCHES).filter(([key]) => key in eq).map(([key, label]) => (
          <Switch key={key} label={t(label)} checked={eq[key] === 1} disabled={busy} onChange={(on) => apply({ eq: { [key]: on ? 1 : 0 } })} />
        ))}
        {Object.entries(EQ_LEVELS).filter(([key]) => key in eq).map(([key, [label]]) => <Row key={key} title={t(label)} onClick={() => setOpen(key)} />)}
        {zone.paired ? <Row title={t('desk.room.separate')} onClick={() => setOpen('separate')} />
          : canStereoPair(zone) ? <Row title={t('desk.room.createPair')} onClick={() => setOpen('pair')} /> : null}
      </Screen>
      {open === 'name' && (
        <Page title={t('desk.prefs.roomName')} list onClose={() => setOpen('')}
              options={[
                { key: 'new', label: t('cr.room.enterNew'), onPick: () => setOpen('typeName') },
                ...ROOM_NAMES.map(([key, icon = key]) => {
                  const label = t(`cr.room.${key}`)
                  return { key, label, current: label === zone.name, onPick: () => { setOpen(''); apply({ name: label !== zone.name ? label : undefined, icon: `x-rincon-roomicon:${icon}` }) } }
                }),
              ]} />
      )}
      {open === 'typeName' && (
        <KeyboardPage fields={[{ prompt: t('cr.queue.enterNew'), initial: zone.name }]} doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('cr.space')}
                      onBack={() => setOpen('name')} onDone={([name]) => { setOpen(''); if (name && name !== zone.name) actions.rename(uuid, name) }} />
      )}
      {open === 'lineInName' && (
        <KeyboardPage fields={[{ prompt: t('desk.room.lineInName'), initial: extras?.line_in_name || '' }]} doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('cr.space')}
                      onBack={() => setOpen('')} onDone={([name]) => { setOpen(''); if (name && name !== extras?.line_in_name) apply({ line_in_name: name }) }} />
      )}
      {open === 'autoplayVolume' && <SliderPop title={t('desk.room.autoplayVolume')} value={extras?.autoplay_volume ?? 0} onClose={() => setOpen('')} onCommit={(v) => apply({ autoplay_volume: v })} />}
      {level && <SliderPop title={t(level[0])} value={eq[open] ?? 0} min={level[1]} max={level[2]} minLabel={level[1] < 0 ? '-' : ''} maxLabel={level[1] < 0 ? '+' : ''} onClose={() => setOpen('')} onCommit={(v) => apply({ eq: { [open]: v } })} />}
      {open === 'eq' && <EqWindow zone={zone} onClose={() => setOpen('')} />}
      {open === 'separate' && (
        <Confirm title={t('desk.room.separateBody', { room: zone.name })} action={t('desk.room.separate')}
                 onConfirm={() => { setOpen(''); actions.separateStereoPair(uuid) }} onClose={() => setOpen('')} />
      )}
      {open === 'pair' && (
        <Page title={t('desk.room.stereoPair')} onClose={() => setOpen('')} text={candidates.length ? t('desk.room.pairWith') : t('cr.noPairCandidates')}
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
    <div className="cr-tone">
      <span className="cr-tone-label">{label}</span>
      <span className="cr-tone-end">{minLabel}</span>
      <Bar min={min} max={max} step={0.05} value={value} label={label} onCommit={commit} center={min + max === 0} />
      <span className="cr-tone-end">{maxLabel}</span>
    </div>
  )
}

// Music Equalization: bass, treble, and balance on sliders, and loudness on or off, on a pale
// page with Reset All and Done on the charcoal bar under it.
function EqWindow({ zone, onClose }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const uuid = zone.uuid
  if (zone.fixed_output) return <Page title={t('cr.set.musicEq')} text={t('desk.prefs.eqFixed')} onClose={onClose} />
  return (
    <Window kind="panel" navStyle="settings" title={t('cr.set.musicEq')} onClose={onClose} className="cr-wiz cr-roomsettings cr-eq"
            nav={[{ pos: 'lm', text: t('cr.set.resetAll'), onPress: () => actions.setTone(uuid, { bass: 0, treble: 0, balance: 0, loudness: true }) }, { pos: 'rm', text: t('common.done'), onPress: onClose }]}>
      <header className="cr-wiz-head"><h2>{`${t('cr.set.musicEq')} - ${zone.name}`}</h2></header>
      <div className="cr-window-body" data-tab="sound" data-balance={zone.has_balance !== false || undefined}>
        <div className="cr-stack">
          <Tone label={t('desk.prefs.bass')} value={zone.bass ?? 0} min={-10} max={10} onChange={(v) => actions.setTone(uuid, { bass: v })} />
          <Tone label={t('desk.prefs.treble')} value={zone.treble ?? 0} min={-10} max={10} onChange={(v) => actions.setTone(uuid, { treble: v })} />
          {zone.has_balance !== false && (
            <Tone label={t('desk.prefs.balance')} value={zone.balance ?? 0} min={-100} max={100} minLabel={t('desk.prefs.left')} maxLabel={t('desk.prefs.right')} onChange={(v) => actions.setTone(uuid, { balance: v })} />
          )}
          <div className="cr-eq-loud" role="radiogroup" aria-label={t('desk.prefs.loudness')}>
            <span>{t('desk.prefs.loudness')}</span>
            <button type="button" role="radio" aria-checked={!zone.loudness} onClick={() => actions.setTone(uuid, { loudness: false })}>{t('cr.off')}<i aria-hidden="true" /></button>
            <button type="button" role="radio" aria-checked={Boolean(zone.loudness)} onClick={() => actions.setTone(uuid, { loudness: true })}>{t('cr.on')}<i aria-hidden="true" /></button>
          </div>
        </div>
      </div>
    </Window>
  )
}

// --- the controller's own settings ---------------------------------------------------------------

function ControllerMenu({ push, t, onLock }) {
  const prefs = usePrefs()
  const [open, setOpen] = useState('')
  const sleepOptions = SLEEP_STEPS.map((s) => ({ value: String(s), label: durationLabel(t, s) }))
  const sounds = { on: t('win.alarm.on'), off: t('win.alarm.off'), keyboard: t('cr.set.keyboardOnly') }
  return (
    <>
      <Screen title={t('cr.setup.appearance')}>
        <Row title={t('cr.lock')} onClick={() => setOpen('lock')} />
        <SetRow label={t('cr.set.sounds')} shown={sounds[prefs.sound]} value={prefs.sound} options={Object.entries(sounds).map(([value, label]) => ({ value, label }))}
                onPick={(next) => { writePref('sound', next); setTimeout(() => keySound(next === 'keyboard' ? 'key' : 'down'), 0) }} />
        <SetRow label={t('cr.set.sleepUndocked')} shown={durationLabel(t, prefs.sleepUndocked)} value={String(prefs.sleepUndocked)} options={sleepOptions} onPick={(next) => writePref('sleepUndocked', next)} />
        <SetRow label={t('cr.set.sleepDocked')} shown={durationLabel(t, prefs.sleepDocked)} value={String(prefs.sleepDocked)} options={sleepOptions} onPick={(next) => writePref('sleepDocked', next)} />
        <Row title={t('cr.set.screenBrightness')} onClick={() => setOpen('screen')} />
        <Row title={t('cr.set.buttonBrightness')} onClick={() => setOpen('buttons')} />
        <Go title={t('cr.set.advanced')} onClick={() => push('controllerAdvanced')} />
        <Go title={t('common.theme')} onClick={() => push('theme')} />
      </Screen>
      {open === 'lock' && (
        <Page title={t('cr.lock')} text={t('cr.set.lockText')} onClose={() => setOpen('')}
              options={[{ label: t('cr.lock'), onPick: () => { setOpen(''); onLock?.() } }]} />
      )}
      {open === 'screen' && <SliderPop title={t('cr.set.screenBrightness')} value={prefs.screenBrightness} onClose={() => setOpen('')} onCommit={(v) => writePref('screenBrightness', v)} />}
      {open === 'buttons' && <><KeysLit /><SliderPop title={t('cr.set.buttonBrightness')} value={prefs.buttonBrightness} onClose={() => setOpen('')} onCommit={(v) => writePref('buttonBrightness', v)} /></>}
    </>
  )
}

// While Button Brightness is being set, the keys light at the level chosen, even in a bright
// room where they would be dark, so there is something to see.
function KeysLit() {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('sonora:crkeys', { detail: true }))
    return () => window.dispatchEvent(new CustomEvent('sonora:crkeys', { detail: false }))
  }, [])
  return null
}

function ControllerAdvanced({ t, onTurnOff }) {
  const { language, languages, selectLanguage } = useI18n()
  const prefs = usePrefs()
  const [open, setOpen] = useState('')
  const current = languages.find((l) => l.code === language)
  const motion = { on: t('win.alarm.on'), off: t('win.alarm.off'), charge: t('cr.set.offWhileCharging') }
  return (
    <>
      <Screen title={t('cr.set.advanced')}>
        <SetRow label={t('cr.set.motion')} shown={motion[prefs.motion]} value={prefs.motion} options={Object.entries(motion).map(([value, label]) => ({ value, label }))}
                onPick={(next) => writePref('motion', next)} />
        <Row title={`${t('common.language')} (${current?.name || language})`} onClick={() => setOpen('language')} />
        <Row title={t('cr.set.turnOff')} onClick={() => setOpen('off')} />
        <Row title={t('cr.set.restart')} onClick={() => setOpen('restart')} />
      </Screen>
      {open === 'language' && (
        <Page title={t('common.language')} list onClose={() => setOpen('')}
              options={languages.map((l) => ({ key: l.code, label: l.name, current: l.code === language, onPick: () => { setOpen(''); if (l.code !== language) selectLanguage(l.code) } }))} />
      )}
      {open === 'off' && (
        <Confirm title={t('cr.set.turnOffText')} action={t('cr.set.turnOffAction')} onClose={() => setOpen('')} onConfirm={() => { setOpen(''); onTurnOff?.() }} />
      )}
      {open === 'restart' && (
        <Confirm title={t('cr.set.restartText')} action={t('cr.set.restartAction')} onClose={() => setOpen('')} onConfirm={() => window.location.reload()} />
      )}
    </>
  )
}

// The one page that is Sonora's and not the controller's: the theme chooser every theme
// carries, which is the way out of this one.
function ThemeField({ label, children, hint = '' }) {
  // A dropdown is the controller's own settings row and writes the label into itself,
  // "Theme (CR200)", so it wants no second label standing over it. Everything else -- the
  // appearance buttons -- keeps the label above, the way the rest of the settings read.
  const kids = React.Children.toArray(children)
  if (kids.length === 1 && React.isValidElement(kids[0]) && kids[0].type === Select) {
    return (
      <>
        {React.cloneElement(kids[0], { rowLabel: label })}
        {hint && <p className="cr-dim">{hint}</p>}
      </>
    )
  }
  return (
    <div className="cr-setting">
      <span className="cr-setting-label">{label}</span>
      <div className="cr-setting-value">{children}</div>
      {hint && <p className="cr-dim">{hint}</p>}
    </div>
  )
}
function ThemePage() {
  const { t } = useI18n()
  const prefs = usePrefs()
  return (
    <div className="cr-setup-page" data-page="appearance">
      <header className="cr-header"><h1>{t('common.theme')}</h1></header>
      <div className="cr-stack">
        <ThemeChooser Field={ThemeField} Select={Select} changed={false} onApply={() => {}} classes={{
          select: 'cr-select', button: 'cr-btn cr-btn-line cr-btn-s', primary: 'cr-btn cr-btn-solid cr-btn-s',
          preview: 'cr-theme-preview', version: 'cr-theme-version', blurb: 'cr-dim',
          noshot: 'cr-theme-noshot', actions: 'cr-inline', error: 'cr-error', manage: 'cr-theme-manage',
        }} />
        {/* Whether the controller stands in its cradle: it goes in or comes out on the spot, and is
            charged and timed as a docked controller was. Not on a phone. */}
        {!onPhone() && (
          <Select rowLabel={t('cr.controllerMode')} value={prefs.docked ? 'docked' : 'undocked'} onChange={(event) => writePref('docked', event.target.value === 'docked' ? '1' : '0')}>
            <option value="undocked">{t('cr.undocked')}</option>
            <option value="docked">{t('cr.docked')}</option>
          </Select>
        )}
      </div>
    </div>
  )
}

function AdvancedMenu({ t }) {
  const [prefs, setPrefs] = useState(readLibraryPrefs)
  return (
    <Screen title={t('cr.set.advanced')}>
      <SetRow label={t('cr.sortFoldersBy')} shown={t(`desk.library.sort.${prefs.folderSort}`)} value={prefs.folderSort}
              options={FOLDER_SORTS.map((o) => ({ value: o, label: t(`desk.library.sort.${o}`) }))}
              onPick={(next) => setPrefs(writeLibraryPrefs({ folderSort: next }))} />
    </Screen>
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
        {error && <p className="cr-error">{error}</p>}
        {data && (
          <>
            <Row title={`${t('desk.time.timeZone')} (${zoneEntry ? zoneLabel(zoneEntry) : t('desk.time.notSet')})`} disabled={busy} onClick={() => setOpen('zone')} />
            {zoneEntry?.dst && <Switch label={t('cr.set.dst')} checked={Boolean(data.auto_dst)} disabled={busy} onChange={(on) => apply({ auto_dst: on })} />}
            {!fixed && <Switch label={t('cr.set.internetTime')} checked={internet} disabled={busy} onChange={(on) => apply({ internet_time: on })} />}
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
    <Page title={t('desk.about.title')} onClose={onClose} className="cr-about">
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

// Online Updates: what is waiting for the speakers of every system, S1 and S2 alike, whichever
// room is in hand, with a key to start it, and whether a newer Sonora is out.
function UpdatesPage({ households, updates, appUpdate, onClose, onMessage }) {
  const { t } = useI18n()
  const known = households.map((h) => ({ household: h.id, update: updates.updates[h.id] }))
  const installing = known.some(({ update }) => update?.updating?.length > 0)
  const waiting = known.filter(({ update }) => update?.pending && !update?.updating?.length)
  const lines = [
    installing ? t('desk.update.started') : '',
    waiting.length ? updateNoticeText(t, households, waiting) : '',
    appUpdate ? `${APP.name}: ${t('about.updateAvailable', { version: appUpdate.latest })}\n${APP.releases || APP.source}` : '',
  ].filter(Boolean)
  // Under what there is to say about updates (that there is one, or that the system is up to
  // date): Sonora, and every product of every system, each with the software it runs, as a list
  // of two-line entries, the name over what it is, with the version at the right.
  const zones = useSystem().zones
  const several = new Set(households.map((h) => h.generation).filter(Boolean)).size > 1
  // The Update key asks first: the warning that playback stops while each room updates.
  const [asking, setAsking] = useState(false)
  const start = async () => {
    setAsking(false)
    const done = await Promise.all(waiting.map(({ household }) => api.startSoftwareUpdate(household).catch(() => null)))
    waiting.forEach(({ household }, i) => { if (done[i]?.started?.length) updates.clear(household) })
    if (done.some((each) => each?.started?.length)) onMessage?.(t('desk.update.started'))
    onClose()
  }
  return (
    <>
    <Page title={t('cr.set.onlineUpdates')} text={lines.join('\n\n') || t('cr.set.upToDate')} onClose={onClose}
          options={waiting.length ? [{ label: t('desk.update.start'), onPick: () => setAsking(true) }] : null}>
      <div className="cr-upd">
        <div className="cr-upd-row"><span className="cr-upd-name">{APP.name}</span><span className="cr-upd-ver">{APP.version}</span></div>
        {households.map((h) => (
          <React.Fragment key={h.id}>
            {several && <p className="cr-upd-head">{h.generation}</p>}
            {playersOf(h, Object.values(zones)).map((p) => {
              // The version waiting for this player, under the one it runs. A legacy player's
              // target is its own, not the system's.
              const mine = updates.updates[h.id]
              const going = (mine?.updating || []).some((name) => name === p.name || name === playerLabel(p) || name === zones[p.uuid]?.name)
              const target = mine?.pending ? (mine.targets || []).find((each) => each.uuid === p.uuid) : null
              return (
                <div key={`${p.uuid}-${p.role || ''}`} className="cr-upd-row">
                  <span className="cr-upd-name">{playerLabel(p)}<small>{p.model || ''}</small></span>
                  <span className="cr-upd-ver">
                    <span>{versionLabel(p.display_version, p.software_version)}</span>
                    {going && <em>{t('desk.update.started')}</em>}
                    {!going && target && <em><UpdateGlyph size={14} />{versionLabel(target.display, target.version)}</em>}
                  </span>
                </div>
              )
            })}
          </React.Fragment>
        ))}
      </div>
    </Page>
    {asking && (
      <Confirm title={updateTitle(t, waiting)} body={t('desk.update.interrupt')}
               action={t('desk.update.start')} cancelLabel={t('desk.update.notNow')}
               onClose={() => setAsking(false)} onConfirm={start} />
    )}
    </>
  )
}

// A song from a music folder is to play in This browser, and Sonora has no login for the
// folder (lib/libraryLogin.js). Cancel leaves its songs out.
export function LibraryLoginAsk() {
  const { libraryLogin } = useSystem()
  return libraryLogin ? <LibraryLogin key={libraryLogin.folder} asked={libraryLogin} /> : null
}

function LibraryLogin({ asked }) {
  const { t } = useI18n()
  const [user, setUser] = useState(asked.username)
  const [typing, setTyping] = useState(false)
  useEffect(() => { asked.shown() }, [])  // eslint-disable-line react-hooks/exhaustive-deps
  if (typing) {
    return (
      <KeyboardPage fields={[{ prompt: t('desk.library.username'), initial: user }, { prompt: t('desk.library.password'), secret: true }]}
                    doneText={t('common.ok')} backLabel={t('common.back')} spaceLabel={t('cr.space')} onBack={() => setTyping(false)}
                    onDone={([name, pass]) => { setUser(name); setTyping(false); asked.submit(name, pass) }} />
    )
  }
  return (
    <Confirm title={asked.title} body={asked.error || `${asked.body} ${asked.keeps}`} action={t('common.ok')} disabled={asked.busy}
             onConfirm={() => setTyping(true)} onClose={asked.cancel} />
  )
}
