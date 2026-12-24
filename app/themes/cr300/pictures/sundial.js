// Sundial: a great old dial in a garden wall's lee, cut in pale stone, its middle at the
// controller's wheel. It is right: the shadow lies at the time it is, among hours and the fives between
// them, and by night the moon throws it. The leaves of some tree stir their own shadows across it.
export default { fine: true, source: `
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a; vec2 d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
// A numeral of the old kind, twenty high, cut with a broad chisel: thick one way and thin the other.
float cut(vec2 p, float n) {
  float code = n < 1.5 ? 1.0 : n < 2.5 ? 11.0 : n < 3.5 ? 111.0 : n < 4.5 ? 1111.0 : n < 5.5 ? 2.0 : n < 6.5 ? 21.0 : n < 7.5 ? 211.0 : n < 8.5 ? 2111.0 : n < 9.5 ? 13.0 : n < 10.5 ? 3.0 : n < 11.5 ? 31.0 : 311.0;
  // How wide it all comes to, so as to set it about its middle.
  float wide = 0.0;
  for (int i = 0; i < 4; i++) {
    float c = floor(mod(code / pow(10.0, float(i)) + 0.001, 10.0));
    wide += c < 0.5 ? 0.0 : c < 1.5 ? 6.6 : 15.0;
  }
  float x = -0.5 * wide;
  float d = 99.0;
  for (int i = 3; i >= 0; i--) {
    float c = floor(mod(code / pow(10.0, float(i)) + 0.001, 10.0));
    if (c < 0.5) continue;
    float w = c < 1.5 ? 6.6 : 15.0;
    vec2 q = p - vec2(x + 0.5 * w, 0.0);
    if (c < 1.5) d = min(d, sdSeg(q, vec2(0.0, -9.0), vec2(0.0, 9.0)) - 1.05);
    else if (c < 2.5) d = min(d, min(sdSeg(q, vec2(-4.6, -9.0), vec2(0.3, 8.8)) - 1.15, sdSeg(q, vec2(4.6, -9.0), vec2(0.3, 8.8)) - 0.35));
    else d = min(d, min(sdSeg(q, vec2(-4.7, -9.0), vec2(4.7, 9.0)) - 1.15, sdSeg(q, vec2(4.7, -9.0), vec2(-4.7, 9.0)) - 0.35));
    // The small feet.
    float foot = abs(abs(q.y) - 9.6) - 0.35;
    d = min(d, max(foot, abs(abs(q.x) - (c < 1.5 ? 0.0 : c < 2.5 && q.y > 0.0 ? 99.0 : 4.6)) - 2.3));
    x += w;
  }
  return d;
}
// From one hour to the next: forty-eight to the whole round, so that the twelve come out even.
const float HOUR = TAU / 48.0;
// How deep the carving is at a place: r out from the middle, a round it, in the dial's own measure: twelve
// o'clock, and every twelfth line from it, at nothing.
float carved(float r, float a) {
  float d = 99.0;
  // Rings.
  d = min(d, abs(r - ARC - 88.0) - 1.5);
  d = min(d, abs(r - ARC - 80.0) - 0.7);
  d = min(d, abs(r - ARC - 22.0) - 0.7);
  d = min(d, abs(r - ARC + 26.0) - 0.7);
  d = min(d, abs(r - ARC + 52.0) - 1.1);
  // The hours, their halves, and the fives between.
  float hour = HOUR;
  float g = a / hour;
  float n = floor(g + 0.5);
  float x = (g - n) * hour * r;
  float five = abs(fract(g * 12.0 + 0.5) - 0.5) / 12.0 * hour * r;
  if (r > ARC - 52.0 && r < ARC - 26.0) {
    float half_ = abs(fract(g * 2.0 + 0.5) - 0.5) * 0.5 * hour * r;
    d = min(d, five - 0.5);
    d = min(d, half_ - 1.1);
  }
  // The lines of the hours, running in to the middle.
  if (r < ARC - 52.0) d = min(d, abs(x) - mix(0.4, 1.0, r / ARC));
  if (abs(r - ARC - 51.0) < 26.0) d = min(d, cut(vec2(-x, ARC + 51.0 - r) / 1.7, mod(-n - 1.0, 12.0) + 1.0) * 1.7);
  // A sun with its rays, on a band further in.
  float band = r - (ARC - 176.0);
  if (abs(band) < 62.0) {
    float m = floor(a / 0.27 + 0.5);
    vec2 e = vec2((a / 0.27 - m) * 0.27 * r, band);
    float s = length(e);
    float b = atan(e.x, e.y);
    float ray = abs(fract(b / TAU * 16.0) - 0.5) * 2.0;
    d = min(d, abs(s - 20.0) - 1.0);
    d = min(d, max(abs(ray - 0.5) * s * 0.18 - 0.55, abs(s - 38.0) - 13.0));
    d = min(d, min(abs(band - 60.0), abs(band + 60.0)) - 0.7);
  }
  return d;
}
// One branch of the tree in leaf, by its shadow: how much of the sun it keeps from a place. It swings from its
// root, and every leaf on it stirs a little by itself. soft: how far off it is, which is how blurred.
float sdSpray(vec2 p, vec2 root, float ang, float len, float size, float soft, float t, float k) {
  float wind = 0.5 * sin(t * 0.5 + 1.7 * k) + 0.32 * sin(t * 0.83 + 2.9 * k) + 0.9 * (noise(vec2(t * 0.24, k)) - 0.5);
  vec2 q = turn(p - root, -(ang + 0.07 * wind));
  q.y -= (0.16 + 0.07 * wind) * q.x * q.x / len;
  if (q.x < -size || q.x > len + size || abs(q.y) > size * 1.1 + soft) return 0.0;
  float shade = 0.6 * smoothstep(1.6 + soft, 0.0, abs(q.y)) * smoothstep(len + soft, len - soft, q.x);
  float gap = size * 0.44;
  float n = floor(q.x / gap);
  for (int j = -1; j < 4; j++) {
    float id = n - float(j);
    float at = id * gap;
    if (at < 0.0 || at > len) continue;
    float slim = 1.0 - 0.45 * at / len;
    for (int s = 0; s < 2; s++) {
      float side = 2.0 * float(s) - 1.0;
      vec2 h = hash22(vec2(id + 20.0 * k, side));
      vec2 l = vec2(q.x - at - gap * 0.45 * float(s), q.y * side);
      l = turn(l, -(0.45 + 0.6 * h.x + 0.07 * sin(t * (1.1 + h.y) + 9.0 * h.x)));
      float long_ = size * (0.55 + 0.7 * h.y) * slim;
      float u = l.x / long_;
      float v = clamp(u, 0.0, 1.0);
      float wide = 0.62 * long_ * pow(v, 0.62) * (1.0 - v) + 0.4;
      float past = max(-l.x, l.x - long_);
      float e = max(abs(l.y) - wide, past * 0.8);
      // (Leaves lie over leaves, so it is darkest where there are most of them.)
      shade = 1.0 - (1.0 - shade) * (1.0 - 0.86 * smoothstep(soft + 0.8, -soft - 0.8, e));
    }
  }
  return shade;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a0 = atan(d.y, -d.x);
  // The dial is set round so that the hour it is stands where it can be seen, later hours above it and earlier
  // ones below. The wheel swings it a little either way, the shadow with it, so it goes on being right.
  float hours = u_hours.x / 3600.0;
  float at = -0.082 - 0.11 * u_place;
  // Beside a cover grown large, which covers the hours, it stands higher up, where they show.
  at = mix(at, -0.292, u_art.w * smoothstep(96.0, 146.0, u_art.z));
  float a = a0 - at - mod(hours, 12.0) * HOUR;
  vec2 q = r * vec2(cos(a), sin(a));
  // The stone: pale, pitted, and weathered, with something growing on it in places.
  float age = fbm(q * 0.008 + own(1.0));
  float pit = noise(q * 0.8) * 0.6 + 0.4 * noise(q * 0.31);
  vec3 col = mix(u_c0, u_c1, 0.12 + 0.75 * smoothstep(0.32, 0.72, age)) * (0.95 + 0.075 * pit);
  col *= 1.0 - 0.14 * smoothstep(0.75, 0.9, noise(q * 0.55 + 9.0));
  float moss = smoothstep(0.6, 0.72, fbm3(q * 0.014 + own(2.0))) * smoothstep(0.38, 0.6, fbm3(q * 0.12 + 7.0));
  col = mix(col, mix(u_c4, u_c0, 0.25), 0.55 * moss);
  const float EDGE = ARC + 104.0;
  // What is cut in it: dark on the side toward the light, bright on the other.
  float c = carved(r, a);
  vec2 lit = vec2(-0.62, -0.78);
  vec2 s = p + 1.2 * lit - vec2(WX, WY);
  float c2 = carved(length(s), atan(s.y, -s.x) - at - mod(hours, 12.0) * HOUR);
  if (r < EDGE) {
    float in_ = smoothstep(0.8, -0.6, c);
    float gilt = step(ARC + 24.0, r) * step(r, ARC + 78.0);
    col = mix(col, mix(u_c2, u_c3, gilt) * (0.86 + 0.2 * pit), 0.86 * in_);
    col = mix(col, u_c5, 0.5 * clamp(smoothstep(0.8, -0.6, c2) - in_, 0.0, 1.0));
  } else {
    // Past its rim, the ground it is set in: brick on edge, laid in rings.
    float o = r - EDGE;
    float row = floor(o / 21.0);
    float g = a * (EDGE + 21.0 * row) / 44.0 + 0.5 * mod(row, 2.0);
    vec2 f = vec2((abs(fract(g) - 0.5) - 0.5) * 44.0, abs(fract(o / 21.0) - 0.5) * 21.0 - 10.5);
    float joint = max(f.x, f.y);
    vec3 brick = mix(vec3(0.86, 0.42, 0.25), u_c1, 0.18 + 0.5 * hash2(vec2(floor(g), row)));
    col = mix(brick * (0.9 + 0.16 * pit), mix(u_c1, u_c4, 0.75 * smoothstep(0.35, 0.6, noise(q * 0.03))), smoothstep(-2.6, -1.2, joint));
    col *= 1.0 - 0.26 * exp(-o / 7.0);
  }
  col = mix(col, u_c5, 0.6 * smoothstep(2.4, 0.4, abs(r - EDGE + 2.0)));
  // The shadow: a blade, from the middle to past the hours, a little soft at its edges, and softer
  // the further out.
  float off = (a0 - at) * r;
  float soft = mix(2.0, 5.0, r / ARC);
  float reach = smoothstep(ARC + 24.0, ARC + 14.0, r + 0.9 * abs(off));
  float blade = smoothstep(soft, -soft, abs(off) - mix(46.0, 9.0, clamp(r / ARC, 0.0, 1.0))) * reach;
  // A disk with a hole in it near the end throws a ring, and a spot of light.
  float ring = length(vec2(off, r - ARC + 92.0));
  blade = max(blade, smoothstep(soft, -soft, ring - 25.0));
  blade *= 1.0 - 0.95 * smoothstep(3.0, -3.0, ring - 8.0);
  col *= mix(vec3(1.0), vec3(0.5, 0.56, 0.74), 0.92 * blade);
  spark = u_c5 * 0.16 * smoothstep(3.0, -3.0, ring - 7.0);
  // The tree: branches of it, a long way up, so that their shadows are soft and lie over one another, and the
  // sun, where it gets through, makes small round pictures of itself.
  float clear = 1.0;
  for (int i = 0; i < 8; i++) {
    float k = float(i) + 1.0;
    vec4 b = i == 0 ? vec4(-70.0, 300.0, -0.5, 420.0) : i == 1 ? vec4(330.0, -90.0, 2.0, 380.0) : i == 2 ? vec4(860.0, 60.0, 2.7, 430.0)
      : i == 3 ? vec4(150.0, -80.0, 1.25, 430.0) : i == 4 ? vec4(-70.0, 40.0, 0.42, 430.0) : i == 5 ? vec4(430.0, 530.0, -2.1, 420.0) : i == 6 ? vec4(-60.0, 420.0, -0.25, 420.0) : vec4(620.0, -70.0, 1.9, 400.0);
    bool high_ = i < 3;
    clear *= 1.0 - (high_ ? 0.5 : 0.6) * sdSpray(p + 0.3 * g_pan, b.xy, b.z, b.w, high_ ? 138.0 : 98.0, high_ ? 17.0 : 7.5, 0.8 * t, k);
  }
  float suns = 0.0;
  vec2 z = (p + 12.0 * vec2(sin(t * 0.27), cos(t * 0.23))) / 52.0;
  vec2 cell = floor(z);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = cell + vec2(float(i), float(j));
    vec2 h = hash22(o + 5.0);
    float e = distance(z, o + 0.2 + 0.6 * h) * 52.0;
    float R = 10.0 + 8.0 * h.y;
    suns += smoothstep(R + 9.0, R - 7.0, e) * smoothstep(0.5, 0.85, noise(vec2(t * 0.2 + 9.0 * h.x, 31.0 * h.y)));
  }
  clear = mix(clear, 1.0, 0.45 * min(suns, 1.0));
  float open_ = smoothstep(0.2, 0.94, clear);
  col *= mix(vec3(0.63, 0.7, 0.84), vec3(1.0), open_);
  // At the edge of a shadow the light is warm; and the blade's own shadow is lost where the leaves have been before it.
  col = mix(col, col * vec3(1.05, 1.0, 0.9), 0.8 * exp(-pow((open_ - 0.72) / 0.2, 2.0)));
  col = mix(col, u_c5, 0.13 * open_ * (1.0 - blade));
  // After dark it is the moon's light, and cooler.
  float night = 1.0 - smoothstep(5.4, 7.2, hours) * smoothstep(20.6, 18.8, hours);
  col *= mix(vec3(1.0), vec3(0.8, 0.9, 1.08), 0.85 * night);
  return mix(col, u_c0, 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
