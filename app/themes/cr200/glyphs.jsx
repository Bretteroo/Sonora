import React from 'react'

/** The maker's mark on the case: thin capitals in a lozenge, the same mark as the CR100 theme's,
    laid out in the units of the press photo of the CR100, where the lozenge is 281 pixels long
    and 65 tall. SONORA has a letter more than the name on that case, so the letters and the gaps
    between them are scaled down together to fit, and the word is centered top to bottom. The
    capitals are pressed down vertically so the O comes out a true circle. */
export function Wordmark() {
  return (
    <svg className="cr-wordmark" viewBox="0 0 281 65" aria-hidden="true">
      <rect x="1.8" y="1.8" width="277.4" height="61.4" rx="30.7" fill="none" stroke="currentColor" strokeWidth="3.6" />
      <g transform="scale(1 0.8835)" fontFamily='"CR200 Mark", "Noto Sans", Verdana, sans-serif' fontSize="52.09" fontWeight="340" fill="currentColor">
        <text y="55.38" x="18.72">S</text>
        <text y="55.38" x="52.18">O</text>
        <text y="55.38" x="98.09">N</text>
        <text y="55.38" x="141.54">O</text>
        <text y="55.38" x="187.45">R</text>
        <text y="55.38" x="227.27">A</text>
      </g>
    </svg>
  )
}

/** A magnifier with an A in its lens: the size is chosen for the window (Auto). */
/** A magnifying glass: the zoom slider, closed. */
export const Zoom = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.500" cy="10.500" r="6.800" fill="none" stroke="currentColor" strokeWidth="1.700" /><path d="M15.400 15.400L20.500 20.500" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" /></svg>
)
/** A framed picture of hills and a sun: the scene behind the docked controller. */
export const Backdrop = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.500" width="18" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.700" /><path d="M3.800 17.500l5.200-5.500 3.800 3.800 2.600-2.600 4.800 4.300" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinejoin="round" /><circle cx="15.800" cy="9" r="1.700" fill="currentColor" /></svg>
)
/** The controller in its cradle: go into it. */
export const Dock = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10.500" rx="1.500" fill="none" stroke="currentColor" strokeWidth="1.600" /><path d="M4 12.500V17a2.500 2.500 0 0 0 2.500 2.500h11A2.500 2.500 0 0 0 20 17v-4.500" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
/** The controller lifted out of its cradle: take it out. */
export const Undock = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.500" width="10" height="10.500" rx="1.500" fill="none" stroke="currentColor" strokeWidth="1.600" /><path d="M4 12.500V17a2.500 2.500 0 0 0 2.500 2.500h11A2.500 2.500 0 0 0 20 17v-4.500" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
/** Four corners drawn outward: fill the screen. */
export const FullScreen = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.500 9V4.500H9M15 4.500h4.500V9M19.500 15v4.500H15M9 19.500H4.500V15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
/** Four corners drawn inward: leave full screen. */
export const FullScreenOff = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.500V9H4.500M19.500 9H15V4.500M15 19.500V15h4.500M4.500 15H9v4.500" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
)

// The CR200 theme's own icons, drawn for it as thin rounded line drawings on a
// 24-unit grid. Each is built from plain shapes (lines, circles, arcs, and
// polygons) and takes the color of the text around it. Transport marks and a
// few small marks are solid so they hold up at 12 pixels.

const SOLID = { fill: 'currentColor', stroke: 'none' }
// A solid shape whose corners are rounded off by a stroke of the same color.
const SOFT = { fill: 'currentColor', strokeWidth: 1.6 }

function glyph(name, shapes) {
  function Glyph({ size = 24, className = '', ...rest }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false"
           fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
           className={['cr-glyph', className].filter(Boolean).join(' ')} {...rest}>
        {shapes}
      </svg>
    )
  }
  Glyph.displayName = name
  return Glyph
}

// Transport

export const Play = glyph('Play', <polygon points="8.5,6 18,12 8.5,18" {...SOFT} />)
export const Pause = glyph('Pause', <>
  <rect x="6.5" y="5" width="4" height="14" rx="1.2" {...SOLID} />
  <rect x="13.5" y="5" width="4" height="14" rx="1.2" {...SOLID} />
</>)
export const Stop = glyph('Stop', <rect x="6" y="6" width="12" height="12" rx="1.8" {...SOLID} />)
export const Shuffle = glyph('Shuffle', <>
  <path d="M3 7h3.5c5 0 6 10 11 10H21" />
  <path d="M3 17h3.5c5 0 6-10 11-10H21" />
  <path d="M18.5 4.5 21 7l-2.5 2.5" />
  <path d="M18.5 14.5 21 17l-2.5 2.5" />
</>)
const REPEAT_LOOP = <>
  <path d="M4 11.5v-1a4 4 0 0 1 4-4h12" />
  <path d="M17 3.5l3 3-3 3" />
  <path d="M20 12.5v1a4 4 0 0 1-4 4H4" />
  <path d="M7 14.5l-3 3 3 3" />
</>
export const Repeat = glyph('Repeat', REPEAT_LOOP)
export const Crossfade = glyph('Crossfade', <>
  <path d="M3 18c6 0 12-12 18-12" />
  <path d="M3 6c6 0 12 12 18 12" />
</>)
const HORN = <path d="M3.5 9.5H7l4.5-4v13l-4.5-4H3.5z" />
export const Volume = glyph('Volume', <>
  {HORN}
  <path d="M15 9a4.2 4.2 0 0 1 0 6" />
  <path d="M17.8 6.2a8.2 8.2 0 0 1 0 11.6" />
</>)
export const VolumeLow = glyph('VolumeLow', <>
  {HORN}
  <path d="M15 9a4.2 4.2 0 0 1 0 6" />
</>)
export const Muted = glyph('Muted', <>
  {HORN}
  <path d="M15.5 9.5l5 5M20.5 9.5l-5 5" />
</>)

