import './shared.css'
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useI18n, LANGUAGES } from '../i18n/index.jsx'
import { useTheme, APPEARANCES, appearancesOf, thumbnailFor, fadeThemeChange } from '../lib/theme.jsx'
import { api } from '../lib/api.js'
import AskCard from './AskCard.jsx'
import { DEFAULT_THEME } from '../../../themes/index.js'

// The one theme chooser, worn by every settings page.
//
// Language, then the theme, then -- only where the theme in the list has both
// a light and a dark variant -- three buttons in a pill for light, dark and
// system. A theme with one look shows no pill at all and is never described
// as having none: the buttons' presence is the whole of what is said about it
// (user's order and rule). Under that, the still of the chosen
// theme with its name, version, description, and Apply beside it, and last a
// Manage Themes heading over installing and deleting.
//
// A theme is not swapped under the reader as they browse the list; the choice
// is held here and applied when they say so. The appearance buttons are not
// held back that way -- they are the appearance setting itself, and pressing
// one swaps the still so the reader sees what they chose.
//
// Each shell passes its own class names, so the chooser sits in the Windows
// dialog, Sonofuture's sheet and the web page in each one's own dress while
// the arrangement stays the same everywhere.
function DefaultRow({ c, label, hint, children }) {
  return (
    <div className={c.field}>
      <span className={c.label}>{label}</span>
      {children}
      {hint && <p className={c.hint}>{hint}</p>}
    </div>
  )
}

