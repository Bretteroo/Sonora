import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import Art, { nowPlayingArt } from '../../frontend/src/components/Art.jsx'
import { useLyrics, useLyricsLine, useSeekLines } from '../../frontend/src/lib/lyrics.js'
import { lyricsSong } from '../../frontend/src/lib/lyricsSong.js'
import { MarqueeProvider, MarqueeText } from '../../frontend/src/lib/marquee.jsx'
import { Window, WindowBar, Busy } from './kit.jsx'
import { flyFrom, placeOf, playerCover } from './artFly.js'
import { focusOn, handAt } from './focus.js'

// The words of the song, on a page of their own from Now Playing. The song and its cover stand
// at the left; the words are the lens. Words timed to the recording are a row to a line, and
// the drum turns by itself to keep the line being sung on the line: lines sung have gone up and
// round, lines to come are rising. The wheel turns it by hand, and it then stays where it was
// put for a few seconds before it goes back to the song; a press on a line takes the song to
// it (the line being sung excepted: the song is there already). Words with no timings that fit are a row to a line too, rolled past by the wheel. The words come
// straight to this browser from LRCLIB, once the reader has agreed to that (lib/lyrics.js).

// How long the words stay where a hand put them before they follow the song again.
const HOLD_MS = 5000
// A song that plays this long before its first line is sung has a row for that time: a note
// alone, which is on the line until the singing begins. Less than this and the first line of
// the words is as good as due.
const LEAD_S = 2

export default function LyricsWindow({ zone, queue = null, serviceLogo = null, onClose }) {
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const lyrics = useLyrics(tr, true)
  const art = zone && tr.source !== 'tv' ? nowPlayingArt(zone.host, tr, { best: true, zone: zone.uuid }) : ''
  // The songs on either side of this one in the queue, where it is playing from one.
  const at = tr.source === 'queue' ? Number(tr.track_number) || 0 : 0
  const named = (item) => (item ? [item.title, item.artist].filter(Boolean).join(' · ') : '')
  const before = at > 1 ? named(queue?.items?.[at - 2]) : ''
  const after = at > 0 ? named(queue?.items?.[at]) : ''
  // Under the cover, whatever plays: the song, its artist, and where it comes from. A station's
  // song is the one its own text names, which is the one the words are looked up for.
  const source = tr.service_name || (tr.source ? t(`source.${tr.source}`) : '')
  // The service's small logo before its name, as on Now Playing; one that will not load is left out.
  const logo = zone && tr.service_id != null ? serviceLogo?.(tr.service_id, zone.uuid) || '' : ''
  const [badFor, setBadFor] = useState('')
  const song = lyricsSong(tr)
  const songName = song ? song.title : (tr.title || '').trim()
  const artistName = song ? song.artist : (tr.artist || '').trim()
  // The cover comes from Now Playing's and goes back to it, rather than jumping between sizes.
  const cover = useRef(null)
  useLayoutEffect(() => {
    flyFrom(cover.current, placeOf(playerCover()))
    return () => {
      const from = placeOf(cover.current)
      // Gone from the screen by the time this runs: the player's cover is then the one in view.
      queueMicrotask(() => flyFrom(playerCover(), from))
    }
  }, [])
  const note = {
    off: t('lyrics.none'),
    none: t('lyrics.none'),
    instrumental: t('lyrics.instrumental'),
    error: t('lyrics.error'),
  }[lyrics.state]
  return (
    <Window kind="panel" title={t('lyrics.show')} onClose={onClose} className="c3-lyrics">
      <WindowBar title={t('lyrics.show')} />
      <div className="c3-info-head c3-lyrics-side">
        <span className="c3-art c3-info-art" ref={cover}><Art src={art} size={300} fallback="note" brokenFallback="note" fade /></span>
        {lyrics.state !== 'notice' && (songName || artistName || source) && (
          // A value too long for its place scrolls, as Now Playing's lines do, and is never cut short with an ellipsis.
          <MarqueeProvider enabled style="sonora">
            <div className="c3-lyrics-meta">
              {songName && <p><span className="c3-lyrics-label">{t('desk.now.songLabel')}:</span><MarqueeText key={songName}>{songName}</MarqueeText></p>}
              {artistName && <p><span className="c3-lyrics-label">{t('desk.now.artist')}:</span><MarqueeText key={artistName}>{artistName}</MarqueeText></p>}
              {source && (
                <p className="c3-lyrics-source">
                  {logo && badFor !== logo ? <img className="c3-svc-badge" src={logo} alt="" onError={() => setBadFor(logo)} /> : null}
                  <MarqueeText key={source}>{source}</MarqueeText>
                </p>
              )}
            </div>
          </MarqueeProvider>
        )}
        {/* Before the first lookup: what goes to LRCLIB, for the reader's go-ahead. */}
        {lyrics.state === 'notice' && <p className="c3-lyrics-notice">{t('lyrics.notice')}</p>}
        {lyrics.state === 'plain' && <p className="c3-lyrics-untimed">{t('lyrics.untimed')}</p>}
        {(lyrics.state === 'timed' || lyrics.state === 'plain') && <p className="c3-lyrics-credit"><Credit text={t('lyrics.credit')} /></p>}
      </div>
      {lyrics.state !== 'notice' && (before || after) && (
        <div className="c3-lyrics-around">
          {before && <p><span>{t('common.previous')}:</span>{before}</p>}
          {after && <p><span>{t('desk.now.next')}:</span>{after}</p>}
        </div>
      )}
      {lyrics.state === 'notice' ? (
        <div className="c3-window-body c3-lens">
          <button type="button" className="c3-lens-row" data-autofocus="" onClick={lyrics.agree}><span className="c3-row-text"><span className="c3-row-title">{t('lyrics.agree')}</span></span></button>
          <button type="button" className="c3-lens-row" onClick={onClose}><span className="c3-row-text"><span className="c3-row-title">{t('common.cancel')}</span></span></button>
        </div>
      ) : lyrics.state === 'timed' ? <Timed key={tr.track_uri || ''} transport={tr} lines={lyrics.lines} />
        : lyrics.state === 'plain' ? (
          <Plain text={lyrics.text} />
        ) : (
          <div className="c3-window-body c3-lens">
            {lyrics.state === 'loading' ? <Busy label={t('lyrics.loading')} /> : <p className="c3-announce c3-lyrics-say">{note}</p>}
          </div>
        )}
    </Window>
  )
}