// Arrows and small marks

export const Plus = glyph('Plus', <path d="M12 5v14M5 12h14" />)
export const Chevron = glyph('Chevron', <path d="M9 5l7 7-7 7" />)
export const ChevronDown = glyph('ChevronDown', <path d="M5 9l7 7 7-7" />)
export const ChevronUp = glyph('ChevronUp', <path d="M5 15l7-7 7 7" />)
export const Back = glyph('Back', <path d="M20 12H5M11 5.5 4.5 12l6.5 6.5" />)
export const Close = glyph('Close', <path d="M6 6l12 12M18 6 6 18" />)
export const Check = glyph('Check', <path d="M4.5 12.5l5 5 10-11" />)

// Rooms and sound

export const Moon = glyph('Moon', <path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a7.5 7.5 0 0 0 10 10z" />)
export const Alarm = glyph('Alarm', <>
  <path d="M6 17v-6a6 6 0 0 1 12 0v6l1.5 2h-15z" />
  <path d="M10.2 21.5h3.6M12 3v2" />
</>)

// Library

export const Star = glyph('Star', <polygon points="12,3.5 14.23,9.43 20.56,9.72 15.61,13.67 17.29,19.78 12,16.3 6.71,19.78 8.39,13.67 3.44,9.72 9.77,9.43" />)
export const Heart = glyph('Heart', <path d="M12 20 4.6 12.4a4.6 4.6 0 0 1 6.5-6.5l.9.9.9-.9a4.6 4.6 0 0 1 6.5 6.5z" />)
export const Playlist = glyph('Playlist', <>
  <path d="M4 6.5h14M4 11.5h14M4 16.5h6.5" />
  <polygon points="15,14.5 20,17.5 15,20.5" {...SOFT} strokeWidth="1.2" />
</>)
export const Folder = glyph('Folder', <path d="M3 7a2 2 0 0 1 2-2h4.2l2.3 2.5H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />)
export const Radio = glyph('Radio', <>
  <circle cx="12" cy="12" r="1.7" {...SOLID} />
  <path d="M8.3 8.3a5.2 5.2 0 0 0 0 7.4M15.7 8.3a5.2 5.2 0 0 1 0 7.4" />
  <path d="M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13" />
</>)
export const Tv = glyph('Tv', <>
  <rect x="3" y="7.5" width="18" height="12" rx="2" />
  <path d="M8.5 3.5 12 7.5l3.5-4" />
</>)
export const LineIn = glyph('LineIn', <>
  <path d="M3 12h11M10.5 8l4 4-4 4" />
  <path d="M14.5 4.5H18a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-3.5" />
</>)
export const Note = glyph('Note', <>
  <circle cx="7" cy="17.5" r="2.5" {...SOLID} />
  <circle cx="17" cy="15.5" r="2.5" {...SOLID} />
  <path d="M8.6 17.5V6.6l10-2.2v11.1" />
</>)

// Settings

export const Settings = glyph('Settings', <>
  <path d="M4 7h16M4 12h16M4 17h16" />
  <circle cx="9" cy="7" r="2.3" {...SOLID} />
  <circle cx="15.5" cy="12" r="2.3" {...SOLID} />
  <circle cx="8" cy="17" r="2.3" {...SOLID} />
</>)
export const Link = glyph('Link', <>
  <path d="M10 8H7.5a4 4 0 0 0 0 8H10" />
  <path d="M14 8h2.5a4 4 0 0 1 0 8H14" />
  <path d="M8.5 12h7" />
</>)
export const Warning = glyph('Warning', <>
  <path d="M12 4l9.5 16h-19z" />
  <path d="M12 10v4.5" />
  <circle cx="12" cy="17.2" r="1.1" {...SOLID} />
</>)
export const Prohibit = glyph('Prohibit', <>
  <circle cx="12" cy="12" r="9" />
  <path d="M5.6 5.6l12.8 12.8" />
</>)
export const Update = glyph('Update', <>
  <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
  <path d="M4.5 19.5h15" />
</>)
// A solid rounded square with the letter cut out of it.
export const Sparkle = glyph('Sparkle', <path d="M12 3c.8 5 3 7.2 9 9-6 1.8-8.2 4-9 9-.8-5-3-7.2-9-9 6-1.8 8.2-4 9-9z" />)

// Charging, inside the battery's outline: a cord coming in from the left to a plug, its two pins
// to the right. Drawn to the outline's inside, 24 by 8.
export function Plug() {
  return (
    <svg className="cr-plug" width="24" height="8" viewBox="0 0 24 8" aria-hidden="true" focusable="false" fill="#fff">
      {/* On whole screen pixels, even about the middle: the cord two rows high, the body all eight
          with its front corners cut off by a pixel, the two prongs two rows each, one row in
          from the top and the bottom. */}
      <rect x="1" y="3" width="9" height="2" />
      <path d="M10 0h5v1h1v6h-1v1h-5z" />
      <rect x="16" y="1" width="7" height="2" />
      <rect x="16" y="5" width="7" height="2" />
    </svg>
  )
}
