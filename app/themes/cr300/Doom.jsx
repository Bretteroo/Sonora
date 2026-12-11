import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { api } from '../../frontend/src/lib/api.js'
import { withBase } from '../../frontend/src/lib/base.js'
import { Busy } from './kit.jsx'
import { Page } from './pages.jsx'
import * as G from './glyphs.jsx'

// Doom, on the controller's screen. The game is a separate program under its own license
// (app/doom, the GNU GPL), shown here in a frame of its own: this page sends it the wheel and the
// keys and the volume as messages, and is told when it is ready, quit, or failed. Nothing else
// passes between the two.
//
// None of the game is Sonora's to carry. Its data file, from the shareware release, is fetched by
// the Sonora server from the Internet Archive the first time, once the reader has agreed to it,
// and kept there.

export const DOOM_TITLE = 'Doom'
const PAGE = '/doom/index.html'
// Where the shareware data file's terms are set out, with the statement that it may be passed on.
const TERMS = 'https://sources.debian.org/src/doom-wad-shareware/1.9.fixed-5/debian/copyright'

// A sentence with the words in square brackets made a link. Every translation brackets its own
// words for them.
function Linked({ text, href }) {
  const m = /^([^[]*)\[([^\]]*)\](.*)$/s.exec(text)
  if (!m) return text
  return <>{m[1]}<a href={href} target="_blank" rel="noopener noreferrer" data-c3-skip="">{m[2]}</a>{m[3]}</>
}

// What each key of the case does in the game, for the two strips beside the picture.
const LEFT = [['Back', 'c3.doom.menu'], ['Home', 'c3.doom.leave'], ['Gear', 'c3.doom.weapon']]
const RIGHT = [['Wheel', 'c3.doom.turn'], ['Ok', 'c3.doom.fire'], ['Previous', 'c3.doom.back'], ['PlayPause', 'c3.doom.forward'], ['Next', 'c3.doom.use']]

function Legend({ rows, side, t }) {
  return (
    <ul className="c3-doom-legend" data-side={side} aria-hidden="true">
      {rows.map(([glyph, key]) => {
        const Glyph = G[glyph]
        return <li key={key}>{Glyph ? <Glyph size={15} /> : <i className="c3-doom-dot" data-kind={glyph.toLowerCase()} />}<span>{t(key)}</span></li>
      })}
    </ul>
  )
}

/**
 * `bridge`: a ref the case's keys reach the game through while it runs: `pad(name, down)` for a
 * key by what it does, `turn(steps)` for the wheel, `key(code, down)` for the desk's keyboard,
 * `hold(on)` to pause the game while the controller asks something.
 * It is null whenever no game is on the screen, and the keys are then the controller's own.
 */
