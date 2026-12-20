import React, { useEffect, useState } from 'react'
import { api } from '../../frontend/src/lib/api.js'
import { providerIdOf } from '../../frontend/src/lib/items.js'
import { ratingGlyph } from '../../frontend/src/lib/ratingGlyph.js'
import { useSystem } from '../../frontend/src/lib/store.jsx'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { MenuItem } from './ui.jsx'
import { Heart } from './icons.jsx'

// All track menus share the current player's action when the URI matches.
// Otherwise each menu addresses its own song, room and Spotify account.
export const SpotifyContext = React.createContext(null)

// A queue row's id is its *position*. Only the provider id identifies a
// song across queue, library and player. Albums and episodes are different
// Spotify library operations.
export function spotifyTrack(id) {
  return /^spotify:track:[a-z0-9]+$/i.test(id || '')
}

// The player gets both the save and remove commands from Spotify. Only
// expose the unselected heart as a save action, even after a rapid skip.
export function spotifyHeart(transport, provider, buttons) {
  const id = provider?.item_id
  const playing = providerIdOf(transport?.track_uri)
  if (!transport?.service_id || !spotifyTrack(id) || (playing && id !== playing) || provider.borrowed) return null
  const heart = buttons.find((b) => ratingGlyph(b.icon).family === 'HEART' && !b.inert && b.skip !== 'ALWAYS')
  if (!heart) return null
  const saved = ratingGlyph(heart.icon).selected || provider.properties?.isHearted === '1'
  return { button: heart, saved }
}

export function LikedHeart({ saved }) {
  return <Heart className="sf-spotify-heart" data-saved={saved || undefined} aria-hidden="true" />
}

// A library or queue menu can name a different track and account from
// the one playing. Ask for that item's state and only ever submit Add.
export function SpotifyMenuItem({ item, zone, onClose }) {
  const { playing, onSaved } = React.useContext(SpotifyContext)
  const { actions } = useSystem()
  const { t } = useI18n()
  const uri = item.uri || ''
  const id = providerIdOf(uri) || item.id
  const sid = Number(/[?&]sid=(\d+)/.exec(uri)?.[1] || item.service_id || item.service)
  const account = /[?&]sn=(\d+)/.exec(uri)?.[1] || ''
  const current = playing && playing.zone === zone && uri && playing.uri === uri ? playing : null
  const eligible = Boolean(zone && sid && spotifyTrack(id))
  const lookup = eligible && !current
  const [meta, setMeta] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!lookup) return undefined
    let canceled = false
    setMeta(null)
    api.serviceItem(sid, id, zone, account)
      .then((r) => { if (!canceled) setMeta(r) })
      .catch(() => { if (!canceled) setMeta({}) })
    return () => { canceled = true }
  }, [lookup, id, sid, zone, account])
  if (current) {
    return (
      <MenuItem icon={<LikedHeart saved={current.saved} />} disabled={!current.save}
                onSelect={() => { onClose(); current.save() }}>{current.label}</MenuItem>
    )
  }
  if (!eligible || meta?.borrowed || meta?.can_add_to_favorites === false) return null
  const saved = meta?.properties?.isHearted === '1'
  const save = async () => {
    if (busy || saved) return
    setBusy(true)
    const result = await actions.serviceFavorite(sid, { item: id, zone, account, favorite: true })
    setBusy(false)
    if (result?.ok) {
      onSaved(id)
      onClose()
    }
  }
  return (
    <MenuItem icon={<LikedHeart saved={saved} />} disabled={!meta || saved || busy} onSelect={save}>
      {t(saved ? 'sf.spotify.saved' : 'sf.spotify.add')}
    </MenuItem>
  )
}
