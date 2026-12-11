// node frontend/src/lib/cr300styles.check.mjs
// CR300's screen styles: there are forty-eight, twenty-four of them in motion; Basic Black changes nothing,
// and every other one keeps its type, its dimmer type, and its highlight readable on its own
// ground. A style in motion keeps them readable on its picture at its lightest (or, on a light
// screen, its darkest) as well, has a picture to draw, and a still one for where it cannot.
import { STYLES, DEFAULT_STYLE, styleOf, styleTokens, styleFor, relit, contrast, boundOf } from '../../../themes/cr300/styles.js'
import { PICTURES, HEAD, FOOT } from '../../../themes/cr300/pictures.js'

let failed = 0
const ok = (pass, what, detail = '') => {
  if (!pass) failed++
  if (!pass) console.log(`FAIL ${what}${detail ? `\n      ${detail}` : ''}`)
}
const flat = (color, ground) => {
  const m = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(color)
  if (!m) return color
  const g = [1, 3, 5].map((i) => parseInt(ground.slice(i, i + 2), 16))
  return `#${[m[1], m[2], m[3]].map((v, i) => Math.round(g[i] + (Number(v) - g[i]) * Number(m[4])).toString(16).padStart(2, '0')).join('')}`
}

const STILL = STYLES.filter((s) => !s.motion)
const MOVING = STYLES.filter((s) => s.motion)
ok(STYLES.length === 48, 'forty-eight styles', `got ${STYLES.length}`)
for (const [name, list, dark, light] of [['still', STILL, 12, 12], ['in motion', MOVING, 12, 12]]) {
  ok(list.length === dark + light, `${dark + light} ${name}`, `got ${list.length}`)
  ok(list.filter((s) => s.tone === 'dark').length === dark, `${dark} of those ${name} dark`)
  ok(list.filter((s) => s.tone === 'light').length === light, `${light} of those ${name} light`)
}
ok(STYLES.findIndex((s) => s.motion) === 24, 'the still ones come first, as they were')
ok(new Set(MOVING.map((s) => s.motion.picture)).size === MOVING.length, 'no two styles share a picture')
ok(Object.keys(PICTURES).length === MOVING.length, 'no picture without a style')
ok(!/`/.test(HEAD + FOOT) && HEAD.includes('uniform vec4 u_art') && FOOT.includes('void main()'), 'the pictures have their head and their foot')
ok(new Set(STYLES.map((s) => s.id)).size === STYLES.length, 'no two share an id')
ok(new Set(STYLES.map((s) => s.name)).size === STYLES.length, 'no two share a name')
ok(STYLES[0].id === DEFAULT_STYLE && STYLES[0].name === 'Basic Black' && STYLES[0].tone === 'dark', 'Basic Black is first, and dark')
ok(styleOf('no-such-style').id === DEFAULT_STYLE, 'a name that is no style is Basic Black')

// Basic Black is the screen as the stylesheet draws it: not one variable.
ok(Object.keys(styleTokens(DEFAULT_STYLE)).length === 0, 'Basic Black sets no variable')
ok(styleFor(DEFAULT_STYLE, null).vars === null && styleFor(DEFAULT_STYLE, null).lamp === undefined, 'Basic Black with nothing playing leaves the case alone')
ok(styleFor(DEFAULT_STYLE, 'hsl(200 80% 68%)').lamp === 'hsl(200 80% 68%)', "Basic Black lights the case with the cover's own color")

const covers = Array.from({ length: 12 }, (_, i) => `hsl(${i * 30} 70% 68%)`)
for (const style of STYLES.slice(1)) {
  const vars = styleTokens(style.id)
  const on = (color) => contrast(flat(color, style.ground), style.ground)
  ok(on(vars['--c3-ink']) >= 7, `${style.name}: the type reads`, on(vars['--c3-ink']).toFixed(2))
  ok(on(vars['--c3-dim']) >= 4.5, `${style.name}: the dimmer type reads`, on(vars['--c3-dim']).toFixed(2))
  ok(on(vars['--c3-faint']) >= 3, `${style.name}: the faint type can be made out`, on(vars['--c3-faint']).toFixed(2))
  if (style.photo) ok(vars['--c3-wall'] === `url("${style.photo}")` && vars['--c3-calm'] === vars['--c3-wall'], `${style.name}: its photograph for a backdrop`)
  else ok(vars['--c3-wall'].startsWith('url("data:image/svg+xml,') && vars['--c3-wall'].length < 9000, `${style.name}: a backdrop, and a small one`, String(vars['--c3-wall'].length))
  if (!style.photo) ok(vars['--c3-calm'] === 'none' || vars['--c3-calm'].startsWith('url("data:image/svg+xml,'), `${style.name}: a plain ground for the pages that are not lists`)
  const svg = decodeURIComponent(vars['--c3-wall'].slice('url("data:image/svg+xml,'.length, -2))
  if (!style.photo) ok(svg.startsWith('<svg ') && svg.endsWith('</svg>') && !svg.includes('NaN') && !svg.includes('undefined'), `${style.name}: the backdrop is a whole picture`)
  ok((style.tone === 'light') === (vars['--c3-glow'] === 'transparent'), `${style.name}: only a dark screen glows`)
  const idle = styleFor(style.id, null)
  ok(contrast(idle.vars['--c3-accent'], style.ground) >= 4.5, `${style.name}: the highlight reads with nothing playing`, contrast(idle.vars['--c3-accent'], style.ground).toFixed(2))
  ok(contrast(idle.vars['--c3-on-accent'] === '#000' ? '#000000' : '#ffffff', idle.vars['--c3-accent']) >= 4.5, `${style.name}: what is written on the highlight reads`)
  ok(Boolean(idle.lamp), `${style.name}: the case has a light of its own`)
  if (style.motion) {
    // The worst the picture puts behind the type: a gray as light as its bound (as dark, on a light screen).
    const edge = boundOf(style)
    const over = (color) => contrast(flat(color, edge), edge)
    const light = style.tone === 'light'
    ok(/^#[0-9a-f]{6}$/.test(edge) && (light ? contrast(edge, '#000000') > contrast(style.ground, '#000000') * 0.45 : contrast(edge, '#ffffff') >= 7), `${style.name}: its bound leaves room for type`, edge)
    ok(over(vars['--c3-ink']) >= 7, `${style.name}: the type reads on its picture`, over(vars['--c3-ink']).toFixed(2))
    ok(over(vars['--c3-dim']) >= 4.5, `${style.name}: the dimmer type reads on its picture`, over(vars['--c3-dim']).toFixed(2))
    ok(over(vars['--c3-faint']) >= 3, `${style.name}: the faint type can be made out on its picture`, over(vars['--c3-faint']).toFixed(2))
    ok(contrast(idle.vars['--c3-accent'], edge) >= 4.5, `${style.name}: the highlight reads on its picture`, contrast(idle.vars['--c3-accent'], edge).toFixed(2))
    for (const cover of covers) ok(contrast(styleFor(style.id, cover).vars['--c3-accent'], edge) >= 4.5, `${style.name}: a cover's color reads on its picture (${cover})`)
    const picture = PICTURES[style.motion.picture]
    ok(Boolean(picture?.source?.includes('vec3 picture(vec2 p, float t, out vec3 spark)')), `${style.name}: has a picture to draw`, style.motion.picture)
    ok(style.motion.colors.length === 6 && style.motion.colors.every((c) => /^#[0-9a-f]{6}$/.test(c)), `${style.name}: six colors`)
    ok(light ? style.motion.peak >= 0.4 && style.motion.peak <= 0.6 : style.motion.peak >= 0.04 && style.motion.peak <= 0.1, `${style.name}: a bound of the right kind`, String(style.motion.peak))
    ok(vars['--c3-glass-pic']?.startsWith('url("data:image/svg+xml,') && Number(vars['--c3-quiet']) > 0.5, `${style.name}: glass for the lens, and a veil for a page of words`)
    ok(vars['--c3-band-pic']?.startsWith('url("data:image/svg+xml,'), `${style.name}: a row on the line`)
  }
  for (const cover of covers) {
    const worn = styleFor(style.id, cover)
    if (style.accent) { ok(worn.vars['--c3-accent'] === style.accent && worn.lamp === (style.lamp || style.accent), `${style.name}: keeps its own highlight whatever plays`); continue }
    if (style.motion) { ok(worn.lamp === cover, `${style.name}: lights the case with the cover's color`); continue }
    ok(worn.lamp === cover, `${style.name}: lights the case with the cover's color`)
    const c = contrast(worn.vars['--c3-accent'], style.ground)
    ok(c >= 4.5, `${style.name}: a cover's color reads (${cover})`, c.toFixed(2))
  }
}
ok(relit('#123456', '#000000', 'dark') === '#123456', 'a color that is not from a cover is left as it is')

console.log(failed ? `${failed} failed` : `ok   ${STYLES.length} styles`)
process.exit(failed ? 1 : 0)
