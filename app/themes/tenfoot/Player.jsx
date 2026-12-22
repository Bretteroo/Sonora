import { shuffleToggled, repeatCycled } from '../../frontend/src/lib/keys.js'
import { backPlayerPanel, focusPlayerPanel } from './panelNavigation.js'
import { ActiveSliderThumb } from './ActiveSliderThumb.jsx'
import { handleSliderModeKey } from './sliderKeys.js'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { MarqueeProvider, MarqueeText } from '../../frontend/src/lib/marquee.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { formatDuration, orderedHouseholds } from '../../frontend/src/lib/format.js'
import { useElapsed } from '../../frontend/src/lib/useElapsed.js'
import { audioFormat } from '../../frontend/src/lib/audioFormat.js'
import { nowPlayingArt, cachedArt } from '../../frontend/src/components/Art.jsx'
import { isLarge, usePhoneLandscape, usePhonePortrait, useTabletPortrait, useWidePlayerControls } from './layout.js'
import * as I from './icons.jsx'
import { IconButton, ButtonGroup, Menu, MenuItem, Sheet, Slider, ShapeArt, cx } from './m3.jsx'
import Scrollbar from './Scrollbar.jsx'
import { StandardPanelTitle, movePanelFocus, visiblePanelRows } from './StandardPanel.jsx'
import { SHAPES } from './shapes.js'
import { canNext, canPrevious, isLoaded, nextTransport, togglePlay, canAct, groupTitle, householdOf, nowLines, useProviderMetadata, readStored, writeStored } from './data.js'
import { QueuePlayerPanel } from './Queue.jsx'
import { PAGE_SIZE, pageOf, useQueuePages } from './useQueuePages.js'
import { useOptimisticRatings } from '../../frontend/src/lib/optimisticRatings.js'
import { useSeekDrag } from '../../frontend/src/lib/useSeekDrag.js'
import { isConnectSession } from '../../frontend/src/lib/transport.js'
import { lyricsSong, useLyricsOpen } from '../../frontend/src/lib/lyrics.js'
import Lyrics from './Lyrics.jsx'
import ScenesPanel from './Scenes.jsx'
import { RoomGroupsPanel, RoomListPanel } from './Rooms.jsx'
import { useHouseholdClock } from './Pickers.jsx'
import { chosenHousehold } from '../../frontend/src/lib/shellSelection.js'
import { isTenfootTextEntry } from './navigation.js'

// Player presentation and playback controls. The reusable transport, mode,
// seek, and volume controls also feed the destination screens.
// PlayerView owns panel state and wires QueuePlayerPanel and Lyrics into its
// layout; Shell supplies the active room and cross-screen callbacks.

