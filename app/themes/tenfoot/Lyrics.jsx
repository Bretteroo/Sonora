import { usePanelNavigation } from './panelNavigation.js'
import React, { useLayoutEffect, useRef } from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { MarqueeProvider, MarqueeText } from '../../frontend/src/lib/marquee.jsx'
import { useFollowLine, useLyrics, useLyricsLine, useSeekLines } from '../../frontend/src/lib/lyrics.js'
import * as I from './icons.jsx'
import { IconButton } from './m3.jsx'
import { StandardPanelTitle } from './StandardPanel.jsx'

export default function Lyrics({ transport, songTitle, onBack, onClose, playback }) {
  const { t } = useI18n()
  const header = useRef(null)
  const back = useRef(null)
  const consent = useRef(null)
  const credit = useRef(null)
  const playbackRef = useRef(null)
  const restoreReading = useRef(false)
  const box = useRef(null)
  const lyrics = useLyrics(transport, true)
  const focus = (element) => element?.focus({ preventScroll: true })
  usePanelNavigation(header, {
    focusEntry: (opening) => {
      const target = consent.current || box.current || (opening ? null : credit.current) || back.current
      target?.focus({ preventScroll: !opening })
    },
    back: onBack,
  })
  useLayoutEffect(() => {
    if (!restoreReading.current || lyrics.state === 'notice') return
    if (document.activeElement === document.body) focus(box.current || credit.current)
    if (box.current || lyrics.state !== 'loading') restoreReading.current = false
  })

  const onKeyDown = (event) => {
    const { key, target } = event
    const headerControls = [...header.current.querySelectorAll('button')]
    const readingControl = box.current || consent.current
    const playbackControls = [...(playbackRef.current?.querySelectorAll('button:not(:disabled)') || [])]
    if (key === 'Escape' || key === 'Backspace') {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) onBack()
    } else if (key === 'Enter' && event.repeat) {
      event.preventDefault()
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      event.preventDefault()
      const left = key === 'ArrowLeft'
      if (playbackControls.includes(target)) {
        const index = playbackControls.indexOf(target)
        focus(playbackControls[(index + (left ? -1 : 1) + playbackControls.length) % playbackControls.length])
      } else if (target === readingControl) {
        focus(left ? credit.current || headerControls.at(-1) : headerControls[0])
      } else if (target === credit.current) {
        focus(left ? headerControls.at(-1) : readingControl || headerControls[0])
      } else if (headerControls.includes(target)) {
        const next = headerControls[headerControls.indexOf(target) + (left ? -1 : 1)]
        focus(next || (!left && credit.current) || readingControl || credit.current)
      }
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      event.preventDefault()
      if (target === box.current) box.current.scrollTop += key === 'ArrowUp' ? -64 : 64
      else if (key === 'ArrowDown' && headerControls.includes(target)) focus(readingControl || credit.current)
      else if (key === 'ArrowUp' && target === credit.current) focus(readingControl)
      else if (key === 'ArrowDown' && target === credit.current) {
        focus(playbackRef.current?.querySelector('.tf-play:not(:disabled)') || playbackControls[0])
      } else if (key === 'ArrowUp' && playbackControls.includes(target)) focus(credit.current)
    }
  }
  const note = {
    loading: t('lyrics.loading'),
    none: t('lyrics.none'),
    instrumental: t('lyrics.instrumental'),
    error: t('lyrics.error'),
  }[lyrics.state]
  return (
    <div className="tf-lyrics-panel" role="group" aria-label={t('lyrics.show')} onKeyDown={onKeyDown}>
      <StandardPanelTitle className="tf-player-lyrics-head" ref={header}
        title={t('lyrics.show')}
        start={<IconButton ref={back} label={t('common.back')} onClick={onBack} data-tenfoot-lyrics-back data-tenfoot-lyrics-control><I.Back /></IconButton>}
        end={<IconButton label={t('common.close')} onClick={onClose} data-tenfoot-lyrics-exit data-tenfoot-lyrics-control><I.Close /></IconButton>} />
      {lyrics.state === 'notice' ? (
        <div className="tf-lyrics-notice">
          <p>{t('lyrics.notice')}</p>
          <button type="button" className="tf-lyrics-agree" ref={consent}
                  onClick={() => { restoreReading.current = true; lyrics.agree() }}>{t('lyrics.agree')}</button>
        </div>
      ) : lyrics.state === 'timed' ? <Timed key={transport.track_uri || ''} transport={transport} lines={lyrics.lines} box={box} />
        : lyrics.state === 'plain' ? (
          <LyricsScroll box={box} key={transport.track_uri || ''}>
            <p className="tf-lyrics-untimed">{t('lyrics.untimed')}</p>
            {lyrics.text.split('\n').map((words, i) => <p key={i} className="tf-lyrics-plain">{words || ' '}</p>)}
          </LyricsScroll>
        ) : <p className="tf-lyrics-note">{note}</p>}
      <a className="tf-lyrics-credit" href="https://lrclib.net/" target="_blank" rel="noopener noreferrer"
         ref={credit}>{t('lyrics.credit')}</a>
      {playback && (
        <footer className="tf-lyrics-playback" ref={playbackRef}>
          {songTitle && (
            <MarqueeProvider enabled style="sonora">
              <MarqueeText className="tf-lyrics-song-title">{songTitle}</MarqueeText>
            </MarqueeProvider>
          )}
          {playback}
        </footer>
      )}
    </div>
  )
}

// --- playback-synchronized lyrics and source credit ----------------------------
function Timed({ transport, lines, box }) {
  const index = useLyricsLine(transport, lines)
  useFollowLine(box, index)
  // A press on a line takes the song to it.
  useSeekLines(box, transport, lines)
  return (
    <LyricsScroll box={box} progress={lines.length > 1 ? Math.max(0, index) / (lines.length - 1) : 0}>
      {lines.map(([, words], i) => (
        <p key={i} data-line={i} data-at={i === index ? 'now' : i < index ? 'past' : undefined}>
          {/* An empty line is a break in the singing. */}
          {words || '♪'}
        </p>
      ))}
    </LyricsScroll>
  )
}

function LyricsScroll({ box, progress, children }) {
  const { t } = useI18n()
  const indicator = useRef(null)
  const timed = progress !== undefined

  useLayoutEffect(() => {
    const viewport = box.current
    const text = viewport.firstElementChild
    const rail = indicator.current
    let frame = 0
    const update = () => {
      const range = viewport.scrollHeight - viewport.clientHeight
      rail.hidden = timed ? text.offsetHeight <= viewport.clientHeight : range <= 0
      if (!timed && range > 0) rail.style.setProperty('--tf-lyrics-reading', viewport.scrollTop / range)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; update() })
    }
    const observer = new ResizeObserver(update)
    observer.observe(viewport)
    observer.observe(text)
    if (!timed) viewport.addEventListener('scroll', onScroll)
    update()
    return () => {
      observer.disconnect()
      viewport.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [box, timed])

  return (
    <div className="tf-lyrics-scroll-area">
      <div className={`tf-lyrics-scroll${timed ? ' tf-lyrics-timed' : ''}`} ref={box} tabIndex={-1} role="region" aria-label={t('lyrics.show')}>
        <div>{children}</div>
      </div>
      <div className="tf-lyrics-position" ref={indicator} hidden aria-hidden="true"
           style={timed ? { '--tf-lyrics-playback': progress } : undefined}><span /></div>
    </div>
  )
}
