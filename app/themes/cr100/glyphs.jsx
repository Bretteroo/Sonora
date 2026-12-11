import React, { useEffect, useId, useState } from 'react'

// CR100's pictures, all drawn for this theme: the legends on the keys of the case, and the small
// marks on the screen. The screen's are drawn on the screen's own pixel grid, so they stay
// square-edged at any size.

// --- the case -----------------------------------------------------------------------------------

/** The name on the case and on the start-up card: thin capitals in a lozenge, laid out in the
    units of the press photo of the real case, where the lozenge is 281 pixels long and 65 tall.
    The lozenge keeps the photo's size. SONORA has a letter more than the name on the real case,
    so the letters, the gaps the photo shows between round and upright letters, and the space at
    the ends are all scaled down together to fit, and the word is centered top to bottom. The
    capitals are pressed down vertically so the O comes out a true circle. */
export function Wordmark() {
  return (
    <svg className="c1-wordmark" viewBox="0 0 281 65" aria-hidden="true">
      <rect x="1.8" y="1.8" width="277.4" height="61.4" rx="30.7" fill="none" stroke="currentColor" strokeWidth="3.6" />
      <g transform="scale(1 0.8835)" fontFamily='"CR100 Sans", "Noto Sans", Verdana, sans-serif' fontSize="52.09" fontWeight="340" fill="currentColor">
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

/* The wordmark as the screen shows it at start-up, drawn pixel by pixel: each screen pixel lit by
   how much of it the mark covers, with the ring and the letters made two pixels wide and set on
   whole pixels wherever their straight strokes allow. The case's own wordmark, a pixel and a half
   wide, comes out uneven there once the panel's blocks fall across it. */
export function ScreenWordmark() {
  return (
    <svg className="c1-wordmark-px" viewBox="0 0 121 28" width="121" height="28" shapeRendering="crispEdges" aria-hidden="true">
      <g fill="currentColor">
      <path d="M13 0h95v1h-95zM9 1h103v1h-103zM7 2h2v1h-2zM112 2h2v1h-2zM6 3h1v1h-1zM114 3h1v1h-1zM4 4h2v1h-2zM115 4h2v1h-2zM4 5h1v1h-1zM116 5h1v1h-1zM3 6h1v1h-1zM117 6h1v1h-1zM2 7h1v1h-1zM12 7h7v1h-7zM28 7h3v1h-3zM32 7h3v1h-3zM44 7h2v1h-2zM55 7h1v1h-1zM66 7h3v1h-3zM70 7h3v1h-3zM84 7h7v1h-7zM104 7h2v1h-2zM118 7h1v1h-1zM2 8h1v1h-1zM11 8h1v1h-1zM27 8h1v1h-1zM35 8h1v1h-1zM44 8h3v1h-3zM55 8h1v1h-1zM65 8h1v1h-1zM73 8h1v1h-1zM84 8h1v1h-1zM91 8h1v1h-1zM104 8h2v1h-2zM118 8h1v1h-1zM1 9h1v1h-1zM10 9h1v1h-1zM26 9h1v1h-1zM36 9h1v1h-1zM44 9h1v1h-1zM47 9h1v1h-1zM55 9h1v1h-1zM64 9h1v1h-1zM74 9h1v1h-1zM84 9h1v1h-1zM92 9h1v1h-1zM103 9h1v1h-1zM119 9h1v1h-1zM1 10h1v1h-1zM10 10h1v1h-1zM25 10h1v1h-1zM37 10h1v1h-1zM44 10h1v1h-1zM47 10h1v1h-1zM55 10h1v1h-1zM63 10h1v1h-1zM75 10h1v1h-1zM84 10h1v1h-1zM92 10h1v1h-1zM103 10h1v1h-1zM106 10h1v1h-1zM119 10h1v1h-1zM1 11h1v1h-1zM10 11h1v1h-1zM25 11h1v1h-1zM37 11h1v1h-1zM44 11h1v1h-1zM48 11h1v1h-1zM55 11h1v1h-1zM63 11h1v1h-1zM75 11h1v1h-1zM84 11h1v1h-1zM92 11h1v1h-1zM102 11h1v1h-1zM106 11h1v1h-1zM119 11h1v1h-1zM1 12h1v1h-1zM11 12h2v1h-2zM25 12h1v1h-1zM37 12h1v1h-1zM44 12h1v1h-1zM49 12h1v1h-1zM55 12h1v1h-1zM63 12h1v1h-1zM75 12h1v1h-1zM84 12h1v1h-1zM91 12h1v1h-1zM102 12h1v1h-1zM107 12h1v1h-1zM119 12h1v1h-1zM0 13h2v1h-2zM13 13h2v1h-2zM24 13h2v1h-2zM37 13h1v1h-1zM44 13h1v1h-1zM50 13h1v1h-1zM55 13h1v1h-1zM63 13h1v1h-1zM75 13h2v1h-2zM84 13h1v1h-1zM90 13h1v1h-1zM101 13h1v1h-1zM107 13h1v1h-1zM119 13h2v1h-2zM0 14h2v1h-2zM16 14h2v1h-2zM24 14h2v1h-2zM37 14h1v1h-1zM44 14h1v1h-1zM50 14h1v1h-1zM55 14h1v1h-1zM63 14h1v1h-1zM75 14h1v1h-1zM84 14h6v1h-6zM101 14h1v1h-1zM108 14h1v1h-1zM119 14h2v1h-2zM1 15h1v1h-1zM18 15h1v1h-1zM25 15h1v1h-1zM37 15h1v1h-1zM44 15h1v1h-1zM51 15h1v1h-1zM55 15h1v1h-1zM63 15h1v1h-1zM75 15h1v1h-1zM84 15h1v1h-1zM89 15h1v1h-1zM101 15h8v1h-8zM119 15h1v1h-1zM1 16h1v1h-1zM18 16h1v1h-1zM25 16h1v1h-1zM37 16h1v1h-1zM44 16h1v1h-1zM52 16h1v1h-1zM55 16h1v1h-1zM63 16h1v1h-1zM75 16h1v1h-1zM84 16h1v1h-1zM90 16h1v1h-1zM100 16h1v1h-1zM109 16h1v1h-1zM119 16h1v1h-1zM1 17h1v1h-1zM18 17h1v1h-1zM25 17h1v1h-1zM37 17h1v1h-1zM44 17h1v1h-1zM52 17h2v1h-2zM55 17h1v1h-1zM63 17h1v1h-1zM75 17h1v1h-1zM84 17h1v1h-1zM91 17h1v1h-1zM100 17h1v1h-1zM109 17h1v1h-1zM119 17h1v1h-1zM1 18h1v1h-1zM18 18h1v1h-1zM26 18h1v1h-1zM36 18h1v1h-1zM44 18h1v1h-1zM53 18h3v1h-3zM64 18h1v1h-1zM74 18h1v1h-1zM84 18h1v1h-1zM91 18h1v1h-1zM99 18h1v1h-1zM109 18h1v1h-1zM119 18h1v1h-1zM2 19h1v1h-1zM17 19h1v1h-1zM27 19h1v1h-1zM35 19h1v1h-1zM44 19h1v1h-1zM54 19h2v1h-2zM65 19h1v1h-1zM73 19h1v1h-1zM84 19h1v1h-1zM92 19h1v1h-1zM99 19h1v1h-1zM110 19h1v1h-1zM118 19h1v1h-1zM2 20h1v1h-1zM11 20h5v1h-5zM29 20h5v1h-5zM44 20h1v1h-1zM55 20h1v1h-1zM67 20h5v1h-5zM84 20h1v1h-1zM93 20h1v1h-1zM98 20h1v1h-1zM110 20h1v1h-1zM118 20h1v1h-1zM3 21h1v1h-1zM117 21h1v1h-1zM4 22h1v1h-1zM116 22h1v1h-1zM4 23h2v1h-2zM115 23h2v1h-2zM6 24h1v1h-1zM114 24h1v1h-1zM7 25h2v1h-2zM112 25h2v1h-2zM9 26h103v1h-103zM13 27h95v1h-95z" />
      <path fillOpacity="0.9375" d="M5 3h1v1h-1zM115 3h1v1h-1zM3 5h1v1h-1zM117 5h1v1h-1zM31 7h1v1h-1zM69 7h1v1h-1zM83 7h1v1h-1zM10 8h1v1h-1zM26 8h1v1h-1zM36 8h1v1h-1zM64 8h1v1h-1zM74 8h1v1h-1zM83 8h1v1h-1zM25 9h1v1h-1zM46 9h1v1h-1zM83 9h1v1h-1zM106 9h1v1h-1zM83 10h1v1h-1zM11 11h1v1h-1zM83 11h1v1h-1zM0 12h1v1h-1zM24 12h1v1h-1zM83 12h1v1h-1zM120 12h1v1h-1zM49 13h1v1h-1zM62 13h1v1h-1zM83 13h1v1h-1zM91 13h1v1h-1zM62 14h1v1h-1zM76 14h1v1h-1zM83 14h1v1h-1zM0 15h1v1h-1zM17 15h1v1h-1zM24 15h1v1h-1zM83 15h1v1h-1zM100 15h1v1h-1zM120 15h1v1h-1zM83 16h1v1h-1zM108 16h1v1h-1zM36 17h1v1h-1zM64 17h1v1h-1zM74 17h1v1h-1zM83 17h1v1h-1zM90 17h1v1h-1zM83 18h1v1h-1zM110 18h1v1h-1zM28 19h1v1h-1zM34 19h1v1h-1zM66 19h1v1h-1zM72 19h1v1h-1zM83 19h1v1h-1zM83 20h1v1h-1zM92 20h1v1h-1zM3 22h1v1h-1zM117 22h1v1h-1zM5 24h1v1h-1zM115 24h1v1h-1z" />
      <path fillOpacity="0.875" d="M12 0h1v1h-1zM108 0h1v1h-1zM8 1h1v1h-1zM112 1h1v1h-1zM9 2h1v1h-1zM111 2h1v1h-1zM7 3h1v1h-1zM113 3h1v1h-1zM3 7h1v1h-1zM11 7h1v1h-1zM117 7h1v1h-1zM1 8h1v1h-1zM103 8h1v1h-1zM119 8h1v1h-1zM2 9h1v1h-1zM45 9h1v1h-1zM63 9h1v1h-1zM75 9h1v1h-1zM91 9h1v1h-1zM105 9h1v1h-1zM118 9h1v1h-1zM48 10h1v1h-1zM107 11h1v1h-1zM62 12h1v1h-1zM76 12h1v1h-1zM92 12h1v1h-1zM12 13h1v1h-1zM15 13h1v1h-1zM38 13h1v1h-1zM102 13h1v1h-1zM15 14h1v1h-1zM38 14h1v1h-1zM51 14h1v1h-1zM107 14h1v1h-1zM51 16h1v1h-1zM26 17h1v1h-1zM99 17h1v1h-1zM2 18h1v1h-1zM118 18h1v1h-1zM1 19h1v1h-1zM119 19h1v1h-1zM3 20h1v1h-1zM10 20h1v1h-1zM16 20h1v1h-1zM54 20h1v1h-1zM99 20h1v1h-1zM117 20h1v1h-1zM7 24h1v1h-1zM113 24h1v1h-1zM9 25h1v1h-1zM111 25h1v1h-1zM8 26h1v1h-1zM112 26h1v1h-1zM12 27h1v1h-1zM108 27h1v1h-1z" />
      <path fillOpacity="0.8125" d="M6 2h1v1h-1zM114 2h1v1h-1zM2 6h1v1h-1zM118 6h1v1h-1zM27 7h1v1h-1zM73 7h1v1h-1zM90 8h1v1h-1zM92 8h1v1h-1zM37 9h1v1h-1zM36 10h1v1h-1zM45 10h1v1h-1zM64 10h1v1h-1zM24 11h1v1h-1zM45 11h1v1h-1zM38 12h1v1h-1zM45 12h1v1h-1zM48 12h1v1h-1zM45 13h1v1h-1zM45 14h1v1h-1zM45 15h1v1h-1zM62 15h1v1h-1zM76 15h1v1h-1zM45 16h1v1h-1zM45 17h1v1h-1zM35 18h1v1h-1zM45 18h1v1h-1zM65 18h1v1h-1zM92 18h1v1h-1zM10 19h1v1h-1zM16 19h1v1h-1zM18 19h1v1h-1zM45 19h1v1h-1zM28 20h1v1h-1zM45 20h1v1h-1zM66 20h1v1h-1zM72 20h1v1h-1zM111 20h1v1h-1zM2 21h1v1h-1zM118 21h1v1h-1zM6 25h1v1h-1zM114 25h1v1h-1z" />
      <path fillOpacity="0.75" d="M11 0h1v1h-1zM109 0h1v1h-1zM35 7h1v1h-1zM46 7h1v1h-1zM65 7h1v1h-1zM74 10h1v1h-1zM102 10h1v1h-1zM0 11h1v1h-1zM76 11h1v1h-1zM91 11h1v1h-1zM103 11h1v1h-1zM120 11h1v1h-1zM89 13h1v1h-1zM108 13h1v1h-1zM38 15h1v1h-1zM90 15h1v1h-1zM0 16h1v1h-1zM89 16h1v1h-1zM120 16h1v1h-1zM25 18h1v1h-1zM27 18h1v1h-1zM73 18h1v1h-1zM100 18h1v1h-1zM26 19h1v1h-1zM91 19h1v1h-1zM98 19h1v1h-1zM34 20h1v1h-1zM11 27h1v1h-1zM109 27h1v1h-1z" />
      <path fillOpacity="0.6875" d="M6 4h1v1h-1zM114 4h1v1h-1zM31 6h1v1h-1zM69 6h1v1h-1zM91 7h1v1h-1zM66 8h1v1h-1zM11 9h1v1h-1zM26 10h1v1h-1zM91 10h1v1h-1zM49 11h1v1h-1zM62 11h1v1h-1zM106 12h1v1h-1zM50 15h1v1h-1zM52 15h1v1h-1zM19 16h1v1h-1zM24 16h1v1h-1zM101 16h1v1h-1zM19 17h1v1h-1zM17 18h1v1h-1zM9 19h1v1h-1zM53 19h1v1h-1zM64 19h1v1h-1zM74 19h1v1h-1zM109 19h1v1h-1z" />
      <path fillOpacity="0.625" d="M4 6h1v1h-1zM14 6h2v1h-2zM30 6h1v1h-1zM32 6h1v1h-1zM68 6h1v1h-1zM70 6h1v1h-1zM116 6h1v1h-1zM28 8h1v1h-1zM34 8h1v1h-1zM104 9h1v1h-1zM38 11h1v1h-1zM47 11h1v1h-1zM10 12h1v1h-1zM13 12h1v1h-1zM101 12h1v1h-1zM102 14h1v1h-1zM109 15h1v1h-1zM62 16h1v1h-1zM76 16h1v1h-1zM63 18h1v1h-1zM75 18h1v1h-1zM11 19h1v1h-1zM33 19h1v1h-1zM36 19h1v1h-1zM67 19h1v1h-1zM71 19h1v1h-1zM4 21h1v1h-1zM116 21h1v1h-1zM6 23h1v1h-1zM114 23h1v1h-1z" />
      <path fillOpacity="0.5625" d="M10 0h1v1h-1zM110 0h1v1h-1zM10 2h1v1h-1zM110 2h1v1h-1zM5 5h1v1h-1zM115 5h1v1h-1zM13 6h1v1h-1zM16 6h1v1h-1zM56 7h1v1h-1zM18 8h1v1h-1zM56 8h1v1h-1zM72 8h1v1h-1zM106 8h1v1h-1zM56 9h1v1h-1zM0 10h1v1h-1zM11 10h1v1h-1zM56 10h1v1h-1zM120 10h1v1h-1zM56 11h1v1h-1zM56 12h1v1h-1zM16 13h1v1h-1zM56 13h1v1h-1zM88 13h1v1h-1zM14 14h1v1h-1zM56 14h1v1h-1zM90 14h1v1h-1zM100 14h1v1h-1zM56 15h1v1h-1zM36 16h1v1h-1zM56 16h1v1h-1zM64 16h1v1h-1zM0 17h1v1h-1zM2 17h1v1h-1zM56 17h1v1h-1zM108 17h1v1h-1zM118 17h1v1h-1zM120 17h1v1h-1zM37 18h1v1h-1zM56 18h1v1h-1zM29 19h1v1h-1zM56 19h1v1h-1zM93 19h1v1h-1zM56 20h1v1h-1zM5 22h1v1h-1zM115 22h1v1h-1zM10 25h1v1h-1zM110 25h1v1h-1zM10 27h1v1h-1zM110 27h1v1h-1z" />
      <path fillOpacity="0.5" d="M29 6h1v1h-1zM33 6h1v1h-1zM67 6h1v1h-1zM71 6h1v1h-1zM104 6h1v1h-1zM12 8h1v1h-1zM47 8h1v1h-1zM35 9h1v1h-1zM65 9h1v1h-1zM2 10h1v1h-1zM105 10h1v1h-1zM118 10h1v1h-1zM85 13h3v1h-3zM38 16h1v1h-1zM74 16h1v1h-1zM91 16h1v1h-1zM54 17h1v1h-1zM110 17h1v1h-1zM19 18h1v1h-1zM15 19h1v1h-1zM17 20h1v1h-1z" />
      <path fillOpacity="0.4375" d="M44 6h2v1h-2zM55 6h1v1h-1zM83 6h6v1h-6zM105 6h1v1h-1zM103 7h1v1h-1zM9 10h1v1h-1zM24 10h1v1h-1zM76 10h1v1h-1zM107 10h1v1h-1zM36 11h1v1h-1zM50 12h1v1h-1zM18 14h1v1h-1zM88 15h1v1h-1zM17 16h1v1h-1zM26 16h1v1h-1zM53 16h1v1h-1zM99 16h1v1h-1zM52 18h1v1h-1zM90 18h1v1h-1zM12 19h1v1h-1zM32 19h1v1h-1zM9 20h1v1h-1zM27 20h1v1h-1z" />
      <path fillOpacity="0.375" d="M7 1h1v1h-1zM113 1h1v1h-1zM8 3h1v1h-1zM112 3h1v1h-1zM17 6h1v1h-1zM1 7h1v1h-1zM54 7h1v1h-1zM119 7h1v1h-1zM3 8h1v1h-1zM54 8h1v1h-1zM89 8h1v1h-1zM117 8h1v1h-1zM9 9h1v1h-1zM27 9h1v1h-1zM54 9h1v1h-1zM73 9h1v1h-1zM46 10h1v1h-1zM54 10h1v1h-1zM62 10h1v1h-1zM93 10h1v1h-1zM54 11h1v1h-1zM64 11h1v1h-1zM74 11h1v1h-1zM54 12h1v1h-1zM11 13h1v1h-1zM54 13h1v1h-1zM49 14h1v1h-1zM54 14h1v1h-1zM16 15h1v1h-1zM54 15h1v1h-1zM102 16h6v1h-6zM13 19h2v1h-2zM30 19h1v1h-1zM68 19h1v1h-1zM70 19h1v1h-1zM111 19h1v1h-1zM117 19h1v1h-1zM1 20h1v1h-1zM65 20h1v1h-1zM73 20h1v1h-1zM119 20h1v1h-1zM8 24h1v1h-1zM112 24h1v1h-1zM7 26h1v1h-1zM113 26h1v1h-1z" />
      <path fillOpacity="0.3125" d="M4 3h1v1h-1zM116 3h1v1h-1zM3 4h1v1h-1zM117 4h1v1h-1zM12 6h1v1h-1zM89 6h1v1h-1zM17 8h1v1h-1zM102 9h1v1h-1zM38 10h1v1h-1zM26 11h1v1h-1zM93 11h1v1h-1zM90 12h1v1h-1zM103 12h1v1h-1zM108 12h1v1h-1zM19 15h1v1h-1zM36 15h1v1h-1zM54 16h1v1h-1zM17 17h1v1h-1zM24 17h1v1h-1zM98 18h1v1h-1zM3 19h1v1h-1zM31 19h1v1h-1zM69 19h1v1h-1zM100 19h1v1h-1zM35 20h1v1h-1zM3 23h1v1h-1zM117 23h1v1h-1zM4 24h1v1h-1zM116 24h1v1h-1z" />
      <path fillOpacity="0.25" d="M9 0h1v1h-1zM111 0h1v1h-1zM11 2h1v1h-1zM109 2h1v1h-1zM28 6h1v1h-1zM56 6h1v1h-1zM72 6h1v1h-1zM10 7h1v1h-1zM25 8h1v1h-1zM75 8h1v1h-1zM0 9h1v1h-1zM48 9h1v1h-1zM93 9h1v1h-1zM120 9h1v1h-1zM2 11h1v1h-1zM9 11h1v1h-1zM118 11h1v1h-1zM14 12h1v1h-1zM36 12h1v1h-1zM92 13h1v1h-1zM106 13h1v1h-1zM13 14h1v1h-1zM103 14h4v1h-4zM64 15h1v1h-1zM74 15h1v1h-1zM2 16h1v1h-1zM118 16h1v1h-1zM62 17h1v1h-1zM76 17h1v1h-1zM0 18h1v1h-1zM120 18h1v1h-1zM94 20h1v1h-1zM109 20h1v1h-1zM13 21h2v1h-2zM31 21h1v1h-1zM69 21h1v1h-1zM11 25h1v1h-1zM109 25h1v1h-1zM9 27h1v1h-1zM111 27h1v1h-1z" />
      <path fillOpacity="0.1875" d="M5 2h1v1h-1zM115 2h1v1h-1zM34 6h1v1h-1zM66 6h1v1h-1zM19 7h1v1h-1zM26 7h1v1h-1zM64 7h1v1h-1zM74 7h1v1h-1zM106 7h1v1h-1zM29 8h1v1h-1zM33 8h1v1h-1zM37 8h1v1h-1zM63 8h1v1h-1zM67 8h1v1h-1zM71 8h1v1h-1zM88 8h1v1h-1zM104 10h1v1h-1zM12 11h1v1h-1zM101 11h1v1h-1zM64 12h1v1h-1zM74 12h1v1h-1zM36 13h1v1h-1zM48 13h1v1h-1zM51 13h1v1h-1zM36 14h1v1h-1zM109 14h1v1h-1zM26 15h1v1h-1zM38 17h1v1h-1zM51 17h1v1h-1zM92 17h1v1h-1zM101 17h1v1h-1zM97 20h1v1h-1zM12 21h1v1h-1zM30 21h1v1h-1zM32 21h1v1h-1zM68 21h1v1h-1zM70 21h1v1h-1z" />
      <path fillOpacity="0.125" d="M12 2h1v1h-1zM108 2h1v1h-1zM2 5h1v1h-1zM118 5h1v1h-1zM18 6h1v1h-1zM54 6h1v1h-1zM36 7h1v1h-1zM13 8h1v1h-1zM16 8h1v1h-1zM85 8h3v1h-3zM105 11h1v1h-1zM2 12h1v1h-1zM26 12h1v1h-1zM118 12h1v1h-1zM17 13h1v1h-1zM64 13h1v1h-1zM100 13h1v1h-1zM64 14h1v1h-1zM74 14h1v1h-1zM2 15h1v1h-1zM118 15h1v1h-1zM35 17h1v1h-1zM89 17h1v1h-1zM34 18h1v1h-1zM66 18h1v1h-1zM108 18h1v1h-1zM91 20h1v1h-1zM15 21h1v1h-1zM2 22h1v1h-1zM118 22h1v1h-1zM5 25h1v1h-1zM12 25h1v1h-1zM108 25h1v1h-1zM115 25h1v1h-1z" />
      <path fillOpacity="0.0625" d="M7 4h1v1h-1zM113 4h1v1h-1zM46 6h1v1h-1zM90 6h1v1h-1zM103 6h1v1h-1zM4 7h1v1h-1zM43 7h1v1h-1zM92 7h1v1h-1zM116 7h1v1h-1zM9 8h1v1h-1zM43 8h1v1h-1zM24 9h1v1h-1zM43 9h1v1h-1zM62 9h1v1h-1zM76 9h1v1h-1zM90 9h1v1h-1zM107 9h1v1h-1zM43 10h1v1h-1zM49 10h1v1h-1zM43 11h1v1h-1zM43 12h1v1h-1zM47 12h1v1h-1zM93 12h1v1h-1zM23 13h1v1h-1zM26 13h1v1h-1zM43 13h1v1h-1zM74 13h1v1h-1zM26 14h1v1h-1zM43 14h1v1h-1zM52 14h1v1h-1zM91 14h1v1h-1zM43 15h1v1h-1zM85 15h3v1h-3zM99 15h1v1h-1zM43 16h1v1h-1zM50 16h1v1h-1zM110 16h1v1h-1zM27 17h1v1h-1zM43 17h1v1h-1zM65 17h1v1h-1zM73 17h1v1h-1zM9 18h1v1h-1zM28 18h1v1h-1zM43 18h1v1h-1zM72 18h1v1h-1zM19 19h1v1h-1zM25 19h1v1h-1zM43 19h1v1h-1zM63 19h1v1h-1zM75 19h1v1h-1zM4 20h1v1h-1zM18 20h1v1h-1zM43 20h1v1h-1zM53 20h1v1h-1zM116 20h1v1h-1zM11 21h1v1h-1zM29 21h1v1h-1zM33 21h1v1h-1zM44 21h2v1h-2zM55 21h1v1h-1zM67 21h1v1h-1zM71 21h1v1h-1zM83 21h2v1h-2zM92 21h2v1h-2zM98 21h1v1h-1zM110 21h2v1h-2zM7 23h1v1h-1zM113 23h1v1h-1z" />
      </g>
    </svg>
  )
}
const LEGEND = { viewBox: '0 0 24 24', 'aria-hidden': true }
/** A speaker in outline, struck through from upper left to lower right. */
// The keys' symbols, at the sizes printed on units as sold (a photo of a production unit with its
// keys lit, where a square key is about 114 px across): the mute speaker 0.34 of its key wide and
// 0.39 tall with its slash, the plus and minus 0.27 wide in a stroke about 2 px, the back arrow
// just under half its key across and heavy, and the three transport symbols about 0.32 wide and
// 0.18 tall with their triangles touching.
export const KeyMute = () => (
  <svg {...LEGEND}><path d="M7.200 9.400h3l5-3.600v12.400l-5-3.600h-3zM10.200 9.400v5.200" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="M5.900 4.900l12.200 14.200" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
)
export const KeyPlus = () => <svg {...LEGEND}><path d="M12 6.500v11M6.500 12h11" stroke="currentColor" strokeWidth="1.75" /></svg>
export const KeyMinus = () => <svg {...LEGEND}><path d="M6.500 12h11" stroke="currentColor" strokeWidth="1.75" /></svg>
/** An arrow that runs right, turns, and comes back to point left. */
export const KeyBack = () => (
  <svg {...LEGEND}><g transform="translate(12.2 11) scale(1.13) translate(-12.2 -11)"><path d="M7 8.500h7.200a4 4 0 0 1 0 8H7.500" fill="none" stroke="currentColor" strokeWidth="2.05" strokeLinecap="round" /><path d="M9.800 4.900 5.300 8.500l4.500 3.600z" fill="currentColor" /></g></svg>
)
export const KeyPrev = () => <svg {...LEGEND}><rect x="5.600" y="8.350" width="1.4" height="7.3" fill="currentColor" /><path d="M12.850 8.350v7.300l-5.550-3.650zM18.400 8.350v7.300l-5.550-3.650z" fill="currentColor" /></svg>
export const KeyPlay = () => <svg {...LEGEND}><path d="M5.800 8.350v7.300l6.400-3.650z" fill="currentColor" /><rect x="13.500" y="8.350" width="1.5" height="7.3" fill="currentColor" /><rect x="16.700" y="8.350" width="1.5" height="7.3" fill="currentColor" /></svg>
export const KeyNext = () => <svg {...LEGEND}><path d="M5.600 8.350v7.300l5.550-3.650zM11.150 8.350v7.300l5.550-3.650z" fill="currentColor" /><rect x="17" y="8.350" width="1.4" height="7.3" fill="currentColor" /></svg>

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

// --- the screen ---------------------------------------------------------------------------------
const PX = { shapeRendering: 'crispEdges', 'aria-hidden': true }

/** The blue tile that says what a room's music is doing: playing, paused, or stopped. The tile is
 *  eighteen pixels square with a soft edge, or fourteen (`small`, on the Queue's playing row), in
 *  the middle of a box of twenty-two; the mark is six pixels tall. */
export function PlayBadge({ state = 'stop', className = '', small = false }) {
  const kind = state === 'play' || state === 'PLAYING' || state === 'TRANSITIONING' ? 'play' : /^PAUSED/.test(state) || state === 'pause' ? 'pause' : 'stop'
  const at = small ? 4 : 2
  const side = small ? 14 : 18
  return (
    <svg className={`c1-badge ${className}`} viewBox="0 0 22 22" width="22" height="22" overflow="visible" aria-hidden="true">
      <rect x={at - 0.5} y={at - 0.5} width={side + 1} height={side + 1} rx={small ? 4 : 5} fill="#2f86d2" fillOpacity="0.4" />
      <rect x={at} y={at} width={side} height={side} rx={small ? 3.5 : 4.5} fill="#3089d3" />
      {kind === 'play' ? <path d="M10 7v6.400l3.500-3.200z" fill="#fff" /> : kind === 'pause' ? <><rect x="8" y="8" width="2" height="6" fill="#fff" /><rect x="12" y="8" width="2" height="6" fill="#fff" /></> : <rect x="8" y="8" width="6" height="6" fill="#fff" />}
    </svg>
  )
}
/** A room whose speakers run other software: a gray tile with a turning arrow. */
export const UpdateBadge = () => (
  <svg className="c1-badge" viewBox="0 0 22 22" width="22" height="22" aria-hidden="true">
    <rect x="1" y="1" width="20" height="20" rx="4" fill="#8a929c" stroke="#69717c" /><path d="M15.500 11a4.500 4.500 0 1 1-1.600-3.400" fill="none" stroke="#fff" strokeWidth="1.8" /><path d="M15.800 4.800v4.400h-4.400z" fill="#fff" />
  </svg>
)

// On the charger the battery fills over and over: empty for ten frames of twelve a second, each
// step up for four, and full for eight.
const CHARGE_MS = [833, 333, 333, 333, 333, 333, 667]
function useChargeStep(charging) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (!charging) return undefined
    const timer = setTimeout(() => setStep((v) => (v + 1) % CHARGE_MS.length), CHARGE_MS[step])
    return () => clearTimeout(timer)
  }, [charging, step])
  useEffect(() => { if (!charging) setStep(0) }, [charging])
  return step
}