export function DoomProgram({ bridge, level = 100, muted = false, onRunning = null, onLeave, onName = null, covered = false }) {
  const { t } = useI18n()
  const [status, setStatus] = useState(null)
  const [asked, setAsked] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState('')
  const [host, setHost] = useState(null)
  const mark = useRef(null)
  const frame = useRef(null)

  useEffect(() => {
    let live = true
    api.doomStatus().then((s) => { if (live) setStatus(s) }).catch(() => { if (live) setStatus({ program: false }) })
    return () => { live = false }
  }, [])
  // While the server fetches the data file, it is asked how far it has got.
  const fetching = status?.state === 'fetching'
  useEffect(() => {
    if (!fetching) return undefined
    const id = setInterval(() => { api.doomStatus().then(setStatus).catch(() => {}) }, 700)
    return () => clearInterval(id)
  }, [fetching])
  useEffect(() => { setHost(mark.current?.closest('.c3-oled') || null) }, [])

  const playing = Boolean(status?.program && status?.wad) && !failed
  const send = (message) => frame.current?.contentWindow?.postMessage(message, window.location.origin)
  const sendRef = useRef(send)
  sendRef.current = send
  useEffect(() => {
    if (!playing) return undefined
    const heard = (event) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return
      const say = event.data?.doom
      if (say === 'ready') setReady(true)
      else if (say === 'quit') onLeaveRef.current?.()
      // A saved game is being named (the name as it stands), or no longer is.
      else if (say === 'name') onNameRef.current?.(event.data.on ? String(event.data.text || '') : null)
      else if (say === 'error') setFailed(event.data.text === 'wad' ? 'wad' : 'engine')
    }
    window.addEventListener('message', heard)
    return () => window.removeEventListener('message', heard)
  }, [playing])
  const onLeaveRef = useRef(onLeave)
  onLeaveRef.current = onLeave
  const onNameRef = useRef(onName)
  onNameRef.current = onName
  useEffect(() => {
    if (!playing || !ready) return undefined
    bridge.current = {
      pad: (name, down) => sendRef.current({ doom: 'pad', name, down }),
      turn: (steps) => sendRef.current({ doom: 'turn', steps }),
      key: (code, down) => sendRef.current({ doom: 'key', code, down }),
      // Held: the game is paused, if a level is being played, until it is let go.
      hold: (on) => sendRef.current({ doom: 'hold', on }),
      // The name typed for a saved game, or null where the typing was given up.
      name: (text) => sendRef.current({ doom: 'name', text }),
    }
    onRunning?.(true)
    return () => { bridge.current = null; onRunning?.(false) }
  }, [playing, ready, bridge]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready) send({ doom: 'volume', level: level / 100, muted }) }, [ready, level, muted]) // eslint-disable-line react-hooks/exhaustive-deps

  const fetchNow = () => { setAsked(true); api.doomFetch().then(setStatus).catch(() => setStatus((s) => ({ ...s, state: 'failed', error: 'network' }))) }
  const cancel = { key: 'cancel', label: t('common.cancel'), onPick: onLeave }

  let page = null
  if (!status) page = <Page title={DOOM_TITLE} onClose={onLeave}><Busy /></Page>
  else if (!status.program || failed === 'engine') page = <Page title={DOOM_TITLE} text={t('c3.doom.unavailable')} options={[{ key: 'ok', label: t('common.ok'), onPick: onLeave, focus: true }]} onClose={onLeave} />
  else if (fetching) page = <Page title={DOOM_TITLE} onClose={onLeave}><Busy label={t('c3.doom.fetching')} /></Page>
  else if (!status.wad && (status.state === 'failed' || failed === 'wad') && asked) page = <Page title={DOOM_TITLE} text={t('c3.doom.failed')} options={[{ key: 'again', label: t('c3.doom.again'), onPick: fetchNow, focus: true }, cancel]} onClose={onLeave} />
  else if (!status.wad) page = (
    <Page title={DOOM_TITLE} options={[{ key: 'get', label: t('c3.doom.download'), onPick: fetchNow, focus: true }, cancel]} onClose={onLeave}>
      <p>{t('c3.doom.ask')}</p>
      {t('c3.doom.askMore').split('\n').map((line, i) => <p key={i} className="c3-doom-terms"><Linked text={line} href={TERMS} /></p>)}
    </Page>
  )

  return (
    <>
      <span ref={mark} hidden />
      {page}
      {playing && host && createPortal(
        <div className="c3-doom" data-c3-skip data-ready={ready || undefined} data-covered={covered || undefined}>
          <Legend rows={LEFT} side="l" t={t} />
          <iframe ref={frame} className="c3-doom-frame" title={DOOM_TITLE} src={withBase(`${PAGE}?wad=${encodeURIComponent(withBase(status.version ? `/api/doom/wad?v=${status.version}` : '/api/doom/wad'))}`)} allow="autoplay" />
          <Legend rows={RIGHT} side="r" t={t} />
          {!ready && <div className="c3-doom-wait"><Busy /></div>}
        </div>, host)}
    </>
  )
}
