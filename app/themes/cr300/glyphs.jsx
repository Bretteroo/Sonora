import React from 'react'

/** The name on the case, as a faceplate has it: Sonora's, in thin capitals set wide over a ruled
    line. The six letters are Jost at weight 370 kept as outlines (18 units to the em, 7 between letters),
    so no font is loaded for them. Drawn in the side panel's own units, about the wheel's axis
    (x 146); the charge light is the short slot under the rule (.c3-led in the sheet). */
export function Wordmark() {
  return (
    <svg className="c3-wordmark" viewBox="88 28 116 34" aria-hidden="true">
      <path fill="currentColor" d="M93.23 42.24 92.12 42.97Q92.51 43.81 93.13 44.55Q93.76 45.29 94.62 45.73Q95.48 46.18 96.53 46.18Q97.29 46.18 97.97 45.92Q98.66 45.67 99.19 45.21Q99.72 44.75 100.03 44.09Q100.33 43.43 100.33 42.62Q100.33 41.77 100.03 41.15Q99.73 40.54 99.26 40.1Q98.79 39.66 98.23 39.37Q97.67 39.09 97.16 38.9Q96.09 38.53 95.44 38.14Q94.79 37.74 94.49 37.28Q94.2 36.82 94.2 36.25Q94.2 35.56 94.71 35.05Q95.21 34.53 96.26 34.53Q97.03 34.53 97.55 34.83Q98.08 35.12 98.44 35.58Q98.8 36.04 99.03 36.51L100.21 35.83Q99.92 35.18 99.4 34.59Q98.87 33.99 98.12 33.61Q97.36 33.22 96.34 33.22Q95.3 33.22 94.5 33.64Q93.69 34.05 93.23 34.77Q92.77 35.5 92.77 36.42Q92.77 37.27 93.1 37.86Q93.42 38.45 93.94 38.85Q94.46 39.26 95.03 39.53Q95.61 39.79 96.1 39.97Q96.82 40.22 97.47 40.55Q98.11 40.87 98.51 41.39Q98.91 41.92 98.91 42.78Q98.91 43.7 98.28 44.29Q97.64 44.88 96.57 44.88Q95.77 44.88 95.16 44.54Q94.55 44.2 94.08 43.6Q93.62 43 93.23 42.24ZM110.33 39.7Q110.33 38.23 110.97 37.08Q111.61 35.93 112.72 35.26Q113.83 34.59 115.24 34.59Q116.66 34.59 117.76 35.26Q118.86 35.93 119.5 37.08Q120.14 38.23 120.14 39.7Q120.14 41.17 119.5 42.32Q118.86 43.47 117.76 44.14Q116.66 44.81 115.24 44.81Q113.83 44.81 112.72 44.14Q111.61 43.47 110.97 42.32Q110.33 41.17 110.33 39.7ZM108.88 39.7Q108.88 41.07 109.36 42.26Q109.83 43.45 110.69 44.32Q111.55 45.19 112.71 45.68Q113.87 46.18 115.24 46.18Q116.61 46.18 117.77 45.68Q118.92 45.19 119.78 44.32Q120.64 43.45 121.11 42.26Q121.59 41.07 121.59 39.7Q121.59 38.31 121.11 37.13Q120.64 35.95 119.78 35.08Q118.92 34.21 117.77 33.72Q116.61 33.22 115.24 33.22Q113.87 33.22 112.71 33.72Q111.55 34.21 110.69 35.08Q109.83 35.95 109.36 37.13Q108.88 38.31 108.88 39.7ZM140.34 33.4V43.13L130.79 32.81V46H132.16V36.28L141.71 46.59V33.4ZM152.36 39.7Q152.36 38.23 153 37.08Q153.63 35.93 154.74 35.26Q155.85 34.59 157.26 34.59Q158.69 34.59 159.79 35.26Q160.89 35.93 161.53 37.08Q162.16 38.23 162.16 39.7Q162.16 41.17 161.53 42.32Q160.89 43.47 159.79 44.14Q158.69 44.81 157.26 44.81Q155.85 44.81 154.74 44.14Q153.63 43.47 153 42.32Q152.36 41.17 152.36 39.7ZM150.91 39.7Q150.91 41.07 151.39 42.26Q151.86 43.45 152.72 44.32Q153.58 45.19 154.74 45.68Q155.9 46.18 157.26 46.18Q158.64 46.18 159.79 45.68Q160.95 45.19 161.81 44.32Q162.67 43.45 163.14 42.26Q163.61 41.07 163.61 39.7Q163.61 38.31 163.14 37.13Q162.67 35.95 161.81 35.08Q160.95 34.21 159.79 33.72Q158.64 33.22 157.26 33.22Q155.9 33.22 154.74 33.72Q153.58 34.21 152.72 35.08Q151.86 35.95 151.39 37.13Q150.91 38.31 150.91 39.7ZM175.03 39.85 179.31 46H181L176.56 39.85ZM172.82 33.4V46H174.19V33.4ZM173.57 34.61H176.07Q176.93 34.61 177.59 34.91Q178.24 35.21 178.61 35.77Q178.98 36.33 178.98 37.14Q178.98 37.96 178.61 38.52Q178.24 39.08 177.59 39.38Q176.93 39.68 176.07 39.68H173.57V40.89H176.07Q177.3 40.89 178.26 40.44Q179.22 39.99 179.79 39.14Q180.35 38.3 180.35 37.14Q180.35 35.97 179.79 35.14Q179.22 34.3 178.26 33.85Q177.3 33.4 176.07 33.4H173.57ZM190.84 42.09H197.45L196.97 40.8H191.32ZM194.11 35.93 196.37 41.29 196.5 41.61 198.34 46H199.88L194.11 32.81L188.35 46H189.88L191.76 41.51L191.89 41.22Z" />
      <path d="M96 60H196" fill="none" stroke="currentColor" strokeWidth="0.8" strokeOpacity="0.5" />
    </svg>
  )
}

