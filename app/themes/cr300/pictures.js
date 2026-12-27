// The moving pictures behind the screen's styles in motion (styles.js, motion.js): each one a
// small program for the graphics card, run for every point of the screen thirty times a second.
//
// A picture is one function, picture(p, t, spark): `p` is the point in the screen's own pixels
// (800 by 450, from the top left), `t` the picture's clock in seconds, and what comes back is the
// color there, as light (linear, not the screen's own curve). `spark` is for points of light too
// small to matter to the type over them (a star, a mote of dust): everything else is held within
// the style's own bound of lightness afterwards, so the type reads wherever the picture has got to.
// (A style can give its type a shade to stand in instead, `halo`, and then its picture may go well past
// the bound this way: the earth, with the sun on it.)
// On a light screen it may be less than nothing, for a line of ink too fine to matter in the same way.
//
// A picture is staged to the page it is behind. It is told where the cover of what plays stands
// on the page (u_art, u_ring), how far through its song the music is and whether it plays at all
// (u_page), how far the rows that go by under the wheel have carried it (g_pan, for what is near
// to pass quicker than what is far), and a number for the day (u_seed), so that
// each day has hills and a sky of its own. That number never changes while a picture is up:
// nothing in one is put somewhere else because another room or another song has come into view.
// What is of the music itself (the figure on the oscilloscope) is told which figure to draw and
// which it drew before (u_tune), and goes from the one to the other.
//
// The same few things stand before every picture (HEAD) and after it (FOOT): the screen's
// geometry, the six colors of the style, the cover of what plays (as a soft field of color, and as itself), noise
// to draw with, and the finishing every picture gets (a light that travels the lens's rim, rings
// that go out from the cover while the music plays, the bound, and a grain fine enough to keep a
// slow gradient from banding).

// The later pictures each have a file of their own (pictures/), written to the same rules, and
// fetched only when a style that draws one is put on, since the screen wears one of them at a time.
//
// Some pictures do not move (styles.js, `drawn`). They are the same function, drawn once: `t` is
// always nothing in them, the day's number is always the same, and they are told of no page, cover,
// or music. Their edges need no softening of their own (motion.js draws each eight times over).

import LATER from './pictures/index.js'

export const VERTEX = 'attribute vec2 a_at; void main() { gl_Position = vec4(a_at, 0.0, 1.0); }'

export const HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_res;
uniform vec2 u_shift;     // how far aside to draw, in points of the canvas: nothing, except for a picture drawn several times over
uniform float u_time;
uniform vec4 u_page;      // the lens showing, a quiet page, music playing, how far through its song: each 0 to 1
uniform vec4 u_move;      // which cover it is set about (below), rows the wheel has gone, the wheel's stir (0 to 1), a new song's moment (1 down to 0)
uniform float u_place;    // where the rows that go by under the wheel have carried it: from 0 to 1, and halfway to begin with
uniform vec4 u_art;       // the cover on the Now Playing page: its middle, half its side, and how much it is there (0 to 1)
uniform vec4 u_ring;      // the same for the cover among the rooms at Home
// (A picture set about the cover goes by u_move.x: 1 is Now Playing's, 0 the one at Home. A page with
// neither leaves it at the last there was, so that no picture moves because a page has opened over it.)
uniform float u_spin;     // how far a record has turned, in radians
uniform float u_seed;     // a number for the day
uniform vec2 u_hours;     // the time of day here, in seconds since midnight, and whether a clock goes round every twelve hours (1) or twenty-four (0)
uniform vec3 u_sun;       // which way the sun is from the earth now: how much toward the equator at 90 degrees east, the north pole, and the equator at Greenwich
uniform vec4 u_tune;      // the figure to draw for the song, the one drawn before it, and how far over from that to this (0 to 1)
uniform vec4 u_look;      // the bound of lightness, how strong the rings of sound, how far a record is out of its sleeve, and light (1) or dark (0)
uniform vec4 u_rim;       // the light on the lens's rim: its color, and how much of it
uniform vec3 u_ground;
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform vec3 u_c4;
uniform vec3 u_c5;
uniform sampler2D u_cover;
uniform vec4 u_coverLook; // how far to lift the cover's light, how far the cover itself has taken the place of the last (0 to 1), what brings its light up to full, and one to spare
uniform sampler2D u_sleeve;    // the cover itself, a hundred and twenty-eight points across
uniform sampler2D u_sleeveWas; // and the one before it
uniform sampler2D u_photo;     // a photograph the picture paints from, for a style that brings one
uniform float u_photoOn;       // and whether it has come yet (0 or 1)

const float W = 800.0;
const float H = 450.0;
const float WX = 984.0;   // the wheel's middle, off the screen to the right
const float WY = 243.0;
const float ARC = 652.0;  // the arc the lens's rows start on
const float LX = 152.0;   // the middle of the left half
const float TAU = 6.2831853;

// How far what is nearest has slid: up and down, with the rows that go by under the wheel, to one
// end of its way and back again, so it stays in bounds however long a list is. Nothing slides it
// across, and no page that opens or closes moves it at all.
vec2 g_pan;

