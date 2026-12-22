import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import Art, { nowPlayingArt } from '../../frontend/src/components/Art.jsx'
import { useFirstPicture } from '../../frontend/src/lib/crossfade.js'
import * as I from './icons.jsx'
import { Sheet, IconButton, Slider } from './ui.jsx'
import { TransportControls, SeekBar, ModeToggles, RatingGlyph } from './NowBar.jsx'
import { ratingGlyph } from '../../frontend/src/lib/ratingGlyph.js'
import { QueueList } from './QueueDrawer.jsx'
import { nowLines, isLoaded, useProviderMetadata, groupTitle } from './house.js'
import { useOptimisticRatings } from '../../frontend/src/lib/optimisticRatings.js'
import { useRatingsSlot } from '../../frontend/src/lib/ratingsSlot.js'
import { isConnectSession } from '../../frontend/src/lib/transport.js'
import { lyricsSong, useLyricsOpen } from '../../frontend/src/lib/lyrics.js'
import Lyrics from './Lyrics.jsx'
import { audioFormat } from '../../frontend/src/lib/audioFormat.js'

// The stage: the room in view filling the window. The artwork, blurred,
// lights the whole surface; the lines are captioned the way the source calls
// for; the service's own rating buttons sit under them; a group has one
// volume, the group's, and a room alone its own; the queue runs down the side, shown or hidden
// with the same Queue button as the bar's drawer. When the queue is empty or
// is not what plays (a station, a TV, a Connect session) the column starts
// hidden, and the button opens it for this visit only.

