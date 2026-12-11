import React from 'react'

// The flag of the country a language is most spoken in, or was first spoken in, for the page
// that chooses a language: drawn here, simply, three wide to two high, and hung from a pole at
// a slant with the light falling across its folds (cr300.css), so that it stands out of the
// screen. Sonora's own drawings: the arms on a few are left as their plain shapes.

const W = 60
const H = 40
const star = (cx, cy, r, turn = -90) => Array.from({ length: 10 }, (_, i) => {
  const a = ((turn + i * 36) * Math.PI) / 180
  const d = i % 2 ? r * 0.39 : r
  return `${(cx + d * Math.cos(a)).toFixed(2)},${(cy + d * Math.sin(a)).toFixed(2)}`
}).join(' ')
const rows = (colors) => colors.map((fill, i) => <rect key={i} x="0" y={(H / colors.length) * i} width={W} height={H / colors.length + 0.1} fill={fill} />)
const cols = (colors) => colors.map((fill, i) => <rect key={i} x={(W / colors.length) * i} y="0" width={W / colors.length + 0.1} height={H} fill={fill} />)
// A cross of the north: its upright nearer the pole.
const nordic = (field, cross, inner = null) => (
  <>
    <rect width={W} height={H} fill={field} />
    <rect x="16" y="0" width="10" height={H} fill={cross} /><rect x="0" y="15" width={W} height="10" fill={cross} />
    {inner && <><rect x="18.500" y="0" width="5" height={H} fill={inner} /><rect x="0" y="17.500" width={W} height="5" fill={inner} /></>}
  </>
)

const FLAGS = {
  'en-US': () => (
    <>
      {rows(Array.from({ length: 13 }, (_, i) => (i % 2 ? '#fff' : '#b22234')))}
      <rect width="26" height={(H / 13) * 7} fill="#3c3b6e" />
      {Array.from({ length: 5 }, (_, r) => Array.from({ length: r % 2 ? 5 : 6 }, (_, c) => (
        <polygon key={`${r}-${c}`} points={star(2.600 + c * 4.200 + (r % 2 ? 2.100 : 0), 2.600 + r * 4.100, 1.500)} fill="#fff" />
      )))}
    </>
  ),
  'cs-CZ': () => <>{rows(['#fff', '#d7141a'])}<polygon points={`0,0 ${W / 2},${H / 2} 0,${H}`} fill="#11457e" /></>,
  'da-DK': () => nordic('#c8102e', '#fff'),
  'de-DE': () => rows(['#000', '#dd0000', '#ffce00']),
  'es-ES': () => (
    <>
      <rect width={W} height={H} fill="#aa151b" /><rect y="10" width={W} height="20" fill="#f1bf00" />
      <rect x="14" y="14" width="7" height="9" rx="1" fill="#aa151b" /><rect x="14" y="13" width="7" height="2.500" fill="#c8a400" /><rect x="12" y="15" width="1.500" height="8" fill="#ccc" /><rect x="21.500" y="15" width="1.500" height="8" fill="#ccc" />
    </>
  ),
  'fi-FI': () => nordic('#fff', '#003580'),
  'fr-FR': () => cols(['#0055a4', '#fff', '#ef4135']),
  'hu-HU': () => rows(['#ce2939', '#fff', '#477050']),
  'it-IT': () => cols(['#009246', '#fff', '#ce2b37']),
  'ja-JP': () => <><rect width={W} height={H} fill="#fff" /><circle cx="30" cy="20" r="12" fill="#bc002d" /></>,
  'ko-KR': () => (
    <>
      <rect width={W} height={H} fill="#fff" />
      <g transform="rotate(33.690 30 20)">
        <path d="M20 20a10 10 0 0 1 20 0z" fill="#cd2e3a" /><path d="M20 20a10 10 0 0 0 20 0z" fill="#0047a0" />
        <circle cx="25" cy="20" r="5" fill="#cd2e3a" /><circle cx="35" cy="20" r="5" fill="#0047a0" />
      </g>
      {[[-146.310, 0], [-33.690, 1], [33.690, 2], [146.310, 3]].map(([deg, kind]) => (
        <g key={kind} transform={`rotate(${deg} 30 20) translate(46 20)`} fill="#000">
          {[0, 1, 2].map((i) => {
            const broken = [[false, false, false], [true, false, true], [false, true, false], [true, true, true]][kind][i]
            return broken
              ? <React.Fragment key={i}><rect x={i * 2.400} y="-5" width="1.600" height="4.500" /><rect x={i * 2.400} y="0.500" width="1.600" height="4.500" /></React.Fragment>
              : <rect key={i} x={i * 2.400} y="-5" width="1.600" height="10" />
          })}
        </g>
      ))}
    </>
  ),
  'nl-NL': () => rows(['#ae1c28', '#fff', '#21468b']),
  'nb-NO': () => nordic('#ba0c2f', '#fff', '#00205b'),
  'pl-PL': () => rows(['#fff', '#dc143c']),
  'pt-BR': () => (
    <>
      <rect width={W} height={H} fill="#009c3b" /><polygon points="30,4 55,20 30,36 5,20" fill="#ffdf00" />
      <circle cx="30" cy="20" r="9" fill="#002776" /><path d="M21.400 17.500a22 22 0 0 1 17.400 5.500" fill="none" stroke="#fff" strokeWidth="1.700" />
    </>
  ),
  'pt-PT': () => (
    <>
      <rect width={W} height={H} fill="#da291c" /><rect width="24" height={H} fill="#046a38" />
      <circle cx="24" cy="20" r="8" fill="none" stroke="#ffe900" strokeWidth="2.200" />
      <path d="M20 15.500h8v5.500a4 4 0 0 1-8 0z" fill="#fff" stroke="#da291c" strokeWidth="1.400" />
    </>
  ),
  'sv-SE': () => nordic('#006aa7', '#fecc02'),
  'uk-UA': () => rows(['#0057b7', '#ffd700']),
  'zh-CN': () => (
    <>
      <rect width={W} height={H} fill="#de2910" /><polygon points={star(10, 10, 6)} fill="#ffde00" />
      {[[20, 4, 23], [24, 8, 46], [24, 14, 0], [20, 18, 23]].map(([x, y, turn], i) => <polygon key={i} points={star(x, y, 2, turn)} fill="#ffde00" />)}
    </>
  ),
  'zh-TW': () => (
    <>
      <rect width={W} height={H} fill="#fe0000" /><rect width="30" height="20" fill="#000095" />
      {Array.from({ length: 12 }, (_, i) => <polygon key={i} points="15,2.500 16.600,7 13.400,7" fill="#fff" transform={`rotate(${i * 30} 15 10)`} />)}
      <circle cx="15" cy="10" r="4.300" fill="#000095" /><circle cx="15" cy="10" r="3.600" fill="#fff" />
    </>
  ),
}

export const hasFlag = (code) => Boolean(FLAGS[code])

/** The flag for a language, hung from its pole. Nothing for a language with no flag drawn. */
export default function Flag({ code }) {
  const draw = FLAGS[code]
  if (!draw) return null
  return (
    <span className="c3-flag" key={code} aria-hidden="true">
      <i className="c3-flag-pole" />
      <span className="c3-flag-cloth">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">{draw()}</svg>
        <i className="c3-flag-light" />
      </span>
    </span>
  )
}
