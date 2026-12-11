import React, { useEffect, useRef, useState } from 'react'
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
import * as G from './glyphs.jsx'
import { IconBtn, Bar, cx } from './kit.jsx'
import { isLoaded, nowLines, useProviderMetadata, groupTitle, nextTransport, togglePlay, canAct, canNext, canPrevious } from './house.js'

// Now Playing: what the room in hand plays. The cover at the left, turned a
// little, with its reflection under it; beside it the song's lines, each a
// name in sky blue over what it names; under them the service's own rating
// buttons, and what plays next. A touch on the lines brings down the place in
// the song and the play modes. Along the foot of the body, the transport.

function hms(seconds) {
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
function useModes(zone) {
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
    // Repeat is on or off: the controller has no repeat of one song, and one set elsewhere
    // reads here as on and is turned off by a touch.
    cycleRepeat: () => {
      if (!zone) return
      const base = repeat === 'off' ? 'REPEAT_ALL' : 'NORMAL'
      actions.setPlayMode(zone.uuid, shuffled ? withShuffle(base) : base)
    },
    toggleCrossfade: () => zone && actions.setCrossfade(zone.uuid, !tr.crossfade),
  }
}

// The progress bar, which also seeks. Inert where the track refuses Seek; a live stream shows
// "Live" and a full bar while it plays.
function Seek({ zone, remaining = false, compact = false, held = null }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const { elapsed, duration, live } = useElapsed(tr)
  const seekable = Boolean(duration) && !live && tr.can_seek !== false && tr.state !== 'STOPPED'
  const { drag, inputProps } = useSeekDrag(zone?.uuid, (at) => actions.seek(zone.uuid, hms(at)), elapsed)
  const shown = held ?? drag ?? elapsed
  const pct = duration ? Math.max(0, Math.min(100, (shown / duration) * 100)) : (live && tr.state === 'PLAYING' ? 100 : 0)
  return (
    <div className={cx('cr-seek', compact && 'cr-seek-compact')} data-seekable={seekable || undefined} data-playing={tr.state === 'PLAYING' || undefined}
         style={{ '--cr-pct': pct }}>
      <time className="cr-seek-time">{duration ? formatDuration(shown) : (live && isLoaded(tr) ? t('common.live') : '--:--')}</time>
      <span className="cr-seek-track">
        <span className="cr-seek-done" aria-hidden="true" />
        <input type="range" min={0} max={duration || 1} value={Math.min(shown, duration || 1)} disabled={!seekable} aria-label={t('common.seek')} {...inputProps} />
      </span>
      <time className="cr-seek-time cr-seek-end">{duration ? (remaining ? `-${formatDuration(Math.max(0, duration - shown))}` : formatDuration(duration)) : '--:--'}</time>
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
    <div className="cr-mixer">
      {members.length > 1 && (
        <div className="cr-mixer-row cr-mixer-group">
          <IconBtn label={zone.group_muted ? t('common.unmute') : t('common.mute')} selected={zone.group_muted}
                   onClick={() => actions.setMute(zone.uuid, !zone.group_muted, true)}>{glyph(zone.group_volume ?? 0, zone.group_muted)}</IconBtn>
          <span className="cr-mixer-name">{t('cr.mixerGroup')}</span>
          <Bar wheelStep={2} value={zone.group_volume ?? 0} label={t('desk.transport.groupVolume')} onCommit={(level) => actions.setGroupVolume(zone.uuid, level)} />
        </div>
      )}
      {members.map((m) => (
        <div key={m.uuid} className="cr-mixer-row" data-offline={m.online === false || undefined}>
          <IconBtn label={m.muted ? t('common.unmute') : t('common.mute')} selected={m.muted}
                   onClick={() => actions.setMute(m.uuid, !m.muted)}>{glyph(m.volume ?? 0, m.muted)}</IconBtn>
          <span className="cr-mixer-name">{m.name}</span>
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
  const style = { '--cr-rating-icon': `url("${url}")` }
  if (box) {
    const k = size / Math.max(box.iw, box.ih)
    style['--cr-rating-size'] = `${box.w * k}px ${box.h * k}px`
    style['--cr-rating-pos'] = `${size / 2 - (box.x0 + box.iw / 2) * k}px ${size / 2 - (box.y0 + box.ih / 2) * k}px`
  }
  return <span className="cr-rating-img" aria-hidden="true" style={style} />
}

// The Now Playing screen for the room in hand.
// The transport bar's marks, solid white and 23 tall: a bar and two arrowheads for a skip, an
// arrowhead for play, two bars for pause, a square for stop.
function SkipMark({ back = false }) {
  return (
    <svg viewBox="0 0 38 23" width="38" height="23" fill="currentColor" aria-hidden="true" style={back ? undefined : { transform: 'scaleX(-1)' }}>
      <rect x="0" y="0" width="4" height="23" /><path d="M21 0v23L4.5 11.5zM38 0v23L21.5 11.5z" />
    </svg>
  )
}
function PlayMark({ what }) {
  if (what === 'pause') return <svg viewBox="0 0 15 23" width="15" height="23" fill="currentColor" aria-hidden="true"><rect x="0" y="0" width="5" height="23" /><rect x="10" y="0" width="5" height="23" /></svg>
  if (what === 'stop') return <svg viewBox="0 0 19 19" width="19" height="19" fill="currentColor" aria-hidden="true"><rect x="0" y="0" width="19" height="19" /></svg>
  return <svg viewBox="0 0 17 23" width="17" height="23" fill="currentColor" aria-hidden="true"><path d="M0 0v23l17-11.5z" /></svg>
}

export function PlayerProgram({ zone, group, zones, queue, onMessage }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const { provider, refresh } = useProviderMetadata(zone)
  const lines = nowLines(tr, provider, t)
  const loaded = isLoaded(tr)
  const playing = tr.state === 'PLAYING' || tr.state === 'TRANSITIONING'
  const art = zone && tr.source !== 'tv' ? nowPlayingArt(zone.host, tr, { best: true, zone: zone.uuid }) : ''
  const nextTrack = isConnectSession(tr) ? (tr.next_title ? { title: tr.next_title, artist: tr.next_artist } : null)
    : tr.source === 'queue' ? queue.items[(tr.track_number || 0)] : null
  const modes = useModes(zone)
  const [drawer, setDrawer] = useState(false)
  const [big, setBig] = useState(false)
  useEffect(() => { setBig(false) }, [tr.track_uri])

  // A skip key held: the place in the song comes down over the song's lines, and the song
  // runs forward or back under the finger, faster the longer it is held. Let go, it plays
  // from there. A touch that is not held skips, as ever.
  const { elapsed, duration, live } = useElapsed(tr)
  const seekable = Boolean(duration) && !live && tr.can_seek !== false && tr.state !== 'STOPPED'
  const now = useRef({})
  now.current = { elapsed, duration, seekable, drawer }
  const hold = useRef({ dir: 0 })
  const [scan, setScan] = useState(null)
  useEffect(() => () => { clearTimeout(hold.current.wait); clearInterval(hold.current.run); clearTimeout(hold.current.shut) }, [])
  const holdStart = (dir) => (event) => {
    if (event.button || !zone) return
    const h = hold.current
    clearTimeout(h.wait); clearInterval(h.run); clearTimeout(h.shut)
    h.dir = dir; h.held = false; h.at = null
    h.wait = setTimeout(() => {
      h.held = true
      if (!now.current.seekable) { onMessage?.(t(dir > 0 ? 'cr.np.noForward' : 'cr.np.noBack')); return }
      h.wasOpen = now.current.drawer
      setDrawer(true)
      let at = now.current.elapsed
      let step = 2
      let sent = 0
      h.at = at
      setScan(at)
      h.run = setInterval(() => {
        at = Math.max(0, Math.min(now.current.duration - 1, at + dir * step))
        step = Math.min(12, step + 0.5)
        h.at = at
        setScan(at)
        if (Date.now() - sent > 900) { sent = Date.now(); actions.seek(zone.uuid, hms(at)) }
      }, 200)
    }, 550)
  }
  const holdEnd = (dir, touch) => () => {
    const h = hold.current
    if (h.dir !== dir) return
    clearTimeout(h.wait); clearInterval(h.run)
    h.dir = 0
    if (!h.held) { if (touch) touch(); return }
    if (h.at == null) return
    actions.seek(zone.uuid, hms(h.at))
    h.shut = setTimeout(() => { setScan(null); if (!h.wasOpen) setDrawer(false) }, 1800)
  }
  const skipKey = (dir, go) => ({
    onPointerDown: holdStart(dir), onPointerUp: holdEnd(dir, go), onPointerLeave: holdEnd(dir, null), onPointerCancel: holdEnd(dir, null),
    // A key of the keyboard presses with no pointer: it skips.
    onClick: (event) => { if (event.detail === 0) go() },
  })

  // A soundbar playing the television takes two keys of its own where the transport stands.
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
    onMessage?.(key === 'NightMode' ? t(on ? 'cr.np.nightOn' : 'cr.np.nightOff') : t('cr.np.speech', { state: t(on ? 'cr.on' : 'cr.off') }))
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

  if (!zone) return <div className="cr-player-none"><p className="cr-title">{t('desk.browse.selectRoom')}</p></div>
  // A room can hold a source and still have nothing to say about it (a Spotify Connect address
  // kept after the session ended): it then reads as a room with no music.
  const shown = loaded && lines.length > 0
  const [title, ...rest] = shown ? lines : [[t('desk.now.noMusic'), t('desk.now.noMusic')]]
  const source = tr.service_name || (tr.source ? t(`source.${tr.source}`) : '')
  const what = nextTransport(tr)
  // The song's lines, as the screen pairs them: a name in bold sky blue over what it names.
  // Three fit beside the cover; the audio's format takes the place under them when there is room.
  // A song of the room's own queue carries its place in it after the label, the way the
  // controller wrote it (WSTKSTR_TrackCountFormat, "Song [%1$d/%2$d]"); the word is each
  // language's own, so it is put together here rather than written out again per language.
  // Not for a Spotify Connect session, whose queue is Spotify's and which the speaker counts as one song.
  const place = shown && tr.source === 'queue' && !isConnectSession(tr) && tr.track_number > 0 && tr.queue_length > 0
    ? ` [${tr.track_number}/${tr.queue_length}]` : ''
  const pairs = (shown ? lines : [[t('desk.now.noMusic'), '']]).slice(0, 3)
    .map(([label, value], i) => (i === 0 && place ? [label + place, value] : [label, value]))
  const caption = shown ? [title[1], (rest.find(([, value]) => value) || [])[1]].filter(Boolean).join(' - ') : ''
  return (
    <div className="cr-np" data-playing={playing || undefined}>
      <header className="cr-header">
        <h1>{t('desk.now.title')}</h1>
        {/* The play modes and the place in the song come down over the song's lines. */}
        {loaded && (
          <button type="button" className="cr-np-modes" aria-expanded={drawer} aria-label={t('cr.playModes')} title={t('cr.playModes')} onClick={() => setDrawer((v) => !v)}>
            <svg viewBox="0 0 14 8" width="14" height="8" aria-hidden="true"><defs><linearGradient id="cr-modes-arrow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f3f3f3" /><stop offset="1" stopColor="#a3a2a2" /></linearGradient></defs><path d="M0 0h14L7 8z" fill="url(#cr-modes-arrow)" /></svg>
          </button>
        )}
      </header>
      <div className="cr-np-body">
        <button type="button" className="cr-np-art" onClick={() => loaded && setBig(true)} aria-label={t('desk.now.title')}>
          {tr.source === 'tv' ? <span className="cr-np-tv"><G.Tv size={96} /></span>
            : <>
                <span className="cr-art"><Art src={art} size={260} fallback="note" brokenFallback="note" fade /></span>
                {/* The cover's reflection in the glass under it. */}
                <span className="cr-art cr-np-reflect" aria-hidden="true"><Art src={art} size={260} fallback="note" brokenFallback="note" /></span>
              </>}
        </button>
        {/* a line too long for its place scrolls, one at a time (lib/marquee.jsx) */}
        <MarqueeProvider enabled style="sonora">
          <dl className="cr-np-md" onClick={() => loaded && setDrawer((v) => !v)}>
            {pairs.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd><MarqueeText>{value}</MarqueeText></dd>
              </div>
            ))}
          </dl>
          {/* Always there, and shut while there are no buttons, so their coming is a fade. */}
          <div className="cr-np-ratings" data-shown={(loaded && ratingSlot.shown) || undefined}>
            {(ratingSlot.shown ? shownRatings : ratingSlot.buttons).slice(0, 2).map((button) => (
              <button key={button.id} type="button" className="cr-np-rating" aria-disabled={button.inert || undefined} onClick={() => pressRating(button, rateById)}
                      aria-label={button.inert ? t('rating.cannotUndo', { service: tr.service_name || '' }) : (button.label || '')} title={button.label || ''}>
                <RatingGlyph icon={button.icon} size={34} />
              </button>
            ))}
          </div>
          <div className="cr-np-next">
            <p className="cr-np-next-label">{nextTrack ? t('desk.now.next') : source}</p>
            <p className="cr-np-next-text"><MarqueeText>{nextTrack ? [nextTrack.title, nextTrack.artist].filter(Boolean).join(' - ') : (shown ? groupTitle(group, zones, t) : '')}</MarqueeText></p>
          </div>
        </MarqueeProvider>
        {drawer && loaded && (
          <div className="cr-np-drawer">
            <Seek zone={zone} held={scan} />
            <div className="cr-np-drawer-modes">
              <button type="button" disabled={!modes.canRepeat} aria-pressed={modes.repeat !== 'off'} onClick={modes.cycleRepeat}>
                <span>{t('common.repeat')}</span>
                <G.Repeat size={30} />
              </button>
              <button type="button" disabled={!modes.canCrossfade} aria-pressed={Boolean(modes.crossfade)} onClick={modes.toggleCrossfade}>
                <span>{t('desk.transport.crossfade')}</span><G.Crossfade size={30} />
              </button>
              <button type="button" disabled={!modes.canShuffle} aria-pressed={Boolean(modes.shuffled)} onClick={modes.toggleShuffle}>
                <span>{t('common.shuffle')}</span><G.Shuffle size={30} />
              </button>
            </div>
          </div>
        )}
        {/* The cover, large, with the song's name across its foot. A touch puts it back. */}
        {big && loaded && (
          <button type="button" className="cr-np-big" onClick={() => setBig(false)} aria-label={t('common.close')}>
            <span className="cr-art"><Art src={art} size={480} fallback="note" brokenFallback="note" /></span>
            {caption && <span className="cr-np-big-caption">{caption}</span>}
          </button>
        )}
      </div>
      {tv ? (
        <div className="cr-np-transport cr-np-tvbar" role="group" aria-label={t('desk.now.title')}>
          <button type="button" disabled={!tvEq || !('NightMode' in tvEq)} aria-pressed={tvEq?.NightMode === 1} aria-label={t('desk.room.nightSound')} title={t('desk.room.nightSound')} onClick={() => tvKey('NightMode')}>
            <svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true"><path d="M20 3a12 12 0 1 0 7 21A13 13 0 0 1 20 3z" fill="currentColor" /></svg>
          </button>
          <span />
          <button type="button" disabled={!tvEq || !('DialogLevel' in tvEq)} aria-pressed={tvEq?.DialogLevel === 1} aria-label={t('desk.room.speech')} title={t('desk.room.speech')} onClick={() => tvKey('DialogLevel')}>
            <svg viewBox="0 0 34 30" width="34" height="30" aria-hidden="true"><path d="M3 2h28a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H16l-8 7v-7H3a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="currentColor" /></svg>
          </button>
        </div>
      ) : (
        <div className="cr-np-transport" role="group" aria-label={t('desk.now.title')}>
          <button type="button" disabled={!canPrevious(tr)} aria-label={t('common.previous')} title={t('common.previous')} {...skipKey(-1, () => actions.previous(zone.uuid))}><SkipMark back /></button>
          <button type="button" disabled={!loaded || !canAct(tr)} onClick={() => togglePlay(actions, zone)}
                  aria-label={what === 'play' ? t('common.play') : what === 'stop' ? t('common.stop') : t('common.pause')}>
            <PlayMark what={what} />
          </button>
          <button type="button" disabled={!canNext(tr)} aria-label={t('common.next')} title={t('common.next')} {...skipKey(1, () => actions.next(zone.uuid))}><SkipMark /></button>
        </div>
      )}
    </div>
  )
}
