import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Art, { nowPlayingArt } from '../../frontend/src/components/Art.jsx'
import { streamText, positionNow, parseDuration, isLiveStream } from '../../frontend/src/lib/format.js'
import { isConnectSession } from '../../frontend/src/lib/transport.js'
import { useSleepTimer } from '../../frontend/src/lib/useSleepTimer.js'
import { useProviderItem } from '../../frontend/src/lib/useProviderItem.js'
import { useKeys } from './engine.js'
import { nav } from './nav.js'
import { menu, msg } from './popups.jsx'
import { hasMusic, useQueueLength } from './house.js'
import * as G from './glyphs.jsx'

// Now Playing: the cover at the left and what is playing at the right, laid out by what kind of
// thing it is (a track of the queue, a station, a line-in). OK fills the screen with the cover.

// Times as the controller wrote them: two figures of minutes, two of seconds.
const clock = (seconds) => { const s = Math.max(0, Math.floor(seconds || 0)); return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
const RADIO = ['radio', 'service_stream', 'service_hls']
/** Which of the controller's layouts a source takes. */
export function layoutOf(tr) {
  if (/^x-rincon-buzzer:/.test(tr.track_uri || '') || (tr.alarm_running && !tr.title)) return 'alarm'
  if (tr.source === 'line_in' || tr.source === 'tv') return 'source'
  // Programmed radio (a Pandora station or any service's radio) keeps the track layout with the
  // station's name and the service's ratings, whatever Sonora calls the source.
  const programmed = tr.source === 'service_radio' || /^x-sonosapi-radio:/.test(tr.media_uri || '')
  // In This browser everything played beside its list is called radio, such a station and a song
  // by itself (`item`) among it.
  if (RADIO.includes(tr.source) && !(tr.local && (programmed || tr.item))) return 'radio'
  return programmed ? 'direct' : 'queue'
}
// A song played by itself in This browser: no list for it to be counted in, or to shuffle.
const alone = (tr) => Boolean(tr.local && tr.item && tr.source !== 'queue')
const artKind = (tr, layout) => (layout === 'alarm' ? 'alarm' : tr.source === 'tv' ? 'tv' : layout === 'source' ? 'linein' : layout === 'radio' ? 'radio' : hasMusic(tr) ? 'missing' : 'none')

function Cover({ zone, tr, layout }) {
  const plain = !zone || layout === 'source' || layout === 'alarm'
  const src = plain ? '' : nowPlayingArt(zone.host, tr, { best: true, zone: zone.uuid })
  // A track that arrives with no cover named keeps the last one for two seconds, in case the
  // name follows, and only then gets the stand-in.
  // The cover may be named as several addresses to try, a new list each time it is asked for.
  const named = Array.isArray(src) ? src.filter(Boolean) : src ? [src] : []
  const key = named.join('\n')
  const [held, setHeld] = useState(named)
  useEffect(() => {
    if (key || plain) { setHeld(key ? key.split('\n') : []); return undefined }
    const timer = setTimeout(() => setHeld([]), 2000)
    return () => clearTimeout(timer)
  }, [key, plain])
  const shown = plain ? '' : key ? src : held.length ? held : ''
  return shown ? <Art src={shown} size={212} alt="" fallback="note" brokenFallback="note" /> : <G.ArtPlaceholder kind={artKind(tr, layout)} />
}

// Text too long for its line ends in an ellipsis, and the long lines of a screen roll by turns:
// after three seconds one moves left three pixels a frame until it has gone its own width and a
// gap of forty pixels, snaps back, and the next long line waits its three seconds.
const FRAME_MS = 83
const RollTurns = createContext(null)
function makeTurns() {
  const fields = []
  let current = null
  let timer = null
  const inOrder = () => fields.sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1))
  const stop = () => { clearTimeout(timer); timer = null; current?.set(0) }
  const start = () => { timer = setTimeout(() => current?.set(current.width + 40), 3000 - FRAME_MS) }
  const next = () => {
    inOrder()
    const from = fields.indexOf(current)
    current = null
    for (let i = 1; i <= fields.length; i += 1) {
      const field = fields[(from + i + fields.length) % fields.length]
      if (field.long) { current = field; start(); return }
    }
  }
  return {
    add(field) { fields.push(field); return () => { if (current === field) { stop(); current = null; fields.splice(fields.indexOf(field), 1); next() } else fields.splice(fields.indexOf(field), 1) } },
    // A line's words changed, or its width was measured.
    update(field) { if (current === field) { stop(); if (field.long) start(); else next() } else if (!current) next() },
    done(field) { if (current === field) { stop(); next() } },
  }
}
function RollGroup({ children }) {
  const turns = useMemo(makeTurns, [])
  return <RollTurns.Provider value={turns}>{children}</RollTurns.Provider>
}
function Rolling({ text, className }) {
  const turns = useContext(RollTurns)
  const box = useRef(null)
  const [roll, setRoll] = useState(0)
  const field = useRef(null)
  if (!field.current) field.current = { el: null, long: false, width: 0, set: setRoll }
  useLayoutEffect(() => { field.current.el = box.current; return turns.add(field.current) }, [turns])
  useLayoutEffect(() => {
    const el = box.current
    const width = el.firstChild.getBoundingClientRect().width / (el.getBoundingClientRect().width / el.offsetWidth || 1)
    field.current.width = Math.ceil(width)
    field.current.long = width - el.clientWidth > 1
    turns.update(field.current)
  }, [text, turns])
  const steps = Math.floor(roll / 3)
  return (
    <span ref={box} className={`c1-roll ${className}${roll ? ' is-rolling' : ''}`}>
      <span onAnimationEnd={() => turns.done(field.current)}
            style={roll ? { animation: `c1-roll ${steps * FRAME_MS}ms steps(${Math.max(1, steps)}) 1 both`, '--c1-roll': `-${steps * 3}px` } : undefined}>
        {text}{roll ? <i style={{ paddingLeft: 40 }}>{text}</i> : null}
      </span>
    </span>
  )
}

