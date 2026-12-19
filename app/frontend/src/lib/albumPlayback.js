import { playTarget } from './browserRoom.js'

// The album header and a track's own play gesture load the same queue. The
// track menu and checked rows still act on just the selection.
export function albumPlayback({ actions, activeZone, node, items, offset = 0, checked,
                                queueEdited, setReplaceAsk, onQueueReplaced, onPlayed }) {
  const playAlbum = (shuffle, track = null) => {
    if (!node.hzone || !node.uri) return
    const room = playTarget(activeZone, node.hzone)
    const play = async () => {
      onQueueReplaced?.()
      await actions.setAlbumShuffle(room, shuffle, Boolean(track))
      const done = await actions.setSource(room, {
        uri: node.uri, metadata: node.metadata || '', service: node.service, replace: true,
        ...(activeZone?.local ? { from_zone: node.hzone, start: track?.id || '' }
                              : track ? { start_track: track.number } : {}),
      })
      if (done) onPlayed?.({ title: node.title, art: node.art })
      return done
    }
    if (queueEdited) { setReplaceAsk({ play }); return }
    return play()
  }

  // Use the original service order, even after filtering or scrolling. The
  // browser resolves a track by service id; a speaker seeks by queue number.
  const fromTrack = (item) => {
    if (node.kind !== 'album' || !node.uri || !node.hzone || !item.uri || item.is_container
        || item.can_play === false || item.available === false || checked?.has(item.id)
        || (item.item_type || item.kind || 'track') !== 'track'
        || (activeZone?.local && !item.id)) return null
    if (activeZone?.uuid && playTarget(activeZone, node.hzone) !== activeZone.uuid) return null
    const index = items.indexOf(item)
    if (index < 0) return null
    return () => playAlbum(false, { id: item.id, number: offset + index + 1 })
  }
  return { playAlbum, fromTrack }
}
