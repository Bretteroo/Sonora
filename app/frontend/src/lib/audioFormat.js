// What a room's transport says about the audio it plays, as short labels:
// the encoding ("FLAC"), its bitrate, and a lossless track's sample format. The backend gathers the
// facts (backend/sonos/audiofacts.py and audioheader.py); nothing here
// guesses one. Sonora reads the encoding and bitrate from the audio's own
// header where it can reach it; otherwise a speaker names the type of what
// it plays, and the bit depth and sample rate stand in for a bitrate nobody
// states.

const NAMES = {
  'audio/flac': 'FLAC', 'audio/x-flac': 'FLAC',
  'audio/mpeg': 'MP3', 'audio/mp3': 'MP3', 'audio/mpeg3': 'MP3', 'audio/x-mpeg': 'MP3',
  'audio/aac': 'AAC', 'audio/aacp': 'AAC', 'audio/x-aac': 'AAC',
  'audio/ogg': 'OGG', 'application/ogg': 'OGG', 'audio/vorbis': 'OGG', 'audio/x-spotify': 'OGG',
  'audio/opus': 'OPUS',
  'audio/wav': 'WAV', 'audio/x-wav': 'WAV', 'audio/wave': 'WAV',
  'audio/aiff': 'AIFF', 'audio/x-aiff': 'AIFF',
  'audio/x-ms-wma': 'WMA',
  'audio/ac3': 'AC-3', 'audio/eac3': 'E-AC-3', 'audio/ec3': 'E-AC-3',
  'application/vnd.apple.mpegurl': 'HLS', 'application/x-mpegurl': 'HLS', 'audio/mpegurl': 'HLS', 'audio/x-mpegurl': 'HLS',
}

// An MP4 file is a box, not an encoding: it holds AAC or Apple Lossless. A
// player that calls the track lossless settles it; a service's own track is
// AAC otherwise; a file from a library could be either and keeps the box's
// name.
function mp4Name(transport) {
  if (transport.audio_lossless === true) return 'ALAC'
  if (transport.audio_lossless === false) return 'AAC'
  return transport.source === 'library_track' ? 'M4A' : 'AAC'
}

// What Sonora read from the audio's own header, which settles what a type
// leaves open.
const READ = {
  flac: 'FLAC', mp3: 'MP3', aac: 'AAC', alac: 'ALAC', vorbis: 'OGG', opus: 'OPUS',
  wav: 'WAV', aiff: 'AIFF', wma: 'WMA', ac3: 'AC-3', eac3: 'E-AC-3',
}

/** The encoding's short name, or '' where the type is unknown or unnamed. */
export function codecName(transport) {
  const read = READ[String(transport?.audio_codec || '')]
  if (read) return read
  const mime = String(transport?.audio_mime || '').toLowerCase()
  if (mime === 'audio/mp4' || mime === 'audio/m4a' || mime === 'audio/x-m4a') return mp4Name(transport)
  return NAMES[mime] || ''
}

/**
 * The facts to badge for what a room plays: `codec` (a name, or ''), `kbps`
 * (with `variable`), and `khz` with `bits` for a lossless track; a lossy one
 * has `khz` only where it has no `kbps`. Null where there is no track or nothing to
 * say: the television, a line-in, and an idle room have no badges.
 */
export function audioFormat(transport) {
  const tr = transport || {}
  if (!tr.track_uri || tr.source === 'tv' || tr.source === 'line_in' || tr.source === 'idle') return null
  // Still being read: nothing shows until all of it can, so the badges
  // arrive together.
  if (tr.audio_pending) return null
  const codec = codecName(tr)
  const kbps = Number(tr.audio_bitrate) > 0 ? Math.round(Number(tr.audio_bitrate)) : 0
  const bits = Number(tr.audio_bit_depth) > 0 ? Number(tr.audio_bit_depth) : 0
  const khz = Number(tr.audio_sample_rate) > 0 ? Number(tr.audio_sample_rate) / 1000 : 0
  // A lossy track on a player that states only its sample rate shows that.
  if (!codec && !kbps && !khz) return null
  // `variable`: the bitrate is the average of one that varies.
  // A lossless track's bit depth and sample rate are worth a badge of their
  // own beside its bitrate. A lossy track's sample rate only stands in for
  // a bitrate nobody states.
  const sample = Boolean(bits && khz) && tr.audio_lossless === true
  return { codec, kbps, variable: Boolean(kbps) && tr.audio_variable === true, bits: sample || !kbps ? bits : 0, khz: sample || !kbps ? khz : 0 }
}
