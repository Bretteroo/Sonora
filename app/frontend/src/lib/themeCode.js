import { BASE, withBase } from './base.js'
import { api, setPageClosed } from './api.js'
import { localOut } from './localOut.js'

// Running the code an installed theme brings.
//
// Such code can do whatever the page can, so three things stand around it. The
// browser asks first, and what it remembers is the hash of the code agreed to and
// when that was installed, so a theme installed again is asked about again. Before any of
// it runs the page is closed to other servers, for as long as the page is
// open. And it does not run inside Home Assistant, whose own sign-in is kept
// where a page on its address can read it.

const AGREED_KEY = 'sonora.themeCode'
// Set as a theme's code starts and cleared once it has settled, or as the page
// is left before then, which a page that has frozen cannot do. Found later, the
// theme froze the page, and it is not simply started again. One set only
// moments ago is another tab's, still opening.
const STARTING_KEY = 'sonora.themeStarting'
const SETTLED_MS = 3000

function read(key) {
  try { return JSON.parse(window.localStorage.getItem(key) || '{}') || {} } catch { return {} }
}
function write(key, value) {
  try { window.localStorage.setItem(key, JSON.stringify(value)) } catch { /* this visit only */ }
}

export const codeAllowed = () => !BASE
export const agreed = (pkg) => read(AGREED_KEY)[pkg.id] === pkg.codeInstall
export const agree = (pkg) => write(AGREED_KEY, { ...read(AGREED_KEY), [pkg.id]: pkg.codeInstall })
export const stalled = (pkg) => {
  const { id, hash, at } = read(STARTING_KEY)
  return id === pkg.id && hash === pkg.codeHash && Date.now() - at > SETTLED_MS
}

// Lists name many of their pictures at the services' own addresses, which the
// policy below closes. They come through Sonora instead, which fetches only
// pictures it has itself been given (/api/art), so this opens no way out.
const VIDEO_STILLS = 'https://i.ytimg.com/'
function picturesThroughSonora() {
  const through = (url) => (typeof url === 'string' && /^https?:\/\//i.test(url) && !url.startsWith(window.location.origin) && !url.startsWith(VIDEO_STILLS)
    ? `/api/art?u=${encodeURIComponent(url)}` : url)
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
  Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(url) { src.set.call(this, through(url)) } })
  const { setAttribute } = Element.prototype
  HTMLImageElement.prototype.setAttribute = function (name, value) {
    return setAttribute.call(this, name, String(name).toLowerCase() === 'src' ? through(value) : value)
  }
}

// Handed over by main.jsx: importing it here would close a circle, since it
// holds every module a theme may use. It is part of the page rather than fetched
// when wanted, when a Sonora updated since may no longer have it.
let shareModules = null
export function setShareModules(share) { shareModules = share }

let ran = false

// A policy added to the page is enforced from then on, on top of the one it was
// served with, and taking the tag away does not lift it. The two others let
// through are what Sonora's own pages ask for: lyrics (lib/lrclib.js), and the
// videos behind Karaoke Machine, which may be put on after this.
function closeToOthers() {
  const { host } = window.location
  const tag = document.createElement('meta')
  tag.httpEquiv = 'Content-Security-Policy'
  tag.content = [
    // Prefetching has no rule of its own and answers to this one.
    "default-src 'self'", "style-src 'self' 'unsafe-inline'",
    `connect-src 'self' ws://${host} wss://${host} https://lrclib.net https://www.youtube.com`,
    `img-src 'self' data: blob: ${VIDEO_STILLS}`, "media-src 'self' data: blob:", "font-src 'self' data:",
    "script-src 'self'", "worker-src 'self' blob:", "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com", "form-action 'self'",
    "object-src 'none'", "base-uri 'self'",
  ].join('; ')
  document.head.append(tag)
  // Neither of these answers to a policy. A peer connection speaks to any
  // address without a word on screen, and nothing in Sonora makes one. This
  // stops the plain way to it; code set on it can still find another, and any
  // code can send the whole page elsewhere, which the reader at least sees.
  for (const name of ['RTCPeerConnection', 'mozRTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport']) {
    try { delete window[name] } catch { /* not there */ }
  }
}

export async function runThemeCode(pkg) {
  shareModules()
  if (!ran) {
    setPageClosed()
    picturesThroughSonora()
    // Before the page is closed, so what is playing does not break off first.
    await localOut.passThrough((url, hls) => api.streamThrough(url, hls).then((r) => r?.url || '', () => ''))
    closeToOthers()
  }
  ran = true
  write(STARTING_KEY, { id: pkg.id, hash: pkg.codeHash, at: Date.now() })
  const settled = () => write(STARTING_KEY, {})
  window.addEventListener('pagehide', settled, { once: true })
  try {
    const program = await import(/* @vite-ignore */ withBase(`/api/themes/${pkg.id}/code/${pkg.codeHash}.js`))
    const entry = program.default?.default || program.default
    if (typeof entry?.Shell !== 'function') throw new Error('theme.js gives no Shell')
    return entry
  } finally {
    setTimeout(settled, SETTLED_MS)
  }
}
