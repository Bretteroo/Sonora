import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { api } from '../../frontend/src/lib/api.js'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { MarqueeProvider, MarqueeText } from '../../frontend/src/lib/marquee.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { formatDuration } from '../../frontend/src/lib/format.js'
import { useElapsed } from '../../frontend/src/lib/useElapsed.js'
import Art, { nowPlayingArt, cachedArt } from '../../frontend/src/components/Art.jsx'
import { useOptimisticRatings } from '../../frontend/src/lib/optimisticRatings.js'
import { useRatingsSlot } from '../../frontend/src/lib/ratingsSlot.js'
import { useSeekDrag } from '../../frontend/src/lib/useSeekDrag.js'
import { isConnectSession } from '../../frontend/src/lib/transport.js'
import { audioFormat } from '../../frontend/src/lib/audioFormat.js'
import * as G from './glyphs.jsx'
import { IconBtn, Bar, Window, WindowBar, cx } from './kit.jsx'
import { Bars } from './Home.jsx'
import LyricsWindow from './Lyrics.jsx'
import { ok, letGo, setVeil } from './focus.js'
import { useBack } from './back.js'
import { lyricsSong } from '../../frontend/src/lib/lyrics.js'
import { isLoaded, nowLines, useProviderMetadata, groupTitle } from './house.js'

// Now Playing: what the room in hand plays. At the left the cover, the song's
// lines under it, the place in the song, the service's own rating buttons, and
// what plays next; at the right, on the lens, everything there is to do about
// it: the queue, the words of the song, the rooms that play it, the volume of
// each, the play modes, the sleep timer, and its Info & Options. The keys under the screen are the
// transport.
//
// The page has a second state, the stage: the list is put away to the right, the cover grows,
// and the song is written beside it across the whole screen. The list's first row puts it away,
// as do a tap on the cover and a few seconds with nothing touched. The wheel or its key brings
// the list back on the row it was left on (the first detent or press does only that), as does a
// tap anywhere on the stage, and so does Back where the stage was come to from the list. The
// other keys of the case act on the stage as they do anywhere.

