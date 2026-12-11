import React from 'react'

// The picture a room carries. The speakers keep one name per room
// (x-rincon-roomicon:<name>), chosen when the room was named; the controller drew fifteen
// pictures for them, each a white figure in a white ring: a lamp for a room with no picture of
// its own, a bath, a bed, a glass, a pawn, a radiator, a car, a flower, a knife and fork, a
// book, a sofa, a television, a telephone, a swimmer, and an arrow for a player that moves.
// These are this theme's own drawings of those subjects. The ring is the frame's, in CSS.
const KIND = {
  bathroom: 'bath', bath: 'bath',
  bedroom: 'bed', guestroom: 'bed', masterbedroom: 'bed',
  dining: 'glass',
  family: 'pawn', playroom: 'pawn',
  hallway: 'radiator', foyer: 'radiator',
  garage: 'car',
  garden: 'flower', patio: 'flower',
  kitchen: 'cutlery',
  library: 'book',
  living: 'sofa',
  media: 'tv', den: 'tv', tvroom: 'tv',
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
  radiator: (
    <>
      <rect x="8.2" y="8" width="2.8" height="15" rx="1.4" /><rect x="12.6" y="8" width="2.8" height="15" rx="1.4" />
      <rect x="17" y="8" width="2.8" height="15" rx="1.4" /><rect x="21.4" y="8" width="2.8" height="15" rx="1.4" />
      <rect x="8.2" y="10.6" width="16" height="1.3" /><rect x="8.2" y="19.2" width="16" height="1.3" />
      <rect x="8.7" y="23" width="1.8" height="2" /><rect x="21.9" y="23" width="1.8" height="2" />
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
  book: (
    <>
      <path d="M6 17.5 18.5 10l7.5 3.800L13.5 21.300z" />
      <path d="M6 19.200l7.5 3.800L26 15.500v1.900l-12.5 7.500L6 21.100z" />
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
    <svg className="cr-roommark" viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" fill="currentColor">
      {PICTURES[roomKind(uri)]}
    </svg>
  )
}