// Words too long for a row are carried on to the next, broken between words into rows of
// about the same length, so that every word is read: a row is one line of text, and a line cut
// short with an ellipsis lost its end. The row's width and its type are measured on the page.
// A timed line of more letters than this does not fit on two lines of its row.
const LONG_LINE = 68

function wrapLine(words, fits) {
  if (fits(words)) return [words]
  const parts = words.split(/\s+/).filter(Boolean)
  for (let rows = 2; rows <= parts.length; rows += 1) {
    // Each row is filled to its share of the whole, then to what fits.
    const share = words.length / rows
    const out = []
    let row = ''
    for (const part of parts) {
      const next = row ? `${row} ${part}` : part
      if (row && (!fits(next) || (out.length < rows - 1 && next.length > share + part.length / 2))) { out.push(row); row = part } else row = next
    }
    out.push(row)
    if (out.length <= rows && out.every(fits)) return out
  }
  return parts
}

function Plain({ text }) {
  const box = useRef(null)
  const [measure, setMeasure] = useState(null)
  useLayoutEffect(() => {
    const title = box.current?.querySelector('.c3-lyric .c3-row-title')
    if (!title) return
    const style = getComputedStyle(title)
    const pen = document.createElement('canvas').getContext('2d')
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const width = title.clientWidth - 2
    if (width > 40) setMeasure(() => (words) => pen.measureText(words).width <= width)
  }, [text])
  const rows = useMemo(() => {
    const out = []
    for (const words of text.split('\n')) {
      if (!words.trim()) out.push(null)
      else if (!measure) out.push(words.trim())
      else out.push(...wrapLine(words.trim(), measure))
    }
    return out
  }, [text, measure])
  return (
    // Drawn round the drum as the timed words are, a row to a line, for the wheel to roll by.
    <div className="c3-window-body c3-lens c3-lyrics-plain" ref={box}>
      {rows.map((words, i) => (words
        ? <div key={i} className="c3-lens-row c3-lyric" data-plain=""><span className="c3-row-text"><span className="c3-row-title">{words}</span></span></div>
        : <div key={i} className="c3-lyric-gap" />))}
    </div>
  )
}