// The time into the track, as the controller counted it: once a second, on the track's own second.
function useTrackClock(tr) {
  const live = isLiveStream(tr.track_duration, tr.media_uri)
  const duration = live ? 0 : parseDuration(tr.track_duration)
  const running = tr.state === 'PLAYING' && !tr.position_waiting
  const latest = useRef(tr)
  latest.current = tr
  const read = () => (live ? 0 : positionNow(latest.current, { exact: true }))
  const clamp = (at) => (duration ? Math.min(Math.floor(at), duration) : Math.floor(at))
  const [elapsed, setElapsed] = useState(() => clamp(read()))
  useEffect(() => {
    let timer = null
    const tick = () => {
      const at = read()
      setElapsed(clamp(at))
      if (running && !live) timer = setTimeout(tick, 1000 - Math.round(at * 1000) % 1000 + 4)
    }
    tick()
    return () => clearTimeout(timer)
  }, [tr.rel_time, tr.received_at, tr.track_uri, running, live, duration]) // eslint-disable-line react-hooks/exhaustive-deps
  return { elapsed, duration }
}

export function playModeMenu(actions, zone, t, softKey) {
  const tr = zone.transport || {}
  const modes = ['NORMAL', 'SHUFFLE_NOREPEAT', 'REPEAT_ALL', 'SHUFFLE']
  const rows = [t('c1.mode.normal'), t('c1.mode.shuffle'), t('c1.mode.repeat'), t('c1.mode.shuffleRepeat')]
  const canFade = tr.can_crossfade !== false
  if (canFade) rows.push(tr.crossfade ? t('c1.crossfadeOff') : t('c1.crossfadeOn'))
  return menu({ rows, initial: Math.max(0, modes.indexOf(tr.play_mode || 'NORMAL')), softKey }).then((pick) => {
    if (pick == null) return
    if (pick === 4) actions.setCrossfade(zone.uuid, !tr.crossfade)
    else actions.setPlayMode(zone.uuid, modes[pick])
  })
}

function LargeArt({ zone, tr, layout, t, onClose }) {
  // OK, Back, and the music key close it; the zones key closes it and goes on to the Rooms menu.
  useKeys(9, (key, phase) => {
    if (key === 'wheel' || /^soft/.test(key)) return true
    if (phase !== 'down') return key === 'ok' || key === 'back' || key === 'music'
    if (key === 'ok' || key === 'back' || key === 'music') { onClose(); return true }
    if (key === 'rooms') { onClose(); return false }
    return false
  }, { soft: ['', '', ''], gray: true })
  const caption = layout === 'alarm' ? t('c1.sonosChime')
    : layout === 'source' ? [tr.container_title || t(tr.source === 'tv' ? 'source.tv' : 'source.line_in'), zone?.name].filter(Boolean).join(': ')
      : layout === 'radio' ? (streamText(tr.stream_content || '', t) || tr.container_title || tr.title || '')
        : !hasMusic(tr) ? t('c1.noMusic') : tr.artist ? `${tr.title} - ${tr.artist}` : (tr.title || t('c1.noInfo'))
  return (
    <div className="c1-largeart">
      <span className="c1-largeart-cover"><Cover zone={zone} tr={tr} layout={layout} /></span>
      <span className="c1-largeart-caption"><RollGroup><Rolling text={caption} className="" /></RollGroup></span>
    </div>
  )
}

