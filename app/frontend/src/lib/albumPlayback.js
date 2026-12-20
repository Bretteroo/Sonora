import { playTarget } from './browserRoom.js'

// A page a speaker plays as a station, not a queue: Amazon Prime lists an album as one of these,
// with a song or two under it, and a speaker refuses to queue it (UPnP 800).
const STATION_URI = /^(x-sonos-htastream|x-rincon-stream|x-sonosapi-radio|x-sonosapi-stream|x-sonosapi-hls|x-rincon-mp3radio):/

// The page's Play row and a song's own play gesture load the same queue: the
// whole album or playlist, started at that song. Both Windows apps do this on
// every page that carries Play and Shuffle rows, a Sonos playlist included,
// and ask first when the queue was edited, as the Play row does. The song's
// menu and checked rows still act on just the selection.
//
// ``whole`` is the page's own rule for carrying those rows; without one, an
// album or a playlist qualifies.
export function albumPlayback({ actions, activeZone, node, items, offset = 0, checked, whole,
                                queueEdited, setReplaceAsk, onQueueReplaced, onPlayed }) {
  const playAlbum = (shuffle, track = null) => {
    if (!node.hzone || !node.uri) return
    const room = playTarget(activeZone, node.hzone)
    const play = async () => {
      onQueueReplaced?.()
      await actions.setAlbumShuffle(room, shuffle)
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

  const playsWhole = (whole ?? (node.kind === 'album' || node.kind === 'playlist'))
    && !STATION_URI.test(node.uri || '') && !['program', 'stream', 'audiobook'].includes(node.kind)
  // Use the original service order, even after filtering or scrolling. The
  // browser resolves a track by service id; a speaker seeks by queue number.
  // ``at`` is the row's place in ``items``, for a caller holding a copy of
  // the item rather than the item itself; it counts only if the ids agree.
  const fromTrack = (item, at = -1) => {
    if (!playsWhole || !node.uri || !node.hzone || !item.uri || item.is_container
        || item.can_play === false || item.available === false || checked?.has(item.id)
        || (item.item_type || item.kind || 'track') !== 'track'
        || (activeZone?.local && !item.id)) return null
    if (activeZone?.uuid && playTarget(activeZone, node.hzone) !== activeZone.uuid) return null
    const index = at >= 0 && items[at]?.id === item.id ? at : items.indexOf(item)
    if (index < 0) return null
    return () => playAlbum(false, { id: item.id, number: offset + index + 1 })
  }
  return { playAlbum, fromTrack }
}
