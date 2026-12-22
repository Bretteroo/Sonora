import TextEntry from './TextEntry.jsx'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useOneAlert } from '../../frontend/src/lib/oneAlert.js'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { orderedHouseholds } from '../../frontend/src/lib/format.js'
import AboutSonora, { useAboutRequest } from '../../frontend/src/components/AboutSonora.jsx'
import UpdateNotice from '../../frontend/src/components/UpdateNotice.jsx'
import { nowPlayingArt } from '../../frontend/src/components/Art.jsx'
import { useShellSelection } from '../../frontend/src/lib/shellSelection.js'
import { isTyping, isCommand, keyOf, shuffleToggled, repeatCycled } from '../../frontend/src/lib/keys.js'
import { Snackbars, TooltipLayer, cx } from './m3.jsx'
import { useServices, useLibraryPresence, useAccountChoice,
         householdOf, zoneForHousehold, pauseEverything, readStored, togglePlay, writeStored } from './data.js'
import { useDynamicColor, readDynamic } from './color.js'
import { useWindowClass } from './layout.js'
import Browse, { AddToPlaylistSheet, AddRadioSheet } from './Browse.jsx'
import { MusicEqPanel, RoomSettings, GroupDialog } from './Rooms.jsx'
import ClockPage from './Clock.jsx'
import { SceneQuietAsk } from './Scenes.jsx'
import SettingsPage, { LinkServiceSheet, ShortcutsSheet } from './Settings.jsx'
import { PlayerView } from './Player.jsx'
import { tokens } from './tokens.js'
import './tf.css'
import thumbnail from './thumbnail.webp'
import darkThumbnail from './thumbnail-dark.webp'
import strings from './strings.js'
import { useThemeLanding, useThemeHome } from '../../frontend/src/lib/theme.jsx'
import { isTenfootTextEntry, topTenfootLayer, useTenfootNavigation } from './navigation.js'

// Tenfoot's composition root. This module owns destination selection,
// shared Sonos data, cross-screen callbacks, and modal/player overlays.
//
// The screen modules render the destinations; Player.jsx owns the full player
// and its panels. Shared controls and glyphs come from m3.jsx and icons.jsx,
// while navigation.js handles remote-key movement and tf.css styles the result.
// Keep page-specific behavior in its screen module and route between screens here.

// --- destination configuration ------------------------------------------------
const SECTIONS = ['player', 'browse', 'scenes', 'clock', 'settings']

