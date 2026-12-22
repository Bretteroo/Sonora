import { usePanelNavigation } from './panelNavigation.js'
import React, { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { api } from '../../frontend/src/lib/api.js'
import { orderedHouseholds, logStamp } from '../../frontend/src/lib/format.js'
import { zoneLabel } from '../../frontend/src/lib/timezones.js'
import { useServiceLink } from '../../frontend/src/lib/useServiceLink.js'
import { useCloudAccount } from '../../frontend/src/lib/useCloudAccount.js'
import { playersOf, playerLabel } from '../../frontend/src/lib/players.js'
import { useRemoveChoice } from '../../frontend/src/lib/useRemoveChoice.js'
import { useLibrarySettings } from '../../frontend/src/lib/useLibrarySettings.js'
import { useDiagnostics } from '../../frontend/src/lib/useDiagnostics.js'
import { serviceLinkedMessage, LinkedMessage } from '../../frontend/src/lib/serviceLinkedMessage.js'
import { CautionBadge, serviceCaution } from '../../frontend/src/components/CautionBadge.jsx'
import { readLibraryPrefs, writeLibraryPrefs, FOLDER_SORTS } from '../../frontend/src/lib/libraryPrefs.js'
import { chosenHousehold } from '../../frontend/src/lib/shellSelection.js'
import ThemeChooser from '../../frontend/src/components/ThemeChooser.jsx'
import S2Upgrade from '../../frontend/src/components/S2Upgrade.jsx'
import NetworkMap, { HealthDonut, MeshGuidance, forSystem } from '../../frontend/src/components/NetworkMap.jsx'
import ParentalControls from '../../frontend/src/components/ParentalControls.jsx'
import * as I from './icons.jsx'
import { cx, Sheet, Button, IconButton, Switch, Confirm, Empty, Busy, Menu, MenuItem, MenuSep, Select, TextField, ListItem, SystemPicker, Loading, Kbd, Skeleton } from './m3.jsx'
import { StandardPanelTitle, closestPanelControl, movePanelFocus, panelHeaderRows, visiblePanelRows } from './StandardPanel.jsx'
import { SHAPES } from './shapes.js'
import Scrollbar from './Scrollbar.jsx'
import { isTenfootTextEntry } from './navigation.js'
import { readDynamic, writeDynamic } from './color.js'
import { ServiceCatalog, ServiceFilter } from './ServiceCatalog.jsx'
import { versionLabel, updateForPlayer, speakerUpdateTitle, updateBuildsLabel } from '../../frontend/src/lib/version.js'
import SpeakerUpdateNotice from '../../frontend/src/components/SpeakerUpdateNotice.jsx'
import { useSpeakerUpdates } from './data.js'
import { TimeField, DateField, clockHours, HOUSEHOLD_CLOCK_CHANGED, useHouseholdClock } from './Pickers.jsx'

export const PAGES = ['account', 'services', 'library', 'time', 'systems', 'parental', 's2', 'network', 'appearance', 'log']
const PAGE_ICONS = { account: I.Person, services: I.Link, library: I.Library, time: I.Clock, systems: I.Speaker, parental: I.Prohibit, s2: I.Sparkle, network: I.Signal, appearance: I.Palette, log: I.Warning }

const settingsRowSelector = '.tf-li, .tf-setting, .tf-toolbar-row, .tf-inline, .tf-parental-row, .tf-seg, .theme-pill, .s2-opt, .s2-links, tr'
const settingsRow = (control) => control.closest(settingsRowSelector) || control
const networkRoom = (control) => control.closest('.nm-grid > .nm-card')

function settingsRows(controls, network) {
  const rows = new Map()
  const networkRows = new Map()
  for (const control of controls) {
    const card = network && networkRoom(control)
    let row = (network && control.closest('.nm-mesh-links')) || settingsRow(control)
    if (card) {
      const grid = card.parentElement
      const top = card.getBoundingClientRect().top
      if (!networkRows.has(grid)) networkRows.set(grid, new Map())
      const gridRows = networkRows.get(grid)
      if (!gridRows.has(top)) gridRows.set(top, card)
      row = gridRows.get(top)
    }
    if (!rows.has(row)) rows.set(row, [])
    rows.get(row).push(control)
  }
  return [...rows.values()]
}

function focusSettingsControl(control, options) {
  if (control && networkRoom(control) && control.tabIndex < 0) control.tabIndex = -1
  control?.focus(options)
}

const settingsControls = (root, header = false) => {
  const network = root?.dataset.settingsPage === 'network'
  const controls = [...(root?.querySelectorAll(network
    ? 'button, input, select, textarea, a[href], summary, [tabindex], .nm-grid > .nm-card-gone'
    : 'button, input, select, textarea, a[href], summary, [tabindex]') || [])]
    .filter((element) => (element.tabIndex >= 0 || (network && element.matches('.nm-card-gone, .nm-card .nm-details > summary')) || (header && element.matches('button[role="radio"]'))) && !element.matches(':disabled, [aria-disabled="true"]') &&
      !element.closest('[inert], [hidden], [aria-hidden="true"]') && element.getClientRects().length > 0)
    .filter((element) => !network || !element.closest('.nm-mesh:not([open]) .nm-mesh-links'))
  if (root?.dataset.settingsPage === 'appearance') {
    controls.sort((a, b) => settingsRow(a).getBoundingClientRect().top - settingsRow(b).getBoundingClientRect().top ||
      a.getBoundingClientRect().left - b.getBoundingClientRect().left)
  }
  return controls
}

const HeaderActionsContext = React.createContext(null)

function SettingsHeaderActions({ children }) {
  const header = useContext(HeaderActionsContext)
  return header && createPortal(children, header)
}

function SettingsPanel({ title, pageKey, position, onBack, onClose, modal = false, secondary, children }) {
  const { t } = useI18n()
  const viewportId = React.useId()
  const panel = useRef(null)
  const header = useRef(null)
  const [headerActions, setHeaderActions] = useState(null)
  const viewport = useRef(null)
  const lastControl = useRef(null)
  const readingPage = pageKey === 'log' || (pageKey === 'shortcuts' && !modal)
  const headerRows = () => panelHeaderRows(header.current, (row) => settingsControls(row, true))
  const entryControl = (control, controls) => {
    if (viewport.current?.dataset.settingsPage !== 'appearance' || !control?.closest('.theme-pill')) return control
    return controls.find((candidate) => settingsRow(candidate) === settingsRow(control) &&
      candidate.matches('button[aria-pressed="true"]')) || control
  }
  const focusVisible = () => {
    const list = viewport.current
    const visible = visiblePanelRows(list, settingsControls(list), (control) =>
      (list.dataset.settingsPage === 'network' && networkRoom(control)) || settingsRow(control))
    const control = visible.includes(lastControl.current) ? lastControl.current : visible[Math.floor(visible.length / 2)]
    focusSettingsControl(entryControl(control, visible) || list, { preventScroll: true })
  }

  useLayoutEffect(() => {
    lastControl.current = null
    if (modal) return
    const list = viewport.current
    const saved = pageKey ? null : position?.current
    const controls = settingsControls(list)
    const remembered = saved && controls.find((button) => button.dataset.settingsCategory === saved.id)
    list.scrollTop = saved?.top || 0
    focusSettingsControl(readingPage ? list : remembered || controls[0] || list, { preventScroll: true })
  }, [pageKey, modal, position, readingPage])

  usePanelNavigation(panel, modal ? null : { focusEntry: focusVisible, back: onBack })

  const onKeyDown = (event) => {
    const { target, key } = event
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
    const consume = () => { event.preventDefault(); event.stopPropagation() }
    if (!panel.current.contains(target)) return

    const typing = isTenfootTextEntry(target)
    const advisorOption = pageKey === 's2' && target.matches('.s2-opt input[type="radio"]')
    if (key === 'Backspace' || (key === 'Escape' && modal)) {
      event.stopPropagation()
      if (typing && !advisorOption && key === 'Backspace') return
      event.preventDefault()
      if (!event.repeat) (key === 'Escape' ? onClose : onBack)()
      return
    }
    if (readingPage && key === 'Enter' && target === viewport.current) {
      consume()
      if (!event.repeat) {
        const controls = settingsControls(viewport.current)
        const visible = visiblePanelRows(viewport.current, controls, settingsRow)
        const choices = visible.length ? visible : controls
        if (choices.length) choices[(choices.indexOf(lastControl.current) + 1) % choices.length].focus()
      }
      return
    }
    if (key === 'Enter' && target.matches('input[type="checkbox"], input[type="radio"]')) {
      consume()
      if (!event.repeat) target.click()
      return
    }

    const vertical = key === 'ArrowUp' || key === 'ArrowDown'
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    if ((!vertical && !horizontal) || target.closest('.tf-scrollbar') || target.matches('select') || (typing && target.matches('textarea'))) return
    if (horizontal && ((typing && !advisorOption) || target.matches('input[type="range"], [role="slider"]') ||
                       (!header.current.contains(target) && target.matches('.tf-seg [role="radio"]')))) return

    const list = viewport.current
    const controls = settingsControls(list)
    if (readingPage && list.contains(target) && (pageKey !== 'shortcuts' || vertical)) {
      consume()
      if (vertical) list.scrollTop += key === 'ArrowDown' ? 80 : -80
      else (headerRows()[1][0] || headerRows()[0][0])?.focus({ preventScroll: true })
      return
    }
    if (pageKey === 'time' && horizontal) {
      const current = target.dataset.timeControl
      const wanted = key === 'ArrowRight' && current === 'date-format' ? 'time-format'
        : key === 'ArrowLeft' && current === 'time-format' ? 'date-format' : null
      const next = wanted && controls.find((control) => control.dataset.timeControl === wanted)
      if (next) {
        consume()
        next.focus()
        return
      }
    }
    const reading = target === list
    const rows = settingsRows(controls, pageKey === 'network')
    const rowIndex = rows.findIndex((row) => row.includes(target))
    const rowControls = reading ? [list] : rows[rowIndex]
    if (pageKey === 'network' && vertical) {
      const firstRooms = rows.find((row) => row.some(networkRoom))
      const guidance = controls.find((control) => control.matches('.nm-mesh-links a'))
      const mesh = controls.find((control) => control.matches('.nm-mesh > summary'))
      const inGuidance = target.closest('.nm-mesh-links')
      let next
      if (key === 'ArrowUp') {
        if (inGuidance) next = mesh
        else if (rowControls === firstRooms && firstRooms) next = guidance || mesh
      } else if (inGuidance || target === mesh) {
        next = (target === mesh && guidance) || firstRooms?.[0]
      }
      if (next) {
        consume()
        focusSettingsControl(next)
        return
      }
    }
    if (horizontal && rowControls?.length > 1 && (pageKey === 'network' || target.closest('.s2-links'))) {
      if (networkRoom(target)) {
        rowControls.sort((a, b) => networkRoom(a).getBoundingClientRect().left - networkRoom(b).getBoundingClientRect().left)
      }
      const adjacent = rowControls[rowControls.indexOf(target) + (key === 'ArrowLeft' ? -1 : 1)]
      if (adjacent) {
        consume()
        focusSettingsControl(adjacent)
        return
      }
    }
    const thumb = panel.current.querySelector('.tf-scrollbar:not([inert]) .tf-scroll-thumb')
    consume()
    movePanelFocus({
      key, target, headerRows: headerRows(), rowControls, thumb,
      firstRow: reading ? list.scrollTop <= 0 : rowIndex === 0,
      enterList: () => focusSettingsControl(readingPage ? list :
        entryControl(controls.includes(lastControl.current) ? lastControl.current : controls[0] || list, controls)),
      moveRow: (delta) => {
        if (reading) {
          list.scrollTop += delta * 80
          return
        }
        const next = rows[rowIndex + delta]
        if (next) {
          const cards = pageKey === 'network' && next.every(networkRoom) ? next.map(networkRoom) : null
          const control = cards && networkRoom(target)
            ? next[cards.indexOf(closestPanelControl(networkRoom(target), cards))]
            : closestPanelControl(target, next)
          focusSettingsControl(entryControl(control, next))
        }
      },
    })
  }

  return (
    <div className="tf-settings-panel" ref={panel} onKeyDownCapture={onKeyDown}>
      <header ref={header}>
        <StandardPanelTitle className="tf-settings-panel-header" title={title}
          start={<IconButton data-settings-back label={t('common.back')} onClick={onBack}><I.Back /></IconButton>}
          end={<IconButton label={t('common.close')} onClick={onClose}><I.Close /></IconButton>} />
        <div className="tf-settings-header-actions" ref={setHeaderActions} data-panel-secondary>{secondary}</div>
      </header>
      <div className="tf-settings-panel-body">
        <div className="tf-settings-viewport" id={viewportId} ref={viewport} tabIndex={-1} data-settings-page={pageKey || undefined}
             data-reading-page={readingPage || undefined}
             data-autofocus={modal || undefined} role="group" aria-label={title}
             onFocus={(event) => {
               if (event.target !== viewport.current && viewport.current.contains(event.target)) lastControl.current = event.target
             }}>
          <HeaderActionsContext.Provider value={headerActions}>{children}</HeaderActionsContext.Provider>
        </div>
        {!readingPage && (
          <Scrollbar viewportRef={viewport} viewportId={viewportId} label={title} content={pageKey}
                     onReturn={focusVisible} onArrowRight={() => (headerRows()[1][0] || headerRows()[0][0])?.focus({ preventScroll: true })} />
        )}
      </div>
    </div>
  )
}

export default function SettingsPage({ households, zones, systemFilter, page, setPage, onLinkService, lastMusicService, lastTimeControl, playerAppearance, servicesVersion, onServicesChanged, onMessage, onAbout, onClose }) {
  const { t } = useI18n()
  const current = PAGES.includes(page) || page === 'shortcuts' ? page : ''
  const categoryPosition = useRef(null)
  const title = t(current === 'shortcuts' ? 'desk.shortcuts.title' : current ? `tf.settings.${current}` : 'common.settings')
  const open = (id, event) => {
    categoryPosition.current = { id, top: event.currentTarget.closest('.tf-settings-viewport').scrollTop }
    setPage(id)
  }
  const back = () => { if (current) setPage(''); else onClose() }

  return (
    <SettingsPanel title={title} pageKey={current} position={categoryPosition} onBack={back} onClose={onClose}>
      {current === 'shortcuts' ? <ShortcutList /> : current ? (
        <section className="tf-settings-detail" key={current} aria-label={title}>
          {!['appearance', 'library'].includes(current) && <p className="tf-muted">{t(`tf.settings.${current}.blurb`)}</p>}
          {current === 'account' && <AccountPage />}
          {current === 'services' && <ServicesPage households={households} zones={zones} onLinkService={onLinkService} lastMusicService={lastMusicService} version={servicesVersion} onChanged={onServicesChanged} onMessage={onMessage} />}
          {current === 'library' && <LibraryPage households={households} />}
          {current === 'time' && <TimePage households={households} lastTimeControl={lastTimeControl} />}
          {current === 'systems' && <SystemsPage households={households} zones={zones} />}
          {current === 'parental' && <ParentalPage />}
          {current === 's2' && <S2Upgrade />}
          {current === 'network' && <NetworkPage systemFilter={systemFilter} />}
          {current === 'appearance' && <AppearancePage {...playerAppearance} />}
          {current === 'log' && <LogPage />}
        </section>
      ) : (
        <nav className="tf-settings-categories" aria-label={title}>
          {PAGES.map((id) => {
            const Glyph = PAGE_ICONS[id]
            return (
              <ListItem key={id} data-settings-category={id} onClick={(event) => open(id, event)}
                        leading={<span className="tf-li-glyph"><Glyph /></span>} headline={t(`tf.settings.${id}`)} trailing={<I.Chevron />} />
            )
          })}
          <ListItem data-settings-category="shortcuts" leading={<span className="tf-li-glyph"><I.Keyboard /></span>}
                    headline={t('desk.shortcuts.title')} trailing={<I.Chevron />} onClick={(event) => open('shortcuts', event)} />
          <ListItem leading={<span className="tf-li-glyph"><I.Info /></span>} headline={t('about.menu')} onClick={onAbout} />
        </nav>
      )}
    </SettingsPanel>
  )
}

// --- content filters -------------------------------------------------------------

const MG_PARENTAL = {
  section: 'tf-stack', blurb: 'tf-muted', note: 'tf-muted', error: 'tf-error', button: 'tf-btn tf-btn-tonal tf-btn-xs', row: 'tf-parental-row', actions: 'tf-inline',
}
// Defined once, outside the page: written inside it, it was a new component on every render, and
// each switch was rebuilt whenever a playing track ticked.
const MgSwitch = ({ label, checked, disabled, hint, onChange }) => (
  <span title={hint || undefined}><Switch label={label} checked={checked} disabled={disabled} onChange={onChange} /></span>
)
function ParentalPage() {
  return <ParentalControls shape="switch" showTitle={false} classes={MG_PARENTAL} Toggle={MgSwitch} />
}

// --- music services ------------------------------------------------------------------

function ServicesPage({ households, zones, onLinkService, lastMusicService, version, onChanged, onMessage }) {
  const { t } = useI18n()
  const { servicesEpoch } = useSystem()
  const ordered = orderedHouseholds(households)
  const [tab, setTab] = useState(() => lastMusicService.current?.householdId || null)
  const activeTab = tab && ordered.some((h) => h.id === tab) ? tab : chosenHousehold(ordered)
  const [byHh, setByHh] = useState(null)
  const [menu, setMenu] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [renaming, setRenaming] = useState(null)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const servicesPage = useRef(null)
  const addService = useRef(null)
  const initialFocusPending = useRef(true)
  useEffect(() => {
    let canceled = false
    api.services().then((r) => {
      if (canceled) return
      const map = {}
      for (const hh of r.households || []) map[hh.household] = hh.in_use || []
      setByHh(map)
    }).catch(() => { if (!canceled) setByHh({}) })
    return () => { canceled = true }
  }, [version, servicesEpoch, tick])
  const services = (byHh && byHh[activeTab]) || []
  const household = ordered.find((h) => h.id === activeTab)
  const zoneFor = () => household?.zone_uuids?.find((u) => zones[u]) || household?.zone_uuids?.[0]

  useLayoutEffect(() => {
    if (!initialFocusPending.current || byHh === null) return
    const list = servicesPage.current.closest('.tf-settings-viewport')
    if (document.activeElement !== list) return
    const remembered = lastMusicService.current
    const index = remembered?.householdId === activeTab
      ? services.findIndex((s) => s.id === remembered.serviceId && (s.account_id ?? '') === remembered.accountId)
      : -1
    const buttons = servicesPage.current.querySelectorAll('[data-settings-service]')
    const target = buttons[index < 0 ? 0 : index] || addService.current
    if (!target) return
    initialFocusPending.current = false
    target.focus()
  })

  return (
    <div className="tf-stack" ref={servicesPage}>
      <SettingsHeaderActions>
        <SystemPicker households={ordered} value={activeTab} onChange={setTab} all={false} />
        <Button ref={addService} className="tf-services-add" variant="filled" size="s" icon={<I.Plus />} onClick={(event) => { event.currentTarget.focus(); setAdding(true) }}>{t('desk.add.button')}</Button>
      </SettingsHeaderActions>
      {byHh === null ? <Skeleton label={t('desk.browse.loading')} kind="list" rows={6} />
        : services.length === 0 ? <Empty icon={<I.Link />} title={t('tf.services.none')} /> : (
          <div className="tf-card tf-card-filled tf-list tf-settings-service-list">
            {services.map((s) => {
              const caution = serviceCaution(s)
              return (
                <ListItem key={`${s.id}-${s.account_id ?? ''}`}
                          leading={<span className="tf-li-logo">{s.icon ? <img src={s.icon} alt="" /> : <span className="tf-initials">{s.initials}</span>}{caution && <CautionBadge kind={caution} title={t(`services.caution.${caution}`, { gen: household?.generation })} />}</span>}
                          headline={<>{s.name}{s.nickname && s.nickname !== s.name ? <small> · {s.nickname}</small> : null}</>}
                          supporting={s.auth === 'Anonymous' ? t('win.services.anonymous')
                            : caution === 'sonos' ? t('tf.services.notLinked')
                            : t('tf.services.linked')}
                          trailing={<IconButton size="xs" label={t('desk.browse.actions')} data-settings-service
                                                onFocus={() => { lastMusicService.current = { householdId: activeTab, serviceId: s.id, accountId: s.account_id ?? '' } }}
                                                onClick={(event) => setMenu({ s, anchor: event.currentTarget })}><I.More /></IconButton>} />
              )
            })}
          </div>
        )}
      {error && <p className="tf-error">{error}</p>}
      {menu && (
        <Menu anchor={menu.anchor} align="right" onClose={() => setMenu(null)} title={menu.s.name}>
          {serviceCaution(menu.s) === 'sonos' && (
            <MenuItem icon={<I.Link />} onSelect={() => { setMenu(null); onLinkService?.({ sid: menu.s.id, householdId: activeTab, name: menu.s.name, account: menu.s.account_id ?? '', auth: menu.s.auth }) }}>
              {t('desk.browse.needsLink.action', { service: menu.s.name })}
            </MenuItem>
          )}
          {menu.s.auth !== 'Anonymous' && menu.s.sonora_linked && (
            <MenuItem icon={<I.Refresh />} onSelect={() => { setMenu(null); onLinkService?.({ sid: menu.s.id, householdId: activeTab, name: menu.s.name, account: menu.s.account_id ?? '', auth: menu.s.auth, reauthorize: true }) }}>
              {t('win.services.reauthorize')}
            </MenuItem>
          )}
          {menu.s.auth !== 'Anonymous' && <MenuItem icon={<I.Edit />} onSelect={() => { setMenu(null); setRenaming(menu.s) }}>{t('services.rename')}</MenuItem>}
          <MenuSep />
          <MenuItem icon={<I.Trash />} danger onSelect={() => { setMenu(null); setRemoving(menu.s) }}>{t('services.remove')}</MenuItem>
        </Menu>
      )}
      {renaming && (
        <Confirm title={t('services.renameTitle', { service: renaming.name })} body={t('win.services.editPrompt')} action={t('common.done')} icon={<I.Edit />}
                 input={{ initial: renaming.nickname || '', explicitEdit: true, label: t('services.rename') }} onClose={() => setRenaming(null)}
                 onConfirm={async (name) => {
                   const was = renaming
                   setRenaming(null)
                   try {
                     await api.renameServiceAccount(was.id, { zone: zoneFor(), account_id: was.account_id ?? '', nickname: name })
                     setByHh((map) => (map?.[activeTab] ? { ...map, [activeTab]: map[activeTab].map((s) => (s === was ? { ...s, nickname: name } : s)) } : map))
                     setTick((v) => v + 1); onChanged?.()
                     onMessage?.(t('services.renamed', { service: was.name, name }))
                   } catch (exc) { setError(exc?.message || String(exc)) }
                 }} />
      )}
      {removing && (
        <RemoveServiceDialog service={removing} zone={zoneFor()} gen={household?.generation} onClose={() => setRemoving(null)}
                             onDone={() => { setRemoving(null); setTick((v) => v + 1); onChanged?.(); onMessage?.(t('tf.serviceRemoved', { service: removing.name })) }}
                             onError={(msg) => { setRemoving(null); setError(msg) }} />
      )}
      {adding && <LinkServiceSheet households={households} initialTab={activeTab} onClose={() => setAdding(false)} onLinked={() => { setTick((v) => v + 1); onChanged?.() }} />}
    </div>
  )
}

function RemoveServiceDialog({ service, zone, gen, onClose, onDone, onError }) {
  const { t } = useI18n()
  const c = useRemoveChoice({ sid: service.id, zone, accountId: service.account_id ?? '', sonoraLinked: service.sonora_linked, onSystem: service.on_system, onDone })
  useEffect(() => { if (c.error) onError(t('services.removeFailed', { service: service.name, error: c.error })) }, [c.error]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Confirm title={t('services.removeTitle', { service: service.name })} danger icon={<I.Trash />}
             body={c.single === 'sonos' ? t('services.removeSonosBody', { service: service.name })
               : c.single === 'sonora' ? t('services.removeSonoraBody', { service: service.name })
               : t('services.removeChoose', { service: service.name })}
             action={c.busy ? t('services.removing', { service: service.name }) : t('services.confirmRemove')} disabled={!c.canConfirm || c.busy}
             onConfirm={c.submit} onClose={onClose}>
      {!c.single && (
        <div className="tf-stack">
          <Switch checked={c.sonora} disabled={!c.canSonora} onChange={c.setSonora} label={`${t('services.removeSonora')} — ${t('services.removeSonoraSub')}`} />
          <Switch checked={c.sonos} disabled={!c.canSonos} onChange={c.setSonos} label={`${t('services.removeSonos', { gen })} — ${t('services.removeSonosSub')}`} />
        </div>
      )}
    </Confirm>
  )
}

// Linking a service: the household's catalog, or straight into one service's
// sign-in. The provider hands out a code; the person signs in on the
// provider's site; the speakers are polled until the account lands.
export function LinkServiceSheet({ households, preset = null, initialTab = null, onClose, onLinked }) {
  const { t } = useI18n()
  const { zones } = useSystem()
  const presetZone = preset ? (households.find((h) => h.id === preset.householdId)?.zone_uuids || []).find((u) => zones[u]) : null
  const link = useServiceLink({
    preset: preset && presetZone ? { sid: preset.sid, name: preset.name, zone: presetZone, account_id: preset.account || '', auth: preset.auth, reauthorize: Boolean(preset.reauthorize) } : null,
    initialTab, onLinked,
  })
  const chosen = Boolean(link.chosen)
  const name = link.chosen?.service?.name
  const title = chosen ? name : t('desk.browse.addServices')
  const [filter, setFilter] = useState('')
  const filterInput = useRef(null)
  const flowAction = useRef(null)
  const previousStep = useRef(chosen)
  const back = chosen && !preset && link.status !== 'done' ? link.reset : onClose

  useLayoutEffect(() => {
    if (previousStep.current !== chosen) (chosen ? flowAction : filterInput).current?.focus()
    previousStep.current = chosen
  }, [chosen])

  return (
    <Sheet kind="side" title={title} onClose={onClose} className="tf-service-sheet tf-player-popup">
      <SettingsPanel title={title} pageKey="add-services" onBack={back} onClose={onClose} modal
        secondary={chosen ? (
          <Button ref={flowAction} data-autofocus variant={link.status === 'done' ? 'filled' : 'text'} size="s" onClick={onClose}>
            {link.status === 'done' ? t('common.done') : t('common.cancel')}
          </Button>
        ) : (
          <>
            <SystemPicker households={link.households} value={link.activeTab} onChange={link.setTab} all={false} />
            <ServiceFilter ref={filterInput} value={filter} onChange={setFilter} initialFocus />
          </>
        )}>
        {!chosen ? (
          <ServiceCatalog services={link.loaded ? link.addableFor(link.activeTab) : null} filter={filter}
                          onPick={(service) => link.start(service, link.zoneForHousehold(link.activeTab)?.uuid)}>
            <p className="tf-muted">{t('desk.add.intro')}</p>
            {link.error && <p className="tf-error">{link.error}</p>}
          </ServiceCatalog>
        ) : (
          <div className="tf-card tf-card-tonal tf-linkflow">
            {link.status === 'starting' && <Busy label={link.chosen?.service?.auth === 'Anonymous' ? t('desk.add.linking', { service: name }) : t('desk.add.starting', { service: name })} />}
            {link.status === 'needsApp' && <p>{t('desk.add.needsApp', { service: name })}</p>}
            {link.status === 'waiting' && link.link && (
              <>
                <p>{link.link.show_link_code ? t('desk.add.instructions', { url: link.link.reg_url }) : t('desk.add.instructionsNoCode', { url: link.link.reg_url })}</p>
                {link.link.show_link_code && <p className="tf-code">{link.link.link_code}</p>}
                <div><Button variant="filled" icon={<I.Link />} onClick={() => window.open(link.link.reg_url, '_blank', 'noopener')}>{t('desk.add.open')}</Button></div>
                <Busy label={t('desk.add.waiting', { service: name })} />
              </>
            )}
            {link.status === 'done' && (
              <p className="tf-done"><I.Check /><LinkedMessage result={serviceLinkedMessage(t, { name, zone: link.chosen?.zone, households, registered: link.registered, auth: link.chosen?.service?.auth })}
                                                   onOpen={(hid) => { link.reset(); link.setTab(hid) }} /></p>
            )}
            {link.status === 'failed' && <p className="tf-error">{t('desk.add.failed', { service: name, error: link.error })}</p>}
          </div>
        )}
      </SettingsPanel>
    </Sheet>
  )
}

// --- music library ---------------------------------------------------------------------

const ALBUM_ARTIST_OPTIONS = ['ITUNES', 'WMP', 'NONE']
function LibraryPage({ households }) {
  const [prefs, setPrefs] = useState(readLibraryPrefs)
  const { t } = useI18n()
  const lib = useLibrarySettings(households, { section: 'library' })
  const clock = useHouseholdClock(lib.ordered.find((h) => h.id === lib.activeTab)?.zone_uuids?.[0])
  const library = useRef(null)
  const addFolder = useRef(null)
  const initialFocusPending = useRef(true)
  const [adding, setAdding] = useState(false)
  const [path, setPath] = useState('')
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const addShare = () => {
    if (!path.trim()) return
    lib.apply({ add_path: path.trim(), add_username: user.trim(), add_password: pass })
    setAdding(false); setPath(''); setUser(''); setPass('')
  }
  const [confirm, setConfirm] = useState(null)
  const data = lib.data

  useLayoutEffect(() => {
    const button = addFolder.current
    if (!initialFocusPending.current || !button || button.disabled) return
    initialFocusPending.current = false
    if (document.activeElement === button.closest('.tf-settings-viewport')) button.focus()
  }, [data, lib.busy, adding])

  return (
    <div className="tf-stack" ref={library}>
      <SettingsHeaderActions><SystemPicker households={lib.ordered} value={lib.activeTab} onChange={lib.setTab} all={false} /></SettingsHeaderActions>
      {!data && !lib.error && <Skeleton label={t('desk.browse.loading')} kind="list" rows={6} />}
      {lib.error && <p className="tf-error">{lib.error}</p>}
      {data && (
        <>
          <h3 className="tf-title-m">{t('desk.library.mine')}</h3>
          {lib.shares.length === 0 && lib.pending.length === 0 ? <p className="tf-muted">{t('desk.library.none')}</p> : (
            <div className="tf-card tf-card-filled tf-list tf-library-folders">
              {lib.shares.map((s) => {
                const going = lib.removingPhase(s)
                return (
                  <ListItem key={s.id} data-removing={going} role={going ? 'status' : undefined}
                            leading={<span className="tf-li-glyph">{going ? <Loading size={24} /> : <I.Folder />}</span>}
                            headline={(s.path || s.title || '').split('/').filter(Boolean).pop()}
                            supporting={going ? <><span className="tf-li-line">{s.path || s.title}</span><span className="tf-li-line">{t('desk.library.removing')}</span></> : s.path || s.title}
                            trailing={going ? null : <IconButton size="xs" label={t('desk.library.remove')} disabled={lib.busy} onClick={() => setConfirm(s)}><I.Trash /></IconButton>} />
                )
              })}
              {lib.pending.map((p) => (
                <ListItem key={p.path} role="status" leading={<span className="tf-li-glyph">{p.state === 'failed' ? <I.Warning /> : <Loading size={24} />}</span>}
                          headline={p.state === 'failed' ? t('desk.library.addFailed', { path: p.path })
                            : p.state === 'indexing' ? (p.path || '').split(/[\\/]/).filter(Boolean).pop() : t('desk.library.adding')}
                          supporting={p.state === 'failed' ? (p.hint || t('desk.library.addFailedWhy'))
                            // The address under the name, as on the folders above it.
                            : p.state === 'indexing' ? <><span className="tf-li-line">{p.path}</span><span className="tf-li-line">{t('desk.library.addedIndexing')}</span></>
                            : `${t('desk.library.addingPath', { path: p.path })}${p.hint ? ` ${p.hint}` : ''}`} />
              ))}
            </div>
          )}
          {adding ? (
            <div className="tf-card tf-card-outlined tf-stack tf-addshare">
              <TextField label={t('desk.library.pathHint')} value={path} autoFocus onChange={setPath} />
              <div className="tf-inline">
                <TextField label={t('desk.library.username')} value={user} onChange={setUser} />
                <TextField label={t('desk.library.password')} type="password" value={pass} onChange={setPass} />
              </div>
              <p className="tf-muted">{t('desk.library.credHint')}</p>
              <p className="tf-muted">{t('desk.library.pathNote')}</p>
              <div className="tf-inline tf-addshare-actions">
                <Button className="tf-library-add" variant="filled" size="s" disabled={!path.trim() || lib.busy} onClick={addShare}>{t('desk.library.add')}</Button>
                <Button variant="text" size="s" onClick={() => { setAdding(false); setPath(''); setUser(''); setPass('') }}>{t('common.cancel')}</Button>
              </div>
            </div>
          ) : (
            <div><Button ref={addFolder} className="tf-library-add" variant="tonal" icon={<I.Plus />} disabled={lib.busy} onClick={() => setAdding(true)}>{t('desk.library.addFolder')}</Button></div>
          )}
          {data.index_error && <p className="tf-error">{t('desk.library.indexError', { error: data.index_error })}</p>}
          <hr className="tf-library-divider" />
          <div className="tf-inline">
            <Button variant="outlined" size="s" icon={<I.Refresh />} disabled={data.indexing || lib.busy} onClick={() => lib.apply({ refresh: true })}>{t('desk.library.updateNow')}</Button>
            {data.indexing && <span className="tf-muted tf-inline"><Loading size={24} />{t('desk.library.indexing')}</span>}
          </div>
          <div className="tf-library-preference">
            <span className="tf-setting-label">{t('desk.library.schedule')}</span>
            <div className="tf-inline tf-library-schedule-controls">
              <Switch checked={lib.scheduled} disabled={lib.busy} ariaLabel={t('desk.library.schedule')} onChange={(on) => lib.apply({ daily_refresh: on ? `${lib.scheduleTime}:00` : '' })} />
              <TimeField value={lib.scheduleTime} clock={clock} disabled={!lib.scheduled || lib.busy} label={t('desk.library.schedule')}
                         onChange={(time) => lib.apply({ daily_refresh: `${time}:00` })} />
            </div>
          </div>
          <hr className="tf-library-divider" />
          <div className="tf-library-preference">
            <span className="tf-setting-label">{t('desk.library.sortFolders')}</span>
            <Select aria-label={t('desk.library.sortFolders')} value={prefs.folderSort} onChange={(e) => setPrefs(writeLibraryPrefs({ folderSort: e.target.value }))}>
              {FOLDER_SORTS.map((o) => <option key={o} value={o}>{t(`desk.library.sort.${o}`)}</option>)}
            </Select>
          </div>
          <div className="tf-setting">
            <div className="tf-library-preference">
              <span className="tf-setting-label">{t('desk.library.groupBy')}</span>
              <Select aria-label={t('desk.library.groupBy')} disabled={lib.busy} value={ALBUM_ARTIST_OPTIONS.includes(data.album_artist_option) ? data.album_artist_option : 'WMP'} onChange={(e) => lib.apply({ album_artist_option: e.target.value })}>
                {ALBUM_ARTIST_OPTIONS.map((o) => <option key={o} value={o}>{t(`desk.library.group.${o}`)}</option>)}
              </Select>
            </div>
            <p className="tf-muted">{t('desk.library.compilationsNote')}</p>
          </div>
          <div className="tf-library-contributing">
            <Switch checked={prefs.contributing} label={t('desk.library.showContributing')} onChange={(on) => setPrefs(writeLibraryPrefs({ contributing: on }))} />
          </div>
          {confirm && (
            <Confirm title={t('desk.library.removeTitle')} body={t('desk.library.removeBody', { folder: confirm.title || confirm.uri })} action={t('desk.library.remove')} danger disabled={lib.busy} icon={<I.Folder />}
                     onConfirm={() => { lib.remove(confirm); setConfirm(null) }} onClose={() => setConfirm(null)} />
          )}
        </>
      )}
    </div>
  )
}

// --- date and time -----------------------------------------------------------------------

const DATE_FORMATS = ['MDY', 'DMY', 'YMD']
const TIME_FORMATS = ['12H', '24H']
function formatClock(local, timeFormat, dateFormat) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(local || '')
  if (!m) return { date: local || '', time: '' }
  const [, y, mo, d, hh, mi] = m
  const date = dateFormat === 'DMY' ? `${d}/${mo}/${y}` : dateFormat === 'YMD' ? `${y}/${mo}/${d}` : `${mo}/${d}/${y}`
  let time = `${hh}:${mi}`
  if (timeFormat !== '24H') { const h = Number(hh); time = `${((h + 11) % 12) + 1}:${mi} ${h < 12 ? 'AM' : 'PM'}` }
  return { date, time }
}
function TimePage({ households, lastTimeControl }) {
  const { t } = useI18n()
  const ordered = orderedHouseholds(households)
  const [tab, setTab] = useState(null)
  const activeTab = tab && ordered.some((h) => h.id === tab) ? tab : chosenHousehold(ordered)
  const zone = households.find((h) => h.id === activeTab)?.zone_uuids?.[0]
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [manual, setManual] = useState({ date: '', time: '' })
  const [guess, setGuess] = useState({})
  const timePage = useRef(null)
  const initialFocusPending = useRef(true)
  const load = useCallback(() => {
    if (!zone) return
    api.timeSettings(zone).then((r) => { setData(r); setError('') }).catch((exc) => setError(exc.message))
  }, [zone])
  useEffect(() => { setData(null); setGuess({}); load() }, [load])
  useEffect(() => { const id = setInterval(load, 30000); return () => clearInterval(id) }, [load])
  const apply = async (patch, optimistic = null) => {
    setError('')
    if (optimistic) setGuess((prev) => ({ ...prev, ...optimistic }))
    setBusy(true)
    try {
      setData(await api.setTime({ zone, ...patch }))
      if (patch.time_format) window.dispatchEvent(new Event(HOUSEHOLD_CLOCK_CHANGED))
    } catch (exc) { setError(exc.message) }
    setGuess({})
    setBusy(false)
  }
  // A system that keeps its time server (S2) always sets its clock from
  // the Internet, so it is offered no switch for it, as the S2 apps offer none.
  const fixed = Boolean(data?.server_fixed)
  const internet = fixed || (guess.internet ?? Boolean(data?.server))
  const autoDst = guess.auto_dst ?? Boolean(data?.auto_dst)
  const clock = data ? formatClock(data.local, data.time_format, data.date_format) : null
  const zoneEntry = data?.zones.find((z) => z.index === data.index)
  useLayoutEffect(() => {
    if (!data || !initialFocusPending.current) return
    const list = timePage.current.closest('.tf-settings-viewport')
    if (document.activeElement !== list) return
    const controls = settingsControls(timePage.current)
    const keyOf = (control) => control.closest('[data-time-control]')?.dataset.timeControl
    const target = controls.find((control) => keyOf(control) === lastTimeControl.current) ||
      controls.find((control) => keyOf(control) === 'zone')
    if (!target) return
    initialFocusPending.current = false
    target.focus()
  }, [data, initialFocusPending, lastTimeControl])
  return (
    <div className="tf-stack" ref={timePage} onFocus={(event) => {
      if (!timePage.current.contains(event.target)) return
      const control = event.target.closest('[data-time-control]')
      if (control && timePage.current.contains(control)) lastTimeControl.current = control.dataset.timeControl
    }}>
      <SettingsHeaderActions><SystemPicker households={ordered} value={activeTab} onChange={setTab} all={false} /></SettingsHeaderActions>
      {!data && !error && <Skeleton label={t('desk.time.loading')} kind="list" rows={3} />}
      {error && <p className="tf-error">{error}</p>}
      {data && (
        <>
          <div className="tf-card tf-card-tonal tf-clockface">
            <strong>{clock.time}</strong>
            <span>{clock.date}</span>
            {internet && data.server && <small>{t('desk.time.server', { server: data.server.split(',')[0] })}</small>}
          </div>
          <div className="tf-setting" data-time-control="zone">
            <span className="tf-setting-label">{t('desk.time.timeZone')}</span>
            <Select value={data.index} onChange={(e) => apply({ index: Number(e.target.value) })}>
              {data.zones.map((z) => <option key={z.index} value={z.index}>{zoneLabel(z)}</option>)}
            </Select>
          </div>
          <Switch data-time-control="dst" checked={autoDst} disabled={!zoneEntry?.dst} label={t('desk.time.autoDst')} onChange={(on) => apply({ auto_dst: on }, { auto_dst: on })} />
          {!fixed && <Switch data-time-control="internet" checked={internet} label={t('desk.time.internet')} onChange={(on) => apply({ internet_time: on }, { internet: on })} />}
          {!internet && (
            <div className="tf-inline">
              <span data-time-control="manual-date"><DateField value={manual.date} label={t('desk.time.setNow')} onChange={(date) => setManual({ ...manual, date })} /></span>
              <span data-time-control="manual-time"><TimeField value={manual.time} clock={clockHours(data.time_format)} label={t('desk.time.setNow')} onChange={(time) => setManual({ ...manual, time })} /></span>
              <Button data-time-control="set-now" variant="filled" size="s" disabled={busy || !manual.date || !manual.time}
                      onClick={() => apply({ desired_time: `${manual.date} ${manual.time.length === 5 ? `${manual.time}:00` : manual.time}` })}>{t('desk.time.setNow')}</Button>
            </div>
          )}
          <div className="tf-two">
            <div className="tf-setting">
              <span className="tf-setting-label">{t('desk.time.dateFormat')}</span>
              <Select data-time-control="date-format" value={DATE_FORMATS.includes(data.date_format) ? data.date_format : ''} onChange={(e) => apply({ date_format: e.target.value })}>
                {!DATE_FORMATS.includes(data.date_format) && <option value="">{t('desk.time.notSet')}</option>}
                {DATE_FORMATS.map((f) => <option key={f} value={f}>{t(`desk.time.fmt.${f}`)}</option>)}
              </Select>
            </div>
            <div className="tf-setting">
              <span className="tf-setting-label">{t('desk.time.timeFormat')}</span>
              <Select data-time-control="time-format" value={TIME_FORMATS.includes(data.time_format) ? data.time_format : ''} onChange={(e) => apply({ time_format: e.target.value })}>
                {!TIME_FORMATS.includes(data.time_format) && <option value="">{t('desk.time.notSet')}</option>}
                {TIME_FORMATS.map((f) => <option key={f} value={f}>{t(`desk.time.fmt.${f}`)}</option>)}
              </Select>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// --- systems and rooms --------------------------------------------------------------------

// The speakers' own update, on the system it is for: the source list offers
// it too, but there it sits below every source of the system above. Confirmed
// first, as music stops in each room while it installs.
function SystemUpdate({ household, households, update, onStarted }) {
  const { t } = useI18n()
  const [ask, setAsk] = useState(false)
  const [started, setStarted] = useState(false)
  // Asked of the controller too, so the notice is still here when the
  // page is left and come back to while rooms are installing.
  const installing = started || update?.updating?.length > 0
  if (!update?.pending && !installing) return null
  return (
    <div className="tf-toolbar-row">
      <I.Update />
      {installing ? <span>{t('desk.update.started')}</span> : (
        <span><strong>{t('desk.update.title')}</strong> <span className="tf-muted">{updateBuildsLabel(update)}</span></span>
      )}
      <span className="tf-grow" />
      {!installing && <Button variant="filled" size="s" onClick={() => setAsk(true)}>{t('desk.update.all')}</Button>}
      {ask && (
        <Confirm title={t('desk.update.title')} body={<SpeakerUpdateNotice households={households} pending={[{ household: household.id, update }]} />} icon={<I.Update />}
                 action={t('desk.update.all')} cancelLabel={t('desk.update.notNow')} focusCancel onClose={() => setAsk(false)}
                 onConfirm={async () => {
                   setAsk(false)
                   const done = await api.startSoftwareUpdate(household.id).catch(() => null)
                   if (done?.started?.length) { setStarted(true); onStarted() }
                 }} />
      )}
    </div>
  )
}

function SpeakerUpdate({ household, households, player, update }) {
  const { t } = useI18n()
  const [ask, setAsk] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')
  const [started, setStarted] = useState(false)
  const one = update?.pending && player.online !== false ? updateForPlayer(update, player.uuid) : null
  if (started || update?.updating?.includes(player.uuid)) return <small>{t('desk.update.started')}</small>
  if (!one) return null
  const target = one.targets[0]
  return (
    <>
      <Button variant="outlined" size="s" disabled={starting} onClick={() => setAsk(true)}>
        {t('desk.update.start')} {versionLabel(target.display, target.version)}
      </Button>
      {error && <small className="tf-error" role="status">{error}</small>}
      {ask && (
        <Confirm title={speakerUpdateTitle(households, household.id, playerLabel(player))}
                 body={<SpeakerUpdateNotice households={households} pending={[{ household: household.id, update: one }]} one />}
                 icon={<I.Update />} action={t('desk.update.start')} cancelLabel={t('desk.update.notNow')} focusCancel
                 disabled={starting} onClose={() => setAsk(false)} onConfirm={async () => {
                   setAsk(false)
                   setStarting(true)
                   setError('')
                   try {
                     const result = await api.startSoftwareUpdate(household.id, player.uuid)
                     if (result?.started?.length) setStarted(true)
                   } catch (error) {
                     setError(error.message)
                   } finally {
                     setStarting(false)
                   }
                 }} />
      )}
    </>
  )
}

function SystemsPage({ households, zones }) {
  const { t } = useI18n()
  const { actions, scanning, lastScan, connected } = useSystem()
  const speakerUpdates = useSpeakerUpdates(households)
  const [health, setHealth] = useState(null)
  useEffect(() => { api.health().then(setHealth).catch(() => setHealth(null)) }, [])
  return (
    <div className="tf-stack">
      <div className="tf-toolbar-row">
        <span className="tf-dot" data-on={connected || undefined} />
        <span>{connected ? t('net.live') : t('common.reconnecting')}</span>
        {health && <span className="tf-muted">· {t.plural('common.rooms', health.zones)}</span>}
      </div>
      <SettingsHeaderActions>
        <Button variant="tonal" size="s" icon={<I.Refresh />} disabled={scanning} onClick={() => actions.refresh()}>{scanning ? t('net.scanning') : t('net.rescan')}</Button>
      </SettingsHeaderActions>
      {lastScan && <p className="tf-muted">{t('net.scanDone', { rooms: t.plural('common.rooms', lastScan.rooms), systems: t.plural('common.systems', lastScan.systems) })}</p>}
      {orderedHouseholds(households).map((h) => {
        const speakers = playersOf(h, Object.values(zones))
        const rooms = h.zone_uuids.length
        return (
          <section key={h.id} className="tf-stack">
            <h3 className="tf-title-m">{h.generation} <small className="tf-muted">
              {t.plural('common.rooms', rooms)}{speakers.length !== rooms && ` · ${t.plural('common.speakers', speakers.length)}`}
            </small></h3>
            <div className="tf-table-wrap tf-speaker-table-wrap">
              <table className="tf-table">
                <colgroup><col style={{ width: '23%' }} /><col style={{ width: '18%' }} /><col style={{ width: '17%' }} /><col style={{ width: '19%' }} /><col style={{ width: '23%' }} /></colgroup>
                <thead><tr><th>{t('desk.about.speakers')}</th><th>{t('desk.about.model')}</th><th>{t('desk.about.version')}</th><th>{t('desk.about.address')}</th><th>{t('desk.update.title')}</th></tr></thead>
                <tbody>
                  {speakers.map((p) => (
                    <tr key={p.uuid} data-offline={p.online === false || undefined}>
                      <th>{playerLabel(p)}{p.online === false && <small> · {t('desk.rooms.offline')}</small>}</th>
                      <td>{p.model}</td><td>{versionLabel(p.display_version, p.software_version)}</td><td className="tf-mono">{p.host}</td>
                      <td><SpeakerUpdate household={h} households={households} player={p} update={speakerUpdates.updates[h.id]} /></td>
                    </tr>
                  ))}
                  {(h.vanished || []).map((player) => (
                    <tr key={player.uuid} data-offline>
                      <th>{player.name}<small> · {t('desk.rooms.notConnected')}</small></th>
                      <td>{player.model}</td><td colSpan={3} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <SystemUpdate household={h} households={households} update={speakerUpdates.updates[h.id]} onStarted={() => speakerUpdates.clear(h.id)} />
          </section>
        )
      })}
    </div>
  )
}

// --- Sonos account ----------------------------------------------------------------------

function AccountPage() {
  const { t } = useI18n()
  const account = useCloudAccount()
  const [creds, setCreds] = useState({ email: '', password: '' })
  const { busy, error } = account
  const signIn = async (event) => {
    event.preventDefault()
    if (await account.signIn(creds.email, creds.password)) setCreds({ email: '', password: '' })
    else setCreds((prev) => ({ ...prev, password: '' }))
  }
  return (
    <div className="tf-stack">
      {account.known && <><p className="tf-muted">{t('account.blurb')}</p><p className="tf-muted">{t('account.optional')}</p></>}
      {!account.known ? null : account.signedIn ? (
        <div className="tf-card tf-card-filled">
          <ListItem leading={<span className="tf-li-glyph tf-li-glyph-primary" style={{ clipPath: SHAPES.cookie9 }}><I.Person /></span>}
                    headline={t('account.signedInAs', { email: account.email })}
                    trailing={<Button variant="outlined" size="xs" disabled={busy} onClick={account.signOut}>{t('account.signOut')}</Button>} />
        </div>
      ) : (
        <form className="tf-stack tf-signin" onSubmit={signIn}>
          <TextField label={t('account.email')} type="email" value={creds.email} onChange={(v) => setCreds({ ...creds, email: v })} autoComplete="username" />
          <TextField label={t('account.password')} type="password" value={creds.password} onChange={(v) => setCreds({ ...creds, password: v })} autoComplete="current-password" />
          <div><Button variant="filled" type="submit" disabled={busy || !creds.email || !creds.password}>{busy ? t('account.signingIn') : t('account.signIn')}</Button></div>
        </form>
      )}
      {error && <p className="tf-error">{error}</p>}
    </div>
  )
}

// --- network ---------------------------------------------------------------------------

function NetworkPage({ systemFilter }) {
  const { t } = useI18n()
  const { data, loading, error } = useDiagnostics()
  return (
    <div className="tf-stack">
      <MeshGuidance />
      {error && <p className="tf-error">{error}</p>}
      {loading && !data && <Busy label={t('net.probing')} />}
      {forSystem(data, systemFilter)?.households.map((h) => (
        <section key={h.household} className="tf-stack">
          <h3 className="tf-title-m">{h.generation} <small className="tf-muted">{t.plural('common.speakers', h.rooms.length)}</small></h3>
          <HealthDonut household={h} />
          {h.findings?.length > 0 ? (
            <div className="tf-findings">
              {h.findings.map((f, i) => (
                <div key={i} className="tf-card tf-finding" data-severity={f.severity}>
                  <strong>{f.title}</strong>
                  <p>{f.detail}</p>
                  {f.remedy && <p className="tf-muted">{f.remedy}</p>}
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ))}
      <NetworkMap data={data} loading={loading} systemFilter={systemFilter} />
    </div>
  )
}

// --- appearance ------------------------------------------------------------------------------

function Field({ label, children, hint = '', className = '' }) {
  return (
    <div className={cx('tf-setting', className)}>
      <span className="tf-setting-label">{label}</span>
      <div>{children}</div>
      {hint && <p className="tf-muted">{hint}</p>}
    </div>
  )
}

function AppearancePage({ showClock, showBadges, onShowClock, onShowBadges }) {
  const { t } = useI18n()
  const [dynamic, setDynamic] = useState(readDynamic)
  return (
    <div className="tf-stack">
      {/* Dynamic color is this theme's own: the playing cover picks the hue
          every color role is built from. */}
      <Field className="tf-appearance-toggle tf-appearance-color" label={t('tf.dynamicColor')}>
        <Switch checked={dynamic} onChange={(on) => { setDynamic(on); writeDynamic(on) }}
                ariaLabel={t('tf.dynamicColor')} focusTip={t('tf.dynamicColorBody')} />
      </Field>
      <Field className="tf-appearance-toggle tf-appearance-clock" label={t('tf.showClock')}>
        <Switch checked={showClock} onChange={onShowClock} ariaLabel={t('tf.showClock')} />
      </Field>
      <Field className="tf-appearance-toggle tf-appearance-badges" label={t('tf.showBadges')}>
        <Switch checked={showBadges} onChange={onShowBadges} ariaLabel={t('tf.showBadges')} />
      </Field>
      <ThemeChooser Field={Field} Select={Select} classes={{
        select: 'tf-select', button: 'tf-btn tf-btn-outlined tf-btn-s', primary: 'tf-btn tf-btn-filled tf-btn-s',
        preview: 'tf-theme-preview', version: 'tf-theme-version', blurb: 'tf-muted',
        noshot: 'tf-theme-noshot', actions: 'tf-inline', error: 'tf-error', manage: 'tf-theme-manage',
      }} />
    </div>
  )
}

// --- the log -------------------------------------------------------------------------------------

function LogPage() {
  const { t } = useI18n()
  const [entries, setEntries] = useState(null)
  const load = useCallback(() => { api.errorLog().then((r) => setEntries(r.entries || [])).catch(() => setEntries([])) }, [])
  useEffect(() => { load() }, [load])
  return (
    <div className="tf-stack">
      <SettingsHeaderActions>
        <Button variant="tonal" size="s" icon={<I.Refresh />} onClick={load}>{t('tf.reload')}</Button>
      </SettingsHeaderActions>
      {entries === null ? <Skeleton label={t('desk.browse.loading')} kind="list" rows={6} />
        : entries.length === 0 ? <Empty icon={<I.Check />} title={t('desk.errorLog.empty')} /> : (
          <div className="tf-table-wrap">
            <table className="tf-table tf-log">
              <tbody>
                {[...entries].reverse().map((e, i) => (
                  <tr key={i} data-level={e.level}>
                    <td className="tf-mono">{logStamp(e.time)}</td>
                    <td><span className="tf-level" data-level={e.level}>{e.level}</span></td>
                    <td className="tf-muted">{e.source}</td>
                    <td>{e.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  )
}

function ShortcutList() {
  const { t } = useI18n()
  const sections = [
    ['tf.shortcuts.navigation', [
      ['tf.shortcuts.moveFocus', '↑ ↓ ← →'],
      ['tf.shortcuts.activate', 'Enter'],
      ['common.back', 'Backspace'],
      ['common.dismiss', 'Esc'],
    ]],
    ['tf.shortcuts.playback', [
      ['desk.shortcuts.playPause', 'Space', 'Ctrl P'],
      ['win.shortcuts.nextTrack', 'Ctrl →'],
      ['win.shortcuts.prevTrack', 'Ctrl ←'],
      ['desk.shortcuts.volUp', 'Ctrl ↑', 'Ctrl =', 'Ctrl +'],
      ['desk.shortcuts.volDown', 'Ctrl ↓', 'Ctrl −'],
      ['desk.shortcuts.mute', 'Ctrl M'],
      ['win.shortcuts.muteAll', 'Ctrl ⇧ M'],
      ['win.shortcuts.toggleShuffle', 'Ctrl E'],
      ['win.shortcuts.toggleRepeat', 'Ctrl R'],
      ['win.shortcuts.toggleCrossfade', 'Ctrl ⇧ X'],
    ]],
    ['tf.shortcuts.destinations', [
      ['tf.openPlayer', 'Ctrl 1', 'Ctrl J'],
      ['tf.nav.browse', 'Ctrl 2'],
      ['tf.nav.scenes', 'Ctrl 3'],
      ['tf.nav.clock', 'Ctrl 4'],
      ['tf.nav.settings', 'Ctrl 5'],
      ['win.shortcuts.jumpSearch', 'Ctrl K', 'Ctrl F'],
      ['tf.shortcuts.toggleQueue', 'Ctrl G'],
      ['win.shortcuts.favorites', 'Ctrl *'],
      ['desk.shortcuts.nextZone', 'Ctrl .', 'Ctrl ]'],
      ['desk.shortcuts.prevZone', 'Ctrl ,', 'Ctrl ['],
      ['common.themeSwitch', 'Ctrl Y'],
      ['win.shortcuts.showShortcuts', '?'],
    ]],
  ]
  return (
    <div className="tf-shortcut-sections">
      {sections.map(([heading, rows], index) => (
        <section key={heading}>
          <h3 className="tf-title-m">{t(heading)}</h3>
          <dl className="tf-shortcuts">
            {rows.map(([label, ...keys]) => (
              <React.Fragment key={label}>
                <dt>{t(label)}</dt>
                <dd>{keys.map((key) => <Kbd key={key}>{key}</Kbd>)}</dd>
              </React.Fragment>
            ))}
          </dl>
          {index === 0 && (
            <>
              <p className="tf-muted">{t('tf.shortcuts.textEntry')}</p>
              <p className="tf-muted">{t('tf.shortcuts.modifier')}</p>
            </>
          )}
        </section>
      ))}
    </div>
  )
}

export function ShortcutsSheet({ onClose }) {
  const { t } = useI18n()
  const title = t('desk.shortcuts.title')
  return (
    <Sheet kind="side" title={title} onClose={onClose} className="tf-shortcuts-sheet tf-player-popup">
      <SettingsPanel title={title} pageKey="shortcuts" onBack={onClose} onClose={onClose} modal>
        <ShortcutList />
      </SettingsPanel>
    </Sheet>
  )
}
