import { useLayoutEffect, useState } from 'react'
import { useSystem } from './store.jsx'
import { useI18n } from '../i18n/index.jsx'
import { providerIdOf } from './items.js'
import { ratingGlyph } from './ratingGlyph.js'
import { useOptimisticRatings } from './optimisticRatings.js'
import { useRatingsSlot } from './ratingsSlot.js'

// A service's reaction buttons for a playing bar: the same ones, working the same way, as in
// the theme's full player. `provider` and `refresh` are the theme's own lookup of what plays.
// Each button comes with `title`, `selected` (the rating is given), and `press`.
export function useBarRatings({ zone, provider, refresh, onMessage }) {
  const { actions } = useSystem()
  const { t } = useI18n()
  const tr = zone?.transport || {}
  const offered = (provider?.ratings || []).filter((b) => b.icon)
  const rate = async (button) => {
    // A lit button the service gives no way back from does nothing.
    const item = provider?.item_id || tr.item_id || providerIdOf(tr.track_uri)
    if (button.inert || !item) return false
    const result = await actions.rateItemById(zone.uuid, tr.service_id, item, button.id)
    if (result?.ok) { onMessage?.(result.message || button.message || ''); refresh() }
    return result?.ok
  }
  const { ratings, press } = useOptimisticRatings(offered, `${zone?.uuid}|${tr.track_uri || ''}`)
  // Between two songs of one service the last buttons hold their place, unseen, so the song's
  // name beside them does not spread out and close up again at every song.
  const slot = useRatingsSlot(offered, !provider && Boolean(tr.service_id))
  const buttons = !slot.open ? [] : (slot.shown ? ratings : slot.buttons).map((button) => ({
    ...button,
    title: button.inert ? t('rating.cannotUndo', { service: tr.service_name || '' }) : (button.label || ''),
    selected: ratingGlyph(button.icon).selected,
    press: () => press(button, rate),
  }))
  return { shown: slot.shown, buttons }
}

// Whether the bar is wide enough for them. A narrow one keeps its room for the song's name, and
// the buttons are in the full player.
export function useWideBar(ref, least) {
  const [wide, setWide] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const note = () => setWide(el.offsetWidth >= least)
    note()
    const observer = new ResizeObserver(note)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, least])
  return wide
}