// --- transport and playback modes ---------------------------------------------
function hms(seconds) {
  const total = Math.floor(seconds)
  const pad = (n) => String(n).padStart(2, '0')
  return `${Math.floor(total / 3600)}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`
}
// The play button: a filled shape that is a slowly turning cookie while the
// music plays and a squircle while it waits, morphing between the two.
// A service's rating glyph sits small in the middle of a larger image (AccuRadio's star is 16px
// of a 40x32 PNG), which at button size left it a few pixels across. Where the glyph's ink lies
// is read once per image, and the stencil is scaled so that ink fills the glyph's box. The
// image's own opacity is kept: a service may tell selected from not by it alone.
const GLYPH_BOXES = new Map()
function useGlyphBox(url) {
  const [box, setBox] = useState(() => GLYPH_BOXES.get(url) || null)
  useEffect(() => {
    if (!url || GLYPH_BOXES.has(url)) { setBox(GLYPH_BOXES.get(url) || null); return undefined }
    let live = true
    const img = new Image()
    img.onload = () => {
      try {
        const c = document.createElement('canvas')
        c.width = img.naturalWidth; c.height = img.naturalHeight
        const g = c.getContext('2d'); g.drawImage(img, 0, 0)
        const { data } = g.getImageData(0, 0, c.width, c.height)
        let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
        for (let y = 0; y < c.height; y += 1) {
          for (let x = 0; x < c.width; x += 1) {
            if (data[(y * c.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
          }
        }
        const found = x1 < 0 ? null : { w: c.width, h: c.height, x0, y0, iw: x1 - x0 + 1, ih: y1 - y0 + 1 }
        GLYPH_BOXES.set(url, found)
        if (live) setBox(found)
      } catch { GLYPH_BOXES.set(url, null) }
    }
    img.src = url
    return () => { live = false }
  }, [url])
  return box
}

function RatingGlyph({ icon, size = 22 }) {
  const url = cachedArt(icon)
  const box = useGlyphBox(url)
  const style = { '--tf-rating-icon': `url("${url}")` }
  if (box) {
    const k = size / Math.max(box.iw, box.ih)
    style['--tf-rating-size'] = `${box.w * k}px ${box.h * k}px`
    style['--tf-rating-pos'] = `${size / 2 - (box.x0 + box.iw / 2) * k}px ${size / 2 - (box.y0 + box.ih / 2) * k}px`
  }
  return <span className="tf-rating-img" aria-hidden="true" style={style} />
}

function PlayButton({ zone, size = 'm', className = '', control = null, kind = null }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const what = nextTransport(tr)
  const loaded = isLoaded(tr)
  const playing = tr.state === 'PLAYING' || tr.state === 'TRANSITIONING'
  const label = !zone ? '' : !loaded ? t('common.nothingQueued') : what === 'play' ? t('common.play') : what === 'stop' ? t('common.stop') : t('common.pause')
  return (
    <button type="button" className={cx('tf-play', `tf-play-${size}`, className)} data-playing={playing || undefined}
            data-tenfoot-control={control || undefined} data-tenfoot-kind={kind || undefined}
            title={label} aria-label={label} disabled={!zone || !loaded || !canAct(tr)} onClick={() => togglePlay(actions, zone)}>
      <span className="tf-play-shape" aria-hidden="true" />
      <span className="tf-play-icon"><I.PlayMorph what={what} /></span>
    </button>
  )
}

function Transport({ zone, size }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const icon = size === 'l' ? 'm' : 's'
  return (
    <ButtonGroup className={cx('tf-transport', `tf-transport-${size}`)} label={t('desk.now.title')}>
      <IconButton size={icon} variant="tonal" width="wide" label={t('common.previous')} disabled={!canPrevious(tr)}
                  data-tenfoot-control='previous' data-tenfoot-kind='transport'
                  onClick={() => actions.previous(zone.uuid)}><I.Prev /></IconButton>
      <PlayButton zone={zone} size={icon} control="play" kind="transport" />
      <IconButton size={icon} variant="tonal" width="wide" label={t('common.next')} disabled={!canNext(tr)}
                  data-tenfoot-control='next' data-tenfoot-kind='transport'
                  onClick={() => actions.next(zone.uuid)}><I.Next /></IconButton>
    </ButtonGroup>
  )
}

// Tenfoot places the mode toggles before transport and trailing actions after it.
function Modes({ zone, size, children, volume, transport, phonePortrait, menuButton }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const mode = tr.play_mode ?? 'NORMAL'
  const shuffled = mode.startsWith('SHUFFLE')
  const repeat = mode.includes('REPEAT_ONE') ? 'one' : mode.includes('REPEAT_ALL') || mode === 'SHUFFLE' ? 'all' : 'off'
  // Shuffle and Repeat go where the speaker says it takes them;
  // before it has said, a queue.
  const modes = Boolean(zone) && (typeof tr.can_shuffle === 'boolean' ? tr.can_shuffle : tr.source === 'queue')
  const repeatOk = Boolean(zone) && (typeof tr.can_repeat === 'boolean' ? tr.can_repeat : tr.source === 'queue')
  const crossfadeOk = Boolean(zone) && (typeof tr.can_crossfade === 'boolean' ? tr.can_crossfade
    : !['idle', 'tv', 'line_in', 'radio', 'service_stream', 'service_hls', 'grouped', 'unknown'].includes(tr.source))
  const shuffleButton = (
    <IconButton size={size} variant="toggle" label={t('common.shuffle')} selected={shuffled} disabled={!modes}
                data-tenfoot-control='shuffle' data-tenfoot-kind='selector'
                onClick={() => actions.setPlayMode(zone.uuid, shuffleToggled(mode))}><I.Shuffle /></IconButton>
  )
  const crossfadeButton = (
    <IconButton size={size} variant="toggle" label={t('desk.transport.crossfade')} selected={Boolean(tr.crossfade)} disabled={!crossfadeOk}
                data-tenfoot-control='crossfade' data-tenfoot-kind='selector'
                onClick={() => actions.setCrossfade(zone.uuid, !tr.crossfade)}><I.Crossfade /></IconButton>
  )
  const repeatButton = (
    <IconButton size={size} variant="toggle" selected={repeat !== 'off'} disabled={!repeatOk} onClick={() => actions.setPlayMode(zone.uuid, repeatCycled(mode, tr))}
                data-tenfoot-control='repeat' data-tenfoot-kind='selector'
                label={repeat === 'one' ? t('desk.transport.repeatOne') : repeat === 'all' ? t('desk.transport.repeatAll') : t('desk.transport.repeatOff')}>
      {repeat === 'one' ? <I.RepeatOne /> : <I.Repeat />}
    </IconButton>
  )
  if (phonePortrait) return (
    <>
      <div className="tf-phone-transport">{menuButton}{transport}{volume}</div>
      <div className="tf-phone-track-actions">{shuffleButton}{crossfadeButton}{repeatButton}{children}</div>
    </>
  )
  return (
    <ButtonGroup connected={false} className="tf-modes" label={t('tf.playModes')}>
      {shuffleButton}
      {crossfadeButton}
      {repeatButton}
      {volume}{transport}
      {children}
    </ButtonGroup>
  )
}

function PlayerActionRow({ zone, group, zones, size, canAddToPlaylist, onAddToPlaylist, canFavorite, onFavorite, queueActive, lyricsActive, hasLyrics, roomsActive, onQueue, onLyrics, onShowRooms, panelControlsId, ratings, onRate, serviceName, phonePortrait, panelLinks, menuHasMessage, messagesButton }) {
  const { t } = useI18n()
  const iconSize = size === 'l' ? 'm' : size === 's' ? 'xs' : 's'
  const memberIds = zone ? (group?.members || [zone.uuid]) : []
  const mutedCount = memberIds.filter((uuid) => (zones[uuid] || (uuid === zone?.uuid ? zone : null))?.muted === true).length
  const allMuted = memberIds.length > 0 && mutedCount === memberIds.length
  const volumeLabel = t('win.mini.volume')
  const volumeDescription = mutedCount ? `${volumeLabel} · ${t('common.mute')}: ${mutedCount}` : volumeLabel
  const [menuAnchor, setMenuAnchor] = useState(null)
  useEffect(() => { setMenuAnchor(null) }, [phonePortrait])
  const menuButton = (
    <IconButton label={t('tf.nav.menu')}
                aria-label={menuHasMessage ? `${t('tf.nav.menu')} · ${t('tf.nav.messages')}` : t('tf.nav.menu')}
                aria-haspopup="menu" aria-expanded={Boolean(menuAnchor)}
                data-autofocus autoFocus data-tenfoot-control="menu" onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true })
                  setMenuAnchor(event.currentTarget)
                }}>
      <I.Menu />
      {menuHasMessage && <span className="tf-menu-notice-dot" aria-hidden="true" />}
    </IconButton>
  )
  return (
    <div className="tf-player-action-row" role="group" aria-label={t('desk.now.title')}
         data-has-ratings={ratings.length > 0 || undefined} data-phone-portrait={phonePortrait || undefined}
         style={ratings.length ? { '--tf-rating-count': ratings.length } : undefined}>
      {!phonePortrait && menuButton}
      <Modes zone={zone} size={iconSize} phonePortrait={phonePortrait} menuButton={menuButton}
             transport={<Transport zone={zone} size={size} />}
             volume={(
                 <IconButton size={iconSize} label={volumeLabel} aria-label={volumeDescription} title={volumeLabel}
                             variant="toggle" selected={roomsActive} aria-expanded={roomsActive} disabled={!zone}
                             aria-haspopup="dialog" aria-controls={roomsActive ? "tf-volume-popup" : undefined} onClick={onShowRooms}
                             data-tenfoot-control="volume" data-tenfoot-kind="action">
                   {allMuted ? <I.Muted /> : <I.Volume />}
                   {!allMuted && mutedCount > 0 && (
                     <span className="tf-room-count tf-muted-count" aria-hidden="true"><I.Muted />{mutedCount}</span>
                   )}
                 </IconButton>
             )}>
        {!phonePortrait && <>
        <IconButton size={iconSize} label={t('common.queue')} variant="toggle" selected={queueActive} aria-expanded={queueActive} disabled={!zone}
                    aria-controls={panelControlsId} onClick={(event) => onQueue(event.currentTarget)}
                    data-tenfoot-control="up-next" data-tenfoot-kind="selector"><I.Queue /></IconButton>
        {hasLyrics && <IconButton size={iconSize} label={t('lyrics.show')} variant="toggle" selected={lyricsActive} aria-expanded={lyricsActive}
                    aria-controls={panelControlsId} onClick={(event) => onLyrics(event.currentTarget)}
                    data-tenfoot-control="lyrics" data-tenfoot-kind="selector"><I.Lyrics /></IconButton>}
        {!hasLyrics && <IconButton size={iconSize} label="" disabled aria-hidden="true"
                                  className="tf-player-lyrics-space"><I.Lyrics /></IconButton>}
        </>}
        <IconButton size={iconSize} label={t('desk.favorites.addToSonosPlaylist')} disabled={!canAddToPlaylist}
                    aria-haspopup="dialog"
                    data-tenfoot-control="add-to-playlist" data-tenfoot-kind="action" onClick={onAddToPlaylist}><I.Playlist /></IconButton>
        <IconButton size={iconSize} label={t('desk.actions.addFavorite')} disabled={!canFavorite}
                    data-tenfoot-control="favorite" data-tenfoot-kind="action" onClick={onFavorite}><I.Star /></IconButton>
        {ratings.map((button) => (
          <IconButton key={button.id} size={iconSize} variant="tonal" aria-disabled={button.inert || undefined}
                      data-tenfoot-control={`rating-${button.id}`} data-tenfoot-kind="action"
                      onClick={() => onRate(button)}
                      label={button.inert ? t('rating.cannotUndo', { service: serviceName }) : (button.label || '')}>
            <RatingGlyph icon={button.icon} />
          </IconButton>
        ))}
      </Modes>
      {messagesButton}
      {menuAnchor && (
        <Menu anchor={menuAnchor} onClose={() => setMenuAnchor(null)} className={phonePortrait ? 'tf-phone-player-menu' : undefined}>
          {panelLinks.map(({ id, label, icon, disabled, open }) => (
            <MenuItem key={id} icon={icon} disabled={disabled} onSelect={() => {
              setMenuAnchor(null)
              menuAnchor.focus({ preventScroll: true })
              open(menuAnchor)
            }}>{label}</MenuItem>
          ))}
        </Menu>
      )}
    </div>
  )
}

