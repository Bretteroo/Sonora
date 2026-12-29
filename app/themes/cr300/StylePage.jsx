import React, { useEffect, useState } from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { Window, WindowBar, Row } from './kit.jsx'
import { useFocus } from './focus.js'
import { usePrefs, writePref, tryStyle, useTriedStyle } from './prefs.js'
import { STYLES, styleOf, swatchOf, paintOf } from './styles.js'
import { crossfade } from './fade.js'
import { fetchPicture } from './pictures.js'
import { Page } from './pages.jsx'

// Controller Settings > Style: the four kinds of style, dark, light, dark in motion, and light in
// motion, each a row that opens a page of its own styles.
// On a kind's page the screen puts on the style the wheel is on, a moment after the wheel comes
// to rest there, so each can be looked at on the very page it is chosen from. A press keeps it;
// Back goes up to the four kinds and leaves the screen as it was. At the left, the name of the
// style the wheel is on, a line on what it shows, its ground, and its highlight, and a line for a
// style whose highlight changes with the music.

// How long the wheel rests on a style before the screen wears it: a turn through the list
// does not flash each one by.
const REST_MS = 140
// How long it waits after that for a style's picture to be fetched (pictures.js), before the screen
// goes over to the style without it.
const FETCH_MS = 500

// The four kinds, each with its own page.
const GROUPS = [
  { head: 'common.appearanceDark', tone: 'dark', moves: false },
  { head: 'common.appearanceLight', tone: 'light', moves: false },
  { head: 'c3.style.darkMotion', tone: 'dark', moves: true },
  { head: 'c3.style.lightMotion', tone: 'light', moves: true },
]
const groupOf = (style) => GROUPS.find((group) => group.tone === style.tone && group.moves === Boolean(style.motion))

// The first page: a row for each kind. The row of the kind the screen wears names its style and
// is where the wheel starts. A style kept on a kind's page closes both pages.
export default function StyleMenu({ onClose }) {
  const { t } = useI18n()
  const prefs = usePrefs()
  const kept = styleOf(prefs.style)
  const [open, setOpen] = useState(null)
  return (
    <>
      <Page title={t('c3.set.style')} list onClose={onClose}>
        {GROUPS.map((group) => (
          <Row key={group.head} title={t(group.head)} sub={groupOf(kept) === group ? kept.name : ''} aria-haspopup="menu"
               data-autofocus={groupOf(kept) === group ? '' : undefined} trail={<span className="c3-dirtag">›</span>}
               onClick={() => setOpen(group)} />
        ))}
      </Page>
      {open && <StylePage group={open} onBack={() => setOpen(null)} onDone={onClose} />}
    </>
  )
}

// A kind's page: its styles as a list, by name.
function StylePage({ group, onBack, onDone }) {
  const { t } = useI18n()
  const prefs = usePrefs()
  const kept = styleOf(prefs.style).id
  const { el } = useFocus()
  const styles = STYLES.filter((style) => groupOf(style) === group)
  const start = styles.some((style) => style.id === kept) ? kept : styles[0]?.id
  const on = styleOf(el?.closest?.('.c3-style-list > button')?.getAttribute('data-value') || start)
  const tried = useTriedStyle()
  useEffect(() => {
    const next = on.id === kept ? '' : on.id
    // Already worn: nothing to fade, and a copy laid over the page would only ghost its title.
    if (next === tried) return undefined
    let left = false
    const timer = setTimeout(async () => {
      const paint = paintOf(on)
      if (paint) await Promise.race([fetchPicture(paint.picture), new Promise((done) => { setTimeout(done, FETCH_MS) })])
      if (left) return
      // One style fades into the next, as one page does into another.
      crossfade({ sure: true })
      tryStyle(next)
    }, REST_MS)
    return () => { left = true; clearTimeout(timer) }
  }, [on.id, kept, tried])
  useEffect(() => () => tryStyle(''), [])
  const keep = (id) => { if (id !== kept) writePref('style', id); onDone() }
  const row = (style) => (
    <button key={style.id} type="button" role="menuitemradio" aria-checked={style.id === kept} data-value={style.id}
            aria-description={t(`c3.style.about.${style.id}`)}
            data-autofocus={style.id === start ? '' : undefined} onClick={() => keep(style.id)}>
      <i className="c3-style-chip" aria-hidden="true" style={{ '--chip-ground': style.ground, '--chip-mark': swatchOf(style.id) }} />
      <span>{style.name}</span>
      {style.id === kept && <i className="c3-choice-dot" aria-hidden="true" />}
    </button>
  )
  return (
    <Window kind="dialog" title={t(group.head)} onClose={onBack} className="c3-choice c3-stylepage">
      <WindowBar title={t(group.head)} onClose={onBack} />
      <div className="c3-choice-detail c3-style-detail" aria-hidden="true">
        <p className="c3-style-name">{on.name}</p>
        <p className="c3-style-about">{t(`c3.style.about.${on.id}`)}</p>
        <span className="c3-style-swatches">
          <i style={{ background: on.ground }} /><i style={{ background: on.ink }} /><i style={{ background: swatchOf(on.id) }} />
        </span>
        {!on.accent && <p className="c3-style-note">{t('c3.style.cover')}</p>}
      </div>
      <div className="c3-choice-list c3-style-list c3-lens" role="menu">
        {styles.map(row)}
      </div>
    </Window>
  )
}
