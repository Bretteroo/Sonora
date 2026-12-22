import { isPlayableLeaf } from '../../frontend/src/lib/items.js'

export const LIBRARY_PLAYABLE_CATEGORIES = ['A:ALBUMARTIST', 'A:ALBUM', 'A:COMPOSER', 'A:GENRE', 'A:TRACKS']

export function canPlayBrowseItem(item, isLibraryObject = false) {
  return item.available !== false && item.can_play !== false &&
    Boolean(item.uri || (isLibraryObject && item.is_container))
}

export const canOpenBrowseItem = (item) => item.available !== false && item.is_container &&
  item.can_enumerate !== false && !isPlayableLeaf(item)

export const canOpenSearchResult = (item) => item.available !== false &&
  (item.kind === 'favorite' ? Boolean(item.browse_id && item.service_id) : canOpenBrowseItem(item))

export const isUsableSearchResult = (item) => canPlayBrowseItem(item) || canOpenSearchResult(item)

export function browseRowActions(item, {
  search = false, atLibrary = false, isLibraryObject = false, atRecentlyPlayed = false,
  queueable = false, canPlayIn, isSavedFavorite, removal, position, total,
} = {}) {
  const actions = []
  const playable = canPlayBrowseItem(item, isLibraryObject)
  const canQueue = playable && (queueable || (isLibraryObject && item.is_container))

  if (!atLibrary || LIBRARY_PLAYABLE_CATEGORIES.includes(item.id)) {
    if (playable) actions.push({ id: 'now' })
    if (canQueue) actions.push({ id: 'next' }, { id: 'add' }, { id: 'replace' })

    // A provider's own Favorites policy is separate from saving a Sonos Favorite.
    if (atRecentlyPlayed) {
      actions.push({ id: 'favorite', disabled: !playable })
    } else if (removal !== 'remove' && !(search && item.kind === 'favorite') && (playable || item.favorite_uri)) {
      actions.push({ id: isSavedFavorite?.(item) ? 'unfavorite' : 'favorite' })
    }

    if (canQueue || atRecentlyPlayed) actions.push({ id: 'addToPlaylist', disabled: !canQueue })
    if (playable && canPlayIn?.(item)) actions.push({ id: 'playIn' })
  }

  if (removal === 'remove') actions.push({ id: 'rename' }, { id: 'remove' })
  if (removal === 'deletePlaylist') actions.push({ id: 'renamePlaylist' }, { id: 'deletePlaylist' })
  if (position !== undefined) {
    actions.push({ id: 'moveDown', disabled: position >= total }, { id: 'moveUp', disabled: position <= 1 })
  }
  if (removal === 'removeFromPlaylist') actions.push({ id: 'removeFromPlaylist' })
  return actions
}