export default function Stage({ zone, group, zones, queue, queueOpen, onQueue, onClose, onInfo, onMessage, onRooms, onQueueEdited }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const { provider, refresh } = useProviderMetadata(zone)
  const lines = nowLines(tr, provider, t)
  const loaded = isLoaded(tr)
  const art = zone && tr.source !== 'tv' ? nowPlayingArt(zone.host, tr) : []
  const artUrl = Array.isArray(art) ? art[0] : art
  const backdropUrl = useFirstPicture(art)
  const members = (group?.members || []).map((u) => zones[u]).filter(Boolean)
  // A Spotify Connect session plays Spotify's own queue, which no controller
  // can list: the room's queue is not what plays, and the coming track is the
  // one the speaker reports. Every theme answers it this way.
  const nextTrack = isConnectSession(tr) ? (tr.next_title ? { title: tr.next_title, artist: tr.next_artist } : null)
    : tr.source === 'queue' ? queue.items[(tr.track_number || 0)] : null

  const queueCount = queue.total || queue.items.length
  const queuePlays = tr.source === 'queue' && !isConnectSession(tr) && queueCount > 0
  const [peek, setPeek] = useState(false)
  useEffect(() => { setPeek(false) }, [queuePlays])
  const showQueue = queuePlays ? queueOpen : peek
  // The lyrics take the artwork's place while they are open (Lyrics.jsx), for
  // anything with a song to look up.
  const [lyricsOpen, toggleLyrics] = useLyricsOpen()
  const hasLyrics = Boolean(lyricsSong(tr))
  const showLyrics = lyricsOpen && hasLyrics

  // Ratings: a service's own buttons from its presentation map, or Pandora's
  // thumbs. A press flips the icon and is confirmed by the service's message.
  const serviceRatings = (provider?.ratings || []).filter((b) => b.icon)
  const ratedItem = tr.item_id || (() => {
    const m = /^x-sonos-http:([^?]+?)(?:\.[a-z0-9]+)?\?/i.exec(tr.track_uri || '')
    try { return m ? decodeURIComponent(m[1]) : '' } catch { return '' }
  })()
  const [ratedFor, setRatedFor] = useState({ item: '', state: 0 })
  const rated = ratedFor.item && ratedFor.item === ratedItem ? ratedFor.state : (tr.rating || 0)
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
  // Room is made for the buttons in a slide, and they then fade in (lib/ratingsSlot.js).
  const ratingSlot = useRatingsSlot(serviceRatings, !provider && Boolean(tr.service_id))
  const formatParts = useFormatParts(tr, loaded && ['PLAYING', 'TRANSITIONING', 'PAUSED_PLAYBACK'].includes(tr.state), 'sf')

  // The stage opens out of the bar: its cover starts as the bar's own, where
  // the bar shows one, and grows to its place, and so do the lyrics when they
  // stand there (the rest is in rail-shell.css).
  const artRef = useRef(null)
  useLayoutEffect(() => {
    const cover = artRef.current
    const small = document.querySelector('.sf-nowbar .sf-now-art')
    const from = small?.getBoundingClientRect()
    if (!cover || !from?.width || typeof cover.animate !== 'function') return undefined
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const to = cover.getBoundingClientRect()
    if (!to.width || !to.height) return undefined
    // The lyrics, where they stand in the cover's place, are not square.
    const scale = from.width / to.width
    const tall = from.height / to.height
    const corner = parseFloat(getComputedStyle(small).borderTopLeftRadius) || 0
    const grow = cover.animate([
      { transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale}, ${tall})`, borderRadius: `${corner / scale}px` },
      { transformOrigin: '0 0', transform: 'none', borderRadius: getComputedStyle(cover).borderTopLeftRadius },
    ], { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
    return () => grow.cancel()
  }, [])
  // Closing is the same in reverse: the stage stays for the length of it,
  // and the page under it is drawn again from the start (rail-shell.css).
  const [leaving, setLeaving] = useState(false)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const close = () => {
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) onClose?.()
    else setLeaving(true)
  }
  useEffect(() => {
    if (!leaving) return undefined
    const cover = artRef.current
    const small = document.querySelector('.sf-nowbar .sf-now-art')
    const to = small?.getBoundingClientRect()
    const from = cover?.getBoundingClientRect()
    if (to?.width && from?.width && from.height && typeof cover.animate === 'function') {
      const scale = to.width / from.width
      const tall = to.height / from.height
      const corner = parseFloat(getComputedStyle(small).borderTopLeftRadius) || 0
      cover.animate([
        { transformOrigin: '0 0', transform: 'none', borderRadius: getComputedStyle(cover).borderTopLeftRadius },
        { transformOrigin: '0 0', transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${scale}, ${tall})`, borderRadius: `${corner / scale}px` },
      ], { duration: 320, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' })
    }
    const done = setTimeout(() => closeRef.current?.(), 320)
    return () => clearTimeout(done)
  }, [leaving])

  return (
    <Sheet kind="full" title={t('desk.now.title')} onClose={close} className={leaving ? 'sf-stage sf-stage-leaving' : 'sf-stage'}>
      <StageBackdrop url={backdropUrl} />
      <header className="sf-stage-head">
        <IconButton label={t('common.close')} onClick={close}><I.ChevronDown /></IconButton>
        <button type="button" className="sf-room-chip" onClick={onRooms}>
          <I.Speaker /><span>{groupTitle(group, zones, t)}</span>
        </button>
        <span className="sf-stage-source">{tr.service_name || (tr.source ? t(`source.${tr.source}`) : '')}</span>
        <IconButton label={t('common.queue')} active={showQueue} onClick={queuePlays ? onQueue : () => setPeek((v) => !v)} badge={queueCount}><I.Queue /></IconButton>
      </header>
      <div className="sf-stage-body" data-queue={showQueue || undefined}>
        <section className="sf-stage-main" data-lyrics={showLyrics || undefined}>
          <div className="sf-stage-art" ref={artRef} data-lyrics={showLyrics || undefined}>
            {showLyrics ? <Lyrics transport={tr} />
              : tr.source === 'tv' ? <I.Tv /> : <Art src={art} size={420} fallback="note" fade />}
          </div>
          <div className="sf-stage-lines">
            {loaded ? lines.map(([caption, value], index) => (
              <p key={caption} className={index === 0 ? 'sf-stage-title' : 'sf-stage-line'}>
                <span className="sf-caption">{caption}</span>
                <span className="sf-value">{value}</span>
                {/* The service's own explicit flag, on the title line. */}
                {index === 0 && value && tr.explicit === true && (
                  <I.Explicit className="sf-explicit" role="img" aria-label={t('common.explicit')} />
                )}
              </p>
            )) : <p className="sf-stage-title"><span className="sf-value">{t('desk.now.noMusic')}</span></p>}
            {nextTrack && (
              <p className="sf-stage-line sf-stage-next">
                <span className="sf-caption">{t('desk.now.next')}</span>
                <span className="sf-value">{[nextTrack.title, nextTrack.artist].filter(Boolean).join(' · ')}</span>
              </p>
            )}
            {/* Always there, and shut while there are no buttons, so their coming is a slide. */}
            <div className="sf-ratings-slot" data-open={(loaded && ratingSlot.open) || undefined}>
              <div className="sf-ratings" data-shown={(loaded && ratingSlot.shown) || undefined}>
                {(ratingSlot.shown ? shownRatings : ratingSlot.buttons).map((button) => (
                  <button key={button.id} type="button" className="sf-rating" data-selected={ratingGlyph(button.icon).selected || undefined} aria-label={button.label || undefined} aria-disabled={button.inert || undefined}
                          title={button.inert ? t('rating.cannotUndo', { service: tr.service_name || '' }) : (button.label || '')} onClick={() => pressRating(button, rateById)}>
                    {/* The bar's drawings (NowBar.jsx), larger. */}
                    <RatingGlyph icon={button.icon} other={button.toggled_icon} size={22} />
                  </button>
                ))}
              </div>
            </div>
            {/* The encoding and bitrate share the link's row, so they cost the stage no height. */}
            <div className="sf-stage-meta">
              {loaded && (tr.source === 'queue' || tr.service_id) && (
                <button type="button" className="sf-link" onClick={onInfo}><I.Info />{t('desk.now.infoOptions')}</button>
              )}
              {formatParts.length > 0 && (
                <p className="sf-format" role="group" aria-label={t('sf.audio.format')}>
                  {formatParts.map((part, i) => <span className="sf-format-badge" data-kind={i === 0 ? 'lead' : undefined} key={`${i} ${tr.track_uri}`}>{part}</span>)}
                </p>
              )}
            </div>
          </div>
          <div className="sf-stage-controls">
            <SeekBar zone={zone} remaining={false} />
            <div className="sf-stage-transport">
              <ModeToggles zone={zone} size="md">
                {hasLyrics && <IconButton size="md" label={t('lyrics.show')} active={showLyrics} onClick={toggleLyrics}><I.Lyrics /></IconButton>}
              </ModeToggles>
              <TransportControls zone={zone} size="lg" showSeekSteps />
              <span className="sf-stage-spacer" />
            </div>
          </div>
          <div className="sf-stage-volumes">
            {/* One slider, drawn large: a group's, with each room's own volume
                left to the group sheet, or a lone room's. */}
            {members.length > 1 ? (
              <div className="sf-vol-row sf-vol-group">
                <span className="sf-vol-name sf-caption">{t('desk.transport.groupVolume')}</span>
                <IconButton size="md" label={zone.group_muted ? t('common.unmute') : t('common.mute')} onClick={() => actions.setMute(zone.uuid, !zone.group_muted, true)}>
                  {zone.group_muted ? <I.Muted /> : <I.Volume />}
                </IconButton>
                <Slider value={zone.group_volume ?? 0} label={t('desk.transport.groupVolume')} onCommit={(level) => actions.setGroupVolume(zone.uuid, level)} />
              </div>
            ) : [members[0] || zone].filter(Boolean).map((m) => (
              <div key={m.uuid} className="sf-vol-row">
                <span className="sf-vol-name sf-caption">{m.name}</span>
                <IconButton size="md" label={m.muted ? t('common.unmute') : t('common.mute')} onClick={() => actions.setMute(m.uuid, !m.muted)}>
                  {m.muted ? <I.Muted /> : <I.Volume />}
                </IconButton>
                <Slider value={m.volume ?? 0} label={m.name} onCommit={(level) => actions.setVolume(m.uuid, level)} />
              </div>
            ))}
          </div>
        </section>
        {/* Always there, so it can slide in and out (rail-shell.css); shut,
            it is inert and hidden. */}
        <aside className="sf-stage-queue" aria-label={t('desk.queue.title')} inert={!showQueue} aria-hidden={!showQueue || undefined}>
          <div className="sf-stage-queue-inner">
            <h3>{t('desk.queue.title')} <small>{t.plural('desk.queue.songs', queueCount)}</small></h3>
            <QueueList zone={zone} queue={queue} onInfo={onInfo} onEdited={onQueueEdited} compact />
          </div>
        </aside>
      </div>
    </Sheet>
  )
}