/** The same six letters one at a time, for the screen coming on (Boot in index.jsx): the case's
    outlines, as far apart for their size, at 44.94 units to the em about the middle of the 800 by
    450 screen (the capitals' middle on y 225). */
export const NAME_LETTERS = [
  'M268.25 232.06 265.5 233.9Q266.45 236 268.02 237.84Q269.59 239.68 271.73 240.79Q273.88 241.9 276.49 241.9Q278.39 241.9 280.1 241.27Q281.81 240.65 283.14 239.49Q284.47 238.33 285.23 236.69Q285.99 235.05 285.99 233.03Q285.99 230.89 285.24 229.36Q284.49 227.82 283.31 226.73Q282.13 225.64 280.74 224.92Q279.35 224.2 278.08 223.74Q275.4 222.8 273.77 221.83Q272.14 220.85 271.42 219.7Q270.69 218.55 270.69 217.12Q270.69 215.41 271.95 214.12Q273.21 212.83 275.83 212.83Q277.74 212.83 279.05 213.57Q280.37 214.3 281.27 215.44Q282.18 216.58 282.74 217.76L285.68 216.08Q284.96 214.46 283.65 212.97Q282.34 211.49 280.46 210.53Q278.58 209.57 276.03 209.57Q273.44 209.57 271.42 210.59Q269.4 211.62 268.25 213.43Q267.11 215.24 267.11 217.55Q267.11 219.67 267.92 221.14Q268.74 222.61 270.03 223.62Q271.32 224.63 272.76 225.3Q274.21 225.96 275.43 226.4Q277.23 227.03 278.84 227.85Q280.45 228.66 281.45 229.96Q282.45 231.27 282.45 233.43Q282.45 235.71 280.86 237.19Q279.27 238.68 276.6 238.68Q274.6 238.68 273.08 237.82Q271.55 236.97 270.39 235.47Q269.23 233.98 268.25 232.06Z',
  'M310.96 225.73Q310.96 222.06 312.55 219.19Q314.13 216.32 316.91 214.65Q319.68 212.99 323.2 212.99Q326.76 212.99 329.51 214.65Q332.26 216.32 333.85 219.19Q335.43 222.06 335.43 225.73Q335.43 229.4 333.85 232.27Q332.26 235.15 329.51 236.81Q326.76 238.48 323.2 238.48Q319.68 238.48 316.91 236.81Q314.13 235.15 312.55 232.27Q310.96 229.4 310.96 225.73ZM307.34 225.73Q307.34 229.16 308.52 232.12Q309.71 235.08 311.85 237.26Q313.99 239.44 316.89 240.67Q319.8 241.9 323.2 241.9Q326.63 241.9 329.52 240.67Q332.4 239.44 334.54 237.26Q336.69 235.08 337.87 232.12Q339.05 229.16 339.05 225.73Q339.05 222.27 337.87 219.32Q336.69 216.38 334.54 214.2Q332.4 212.03 329.52 210.8Q326.63 209.57 323.2 209.57Q319.8 209.57 316.89 210.8Q313.99 212.03 311.85 214.2Q309.71 216.38 308.52 219.32Q307.34 222.27 307.34 225.73Z',
  'M385.87 210V234.29L362.03 208.54V241.46H365.45V217.2L389.29 242.93V210Z',
  'M415.88 225.73Q415.88 222.06 417.47 219.19Q419.06 216.32 421.83 214.65Q424.6 212.99 428.12 212.99Q431.68 212.99 434.43 214.65Q437.18 216.32 438.77 219.19Q440.35 222.06 440.35 225.73Q440.35 229.4 438.77 232.27Q437.18 235.15 434.43 236.81Q431.68 238.48 428.12 238.48Q424.6 238.48 421.83 236.81Q419.06 235.15 417.47 232.27Q415.88 229.4 415.88 225.73ZM412.26 225.73Q412.26 229.16 413.44 232.12Q414.63 235.08 416.77 237.26Q418.91 239.44 421.82 240.67Q424.72 241.9 428.12 241.9Q431.56 241.9 434.44 240.67Q437.32 239.44 439.46 237.26Q441.61 235.08 442.79 232.12Q443.97 229.16 443.97 225.73Q443.97 222.27 442.79 219.32Q441.61 216.38 439.46 214.2Q437.32 212.03 434.44 210.8Q431.56 209.57 428.12 209.57Q424.72 209.57 421.82 210.8Q418.91 212.03 416.77 214.2Q414.63 216.38 413.44 219.32Q412.26 222.27 412.26 225.73Z',
  'M472.48 226.11 483.16 241.46H487.38L476.3 226.11ZM466.95 210V241.46H470.37V210ZM468.82 213.03H475.08Q477.22 213.03 478.85 213.77Q480.49 214.51 481.42 215.91Q482.35 217.31 482.35 219.35Q482.35 221.38 481.42 222.79Q480.5 224.19 478.86 224.93Q477.22 225.67 475.08 225.67H468.82V228.69H475.08Q478.14 228.69 480.54 227.57Q482.94 226.45 484.35 224.34Q485.77 222.23 485.77 219.35Q485.77 216.43 484.35 214.34Q482.94 212.25 480.54 211.13Q478.14 210 475.08 210H468.82Z',
  'M511.95 231.69H528.43L527.25 228.47H513.14ZM520.11 216.32 525.75 229.69 526.07 230.5 530.68 241.46H534.5L520.11 208.54L505.72 241.46H509.54L514.24 230.26L514.56 229.53Z',
]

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

