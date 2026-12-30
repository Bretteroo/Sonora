// What is said when a speaker reports that it could not play something. `message` is the speaker's
// own account of it, as the server passes it on: its transport status, what it was to play, and
// the service and machine that was to come from.

// The transport status, in words. Anything it reports that is not listed keeps its own name rather
// than being flattened to "failed": a status this does not know yet is still better read than hidden.
const REASONS = {
  ERROR_UNSUPPORTED_FORMAT: 'notice.cannotPlay.format',
  ERROR_CANT_CONNECT: 'notice.cannotPlay.connect',
  // Come to only where the speaker did not say what would not play (SONOS_SAYS).
  ERROR_CANT_REACH_SERVER: 'notice.cannotPlay.connect',
  ERROR_CANNOT_PLAY: 'notice.cannotPlay.refused',
  ERROR_NOT_FOUND: 'notice.cannotPlay.missing',
  ERROR_NO_PERMISSION: 'notice.cannotPlay.permission',
  ERROR_CORRUPT_FILE: 'notice.cannotPlay.corrupt',
  ERROR_NO_PLAYABLE_CONTENT: 'notice.cannotPlay.empty',
}
function reason(status) {
  // A service that is already streaming to as many places as the account allows. Sonos names
  // it per service (ERROR_SONOS_STREAM_LIMIT, and its kin), so it is told by its ending.
  if (/_STREAM_LIMIT$/.test(status || '')) return 'notice.cannotPlay.streamLimit'
  return REASONS[status] || ''
}

//: Statuses where the machine serving the source is the thing to name.
const REACH_ERRORS = new Set(['ERROR_CANT_CONNECT', 'ERROR_NOT_FOUND'])

// The Sonos apps' own sentences, for the statuses Sonora had only the speaker's code to show for.
// Each is the whole message: it names what would not play and, all but two, the service it was to
// come from. They too are told by their endings (ERROR_SONOS_BAD_ACCOUNT).
const SONOS_SAYS = {
  CANT_REACH_SERVER: 'notice.cannotPlay.reach',
  LOST_CONNECTION: 'notice.cannotPlay.lost',
  ACCESS_DENIED: 'notice.cannotPlay.denied',
  BUFFERING: 'notice.cannotPlay.buffering',
  BAD_ACCOUNT: 'notice.cannotPlay.account',
  TOKEN_EXPIRED: 'notice.cannotPlay.token',
  BAD_LOCATION: 'notice.cannotPlay.place',
}
const UNNAMED = new Set(['notice.cannotPlay.denied', 'notice.cannotPlay.buffering'])

/** The words for it, as a notice carries them. */
export function playbackSays({ status = '', title = '', service = '', host = '', room = '', service_text: own = '' }, t) {
  // A music service's own words for its fault are the whole message, as in the S1 app
  // ("You need to renew your Apple Music subscription..."), with nothing before them.
  if (own) return { detail: own }
  // A stream of no service's is named by the machine it comes from.
  const from = service || host
  const said = SONOS_SAYS[Object.keys(SONOS_SAYS).find((code) => status.endsWith(code))]
  if (said && title && (from || UNNAMED.has(said))) return { detailKey: said, detailParams: { room, item: title, service: from } }
  return {
    // A speaker does not always say what would not play: a station at an
    // address nobody answers at is reported with the status alone.
    // The machine is only worth naming when reaching it was the
    // problem. An unsupported format came back from a host that
    // answered perfectly well, and saying "nothing came back from
    // hls.somafm.com" about it would be wrong.
    detailKey: !title ? 'notice.cannotPlay.untitled'
      : host && REACH_ERRORS.has(status) ? 'notice.cannotPlay.stream' : 'notice.cannotPlay.detail',
    detailParams: { room, item: title, service, host, reason: reason(status) ? t(reason(status)) : status },
  }
}