/** The battery: a pale glossy body, gray at its edge, that fills with amber from the left in six
 *  steps; what is not filled stays pale. */
export function Battery({ bars }) {
  const charging = bars === 'charging'
  const step = useChargeStep(charging)
  const fill = charging ? step : Math.max(0, Math.min(6, Number(bars) || 0))
  // Each battery names its own gradients: one drawn on a hidden screen would otherwise lend its
  // names to the one in view, and a gradient that is not displayed paints nothing.
  const id = `c1b${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg className="c1-battery" viewBox="0 0 19 11" width="19" height="11" {...PX}>
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ededed" /><stop offset="0.3" stopColor="#ffffff" /><stop offset="1" stopColor="#d6d6d6" /></linearGradient>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f7b233" /><stop offset="0.28" stopColor="#ffe59a" /><stop offset="0.45" stopColor="#f9b62e" /><stop offset="1" stopColor="#f0a215" /></linearGradient>
      </defs>
      <rect x="0" y="1" width="17" height="9" rx="1" fill="#7d838b" /><rect x="17" y="4" width="2" height="3" fill="#b9bcc0" />
      <rect x="1" y="2" width="16" height="7" fill={`url(#${id}-body)`} />
      {fill > 0 && <rect x="1" y="2" width={Math.round(fill * 2.5)} height="7" fill={`url(#${id}-fill)`} />}
    </svg>
  )
}
/** The signal: one short red bar when there is none, else one to four green bars, rising. */
export function Signal({ bars = 4 }) {
  // Bars three wide, a pixel apart, standing on one line three pixels above the foot of the
  // picture; the first five tall and each next one a pixel taller. Each is lit from the top left.
  const bar = (i, [lit, body, shade, corner, glint]) => {
    const x = 1 + i * 4
    const y = 6 - i
    const h = 5 + i
    return (
      <g key={i}>
        <rect x={x} y={y} width="3" height={h} fill={body} />
        <path d={`M${x} ${y}h3v1h-2v${h - 1}h-1z`} fill={lit} />
        <path d={`M${x + 2} ${y + 1}h1v${h - 1}h-2v-1h1z`} fill={shade} />
        <rect x={x} y={y} width="1" height="1" fill={glint} />
        <rect x={x + 2} y={y + h - 1} width="1" height="1" fill={corner} />
      </g>
    )
  }
  const GREEN = ['#c4ed0a', '#9abd01', '#90b100', '#87a600', '#e5fd85']
  const RED = ['#cf7f71', '#c8351c', '#bb311a', '#af2e18', '#ecc8c2']
  return (
    <svg className="c1-signal" viewBox="0 0 17 14" width="17" height="14" {...PX}>
      {bars <= 0 ? bar(0, RED) : [0, 1, 2, 3].slice(0, bars).map((i) => bar(i, GREEN))}
    </svg>
  )
}