export default function NowPlaying({ coordinator, actions, t, active, motion = '', seekAt }) {
  const zone = coordinator
  const tr = zone?.transport || {}
  const layout = layoutOf(tr)
  const { elapsed, duration } = useTrackClock(tr)
  const sleep = useSleepTimer(zone?.uuid)
  // "In Queue:" counts the queue itself, which the transport's track count
  // matches only while the room is playing that queue.
  const queueLength = useQueueLength(zone)
  const [large, setLarge] = useState(false)
  const loaded = hasMusic(tr)
  const mode = tr.play_mode || 'NORMAL'
  // Programmed radio offers the service's own ratings on key 1, where the service declares any.
  const { provider } = useProviderItem(zone, tr, { enabled: layout === 'direct' })
  const ratings = layout === 'direct' ? (provider?.ratings || []).filter((r) => r.label) : []
  let soft1 = layout === 'queue' && !alone(tr) ? { label: t('c1.playMode'), run: () => playModeMenu(actions, zone, t, 1) } : null
  if (ratings.length) {
    soft1 = { label: t('c1.ratings'), run: () => menu({ rows: ratings.map((r) => r.label), softKey: 1 }).then(async (pick) => {
      if (pick == null) return
      const item = provider?.item_id || tr.item_id
      if (!item) return
      const result = await actions.rateItemById(zone.uuid, tr.service_id, item, ratings[pick].id)
      const words = result?.message || ratings[pick].message
      if (result?.ok && words) msg(words, { ms: 4000 })
    }) }
  }
  let soft2 = layout === 'direct' && tr.can_crossfade !== false ? {
    label: t('c1.crossfade'),
    run: () => menu({ rows: [tr.crossfade ? t('c1.crossfadeOff') : t('c1.crossfadeOn'), t('common.cancel')], softKey: 2 }).then((pick) => { if (pick === 0) actions.setCrossfade(zone.uuid, !tr.crossfade) }),
  } : null
  // A station that can be kept is saved to My Radio Stations from key 2.
  if (layout === 'radio' && /^(x-sonosapi-stream|x-rincon-mp3radio|aac):/.test(tr.media_uri || '')) {
    soft2 = { label: t('c1.addToFavorites'), run: async () => {
      const done = await actions.addRadioStation(zone.uuid, tr.media_uri, tr.container_title || tr.title || '')
      msg(!done ? t('c1.genericError') : done.exists ? t('c1.favoriteExists') : t('c1.stationAdded'), { ms: 5000 })
    } }
  }
  const keys = [soft1, soft2, { label: t('c1.viewQueue'), run: () => nav.slide('queue') }]
  useKeys(2, (key, phase) => {
    // The wheel does nothing here.
    if (key === 'wheel') return true
    if (phase !== 'down') return key === 'ok' || key === 'back'
    if (key === 'ok') { setLarge(true); return true }
    // Back is back to the lists as they were left; the music key (left to the controller) starts
    // the Music menu at its top.
    if (key === 'back') { nav.browse(); return true }
    const n = /^soft(\d)$/.exec(key)
    if (n) { keys[n[1] - 1]?.run?.(); return true }
    return false
  }, { soft: keys.map((k) => k?.label || ''), active: active && !large })
  const shown = seekAt ?? elapsed
  const share = duration ? Math.max(0, Math.min(1, shown / duration)) : 0
  const station = tr.container_title || ''
  return (
    <RollGroup>
      <div className={`c1-np is-${layout}`}>
        <div className={`c1-slide${motion ? ` is-${motion}` : ''}`}>
          <G.PlayBadge state={loaded ? tr.state : 'stop'} className="c1-np-badge" />
          <h2 className="c1-np-title">{t('c1.nowPlaying')}</h2>
          <span className="c1-np-marks">
            {/* The crossfade mark on every layout; the play mode's on all but programmed radio. */}
            {tr.crossfade ? <span className="c1-np-fade"><G.Crossfade /></span> : null}
            {layout !== 'direct' && mode.startsWith('SHUFFLE') ? <span className="c1-np-shuffle"><G.Shuffle /></span> : null}
            {layout !== 'direct' && (mode === 'SHUFFLE' || (mode.includes('REPEAT') && !mode.includes('NOREPEAT'))) ? <span className="c1-np-repeat"><G.Repeat /></span> : null}
            {tr.alarm_running ? <span className="c1-np-timer"><G.AlarmMark /></span> : sleep?.remaining ? <span className="c1-np-timer"><G.SleepMark /></span> : null}
          </span>
          {layout === 'direct' && (
            <span className="c1-np-bubble"><span>{/^pandora$/i.test(tr.service || tr.service_name || '') ? t('c1.pandoraRadio') : (tr.service_name || '')}</span><b>{station}</b></span>
          )}
          <span className="c1-np-art"><Cover zone={zone} tr={tr} layout={layout} /></span>
          {(layout === 'queue' || layout === 'direct') && (
            <div className="c1-np-fields">
              <span className="c1-cap">{layout === 'queue' && loaded && (isConnectSession(tr) || alone(tr)) ? t('c1.track') : layout === 'queue' && loaded ? t('c1.trackCount', { n: tr.track_number || 0, total: tr.queue_length || 0 }) : layout === 'queue' ? t('c1.trackCount', { n: 0, total: 0 }) : t('c1.track')}</span>
              <Rolling className="c1-val" text={loaded ? (tr.title || t('c1.noInfo')) : t('c1.noMusic')} />
              <span className="c1-np-bar"><i style={{ width: `${share * 156}px` }} /></span>
              <span className="c1-np-time">{`${clock(shown)}/${clock(duration)}`}</span>
              <span className="c1-cap c1-np-artisthdr">{t('c1.artist')}</span>
              <Rolling className="c1-val c1-np-artist" text={tr.artist || ''} />
              <span className="c1-np-rule" />
              <span className="c1-cap c1-np-albumhdr">{t('c1.album')}</span>
              <Rolling className="c1-val c1-np-album" text={tr.album || ''} />
            </div>
          )}
          {layout === 'radio' && (
            <div className="c1-np-fields">
              <span className="c1-cap">{t('c1.station')}</span>
              <Rolling className="c1-val" text={station || tr.title || ''} />
              <span className="c1-cap c1-np-onnowhdr">{t('c1.onNow')}</span>
              <Rolling className="c1-val c1-np-onnow" text={tr.stream_show || ''} />
              <span className="c1-np-rule c1-np-rule-radio" />
              <span className="c1-cap c1-np-infohdr">{t('c1.information')}</span>
              <span className="c1-val c1-np-info">{streamText(tr.stream_content || '', t) || [tr.title !== station ? tr.title : '', tr.artist].filter(Boolean).join(' - ')}</span>
            </div>
          )}
          {layout === 'source' && (
            <div className="c1-np-fields">
              <span className="c1-cap">{t('c1.source')}</span>
              <Rolling className="c1-val" text={tr.source === 'tv' ? t('source.tv') : (zone?.line_in_name || tr.container_title || t('source.line_in'))} />
              <span className="c1-np-rule c1-np-rule-source" />
              {tr.source !== 'tv' && <><span className="c1-cap c1-np-roomhdr">{t('c1.room')}</span><Rolling className="c1-val c1-np-room" text={tr.container_title && tr.container_title !== zone?.line_in_name ? tr.container_title : (zone?.name || '')} /></>}
            </div>
          )}
          {layout === 'alarm' && (
            <div className="c1-np-fields">
              <span className="c1-cap">{t('c1.alarm')}</span>
              <span className="c1-val">{t('c1.sonosChime')}</span>
              <span className="c1-np-rule c1-np-rule-source" />
            </div>
          )}
          <div className="c1-np-foot">
            {layout === 'queue' && tr.next_title ? <p className="c1-np-next"><span>{t('c1.next')}</span><b>{[tr.next_title, tr.next_artist].filter(Boolean).join(' - ')}</b></p> : <span />}
            <p className="c1-inqueue"><G.QueueMark /><span>{t('c1.inQueue')}</span><b>{queueLength ?? 0}</b></p>
          </div>
        </div>
        {large && <LargeArt zone={zone} tr={tr} layout={layout} t={t} onClose={() => setLarge(false)} />}
      </div>
    </RollGroup>
  )
}