// How long the list stays out with nothing touched before the page puts it away.
const STAGE_AFTER_MS = 8000
// How long a page come to from a station just started waits for it to have something to show.
const ARRIVE_WAIT_MS = 12000
// The move between the two states, every part of it over the same time.
const STAGE_MOVE = { duration: 320, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' }
// A photograph's pan up into its sky (styles.js): slower than the page, and on its own time.
const SKY_PAN = { duration: 2600, easing: 'cubic-bezier(0.4, 0, 0.25, 1)' }

// The screen is 800 pixels wide and drawn at whatever size fits (layout.js). A browser may
// give what is read back from it at the size it is drawn or at its own, and not the same way
// for where a box stands as for how far its style moves it (Firefox 158 gives the first at the
// screen's own size and the second at the size drawn): each is brought back to the screen's own
// pixels by what a known length of the same kind reads as.
const SCREEN_W = 800
// How many pixels a move of one pixel reads back as, on this screen as it is drawn now.
function movedAs(oled) {
  const probe = document.createElement('i')
  probe.style.cssText = 'position: absolute; visibility: hidden; pointer-events: none; transform: translateX(100px)'
  // Beside the screen, at the same size: nothing that watches the screen sees it come and go.
  const host = oled.parentElement || oled
  host.append(probe)
  const read = new DOMMatrixReadOnly(getComputedStyle(probe).transform).e / 100
  probe.remove()
  return read > 0 ? read : 1
}
// Where a part of the page stands on the screen, how wide it is, and the size of its type.
function standing(el, oled) {
  const unit = SCREEN_W / (oled.offsetWidth || SCREEN_W)
  let [x, y, at] = [0, 0, el]
  for (let n = 0; at && at !== oled && n < 16; n += 1) { x += at.offsetLeft; y += at.offsetTop; at = at.offsetParent }
  return { x: x * unit, y: y * unit, w: el.offsetWidth * unit, type: parseFloat(getComputedStyle(el).fontSize) || 16 }
}
// The cover's box, in the page it stands on.
function boxOf(el, oled) {
  const unit = SCREEN_W / (oled.offsetWidth || SCREEN_W)
  const px = (n) => `${(n * unit).toFixed(2)}px`
  return { left: px(el.offsetLeft), top: px(el.offsetTop), width: px(el.offsetWidth), height: px(el.offsetHeight) }
}
// How far something is moved aside, and how much of it shows.
function asideOf(el, drawn) {
  const style = getComputedStyle(el)
  const by = new DOMMatrixReadOnly(style.transform === 'none' ? '' : style.transform)
  return { transform: `translate(${(by.e / drawn).toFixed(2)}px, ${(by.f / drawn).toFixed(2)}px)`, opacity: style.opacity }
}
const differ = (a, b) => Object.keys(a).some((name) => a[name] !== b[name])
let moving = []

// Goes from the one state to the other, `commit` being what changes the page: each part is
// seen where it stood, the page is changed, and each then travels from there to where it now
// stands. The cover's box itself is moved (the picture behind a style in motion follows the
// cover by where it stands, motion.js); the words and the bar travel as they are, growing or
// shrinking with their type; the list, the arc it hangs on, and the glass of the lens go off to
// the right or come back. Where movement is unwelcome the page is changed and no more.
function moveStage(box, commit) {
  const oled = box?.closest('.c3-oled')
  if (!oled || typeof box.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { commit(); return }
  const all = (selector) => [...box.querySelectorAll(selector)]
  const words = all('.c3-np-line, .c3-np-format, .c3-np-source, .c3-np-ratings, .c3-np-next')
  const [art] = all('.c3-np-art')
  const [seek] = all('.c3-seek')
  const slid = [box.querySelector('.c3-np-list'), oled.querySelector(':scope > .c3-rail'), oled.querySelector(':scope > .c3-motion > .c3-motion-glass')].filter(Boolean)
  const calm = () => { const before = getComputedStyle(oled, '::before'); return { opacity: before.opacity, backgroundPosition: before.backgroundPosition } }
  const drawn = movedAs(oled)
  const was = { place: new Map([...words, seek].filter(Boolean).map((el) => [el, standing(el, oled)])), box: art && boxOf(art, oled),
                slid: new Map(slid.map((el) => [el, asideOf(el, drawn)])), calm: calm() }
  for (const animation of moving) animation.cancel()
  commit()
  const run = (el, frames, more = {}) => { try { return [el.animate(frames, { ...STAGE_MOVE, ...more })] } catch { return [] } }
  moving = []
  if (art) { const to = boxOf(art, oled); if (differ(was.box, to)) moving.push(...run(art, [was.box, to])) }
  for (const el of slid) { const to = asideOf(el, drawn); if (differ(was.slid.get(el), to)) moving.push(...run(el, [was.slid.get(el), to])) }
  const now = calm()
  const panned = was.calm.backgroundPosition !== now.backgroundPosition
  // Coming back from the stage, a photograph's sky stays up while it pans back down to its
  // horizon, at the pace it went: only then is it the list's own picture again, and let go.
  if (panned && Number(now.opacity) < Number(was.calm.opacity))
    moving.push(...run(oled, [{ opacity: was.calm.opacity }, { opacity: was.calm.opacity }], { pseudoElement: '::before', ...SKY_PAN }))
  else if (was.calm.opacity !== now.opacity) moving.push(...run(oled, [{ opacity: was.calm.opacity }, { opacity: now.opacity }], { pseudoElement: '::before' }))
  if (panned) moving.push(...run(oled, [{ backgroundPosition: was.calm.backgroundPosition }, { backgroundPosition: now.backgroundPosition }], { pseudoElement: '::before', ...SKY_PAN }))
  for (const el of [...words, seek].filter(Boolean)) {
    if (!el.isConnected) continue
    const [from, to] = [was.place.get(el), standing(el, oled)]
    const by = `translate(${(from.x - to.x).toFixed(2)}px, ${(from.y - to.y).toFixed(2)}px)`
    if (el === seek) moving.push(...run(el, [{ transform: by, width: `${from.w}px` }, { transform: 'none', width: `${to.w}px` }]))
    // The words cross the corner of the cover on their way: they go faint as they set off and
    // come back as they arrive.
    else moving.push(...run(el, [{ transform: `${by} scale(${(from.type / to.type).toFixed(4)})` }, { opacity: 0, offset: 0.22 }, { opacity: 0, offset: 0.4 }, { transform: 'none' }]))
  }
}

export function hms(seconds) {
  const total = Math.floor(seconds)
  const pad = (n) => String(n).padStart(2, '0')
  return `${Math.floor(total / 3600)}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`
}
function withShuffle(mode) {
  if (mode.includes('REPEAT_ONE')) return 'SHUFFLE_REPEAT_ONE'
  if (mode.includes('REPEAT_ALL')) return 'SHUFFLE'
  return 'SHUFFLE_NOREPEAT'
}
function withoutShuffle(mode) {
  if (mode === 'SHUFFLE_REPEAT_ONE') return 'REPEAT_ONE'
  if (mode === 'SHUFFLE') return 'REPEAT_ALL'
  return 'NORMAL'
}

// Shuffle, repeat and crossfade for a room: what each is now, whether the
// speaker will take it, and the press that changes it. Now Playing's header
// and its drawer both read it.
export function useModes(zone) {
  const { actions } = useSystem()
  const tr = zone?.transport || {}
  const mode = tr.play_mode ?? 'NORMAL'
  const shuffled = mode.startsWith('SHUFFLE')
  const repeat = mode.includes('REPEAT_ONE') ? 'one' : mode.includes('REPEAT_ALL') || mode === 'SHUFFLE' ? 'all' : 'off'
  // Shuffle and Repeat go where the speaker says it takes them; before it has said, a queue.
  const canShuffle = Boolean(zone) && (typeof tr.can_shuffle === 'boolean' ? tr.can_shuffle : tr.source === 'queue')
  const canRepeat = Boolean(zone) && (typeof tr.can_shuffle === 'boolean' ? tr.can_repeat : tr.source === 'queue')
  const canCrossfade = Boolean(zone) && (typeof tr.can_crossfade === 'boolean' ? tr.can_crossfade
    : !['idle', 'tv', 'line_in', 'radio', 'service_stream', 'service_hls', 'grouped', 'unknown'].includes(tr.source))
  return {
    shuffled, repeat, crossfade: Boolean(tr.crossfade), canShuffle, canRepeat, canCrossfade,
    toggleShuffle: () => zone && actions.setPlayMode(zone.uuid, shuffled ? withoutShuffle(mode) : withShuffle(mode)),
    // Repeat goes round: off, everything, the one song, and off again.
    cycleRepeat: () => {
      if (!zone) return
      const base = repeat === 'off' ? 'REPEAT_ALL' : repeat === 'all' ? 'REPEAT_ONE' : 'NORMAL'
      actions.setPlayMode(zone.uuid, shuffled ? withShuffle(base) : base)
    },
    toggleCrossfade: () => zone && actions.setCrossfade(zone.uuid, !tr.crossfade),
  }
}

// The progress bar, which also seeks. Inert where the track refuses Seek; a live stream shows
// "Live" and a full bar while it plays.
// What the playing audio is, as small tags under the song's lines: the encoding on a filled
// one, then its bitrate (marked VBR where it is the average of one that varies) and, for a
// lossless track or where no bitrate is stated, its sample format. Only what the room's report
// states is drawn, and only while a track is loaded and playing or paused. The row is always
// there, shut while it is empty, so the tags' coming opens it in a slide and a fade.
function FormatTags({ transport, show }) {
  const { t, language } = useI18n()
  const format = show ? audioFormat(transport) : null
  const number = (value) => value.toLocaleString(language, { maximumFractionDigits: 1 })
  const rate = format?.kbps ? t(format.variable ? 'c3.audio.kbpsVariable' : 'c3.audio.kbps', { rate: number(format.kbps) }) : ''
  const sample = !format ? ''
    : format.bits && format.khz ? t('c3.audio.resolution', { bits: number(format.bits), rate: number(format.khz) })
      : format.khz ? t('c3.audio.rate', { rate: number(format.khz) }) : ''
  if (!format) return <p className="c3-np-format" aria-hidden="true" />
  return (
    <p className="c3-np-format" data-open="" role="group" aria-label={t('c3.audio.format')}>
      {format.codec && <span className="c3-format-tag" data-kind="codec">{format.codec}</span>}
      {rate && <span className="c3-format-tag">{rate}</span>}
      {sample && <span className="c3-format-tag">{sample}</span>}
    </p>
  )
}

function Seek({ zone, remaining = false, compact = false, held = null, shown: shownOnly = false }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const { elapsed, duration, live } = useElapsed(tr)
  const seekable = Boolean(duration) && !live && tr.can_seek !== false && tr.state !== 'STOPPED'
  const { drag, inputProps } = useSeekDrag(zone?.uuid, (at) => actions.seek(zone.uuid, hms(at)), elapsed)
  const shown = held ?? drag ?? elapsed
  const pct = duration ? Math.max(0, Math.min(100, (shown / duration) * 100)) : (live && tr.state === 'PLAYING' ? 100 : 0)
  return (
    <div className={cx('c3-seek', compact && 'c3-seek-compact')} data-seekable={seekable || undefined} data-playing={tr.state === 'PLAYING' || undefined}
         style={{ '--c3-pct': pct }}>
      <time className="c3-seek-time">{duration ? formatDuration(shown) : (live && isLoaded(tr) ? t('common.live') : '--:--')}</time>
      <span className="c3-seek-track">
        <span className="c3-seek-done" aria-hidden="true" />
        {!shownOnly && <input type="range" min={0} max={duration || 1} value={Math.min(shown, duration || 1)} disabled={!seekable} aria-label={t('common.seek')} data-c3-skip="" tabIndex={-1} {...inputProps} />}
      </span>
      <time className="c3-seek-time c3-seek-end">{duration ? (remaining ? `-${formatDuration(Math.max(0, duration - shown))}` : formatDuration(duration)) : '--:--'}</time>
    </div>
  )
}

// Every room of the group at its own level, and the group's above them.
export function Volumes({ zone, group, zones }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  if (!zone) return null
  const members = (group?.members || [zone.uuid]).map((u) => zones[u]).filter(Boolean)
  const glyph = (level, muted) => (muted ? <G.Muted size={24} /> : level < 40 ? <G.VolumeLow size={24} /> : <G.Volume size={24} />)
  return (
    <div className="c3-mixer">
      {members.length > 1 && (
        <div className="c3-lens-row c3-mixer-row c3-mixer-group">
          <IconBtn label={zone.group_muted ? t('common.unmute') : t('common.mute')} selected={zone.group_muted}
                   onClick={() => actions.setMute(zone.uuid, !zone.group_muted, true)}>{glyph(zone.group_volume ?? 0, zone.group_muted)}</IconBtn>
          <span className="c3-mixer-name">{t('c3.mixerGroup')}</span>
          <Bar wheelStep={2} value={zone.group_volume ?? 0} label={t('desk.transport.groupVolume')} onCommit={(level) => actions.setGroupVolume(zone.uuid, level)} />
        </div>
      )}
      {members.map((m) => (
        <div key={m.uuid} className="c3-lens-row c3-mixer-row" data-offline={m.online === false || undefined}>
          <IconBtn label={m.muted ? t('common.unmute') : t('common.mute')} selected={m.muted}
                   onClick={() => actions.setMute(m.uuid, !m.muted)}>{glyph(m.volume ?? 0, m.muted)}</IconBtn>
          <span className="c3-mixer-name">{m.name}</span>
          <Bar wheelStep={2} value={m.volume ?? 0} label={m.name} onCommit={(level) => actions.setVolume(m.uuid, level)} />
        </div>
      ))}
    </div>
  )
}

// A service's rating glyph sits small in the middle of a larger image (AccuRadio's star is 16px
// of a 40x32 PNG). Where the glyph's ink lies is read once per image, and the stencil is scaled
// so that ink fills the button. The image's own opacity is kept: a service may tell selected
// from not by it alone.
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
  const style = { '--c3-rating-icon': `url("${url}")` }
  if (box) {
    const k = size / Math.max(box.iw, box.ih)
    style['--c3-rating-size'] = `${box.w * k}px ${box.h * k}px`
    style['--c3-rating-pos'] = `${size / 2 - (box.x0 + box.iw / 2) * k}px ${size / 2 - (box.y0 + box.ih / 2) * k}px`
  }
  return <span className="c3-rating-img" aria-hidden="true" style={style} />
}

/** Every room's volume, on a page of its own: a row to a room, the group's first. One room: the
 *  wheel turns its volume straight away. Several: the wheel goes from room to room, its key
 *  takes hold of the one it is on to turn it up or down, and the key again (or Back) lets go.
 *  On this page the case's own keys are the row's too: the volume keys move it, and Mute mutes
 *  that room alone (index.jsx). */
export function VolumesWindow({ zone, group, zones, onClose }) {
  const { t } = useI18n()
  return (
    <Window kind="panel" title={t('c3.volume')} onClose={onClose} className="c3-volumes">
      <WindowBar title={t('c3.volume')} sub={groupTitle(group, zones, t)} />
      <div className="c3-window-body c3-lens" data-c3-wheel={(group?.members?.length || 1) > 1 ? undefined : 'adjust'}><Volumes zone={zone} group={group} zones={zones} /></div>
    </Window>
  )
}

// The Now Playing screen for the room in hand.
// The station a song comes from, for the line under the service's name; nothing where the page
// already says it. A station is told by what the room was set to play (its media URI), whichever
// service it is from: a station that hands over a song at a time reads as a service's track by
// its source, with the station only there.
const STATION_SOURCES = ['radio', 'service_radio', 'service_stream', 'service_hls']
const STATION_MEDIA = /^(x-sonosapi-radio|x-sonosapi-stream|x-sonosapi-hls|x-rincon-mp3radio|aac|hls-radio):/
function stationOf(tr, said) {
  const station = STATION_SOURCES.includes(tr.source) || STATION_MEDIA.test(tr.media_uri || '')
  const name = station ? (tr.container_title || '').trim() : ''
  return name && !said.some((word) => (word || '').trim().toLowerCase() === name.toLowerCase()) ? name : ''
}

export function PlayerProgram({ zone: room, group, zones, queue, onMessage, onGroup, onInfo, onClock, onMusic, onStopAlarm, onRoomSettings, ringing = false, sleeping = '', serviceLogo = null, arriveStaged = false, onArrived = null, picked = null, onPickedDone = null }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  // A song just chosen in the queue is shown at once: until the room says it is on that song
  // (or has had long enough to), the page reads the room as already playing it from its start.
  const ahead = picked && room?.transport && Number(room.transport.track_number) !== picked.n ? picked : null
  useEffect(() => {
    if (!picked) return undefined
    if (!ahead) { onPickedDone?.(); return undefined }
    const timer = setTimeout(() => onPickedDone?.(), 4000)
    return () => clearTimeout(timer)
  }, [picked, Boolean(ahead)]) // eslint-disable-line react-hooks/exhaustive-deps
  const zone = useMemo(() => (ahead ? { ...room, transport: { ...room.transport,
    title: ahead.item.title || '', artist: ahead.item.artist || '', album: ahead.item.album || '',
    album_art_uri: '', provider_art_uri: ahead.item.art || '', track_number: ahead.n, track_uri: ahead.item.uri || room.transport.track_uri,
    track_duration: ahead.item.duration || room.transport.track_duration, rel_time: '0:00:00', position_age: 0, position_exact: true, received_at: ahead.at,
    explicit: null, rating: 0, item_id: '',
    next_title: '', next_artist: '' } } : room), [room, ahead])
  const tr = zone?.transport || {}
  const { provider, refresh } = useProviderMetadata(zone)
  const lines = nowLines(tr, provider, t)
  const loaded = isLoaded(tr)
  const playing = tr.state === 'PLAYING' || tr.state === 'TRANSITIONING'
  const art = zone && tr.source !== 'tv' ? nowPlayingArt(zone.host, tr, { best: true, zone: zone.uuid }) : ''
  const nextTrack = isConnectSession(tr) ? (tr.next_title ? { title: tr.next_title, artist: tr.next_artist } : null)
    : tr.source === 'queue' ? queue.items[(tr.track_number || 0)] : null
  // The song before this one in the queue, where there is one: shown beside the list, not when
  // the picture has the screen to itself.
  const prevTrack = !isConnectSession(tr) && tr.source === 'queue' && tr.track_number > 1 ? queue.items[tr.track_number - 2] || null : null
  const modes = useModes(zone)
  // Whether the place in the song can be set: as the bar at the left decides it.
  const span = useElapsed(tr)
  const canSeek = Boolean(span.duration) && !span.live && tr.can_seek !== false && tr.state !== 'STOPPED'
  const [mixer, setMixer] = useState(false)
  // The words of the song, on a page of their own; offered wherever there is a song to look up.
  const [words, setWords] = useState(false)
  const hasLyrics = Boolean(lyricsSong(tr))

  // A soundbar playing the television has two settings of its own here.
  const tv = tr.source === 'tv'
  const [tvEq, setTvEq] = useState(null)
  useEffect(() => {
    setTvEq(null)
    if (!tv || !zone) return undefined
    let live = true
    api.roomSettings(zone.uuid).then((r) => { if (live) setTvEq(r?.eq || {}) }).catch(() => {})
    return () => { live = false }
  }, [tv, zone?.uuid])
  const tvKey = async (key) => {
    const on = tvEq?.[key] === 1 ? 0 : 1
    setTvEq((prev) => ({ ...prev, [key]: on }))
    try { const r = await api.setRoomSettings(zone.uuid, { eq: { [key]: on } }); setTvEq(r?.eq || {}) } catch { /* the notice carries it */ }
    onMessage?.(key === 'NightMode' ? t(on ? 'c3.np.nightOn' : 'c3.np.nightOff') : t('c3.np.speech', { state: t(on ? 'win.alarm.on' : 'win.alarm.off') }))
  }

  // Ratings: the service's own buttons from its presentation map.
  const serviceRatings = (provider?.ratings || []).filter((b) => b.icon)
  const ratedItem = tr.item_id || (() => {
    const m = /^x-sonos-http:([^?]+?)(?:\.[a-z0-9]+)?\?/i.exec(tr.track_uri || '')
    try { return m ? decodeURIComponent(m[1]) : '' } catch { return '' }
  })()
  const rateById = async (button) => {
    // A lit button the service gives no way back from does nothing (see rating_is_inert in
    // backend/main.py: AccuRadio's loved star).
    if (button.inert) return
    const item = provider?.item_id || ratedItem
    if (!item) return
    const result = await actions.rateItemById(zone.uuid, tr.service_id, item, button.id)
    if (result?.ok) { onMessage?.(result.message || button.message || ''); refresh() }
    return result?.ok
  }
  const { ratings: shownRatings, press: pressRating } = useOptimisticRatings(serviceRatings, `${zone?.uuid}|${tr.track_uri || ''}`)
  // Room is made for the buttons in a slide, and they then fade in (lib/ratingsSlot.js).
  const ratingSlot = useRatingsSlot(serviceRatings, !provider && Boolean(tr.service_id))

  // The rows that rate the song stay through the change from one song to the next of the same
  // service: its buttons go for a moment while the new song's are asked for, and rows taken out
  // of the list and put back made it jump. They are those last seen until the new ones come.
  // The service's logo beside its name; one that will not load is left out.
  const [badFor, setBadFor] = useState('')
  const keptRatings = useRef({ service: '', buttons: [] })
  if (loaded && ratingSlot.shown) keptRatings.current = { service: `${zone?.uuid}|${tr.service_id || ''}`, buttons: shownRatings.slice(0, 2) }
  const ratingRows = loaded && keptRatings.current.service === `${zone?.uuid}|${tr.service_id || ''}` && tr.service_id ? keptRatings.current.buttons : []
  // A room can hold a source and still have nothing to say about it (a Spotify Connect address
  // kept after the session ended): it then reads as a room with no music.
  const shown = loaded && lines.length > 0

  // The stage. There is one only while there is something to show on it, and never while an
  // alarm sounds: the row that stops the alarm stays in reach.
  const boxRef = useRef(null)
  const canStage = Boolean(zone) && shown && !ringing
  // Come to from something just set playing that only plays (a station chosen in Music), or
  // from a playing room chosen at Home, whose list has already been seen sliding away
  // (arriveStaged): the list is put away from the first, or as soon as there is something to
  // show, unless the controller is used before then.
  const [put, setPut] = useState(() => Boolean(arriveStaged) && canStage)
  const arriving = useRef(Boolean(arriveStaged) && !canStage)
  // Arrived with the list already away: the words and the bar come in, where the cover is
  // there from the first (it has just been seen growing into its place).
  const [cameIn, setCameIn] = useState(() => Boolean(arriveStaged) && canStage)
  useEffect(() => { if (!cameIn) return undefined; const timer = setTimeout(() => setCameIn(false), 700); return () => clearTimeout(timer) }, [cameIn])
  const staged = put && canStage
  // Whether the stage was come to from the list, which Back then returns to. Arrived at with
  // the list already away, Back leaves the page for the screen before it.
  const fromList = useRef(false)
  const turnTo = (away, arrival = false) => {
    if (away === staged || (away && !canStage)) return
    if (away) { letGo(); fromList.current = !arrival }
    moveStage(boxRef.current, () => flushSync(() => setPut(away)))
  }
  const turnRef = useRef(turnTo)
  turnRef.current = turnTo
  useEffect(() => { if (arriveStaged) onArrived?.() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!canStage) { setPut(false); return }
    if (arriving.current) { arriving.current = false; turnRef.current(true, true) }
  }, [canStage])
  useEffect(() => {
    if (!arriving.current) return undefined
    const drop = () => { arriving.current = false }
    const timer = setTimeout(drop, ARRIVE_WAIT_MS)
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart']
    events.forEach((name) => document.addEventListener(name, drop, { passive: true, capture: true }))
    window.addEventListener('sonora:c3turn', drop)
    return () => {
      clearTimeout(timer)
      events.forEach((name) => document.removeEventListener(name, drop, { capture: true }))
      window.removeEventListener('sonora:c3turn', drop)
    }
  }, [])
  // The screen is told (the arc and the picture behind the page go by it), and so is the wheel.
  useLayoutEffect(() => {
    const box = boxRef.current
    const oled = box?.closest('.c3-oled')
    if (!oled) return undefined
    oled.toggleAttribute('data-stage', staged)
    setVeil(box, staged ? () => turnRef.current(false) : null)
    return () => { oled.removeAttribute('data-stage'); setVeil(null) }
  }, [staged])
  useBack(() => turnTo(false), staged && fromList.current)
  // Left alone with its list out, the page puts the list away. Anything done on the controller
  // starts the wait again, and it is not put away from under a window, a slider the wheel holds,
  // or a screen gone dark.
  useEffect(() => {
    if (!canStage || staged) return undefined
    const oled = boxRef.current?.closest('.c3-oled')
    let timer = 0
    const wait = () => { clearTimeout(timer); timer = setTimeout(due, STAGE_AFTER_MS) }
    const due = () => {
      if (!oled?.isConnected || oled.matches('[data-dark], [data-rest]') || oled.querySelector(':scope > .c3-oled-layer')?.childElementCount || oled.querySelector('[data-c3-held]')) { wait(); return }
      turnRef.current(true)
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart']
    events.forEach((name) => document.addEventListener(name, wait, { passive: true, capture: true }))
    window.addEventListener('sonora:c3turn', wait)
    oled?.addEventListener('pointermove', wait, { passive: true })
    wait()
    return () => {
      clearTimeout(timer)
      events.forEach((name) => document.removeEventListener(name, wait, { capture: true }))
      window.removeEventListener('sonora:c3turn', wait)
      oled?.removeEventListener('pointermove', wait)
    }
  }, [canStage, staged])

  if (!zone) return <div className="c3-np"><p className="c3-announce">{t('desk.browse.selectRoom')}</p></div>
  const values = shown ? lines.map(([, value]) => value) : [t('desk.now.noMusic')]
  const logo = tr.service_id != null ? serviceLogo?.(tr.service_id, zone.uuid) || '' : ''
  const source = tr.service_name || (tr.source ? t(`source.${tr.source}`) : '')
  // A Spotify Connect session's queue is Spotify's, and the speaker counts it as one song.
  const place = shown && tr.source === 'queue' && !isConnectSession(tr) && tr.track_number > 0 && tr.queue_length > 0 ? `${tr.track_number} / ${tr.queue_length}` : ''
  const station = shown ? stationOf(tr, [source, ...values]) : ''
  const members = group?.members?.length || 1
  const level = (members > 1 ? zone.group_volume : zone.volume) ?? 0
  const onOff = (on) => t(on ? 'win.alarm.on' : 'win.alarm.off')
  const repeatText = modes.repeat === 'one' ? t('scenes.mode.REPEAT_ONE') : modes.repeat === 'all' ? t('desk.transport.repeatAll') : t('win.alarm.off')
  const row = (key, glyph, title, trail, onClick, more = {}) => (
    <button key={key} type="button" className="c3-lens-row c3-np-row" onClick={onClick} {...more}>
      <span className="c3-row-lead" aria-hidden="true">{glyph}</span>
      <span className="c3-row-text"><span className="c3-row-title">{title}</span></span>
      {trail != null && trail !== '' && <span className="c3-row-trail">{trail}</span>}
    </button>
  )
  return (
    <div className="c3-np" ref={boxRef} data-playing={playing || undefined}>
      {/* A tap on the stage brings the list back; with the list out, a tap on the cover puts it
          away. The rating buttons keep their own taps. */}
      <section className="c3-np-stage" data-big={staged ? '' : undefined} data-can-stage={canStage || undefined} data-came-in={cameIn && staged ? '' : undefined}
               onClick={(event) => {
                 if (event.target.closest('.c3-np-rating')) return
                 if (staged) turnTo(false)
                 else if (event.target.closest('.c3-np-art')) turnTo(true)
               }}>
        <div className="c3-np-art">
          {tv ? <span className="c3-np-tv"><G.Tv size={84} /></span>
            : <span className="c3-art"><Art src={art} size={300} fallback="note" brokenFallback="note" fade /></span>}
        </div>
        {/* The song's lines, where it comes from, its rating buttons, and what plays next: under
            the cover in that order with the bar among them, or in a column beside the cover. */}
        <div className="c3-np-meta">
          {/* a line too long for its place scrolls, one at a time (lib/marquee.jsx); on the
              stage the first line has room to run on to a second instead */}
          {/* A line sliding when the page changes shape starts again from rest: its slide was
              measured for the size of text it had, and at the other size it ran over itself. */}
          <MarqueeProvider enabled style="sonora">
            <div className="c3-np-lines">
              {values.slice(0, 3).map((value, i) => <p key={i} className="c3-np-line" data-n={i}>{staged && i === 0 ? value : <MarqueeText key={staged ? 'big' : 'list'}>{value}</MarqueeText>}</p>)}
              <FormatTags transport={tr} show={loaded && !tv && (playing || tr.state === 'PAUSED_PLAYBACK')} />
            </div>
          </MarqueeProvider>
          <div className="c3-np-foot">
            <span className="c3-np-source">{playing ? <Bars /> : null}{logo && badFor !== logo ? <img className="c3-svc-badge" src={logo} alt="" onError={() => setBadFor(logo)} /> : null}<span className="c3-np-source-words"><span>{[source, place].filter(Boolean).join('  ·  ')}</span>{station && <span className="c3-np-station">{station}</span>}</span></span>
            {/* Always there, and shut while there are no buttons, so their coming is a fade. A
                tap or click on one rates the song, as its row on the lens does; the wheel and the
                keys keep to the rows, so these are left out of their stops. */}
            <span className="c3-np-ratings" data-shown={(loaded && ratingSlot.shown) || undefined} data-open={(loaded && ratingSlot.open) || undefined}>
              {(ratingSlot.shown ? shownRatings : ratingSlot.buttons).slice(0, 2).map((button) => (
                <button key={button.id} type="button" className="c3-np-rating" title={button.label || ''} aria-label={button.label || ''}
                        tabIndex={-1} data-c3-skip disabled={!ratingSlot.shown || Boolean(button.inert)}
                        onClick={() => pressRating(button, rateById)}><RatingGlyph icon={button.icon} size={22} /></button>
              ))}
            </span>
          </div>
          {((prevTrack && !staged) || nextTrack) && (
            <div className="c3-np-next">
              {prevTrack && !staged && <p><span>{t('common.previous')}:</span>{[prevTrack.title, prevTrack.artist].filter(Boolean).join(' · ')}</p>}
              {nextTrack && <p><span>{t('desk.now.next')}:</span>{[nextTrack.title, nextTrack.artist].filter(Boolean).join(' · ')}</p>}
            </div>
          )}
        </div>
        <Seek zone={zone} remaining />
      </section>
      {/* The list. Put away it is still the list, out of sight and out of reach: the wheel keeps
          its place in it (focus.js). */}
      <div className="c3-np-list" inert={staged || undefined}>
      {ringing && row('stop', <G.Alarm size={22} />, t('c3.alarm.stop'), '', onStopAlarm, { 'data-autofocus': '' })}
      {/* The first two rows: the stage, which the list opens on wherever there is something to
          show there, and the Music menu for this room. */}
      {row('now', <G.NowPlaying size={22} />, t('desk.now.title'), '', () => turnTo(true), { disabled: !canStage, 'data-autofocus': canStage ? '' : undefined })}
      {row('music', <G.Note size={22} />, t('desk.browse.music'), '', onMusic, { 'data-autofocus': !canStage && !ringing ? '' : undefined })}
      {/* The place in the song is shown at the left and set from here: a press takes hold of it,
          the wheel then moves it on or back (the song goes there when the wheel stops), and
          another press or Back lets go. Where the song cannot be moved about in, the row is dim
          and the wheel goes on from it. */}
      {shown && row('seek', <G.Seek size={22} />, t('common.seek'), '‹ ›', () => ok(), { disabled: !canSeek, 'data-c3-range': '.c3-np .c3-seek input' })}
      {/* The service's own ratings, shown at the left as they stand and pressed from here. */}
      {ratingRows.map((button) => row(`rate-${ratingRows.indexOf(button)}`, <RatingGlyph icon={button.icon} size={22} />, button.label || '', '', () => pressRating(button, rateById), { disabled: Boolean(button.inert) }))}
      {hasLyrics && row('lyrics', <G.Lyrics size={22} />, t('lyrics.show'), '', () => setWords(true))}
      {/* "This browser" groups with no room. The queue is the first row of the Music menu. */}
      {!zone.local && row('rooms', <G.Rooms size={22} />, t('desk.grouping.title'), members > 1 ? String(members) : '', () => onGroup(group))}
      {row('volume', zone.muted || zone.group_muted ? <G.Muted size={22} /> : <G.Volume size={22} />, t('c3.volume'), String(Math.round(level)), () => setMixer(true))}
      {tv && row('night', <G.Moon size={22} />, t('desk.room.nightSound'), tvEq && 'NightMode' in tvEq ? onOff(tvEq.NightMode === 1) : '', () => tvKey('NightMode'), { disabled: !tvEq || !('NightMode' in tvEq), 'aria-pressed': tvEq?.NightMode === 1 })}
      {tv && row('speech', <G.Speech size={22} />, t('desk.room.speech'), tvEq && 'DialogLevel' in tvEq ? onOff(tvEq.DialogLevel === 1) : '', () => tvKey('DialogLevel'), { disabled: !tvEq || !('DialogLevel' in tvEq), 'aria-pressed': tvEq?.DialogLevel === 1 })}
      {!tv && row('shuffle', <G.Shuffle size={22} />, t('common.shuffle'), onOff(modes.shuffled), modes.toggleShuffle, { disabled: !modes.canShuffle, 'aria-pressed': Boolean(modes.shuffled) })}
      {!tv && row('repeat', <G.Repeat size={22} />, t('common.repeat'), repeatText, modes.cycleRepeat, { disabled: !modes.canRepeat, 'aria-pressed': modes.repeat !== 'off' })}
      {!tv && row('crossfade', <G.Crossfade size={22} />, t('desk.transport.crossfade'), onOff(modes.crossfade), modes.toggleCrossfade, { disabled: !modes.canCrossfade, 'aria-pressed': Boolean(modes.crossfade) })}
      {row('sleep', <G.Moon size={22} />, t('desk.browse.alarmsTimers'), sleeping, onClock, { 'data-on': sleeping ? '' : undefined })}
      {row('info', <G.Info size={22} />, t('desk.now.infoOptions'), '', onInfo, { disabled: !loaded })}
      {!zone.local && row('room', <G.Settings size={22} />, t('desk.prefs.roomSettings'), '', onRoomSettings)}
      </div>
      {mixer && <VolumesWindow zone={zone} group={group} zones={zones} onClose={() => setMixer(false)} />}
      {words && <LyricsWindow zone={zone} queue={queue} serviceLogo={serviceLogo} onClose={() => setWords(false)} />}
    </div>
  )
}

/** What the room in hand plays, across the whole screen as on the stage: what a controller at
 *  rest in its cradle keeps on its screen while music plays, where it would otherwise keep the
 *  time. Nothing on it answers: a touch or a key wakes the controller (index.jsx). */
export function RestStage({ zone, serviceLogo = null }) {
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const { provider } = useProviderMetadata(zone)
  const lines = nowLines(tr, provider, t)
  const [badFor, setBadFor] = useState('')
  if (!zone) return null
  const tv = tr.source === 'tv'
  const art = tv ? '' : nowPlayingArt(zone.host, tr, { best: true, zone: zone.uuid })
  const logo = tr.service_id != null ? serviceLogo?.(tr.service_id, zone.uuid) || '' : ''
  const source = tr.service_name || (tr.source ? t(`source.${tr.source}`) : '')
  const station = stationOf(tr, [source, ...lines.map(([, value]) => value)])
  return (
    <section className="c3-np-stage" data-big="" data-still="">
      <div className="c3-np-art">
        {tv ? <span className="c3-np-tv"><G.Tv size={84} /></span>
          : <span className="c3-art"><Art src={art} size={300} fallback="note" brokenFallback="note" fade /></span>}
      </div>
      <div className="c3-np-meta">
        <div className="c3-np-lines">
          {lines.slice(0, 3).map(([, value], i) => <p key={i} className="c3-np-line" data-n={i}>{value}</p>)}
          <FormatTags transport={tr} show={!tv} />
        </div>
        <div className="c3-np-foot">
          <span className="c3-np-source"><Bars />{logo && badFor !== logo ? <img className="c3-svc-badge" src={logo} alt="" onError={() => setBadFor(logo)} /> : null}<span className="c3-np-source-words"><span>{source}</span>{station && <span className="c3-np-station">{station}</span>}</span></span>
        </div>
      </div>
      <Seek zone={zone} remaining shown />
    </section>
  )
}