/** A single note: a row that is one track. Six by eight: a round head at the lower left, a stem,
 *  and a short flag off its top. */
const NOTE = <><ellipse cx="1.900" cy="6.400" rx="1.900" ry="1.600" fill="currentColor" /><path d="M2.900 0h1.100v0.800l1.500 1.200v1.700l-1.500-1.100v3.800h-1.100z" fill="currentColor" /></>
export const Note = ({ className = '' }) => <svg className={`c1-note ${className}`} viewBox="0 0 6 8" width="6" height="8" aria-hidden="true">{NOTE}</svg>
/** Two notes joined: the row that stands for every track of a list. A little larger than the
 *  single note, and drawn a pixel up and to the left of where that one sits. */
export const Notes = () => (
  <svg className="c1-note" viewBox="0 0 8 10" width="8" height="10" style={{ margin: '-1px 0 0 -1px' }} aria-hidden="true">
    <path d="M2.400 0.300h4.900v7.400h-1.100v-5.400h-2.700v6h-1.100z" fill="currentColor" />
    <ellipse cx="1.800" cy="8.400" rx="1.800" ry="1.400" fill="currentColor" /><ellipse cx="5.600" cy="7.800" rx="1.800" ry="1.400" fill="currentColor" />
  </svg>
)
/** A note struck through in red: a track that cannot be played. */
export const NoPlay = () => <svg className="c1-note" viewBox="0 0 6 8" width="6" height="8" aria-hidden="true">{NOTE}<path d="M0 0.300l6 7.400" stroke="#c8281e" strokeWidth="1.700" /></svg>
/** The orange list mark beside "In Queue:". */
export const QueueMark = () => <svg className="c1-queuemark" viewBox="0 0 13 13" width="13" height="13" {...PX}><rect x="1" y="1" width="11" height="11" rx="2" fill="#ee8c4b" /><rect x="3" y="3" width="7" height="1" fill="#fff" /><rect x="3" y="6" width="7" height="1" fill="#fff" /><rect x="3" y="9" width="7" height="1" fill="#fff" /></svg>
/** The arrow at the end of a highlighted row that opens a further list. */
export const More = () => <svg className="c1-more" viewBox="0 0 21 20" width="21" height="20" aria-hidden="true"><path d="M5.500 4.500v11.500" stroke="#a4d2ed" /><path d="M6.500 4.500v11.500" stroke="#e5f7fd" /><path d="M11.700 6.700l3.800 3.600-3.800 3.600" fill="none" stroke="#ee8d4a" strokeWidth="1.700" /></svg>