// The CR300 theme's own icons, drawn for it as thin rounded line drawings on a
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
           className={['c3-glyph', className].filter(Boolean).join(' ')} {...rest}>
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
// Play and pause in one mark, for a key whose label never changes: the triangle with the two
// bars set against its point. Each half is named (c3-pp-play, c3-pp-pause), so that the light
// behind the key can come through one half only.
export const PlayPause = glyph('PlayPause', <>
  {/* One filled shape with its corners rounded in the outline itself: a stroke over the fill
      would show darker where the two overlap, the legend being drawn in a color part clear. */}
  <path className="c3-pp-play" d="M2 6.2Q2 4.6 3.3 5.5L11.9 11.3Q12.8 12 11.9 12.7L3.3 18.5Q2 19.4 2 17.8Z" {...SOLID} />
  <rect className="c3-pp-pause" x="13" y="5" width="3.6" height="14" rx="1.1" {...SOLID} />
  <rect className="c3-pp-pause" x="18.4" y="5" width="3.6" height="14" rx="1.1" {...SOLID} />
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
export const Edit = glyph('Edit', <path d="M4.5 19.5l1-4.2L15.8 5a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.7 18.5z" />)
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
const THUMB = <><path d="M8.200 10.700 11.600 4.400a2 2 0 0 1 2.300 2.600l-.9 3.200h5a2 2 0 0 1 2 2.400l-1.200 5.700a2 2 0 0 1-2 1.600H8.200z" /><path d="M4.200 10.700h4v9.200h-4z" /></>
export const ThumbUp = glyph('ThumbUp', THUMB)
export const ThumbDown = glyph('ThumbDown', <g transform="matrix(1 0 0 -1 0 24)">{THUMB}</g>)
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
// Now Playing: a cover, and the lines of its song beside it.
export const NowPlaying = glyph('NowPlaying', <>
  <rect x="3.5" y="6" width="10" height="10" rx="1.8" />
  <path d="M17 8.5h3.5M17 12h3.5M3.5 19.5h17" />
</>)
export const Note = glyph('Note', <>
  <circle cx="7" cy="17.5" r="2.5" {...SOLID} />
  <circle cx="17" cy="15.5" r="2.5" {...SOLID} />
  <path d="M8.6 17.5V6.6l10-2.2v11.1" />
</>)

// Settings

// A gear wheel of eight teeth, for the controller's own settings.
export const Gear = glyph('Gear', <>
  <path d="M9.90 5.22L10.41 2.74L13.59 2.74L14.10 5.22L15.31 5.72L17.43 4.32L19.68 6.57L18.28 8.69L18.78 9.90L21.26 10.41L21.26 13.59L18.78 14.10L18.28 15.31L19.68 17.43L17.43 19.68L15.31 18.28L14.10 18.78L13.59 21.26L10.41 21.26L9.90 18.78L8.69 18.28L6.57 19.68L4.32 17.43L5.72 15.31L5.22 14.10L2.74 13.59L2.74 10.41L5.22 9.90L5.72 8.69L4.32 6.57L6.57 4.32L8.69 5.72z" />
  <circle cx="12" cy="12" r="3" />
</>)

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
// Doom: a skull.
export const Skull = glyph('Skull', <>
  <path d="M12 3a7.5 7.5 0 0 0-7.5 7.5c0 2.4 1.1 4.3 2.7 5.6V19a1 1 0 0 0 1 1h7.6a1 1 0 0 0 1-1v-2.9c1.6-1.3 2.7-3.2 2.7-5.6A7.5 7.5 0 0 0 12 3z" />
  <circle cx="9" cy="11" r="1.6" /><circle cx="15" cy="11" r="1.6" /><path d="M12 13.6v1.8M10 17.4V20M14 17.4V20" />
</>)
export const Sparkle = glyph('Sparkle', <path d="M12 3c.8 5 3 7.2 9 9-6 1.8-8.2 4-9 9-.8-5-3-7.2-9-9 6-1.8 8.2-4 9-9z" />)

// The case's keys and the lens's rows

export const Previous = glyph('Previous', <><polygon points="19,6 9.5,12 19,18" {...SOFT} /><path d="M6 6v12" strokeWidth="2.2" /></>)
export const Next = glyph('Next', <><polygon points="5,6 14.5,12 5,18" {...SOFT} /><path d="M18 6v12" strokeWidth="2.2" /></>)
export const Minus = glyph('Minus', <path d="M5 12h14" />)
/** A house: Home, where the rooms are. */
export const Home = glyph('Home', <path d="M4 11.2 12 4.5l8 6.7M6.2 9.8V19h11.600V9.8" />)
/** Three lines, the first with a mark before it: the queue. */
export const Queue = glyph('Queue', <><path d="M9 7h11M9 12h11M9 17h11" /><polygon points="3.500,5 6.500,7 3.500,9" {...SOLID} /></>)
/** Two rings linked: rooms that play together. */
export const Rooms = glyph('Rooms', <><circle cx="9" cy="12" r="5" /><circle cx="15" cy="12" r="5" /></>)
export const Info = glyph('Info', <><circle cx="12" cy="12" r="8.500" /><path d="M12 11v5.500" /><circle cx="12" cy="7.700" r="1.100" {...SOLID} /></>)
export const Search = glyph('Search', <><circle cx="10.500" cy="10.500" r="6" /><path d="M15 15l4.500 4.500" /></>)
export const Lock = glyph('Lock', <><rect x="5.500" y="10.500" width="13" height="9.500" rx="2" /><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500" /></>)
export const Bolt = glyph('Bolt', <polygon points="13.500,2.500 5.500,13.500 11,13.500 10,21.500 18.500,10 12.500,10" {...SOLID} />)
/** Lines of a verse, the one being sung marked: the words of the song. */
export const Lyrics = glyph('Lyrics', <><path d="M4 6.500h9M4 17.500h12" /><path d="M8.500 12h11.500" strokeWidth="2.6" /><circle cx="4.800" cy="12" r="1.300" {...SOLID} /></>)
/** A track with its knob part way along: the place in the song. */
export const Seek = glyph('Seek', <><path d="M3.500 12h17" /><circle cx="10" cy="12" r="2.600" {...SOLID} /></>)
/** A speech balloon: Speech Enhancement. */
export const Speech = glyph('Speech', <path d="M5 5h14a1.500 1.500 0 0 1 1.500 1.500v8A1.500 1.500 0 0 1 19 16h-6.500L8 19.500V16H5a1.500 1.500 0 0 1-1.500-1.500v-8A1.500 1.500 0 0 1 5 5z" />)

// Charging, inside the battery's outline: a cord coming in from the left to a plug, its two pins
// to the right. Drawn to the outline's inside, 24 by 8.
export function Plug() {
  return (
    <svg className="c3-plug" width="24" height="8" viewBox="0 0 24 8" aria-hidden="true" focusable="false" fill="#fff">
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