// The wavy progress indicator, which also seeks. Inert where the track
// refuses Seek; a live stream shows no length and a still line.
// The played part of the seek bar is one long wave, drawn once per size and clipped to however far
// the track has got. Flat, it is the same path with every curve's control point on the center line,
// so the browser can tween one into the other: the wave grows and flattens the way Android's media
// seek bar does (tf.css). It used to be squashed to a thousandth of its height with a stroke that
// would not scale, which left the played part of a paused track invisible on a phone.
// --- seek and room-volume controls --------------------------------------------
const WAVES = {}
function wavePath(flat) {
  const key = flat ? 'flat' : 'wave'
  if (!WAVES[key]) {
    const length = 40, cy = 6, peak = flat ? 0 : 4.8
    let d = `M${-length} ${cy}`
    for (let x = -length; x < 4000; x += length) {
      d += ` Q${x + length / 4} ${cy - peak} ${x + length / 2} ${cy} Q${x + (3 * length) / 4} ${cy + peak} ${x + length} ${cy}`
    }
    WAVES[key] = `path("${d}")`
  }
  return WAVES[key]
}

function WavySeek({ zone, remote }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const { elapsed, duration, live } = useElapsed(tr)
  const seekable = Boolean(zone && duration) && !live && tr.can_seek !== false && tr.state !== 'STOPPED'
  const track = JSON.stringify([zone?.uuid, tr.source, tr.media_uri, tr.track_uri, tr.track_number])
  const seek = (at) => actions.seek(zone.uuid, hms(at))
  const { drag, inputProps } = useSeekDrag(track, seek, elapsed)
  const [draft, setDraft] = useState(null)
  const [sent, setSent] = useState(null)
  const repeat = useRef(null)
  const hadFocus = useRef(false)
  const widget = useRef(null)
  const preview = seekable && draft?.track === track ? draft : null
  const awaiting = seekable && sent?.track === track && Math.abs(elapsed - sent.at) > 2 ? sent : null
  const shown = preview?.at ?? drag ?? awaiting?.at ?? elapsed
  const pct = duration ? Math.max(0, Math.min(100, (shown / duration) * 100)) : (live && tr.state === 'PLAYING' ? 100 : 0)
  const playing = tr.state === 'PLAYING'

  useEffect(() => {
    setDraft(null)
    setSent(null)
    repeat.current = null
  }, [seekable, track])

  useEffect(() => {
    if (!sent) return
    const timeout = setTimeout(() => setSent(null), 3000)
    return () => clearTimeout(timeout)
  }, [sent])
  useEffect(() => {
    if (sent && Math.abs(elapsed - sent.at) <= 2) setSent(null)
  }, [elapsed, sent])

  useLayoutEffect(() => {
    if (remote && !seekable && hadFocus.current && document.activeElement === document.body) {
      widget.current?.closest('.tf-player')?.dispatchEvent(new CustomEvent('tenfoot:focus-player-control', { bubbles: true }))
    }
  }, [remote, seekable])

  const cancel = () => {
    setDraft(null)
    repeat.current = null
  }
  const onKeyDown = (event) => {
    const { key } = event
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    if (key === 'Enter' || (preview && (key === 'Backspace' || key === 'Escape'))) {
      event.preventDefault()
      event.stopPropagation()
      if (event.repeat) return
      if (!preview) setDraft({ track, at: shown, start: shown })
      else {
        cancel()
        if (key === 'Enter' && preview.at !== preview.start) {
          const at = Math.max(0, Math.min(duration, preview.at))
          setSent({ track, at })
          seek(at)
        }
      }
    } else if (preview && horizontal) {
      event.preventDefault()
      event.stopPropagation()
      const now = performance.now()
      if (!event.repeat || repeat.current?.key !== key) repeat.current = { key, since: now }
      const held = now - repeat.current.since
      const step = held >= 1400 ? 30 : held >= 650 ? 15 : 5
      const delta = key === 'ArrowLeft' ? -step : step
      setDraft((previous) => previous?.track === track
        ? { ...previous, at: Math.max(0, Math.min(duration, previous.at + delta)) }
        : previous)
    } else if (['Home', 'End', 'PageUp', 'PageDown'].includes(key) ||
               (preview && (key === 'ArrowUp' || key === 'ArrowDown'))) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  return (
    <div className="tf-wavy" ref={widget}
         data-playing={playing || undefined} data-seekable={seekable || undefined}
         data-dragging={drag != null || Boolean(preview) || undefined} data-seeking={Boolean(preview) || undefined}
         data-tenfoot-seek={remote || undefined} style={{ '--tf-pct': pct }}>
      <time className="tf-wavy-time">{duration ? formatDuration(shown) : (live && isLoaded(tr) ? t('common.live') : '')}</time>
      <div className="tf-wavy-track">
        <span className="tf-wavy-done" aria-hidden="true">
          <svg className="tf-wavy-svg"><g className="tf-wavy-phase"><path style={{ d: wavePath(!playing || drag != null || Boolean(preview)) }} /></g></svg>
        </span>
        <span className="tf-wavy-rest" aria-hidden="true" />
        {seekable && (preview
          ? <ActiveSliderThumb value={formatDuration(shown)} position={pct} />
          : <span className="tf-wavy-handle" aria-hidden="true" />)}
        <input type="range" min={0} max={duration || 1} value={Math.min(shown, duration || 1)}
                             disabled={!seekable} aria-label={t('common.seek')} aria-valuetext={duration ? formatDuration(shown) : undefined}
                             aria-description={remote ? t(preview ? 'tf.seekActive' : 'tf.seekInactive') : undefined}
                             data-tenfoot-control={remote ? 'seek' : undefined}
                             {...inputProps}
                             onKeyDown={remote ? onKeyDown : undefined}
                             onFocus={() => { hadFocus.current = true }}
                             onPointerDown={remote ? () => { cancel(); setSent(null) } : undefined}
                             onBlur={(event) => {
                               inputProps.onBlur()
                               if (event.relatedTarget) hadFocus.current = false
                               if (remote) cancel()
                             }} />
      </div>
      <time className="tf-wavy-time tf-wavy-end">{duration ? formatDuration(duration) : ''}</time>
    </div>
  )
}

function tenfootVolumeKeyDown(event) {
  const row = event.currentTarget.closest('[data-tenfoot-volume-row]')
  if (!row) return
  handleSliderModeKey(event, {
    active: row.hasAttribute('data-tenfoot-active'),
    onStart: () => row.setAttribute('data-tenfoot-active', ''),
    onCommit: () => row.removeAttribute('data-tenfoot-active'),
  })
}

function tenfootVolumeBlur(event) {
  event.currentTarget.closest('[data-tenfoot-volume-row]')?.removeAttribute('data-tenfoot-active')
}

const formatVolume = (value) => `${value ?? 0}%`

function VolumeValue({ value }) {
  return <span className="tf-vol-value" aria-hidden="true">{formatVolume(value)}</span>
}

// Every room of the group with its own slider, and the group's above them.
function Volumes({ zone, group, zones, onMusicEq, onClose }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const panel = useRef(null)
  const header = useRef(null)
  const viewport = useRef(null)
  const last = useRef(null)
  const viewportId = React.useId()
  const rows = () => [...viewport.current.querySelectorAll('[data-tenfoot-volume-row]')]
  const controls = (row) => [...(row?.querySelectorAll('button:not(:disabled), input[type="range"]:not(:disabled)') || [])]
  const headerControls = () => controls(header.current)
  const action = (control) => control.dataset.tenfootVolumeControl || 'slider'
  const preferred = (available) => available.find((row) => row.dataset.tenfootVolumeRow === last.current?.id)
  const rowAction = (row, edge) => {
    const buttons = controls(row)
    if (edge === 'first') return buttons[0]
    if (edge === 'last') return buttons.at(-1)
    return buttons.find((control) => action(control) === edge) || buttons[0]
  }
  const focusVisible = (edge) => {
    const visible = visiblePanelRows(viewport.current, rows())
    const row = preferred(visible) || visible[Math.floor(visible.length / 2)]
    ;(rowAction(row, edge) || headerControls()[0])?.focus({ preventScroll: true })
  }
  const onKeyDown = (event) => {
    const { target, key } = event
    if (event.defaultPrevented || !panel.current.contains(target) || event.altKey || event.ctrlKey || event.metaKey) return
    if (key === 'Backspace' || key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) onClose()
      return
    }
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    if ((!horizontal && key !== 'ArrowUp' && key !== 'ArrowDown') || target.closest('.tf-scrollbar')) return
    const row = target.closest('[data-tenfoot-volume-row]')
    if (horizontal && target.matches('input[type="range"]') && row?.hasAttribute('data-tenfoot-active')) return
    event.preventDefault()
    event.stopPropagation()
    const available = rows()
    movePanelFocus({
      key, target, headerRows: [headerControls(), []],
      thumb: panel.current.querySelector('.tf-scrollbar:not([inert]) .tf-scroll-thumb'),
      rowControls: row ? controls(row) : null,
      firstRow: row === available[0],
      moveRow: (delta) => rowAction(available[available.indexOf(row) + delta], action(target))?.focus(),
      enterList: (edge = last.current?.action) => rowAction(preferred(available) || available[0], edge)?.focus(),
    })
  }
  if (!zone) return null
  const members = (group?.members || [zone.uuid]).map((u) => zones[u]).filter(Boolean)
  const volIcon = (level, muted) => (muted ? <I.Muted /> : level < 40 ? <I.VolumeLow /> : <I.Volume />)
  return (
    <div className="tf-volume-panel" id="tf-volume-popup" ref={panel} onKeyDown={onKeyDown} onFocus={(event) => {
      const row = event.target.closest('[data-tenfoot-volume-row]')
      if (row && panel.current.contains(row)) last.current = { id: row.dataset.tenfootVolumeRow, action: action(event.target) }
    }}>
      <StandardPanelTitle ref={header} title={t('win.mini.volume')}
        start={<IconButton label={t('common.back')} onClick={onClose}><I.Back /></IconButton>}
        end={<IconButton label={t('common.close')} onClick={onClose}><I.Close /></IconButton>} />
      <div className="tf-volume-list-area">
        <div className="tf-player-rooms" ref={viewport} id={viewportId}>
          <div className="tf-volumes">
            {members.length > 1 && (
              <div className="tf-vol tf-vol-group" data-tenfoot-volume-row="group">
                <span className="tf-vol-name">{t('desk.transport.groupVolume')}</span>
                <div className="tf-vol-row">
                  <IconButton data-autofocus data-tenfoot-volume-control="mute" variant="toggle" selected={zone.group_muted} label={zone.group_muted ? t('common.unmute') : t('common.mute')}
                              onClick={() => actions.setMute(zone.uuid, !zone.group_muted, true)}>{volIcon(zone.group_volume ?? 0, zone.group_muted)}</IconButton>
                  <Slider wheelStep={2} alignActiveThumb format={formatVolume} value={zone.group_volume ?? 0} label={t('desk.transport.groupVolume')} onCommit={(level) => actions.setGroupVolume(zone.uuid, level)}
                          onKeyDown={tenfootVolumeKeyDown} onBlur={tenfootVolumeBlur} />
                  <VolumeValue value={zone.group_volume} />
                </div>
              </div>
            )}
            {members.map((m, index) => (
              <div key={m.uuid} className="tf-vol" data-offline={m.online === false || undefined} data-tenfoot-volume-row={m.uuid}>
                <span className="tf-vol-name">
                  <span>{m.name}</span>
                  {m.model && <small>{m.model}</small>}
                </span>
                <div className="tf-vol-row">
                  <IconButton data-autofocus={members.length === 1 && index === 0 || undefined} data-tenfoot-volume-control="mute" variant="toggle" selected={m.muted} label={m.muted ? t('common.unmute') : t('common.mute')}
                              onClick={() => actions.setMute(m.uuid, !m.muted)}>{volIcon(m.volume ?? 0, m.muted)}</IconButton>
                  <Slider wheelStep={2} alignActiveThumb format={formatVolume} value={m.volume ?? 0} label={m.name} onCommit={(level) => actions.setVolume(m.uuid, level)}
                          onKeyDown={tenfootVolumeKeyDown} onBlur={tenfootVolumeBlur} />
                  <VolumeValue value={m.volume} />
                  {!m.local && <IconButton data-tenfoot-volume-control="eq" label={t('desk.prefs.musicEq')} onClick={() => onMusicEq?.(m.uuid)}><I.Tune /></IconButton>}
                </div>
              </div>
            ))}
          </div>
        </div>
        <Scrollbar viewportRef={viewport} viewportId={viewportId} label={t('win.mini.volume')}
                   content={members.length} onReturn={() => focusVisible('last')}
                   onArrowRight={() => headerControls()[0]?.focus({ preventScroll: true })} />
      </div>
    </div>
  )
}