export const Shuffle = () => (
  <svg viewBox="0 0 16 13" width="16" height="13" aria-hidden="true">
    <path d="M0 3h4l5.500 7H13M0 10h4l5.500-7H13" fill="none" stroke="#2f86d2" strokeWidth="2" />
    <path d="M12.500 0.300L16 3l-3.500 2.700zM12.500 7.300L16 10l-3.500 2.700z" fill="#2f86d2" />
  </svg>
)
/** Two lines round a rounded box, each ending in an arrowhead: the upper one's points right, the lower one's left. */
export const Repeat = () => (
  <svg viewBox="0 0 15 13" width="15" height="13" aria-hidden="true">
    <path d="M4 3H3.500A2.500 2.500 0 0 0 1 5.500v2A2.500 2.500 0 0 0 3.500 10h3M11 10h0.500A2.500 2.500 0 0 0 14 7.500v-2A2.500 2.500 0 0 0 11.500 3h-3" fill="none" stroke="#2f86d2" strokeWidth="2" />
    <path d="M3.800 0.300L7.300 3 3.800 5.700zM11.200 7.300L7.700 10l3.500 2.700z" fill="#2f86d2" />
  </svg>
)
/** Two bars, each ending in a small ring: the upper one's ring at its left, the lower one's at its right. */
export const Crossfade = () => <svg viewBox="0 0 16 11" width="16" height="11" {...PX}><g fill="none" stroke="#2f86d2"><path d="M6 2h10M0 9h9" strokeWidth="2" /><circle cx="4.500" cy="2" r="1.500" /><circle cx="10.500" cy="9" r="1.500" /></g></svg>
/** A clock face: the sleep timer is running. */
export const SleepMark = () => <svg viewBox="0 0 14 17" width="14" height="17" aria-hidden="true"><rect x="5" y="0" width="4" height="2" fill="#2f86d2" /><circle cx="7" cy="10" r="6" fill="#fff" stroke="#2f86d2" strokeWidth="2" /><circle cx="7" cy="10" r="4.600" fill="none" stroke="#9ccdf2" strokeWidth="0.900" /><path d="M7 6.500V10h3" fill="none" stroke="#2f86d2" strokeWidth="1.5" /></svg>
/** The small blue bell at the corner of Now Playing while an alarm sounds: thirteen by fourteen. */
export const AlarmMark = () => (
  <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
    <path d="M6.500 0C4.300 0 3.100 2 2.900 4.800 2.700 7.400 2 8.600 0.500 9.700V11.500H12.500V9.700C11 8.600 10.300 7.400 10.100 4.800 9.900 2 8.700 0 6.500 0z" fill="#2488d0" />
    <path d="M4.300 2.200C3.600 3.300 3.500 5.200 3.300 6.600 3.100 7.900 2.500 8.900 1.600 9.700" fill="none" stroke="#66b5ee" strokeWidth="0.900" />
    <rect x="0.500" y="10" width="12" height="1.500" fill="#4aa3e6" /><circle cx="6.500" cy="12.500" r="1.400" fill="#2184c8" />
  </svg>
)
/** A bell: an alarm is set, or sounding. */
export function Bell({ className = '', size = 14 }) {
  return (
    <svg className={`c1-bell ${className}`} viewBox="0 0 28 25" width={size * 28 / 25} height={size} aria-hidden="true">
      <path d="M14 2c-5 0-7.500 4-7.500 9.500 0 3-1.500 5-3.500 6.500h22c-2-1.500-3.500-3.500-3.500-6.500C21.500 6 19 2 14 2z" fill="#f3b214" stroke="#c88a00" />
      <ellipse cx="14" cy="18.500" rx="11.500" ry="2.200" fill="#ffd34d" stroke="#c88a00" /><circle cx="14" cy="22" r="2.200" fill="#c88a00" /><path d="M10 6c1-1.800 2.300-2.500 4-2.500" fill="none" stroke="#fff3c0" strokeWidth="1.300" strokeLinecap="round" />
    </svg>
  )
}
/** One "z" of the three that rise from a snoozed bell. */
export const Zed = () => <svg viewBox="0 0 6 7" width="6" height="7" aria-hidden="true"><path d="M0 0.500h5.500L0.500 6.500H6" fill="none" stroke="#57a9eb" strokeLinejoin="miter" /></svg>
/** The tick of a check box, and the up and down triangles a moving track carries: plain orange,
 *  with a blue-gray line along the flat side. */
