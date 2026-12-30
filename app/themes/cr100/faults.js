// What the controller says when something goes wrong. A player names what stopped it in its
// transport status (ERROR_LOST_CONNECTION), and the firmware had a sentence for each under the
// same name. They all go up in one box (popups.jsx, sayFault).

// The sentence for a status, and what has to be known to say it.
const SAID = [
  [/(CANT_REACH_SERVER|CANT_CONNECT|CANT_RESOLVE_NAME)$/, 'c1.err.reach', ['item', 'host']],
  [/LOST_CONNECTION$/, 'c1.err.lost', ['item', 'host']],
  [/UNSUPPORTED_(FORMAT|FREQ|DRM)$/, 'c1.err.format', ['item']],
  [/CORRUPT_FILE$/, 'c1.err.corrupt', ['item']],
  [/(ACCESS_DENIED|NO_PERMISSION)$/, 'c1.err.denied', ['item']],
  [/(NO_RESOURCE_FILE|NO_RESOURCE_SHARE|NOT_FOUND)$/, 'c1.err.missing', ['item']],
  [/BAD_INET_RADIO$/, 'c1.err.station', ['item']],
  [/BUFFERING$/, 'c1.err.buffering', ['item']],
  [/(BAD|NO)_ACCOUNT$/, 'c1.err.account', ['item', 'service']],
  [/STREAM_LIMIT$/, 'c1.err.limit', ['service']],
  [/TOKEN_EXPIRED$/, 'c1.err.token', ['item', 'service']],
  [/BAD_LOCATION$/, 'c1.err.place', ['item', 'service']],
]

/** The words for one of Sonora's notices: the firmware's where a player could not play something
 *  (a music service's own words for it come first, as they do everywhere), and Sonora's for the
 *  rest, which name the room themselves. `named` puts the room's name before the firmware's, as
 *  the Rooms screen did, where any room's error shows. */
export function faultText(t, notice, named) {
  const own = notice.detail || (notice.detailKey ? t(notice.detailKey, notice.detailParams) : '') || t(notice.titleKey)
  if (!notice.status) return own
  const { item = '', service = '', host = '' } = notice.detailParams || {}
  // The speaker names the service it was playing from; a stream of no service's is named by its server.
  const known = { item, service, host: service || host }
  const said = SAID.find(([status, , needs]) => status.test(notice.status) && needs.every((need) => known[need]))
  const text = notice.detail || (said ? t(said[1], known) : t('c1.err.generic'))
  return named && notice.room ? `${notice.room}: ${text}` : text
}
