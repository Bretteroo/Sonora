import React, { useEffect, useLayoutEffect, useRef } from 'react'
import { startMotion } from './motion.js'
import { isLiveStream, parseDuration, positionNow } from '../../frontend/src/lib/format.js'
import { useI18n } from '../../frontend/src/i18n/index.jsx'

// The picture behind a style (styles.js), one that moves or one drawn once, and the screen's own
// surfaces over it: the lens as glass, the row on the line, and the veil a page of words draws
// across. motion.js draws the picture and says which of the surfaces are wanted; this hands it the
// canvas and tells it what plays. Of the room in view (`transport`, `cover`, `room`: at Home, the
// room the wheel is on): its cover, for the picture's colors, and whether it plays. Of the room in
// hand (`hand`): how far through its song it is, which is what a picture's sun goes by, so that it
// stays where it is while the wheel only passes over the other rooms.

export default function MotionWall({ style, cover, transport, hand, room = '', onLive }) {
  const wrapRef = useRef(null)
  const engine = useRef(null)
  const tr = transport || {}
  const held = hand || {}
  // The canvases are made here and not drawn by React: one that has had its picture taken away
  // cannot be given another, and React may run this twice over the same elements.
  useLayoutEffect(() => {
    // The screen is found from here: its own ref is not set until after this has run.
    const wrap = wrapRef.current
    const oled = wrap?.closest('.c3-oled')
    if (!oled) return undefined
    const canvas = document.createElement('canvas')
    canvas.className = 'c3-motion-now'
    const was = document.createElement('canvas')
    was.className = 'c3-motion-was'
    wrap.prepend(canvas, was)
    const started = startMotion({ canvas, was, wrap, oled, onLive })
    engine.current = started
    wrap.c3motion = started
    return () => {
      started.stop()
      engine.current = null
      delete wrap.c3motion
      canvas.remove()
      was.remove()
      onLive(false)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // By the same hours as the clock on the screen: twelve or twenty-four, as the language has it.
  const { language } = useI18n()
  useLayoutEffect(() => { engine.current?.hours(new Intl.DateTimeFormat(language, { hour: 'numeric' }).resolvedOptions().hour12) }, [language])

  const playing = tr.state === 'PLAYING' || tr.state === 'TRANSITIONING'
  // The song's place moves only once the speaker says PLAYING; a track still buffering has not begun.
  const going = held.state === 'PLAYING' && !held.position_waiting
  const duration = isLiveStream(held.track_duration, held.media_uri) ? 0 : parseDuration(held.track_duration)
  useLayoutEffect(() => {
    const at = duration ? Math.min(1, positionNow(held, { exact: true }) / duration) : null
    engine.current?.music({ playing, at, rate: duration && going ? 1 / duration : 0 })
  }, [playing, going, duration, held.rel_time, held.received_at, held.track_uri, style]) // eslint-disable-line react-hooks/exhaustive-deps

  // Less motion asked for: the picture still drifts, since the style was chosen for that, but
  // nothing in it answers the wheel or the turning of a page.
  useLayoutEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query) return undefined
    const tell = () => engine.current?.gentle(query.matches)
    tell()
    query.addEventListener?.('change', tell)
    return () => query.removeEventListener?.('change', tell)
  }, [])

  // The style last, since its picture is drawn as it is put on, by all it has been told above.
  useLayoutEffect(() => { engine.current?.wear(style) }, [style])
  const album = tr.album || tr.container_title || tr.title || ''
  useEffect(() => { engine.current?.subject({ cover: cover || '', song: album, room }) }, [cover, album, room, style])

  return (
    <div className="c3-motion" ref={wrapRef} data-c3-skip aria-hidden="true">
      <i className="c3-motion-quiet" /><i className="c3-motion-glass" /><i className="c3-motion-band" />
    </div>
  )
}