function AboutPanel({ onClose }) {
  const ref = useRef(null)
  const interacted = useRef(false)

  useLayoutEffect(() => {
    const root = ref.current
    const previous = document.activeElement
    const fallback = root.querySelector('.about-support')
    const whatsNew = () => root.querySelector('.about-update a[href]')
    ;(whatsNew() || fallback)?.focus()

    // The update link is inserted asynchronously after the dialog opens.
    const observer = new MutationObserver(() => {
      const link = whatsNew()
      if (link) {
        if (!interacted.current && document.activeElement === fallback) link.focus()
        observer.disconnect()
      }
    })
    if (!whatsNew()) observer.observe(root, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      if (root.contains(document.activeElement) && previous?.isConnected) previous.focus()
    }
  }, [])

  const onKeyDown = (event) => {
    interacted.current = true
    if (event.key === 'Backspace') {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) onClose()
      return
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
    const controls = [...ref.current.querySelectorAll('.about-card a[href], .about-card button:not(:disabled)')]
      .filter((element) => element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden')
    if (!controls.length) return
    const index = controls.indexOf(document.activeElement)
    const delta = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1
    const next = index < 0 ? (delta > 0 ? 0 : controls.length - 1) : (index + delta + controls.length) % controls.length
    event.preventDefault()
    controls[next].focus()
  }

  return <div ref={ref} onKeyDown={onKeyDown} onPointerDown={() => { interacted.current = true }}><AboutSonora onClose={onClose} /></div>
}

// --- shell state and screen coordination --------------------------------------
export function Shell() {
  useTenfootNavigation()
  const { zones, groups, households, connected, actions, notices, dismiss, servicesEpoch, recentEpoch, favoritesEpoch: savedEpoch } = useSystem()
  const { t } = useI18n()
  const size = useWindowClass()
  const compact = size === 'compact'
  const [playerCommand, setPlayerCommand] = useState(null)
  const [settingsPage, setSettingsPage] = useState('')
  const lastMusicService = useRef(null)
  const lastTimeControl = useRef(null)
  const setSection = useCallback((type) => {
    if (type === 'settings') setSettingsPage('')
    setPlayerCommand({ type })
  }, [])
  const openPlayer = useCallback(() => setPlayerCommand({ type: 'home' }), [])
  const toggleQueue = useCallback(() => setPlayerCommand({ type: 'queue' }), [])
  const openAlarms = useCallback(() => setPlayerCommand({ type: 'alarms' }), [])
  const { activeId, activeGroup, activeZone, visibleGroups: shownGroups, visibleZones, systemFilter, chooseSystem, select } =
    useShellSelection({ byMember: true, preferAllWhenMany: true })
  // Every list of rooms puts the groups of two or more before the rooms playing alone, each part in
  // the order it came.
  const visibleGroups = useMemo(() => [
    ...shownGroups.filter((g) => (g.members?.length || 0) > 1),
    ...shownGroups.filter((g) => (g.members?.length || 0) <= 1),
  ], [shownGroups])
  // Chosen just now from the theme chooser: open on this theme's own theme page.
  useThemeLanding(() => { setSettingsPage('appearance'); setPlayerCommand({ type: 'settings' }) })
  // Chosen from the fast theme switch: open on the main page.
  useThemeHome(() => { setSettingsPage(''); openPlayer() })
  const [groupDialog, setGroupDialog] = useState(null)
  const [roomSettings, setRoomSettings] = useState(null)
  const openRoomSettings = (uuid, section = null, restoreFocus = null, exitRooms = null) =>
    setRoomSettings({ uuid, section, restoreFocus, exitRooms })
  const closeRoomSettings = () => {
    const restoreFocus = roomSettings?.restoreFocus
    setRoomSettings(null)
    if (restoreFocus) requestAnimationFrame(restoreFocus)
  }
  useEffect(() => {
    if (roomSettings && !zones[roomSettings.uuid]) closeRoomSettings()
  }, [roomSettings, zones])
  const [musicEqRoom, setMusicEqRoom] = useState(null)
  const [addRadio, setAddRadio] = useState(false)
  const [linking, setLinking] = useState(null)
  const completedLink = useRef(null)
  const [addTo, setAddTo] = useState(null)
  const [about, setAbout] = useState(false)
  // About Sonora asked for from outside the theme opens here, as the theme's own.
  useAboutRequest(() => setAbout(true))
  const [shortcuts, setShortcuts] = useState(false)
  const [libraryRequest, setLibraryRequest] = useState(null)
  const [snacks, setSnacks] = useState([])
  // One snackbar at a time, whether Sonora's notice or the shell's own word.
  const alerts = useOneAlert([
    ...notices.map((notice) => ({ id: `n-${notice.id}`, noticeId: notice.id, dismissible: true, title: t(notice.titleKey),
                                  text: notice.detail || (notice.detailKey ? t(notice.detailKey, notice.detailParams) : '') })),
    ...snacks,
  ])
  const visibleNotice = alerts.find((item) => item.dismissible && !item.leaving)
  const noticeDismissRef = useRef(null)
  const messageFocus = useRef(null)

  const focusMessage = (button) => {
    const target = noticeDismissRef.current
    if (!target) return
    messageFocus.current = { button, target }
    target.focus()
  }
  const returnFromMessage = () => {
    const session = messageFocus.current
    messageFocus.current = null
    if (!session) return
    const menuButton = () => document.querySelector('.tf-player-action-row [data-tenfoot-control="menu"]')
    ;(session.button?.isConnected ? session.button : menuButton())?.focus()
    // Dismissing the last message can remove its dedicated button after focus returns.
    requestAnimationFrame(() => {
      if (!session.button?.isConnected && document.activeElement === document.body) menuButton()?.focus()
    })
  }
  useLayoutEffect(() => {
    const session = messageFocus.current
    if (!session || session.target === noticeDismissRef.current) return
    if (document.activeElement === session.target || document.activeElement === document.body) returnFromMessage()
    else messageFocus.current = null
  }, [visibleNotice?.id])

  const noticeDismissProps = {
    ref: noticeDismissRef,
    onKeyDown: (event) => {
      if (event.key === 'Escape' || event.key === 'Backspace') {
        event.preventDefault()
        event.stopPropagation()
        returnFromMessage()
      } else if (event.key.startsWith('Arrow')) {
        event.preventDefault()
        event.stopPropagation()
      }
    },
    onBlur: (event) => {
      if (event.relatedTarget) messageFocus.current = null
    },
  }
  const [favoritesEpoch, setFavoritesEpoch] = useState(0)
  const [servicesVersion, setServicesVersion] = useState(0)
  const [queueEdited, setQueueEdited] = useState(false)

  // --- shared data and dynamic theme ------------------------------------------
  const services = useServices(servicesVersion + servicesEpoch)
  const libraryByHh = useLibraryPresence(households, servicesVersion)
  const [accountChoice, pickAccount] = useAccountChoice()
  const activeHousehold = activeZone ? householdOf(households, activeZone.uuid) : null
  const hzone = activeZone?.uuid || ''
  // The browser room reads recently played history from a speaker.
  const readZone = activeZone?.local
    ? (zoneForHousehold(households, zones, null,
        (households.find((h) => h.id === systemFilter) || orderedHouseholds(households)[0])?.id)?.uuid || '')
    : hzone
  useEffect(() => { setQueueEdited(false) }, [activeZone?.uuid])

  // Dynamic color: the room in view's cover seeds the scheme.
  const [dynamic, setDynamic] = useState(readDynamic)
  const [showClock, setShowClock] = useState(() => readStored('sonora.tenfoot.showClock') !== '0')
  const [showBadges, setShowBadges] = useState(() => readStored('sonora.tenfoot.showBadges') !== '0')
  const playerAppearance = {
    showClock, showBadges,
    onShowClock: (on) => { setShowClock(on); writeStored('sonora.tenfoot.showClock', on ? '1' : '0') },
    onShowBadges: (on) => { setShowBadges(on); writeStored('sonora.tenfoot.showBadges', on ? '1' : '0') },
  }
  useEffect(() => {
    const on = (event) => setDynamic(Boolean(event.detail))
    window.addEventListener('sonora:tenfootdynamic', on)
    return () => window.removeEventListener('sonora:tenfootdynamic', on)
  }, [])
  const art = activeZone && activeZone.transport?.source !== 'tv' ? nowPlayingArt(activeZone.host, activeZone.transport || {}) : ''
  useDynamicColor(Array.isArray(art) ? art[0] : art, dynamic)

  const toast = useCallback((text) => {
    if (!text) return
    const id = Date.now() + Math.random()
    setSnacks((prev) => [...prev.slice(-2), { id, text }])
    setTimeout(() => setSnacks((prev) => prev.filter((x) => x.id !== id)), 4000)
  }, [])

  // --- playback and cross-screen navigation ----------------------------------
  const browseSource = useCallback((id) => { setLibraryRequest({ n: Date.now(), kind: 'source', id }); setSection('browse') }, [setSection])
  // Party mode: every room of the household in view joins the room in view.
  const partyMode = async () => {
    if (!activeZone || !activeHousehold) return
    for (const uuid of activeHousehold.zone_uuids) {
      if (!zones[uuid] || uuid === activeZone.uuid) continue
      const g = groups.find((gr) => gr.members.includes(uuid))
      if (g && g.coordinator === activeZone.uuid) continue
      await actions.join(uuid, activeZone.uuid)
    }
  }
  const anyPlaying = groups.some((g) => zones[g.coordinator]?.transport?.state === 'PLAYING')

  // --- global keyboard shortcuts ----------------------------------------------
  const anyLayer = groupDialog || roomSettings || musicEqRoom || addRadio || linking || addTo || about || shortcuts
  useEffect(() => {
    const shortcutBlocked = (event) => event.defaultPrevented || event.isComposing || anyLayer || topTenfootLayer() ||
      isTenfootTextEntry(event.target) || event.target.closest?.('[data-tenfoot-editing], [role="menu"], [aria-modal="true"]')
    // Claim command arrows before panel traversal can consume them.
    const onPlaybackArrow = (event) => {
      if (!activeZone || !isCommand(event) || event.altKey || event.shiftKey ||
          !event.key.startsWith('Arrow') || shortcutBlocked(event) ||
          event.target.closest?.('[data-tenfoot-active], [data-seeking], [data-adjusting]')) return
      event.preventDefault()
      event.stopPropagation()
      switch (event.key) {
        case 'ArrowLeft': actions.previous(activeZone.uuid); break
        case 'ArrowRight': actions.next(activeZone.uuid); break
        case 'ArrowUp':
          actions.setGroupVolume(activeZone.uuid, Math.min(100, (activeZone.group_volume ?? 0) + 2))
          break
        case 'ArrowDown':
          actions.setGroupVolume(activeZone.uuid, Math.max(0, (activeZone.group_volume ?? 0) - 2))
          break
      }
    }
    const onKey = (event) => {
      if (shortcutBlocked(event)) return
      const typing = isTyping(event)
      const cmd = isCommand(event)
      const key = keyOf(event)
      if (cmd && (key === 'k' || key === 'f')) {
        event.preventDefault()
        setSection('browse')
        setLibraryRequest({ n: Date.now(), kind: 'focus' })
        return
      }
      if (cmd && key === 'g') { event.preventDefault(); if (activeZone) toggleQueue(); return }
      if (cmd && key === 'j') { event.preventDefault(); openPlayer(); return }
      if (cmd && (key === '*' || (event.shiftKey && key === '8'))) { event.preventDefault(); browseSource('FV:2'); return }
      if (cmd && /^[1-5]$/.test(key)) {
        event.preventDefault()
        const section = SECTIONS[Number(key) - 1]
        if (section === 'player') openPlayer()
        else if (section === 'clock') openAlarms()
        else if (section === 'scenes') setPlayerCommand({ type: 'scenes' })
        else setSection(section)
        return
      }
      if (cmd && event.shiftKey && key === 'x') { event.preventDefault(); if (activeZone) actions.setCrossfade(activeZone.uuid, !activeZone.transport?.crossfade); return }
      if (typing || event.target.closest?.('[data-tenfoot-panel="settings"]')) return
      if (event.key === '?') { event.preventDefault(); setShortcuts(true); return }
      if (!activeZone) return
      const mode = activeZone.transport?.play_mode || 'NORMAL'
      if (event.key === ' ' || (cmd && key === 'p')) { event.preventDefault(); togglePlay(actions, activeZone) }
      else if (cmd && key === 'e') { event.preventDefault(); actions.setPlayMode(activeZone.uuid, shuffleToggled(mode)) }
      else if (cmd && key === 'r') { event.preventDefault(); actions.setPlayMode(activeZone.uuid, repeatCycled(mode, activeZone.transport)) }
      else if (cmd && event.shiftKey && key === 'm') { event.preventDefault(); groups.forEach((g) => actions.setMute(g.coordinator, true, true)) }
      else if (cmd && key === 'm') { event.preventDefault(); actions.setMute(activeZone.uuid, !activeZone.group_muted, true) }
      else if (cmd && (event.key === '+' || event.key === '=')) { event.preventDefault(); actions.setGroupVolume(activeZone.uuid, Math.min(100, (activeZone.group_volume ?? 0) + 2)) }
      else if (cmd && event.key === '-') { event.preventDefault(); actions.setGroupVolume(activeZone.uuid, Math.max(0, (activeZone.group_volume ?? 0) - 2)) }
      else if (cmd && (event.key === '.' || event.key === ',' || event.key === ']' || event.key === '[')) {
        event.preventDefault()
        const forward = event.key === '.' || event.key === ']'
        const index = visibleGroups.findIndex((g) => g.coordinator === activeGroup?.coordinator)
        const next = visibleGroups[(index + (forward ? 1 : visibleGroups.length - 1)) % visibleGroups.length]
        if (next) select(next.coordinator)
      }
    }
    document.addEventListener('keydown', onPlaybackArrow, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onPlaybackArrow, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [activeZone, activeGroup, visibleGroups, groups, actions, select, anyLayer, browseSource, setSection, openPlayer, toggleQueue, openAlarms])

  const houseActions = {
    onPauseAll: () => pauseEverything(actions, groups, zones), pauseDisabled: !anyPlaying,
    onParty: partyMode, partyDisabled: !activeZone || activeZone.local || (activeHousehold?.zone_uuids?.length || 0) < 2,
  }

  const common = { households, zones, activeZone, activeGroup, systemFilter, onSystem: chooseSystem, onMessage: toast, compact }
  const renderSettings = (onClose) => (
    <SettingsPage {...common} page={settingsPage} setPage={setSettingsPage} onClose={onClose} onLinkService={setLinking}
                  lastMusicService={lastMusicService}
                  lastTimeControl={lastTimeControl} playerAppearance={playerAppearance}
                  servicesVersion={servicesVersion + servicesEpoch} onServicesChanged={() => setServicesVersion((v) => v + 1)}
                  onAbout={() => setAbout(true)} />
  )
  const renderBrowse = (onClose) => (
    <Browse {...common} groups={groups} roomChosen={Boolean(activeId)}
            servicesByHh={services.byHousehold} servicesRaw={services.raw} libraryByHh={libraryByHh} accountChoice={accountChoice} pickAccount={pickAccount}
            onClose={onClose} request={libraryRequest} onRequestHandled={setLibraryRequest} onLinkService={setLinking} onAddRadio={() => setAddRadio(true)}
            favoritesEpoch={favoritesEpoch + savedEpoch} onFavoritesChanged={() => setFavoritesEpoch((v) => v + 1)} servicesVersion={servicesVersion + servicesEpoch}
            queueEdited={queueEdited} onQueueReplaced={() => setQueueEdited(false)} recentZone={readZone} recentEpoch={recentEpoch} />
  )
  return (
    <TextEntry className={cx('tf-root', `tf-size-${size}`)}>
      <PlayerView zone={activeZone} group={activeGroup} zones={zones} groups={visibleGroups}
                  onSelect={select} compact={compact} size={size} onMessage={toast}
                  onPauseAll={houseActions.onPauseAll} pauseDisabled={houseActions.pauseDisabled}
                  onParty={houseActions.onParty} partyDisabled={houseActions.partyDisabled}
                  rooms={visibleZones.filter((room) => !room.local)} households={households} onRoomSettings={openRoomSettings}
                  command={playerCommand} renderSettings={renderSettings}
                  showClock={showClock} showBadges={showBadges}
                  hasMessage={Boolean(visibleNotice)} onShowMessage={focusMessage}
                  onOpenSettings={() => setSettingsPage('')}
                  onMusicEq={setMusicEqRoom} onFavoritesChanged={() => setFavoritesEpoch((v) => v + 1)}
                  onAddToPlaylist={(pick, source, exit) => setAddTo({ picks: Array.isArray(pick) ? pick : [pick], source: source || '', hzone: activeZone?.uuid, exit })}
                  renderBrowse={renderBrowse}
                  renderAlarms={(onClose) => <ClockPage {...common} onClose={onClose} />}
                  onQueueEdited={() => setQueueEdited(true)} />
      {groupDialog && <GroupDialog group={groups.find((g) => g.id === groupDialog.id) || groupDialog} zones={zones} households={households} onClose={() => setGroupDialog(null)} />}
      {roomSettings && <RoomSettings uuid={roomSettings.uuid} section={roomSettings.section} households={households}
                                     onClose={closeRoomSettings} onExit={roomSettings.exitRooms ? () => {
                                       setRoomSettings(null)
                                       roomSettings.exitRooms()
                                     } : closeRoomSettings} />}
      {musicEqRoom && <MusicEqPanel uuid={musicEqRoom} onClose={() => setMusicEqRoom(null)} />}
      {addTo && <AddToPlaylistSheet picks={addTo.picks} source={addTo.source} hzone={addTo.hzone} onClose={() => setAddTo(null)}
        onExit={() => { setAddTo(null); addTo.exit?.() }} onMessage={toast} />}
      {addRadio && <AddRadioSheet zone={activeZone} onClose={() => setAddRadio(false)} onAdded={(r) => toast(t(r.exists ? 'desk.radio.exists' : 'desk.radio.added', { title: r.title }))} />}
      {linking && <LinkServiceSheet households={households} preset={linking} onClose={() => {
        if (linking.fromBrowse && completedLink.current === linking) {
          setLibraryRequest({ n: Date.now(), kind: 'linked', householdId: linking.householdId, sid: linking.sid })
        }
        completedLink.current = null
        setLinking(null)
      }} onLinked={() => {
        completedLink.current = linking
        setServicesVersion((v) => v + 1)
      }} />}
      {about && <AboutPanel onClose={() => setAbout(false)} />}
      <UpdateNotice />
      <SceneQuietAsk onMessage={toast} />
      {shortcuts && <ShortcutsSheet onClose={() => setShortcuts(false)} />}


      <TooltipLayer />
      <Snackbars dismissButtonProps={noticeDismissProps} onDismiss={(item) => {
        returnFromMessage()
        dismiss(item.noticeId)
      }} items={[
        ...(!connected ? [{ id: 'offline', kind: 'warn', text: t('common.reconnecting') }] : []),
        ...alerts,
      ]} />
    </TextEntry>
  )
}

export default {
  id: 'tenfoot',
  name: 'Tenfoot',
  thumbnail,
  description: 'A television-first music controller that opens straight into the player, with directional navigation for a remote or keyboard. No mouse or touchscreen required.',
  colorScheme: 'light',
  strings,
  tokens,
  // The same roles at two sets of tones; tf.css keys them on the variant.
  variants: {
    light: { tokens: {}, colorScheme: 'light', thumbnail },
    dark: { tokens: {}, colorScheme: 'dark', thumbnail: darkThumbnail },
  },
  Shell,
}