// What the playing audio is, in the words of the room's own report: the
// encoding, the bitrate (marked VBR where it is the average of one that
// varies), and a lossless track's bit depth and sample rate. Nothing where
// the report states none of it, or while a track is stopped.
function useFormatParts(transport, show, prefix) {
  const { t, language } = useI18n()
  const format = show ? audioFormat(transport) : null
  if (!format) return []
  const number = (value) => value.toLocaleString(language, { maximumFractionDigits: 1 })
  const rate = format.kbps ? t(format.variable ? `${prefix}.audio.kbpsVariable` : `${prefix}.audio.kbps`, { rate: number(format.kbps) }) : ''
  const sample = format.bits && format.khz ? t(`${prefix}.audio.resolution`, { bits: number(format.bits), rate: number(format.khz) })
    : format.khz ? t(`${prefix}.audio.rate`, { rate: number(format.khz) }) : ''
  return [format.codec, rate, sample].filter(Boolean)
}

// The blurred artwork behind the stage. A picture is shown only once it has
// loaded, as a layer over the last one that fades in; the layer under it
// goes when the fade ends.
function StageBackdrop({ url }) {
  const [layers, setLayers] = useState([])
  const next = useRef(0)
  useEffect(() => {
    if (!url) { setLayers([]); return undefined }
    let live = true
    const image = new Image()
    image.onload = image.onerror = () => {
      if (live) setLayers((prev) => [...prev.slice(-1), { url, key: next.current++ }])
    }
    image.src = url
    return () => { live = false }
  }, [url])
  return (
    <div className="sf-stage-bg" aria-hidden="true">
      {layers.map((layer, i) => (
        <span key={layer.key} className="sf-stage-bg-art" style={{ backgroundImage: `url("${layer.url}")` }}
              onAnimationEnd={i === layers.length - 1 ? () => setLayers((prev) => prev.slice(-1)) : undefined} />
      ))}
    </div>
  )
}
