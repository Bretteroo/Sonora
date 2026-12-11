import React from 'react'

// The picture a room carries. The speakers keep one name per room
// (x-rincon-roomicon:<name>), chosen when the room was named, and each name here has a picture
// of its own: no two rooms in the list share one. A room with no picture gets the lamp. These
// are this theme's own drawings, each in one flat color (the text's), with no second tone. The
// ring is the frame's, in CSS.
const KIND = {
  bathroom: 'bath', bath: 'bath',
  bedroom: 'bed', guestroom: 'suitcase', masterbedroom: 'double',
  dining: 'glass',
  family: 'family', playroom: 'pawn',
  hallway: 'hall', foyer: 'doors',
  garage: 'car',
  garden: 'flower', patio: 'parasol',
  kitchen: 'cutlery',
  library: 'books',
  living: 'sofa',
  media: 'screen', den: 'chair', tvroom: 'tv',
  office: 'phone', study: 'phone',
  pool: 'swim',
  portable: 'arrow',
}

const PICTURES = {
  lamp: (
    <>
      <path d="M11.2 7.5h9.6l3.4 9.5H7.8z" />
      <rect x="15" y="17" width="2" height="5" />
      <ellipse cx="16" cy="23.4" rx="5.2" ry="1.7" />
    </>
  ),
  bath: (
    <>
      <circle cx="21.2" cy="10.6" r="2.3" />
      <path d="M6.5 15.2h19a1 1 0 0 1 1 1c0 3.6-2.4 6-6 6h-9c-3.6 0-6-2.4-6-6a1 1 0 0 1 1-1z" />
      <rect x="9.5" y="22" width="1.8" height="2.6" rx="0.8" /><rect x="20.7" y="22" width="1.8" height="2.6" rx="0.8" />
      <path d="M17 15.200c0-2 1.4-3.2 3.4-3.200h1.600v3.200z" />
    </>
  ),
  bed: (
    <>
      <rect x="5.8" y="10" width="2.2" height="13" rx="0.6" />
      <rect x="24" y="14" width="2.2" height="9" rx="0.6" />
      <rect x="8" y="16.6" width="16" height="3.6" />
      <rect x="9.2" y="13.2" width="5.6" height="3" rx="1.2" />
    </>
  ),
  glass: (
    <>
      <path d="M10.8 6.500h10.400c0 6.2-1.9 9.8-5.2 9.800s-5.2-3.6-5.2-9.800z" />
      <rect x="15.3" y="16" width="1.4" height="7" />
      <ellipse cx="16" cy="24" rx="4.2" ry="1.4" />
    </>
  ),
  pawn: (
    <>
      <circle cx="16" cy="9.6" r="3.4" />
      <path d="M13.4 13.600h5.200l1.8 8.400h-8.800z" />
      <rect x="9.8" y="22" width="12.4" height="2.8" rx="1" />
    </>
  ),
  car: (
    <>
      <path d="M5.5 20.500v-2.300c0-1.5 1-2.5 2.5-2.700l2.5-.3 2.3-3.500c.4-.5.9-.7 1.5-.7h5c.700 0 1.2.2 1.7.7l3 3.3 1.2.2c1.3.3 2.3 1.3 2.3 2.700v2.600z" />
      <circle cx="11" cy="20.6" r="2.5" /><circle cx="21.4" cy="20.6" r="2.5" />
    </>
  ),
  flower: (
    <>
      <circle cx="16" cy="8" r="2.7" /><circle cx="19.5" cy="10.5" r="2.7" /><circle cx="18.2" cy="14.6" r="2.7" />
      <circle cx="13.8" cy="14.6" r="2.7" /><circle cx="12.5" cy="10.5" r="2.7" />
      <rect x="15.4" y="15" width="1.3" height="10" />
      <path d="M16 23.600c-4.2.2-6.4-1.7-6.6-5 3.6-.1 6 1.5 6.6 5z" />
    </>
  ),
  cutlery: (
    <>
      <g transform="rotate(42 16 16)">
        <path d="M14.8 5.500c1.6 1 2.4 3 2.4 5.500v15a1.2 1.2 0 0 1-2.4 0z" />
      </g>
      <g transform="rotate(-42 16 16)">
        <rect x="15.1" y="13" width="1.8" height="13.6" rx="0.9" />
        <path d="M13 5.500h1.100v5h1.300v-5h1.200v5h1.300v-5H19v6.300c0 1.3-.9 2.2-2.2 2.200h-1.600c-1.3 0-2.2-.9-2.2-2.200z" />
      </g>
    </>
  ),
  // A bed from overhead, wide enough for two: the headboard across the top, two pillows edge to
  // edge under it, and the blanket over the rest with one corner turned back. The turned corner
  // is a triangle in outline only, its long side lying against the blanket with no gap between
  // them, so the two are one shape with a triangle let into it. A solid block like this looks
  // bigger than it measures, so it is drawn to the lamp's height and no taller.
  double: (
    <>
      <rect x="7.5" y="7" width="17" height="2.6" rx="1" />
      <rect x="8.7" y="10.4" width="6.9" height="3.9" rx="1.1" /><rect x="16.4" y="10.4" width="6.9" height="3.9" rx="1.1" />
      <path fillRule="evenodd" d="M8.7 15.5h14.6v7.6a1.5 1.5 0 0 1-1.5 1.5H10.2a1.5 1.5 0 0 1-1.5-1.5zM17.8 16.5l4.5 4.5v-4.5z" />
    </>
  ),
  // A guest's case, with its two straps.
  suitcase: (
    <>
      <path d="M12.5 11.5V9a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2.500h-1.600V9.200a.6.6 0 0 0-.6-.6h-2.600a.6.6 0 0 0-.6.6v2.300z" />
      <path fillRule="evenodd" d="M8.5 11.500h15a2 2 0 0 1 2 2v8.500a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-8.500a2 2 0 0 1 2-2zM11 13.200v9.100h1.200v-9.100zM19.800 13.200v9.100H21v-9.100z" />
    </>
  ),
  // Two grown people and a child between them.
  family: (
    <>
      <circle cx="9.8" cy="9.5" r="2.6" /><rect x="6.6" y="13" width="6.4" height="11.5" rx="2.6" />
      <circle cx="22.2" cy="9.5" r="2.6" /><rect x="19" y="13" width="6.4" height="11.5" rx="2.6" />
      <circle cx="16" cy="15" r="2" /><rect x="13.7" y="17.8" width="4.6" height="6.7" rx="2" />
    </>
  ),
  // A pair of entry doors, a pane in each and a knob at the meeting edge, on their sill.
  doors: (
    <>
      <path fillRule="evenodd" d="M7.500 6.500h8v18.500h-8zM9.300 8.600v4.600h4.400V8.600zM12.600 17.200a1 1 0 1 0 2 0a1 1 0 1 0-2 0z" />
      <path fillRule="evenodd" d="M16.500 6.500h8v18.500h-8zM18.300 8.600v4.600h4.400V8.600zM17.400 17.200a1 1 0 1 0 2 0a1 1 0 1 0-2 0z" />
      <rect x="5.5" y="25" width="21" height="1.4" />
    </>
  ),
  // Looking down a hallway: walls and ceiling running to the far wall, the floor, a door at its end.
  hall: (
    <>
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <rect x="5.5" y="5.5" width="21" height="21" />
        <rect x="12.5" y="11" width="7" height="9" />
        <path d="M5.500 5.500l7 5.500M26.500 5.500l-7 5.500" />
      </g>
      <path d="M5.500 26.500l7-6.500h7l7 6.500z" />
      <rect x="14.7" y="14.200" width="2.6" height="5.800" />
    </>
  ),
  // Three books lying one on another, the pages showing at one end of each.
  books: (
    <>
      <path fillRule="evenodd" d="M7.500 8.500h15a1 1 0 0 1 1 1v2.600a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V9.500a1 1 0 0 1 1-1zM18.800 9.800v2H22v-2z" />
      <path fillRule="evenodd" d="M10 14.100h15.500a1 1 0 0 1 1 1v2.600a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1v-2.600a1 1 0 0 1 1-1zM10.500 15.400v2h3.200v-2z" />
      <path fillRule="evenodd" d="M6.500 19.700h17a1 1 0 0 1 1 1v2.800a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1v-2.800a1 1 0 0 1 1-1zM19.800 21.100v2H23v-2z" />
    </>
  ),
  // An easy chair with a standing lamp beside it.
  chair: (
    <>
      <rect x="6.500" y="10.500" width="9.500" height="8" rx="2.4" />
      <rect x="4.500" y="14.500" width="3.600" height="8" rx="1.8" /><rect x="14.400" y="14.500" width="3.600" height="8" rx="1.8" />
      <rect x="7.500" y="17.600" width="7.500" height="4.900" />
      <rect x="6" y="22.500" width="1.600" height="2" /><rect x="15" y="22.500" width="1.600" height="2" />
      <path d="M22 7h5l1.500 5h-8z" />
      <rect x="23.950" y="12" width="1.100" height="11.500" />
      <rect x="21.750" y="23.400" width="5.500" height="1.300" rx="0.6" />
    </>
  ),
  // A wide screen on its stand, with the mark for playing on it.
  screen: (
    <>
      <path fillRule="evenodd" d="M6 8.500h20a1.500 1.500 0 0 1 1.500 1.500v10.500a1.500 1.500 0 0 1-1.500 1.500H6a1.500 1.500 0 0 1-1.500-1.500V10A1.500 1.500 0 0 1 6 8.500zM13.800 11.800v7l6-3.500z" />
      <rect x="14.500" y="22" width="3" height="1.600" />
      <rect x="10.500" y="23.600" width="11" height="1.500" rx="0.7" />
    </>
  ),
  // A table under a sunshade.
  parasol: (
    <>
      <path d="M5.500 14c1-5 5.200-8 10.500-8s9.500 3 10.500 8z" />
      <rect x="15.400" y="14" width="1.200" height="10.500" />
      <rect x="9.500" y="19" width="13" height="1.500" rx="0.7" />
      <rect x="12.500" y="24.200" width="7" height="1.400" rx="0.7" />
    </>
  ),
  sofa: (
    <>
      <rect x="8.5" y="9.5" width="15" height="8" rx="2.5" />
      <rect x="5.5" y="13" width="4.6" height="9" rx="2.2" /><rect x="21.9" y="13" width="4.6" height="9" rx="2.2" />
      <rect x="9" y="16.8" width="14" height="5.2" />
      <rect x="8" y="22" width="2" height="2.2" /><rect x="22" y="22" width="2" height="2.2" />
    </>
  ),
  tv: (
    <>
      <path fillRule="evenodd" d="M9.5 11h13a2.5 2.5 0 0 1 2.5 2.500v8a2.5 2.5 0 0 1-2.5 2.500h-13A2.5 2.5 0 0 1 7 21.500v-8A2.5 2.5 0 0 1 9.5 11zm.7 2.200a1 1 0 0 0-1 1v6.600a1 1 0 0 0 1 1h11.600a1 1 0 0 0 1-1v-6.600a1 1 0 0 0-1-1z" />
      <path d="M11.6 5.800l.9-.7 4 4.9-.9.700zM20.4 5.800l-.9-.7-4 4.9.9.700z" />
    </>
  ),
  phone: (
    <>
      <path d="M6 12.600c5.6-5 14.4-5 20 0l-1.3 3.3-4.2-1.1-.5-2.400c-2.7-.9-5.3-.9-8 0l-.5 2.4-4.2 1.100z" />
      <path fillRule="evenodd" d="M11 15.800h10l2.6 8.200H8.400zM13.6 18v3.200h4.800V18z" />
    </>
  ),
  swim: (
    <>
      <circle cx="20.6" cy="11.4" r="2.4" />
      <path d="M7.5 17.400l6.3-5.300c.5-.4 1.1-.5 1.7-.3l3 1-3.6 3.2 4.3 2.3-1 1.200z" />
      <path d="M5.5 22.200c1.8-1.5 3.4-1.5 5.2 0s3.4 1.5 5.3 0 3.4-1.5 5.2 0 3.4 1.5 5.3 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  arrow: (
    <>
      <path d="M16 5.500l7.5 8.500h-4.300v6h-6.400v-6H8.500z" />
      <ellipse cx="16" cy="24" rx="6" ry="1.9" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </>
  ),
}

function roomKind(uri) {
  return KIND[String(uri || '').replace(/^x-rincon-roomicon:/, '')] || 'lamp'
}

export default function RoomMark({ uri, size = 32 }) {
  return (
    <svg className="c3-roommark" viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" fill="currentColor">
      {PICTURES[roomKind(uri)]}
    </svg>
  )
}