// --- the full player ---------------------------------------------------------------------

function CurrentTimeBadge({ language, zone }) {
  const hours = useHouseholdClock(zone)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer
    const tick = () => {
      const current = new Date()
      setNow(current)
      timer = setTimeout(tick, 60000 - current.getTime() % 60000)
    }
    tick()
    return () => clearTimeout(timer)
  }, [])

  return <time className="tf-player-clock-badge" dateTime={now.toISOString()}>
    {now.toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit', hourCycle: hours === 24 ? 'h23' : hours === 12 ? 'h12' : undefined })}
  </time>
}

function AudioFormatBadge({ format, language }) {
  const number = (value) => value.toLocaleString(language, { maximumFractionDigits: 1 })
  const bitrate = format.kbps && `${format.variable ? '≈' : ''}${number(format.kbps)} kbps`
  const sample = [
    format.bits && `${number(format.bits)}-bit`,
    format.khz && `${number(format.khz)} kHz`,
  ].filter(Boolean).join(' · ')
  return (
    <div className="tf-player-format">
      {format.codec && <strong>{format.codec}</strong>}
      {format.codec && (bitrate || sample) ? ' · ' : ''}
      {[bitrate, sample].filter(Boolean).join(' · ')}
    </div>
  )
}

export function PlayerView({ zone, group, zones, groups = [], rooms = [], households = [], onSelect, onRoomSettings, onOpenSettings, onPauseAll, pauseDisabled, onParty, partyDisabled, command, compact, size, onMessage, onMusicEq, onAddToPlaylist, renderAlarms, renderBrowse, renderSettings, onFavoritesChanged, onQueueEdited, hasMessage, onShowMessage, showClock = true, showBadges = true }) {
  const { actions } = useSystem()
  const { t, language } = useI18n()
  const tr = zone?.transport || {}
  const [lyricsOpen, toggleLyrics] = useLyricsOpen({ transition: false })
  const hasLyrics = Boolean(lyricsSong(tr))
  const { provider, refresh } = useProviderMetadata(zone)
  const lines = nowLines(tr, provider, t)
  const artistCaption = t('desk.now.artist')
  const albumCaption = t('desk.now.album')
  const unlabeledCurrentTrackCaptions = [
    t('desk.now.songLabel'),
    artistCaption,
    albumCaption,
  ]
  const loaded = isLoaded(tr)
  const playing = tr.state === 'PLAYING' || tr.state === 'TRANSITIONING'
  const art = zone && tr.source !== 'tv' ? nowPlayingArt(zone.host, tr) : ''
  // A Spotify Connect session plays Spotify's own queue, which no controller
  // can list: the room's queue is not what plays, and the coming track is the
  // one the speaker reports. Every theme answers it this way.
  const queue = useQueuePages(zone)
  const reportedNext = tr.next_title ? { title: tr.next_title, artist: tr.next_artist } : null
  const nextIndex = !isConnectSession(tr) && tr.source === 'queue' && tr.track_number > 0 &&
    tr.track_number < queue.total ? tr.track_number + 1 : 0
  const nextPage = nextIndex ? pageOf(nextIndex) : null
  const { pages, loadPage, readNumber } = queue
  const nextPageLoaded = pages?.has(nextPage)
  useEffect(() => {
    if (nextPage !== null && !tr.next_title && !nextPageLoaded) loadPage(nextPage)
  }, [nextPage, tr.next_title, nextPageLoaded, loadPage, readNumber])
  const nextTrack = reportedNext || (nextIndex ? pages?.get(nextPage)?.[(nextIndex - 1) % PAGE_SIZE] : null)
  const phoneLandscape = usePhoneLandscape()
  const tabletPortrait = useTabletPortrait()
  const wideControls = useWidePlayerControls()
  const wide = !phoneLandscape && !tabletPortrait && (size === 'expanded' || isLarge(size))
  const [activePanel, setActivePanel] = useState(() => lyricsOpen
    ? (hasLyrics ? 'lyrics' : null)
    : zone && wide && readStored('sonora.tenfoot.playerSide', '1') !== '0' ? 'queue' : null)
  const phonePortrait = usePhonePortrait()
  const landscapeQueueOrLyrics = phoneLandscape && (activePanel === 'queue' || activePanel === 'lyrics')
  const phoneInlinePanel = landscapeQueueOrLyrics || (phonePortrait && (activePanel === 'queue' || activePanel === 'lyrics'))
  const fullScreenPanel = Boolean(activePanel && (phoneLandscape || phonePortrait) && !phoneInlinePanel)
  const artworkPanel = phoneInlinePanel || Boolean(tabletPortrait && activePanel)
  const pendingPanelFocus = useRef(null)
  const panelReturnRef = useRef(null)
  const suspendedPanelRef = useRef(null)
  const playerRef = useRef(null)

  // Ratings: the service's own buttons from its presentation map.
  const serviceRatings = (provider?.ratings || []).filter((b) => b.icon)
  const ratedItem = tr.item_id || (() => {
    const m = /^x-sonos-http:([^?]+?)(?:\.[a-z0-9]+)?\?/i.exec(tr.track_uri || '')
    try { return m ? decodeURIComponent(m[1]) : '' } catch { return '' }
  })()
  const rateById = async (button) => {
    // A lit button the service gives no way back from does nothing (see
    // rating_is_inert in backend/main.py: AccuRadio's loved star).
    if (button.inert) return
    const item = provider?.item_id || ratedItem
    if (!item) return
    const result = await actions.rateItemById(zone.uuid, tr.service_id, item, button.id)
    if (result?.ok) { onMessage?.(result.message || button.message || ''); refresh() }
    return result?.ok
  }
  // A toggle is drawn pressed at the press (lib/optimisticRatings.js).
  const { ratings: shownRatings, press: pressRating } = useOptimisticRatings(serviceRatings, `${zone?.uuid}|${tr.track_uri || ''}`)
  // A room can hold a source and still have nothing to say about it: one kept a Spotify Connect
  // address with no title, artist or album once the session ended, and the player read the first
  // line of none. It then reads as a room with no music.
  const shown = loaded && lines.length > 0
  const roomName = groupTitle(group, zones, t) || zone?.name
  const format = loaded ? audioFormat(tr) : null
  const sourceType = /^(x-file-cifs|smb|cifs):/i.test(tr.track_uri || '') ? 'library_track'
    : tr.source === 'queue' && tr.service_id ? 'service_track' : tr.source
  const sourceLabel = tr.service_name || (sourceType && !['queue', 'idle', 'unknown', 'grouped'].includes(sourceType)
    ? t(`source.${sourceType}`) : '')
  const [title, ...rest] = shown ? lines : [[t('desk.now.noMusic'), t(zone ? 'desk.now.noMusic' : 'desk.browse.selectRoom')]]
  const returnFromSide = () => fullScreenPanel || phoneInlinePanel ? closePlayerPanel() : focusLastPlayerControl('main')
  const panelFor = (which) => (which === 'queue' ? (
    <QueuePlayerPanel key={zone?.uuid} zone={zone} queue={queue} compactPhone={phonePortrait || phoneLandscape} onBack={returnFromSide} onClose={closeSidePanel} onMessage={onMessage}
                      onFavoritesChanged={onFavoritesChanged}
                      onAddToPlaylist={onAddToPlaylist && ((picks, source) => onAddToPlaylist(picks, source, closeSidePanel))} onEdited={onQueueEdited} />
  ) : which === 'lyrics' ? (
    <Lyrics transport={tr} songTitle={title[1]} onBack={returnFromSide} onClose={closeSidePanel}
            playback={fullScreenPanel ? <Transport zone={zone} size="s" /> : null} />
  ) : which === 'scenes' ? (
    <ScenesPanel zones={zones} onMessage={onMessage} onClose={closePlayerPanel} />
  ) : which === 'alarms' ? (
    renderAlarms?.(closePlayerPanel)
  ) : which === 'browse' ? (
    renderBrowse?.(closePlayerPanel)
  ) : which === 'settings' ? (
    renderSettings?.(closePlayerPanel)
  ) : which === 'room-list' ? (
    <RoomListPanel rooms={rooms} activeGroup={group} households={households}
                   onRoomSettings={onRoomSettings} onClose={closePlayerPanel} />
  ) : which === 'groups' ? (
    <RoomGroupsPanel groups={groups} activeGroup={group} zones={zones} households={households}
                     onSelect={onSelect} onClose={closePlayerPanel} onPauseAll={onPauseAll}
                     pauseDisabled={pauseDisabled} onParty={onParty} partyDisabled={partyDisabled} />
  ) : null)
  const queueActive = activePanel === 'queue'
  const lyricsActive = activePanel === 'lyrics' && hasLyrics
  const [volumeOpen, setVolumeOpen] = useState(false)
  const roomsActive = Boolean(volumeOpen && zone)
  useEffect(() => { if (!zone) setVolumeOpen(false) }, [Boolean(zone)])
  const popupActive = ['room-list', 'groups', 'alarms', 'scenes', 'browse', 'settings'].includes(activePanel)
  const openPanel = (which, returnFocus = null) => {
    if (['room-list', 'groups', 'alarms', 'scenes', 'browse', 'settings'].includes(which)) {
      if (activePanel === 'queue' || activePanel === 'lyrics') {
        suspendedPanelRef.current = { panel: activePanel, returnFocus: panelReturnRef.current }
      }
    } else suspendedPanelRef.current = null
    if (which !== 'lyrics' && lyricsOpen) toggleLyrics()
    if (returnFocus || phonePortrait || phoneLandscape) panelReturnRef.current = returnFocus
    setActivePanel(which)
    writeStored('sonora.tenfoot.playerSide', which ? '1' : '0')
  }
  const closePanel = () => {
    pendingPanelFocus.current = null
    suspendedPanelRef.current = null
    if (activePanel === 'lyrics' && lyricsOpen) toggleLyrics()
    setActivePanel(null)
    writeStored('sonora.tenfoot.playerSide', '0')
  }
  const closePlayerPanel = () => {
    const opener = phonePortrait ? 'menu' : ({ queue: 'up-next', lyrics: 'lyrics' }[activePanel] || 'menu')
    const target = panelReturnRef.current?.isConnected ? panelReturnRef.current
      : (fullScreenPanel || phoneInlinePanel || activePanel === 'queue') &&
        playerRef.current?.querySelector(`.tf-player-controls [data-tenfoot-control="${opener}"]`)
    const previous = fullScreenPanel ? null : suspendedPanelRef.current
    closePanel()
    if (zone && (previous?.panel === 'queue' || (previous?.panel === 'lyrics' && hasLyrics))) {
      panelReturnRef.current = previous.returnFocus
      if (previous.panel === 'lyrics' && !lyricsOpen) toggleLyrics()
      setActivePanel(previous.panel)
      writeStored('sonora.tenfoot.playerSide', '1')
    }
    requestAnimationFrame(() => target?.isConnected && target.focus())
  }
  const togglePlayerPanel = (which, anchor) => {
    if (activePanel === which) {
      closePlayerPanel()
      return
    }
    openPanel(which, anchor)
    focusNewPanel(which)
  }
  const focusNewPanel = (which) => {
    if (which === activePanel) focusPlayerPanel(playerRef.current, true, which)
    else pendingPanelFocus.current = which
  }
  useLayoutEffect(() => {
    if (pendingPanelFocus.current !== activePanel || !activePanel) return
    pendingPanelFocus.current = null
    focusPlayerPanel(playerRef.current, true, activePanel)
  }, [activePanel])
  useEffect(() => {
    if (!command) return
    const menu = playerRef.current?.querySelector('[data-tenfoot-control="menu"]')
    if (command.type === 'home') {
      closePanel()
      requestAnimationFrame(() => {
        const player = playerRef.current
        const play = player?.querySelector('[data-tenfoot-control="play"]:not(:disabled)')
        ;(play || player?.querySelector('[data-tenfoot-control="menu"]'))?.focus()
      })
    }
    else if (command.type === 'queue' && zone) {
      if (queueActive) {
        closePlayerPanel()
      } else {
        const opener = phonePortrait ? menu : playerRef.current?.querySelector('[data-tenfoot-control="up-next"]')
        openPanel('queue', opener)
        focusNewPanel('queue')
      }
    }
    else if (command.type === 'browse') {
      if (activePanel !== 'browse') openPanel('browse', menu)
    }
    else if (command.type === 'settings') {
      if (activePanel !== 'settings') openPanel('settings', menu)
    }
    else if (command.type === 'scenes') {
      if (activePanel !== 'scenes') togglePlayerPanel('scenes', menu)
    }
    else if (command.type === 'alarms') {
      openPanel('alarms', menu)
      focusNewPanel('alarms')
    }
  }, [command]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!zone && activePanel && !['room-list', 'groups', 'alarms', 'scenes', 'browse', 'settings'].includes(activePanel)) closePanel()
  }, [zone]) // eslint-disable-line react-hooks/exhaustive-deps
  const focusLastPlayerControl = (detail) => {
    playerRef.current?.dispatchEvent(new CustomEvent('tenfoot:focus-player-control', { bubbles: true, detail }))
  }
  const closeSidePanel = () => {
    if (fullScreenPanel || phoneInlinePanel) {
      closePlayerPanel()
      return
    }
    closePanel()
    requestAnimationFrame(() => focusLastPlayerControl())
  }
  const openQueuePanel = (opener) => {
    if (queueActive) {
      closePanel()
      return
    }
    panelReturnRef.current = opener
    openPanel('queue', opener)
    focusNewPanel('queue')
  }
  const toggleLyricsPanel = (opener) => {
    if (activePanel === 'lyrics' && lyricsOpen) {
      closePanel()
      return
    }
    panelReturnRef.current = opener
    openPanel('lyrics', opener)
    if (!lyricsOpen) toggleLyrics()
    focusNewPanel('lyrics')
  }
  useEffect(() => {
    if (activePanel === 'lyrics' && !hasLyrics) {
      setActivePanel(null)
      writeStored('sonora.tenfoot.playerSide', '0')
    } else if (lyricsOpen && hasLyrics && activePanel == null) {
      setActivePanel('lyrics')
      writeStored('sonora.tenfoot.playerSide', '1')
    }
  }, [activePanel, hasLyrics, lyricsOpen])
  const addNowPlayingFavorite = async () => {
    if (!zone || !loaded) return
    const result = await actions.addFavorite(zone.uuid)
    if (result) {
      onMessage?.(t(result.exists ? 'desk.info.alreadyFavorite' : 'desk.info.addedFavorite', { title: result.title || tr.container_title || tr.title || title[1] }))
      onFavoritesChanged?.()
    }
  }
  const canFavorite = Boolean(zone && !zone.local && loaded)
  const canAddToPlaylist = Boolean(onAddToPlaylist && zone && !zone.local && loaded && tr.track_uri)
  const addCurrentTrackToPlaylist = (event) => {
    if (!canAddToPlaylist) return
    event.currentTarget.focus({ preventScroll: true })
    onAddToPlaylist({
      uri: tr.track_uri, title: tr.title || title[1], metadata: '', artist: tr.artist, album: tr.album, art, item_type: 'track',
    }, 'Q:0')
  }
  // Wide, the column stays in the page while it is put away, so it can leave and come back as a
  // supporting pane does in M3's adaptive layouts: it opens from the trailing edge, its contents
  // sliding in, while the cover's pane takes or gives back the room (tf.css). Inert while away.
  const panelLabel = activePanel === 'browse' ? t('tf.nav.browse')
    : activePanel === 'settings' ? t('common.settings')
    : activePanel === 'scenes' ? t('scenes.title')
    : activePanel === 'room-list' ? t('desk.rooms.title')
      : activePanel === 'groups' ? t('tf.roomGroups')
        : activePanel === 'alarms' ? t('desk.browse.alarms')
          : activePanel === 'lyrics' ? t('lyrics.show') : t('common.queue')
  const side = wide ? (
    <section className={cx('tf-player-side', popupActive && 'tf-player-popup')} id="tf-player-side" aria-label={panelLabel}
             data-away={!activePanel || undefined} inert={!activePanel}>
      <div className="tf-player-side-inner">
        {activePanel && <div className="tf-player-panel" data-tenfoot-panel={activePanel}>{panelFor(activePanel)}</div>}
      </div>
    </section>
  ) : (
    <section className="tf-player-drawer" aria-label={panelLabel}>
      {activePanel && !artworkPanel && <div className="tf-player-drawer-scrim" aria-hidden="true" onClick={popupActive ? closePlayerPanel : closePanel} />}
      {activePanel && (
        <div className={cx('tf-player-drawer-panel', popupActive && 'tf-player-popup')}
             id="tf-player-drawer-panel" data-tenfoot-panel={activePanel} data-full-screen={fullScreenPanel || undefined}
             data-artwork-panel={artworkPanel || undefined}
             role={fullScreenPanel ? 'dialog' : undefined} aria-modal={fullScreenPanel || undefined}
             aria-label={fullScreenPanel ? panelLabel : undefined}>
          {panelFor(activePanel)}
        </div>
      )}
    </section>
  )
  const backFromPanel = () => {
    const player = playerRef.current
    if (backPlayerPanel(player)) return
    if (fullScreenPanel || phoneInlinePanel || popupActive) {
      closePlayerPanel()
      return
    }
    const returnFocus = panelReturnRef.current || player.querySelector('[data-tenfoot-control="up-next"]')
    closePanel()
    requestAnimationFrame(() => returnFocus?.isConnected && returnFocus.focus())
  }

  useEffect(() => {
    const player = playerRef.current
    if (!activePanel || !player) return
    player.addEventListener('tenfoot:panel-back', backFromPanel)
    return () => player.removeEventListener('tenfoot:panel-back', backFromPanel)
  })

  const onPlayerKeyDown = (event) => {
    const target = event.target instanceof HTMLElement ? event.target : null
    if (event.defaultPrevented) return
    if (activePanel === 'alarms' && event.key === ' ' &&
        target?.closest('[data-tenfoot-panel="alarms"], .tf-layer, .tf-menu') &&
        target.closest('button, input, [role="button"], [role="option"], [role="menuitem"]')) event.stopPropagation()
    const menu = target?.closest('[role="menu"]')
    if (event.key === 'Backspace' && isTenfootTextEntry(target)) return
    if (event.key === 'Backspace' && target?.closest('.tf-player-action-row :is([data-tenfoot-control="up-next"], [data-tenfoot-control="lyrics"])')) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if ((event.key === 'Backspace' || event.key === 'Escape') &&
        (target?.closest('.tf-layer') || menu)) return
    if (event.key === 'Escape' && (activePanel === 'queue' || activePanel === 'lyrics')) {
      event.preventDefault()
      event.stopPropagation()
      if (fullScreenPanel || phoneInlinePanel) {
        if (!event.repeat) closePlayerPanel()
      } else focusLastPlayerControl('main')
      return
    }
    if (event.repeat && (event.key === 'Backspace' || event.key === 'Escape') && activePanel) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (event.key === 'Backspace' && activePanel) {
      event.preventDefault()
      event.stopPropagation()
      backFromPanel()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      const player = event.currentTarget
      if (activePanel) {
        if (popupActive) {
          closePlayerPanel()
          return
        }
        const returnFocus = panelReturnRef.current || player.querySelector('[data-tenfoot-control="up-next"]')
        closePanel()
        requestAnimationFrame(() => returnFocus?.isConnected && returnFocus.focus())
      }
    }
  }
  const hasIdentity = showBadges && Boolean(roomName || sourceLabel || format)
  const clockHousehold = householdOf(households, zone?.uuid)
  const clockZone = (clockHousehold || households.find((house) =>
    house.id === chosenHousehold(orderedHouseholds(households))))?.zone_uuids?.[0]
  const playerInfo = (
    <MarqueeProvider enabled style="sonora">
      <div className="tf-player-info">
        <div className="tf-player-info-lines">
          <h1 className="tf-player-title">
            <MarqueeText>{title[1]}</MarqueeText>
            {loaded && tr.explicit === true && <I.Explicit className="tf-explicit" role="img" aria-label={t('common.explicit')} />}
          </h1>
          {shown && !unlabeledCurrentTrackCaptions.includes(title[0]) && (
            <p className="tf-player-over"><MarqueeText>{title[0]}</MarqueeText></p>
          )}
          {rest.map(([caption, value]) => (
            <p key={caption} className={cx('tf-player-line', caption === artistCaption && 'tf-player-artist', caption === albumCaption && 'tf-player-album')}>
              <MarqueeText>{unlabeledCurrentTrackCaptions.includes(caption) ? value : `${caption}: ${value}`}</MarqueeText>
            </p>
          ))}
          {nextTrack && (
            <p className="tf-player-line tf-player-next">
              <MarqueeText>{[t('desk.now.next'), [nextTrack.title, nextTrack.artist].filter(Boolean).join(' · ')].filter(Boolean).join(': ')}</MarqueeText>
            </p>
          )}
        </div>
        {(hasIdentity || showClock) && <div className="tf-player-badges">
          {hasIdentity && (
            <div className="tf-player-identity-badges">
              {roomName && <div className="tf-player-room-badge" title={roomName}>{roomName}</div>}
              {sourceLabel && <div className="tf-player-source-badge" title={sourceLabel}>{sourceLabel}</div>}
              {format && <AudioFormatBadge format={format} language={language} />}
            </div>
          )}
          {showClock && <CurrentTimeBadge language={language} zone={clockZone} />}
        </div>}
      </div>
    </MarqueeProvider>
  )
  const messagesInMenu = hasMessage && (!wideControls || phonePortrait)
  const panelLinks = [
    ...(phonePortrait ? [
    { id: 'lyrics', label: t('lyrics.show'), icon: <I.Lyrics />, disabled: !hasLyrics, open: toggleLyricsPanel },
    { id: 'queue', label: t('common.queue'), icon: <I.Queue />, disabled: !zone, open: openQueuePanel },
    ] : []),
    { id: 'browse', label: t('tf.nav.browse'), icon: <I.Browse /> },
    { id: 'alarms', label: t('desk.browse.alarms'), icon: <I.Alarm /> },
    { id: 'scenes', label: t('tf.nav.scenes'), icon: <I.Clapper /> },
    { id: 'groups', label: t('tf.roomGroups'), icon: <I.Rooms /> },
    { id: 'room-list', label: t('desk.rooms.title'), icon: <I.Speaker />, disabled: !rooms.length },
    { id: 'settings', label: t('tf.nav.settings'), icon: <I.Settings /> },
    ...(messagesInMenu ? [{ id: 'messages', label: t('tf.nav.messages'), icon: <I.Message />, open: onShowMessage }] : []),
  ].map((link) => ({ ...link, open: link.open || ((opener) => {
    if (link.id === 'settings') onOpenSettings?.()
    togglePlayerPanel(link.id, opener)
  }) }))
  const messagesButton = hasMessage && !messagesInMenu && (
    <IconButton label={t('tf.nav.messages')} onClick={(event) => onShowMessage?.(event.currentTarget)}
                badge={1}
                data-tenfoot-control="messages"><I.Message /></IconButton>
  )
  return (
    <div ref={playerRef} className={cx('tf-player', wide && 'tf-player-wide')} role="main" aria-label={t('desk.now.title')}
         data-playing={playing || undefined} data-side-panel={activePanel || undefined}
         onKeyDown={onPlayerKeyDown}>
      <div className="tf-player-body">
        {landscapeQueueOrLyrics && (
          <div className="tf-phone-panel-info">
            <span className="tf-phone-panel-cover">
              <ShapeArt src={art} shape="inset(0)" size={96} fallback="note" />
            </span>
            {playerInfo}
          </div>
        )}
        <section className="tf-player-main">
          <div className="tf-player-art" hidden={artworkPanel}>
            {tr.source === 'tv'
              ? <span className="tf-player-tv" style={{ clipPath: SHAPES.squircle }}><I.Tv /></span>
              : (
                <span className="tf-player-cover">
                  <ShapeArt src={art} shape="inset(0)" size={compact ? 420 : 560} fallback="note" />
                </span>
              )}
          </div>
          {!wide && !fullScreenPanel && side}
        </section>
        {wide && side}
        {phoneLandscape && !landscapeQueueOrLyrics && playerInfo}
      </div>
      {fullScreenPanel && side}
      <div className="tf-player-controls" inert={Boolean(fullScreenPanel)}>
        {!phoneLandscape && playerInfo}
        <PlayerActionRow zone={zone} group={group} zones={zones} size={wide ? 'l' : compact ? 's' : 'm'}
                         canAddToPlaylist={canAddToPlaylist} onAddToPlaylist={addCurrentTrackToPlaylist}
                         canFavorite={canFavorite} onFavorite={addNowPlayingFavorite}
                         queueActive={queueActive} lyricsActive={lyricsActive} hasLyrics={hasLyrics} roomsActive={roomsActive}
                         onQueue={openQueuePanel} onLyrics={toggleLyricsPanel} onShowRooms={() => setVolumeOpen((open) => !open)}
                         ratings={loaded ? shownRatings : []} onRate={(button) => pressRating(button, rateById)}
                         serviceName={tr.service_name || ''} phonePortrait={phonePortrait}
                         panelLinks={panelLinks} menuHasMessage={messagesInMenu} messagesButton={messagesButton}
                         panelControlsId={wide ? 'tf-player-side' : 'tf-player-drawer-panel'} />
        <div className="tf-player-bottom-row">
          <WavySeek zone={zone} remote />
        </div>
      </div>
      {roomsActive && (
        <Sheet title={t('win.mini.volume')} className="tf-volume-popup tf-player-popup" onClose={() => setVolumeOpen(false)}>
          <Volumes zone={zone} group={group} zones={zones} onMusicEq={onMusicEq} onClose={() => setVolumeOpen(false)} />
        </Sheet>
      )}
    </div>
  )
}