// `changed` marks settings of the theme's own beside the chooser that took
// effect as they were pressed: Apply is offered for them too, since a reader
// who changed something looks for it, and `onApply` tells the page it was.
//
// `Action` draws what can be done as a row of the shell's own, after the still,
// for one whose still is only to be read (CR300, worked by a wheel that never
// reaches it): Apply and a waiting update, each while there is one. `Ask` is
// that shell's own question, for the same reason.
export default function ThemeChooser({ classes = {}, title = null, Field = null, Select = 'select',
                                       changed = false, onApply = null, Action = null, Ask = null }) {
  const { themes, themeId, selectTheme, reloadThemes, appearance, setAppearance, theme,
          systemDark } = useTheme()
  const { t, language, selectLanguage } = useI18n()
  const [pending, setPending] = useState(themeId)
  // The appearance is held back with the theme rather than applied as it is
  // pressed. Pressing Dark used to turn the running interface dark under the
  // reader while they were still deciding; now it only changes the still, and
  // what Apply puts on.
  const [pendingAppearance, setPendingAppearance] = useState(appearance)
  const [error, setError] = useState('')
  const file = useRef(null)
  useEffect(() => { setPending(themeId) }, [themeId])
  // Someone else may change the setting while this is open -- another window,
  // another settings page -- and the buttons should say what is true.
  useEffect(() => { setPendingAppearance(appearance) }, [appearance])
  const chosen = themes.find((entry) => entry.id === pending)
  // The still shows what Apply would put on: the theme being considered, in
  // the appearance being considered.
  const shot = thumbnailFor(chosen || theme, pendingAppearance, systemDark)
  const variants = appearancesOf(chosen || theme)
  const hasBoth = variants.includes('light') && variants.includes('dark')
  const unchanged = pending === themeId && (!hasBoth || pendingAppearance === appearance)

  // A new still fades in over the old one rather than cutting to it. The old
  // picture is copied in beside the new one, in the same place and wearing
  // the same styles (it is the same kind of element in the same parent), and
  // fades away once the new one has loaded. Out of the layout, so no theme's
  // arrangement of the preview has to know.
  const shotRef = useRef(null)
  const lastShot = useRef(shot)
  useLayoutEffect(() => {
    const before = lastShot.current
    lastShot.current = shot
    const img = shotRef.current
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!img || !before || !shot || before === shot || still || !img.offsetParent) return undefined
    const ghost = img.cloneNode()
    ghost.removeAttribute('alt')
    ghost.setAttribute('aria-hidden', 'true')
    ghost.src = before
    Object.assign(ghost.style, {
      position: 'absolute', margin: '0', pointerEvents: 'none',
      left: `${img.offsetLeft}px`, top: `${img.offsetTop}px`,
      width: `${img.offsetWidth}px`, height: `${img.offsetHeight}px`,
    })
    img.after(ghost)
    // offsets come in whole pixels; the still may sit between two
    const r = img.getBoundingClientRect(), g = ghost.getBoundingClientRect()
    ghost.style.left = `${img.offsetLeft + r.left - g.left}px`
    ghost.style.top = `${img.offsetTop + r.top - g.top}px`
    let gone = false
    const fade = () => {
      if (gone) return
      gone = true
      const run = ghost.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease' })
      if (run) run.finished.then(() => ghost.remove(), () => ghost.remove())
      else ghost.remove()
    }
    if (img.complete && img.naturalWidth) fade()
    else {
      img.addEventListener('load', fade, { once: true })
      img.addEventListener('error', fade, { once: true })
    }
    return () => { gone = true; ghost.remove() }
  }, [shot])

  // The theme list is as wide as its longest name, in every theme: each one
  // draws its own list, so the name is measured in the list's own font,
  // spacing and case, and the list's padding and arrow are added to it.
  const fitId = useId()
  useLayoutEffect(() => {
    // Measured again once the theme's fonts have arrived: just after a theme
    // is put on, its font may still be loading, and a name measured in the
    // stand-in came out wider than the theme draws it.
    let gone = false
    const fit = () => {
      if (gone) return
      const box = document.querySelector(`[data-fit-list="${CSS.escape(fitId)}"]`)
      if (!box) return
      box.style.minWidth = ''
      const text = box.querySelector('[class*="select-label"], [class*="select-value"]') || box
      const style = window.getComputedStyle(text)
      const canvas = document.createElement('canvas').getContext('2d')
      if (!canvas) return
      canvas.font = style.font || `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      const spacing = parseFloat(style.letterSpacing) || 0
      const upper = style.textTransform === 'uppercase'
      const widest = Math.max(0, ...themes.map((entry) => {
        const name = upper ? String(entry.name || '').toUpperCase() : String(entry.name || '')
        return canvas.measureText(name).width + spacing * name.length
      }))
      // What the list has beside its text: a custom list's padding and arrow
      // around its label, or a native select's padding and its own arrow.
      const boxStyle = window.getComputedStyle(box)
      const chrome = text === box
        ? (parseFloat(boxStyle.paddingLeft) || 0) + (parseFloat(boxStyle.paddingRight) || 0) + 28
        : box.getBoundingClientRect().width - text.getBoundingClientRect().width
      // never past its row, though: on a phone the longest name may not fit
      box.style.minWidth = `min(${Math.ceil(widest + chrome + 2)}px, 100%)`
    }
    fit()
    document.fonts?.ready.then(fit)
    document.fonts?.addEventListener?.('loadingdone', fit)
    return () => { gone = true; document.fonts?.removeEventListener?.('loadingdone', fit) }
  }, [themes, language, fitId])

  // A file for a theme already installed is offered as its replacement, held
  // here with what the server said of the two versions.
  const [offer, setOffer] = useState(null)
  const install = async (picked, replace = false) => {
    if (!picked) return
    setError('')
    setOffer(null)
    try {
      const answer = await api.installTheme(picked, replace)
      await reloadThemes?.()
      if (answer?.theme?.id) setPending(answer.theme.id)
    } catch (exc) {
      if (exc?.kind === 'theme_installed') setOffer({ file: picked, ...exc.detail })
      else setError(exc?.message || String(exc))
    }
  }
  const [deleting, setDeleting] = useState(false)
  const remove = async () => {
    setDeleting(false)
    if (!chosen?.installed) return
    setError('')
    try {
      if (themeId === chosen.id) selectTheme(DEFAULT_THEME)
      await api.deleteTheme(chosen.id)
      await reloadThemes?.()
      setPending(themeId === chosen.id ? DEFAULT_THEME : themeId)
    } catch (exc) {
      setError(exc?.message || String(exc))
    }
  }

  const apply = () => {
    onApply?.()
    if (unchanged) return
    fadeThemeChange(() => {
      if (hasBoth && pendingAppearance !== appearance) setAppearance(pendingAppearance)
      if (pending !== themeId) selectTheme(pending, { land: true })
    })
  }
  const offered = offer && t({ newer: 'desk.prefs.themeReplaceNewer', older: 'desk.prefs.themeReplaceOlder' }[offer.change] || 'desk.prefs.themeReplaceSame',
    { name: offer.name, installed: offer.installed, version: offer.version })

  const c = {
    field: 'dk-field', label: '', select: '', button: 'dk-win-btn', primary: 'dk-win-btn',
    preview: 'dk-theme-preview', version: 'dk-theme-version', blurb: 'dk-theme-blurb',
    noshot: 'dk-theme-noshot', actions: 'dk-theme-actions', error: 'dk-add-error', hint: 'dk-theme-hint',
    manage: 'dk-theme-manage',
    ...classes,
  }
  // A shell may hand over its own labeled-field component; the default is
  // the desktop dialog's label-over-control pair. The default is a component
  // of its own, defined once below: written inline here it was a new kind of
  // component on every render, so React rebuilt each row, the theme list with
  // it, on every tick of a playing track, and an open list closed by itself
  // (Firefox on Ubuntu, a Plex album playing to This browser).
  const Row = Field || DefaultRow
  const rowProps = Field ? {} : { c }
  return (
    <>
      {title && <h3>{title}</h3>}
      <Row {...rowProps} label={t('common.language')}>
        {/* A shell may bring its own dropdown that takes <option>s. */}
        <Select className={c.select} value={language} onChange={(e) => selectLanguage(e.target.value)}>
          {LANGUAGES.map((lang) => <option key={lang.code} value={lang.code}>{lang.name}</option>)}
        </Select>
      </Row>
      <Row {...rowProps} label={t('common.theme')}>
        <Select className={c.select} value={pending} onChange={(e) => setPending(e.target.value)}
                data-fit-list={fitId} style={{ maxWidth: '100%' }}>
          {themes.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </Select>
      </Row>
      {hasBoth && (
        <Row {...rowProps} label={t('common.appearance')}>
          <span className="theme-pill" role="group" aria-label={t('common.appearance')}>
            {APPEARANCES.map((mode) => (
              <button key={mode} type="button" aria-pressed={pendingAppearance === mode}
                      onClick={() => setPendingAppearance(mode)}>
                {t(`common.appearance${mode[0].toUpperCase()}${mode.slice(1)}`)}
              </button>
            ))}
          </span>
        </Row>
      )}
      <div className={c.preview}>
        {shot
          ? <img ref={shotRef} src={shot} alt={t('desk.prefs.themeShot', { theme: chosen?.name || pending })} width={320} height={200} />
          : <span className={c.noshot}>{t('desk.prefs.themeNoShot')}</span>}
        <div className="theme-about">
          <p className={c.version}>
            {chosen?.name || pending}
            {chosen?.installed && <em> {t('desk.prefs.themeInstalled')}</em>}
            {chosen?.version && (
              <span className="theme-version-num">
                {t('desk.prefs.themeVersion', { version: chosen.version })}
                {chosen.update && <>{' '}{Action ? <span className="theme-update-said">{t('desk.prefs.themeUpdate')}</span>
                  : <a className="theme-update" href={chosen.repository} target="_blank" rel="noopener noreferrer">{t('desk.prefs.themeUpdate')}</a>}</>}
              </span>
            )}
          </p>
          {chosen?.description && <p className={c.blurb}>{chosen.description}</p>}
          {/* Apply commits both, and is offered whenever either differs. The
              appearance is only worth committing where the theme in hand has
              two ways up: a theme with one look would otherwise change the
              setting for whatever is worn next. */}
          {!Action && <button type="button" className={`${c.primary} theme-apply`} data-default="true"
                  disabled={!changed && unchanged} onClick={apply}>{t('common.apply')}</button>}
        </div>
      </div>
      {Action && (changed || !unchanged) && <Action kind="apply" label={t('common.apply')} shown={chosen?.name || ''} onClick={apply} />}
      {Action && chosen?.update && (
        <Action kind="update" label={t('desk.prefs.themeUpdate')} shown={t('desk.prefs.themeVersion', { version: chosen.update })}
                onClick={() => window.open(chosen.repository, '_blank', 'noopener')} />
      )}
      {Ask && offer && <Ask title={offered} action={t('desk.prefs.themeReplace')} onConfirm={() => install(offer.file, true)} onClose={() => setOffer(null)} />}
      {Ask && deleting && chosen?.installed && (
        <Ask title={t('desk.prefs.themeDeleteAsk', { name: chosen.name })} body={t('desk.prefs.themeDeleteSay')}
             action={t('desk.prefs.themeDelete')} onConfirm={remove} onClose={() => setDeleting(false)} />
      )}
      {!Ask && deleting && chosen?.installed && (
        <AskCard title={t('desk.prefs.themeDeleteAsk', { name: chosen.name })} lines={[t('desk.prefs.themeDeleteSay')]}
                 choices={[{ label: t('desk.prefs.themeDelete'), onChoose: remove },
                           { label: t('common.cancel'), onChoose: () => setDeleting(false) }]} />
      )}
      <div className={c.manage}>
        <h4>{t('desk.prefs.manageThemes')}</h4>
        {error && <p className={c.error}>{error}</p>}
        {!Ask && offer && (
          <div className="theme-offer" role="group">
            <p>{offered}</p>
            <div className={c.actions}>
              <button type="button" className={c.primary} autoFocus onClick={() => install(offer.file, true)}>{t('desk.prefs.themeReplace')}</button>
              <button type="button" className={c.button} onClick={() => setOffer(null)}>{t('common.cancel')}</button>
            </div>
          </div>
        )}
        <div className={c.actions}>
          <button type="button" className={c.button} onClick={() => file.current?.click()}>{t('desk.prefs.themeUpload')}</button>
          <button type="button" className={c.button} disabled={!chosen?.installed}
                  title={chosen?.installed ? undefined : t('desk.prefs.themeBuiltIn')}
                  onClick={() => setDeleting(true)}>{t('desk.prefs.themeDelete')}</button>
          <input ref={file} type="file" accept="application/zip,.zip" hidden
                 onChange={(event) => { install(event.target.files?.[0]); event.target.value = '' }} />
        </div>
      </div>
    </>
  )
}
