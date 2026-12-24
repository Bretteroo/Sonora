// Koi Pond: koi going about a pale jade pool, seen from above, every scale of them laid over the next, their
// markings red, black, gold, and slate blue: each bends its whole length as it swims and rows with its fins, its
// shadow on the floor under it, lily pads over them, and now and then a ring spreading on the surface.
export default { fine: true, source: `
vec2 koiAt(float k, float t) {
  vec2 h = hash22(vec2(k, 4.0 + floor(u_seed)));
  float s = (h.y > 0.5 ? 1.0 : -1.0) * t * (0.05 + 0.025 * h.x) + 2.4 * k;
  return vec2(400.0 + 330.0 * sin(s) + 90.0 * sin(2.3 * s + 5.0 * h.x), 225.0 + 165.0 * cos(1.31 * s + 6.0 * h.y) + 50.0 * sin(2.9 * s + k));
}
// What the bound will take from ink this deep, given back: for an eye, or the edge of a scale.
vec3 thin(vec3 c, float k) {
  float m = 1.0 - luma(c);
  float most = 1.0 - u_look.x;
  float knee = 0.55 * most;
  float f = m > knee ? (knee + (most - knee) * (1.0 - exp(-(m - knee) / (most - knee)))) / m : 1.0;
  return (f - 1.0) * (1.0 - c) * k;
}
// A point in a fish's own terms: along it (1 at the nose, less than -0.85 at the tail) and across,
// in lengths of itself, its bending taken out.
vec2 koiIn(vec2 d, vec2 way, float len, float t, float k) {
  vec2 q = vec2(dot(d, way), dot(d, vec2(-way.y, way.x))) / len;
  q.y -= 0.13 * smoothstep(0.95, -1.1, q.x) * sin(2.7 * q.x + 2.6 * t + 1.9 * k);
  return q;
}
// Half its width: a blunt nose, broadest a little behind the gills, and a narrow root to the tail.
float koiHalf(float u) {
  float back = mix(0.036, 0.205, pow(smoothstep(-0.95, 0.42, u), 0.92));
  float front = 0.205 * sqrt(max(1.0 - pow(max(u - 0.18, 0.0) / 0.82, 2.7), 0.0));
  return u > 0.18 ? min(front, mix(back, front, smoothstep(0.18, 0.42, u))) : min(back, 0.205);
}
float koiBody(vec2 q) { return max(abs(q.y) - koiHalf(q.x), max(q.x - 1.0, -0.9 - q.x)); }
// A fan of rays from a point: how far outside it (x), and where round it a place is (y, 0 to 1).
vec2 koiFan(vec2 q, float from, float to, float len, float scallop) {
  float a = (atan(q.y, q.x) - from) / (to - from);
  float r = length(q);
  float edge = len * (0.72 + 0.28 * sin(3.14159265 * clamp(a, 0.0, 1.0))) * (1.0 + scallop * cos(a * 60.0));
  return vec2(max(r - edge, max(-a, a - 1.0) * r * (to - from)), a);
}
// All four fins under it and the tail, as one shape; and in rays, how the light comes through them.
float koiFins(vec2 q, float t, float k, out float rays) {
  float row = 0.24 * sin(1.7 * t + k) + 0.1 * sin(3.1 * t + 2.0 * k);
  vec2 z = vec2(q.x, abs(q.y));
  vec2 one = koiFan(z - vec2(0.44, 0.15), 1.62 + row, 2.86 + row, 0.36, 0.012);
  vec2 two = koiFan(z - vec2(-0.12, 0.13), 2.0 + 0.6 * row, 2.8 + 0.6 * row, 0.2, 0.012);
  // The tail: two long lobes, with a notch between.
  vec2 e = q - vec2(-0.8, 0.0);
  float a = atan(e.y, -e.x);
  float lobe = 0.62 * (0.5 + 0.5 * smoothstep(0.02, 0.4, abs(a))) * (1.0 + 0.012 * cos(a * 70.0));
  float three = max(length(e) - lobe, (abs(a) - 0.52) * length(e));
  float d = min(min(one.x, two.x), three);
  float n = d == three ? a * 34.0 : (d == one.x ? one.y * 17.0 : two.y * 12.0);
  rays = 0.5 + 0.5 * cos(TAU * n * (d == three ? 0.36 : 1.0));
  return d;
}
// The colors it is, at a place on it: red on white, red and black on white, gold, platinum, or slate blue
// with a netted back.
vec3 koiPaint(vec2 q, float kind, float k) {
  float patch1 = noise(vec2(2.1 * q.x + 7.0 * k, 3.0 * q.y + 3.0 * k));
  float patch2 = noise(vec2(3.0 * q.x + 11.0 * k + 40.0, 4.2 * q.y));
  vec3 white = vec3(1.0, 0.985, 0.95);
  if (kind < 0.5) return mix(u_c5 * vec3(1.0, 0.94, 0.8), mix(u_c5, white, 0.5), smoothstep(0.08, 0.2, abs(q.y)));
  if (kind < 1.5) return mix(vec3(0.26, 0.42, 0.6), vec3(0.86, 0.9, 0.93), smoothstep(0.05, 0.19, abs(q.y) + 0.05 * (patch1 - 0.5)));
  vec3 c = mix(white, u_c2 * vec3(1.0, 0.72, 0.8), step(0.5, patch1));
  if (kind > 2.5) c = mix(c, u_c3 * 0.55, step(0.63, patch2) * step(q.x, 0.8));
  return c;
}
float koiPad(vec2 d, float r, float cut) {
  float a = atan(d.y, d.x) - cut;
  a = abs(mod(a + 3.14159265, TAU) - 3.14159265);
  float notch = (0.16 - a) * length(d);
  return max(length(d) - r * (1.0 + 0.012 * sin(9.0 * a)), notch);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // Rings on the surface: what is under them is seen a little out of its place, and they catch the light.
  vec2 bend = vec2(0.0);
  float shine = 0.0;
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    float when = t / (9.0 + 1.7 * f) + 0.27 * f;
    vec2 h = hash22(vec2(floor(when), f + 12.0));
    float s = fract(when);
    vec2 d = p - vec2(40.0 + 720.0 * h.x, 30.0 + 390.0 * h.y);
    float r = max(length(d), 1.0);
    float x = (r - 190.0 * s) / 11.0;
    float wave = sin(3.0 * x) * exp(-x * x * 0.35) * (1.0 - s) * (1.0 - s) * smoothstep(0.0, 0.06, s);
    bend += d / r * wave * 3.5;
    shine += wave * dot(d / r, vec2(-0.6, -0.8));
  }
  vec2 q = p + bend + 0.2 * g_pan;
  // The water, and the light the surface lets down on the floor.
  vec2 w = q * 0.011 + vec2(noise(q * 0.012 + t * 0.12), noise(q * 0.012 + 9.0 - t * 0.1)) * 1.6;
  float net = 1.0 - abs(2.0 * noise(w * 2.0 + t * 0.07) - 1.0);
  net *= 1.0 - abs(2.0 * noise(w * 2.7 + 4.0 - t * 0.09) - 1.0);
  vec3 col = mix(u_c0, u_c1, smoothstep(-0.1, 1.1, (q.x * 0.35 + q.y) / 640.0 + 0.3 * (fbm3(q * 0.004 + own(1.0)) - 0.5)));
  col += 0.13 * smoothstep(0.3, 0.9, net);
  float ink = 0.0;
  for (int i = 0; i < 7; i++) {
    float k = float(i);
    float deep = 1.0 - k / 6.0;
    float len = 60.0 + 7.5 * k + 12.0 * hash1(k + 6.0);
    vec2 at = koiAt(k, t) + 0.35 * g_pan;
    vec2 d = p + bend - at;
    if (dot(d, d) > 4.4 * len * len) continue;
    vec2 way = koiAt(k, t + 0.4) - koiAt(k, t - 0.4);
    way /= max(length(way), 0.001);
    float px = 0.75 / len;
    float rays;
    // Its shadow, on the floor below and to one side.
    vec2 s = koiIn(d - vec2(10.0, 17.0), way, len, t, k);
    col *= 1.0 - 0.2 * smoothstep(0.1, -0.1, min(koiBody(s), koiFins(s, t, k, rays) + 0.02));
    vec2 u = koiIn(d, way, len, t, k);
    float kind = mod(k * 3.0 + floor(4.0 * hash1(floor(u_seed) + 3.0)), 4.0);
    if (k > 5.5) kind = 2.0;
    vec3 base = koiPaint(vec2(0.1, 0.0), kind, k);
    // The fins: thin, the water's color coming through them, with their rays.
    float fins = koiFins(u, t, k, rays);
    vec3 web = kind < 0.5 ? mix(u_c5, vec3(1.0), 0.45) : kind < 1.5 ? vec3(1.0, 0.8, 0.66) : vec3(1.0);
    float on = smoothstep(px, -px, fins);
    col = mix(col, web * (0.86 + 0.14 * rays), on * (0.42 + 0.34 * rays));
    col = mix(col, web * 0.8, 0.5 * smoothstep(1.6 * px, 0.2 * px, abs(fins)));
    float body = koiBody(u);
    if (body < 0.02) {
      float wide = max(koiHalf(u.x), 0.01);
      float v = clamp(u.y / wide, -0.999, 0.999);
      float w = asin(v) * wide;                          // round it, so the scales close up at its sides
      // Its scales, in rows, each laid over the one behind and rounded where it ends.
      vec2 g = vec2((0.6 - u.x) / 0.056, w / 0.058);
      vec2 mid = vec2(0.0);
      float rim = 1.0;
      float got = 0.0;
      for (int j = 0; j < 2; j++) {
        if (got > 0.5) continue;
        float row = floor(g.x) - 1.0 + float(j);
        float side = floor(g.y - 0.5 * mod(row, 2.0));
        vec2 e = vec2(g.x - row, g.y - 0.5 * mod(row, 2.0) - side - 0.5);
        float l = length(e * vec2(0.84, 1.06));
        if (l < 1.0) { got = 1.0; rim = 1.0 - l; mid = vec2(0.6 - (row + 0.45) * 0.056, sin(clamp((side + 0.5 + 0.5 * mod(row, 2.0)) * 0.058 / wide, -1.5, 1.5)) * wide); }
      }
      float scaled = smoothstep(0.6, 0.53, u.x) * smoothstep(-0.88, -0.78, u.x) * got;
      vec3 paint = koiPaint(mix(u, mid, scaled), kind, k);
      float line = smoothstep(0.17, 0.03, rim) * scaled;
      vec3 net = kind > 0.5 && kind < 1.5 ? vec3(0.14, 0.26, 0.42) : paint * vec3(0.74, 0.66, 0.64);
      paint = mix(paint * (1.05 - 0.2 * smoothstep(0.55, 1.0, rim) * scaled), net, 0.8 * line);
      paint = mix(paint, vec3(1.0), 0.3 * smoothstep(0.17, 0.24, rim) * smoothstep(0.42, 0.28, rim) * scaled);
      // Round, wet, and lit from the upper left; along the back a fin, folded down.
      vec2 lamp = vec2(dot(vec2(-0.6, -0.8), way), dot(vec2(-0.6, -0.8), vec2(-way.y, way.x)));
      paint *= 1.02 - 0.3 * v * v * v * v + 0.13 * v * lamp.y;
      paint = mix(paint, vec3(1.0), 0.5 * exp(-pow((v - 0.42 * lamp.y) / 0.16, 2.0)) * smoothstep(0.92, 0.5, u.x) * smoothstep(-0.8, -0.1, u.x) * (0.55 + 0.45 * smoothstep(0.1, 0.4, rim)));
      float back = u.y - 0.012 * sin(9.0 * u.x + 2.0 * t + k);
      float ridge = smoothstep(0.3, 0.16, u.x) * smoothstep(-0.5, -0.3, u.x);
      paint = mix(paint, paint * 0.72, 0.75 * ridge * smoothstep(0.022, 0.008, abs(back - 0.018)));
      paint = mix(paint, mix(web, paint, 0.35), 0.85 * ridge * smoothstep(0.017, 0.007, abs(back)));
      // The head: smooth, the cover of the gill behind the cheek, two nostrils.
      float gill = abs(length(vec2(u.x - 0.78, abs(u.y) * 0.9)) - 0.245);
      float cheek = smoothstep(0.014, 0.004, gill) * step(u.x, 0.7) * step(0.055, abs(u.y));
      paint *= 1.0 - 0.3 * cheek;
      paint = mix(paint, paint * 0.5, smoothstep(0.013, 0.006, length(vec2(u.x - 0.9, abs(u.y) - 0.045))));
      // Its eyes, one each side, standing out a little: a ring of gold, a black pupil, and a glint.
      vec2 e = vec2(u.x - 0.755, abs(u.y) - 0.139);
      float ball = length(e / vec2(1.12, 0.92));
      paint = mix(paint, paint * 0.62, smoothstep(0.048, 0.036, ball));
      paint = mix(paint, vec3(0.95, 0.62, 0.16), smoothstep(0.036, 0.03, ball));
      float pupil = smoothstep(0.0245, 0.018, length((e - vec2(0.003, 0.003)) / vec2(1.1, 0.95)));
      paint = mix(paint, vec3(0.02, 0.02, 0.03), pupil);
      float glint = smoothstep(0.0105, 0.005, length(e - vec2(-0.006, u.y * lamp.y > 0.0 ? 0.009 : -0.009)));
      paint = mix(paint, vec3(1.0), glint);
      float in_ = smoothstep(px, -px, body);
      col = mix(col, paint, in_);
      float dark = max(max(pupil * (1.0 - glint) * 0.95, 0.42 * line), 0.5 * step(luma(paint), 0.12));
      ink = mix(ink, dark, in_);
      // The deeper it swims, the more of the water's color is over it.
      col = mix(col, u_c1, 0.2 * deep * in_);
      ink *= 1.0 - 0.4 * deep * in_;
    } else ink *= 1.0 - on;
    // Two whiskers at the corners of its mouth.
    vec2 m = vec2(u.x - 0.955, abs(u.y) - 0.06);
    float hair = abs(m.y - 0.42 * m.x * m.x * 9.0 - 0.35 * m.x + 0.012 * sin(2.0 * t + k)) / 1.3;
    float whisker = smoothstep(1.5 * px, 0.5 * px, hair) * step(-0.005, m.x) * step(m.x, 0.085) * step(-0.01, m.y);
    col = mix(col, base * 0.8, 0.8 * whisker);
  }
  // The pads, turning a little where they float.
  for (int i = 0; i < 7; i++) {
    float f = float(i);
    vec2 h = hash22(vec2(f, 21.0));
    vec2 at = i < 4 ? vec2(655.0 + 58.0 * f - 40.0 * mod(f, 2.0), 40.0 + 47.0 * mod(f, 2.0) + 16.0 * f) : vec2(22.0 + 62.0 * (f - 4.0), 424.0 - 34.0 * mod(f, 2.0));
    at += 5.0 * vec2(sin(t * 0.17 + f), cos(t * 0.13 + 2.0 * f)) - 0.12 * g_pan;
    float r = 26.0 + 17.0 * h.x;
    float cut = TAU * h.y + 0.12 * sin(t * 0.11 + f);
    vec2 d = p - at;
    col *= 1.0 - 0.2 * smoothstep(7.0, -5.0, koiPad(d - vec2(5.0, 9.0), r, cut));
    float a = atan(d.y, d.x) - cut;
    float vein = smoothstep(0.1, 0.0, abs(fract(a / TAU * 13.0) - 0.5) - 0.02) * smoothstep(0.0, 9.0, length(d));
    vec3 leaf = u_c4 * (0.86 + 0.2 * length(d) / r) * (1.0 + 0.12 * vein) * (1.0 + 0.1 * dot(d / r, vec2(-0.5, -0.8)));
    float pad = smoothstep(0.7, -0.7, koiPad(d, r, cut));
    col = mix(col, leaf, pad);
    ink *= 1.0 - pad;
  }
  col += 0.16 * shine;
  spark = vec3(0.25) * max(shine, 0.0) + thin(col, ink);
  return col;
}
` }