function Timed({ transport, lines: words }) {
  // Music before the singing: a line with no words is put before the first, from the song's
  // start, and is drawn as every break in the singing is, as a note. The first line of the
  // words is then not on the line, as if it were being sung, before it is.
  const lines = useMemo(() => (words.length && words[0][0] >= LEAD_S ? [[0, ''], ...words] : words), [words])
  const index = useLyricsLine(transport, lines)
  const box = useRef(null)
  // A press on a line takes the song to it.
  useSeekLines(box, transport, lines)
  // The line being sung is brought to the line, unless a hand has just put the words somewhere.
  // On opening, the words are at the song's place from the first: the hand that has just
  // opened the page (the wheel turned to Lyrics, its key pressed) is not one that put them
  // anywhere.
  const opened = useRef(false)
  // Nor does it hold the words afterwards: only a hand on them since the page opened does.
  const since = useRef(performance.now())
  useEffect(() => {
    const follow = (whatever = false) => {
      if (!whatever && handAt() > since.current && performance.now() - handAt() < HOLD_MS) return
      focusOn(box.current?.querySelector(`[data-line="${Math.max(0, index)}"]`))
    }
    if (!opened.current && index >= 0) {
      opened.current = true
      follow(true)
      // And again once the page has been looked over and the wheel given its first row.
      const soon = setTimeout(() => { follow(true); since.current = performance.now() }, 80)
      return () => clearTimeout(soon)
    }
    follow()
    // And once a hand that held them has been off them long enough.
    const again = setTimeout(follow, HOLD_MS + 50)
    return () => clearTimeout(again)
  }, [index])
  // A press on a line sends the song there, and the line is brought to the line of the screen:
  // the press put the wheel on that row without moving the list, and is not a hand holding
  // the words where they are.
  useEffect(() => {
    const el = box.current
    if (!el) return undefined
    let soon = 0
    const release = () => {
      since.current = performance.now() + 1
      clearTimeout(soon)
      soon = setTimeout(() => focusOn(el.querySelector('[data-at="now"]')), 0)
    }
    el.addEventListener('lyrics-release', release)
    return () => { clearTimeout(soon); el.removeEventListener('lyrics-release', release) }
  }, [])
  return (
    <div className="c3-window-body c3-lens c3-lyrics-timed" ref={box}>
      {lines.map(([, words], i) => (
        // The line being sung is where the song already is: a press on it is kept from the page.
        <button key={i} type="button" className="c3-lens-row c3-lyric" data-line={i} data-long={words.length > LONG_LINE ? '' : undefined} data-at={i === index ? 'now' : i < index ? 'past' : undefined} data-autofocus={i === Math.max(0, index) ? '' : undefined}
                onClickCapture={i === index ? (event) => event.stopPropagation() : undefined}>
          {/* An empty line is a break in the singing. */}
          <span className="c3-row-text"><span className="c3-row-title">{words || '♪'}</span></span>
        </button>
      ))}
    </div>
  )
}

// The credit line, its LRCLIB a link to the site. Every translation keeps the name as is, so
// the link is cut out of whatever the sentence around it says.
function Credit({ text }) {
  const at = text.indexOf('LRCLIB')
  if (at < 0) return text
  return <>{text.slice(0, at)}<a href="https://lrclib.net/" target="_blank" rel="noopener noreferrer" data-c3-skip="">LRCLIB</a>{text.slice(at + 6)}</>
}