// A number between 0 and 1 for a number, or for a place on a grid: always the same one for the same,
// and nothing like its neighbor's. What goes in is wrapped first, since the sine some graphics cards
// give is wrong for a large enough angle (past 131072 on one of them) and the numbers then repeat.
float hash1(float n) { return fract(sin(mod(n, 719.0) * 91.3458 + 7.13) * 47453.5453); }
float hash2(vec2 p) { return fract(sin(dot(mod(p, 149.0), vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash22(vec2 p) { p = mod(p, 149.0); return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
// Somewhere of the day's own in a field of noise: the same day, the same place.
vec2 own(float k) { return 37.0 * vec2(hash1(u_seed + k), hash1(u_seed * 1.37 + k + 4.1)); }

// Noise between 0 and 1: a value at each corner of a grid, eased between.
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash2(i);
  float b = hash2(i + vec2(1.0, 0.0));
  float c = hash2(i + vec2(0.0, 1.0));
  float d = hash2(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// The same at five sizes laid over each other, each turned a little so the grid never shows.
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 11.3;
    a *= 0.5;
  }
  return v / 0.96875;
}
float fbm3(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 11.3;
    a *= 0.5;
  }
  return v / 0.875;
}
vec2 turn(vec2 p, float a) { float c = cos(a); float s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 pal(float i) { return i < 0.5 ? u_c0 : i < 1.5 ? u_c1 : i < 2.5 ? u_c2 : i < 3.5 ? u_c3 : i < 4.5 ? u_c4 : u_c5; }

// The cover of what plays, thirty-two points across and already blurred, read so smoothly that
// it is a field of color and no longer a picture. uv runs 0 to 1.
vec3 coverAt(vec2 uv) {
  vec2 at = clamp(uv, 0.0, 1.0) * 31.0 + 1.0;
  vec2 i = floor(at);
  vec2 f = fract(at);
  f = f * f * (3.0 - 2.0 * f);
  vec3 c = texture2D(u_cover, (i + f - 0.5) / 32.0).rgb;
  return pow(c, vec3(2.2));
}
// The cover itself, as light. uv runs 0 to 1 across it, and past its edges it is met by its own
// mirror image, so that it can be laid side by side without a seam. k: how far it has taken
// the place of the cover before it.
vec3 sleeveMix(vec2 uv, float k) {
  uv = 1.0 - abs(mod(uv, 2.0) - 1.0);
  vec3 c = texture2D(u_sleeve, uv).rgb;
  if (k < 0.999) c = mix(texture2D(u_sleeveWas, uv).rgb, c, k);
  return pow(c, vec3(2.2));
}
// Lit to sit within a dark style's bound, as the field of color is.
vec3 sleeveAt(vec2 uv) { return sleeveMix(uv, u_coverLook.y) * u_coverLook.x; }
// With its own light brought up to full: an ink to print with on a light ground.
vec3 sleeveInk(vec2 uv) { return clamp(sleeveMix(uv, u_coverLook.y) * u_coverLook.z, 0.0, 1.0); }
// How far a point is outside the cover on the page (within it, less than nothing), the cover
// taken as a square with its corners rounded and "more" added all round.
float edgeOf(vec2 p, vec4 art, float more) {
  vec2 d = abs(p - art.xy) - (art.z + more - 10.0);
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 10.0;
}
float coverEdge(vec2 p, float more) { return edgeOf(p, u_art, more); }
`

// What most of the pictures that do not move draw with besides, and only they (`kit`, in a picture's
// file): a line, a box, points scattered one to a cell, six-sided tiles, veins, a leaf, the light on
// something that stands up a little from what it lies on, and a pen.
export const KIT = `
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a; vec2 d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
// Points, one to a cell, each up to half of j from the middle of its own: how far off the nearest is,
// and the next nearest, and which cell the nearest is in.
vec4 cells(vec2 p, float j) {
  vec2 g = floor(p);
  vec4 r = vec4(9.0, 9.0, 0.0, 0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = g + vec2(float(x), float(y));
    float d = distance(c + 0.5 + j * (hash22(c) - 0.5), p);
    if (d < r.x) r = vec4(d, r.x, c); else if (d < r.y) r.y = d;
  }
  return r;
}
// Six-sided tiles, a unit from side to side: where in its tile a place is, from the middle, and the
// middle of that tile. hexEdge: how far that is from the nearest side.
vec4 hexes(vec2 p) {
  const vec2 S = vec2(1.0, 1.7320508);
  vec2 a = mod(p, S) - 0.5 * S;
  vec2 b = mod(p - 0.5 * S, S) - 0.5 * S;
  vec2 q = dot(a, a) < dot(b, b) ? a : b;
  return vec4(q, p - q);
}
float hexEdge(vec2 q) { q = abs(q); return 0.5 - max(q.x, dot(q, vec2(0.5, 0.8660254))); }
// A vein: 1 along a line that wanders, and less the farther from it.
float vein(vec2 p) {
  p += 0.6 * (vec2(fbm3(p * 1.6), fbm3(p * 1.6 + 8.3)) - 0.5);
  p += 0.09 * (vec2(noise(p * 7.0), noise(p * 7.0 + 3.1)) - 0.5);
  return 1.0 - abs(2.0 * noise(p) - 1.0);
}
// A leaf from a to b, twice w across at its middle and pointed at both ends: less than nothing inside it.
float leaf(vec2 p, vec2 a, vec2 b, float w) {
  vec2 d = b - a;
  float l = length(d);
  d /= l;
  p -= a;
  float y = dot(p, d) / l;
  return max(abs(p.y * d.x - p.x * d.y) - w * sin(3.14159265 * clamp(y, 0.0, 1.0)), (abs(y - 0.5) - 0.5) * l);
}
// How the light falls, from the upper left, on something h high here, hx a step to the right, and
// hy a step down: 1 where it lies level. The more level_, the less it all counts.
float lit(float h, float hx, float hy, float level_) { return dot(normalize(vec3(h - hx, h - hy, level_)), vec3(-0.46, -0.6, 0.654)) / 0.654; }
// A fine line: 1 within w of it, d being how far off it is.
float hair(float d, float w) { return smoothstep(w + 0.45, w - 0.45, abs(d)); }
// Ink over a light picture, as much of it as a says. It may go deeper than the bound does, by less
// from where the list begins, x being how far across the screen this is.
void pen(inout vec3 col, inout vec3 spark, vec3 ink, float a, float deep, float x) {
  col = mix(col, ink, a);
  spark = spark * (1.0 - a) - a * deep * (1.0 - 0.62 * smoothstep(310.0, 430.0, x)) * (1.0 - ink);
}
`

export const FOOT = `
vec3 shown(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
// In a picture that has them (styles.js, motion.rings), while the music plays, rings go out from
// the cover of it as from a stone dropped in water: a broad soft swell and not a drawn line, two
// in sight at a time, gone within a hand's width.
// About the cover on its own page they keep its shape; among the rooms at Home they are round,
// as the ring of rooms about it is. About the cover grown large (Now Playing with its list put
// away) they are part of the way to round and fainter: at that size its long straight sides
// would have them read as a frame drawn round it.
float rings(vec2 p, vec4 art, float circle) {
  float large = smoothstep(84.0, 150.0, art.z);
  float d = mix(edgeOf(p, art, 0.0), length(p - art.xy) - art.z * 1.16, max(circle, 0.5 * large));
  float swell = 0.5 + 0.5 * sin((d - u_time * 12.0) / 15.0);
  swell *= swell; swell *= swell;
  return art.w * (1.0 - 0.3 * large) * swell * exp(-max(d, 0.0) / 58.0) * smoothstep(5.0, 34.0, d);
}
void main() {
  vec2 p = (vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) + u_shift) / u_res * vec2(W, H);
  g_pan = vec2(0.0, 70.0 * (2.0 * u_place - 1.0));
  vec3 spark = vec3(0.0);
  vec3 col = max(picture(p, u_time, spark), 0.0);
  // A light on the rim of the lens, going slowly up it and down again as if the glass were turned.
  float d = distance(p, vec2(WX, WY)) - ARC;
  float up = atan(p.y - WY, WX - p.x);
  float at = 0.3 * sin(u_time * 0.043) + 0.06 * sin(u_time * 0.117);
  float along = (up - at) / 0.085;
  col += u_rim.rgb * (u_rim.a * u_page.x * exp(-along * along) * (exp(-d * d / 5.0) + 0.3 * exp(-abs(d) / 9.0) * step(d, 0.0)));
  col += u_rim.rgb * (u_look.y * u_page.z * (rings(p, u_art, 0.0) + 0.7 * rings(p, u_ring, 1.0)));
  // The bound: no lighter than this on a dark screen, no darker on a light one, coming up to it
  // gently so that nothing is cut off flat.
  float l = luma(col);
  if (u_look.w < 0.5) {
    float most = u_look.x;
    float knee = 0.55 * most;
    if (l > knee) col *= (knee + (most - knee) * (1.0 - exp(-(l - knee) / (most - knee)))) / l;
    col += spark;
  } else {
    float m = 1.0 - l;
    float most = 1.0 - u_look.x;
    float knee = 0.55 * most;
    if (m > knee) col = vec3(1.0) - (vec3(1.0) - col) * ((knee + (most - knee) * (1.0 - exp(-(m - knee) / (most - knee)))) / m);
    col = min(col + spark, 1.0);
  }
  // The screen's corners are round (26), and the picture is clear outside them: it
  // is then round by itself, whether or not the browser clips it (one graphics card drew this
  // canvas under the page unclipped while the controller glided, square to the corners).
  vec2 edge = abs(p - 0.5 * vec2(W, H)) - (0.5 * vec2(W, H) - 26.0);
  float past = smoothstep(-0.6, 0.6, length(max(edge, 0.0)) - 26.0);
  gl_FragColor = vec4(shown(col) + (hash2(gl_FragCoord.xy) - 0.5) / 255.0, 1.0) * (1.0 - past);
}
`

// --- dark ----------------------------------------------------------------------------------------

// A lava lamp: wax rising and sinking in its liquid, joining where two come near, lit from its foot.
const lava = `vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = (p - vec2(400.0, 225.0) + 0.3 * g_pan) / 225.0;
  // The wax takes from most of a minute to a minute and a half to rise and sink again while the
  // music plays: slower than that it read as standing still.
  float s = t * 0.12;
  float f = 0.0;
  for (int i = 0; i < 8; i++) {
    float k = float(i);
    vec2 h = hash22(vec2(k, 4.0 + u_seed));
    float ph = TAU * h.x;
    float pace = 0.55 + 0.9 * h.y;
    vec2 c = vec2(-1.75 + 3.5 * fract(0.618 * k + 0.21) + 0.22 * sin(s * 0.6 * pace + 2.0 * ph), 1.05 * sin(s * pace + ph));
    float r = (0.115 + 0.1 * h.y) * (1.0 + 0.1 * sin(s * 2.1 + k));
    vec2 d = q - c;
    d.y *= 1.0 - 0.14 * cos(s * pace + ph);
    f += r * r / (dot(d, d) + 0.001);
  }
  // What has pooled at the foot of the lamp, and what has gathered at its head.
  f += 0.95 * smoothstep(0.74, 1.2, q.y) + 0.55 * smoothstep(-0.8, -1.25, q.y);
  float wax = smoothstep(0.97, 1.06, f);
  float heat = smoothstep(0.35, 1.0, f);
  float core = smoothstep(1.1, 2.6 - 1.2 * u_move.w, f);
  vec3 col = mix(u_c0, u_c1, 0.5 + 0.5 * q.y);
  col = mix(col, u_c2, 0.42 * heat * heat * heat * (1.0 - wax));
  col = mix(col, u_c3, wax);
  col = mix(col, u_c4, wax * core);
  // The lamp's own light, behind the cover of what plays.
  col += u_c2 * 0.55 * u_art.w * exp(-max(coverEdge(p, 0.0), 0.0) / 70.0);
  return col;
}
`

// The northern lights over a line of hills: three curtains, green at the hem and violet above,
// each a fold of light with rays in it, and stars behind.
const lights = `
vec2 curtain(vec2 q, float t, float seed) {
  float x = q.x + seed * 3.1 + own(1.0).x;
  float hem = -0.3 + 0.22 * sin(x * 1.1 + t * 0.21 + seed * 5.0) + 0.14 * sin(x * 2.7 - t * 0.16 + seed)
    + 0.3 * (noise(vec2(x * 0.7 + seed * 9.0, t * 0.08)) - 0.5);
  float y = q.y - hem;
  float rays = 0.4 + 0.6 * noise(vec2(x * 9.0 + 2.5 * hem, t * 0.22 + seed * 7.0));
  rays *= 0.72 + 0.28 * noise(vec2(x * 31.0 + seed, t * 0.45));
  return vec2(smoothstep(-0.03, 0.07, y) * exp(-2.4 * max(y, 0.0)) * rays, y);
}
vec3 glow(vec2 c) { return c.x * mix(u_c2, u_c3, smoothstep(0.08, 0.8, c.y)); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  vec2 q = vec2((p.x - 400.0) / 225.0, (225.0 - p.y) / 225.0);
  vec3 col = mix(u_c1, u_c0, smoothstep(-0.95, 0.7, q.y));
  float far = q.x + 0.5 * g_pan.x / 225.0 + own(2.0).x;
  float ridge = -0.74 + 0.16 * (fbm3(vec2(far * 1.3, 3.0)) - 0.5) + 0.018 * noise(vec2(far * 26.0, 1.0));
  float land = smoothstep(ridge + 0.006, ridge - 0.006, q.y);
  vec2 g = (p + 0.12 * g_pan) / 6.0;
  vec2 cell = floor(g);
  vec2 h = hash22(cell + u_seed);
  float star = step(0.93, h.x) * smoothstep(0.3, 0.0, distance(fract(g), 0.3 + 0.4 * hash22(cell + 7.0)));
  star *= 0.6 + 0.4 * sin(t * (0.5 + 1.4 * h.y) + 40.0 * h.x);
  spark = vec3(0.6, 0.68, 0.8) * star * 0.22 * smoothstep(-0.7, 0.3, q.y) * (1.0 - land);
  // A new song, and the lights flare before they settle to it.
  float flare = 1.0 + 0.7 * u_move.w;
  vec2 sky = q + vec2(0.25 * g_pan.x, -0.12 * g_pan.y) / 225.0;
  col += 0.9 * flare * glow(curtain(sky, t, 0.0));
  col += 0.6 * flare * glow(curtain(sky * vec2(0.8, 1.0) + vec2(0.4, -0.14), t * 1.2, 1.7));
  col += 0.5 * flare * glow(curtain(sky * vec2(1.3, 1.0) + vec2(-0.2, 0.22), t * 0.8, 3.3));
  // The lights on the snow of the hills, faintly.
  col = mix(col, u_c4 + 0.06 * (u_c2 + u_c3) * (0.5 + 0.5 * noise(vec2(q.x * 3.0, t * 0.1))), land);
  return col;
}
`

// The sky a long way out: three depths of stars drifting past at three paces, the brightest with
// the glint a lens gives them, and gas and dust behind.
const field = `
vec3 stars(vec2 p, float size, float seed, float t, float glint) {
  vec2 g = p / size;
  vec2 cell = floor(g);
  vec2 f = fract(g);
  vec2 h = hash22(cell + seed + u_seed);
  vec2 at = 0.22 + 0.56 * hash22(cell + seed + 19.0);
  float mag = pow(h.x, 8.0);
  vec2 d = (f - at) * size;
  float r = 1.15 + 1.5 * mag;
  float core = smoothstep(r, 0.0, length(d));
  float rays = glint * mag * mag * (exp(-abs(d.x) * 2.2 - abs(d.y) * 0.16) + exp(-abs(d.y) * 2.2 - abs(d.x) * 0.16));
  float twinkle = 0.66 + 0.34 * sin(t * (0.5 + 1.8 * h.y) + 50.0 * h.y);
  vec3 hue = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.84, 0.66), step(0.72, h.y));
  // One cell in five holds a star, so the sky keeps its dark and the stars fall unevenly.
  float there = step(0.8, hash2(cell + seed + 57.0 + u_seed));
  return there * hue * (core * (0.07 + 0.93 * mag) + 0.5 * rays) * twinkle;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  vec2 q = (p - vec2(400.0, 225.0) + 0.08 * g_pan) / 225.0 + own(1.0);
  vec2 drift = vec2(t * 0.04, t * 0.011);
  vec2 w = vec2(fbm3(q * 0.9 + drift + 3.0), fbm3(q * 0.9 + drift - 5.0));
  float gas = fbm(q * 0.8 + drift + 1.9 * w);
  float more = fbm(q * 1.1 - drift * 1.4 + vec2(9.0, 2.0) + 1.2 * w);
  float dust = fbm3(q * 2.3 + drift * 2.0 + 14.0);
  vec3 col = u_c0;
  col += u_c1 * smoothstep(0.46, 0.92, gas) * 0.5;
  col += u_c2 * smoothstep(0.52, 0.95, more) * 0.42;
  col *= 0.4 + 0.8 * smoothstep(0.25, 0.75, dust);
  // What plays has a faint light of its own about it.
  col += (u_c1 + u_c2) * 0.2 * u_art.w * exp(-max(coverEdge(p, 0.0), 0.0) / 46.0);
  float lit = 1.0 + 0.6 * u_move.w;
  spark = 0.34 * lit * stars(p + vec2(t * 5.0, t * 1.4) + 0.15 * g_pan, 9.0, 0.0, t, 0.0);
  spark += 0.6 * lit * stars(p + vec2(t * 10.0, t * 2.8) + 0.4 * g_pan, 19.0, 40.0, t, 0.0);
  spark += 0.9 * lit * stars(p + vec2(t * 18.0, t * 5.0) + g_pan, 43.0, 80.0, t, 1.0);
  return col;
}
`

// Stars at speed, seen through a ship's side window: a few still ones far off, and near ones
// going by from right to left, each drawn into a line and spread a little into its colors as a
// prism would spread it, white at its head.
const warp = `
vec3 passing(vec2 p, float lane, float seed, float t, float speed) {
  float row = p.y / lane;
  float k = floor(row);
  vec2 h = hash22(vec2(k, seed + u_seed));
  float across = (fract(row) - (0.2 + 0.6 * h.x)) * lane;
  // The nearer a star, the faster it goes by, the longer its line, and the wider.
  float near = 0.35 + 0.65 * h.x;
  float tail = 46.0 + 150.0 * near * near;
  float span = 800.0 + tail + 240.0 * h.y;
  float head = span * (1.0 - fract(h.y * 7.0 + t * speed * near)) - tail;
  float back = (p.x - head) / tail;
  float body = step(0.0, back) * smoothstep(1.0, 0.0, back);
  // Each line has a height of its own, from thin up to the tallest a star at its distance has.
  float wide = (0.4 + 0.5 * near) * (0.4 + 0.6 * hash2(vec2(k, seed + 23.0 + u_seed)));
  float line = exp(-across * across / (wide * wide));
  vec3 hue = 0.5 + 0.5 * cos(TAU * (0.85 * back + h.x + vec3(0.0, 0.33, 0.67)));
  vec3 lit = mix(vec3(1.0), mix(vec3(1.0), hue, 0.7), smoothstep(0.0, 0.22, back));
  return step(0.4, hash2(vec2(k, seed + 9.0))) * (0.35 + 0.65 * near) * body * line * lit;
}
float far(vec2 p, float size, float seed) {
  vec2 g = p / size;
  vec2 cell = floor(g);
  vec2 h = hash22(cell + seed + u_seed);
  float d = distance(fract(g), 0.25 + 0.5 * hash22(cell + seed + 19.0)) * size;
  // About one star in three twinkles, each at a pace and a moment of its own.
  float pick = hash2(cell + seed + 31.0 + u_seed);
  float twinkle = mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * sin(u_time * (1.6 + 3.4 * h.y) + TAU * pick * 9.0)), step(0.66, pick));
  return step(0.955, h.x) * (0.25 + 0.75 * h.y * h.y) * twinkle * smoothstep(1.0, 0.2, d);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  vec2 c = p - vec2(400.0, 225.0) + 0.3 * g_pan;
  vec3 col = u_c0 + u_c1 * 0.35 * smoothstep(0.3, 1.0, fbm3(c * 0.003 + own(1.0)));
  col += (u_c1 + u_c2) * 0.2 * u_art.w * exp(-max(coverEdge(p, 0.0), 0.0) / 46.0);
  float lit = 1.0 + 0.6 * u_move.w;
  // The far stars drift left, slowly, the nearer of the two depths a little the faster.
  spark = vec3(0.3 * far(p + 0.1 * g_pan + vec2(7.0 * t, 0.0), 11.0, 0.0) + 0.5 * far(p + 0.2 * g_pan + vec2(12.0 * t, 0.0), 23.0, 40.0));
  vec2 q = p + 0.3 * g_pan;
  spark += 0.48 * lit * passing(q, 13.0, 0.0, t, 0.9);
  spark += 0.62 * lit * passing(q, 29.0, 50.0, t, 1.4);
  return col;
}
`

// Silk laid in folds and moving as if a door were open somewhere: each fold lit along its ridge.
const silk = `float cloth(vec2 q, float t) {
  // The folds run from the top left to the bottom right, and no two are the same width.
  vec2 along = vec2(0.56, 0.83);
  vec2 across = vec2(0.83, -0.56);
  float u = dot(q, across);
  float v = dot(q, along);
  u += 0.2 * sin(v * 1.3 + t * 0.62) + 0.12 * (noise(vec2(v * 0.9, t * 0.2) + own(1.0)) - 0.5);
  float h = 0.5 * sin(u * 3.1 + 0.8 * sin(v * 0.7 - t * 0.42));
  h += 0.26 * sin(u * 6.7 + t * 0.5 + 1.6 * sin(v * 1.1 + t * 0.35));
  h += 0.12 * sin(u * 13.0 - t * 0.6 + 2.0 * sin(v * 1.9));
  return h + 0.16 * noise(q * 1.3 + vec2(t * 0.15, -t * 0.11));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = (p - vec2(400.0, 225.0) + 0.4 * g_pan) / 225.0;
  float e = 0.01;
  float h = cloth(q, t);
  vec3 n = normalize(vec3(h - cloth(q + vec2(e, 0.0), t), h - cloth(q + vec2(0.0, e), t), e * 5.5));
  vec3 light = normalize(vec3(-0.5, -0.62, 0.6));
  float lit = clamp(dot(n, light), 0.0, 1.0);
  float sheen = pow(clamp(dot(n, normalize(light + vec3(0.0, 0.0, 1.0))), 0.0, 1.0), 26.0);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.1, 0.95, lit));
  col = mix(col, u_c3, 0.55 * pow(1.0 - n.z, 1.5));
  col += u_c2 * sheen * 0.8;
  // The cover of what plays lies on the cloth, and darkens it a little to one side.
  col *= 1.0 - 0.6 * u_art.w * smoothstep(24.0, -6.0, coverEdge(p - vec2(8.0, 12.0), 0.0));
  return col;
}
`

// A city at night through a lens left out of focus: its lights as discs, drifting the way
// traffic does, nearer ones larger and passing quicker.
const city = `
vec3 discs(vec2 p, float size, float seed, float t, float pace) {
  vec2 pan = g_pan * min(abs(pace) / 14.0, 1.0);
  vec2 g = (vec2(p.x + t * pace, p.y) + pan) / size;
  vec3 sum = vec3(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 cell = floor(g) + vec2(float(i), float(j));
      vec2 h = hash22(cell + seed + u_seed);
      vec2 k = hash22(cell + seed + 31.0);
      vec2 at = cell + 0.5 + 0.7 * (k - 0.5);
      // The street is where the light stands on the screen, not in the field the wheel has
      // moved: however far that has gone, the lights stay in the band.
      float y = (at.y * size - pan.y) / H;
      float street = smoothstep(0.1, 0.4, y) * smoothstep(1.02, 0.7, y);
      float r = 0.2 + 0.26 * h.y;
      float d = distance(g, at) / r;
      // A disc of light with its rim a little the brighter, as a lens draws one.
      float disc = smoothstep(1.0, 0.9, d) * (0.62 + 0.38 * smoothstep(0.45, 0.98, d));
      float breath = 0.55 + 0.45 * sin(t * (0.18 + 0.5 * k.x) + 30.0 * h.x);
      vec3 hue = k.y < 0.34 ? u_c2 : k.y < 0.6 ? u_c3 : k.y < 0.84 ? u_c4 : u_c5;
      sum += hue * disc * breath * street * smoothstep(0.0, 0.05, 0.32 + 0.26 * u_page.w - h.x);
    }
  }
  return sum;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.2, 1.0, p.y / H));
  col += 0.13 * discs(p, 210.0, 3.0, t, 5.0);
  col += 0.16 * discs(p, 130.0, 17.0, t, -9.0);
  col += 0.2 * discs(p, 78.0, 29.0, t, 14.0);
  return col;
}
`

// The face of an oscilloscope: one beam drawing the figure two notes make together, the figure
// turning as the notes drift apart, over the lines the tube is ruled with.
const scope = `// How far a point is from the figure x = 1.22 sin(a s + ph), y = 0.92 sin(b s), and how fast the
// beam is going where it passes nearest. Every place the figure crosses the point's own height
// or its upright is tried, the nearest of them kept, and that one then walked along the figure
// to the point of it that is nearest in truth.
vec2 figure(float s, float a, float b, float ph) { return vec2(1.22 * sin(a * s + ph), 0.92 * sin(b * s)); }
vec2 going(float s, float a, float b, float ph) { return vec2(1.22 * a * cos(a * s + ph), 0.92 * b * cos(b * s)); }
vec2 trace(vec2 q, float a, float b, float ph) {
  float near = 99.0;
  float at = 0.0;
  // A point outside the figure's own box looks from the nearest point of the box.
  vec2 in_box = clamp(q, vec2(-1.22, -0.92), vec2(1.22, 0.92));
  float sy = asin(in_box.y / 0.92);
  float sx = asin(in_box.x / 1.22);
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    for (int j = 0; j < 2; j++) {
      float side = float(j);
      if (k < b) {
        float s = (mix(sy, 3.14159265 - sy, side) + TAU * k) / b;
        float d = distance(figure(s, a, b, ph), q);
        if (d < near) { near = d; at = s; }
      }
      if (k < a) {
        float s = (mix(sx, 3.14159265 - sx, side) - ph + TAU * k) / a;
        float d = distance(figure(s, a, b, ph), q);
        if (d < near) { near = d; at = s; }
      }
    }
  }
  for (int n = 0; n < 3; n++) {
    vec2 vel = going(at, a, b, ph);
    at -= clamp(dot(figure(at, a, b, ph) - q, vel) / max(dot(vel, vel), 0.0001), -0.25, 0.25);
  }
  return vec2(min(near, distance(figure(at, a, b, ph), q)), length(going(at, a, b, ph)));
}
// The two notes of a figure: a fifth apart, a fourth, a sixth, a tenth, or a twelfth.
vec2 notes(float which) {
  return which < 0.5 ? vec2(3.0, 2.0) : which < 1.5 ? vec2(4.0, 3.0) : which < 2.5 ? vec2(5.0, 3.0) : which < 3.5 ? vec2(5.0, 2.0) : vec2(3.0, 1.0);
}
// The beam's light at a point for one figure, and the fine bright line down its middle. The beam
// is brightest where it moves slowest, at the turns of the figure.
vec2 beamOf(vec2 q, float which, float ph, float size) {
  vec2 n = notes(which);
  vec2 found = trace(q, n.x, n.y, ph);
  float bright = 0.55 + 0.45 * smoothstep(0.75 * n.x, 0.2 * n.x, found.y);
  float px = found.x * size;
  return bright * vec2(0.34 * exp(-px * px / 46.0) + 0.12 * exp(-px / 16.0), 0.2 * smoothstep(1.8, 0.3, px));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 mid = vec2(400.0, 243.0);
  float size = 186.0;
  vec2 q = (p - mid) / size;
  vec3 col = mix(u_c0, u_c1, exp(-dot(q, q) * 0.7));
  // The tube's ruling: a line on every row of the list, the same across, heavier through the middle.
  // The song's words on the big player begin where the upright stands, so it is one line of the
  // ruling like the others down the height of them.
  float upright = 1.0 - (1.0 - u_page.x) * smoothstep(82.0, 102.0, p.y) * smoothstep(390.0, 370.0, p.y);
  vec2 lined = p + 0.5 * g_pan;
  vec2 cell = abs(mod(lined - vec2(mid.x, WY) + 28.0, 56.0) - 28.0);
  float rule = smoothstep(1.1, 0.0, min(cell.x, cell.y));
  float axis = max(upright * smoothstep(1.3, 0.0, abs(lined.x - mid.x)), smoothstep(1.3, 0.0, abs(p.y - WY)));
  vec2 tick = abs(mod(lined - vec2(mid.x, WY) + 5.6, 11.2) - 5.6);
  float ticks = smoothstep(1.0, 0.0, tick.x) * smoothstep(5.0, 3.0, abs(p.y - WY)) + upright * smoothstep(1.0, 0.0, tick.y) * smoothstep(5.0, 3.0, abs(lined.x - mid.x));
  col += u_c3 * (0.035 * rule + 0.07 * axis + 0.07 * ticks);
  // The figure goes on turning whatever comes into view. A new song has other notes: the beam
  // leaves the one figure for the next, brighter for a moment as it does.
  float ph = t * 0.085 + TAU * hash1(u_seed + 2.0);
  float over = smoothstep(0.0, 1.0, u_tune.z);
  vec2 lit = over * beamOf(q, u_tune.x, ph, size);
  if (over < 0.999) lit += (1.0 - over) * beamOf(q, u_tune.y, ph, size);
  lit *= 1.0 + 0.6 * u_move.w;
  col += u_c2 * lit.x;
  spark = u_c2 * lit.y;
  return col;
}
`

// A record under the light, bigger than the screen and centered behind where a cover stands: its
// grooves throw the light back in two fans, and it turns while the music plays.
const record = `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // By itself the record is bigger than the screen, centered behind the cover among the rooms.
  // Where the cover of what plays stands on its own page, it is the size of the cover and out of
  // it to the right by u_look.z, as out of its sleeve (motion.js, SLOW_S): it is behind the cover
  // as soon as the page is there, and comes out at its own slower pace. A page with no cover
  // leaves it as it was.
  // Going to the big player, the cover among the rooms grows into the player's place before the
  // player is there, and the record shrinks behind it as it grows.
  float grown = clamp((u_ring.z - 74.0) / 76.0, 0.0, 1.0);
  vec2 mid = mix(u_ring.xy, u_art.xy + vec2(u_look.z, 0.0), u_move.x);
  float edge = mix(mix(322.0, 0.95 * u_ring.z, grown), 0.95 * u_art.z, u_move.x);
  float unit = edge / 322.0;
  vec2 d = p - mid;
  float r = length(d);
  float th = atan(d.y, d.x);
  float rr = r / edge;
  vec3 col = mix(u_c0, u_c1, smoothstep(60.0, 760.0, distance(p + 0.4 * g_pan, vec2(90.0, 30.0))));
  // The record's shadow on what it lies on.
  col *= 1.0 - 0.5 * smoothstep(edge + 30.0 * unit, edge - 4.0, distance(p, mid + vec2(9.0, 12.0) * unit));
  float disc = smoothstep(edge + 0.8, edge - 0.8, r);
  // What turns with it: a warp no pressing is quite without, and so the light across it rocks.
  float turned = th - u_spin;
  float warp = sin(turned * 2.0 + rr * 5.0) + 0.5 * sin(turned + 1.3);
  float from = -0.95 + 0.2 * sin(t * 0.07) + 0.05 * warp;
  float fan = pow(abs(cos(th - from)), 20.0) + 0.45 * pow(abs(cos(th - from - 1.85)), 44.0);
  // The bands of music with the gaps between tracks, and no two grooves quite alike.
  float gaps = smoothstep(0.004, 0.0015, abs(rr - 0.5)) + smoothstep(0.004, 0.0015, abs(rr - 0.635)) + smoothstep(0.004, 0.0015, abs(rr - 0.79)) + smoothstep(0.004, 0.0015, abs(rr - 0.9));
  float groove = 0.62 + 0.38 * noise(vec2(rr * 135.0, 3.0 + u_seed)) * (0.8 + 0.2 * noise(vec2(rr * 354.0, 9.0)));
  float music = smoothstep(0.36, 0.385, rr) * smoothstep(0.985, 0.965, rr);
  // The pressing's uneven sheen, which goes round with it. A groove is a circle and looks the
  // same turned, so without it the record seems to stand still under its turning label.
  vec2 q = mat2(cos(u_spin), -sin(u_spin), sin(u_spin), cos(u_spin)) * d / unit;
  float sheen = 0.78 + 0.44 * noise(q * 0.011 + 5.0) * (0.7 + 0.3 * noise(q * 0.04 + 11.0));
  vec3 vinyl = u_c2 + u_c3 * fan * groove * sheen * music * (1.0 - 0.7 * gaps);
  vinyl += u_c3 * 0.05 * smoothstep(0.97, 1.0, rr);
  // The label: two colors of the cover, a ring, and print that goes round with it.
  float label = smoothstep(0.342, 0.336, rr);
  vec3 lab = mix(u_c4, u_c5, smoothstep(0.02, -0.02, sin(turned)) * smoothstep(0.2, 0.21, rr));
  lab = mix(lab, u_c5, 0.8 * smoothstep(0.006, 0.002, abs(rr - 0.3)));
  lab *= 0.82 + 0.18 * step(0.5, fract(turned * 3.5 / TAU * 6.0)) * smoothstep(0.012, 0.006, abs(rr - 0.255));
  lab = mix(lab, u_c2, smoothstep(0.03, 0.024, rr));
  col = mix(col, vinyl, disc);
  col = mix(col, lab * (0.75 + 0.25 * fan), disc * label);
  return col;
}
`

// --- light ---------------------------------------------------------------------------------------

// A beach seen from straight above at the edge of the sea: each wave runs up the sand quickly and
// draws back slowly, leaving the sand darker where it reached, with a lace of foam along its edge
// and the sun glinting in the shallows.
const shore = `
float shoreReach(float k) { return 0.16 + 0.1 * hash1(k + u_seed); }
// The shape of wave k's edge, how far short of its reach each part of it stops: every wave its own,
// some long and even, some broken into tongues, some running further at one end than the other.
float shoreBend(float along, float k) {
  vec2 h = hash22(vec2(k, 7.0 + u_seed));
  float tilt = 0.14 * (hash1(k * 3.1 + u_seed) - 0.5) * (along - own(1.0).x - 0.45);
  float swell = (0.06 + 0.14 * h.y) * (fbm3(vec2(along * (1.8 + 4.5 * h.x) + k * 1.7, 2.0 + k)) - 0.5);
  return swell + tilt + (0.006 + 0.012 * h.x) * noise(vec2(along * (18.0 + 14.0 * h.y), k));
}
// How far up the beach wave k has run at g through its time (0 to 1), and how much of it there
// is to see then: it comes up out of the sea, runs up the sand quickly, draws back slowly, and
// goes back under; and then for a while the sea is still before the next.
vec2 shoreWave(float along, float k, float g) {
  float reach = shoreReach(k);
  float wash = reach * (g < 0.25 ? smoothstep(0.0, 0.25, g) : 1.0 - smoothstep(0.25, 0.78, g)) - 0.03 * smoothstep(0.76, 0.86, g);
  float shown = smoothstep(0.0, 0.06, g) * (1.0 - smoothstep(0.78, 0.86, g));
  return vec2(wash - shoreBend(along, k) * max(wash, 0.0) / reach, shown);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  vec2 q = p + 0.3 * g_pan;
  // How far down the beach: the sea lies to the lower right.
  float s = (q.x * 0.42 + q.y) / H;
  float along = (q.x - q.y * 0.42) / W + own(1.0).x;
  float wave = t / 10.0 + own(2.0).x;
  float k = floor(wave);
  float f = fract(wave);
  float still = 1.02 + 0.03 * (fbm3(vec2(along * 2.5, 5.0)) - 0.5);
  vec2 now = shoreWave(along, k, f);
  // The sand it has wet so far, and the last wave's, drying.
  float reach = shoreReach(k);
  float most = f < 0.25 ? reach * smoothstep(0.0, 0.25, f) : reach;
  float mark = still - most + shoreBend(along, k) * most / reach;
  float before = still - shoreReach(k - 1.0) + shoreBend(along, k - 1.0);
  // The sand: dry and pale up the beach, darker where the wave has been and not yet dried.
  float grain = noise(q * 0.9) * 0.5 + noise(q * 0.23) * 0.5;
  vec3 col = mix(u_c0, u_c1, 0.18 + 0.1 * grain);
  float wet = max(smoothstep(mark - 0.004, mark + 0.01, s) * (1.0 - 0.45 * smoothstep(0.25, 1.0, f)) * smoothstep(0.0, 0.06, f),
                  smoothstep(before - 0.004, before + 0.01, s) * 0.55 * (1.0 - smoothstep(0.0, 1.0, f)));
  col = mix(col, u_c1, 0.75 * wet);
  // The water: the sea itself, and the sheet a wave runs up the sand, so thin at its edge the sand
  // shows through. Bluer as it deepens.
  float deep = s - still;
  float a = deep + now.x;
  float water = smoothstep(0.0, 0.035, deep) * (0.55 + 0.45 * smoothstep(0.0, 0.12, deep));
  water = max(water, smoothstep(0.0, 0.035, a) * (0.55 + 0.45 * smoothstep(0.0, 0.12, a)) * now.y);
  vec3 sea = mix(u_c2, u_c3, smoothstep(0.02, 0.45, deep + 0.15 + 0.15 * fbm3(vec2(along * 2.0, s * 3.0) + t * 0.01)));
  col = mix(col, sea, water);
  // Foam along the wave's edge, broken into lace, and patches of it drifting behind.
  float lace = smoothstep(0.45, 0.62, fbm3(vec2(along * 40.0, s * 34.0) + vec2(13.0 * k, t * 0.04)));
  float rim = smoothstep(0.018, 0.0, abs(a - 0.006)) * now.y * (0.55 + 0.45 * lace);
  // Where the sea itself meets the sand there is always a faint line of it, under a wave when one
  // runs over it.
  float wave_ = clamp(a * 20.0, 0.0, 1.0) * now.y;
  rim += 0.32 * smoothstep(0.011, 0.0, abs(deep - 0.004)) * (0.6 + 0.4 * lace) * (1.0 - wave_);
  float trail = lace * exp(-max(a, 0.0) * 14.0) * smoothstep(0.0, 0.02, a) * now.y;
  col = mix(col, u_c4, clamp(0.9 * rim + 0.55 * trail, 0.0, 1.0));
  float in_ = max(a, deep);
  // The sun on the water: a glint here and there, coming and going.
  vec2 cell = floor(q / 7.0);
  float glint = step(0.993, hash2(cell + floor(t * 1.7 + hash2(cell) * 9.0))) * smoothstep(0.05, 0.2, in_)
              * smoothstep(0.32, 0.0, distance(fract(q / 7.0), vec2(0.5)));
  spark = vec3(0.45 * glint);
  return col;
}
`

// A fine day: a little high cloud going over slowly, and under it heaped clouds at three depths,
// the far ones small, low, and hazed with blue, the near ones large and going over quickest, each
// with firm edges, white where the sun is on it and gray-blue beneath, in front of the ones behind
// it and throwing a little shadow on them, with blue sky between.
const cumulus = `
// One depth of heaped cloud: how much of it there is at a point (0 to 1), and how far into its
// shaded side the point is.
vec2 heaped(vec2 b, float thin) {
  vec2 w = 0.34 * vec2(fbm3(b * 1.7 + 3.0), fbm3(b * 1.7 - 2.0));
  // A firm edge, heaped in small round billows along it.
  float heap = 0.07 * (fbm3(b * 4.5 + 7.0) - 0.5);
  float body = smoothstep(0.575 + thin, 0.625 + thin, fbm(b + w) + heap);
  // Toward the sun the cloud thins: where it does, this side of it is lit.
  float sunward = smoothstep(0.575 + thin, 0.7 + thin, fbm(b + w + vec2(-0.1, -0.14)) + heap);
  return vec2(body, smoothstep(0.15, 1.0, sunward) * smoothstep(0.0, 0.5, body));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p / 225.0;
  float y = p.y / H;
  vec3 col = mix(u_c0, u_c1, smoothstep(0.0, 1.0, y));
  col += u_c5 * 0.35 * exp(-distance(p, vec2(110.0, 20.0)) / 260.0);
  vec2 a = (q + 0.2 * g_pan / 225.0) * vec2(1.05, 2.5) + vec2(t * 0.011, 0.0) + 5.0 + own(1.0);
  col = mix(col, u_c2, 0.3 * smoothstep(0.56, 0.86, fbm(a)));
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float near = f / 2.0;
    // Far clouds are smaller and lie lower in the sky, toward where it pales.
    float size = mix(2.1, 0.5, near);
    // Each depth goes at a pace of its own, and on a slightly different heading: the far ones
    // hardly moving, the near ones going over several times as quickly.
    vec2 drift = i == 0 ? vec2(0.0055, 0.0004) : i == 1 ? vec2(0.015, -0.0012) : vec2(0.034, 0.0008);
    vec2 b = (q + mix(0.25, 0.75, near) * g_pan / 225.0) * size * vec2(1.0, 2.1 - 0.2 * near)
           + t * size * drift + own(2.0 + 3.0 * f) + 11.0 * f;
    float band = mix(smoothstep(0.25, 0.75, y), smoothstep(-0.2, 0.5, y) * smoothstep(1.3, 0.7, y), near);
    // The far ones fewer, so the blue shows between them.
    float thin = 0.05 * (1.0 - near);
    vec2 c = heaped(b, thin);
    float body = c.x * mix(0.5, 1.0, band);
    // The shadow this depth throws on what is behind it.
    float shade = heaped(b + vec2(0.05, -0.09) * size, thin).x * mix(0.5, 1.0, band);
    col *= 1.0 - 0.1 * shade * (1.0 - body);
    vec3 lit = mix(vec3(1.0), u_c3, 0.85 * c.y);
    // Haze between the far clouds and the eye: bluer and paler the farther they are.
    lit = mix(lit, mix(u_c1, u_c0, 0.3), 0.45 * (1.0 - near));
    col = mix(col, lit, body);
  }
  return col;
}
`

// Deep water in the sun: the net of cyan light the ripples throw down on the floor of a deep blue
// pool, moving and drifting as they do. Each color of the light comes to its focus at a little
// another depth, so the brightest lines carry a fringe of color.
const pool = `
// The net of light on the floor: the edges between rounded cells whose middles wander, as the bright
// lines where the ripples bring the sun to a focus join and part. How far a point is from the
// nearest such edge.
float poolNet(vec2 q, float t) {
  vec2 g = floor(q);
  vec2 f = fract(q);
  float d1 = 9.0;
  float d2 = 9.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 h = hash22(g + o);
      vec2 c = o + 0.5 + 0.4 * sin(t * (0.45 + 0.4 * h) + TAU * h);
      // Each cell a size of its own, which bends the edges between cells into curves.
      float d = length(c - f) - 0.12 * (0.5 + 0.5 * sin(t * 0.4 + TAU * h.y));
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  }
  return d2 - d1;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // The whole of it at half the clock's pace: water this deep moves slowly.
  t *= 0.5;
  vec2 slope = vec2(0.0);
  float xx = 0.0;
  float yy = 0.0;
  float xy = 0.0;
  // Nine trains of ripples, each a wave of its own length and heading. Where the water's
  // surface curves, it gathers the light under it or spreads it, as a lens would.
  vec2 at = p + 0.5 * g_pan;
  for (int i = 0; i < 9; i++) {
    float f = float(i);
    float ang = 2.4 * f + 0.5 * sin(f * 3.7);
    vec2 way = vec2(cos(ang), sin(ang));
    float len = 0.036 + 0.042 * hash1(f + 3.0);
    float th = len * dot(way, at) + t * (0.17 + 0.15 * hash1(f + 8.0)) + 1.7 * f;
    float bend = 0.4 * sin(th);
    slope += 0.4 * cos(th) * way / len;
    xx -= bend * way.x * way.x;
    yy -= bend * way.y * way.y;
    xy -= bend * way.x * way.y;
  }
  vec2 bent = at + 0.6 * slope;
  vec2 tile = abs(mod(bent + 28.0, 56.0) - 28.0);
  float grout = smoothstep(2.2, 0.6, min(tile.x, tile.y));
  // The net: cells wider than they are tall (the waves come mostly one way), drifting with
  // them and bent by the ripples, with a fainter second net a little apart from the first, so
  // that lines run double here and there. Each color of the light lands a hair apart from the
  // others where the water slopes (the fringe); the lines are thin and crisp, with a little glow,
  // and fade away along some of their length.
  vec2 q = (at + 0.5 * slope) / vec2(96.0, 62.0) + vec2(t * 0.05, t * 0.012);
  q += 0.22 * (vec2(noise(q * 0.8 + vec2(t * 0.1, 3.1)), noise(q * 0.8 + vec2(7.7, t * 0.09))) - 0.5);
  vec2 split = 0.0006 * slope;
  vec3 edge = vec3(poolNet(q - split, t), poolNet(q, t), poolNet(q + split, t));
  float e2 = poolNet(q + vec2(0.11, 0.07), t * 1.1 + 4.0);
  float lit = 0.3 + 0.7 * smoothstep(0.15, 0.7, noise(at * 0.006 + vec2(-t * 0.12, t * 0.1)));
  float lit2 = smoothstep(0.45, 0.85, noise(at * 0.007 + vec2(t * 0.1, 9.0)));
  vec3 sharp = lit * exp(-edge * edge / 0.0011) + 0.6 * lit2 * exp(-e2 * e2 / 0.0008);
  vec3 soft = lit * exp(-edge / 0.06);
  // The floor: deeper toward the far side, the tiles faint under so much water.
  vec3 col = mix(u_c0, u_c2, smoothstep(-0.2, 1.1, (p.x * 0.6 + p.y) / 720.0));
  col = mix(col, u_c3, 0.1 * grout);
  // Each cell a little darker toward its middle.
  col *= 0.8 + 0.3 * exp(-edge.g / 0.2);
  col += u_c1 * 0.1 * soft;
  // The bright lines go past the picture's bound (spark), as sunlight would.
  spark = u_c1 * (0.4 * sharp + 0.06 * soft);
  return col;
}
`

// Hills one behind another on a still morning, each paler than the one before it, and mist
// lying in the valleys between and moving a little; thin cloud going over high up, and now and
// then a few birds crossing, low over the far hills.
const ridges = `
// A bird far off, seen from the side: two wings from a point, their tips rising and falling.
float bird(vec2 d, float flap, float s) {
  float x = abs(d.x) / s;
  float wing = d.y + s * (0.55 * flap * x - 0.22 * x * x);
  return smoothstep(0.9, 0.2, abs(wing)) * step(x, 1.0);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float y = p.y / H;
  vec3 col = mix(u_c0, u_c1, smoothstep(0.0, 0.7, y));
  // It crosses the right half of the sky as the song goes on, and never comes left of the middle.
  vec2 sun = vec2(440.0 + 300.0 * u_page.w, 118.0 - 56.0 * sin(3.14159265 * u_page.w));
  col += u_c5 * 0.5 * exp(-distance(p, sun) / 150.0);
  col = mix(col, u_c5, smoothstep(34.0, 31.0, distance(p, sun)));
  // Thin cloud high up, drawn out by the wind and going over slowly.
  float wisp = smoothstep(0.55, 0.82, fbm(vec2((p.x + 0.08 * g_pan.x) / 340.0 - t * 0.006, y * 7.0) + own(9.0)));
  col = mix(col, u_c4, 0.55 * wisp * (1.0 - smoothstep(0.12, 0.42, y)));
  // A few birds crossing, right to left, once every minute or so.
  float trip = fract(t / 75.0 + own(5.0).x);
  vec2 lead = vec2(W + 80.0 - trip * (W + 260.0) + 0.2 * g_pan.x, 150.0 + 18.0 * sin(t * 0.13));
  float birds = 0.0;
  for (int k = 0; k < 5; k++) {
    float n = float(k);
    vec2 at = lead + vec2(abs(n - 2.0) * 15.0 + 4.0 * sin(t * 0.4 + n), (abs(n - 2.0) * 7.0 + 3.0 * sin(t * 0.3 + 2.0 * n)) * (n < 2.0 ? -1.0 : 1.0) * 0.6);
    birds = max(birds, bird(p - at, sin(t * 6.5 + n * 1.9), 5.0 + 0.6 * hash1(n)));
  }
  for (int i = 0; i < 5; i++) {
    float f = float(i);
    float near = f / 4.0;
    float x = (p.x + (0.12 + 0.88 * near) * g_pan.x) / W * (1.5 + 1.1 * near) + t * (0.0016 + 0.005 * near) + 7.0 * f + own(f).x;
    float h = 0.4 + 0.115 * f + 0.2 * (fbm3(vec2(x * 1.4, f * 3.1)) - 0.5) * (1.3 - 0.5 * near) + 0.014 * noise(vec2(x * 11.0, f));
    float hill = smoothstep(h - 0.003, h + 0.003, y);
    vec3 rock = mix(u_c2, u_c3, near);
    // The mist drifts along each valley, curls on itself, and rises and settles a little.
    float swirl = fbm3(vec2(p.x / W * 2.4 + t * (0.026 + 0.012 * f), 5.0 * f + 3.0 * y - t * 0.02))
                + 0.5 * fbm3(vec2(p.x / W * 5.0 - t * (0.03 + 0.01 * f), 9.0 * f + 7.0 * y));
    float rises = 0.05 * sin(t * (0.11 + 0.03 * f) + 2.0 * f);
    float mist = smoothstep(h + 0.01, h + 0.17 + rises, y) * clamp(0.2 + 0.62 * swirl, 0.0, 1.0);
    col = mix(col, mix(rock, u_c4, 0.8 * mist), hill);
    // The birds are over the far hills, in front of the farthest two.
    if (i == 1) col = mix(col, u_c3 * 0.75, 0.85 * birds);
  }
  return col;
}
`

// The first snow of the year, with no wind to speak of: three depths of it coming down, the
// nearest flakes large and out of focus, over woods gone pale with it.
const snow = `
float flakes(vec2 p, float size, float seed, float t, float fall, float r) {
  vec2 g = (vec2(p.x + 10.0 * sin(t * 0.21 + seed), p.y - t * fall) + g_pan * fall / 23.0) / size;
  vec2 cell = floor(g);
  vec2 h = hash22(cell + seed);
  vec2 at = 0.3 + 0.4 * h;
  at.x += 0.16 * sin(t * (0.35 + 0.5 * h.y) + TAU * h.x);
  float d = distance(fract(g), at) * size;
  float rr = r * (0.65 + 0.6 * h.y);
  return smoothstep(rr, rr * 0.3, d) * step(0.3, h.x);
}
// Snow lying along the top of a cover, deeper as its song goes on: the cover of what plays on its
// own page, and the cover among the rooms at Home. At the cover's corners it goes round with them
// and thins out a little way down the sides, as snow lies on a sill: none of it stands out past
// the cover with nothing under it.
float lies(vec2 p, vec4 art, float corner) {
  vec2 q = abs(p - art.xy) - (art.z - corner);
  vec2 away = max(q, 0.0);
  float off = length(away) + min(max(q.x, q.y), 0.0) - corner;
  float up = length(away) > 0.001 ? away.y / length(away) : 1.0;
  float below = p.y - (art.y - art.z);
  float hang = 1.0 - smoothstep(0.6 * corner, corner + 5.0 + 9.0 * u_page.w, below);
  float deep = (2.5 + 7.0 * u_page.w) * (0.6 + 0.6 * noise(vec2(p.x * 0.05, u_seed))) * mix(0.38 * hang, 1.0, pow(up, 1.2));
  return art.w * smoothstep(0.9, -0.9, off - deep) * smoothstep(-3.5, -2.0, off) * smoothstep(0.0, 0.6, deep) * step(p.y, art.y);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  float y = p.y / H;
  vec3 col = mix(u_c0, u_c1, smoothstep(0.0, 0.9, y));
  float fx = p.x + 0.2 * g_pan.x + 225.0 * own(1.0).x;
  float far = 0.6 + 0.07 * (fbm3(vec2(fx * 0.006, 2.0)) - 0.5) + 0.016 * noise(vec2(fx * 0.11, 4.0));
  col = mix(col, u_c2, 0.75 * smoothstep(far - 0.006, far + 0.006, y));
  float nx = p.x + 0.45 * g_pan.x + 225.0 * own(1.0).y;
  float near = 0.78 + 0.1 * (fbm3(vec2(nx * 0.0045, 9.0)) - 0.5) + 0.03 * noise(vec2(nx * 0.07, 6.0));
  col = mix(col, u_c3, 0.8 * smoothstep(near - 0.006, near + 0.006, y));
  col = mix(col, u_c1, 0.5 * smoothstep(0.72, 1.0, y) * fbm3(vec2(p.x * 0.004 + t * 0.006, y * 4.0)));
  float fell = 0.5 * flakes(p, 24.0, 3.0, t, 8.0, 1.5) + 0.75 * flakes(p, 41.0, 17.0, t, 14.0, 2.3);
  spark = vec3(0.92 * fell);
  col = mix(col, vec3(1.0), 0.5 * flakes(p, 96.0, 31.0, t, 23.0, 6.5));
  col = mix(col, vec3(1.0), 0.96 * max(lies(p, u_art, mix(10.0, 14.0, smoothstep(84.0, 150.0, u_art.z))), lies(p, u_ring, 10.0)));
  return col;
}
`

// A mobile of cut paper turning in what air there is, in the colors of what plays: a disc, a
// ring, a half-moon, and a long arm with a weight at each end, each on its thread and each slowly
// turning about it, so that it narrows to an edge and opens again, with its shadow on the wall.
const mobile = `
float disc(vec2 p, float r) { return length(p) - r; }
float slab(vec2 p, vec2 ext) { vec2 d = abs(p) - ext; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
// A thread from a to b, fine and dark, with the faintest shadow of it on the wall.
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a; vec2 ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
void thread(inout vec3 col, vec2 p, vec2 a, vec2 b) {
  col = mix(col, u_c5, 0.07 * smoothstep(1.6, 0.0, seg(p - vec2(7.0, 10.0), a, b)));
  col = mix(col, u_c5, 0.6 * smoothstep(0.85, 0.15, seg(p, a, b)));
}
// A piece turned about its thread by an angle: seen from in front it is as wide as its cosine.
float wide(float turned) { return max(abs(cos(turned)), 0.04); }
vec2 seen(vec2 d, float turned) { return vec2(d.x / wide(turned), d.y); }
// A piece and its shadow on the wall: a thin sheet of painted metal. Lit from the front and a
// little to the left, its face darkens as it turns away from the light, and more toward the side
// that swings away from the viewer, so it reads as a flat sheet turning and not as one growing
// narrow; turned toward the light it catches a sheen.
void hang(inout vec3 col, float d, float shade, vec3 paint, float much, float turned, float u) {
  float w = wide(turned);
  float s = sin(turned);
  col = mix(col, u_c5, 0.16 * smoothstep(7.0, -5.0, shade * w));
  float lit = abs(0.86 * cos(turned) - 0.5 * s);
  float away = clamp(0.5 + 0.5 * u * sign(s), 0.0, 1.0) * abs(s);
  paint = mix(paint, u_c5, 0.5 * (1.0 - lit) + 0.45 * away * away);
  paint = mix(paint, vec3(1.0), 0.25 * lit * lit * (1.0 - away));
  paint = mix(paint, vec3(1.0), 0.3 * lit * smoothstep(0.3, 0.0, abs(u + 1.4 * s)));
  col = mix(col, paint, min(1.0, much + 0.15 + 0.25 * abs(s)) * smoothstep(0.7, -0.7, d * w));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = u_c0 * (0.985 + 0.03 * noise(p * 0.7));
  vec2 lift = vec2(7.0, 10.0);
  vec2 was = p;
  // The pieces rise and fall with the place in the list, the whole of their travel between its
  // first row and its last, however long it is, and so never leave the screen.
  vec2 pan = vec2(clamp(g_pan.x, -220.0, 220.0), g_pan.y);
  vec2 k1 = TAU * hash22(vec2(u_seed, 3.0));
  vec2 k2 = TAU * hash22(vec2(u_seed, 8.0));
  // Each piece hangs by a thread from above, tied at its highest point and swinging with it, and
  // turns about the thread at a pace of its own.
  p = was + 0.35 * pan;
  vec2 a = vec2(LX + 16.0 * sin(t * 0.05 + k1.x), WY + 12.0 * cos(t * 0.041 + k1.y));
  float ta = t * 0.06 + k1.x;
  thread(col, p, vec2(a.x - 0.4 * (a.x - LX), -3000.0), a - vec2(0.0, 122.0));
  hang(col, disc(seen(p - a, ta), 122.0), disc(seen(p - a - lift, ta), 122.0), u_c1, 0.5, ta, seen(p - a, ta).x / 122.0);
  p = was + 0.65 * pan;
  vec2 b = vec2(560.0 + 22.0 * sin(t * 0.037 + k2.x), 128.0 + 14.0 * sin(t * 0.052 + k2.y));
  float tb = -t * 0.045 + k2.y;
  thread(col, p, vec2(b.x - 0.4 * (b.x - 560.0), -3000.0), b - vec2(0.0, 161.0));
  hang(col, abs(disc(seen(p - b, tb), 150.0)) - 11.0, abs(disc(seen(p - b - lift, tb), 150.0)) - 11.0, u_c2, 0.55, tb, seen(p - b, tb).x / 161.0);
  vec2 c = vec2(648.0 + 14.0 * sin(t * 0.045 + 2.0), 372.0);
  float tc = t * 0.075 + 1.3;
  thread(col, p, vec2(c.x - 0.4 * (c.x - 648.0), -3000.0), c - vec2(0.0, 88.0));
  vec2 cm = seen(p - c, tc);
  vec2 cs = seen(p - c - lift, tc);
  hang(col, max(disc(cm, 88.0), cm.y), max(disc(cs, 88.0), cs.y), u_c3, 0.5, tc, cm.x / 88.0);
  // The arm, hung by its middle and turning about its thread too, with a weight hung from each end.
  p = was + pan;
  vec2 pivot = vec2(352.0, 300.0);
  float tilt = 0.32 * sin(t * 0.07 + k1.y) + 0.1 * sin(t * 0.19 + k2.x);
  float tm = t * 0.035 + k2.x;
  vec2 along = vec2(cos(tilt) * cos(tm), sin(tilt));
  vec2 left = pivot - 170.0 * along;
  vec2 right = pivot + 170.0 * along;
  thread(col, p, vec2(pivot.x, -3000.0), pivot - vec2(0.0, 2.2));
  col = mix(col, u_c5, 0.16 * smoothstep(7.0, -5.0, seg(p - lift, left, right) - 2.2));
  col = mix(col, u_c5, 0.5 * smoothstep(0.7, -0.7, seg(p, left, right) - 2.2));
  vec2 e = right + vec2(4.0 * sin(t * 0.3), 24.0 + 44.0);
  float te = t * 0.11 + 0.7;
  thread(col, p, right, e - vec2(0.0, 24.0));
  hang(col, disc(seen(p - e, te), 24.0), disc(seen(p - e - lift, te), 24.0), u_c4, 0.7, te, seen(p - e, te).x / 24.0);
  // The square hangs by a corner, and so stands as a diamond.
  vec2 g = left + vec2(5.0 * sin(t * 0.26 + 1.0), 30.0 + 26.0 * 1.4142);
  float tg = -t * 0.09 + 2.1;
  thread(col, p, left, g - vec2(0.0, 26.0 * 1.4142));
  hang(col, slab(turn(seen(p - g, tg), 0.785398), vec2(26.0)), slab(turn(seen(p - g - lift, tg), 0.785398), vec2(26.0)), u_c2, 0.55, tg, seen(p - g, tg).x / 36.8);
  return col;
}
`

/** Every picture by name: what draws it, and `fine` for one whose lines or points want drawing
 *  at the screen's full sharpness (the rest are soft enough to be drawn at half of it). */
// --- drawn with the cover itself -----------------------------------------------------------------
// Ten pictures that take the cover of what plays as their material, not only its colors: folded,
// leaded, smeared, mirrored, and screened on a dark screen; tiled, mapped, cut, dabbed, and
// printed on a light one. One cover gives way to the next by degrees (u_coverLook.y), and with
// nothing playing each draws with a few shapes in its style's own colors.

// The cover in a kaleidoscope: a wedge of it between two mirrors, twelve times round, the tube
// turning slowly one way and the glass at its end the other.
const kaleidoscope = `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // About the middle of the left half, and nearer the cover of the page that has one large.
  vec2 mid = mix(vec2(LX + 40.0, WY), u_art.xy, 0.6 * u_move.x);
  vec2 d = p - mid + 0.3 * g_pan;
  float r = length(d);
  float wedge = TAU / 12.0;
  float a = abs(mod(atan(d.y, d.x) + t * 0.085, 2.0 * wedge) - wedge);
  vec2 q = r * vec2(cos(a), sin(a)) / 400.0;
  q = turn(q, own(2.0).x - t * 0.06) + 0.5 + 0.22 * vec2(sin(t * 0.083 + own(3.0).x), cos(t * 0.101));
  vec3 c = sleeveAt(q);
  // Where two mirrors meet, a seam a little darker than the glass.
  c *= 0.84 + 0.16 * smoothstep(0.0, 0.014, a) * smoothstep(0.0, 0.014, wedge - a);
  c *= (0.5 + 0.5 * exp(-r / 560.0)) * (1.0 + 0.5 * u_move.w);
  return u_c0 + c;
}
`

// The cover as a window of stained glass: each pane the color of the cover behind it, leaded
// to its neighbors, the old glass swimming a little as it is looked through, the day's light
// going across from outside in broad bands, and a pane catching the sun by itself now and then.
const glass = `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // Old glass is uneven: what is seen through it sways a little.
  vec2 sway = vec2(noise(p * 0.006 + vec2(t * 0.18, 0.0)), noise(p * 0.006 + vec2(0.0, t * 0.15) + 7.0)) - 0.5;
  vec2 q = (p + 0.3 * g_pan + 14.0 * sway) / 54.0;
  vec2 g = floor(q);
  vec2 f = fract(q);
  vec2 day = floor(own(1.0));
  float d1 = 9.0;
  float d2 = 9.0;
  vec2 site = vec2(0.0);
  float pane = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 h = hash22(g + o + day);
      // Each pane's middle wanders a little, so the leading between them bends and settles.
      vec2 walk = vec2(noise(vec2(t * 0.4 + 23.0 * h.x, 11.0 * h.y)), noise(vec2(17.0 * h.x, t * 0.4 + 31.0 * h.y))) - 0.5;
      vec2 at = o + 0.14 + 0.72 * h + 0.3 * walk;
      float d = length(at - f);
      if (d < d1) { d2 = d1; d1 = d; site = g + o + 0.14 + 0.72 * h; pane = h.x; }
      else if (d < d2) { d2 = d; }
    }
  }
  vec3 c = sleeveAt((site * 54.0 - vec2(400.0, 225.0)) / 800.0 + 0.5);
  c = max(mix(vec3(luma(c)), c, 1.35), 0.0);
  float sun = 0.3 + 1.1 * fbm3(p * 0.0042 + vec2(t * 0.16, -t * 0.1) + own(2.0));
  // A broad band of sunlight goes across the window on a slant, one every few seconds. It is laid
  // on as a glow past the picture's bound of lightness (spark), which would otherwise flatten it
  // wherever the panes are already near that bound; kept faint so the words over it still read.
  float beam = fract((p.x * 0.8 + p.y * 0.6) / 900.0 - t * 0.09);
  float shaft = smoothstep(0.0, 0.16, beam) * smoothstep(0.38, 0.16, beam);
  // A pane catches the light by itself now and then.
  sun *= 1.0 + 0.6 * pow(0.5 + 0.5 * sin(t * (0.9 + 1.4 * pane) + TAU * pane), 8.0);
  // Each pane its own thickness, and thicker toward its middle; the lead between them is dark.
  float in1 = d2 - d1;
  c *= (0.8 + 0.4 * pane) * sun * (0.86 + 0.14 * smoothstep(0.0, 0.5, in1)) * (1.0 + 0.5 * u_move.w);
  float glass = smoothstep(0.035, 0.1, in1);
  spark = 0.06 * shaft * glass * (0.35 + 0.65 * c / max(max(c.r, max(c.g, c.b)), 0.001));
  return u_c0 + c * glass;
}
`

// The cover as a printer's screen of dots on black: each as big as the cover is light there,
// and in its color; a slow swell goes across them.
const halftone = `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float cell = 13.0;
  vec2 q = turn(p - vec2(400.0, 225.0) + 0.3 * g_pan, 0.26) / cell;
  vec2 g = floor(q);
  vec2 f = q - g - 0.5;
  vec2 at = turn((g + 0.5) * cell, -0.26);
  vec3 c = sleeveInk(at / 760.0 + 0.5 + 0.07 * vec2(sin(t * 0.09 + own(1.0).x), cos(t * 0.075)));
  float swell = 1.0 + 0.24 * sin(t * 0.9 + 0.4 * (g.x + g.y));
  float r = 0.62 * sqrt(clamp(luma(c), 0.0, 1.0)) * swell;
  float dot1 = smoothstep(r + 0.07, r - 0.07, length(f));
  vec3 ink = c / max(max(max(c.r, c.g), c.b), 0.05);
  return u_c0 + ink * (1.2 * u_look.x * dot1 * (1.0 + 0.5 * u_move.w));
}
`

// The cover laid in glazed tiles, sixteen across: each the one color of the cover behind it.
// A sheen goes over them now and then, and for another cover each tile is turned over in its
// own time to the color it has there.
const tiles = `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float cell = 50.0;
  vec2 q = (p + 0.3 * g_pan) / cell;
  vec2 g = floor(q);
  vec2 f = fract(q);
  float h = hash2(g + 7.0);
  float k = smoothstep(0.55 * h, 0.55 * h + 0.45, u_coverLook.y);
  vec2 uv = ((g + 0.5) * cell - vec2(400.0, 225.0)) / 800.0 + 0.5;
  vec3 c = clamp(sleeveMix(uv, step(0.5, k)) * u_coverLook.z, 0.0, 1.0);
  // Turning over, a tile narrows to its edge and widens again. One is turned over by itself
  // now and then, too, and comes up as it was.
  float idle = fract(t * 0.1 + hash2(g + 19.0));
  float flip = abs(cos(3.14159 * k)) * abs(cos(3.14159 * min(idle / 0.08, 1.0)));
  vec2 e = abs(f - 0.5);
  e.x /= max(flip, 0.03);
  float tile = smoothstep(0.47, 0.44, max(e.x, e.y));
  vec3 paint = mix(vec3(1.0), c, 0.62) * (0.95 + 0.07 * h);
  // Lit from the top left: each tile a little lighter on that side.
  paint *= 1.0 + 0.06 * ((0.5 - f.x) + (0.5 - f.y));
  float sheen = 0.5 + 0.5 * sin((p.x + p.y) * 0.006 - t * 0.8);
  sheen *= sheen; sheen *= sheen; sheen *= sheen;
  paint += 0.16 * sheen;
  return mix(u_c1, u_c0 * paint, tile);
}
`

// The cover in dabs of paint, as the pointillists laid it: each dab one color, purer than what
// it stands for, with the paper showing between; each jitters about its own place, as a mote
// does in water.
const pointillist = `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = (p + 0.3 * g_pan) / 11.0;
  vec2 g = floor(q);
  vec2 f = fract(q);
  float d1 = 9.0;
  vec2 site = vec2(0.0);
  vec2 own1 = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 h = hash22(g + o + 3.0);
      // Each dab wanders about its own place, never far and never the same way twice running.
      vec2 walk = vec2(noise(vec2(t * 0.85 + 31.0 * h.x, 17.0 * h.y)), noise(vec2(13.0 * h.x, t * 0.85 + 29.0 * h.y))) - 0.5;
      float d = length(o + 0.2 + 0.6 * h + 0.36 * walk - f);
      if (d < d1) { d1 = d; site = g + o + 0.2 + 0.6 * h; own1 = h; }
    }
  }
  vec3 c = sleeveInk((site * 11.0 - vec2(400.0, 225.0)) / 800.0 + 0.5 + 0.03 * vec2(sin(t * 0.07), cos(t * 0.06)));
  c = mix(c, c / max(max(max(c.r, c.g), c.b), 0.05), 0.35);
  c = max(mix(vec3(luma(c)), c, 1.4 + 0.6 * (own1.y - 0.5)), 0.0);
  // Each swells and shrinks a little in its own time as well.
  float r = 0.33 + 0.08 * own1.x + 0.04 * sin(t * (0.9 + 1.2 * own1.y) + TAU * own1.x);
  float dab = smoothstep(r + 0.07, r - 0.07, d1);
  return u_c0 * (0.98 + 0.03 * noise(p * 0.8)) * mix(vec3(1.0), mix(vec3(1.0), c, 0.8), dab);
}
`

// Sheer Curtain: a linen curtain drawn across a sunny window, a breeze coming in puffs to jostle
// it. Its folds swing more toward the hem than at the rod, the sun comes through it brighter
// where the cloth faces the light, and the window's frame shows behind it as a soft shadow.
const curtain = `
// How hard the breeze is blowing: a puff every several seconds, each rising and falling away
// in its own time, and never quite nothing between them.
float curtainBreeze(float t) {
  return 0.3 + 0.7 * smoothstep(0.36, 0.6, fbm3(vec2(t * 0.13, 7.3)));
}
float curtainFold(float x, float y, float t) {
  float swing = 0.25 + 0.75 * y;
  float gust = fbm3(vec2(t * 0.045, y * 0.9 + 3.0)) - 0.5;
  // A puff lags a little on its way down the cloth, so the hem answers after the top.
  float b = curtainBreeze(t - 0.6 * y);
  x += swing * (34.0 * sin(t * 0.19 + y * 1.4) + 60.0 * gust);
  // The puff pushes the cloth aside and jostles it while it lasts.
  x += swing * b * (26.0 * sin(t * 0.9 + y * 1.8) + 10.0 * sin(t * 2.1 + y * 3.1 + 1.3));
  return 0.9 * sin(x * 0.031 - t * 0.09 + y * 0.7)
    + 0.6 * sin(x * 0.067 + 1.4 * sin(t * 0.17 + y * 1.6))
    + 0.22 * swing * sin(x * 0.15 + t * 0.31 + y * 2.4)
    // and sends ripples running across it, quicker and smaller than the folds.
    + 0.4 * swing * b * sin(x * 0.052 - t * 1.5 + y * 2.6)
    + 0.16 * swing * b * sin(x * 0.11 + t * 2.4 - y * 3.8);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.2 * g_pan;
  float y = clamp(q.y / 450.0, 0.0, 1.0);
  float h = curtainFold(q.x, y, t);
  float slope = (curtainFold(q.x + 1.5, y, t) - curtainFold(q.x - 1.5, y, t)) / 3.0;
  float lit = clamp(0.5 + 9.0 * slope, 0.0, 1.0);
  // Deep in a fold the cloth lies doubled, and less light comes through.
  float deepFold = smoothstep(0.4, 1.6, -h);
  vec3 col = mix(u_c1, u_c0, lit);
  col = mix(col, u_c2, 0.5 * deepFold);
  // The window behind: the sun on the right, and the frame's bars as soft shadow.
  float sun = exp(-length((p - vec2(640.0, 120.0)) / vec2(420.0, 300.0)));
  col += u_c4 * 0.22 * sun * (0.5 + 0.5 * lit) * (1.0 - 0.6 * deepFold);
  float bars = max(smoothstep(14.0, 0.0, abs(p.x - 300.0 - 4.0 * h)), smoothstep(14.0, 0.0, abs(p.x - 590.0 - 4.0 * h)));
  bars = max(bars, smoothstep(12.0, 0.0, abs(p.y - 215.0 - 3.0 * h)));
  col = mix(col, u_c3, 0.16 * bars);
  // The weave, too fine to see but as a grain.
  col *= 0.985 + 0.015 * (sin(q.x * 2.1 + h) * sin(q.y * 2.1));
  return col;
}
`

// Dragon Skin (filed as snake-scales): close up on a pale snake's back, the scales in their diagonal rows, each a little
// domed and laid over the one behind it toward the tail, with a pearly sheen. A band of rainbow
// color sweeps across them as the light moves, the way an iridescent skin catches it, and each
// scale's own curve bends the color a little differently. The snake breathes and creeps along.
const scales = `
// Every scale's outline: a diamond with its corners rounded, longer along the body than across.
float scaleShape(vec2 l) {
  vec2 a = abs(l) / vec2(0.7, 0.4);
  return pow(pow(a.x, 1.25) + pow(a.y, 1.25), 1.0 / 1.25);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // In scales: the body runs left to right, slowly sliding toward the right and rising and
  // falling as the snake breathes; across it, a slow bend.
  vec2 q = (p + 0.2 * g_pan) / 46.0;
  q.y += 0.7 * sin(q.x * 0.16 + t * 0.22) + 0.1 * sin(t * 0.7);
  q.x -= t * 0.22;
  const float SY = 0.5;
  float row = floor(q.y / SY + 0.5);
  // The scale on top here: of the nine nearest, the one farthest toward the head (left) that
  // the point is within. How near the point is to the edge of any scale lying over that one
  // gives the shadow its free edge casts.
  vec2 at = vec2(0.0);
  vec2 l = vec2(0.0);
  float shape = 9.0;
  float best = 1e5;
  for (int j = 0; j < 3; j++) {
    float r = row + float(j) - 1.0;
    float shift = 0.5 * mod(r, 2.0);
    float col0 = floor(q.x - shift + 0.5);
    for (int i = 0; i < 3; i++) {
      vec2 c = vec2(col0 + float(i) - 1.0 + shift, r * SY);
      vec2 d = q - c;
      float v = scaleShape(d);
      if (v < 1.0 && c.x < best) { best = c.x; at = c; l = d; shape = v; }
    }
  }
  float shade = 0.0;
  for (int j = 0; j < 3; j++) {
    float r = row + float(j) - 1.0;
    float shift = 0.5 * mod(r, 2.0);
    float col0 = floor(q.x - shift + 0.5);
    for (int i = 0; i < 3; i++) {
      vec2 c = vec2(col0 + float(i) - 1.0 + shift, r * SY);
      if (c.x < best - 0.01) shade = max(shade, smoothstep(1.28, 1.0, scaleShape(q - c)));
    }
  }
  float own1 = hash2(at + 3.7);
  // The scale's dome, and the snake's round body under it: lit from above, falling away at the
  // top and bottom of the screen.
  float dome = 1.0 - shape * shape;
  vec3 n = normalize(vec3(-l.x * 0.6, -l.y * 0.9 + (p.y - 225.0) / 300.0, 0.9 + 0.6 * dome));
  vec3 light = normalize(vec3(0.55 * sin(t * 0.21), -0.45 + 0.15 * cos(t * 0.15), 1.0));
  vec3 hv = normalize(light + vec3(0.0, 0.0, 1.0));
  float lit = max(dot(n, light), 0.0);
  float face = max(dot(n, hv), 0.0);
  // The color sweeping across: bands that travel the length of the body, each scale bending them
  // by the way it faces, so neighbors are never quite the same.
  float sweep = (p.x * 0.85 + p.y * 0.5) / 560.0 - t * 0.14;
  float film = sweep + 1.3 * (1.0 - face) + 0.08 * own1;
  float k = fract(film) * 3.0;
  vec3 iri = k < 1.0 ? mix(u_c3, u_c4, smoothstep(0.0, 1.0, k))
           : k < 2.0 ? mix(u_c4, u_c5, smoothstep(1.0, 2.0, k))
           : mix(u_c5, u_c3, smoothstep(2.0, 3.0, k));
  float band = pow(0.5 + 0.5 * sin(TAU * sweep * 0.7 + 1.3), 3.0);
  float sheen = (0.18 + 0.82 * band) * (0.45 + 0.55 * smoothstep(0.4, 0.98, face));
  vec3 col = mix(u_c0, u_c2, 0.35 * smoothstep(0.35, 1.0, l.x / 0.64 + 0.3) + 0.12 * own1);
  col *= 0.86 + 0.14 * lit;
  col = mix(col, col * iri * 1.3, 0.75 * sheen);
  // A fine grain running along each scale, and the gloss where the light stands on it.
  col *= 0.985 + 0.015 * sin(l.y * 70.0 + 4.0 * own1);
  col += vec3(0.28) * pow(face, 24.0) * (0.4 + 0.6 * band);
  // The free edge of the scale lying over this one, and the seam all round.
  col = mix(col, u_c1, 0.55 * shade * (1.0 - smoothstep(0.0, 0.5, dome)) + 0.45 * smoothstep(0.92, 1.0, shape));
  return col;
}
`

// Rain on Glass: a window on a wet morning, the garden beyond it out of focus. Drops sit on the
// glass, swell and are gone; now and then one grows too heavy and runs down, leaving a wet line
// of beads behind it. Each drop is a lens, so it shows the garden small and upside down.
const rain = `
// The garden: the photograph out of focus, held still while the pane moves over it, or until it
// has come, one made of the style's colors.
vec3 rainGarden(vec2 p, float soft) {
  vec2 q = p / 450.0;
  vec3 col = mix(u_c0, u_c1, smoothstep(0.25, 0.95, q.y + 0.2 * (fbm3(q * 1.6 + 2.0) - 0.5)));
  float leafy = fbm3(q * 2.6 + vec2(0.0, 1.7));
  col = mix(col, u_c2, 0.85 * smoothstep(0.36, 0.62, leafy) * smoothstep(0.1, 0.6, q.y));
  col = mix(col, u_c2 * 0.8, 0.5 * smoothstep(0.55, 0.75, fbm3(q * 6.0 + 9.0)) * smoothstep(0.3, 0.8, q.y));
  float bloom = fbm3(q * 4.5 + 4.1);
  col = mix(col, u_c3, 0.8 * smoothstep(0.58, 0.74, bloom) * smoothstep(0.25, 0.7, q.y));
  if (u_photoOn > 0.5) {
    vec2 uv = clamp((p + vec2(40.0, 24.0)) / vec2(W + 80.0, H + 48.0), 0.002, 0.998);
    vec3 seen = texture2D(u_photo, uv, soft).rgb;
    col = mix(seen, vec3(1.0), 0.12);
  }
  return col;
}
// The drop over this point, if any: its middle and radius (z), and how far it covers it (w).
vec4 rainBead(vec2 p, float t) {
  vec4 best = vec4(0.0);
  vec2 cell = floor(p / 30.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = cell + vec2(float(i), float(j));
    vec2 h = hash22(c + u_seed);
    if (h.x < 0.25) continue;
    float life = fract(t / (26.0 + 30.0 * h.y) + h.x * 7.0);
    float r = (2.0 + 9.0 * h.y * h.y) * smoothstep(0.0, 0.5, life) * (1.0 - smoothstep(0.93, 1.0, life));
    vec2 mid = (c + 0.2 + 0.6 * hash22(c * 1.7 + u_seed)) * 30.0;
    float d = length(p - mid);
    float cover = smoothstep(r, r - 1.2, d);
    if (cover > best.w) best = vec4(mid, r, cover);
  }
  return best;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 back = p + 0.3 * g_pan;
  vec3 col = rainGarden(back, 3.0);
  // The pane misted a little, more toward its foot.
  col = mix(col, vec3(1.0), 0.04 + 0.06 * p.y / 450.0);
  vec4 bead = rainBead(p, t);
  // The runners: heavy drops sliding down in fits and starts, a wet trail and beads behind them.
  for (int k = 0; k < 6; k++) {
    float fk = float(k);
    vec2 h = hash22(vec2(20.0 + fk, u_seed));
    float x0 = 40.0 + 720.0 * h.x;
    float go = t / (9.0 + 8.0 * h.y) + h.y * 3.0;
    float lap = floor(go);
    float f = fract(go);
    float y = -40.0 + 560.0 * (0.55 * f + 0.45 * smoothstep(0.0, 1.0, fract(f * 3.0)) / 3.0 + 0.45 * floor(f * 3.0) / 3.0);
    float x = x0 + 60.0 * (hash1(lap + fk * 13.0) - 0.5);
    float wob = 5.0 * (noise(vec2(p.y * 0.03, fk * 9.0 + lap)) - 0.5);
    float px = x + wob;
    float r = 6.0 + 3.0 * h.y;
    vec2 dm = p - vec2(x + 5.0 * (noise(vec2(y * 0.03, fk * 9.0 + lap)) - 0.5), y);
    float cover = smoothstep(r, r - 1.2, length(dm * vec2(1.0, 0.85)));
    if (cover > bead.w) bead = vec4(p - dm, r, cover);
    // The trail: a faint clear line above it, cut into beads that dry away as it gets older.
    float above = y - p.y;
    if (above > 0.0 && above < 260.0) {
      float dry = 1.0 - above / 260.0;
      col = mix(col, rainGarden(back + vec2(0.0, -3.0), 1.5) * 1.04, 0.5 * dry * smoothstep(2.6, 0.8, abs(p.x - px)));
      float seg = above / 14.0;
      vec2 bm = vec2(px, y - (floor(seg) + 0.5) * 14.0);
      float br = (1.2 + 2.0 * hash1(floor(seg) + fk * 31.0 + lap)) * dry;
      float bc = smoothstep(br, br - 1.0, length(p - bm)) * step(0.35, hash1(floor(seg) * 3.3 + fk + lap));
      if (bc > bead.w) bead = vec4(bm, br, bc);
    }
  }
  if (bead.w > 0.0) {
    vec2 n = (p - bead.xy) / max(bead.z, 0.5);
    float l = length(n);
    // A lens: the garden behind, seen small and turned over.
    vec3 seen = rainGarden(bead.xy + 0.3 * g_pan - n * bead.z * 5.0, 0.0);
    seen = mix(seen, vec3(1.0), 0.12);
    seen = mix(seen, u_c5, 0.3 * smoothstep(0.55, 1.0, l) * smoothstep(-0.6, 0.4, -n.y));
    seen = mix(seen, vec3(1.0), 0.35 * smoothstep(0.6, 1.0, l) * smoothstep(0.2, 0.9, n.y));
    float hi = smoothstep(0.32, 0.05, length(n - vec2(-0.34, -0.42)));
    col = mix(col, seen, bead.w);
    spark = vec3(0.55) * hi * bead.w * smoothstep(1.5, 4.0, bead.z);
  }
  return col;
}
`

// Running Neon: nine thin lines of amber, pink, and violet sweeping up from the lower left as a long
// exposure draws them, and a light with a tail running along each at its own pace.
const trails = `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.25 * g_pan;
  float x = max(q.x / W, 0.0);
  float y = q.y / H;
  vec3 col = u_c3 * (0.02 + 0.2 * smoothstep(1.1, 0.1, length(vec2(x - 0.1, y - 1.05))));
  for (int n = 0; n < 9; n++) {
    float fn = float(n);
    float o = fn / 8.0;
    float e = 1.5 + 0.25 * o;
    float sway = 0.12 + 0.05 * sin(t * 0.11 + o * 1.1);
    float wave = x * 3.1 + o * 1.5 + t * 0.05;
    float rise = pow(max(x, 0.0001), e - 1.0);
    float line = 0.95 - 0.62 * x * rise + sway * sin(wave) * (1.0 - x * 0.3) - o * 0.17;
    // How far off the line a point is, by how steeply the line goes there.
    float slope = (sway * (3.1 * cos(wave) * (1.0 - x * 0.3) - 0.3 * sin(wave)) - 0.62 * e * rise) * H / W;
    float d = abs(y - line) / sqrt(1.0 + slope * slope);
    if (d > 0.07) continue;
    // One light to a line, off the screen for a while between runs: bright at its head, with a
    // tail behind it.
    float runner = fract(t * (0.045 + 0.012 * hash1(fn + 3.0)) + hash1(fn * 5.1)) * 1.9 - 0.4;
    float behind = runner - x;
    float ahead = behind / 0.018;
    float run = behind < 0.0 ? exp(-ahead * ahead) : exp(-behind / 0.22);
    float light = (0.3 + 0.5 * (1.0 - abs(o - 0.45))) * smoothstep(-0.12, 0.3, x) * (0.42 + 1.5 * run);
    light *= 1.0 + 0.4 * u_move.w;
    vec3 ink = mod(fn, 3.0) < 0.5 ? mix(u_c1, u_c0, clamp(x, 0.0, 1.0)) : mix(u_c4, u_c2, clamp(x * 1.2 - 0.1 + 0.2 * o, 0.0, 1.0));
    float core = exp(-(d / 0.0034) * (d / 0.0034));
    col += ink * (light * (0.2 * core + 0.05 * exp(-d / 0.016)));
    spark += ink * (light * 0.1 * core);
  }
  return col;
}
`

export const PICTURES = {
  lava: { source: lava },
  lights: { source: lights, fine: true },
  field: { source: field, fine: true },
  warp: { source: warp, fine: true },
  silk: { source: silk },
  city: { source: city },
  scope: { source: scope, fine: true },
  record: { source: record, fine: true },
  cumulus: { source: cumulus },
  pool: { source: pool, fine: true },
  ridges: { source: ridges, fine: true },
  shore: { source: shore, fine: true },
  rain: { source: rain, fine: true },
  snow: { source: snow, fine: true },
  mobile: { source: mobile, fine: true },
  kaleidoscope: { source: kaleidoscope, fine: true },
  glass: { source: glass, fine: true },
  halftone: { source: halftone, fine: true },
  tiles: { source: tiles, fine: true },
  pointillist: { source: pointillist, fine: true },
  curtain: { source: curtain, fine: true },
  scales: { source: scales, fine: true },
  trails: { source: trails, fine: true },
}

/** The whole of the program that draws a picture. */
export const programOf = (picture) => HEAD + (picture.kit ? KIT : '') + picture.source + FOOT

/** Every picture there is, by name: those above, and those that have to be fetched. */
export const PICTURE_NAMES = [...Object.keys(PICTURES), ...Object.keys(LATER)]

const fetched = new Map()
const coming = new Map()
/** A picture by its name, if it is here to be drawn; null if it is still to be fetched, or is none. */
export const pictureOf = (name) => PICTURES[name] || fetched.get(name) || null
/** The same picture, fetched first if it has to be. Null if it cannot be had (the server is out of
 *  reach, or has been updated since this page was opened); asked for again, it is tried again. */
export function fetchPicture(name) {
  const here = pictureOf(name)
  if (here || !LATER[name]) return Promise.resolve(here)
  if (!coming.has(name)) {
    coming.set(name, LATER[name]().then((file) => { fetched.set(name, file.default); return file.default }, () => null)
      .finally(() => coming.delete(name)))
  }
  return coming.get(name)
}