export const Tick = () => <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.500 6.500l2.500 2.500 4.500-6" fill="none" stroke="#1d6db4" strokeWidth="2" /></svg>
export const GrabUp = () => <svg viewBox="0 0 19 12" width="19" height="12" aria-hidden="true"><path d="M9.500 0.500 18 10.500H1z" fill="#ed8b4e" /><path d="M1 11h17" stroke="#6590ac" /></svg>
export const GrabDown = () => <svg viewBox="0 0 19 12" width="19" height="12" aria-hidden="true"><path d="M9.500 11 18 1H1z" fill="#ed8b4e" /><path d="M1 0.500h17" stroke="#6590ac" /></svg>

/** The tile at the head of a muted volume row: a speaker struck through. A room that is not muted has none. */
export function VolumeTile({ muted }) {
  if (!muted) return null
  return (
    <svg className="c1-voltile" viewBox="0 0 22 22" width="22" height="22" aria-hidden="true">
      <rect x="1" y="1" width="20" height="20" rx="4" fill="#3489ca" />
      <path d="M5.500 6l10.500 10.500" stroke="#287ab9" strokeWidth="3.400" strokeLinecap="square" />
      <path d="M7.500 9h3l3.500-3.500v11L10.500 13h-3z" fill="#fff" stroke="#287ab9" strokeLinejoin="round" />
      <path d="M5.500 6l10.500 10.500" stroke="#f4c9a8" strokeWidth="1.800" strokeLinecap="square" />
    </svg>
  )
}

/** What stands where a cover would be, by what is playing. `kind` is 'none' (nothing loaded),
 *  'missing' (music with no cover), 'radio', 'linein', 'tv', or 'alarm'. */
export function ArtPlaceholder({ kind = 'missing' }) {
  if (kind === 'none') return <svg className="c1-art-fill" viewBox="0 0 108 108" aria-hidden="true"><rect width="108" height="108" fill="#fff" /><rect x="4" y="4" width="100" height="100" fill="#84c0e9" /></svg>
  if (kind === 'missing') {
    return (
      <svg className="c1-art-fill" viewBox="0 0 108 108" aria-hidden="true">
        <rect width="108" height="108" fill="#fff" />
        {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={4 + c * 33.4} y={4 + r * 33.4} width="33.400" height="33.400" fill={(r + c) % 2 ? '#c7e4f8' : '#a5d4f6'} />))}
      </svg>
    )
  }
  return (
    <svg className="c1-art-fill" viewBox="0 0 108 108" aria-hidden="true">
      <rect width="108" height="108" fill="#fff" /><rect x="4" y="4" width="100" height="100" fill="#8cc4ee" />
      <g fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {kind === 'radio' && <><rect x="32" y="48" width="44" height="30" rx="4" fill="#fff" stroke="none" /><path d="M36 44 60 30" /><path d="M66 30a12 12 0 0 1 12 8M66 22a20 20 0 0 1 20 14" strokeWidth="2" /><path d="M38 56h20M38 62h20M38 68h20" stroke="#8cc4ee" strokeWidth="2" /><circle cx="67" cy="58" r="3" fill="#8cc4ee" stroke="none" /></>}
        {kind === 'linein' && <><rect x="26" y="40" width="56" height="32" rx="4" fill="#fff" stroke="none" /><circle cx="42" cy="56" r="7" stroke="#8cc4ee" /><circle cx="66" cy="56" r="7" stroke="#8cc4ee" /><path d="M36 78v6M72 78v6" /></>}
        {kind === 'tv' && <><rect x="24" y="34" width="60" height="38" rx="4" fill="#fff" stroke="none" /><rect x="30" y="40" width="48" height="26" fill="#8cc4ee" stroke="none" /><path d="M42 82h24M54 72v10" /></>}
        {kind === 'alarm' && <><path d="M54 28c-14 0-20 11-20 26 0 8-4 13-9 17h58c-5-4-9-9-9-17 0-15-6-26-20-26z" fill="#fff" stroke="none" /><circle cx="54" cy="80" r="6" fill="#fff" stroke="none" /></>}
      </g>
    </svg>
  )
}
