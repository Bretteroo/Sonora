// First Class: a page of the album: ten countries nobody has been to, engraved in two inks each and
// torn along the holes, and if you look a while the sails fill and the sun goes round. A new song
// comes in with a postmark.
export default { fine: true, source: `
void st(inout vec3 col, vec3 c, float d) { col = mix(col, c, smoothstep(0.6, -0.6, d)); }
float bar(vec2 p, vec2 a, vec2 b, float w) { vec2 q = p - a; vec2 d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - w; }
// What is on one, 118 by 82 with 0 in its middle, in inks a and b on paper w; the fine lines that
// shade it are the engraver's.
vec3 scene(vec2 p, float kind, vec3 a, vec3 b, vec3 w, float t) {
  float cut = abs(fract(p.y / 2.6) - 0.5) * 2.6;
  float fine = smoothstep(0.75, 0.35, cut);
  vec3 c = mix(w, a, 0.16 + 0.32 * fine * smoothstep(34.0, -40.0, p.y));
  if (kind < 0.5) {
    // Mountains, and a sun with its rays going round.
    vec2 s = p - vec2(24.0, -14.0);
    float ray = abs(fract(atan(s.y, s.x) / TAU * 18.0 + 0.04 * t) - 0.5);
    c = mix(w, b, 0.6 * smoothstep(0.2, 0.26, ray) * smoothstep(80.0, 14.0, length(s)));
    st(c, b, length(s) - 11.0);
    st(c, w, abs(length(s) - 13.0) - 0.8);
    for (int i = 0; i < 2; i++) {
      float f = float(i);
      float x = p.x + 30.0 - 42.0 * f;
      float y = p.y - 8.0 * f + 26.0 - abs(x) * 0.95 - 1.6 * sin(x * 0.5);
      st(c, w, -y - 1.6);
      st(c, mix(a, w, 0.5 * fine * step(0.0, x - 0.24 * y + 2.4 * sin(y * 0.45))), -y);
      st(c, w, max(1.2 - y, p.y - 8.0 * f + 14.0 - 4.0 * abs(sin(x * 0.42 + f))));
    }
    st(c, mix(a, w, 0.35 * fine), 26.0 - p.y + 1.5 * sin(p.x * 0.2));
  } else if (kind < 1.5) {
    // A ship under sail.
    float swell = 1.6 * sin(t * 1.1);
    vec2 q = turn(p - vec2(-2.0, 12.0 + swell), 0.05 * sin(t * 1.1 + 1.0));
    float hull = max(abs(q.x - 0.12 * q.y) - 27.0 + 0.55 * (q.y - 4.0), max(4.0 - q.y - 0.006 * q.x * q.x, q.y - 15.0));
    for (int i = 0; i < 3; i++) {
      float f = float(i) - 1.0;
      st(c, a, bar(q, vec2(16.0 * f, 6.0), vec2(16.0 * f, -36.0 + 5.0 * abs(f)), 0.7));
      vec2 e = q - vec2(16.0 * f - 1.0, -13.0);
      float belly = 2.4 + 1.2 * sin(t * 1.4 + f);
      float sail = max(abs(e.y) - 13.0, abs(e.x + belly * (1.0 - e.y * e.y / 169.0)) - 6.6 - 0.09 * e.y);
      st(c, w, sail);
      st(c, a, min(abs(sail + 0.2) - 0.5, max(abs(e.y - 0.5) - 0.5, sail)));
    }
    st(c, b, hull);
    st(c, w, max(abs(q.y - 8.0) - 0.7, hull));
    st(c, b, max(abs(q.y + 33.0 - 1.2 * sin(q.x * 0.6 + t * 4.0)) - 2.2, abs(q.x - 5.0) - 5.0));
    for (int i = 0; i < 3; i++) {
      float f = float(i);
      float y = p.y - 23.0 - 6.5 * f - 1.8 * abs(sin(p.x * 0.13 + (0.5 - f) * 1.1 * t + 2.0 * f));
      st(c, mix(a, w, 0.18 * f), -y);
      st(c, w, abs(y - 1.6) - 0.5);
    }
  } else if (kind < 2.5) {
    // A bird, on its way.
    float flap = sin(t * 4.2 + 0.8 * sin(t * 0.5));
    vec2 q = p - vec2(0.0, 3.0 + 2.5 * flap);
    for (int i = 0; i < 3; i++) st(c, w, abs(p.y - 26.0 + 9.0 * float(i) - 2.0 * sin(p.x * 0.09 + float(i) + t * 0.6)) - 1.0);
    float body = length((q - vec2(2.0, 0.0)) / vec2(3.1, 1.0)) - 6.0;
    body = min(body, length(q - vec2(-17.0, -3.0)) - 5.2);
    body = min(body, max(abs(q.y + 1.0) - 0.24 * (q.x - 14.0), q.x - 37.0));
    st(c, a, body);
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? 1.0 : 0.7;
      vec2 e = q - vec2(3.0 + 7.0 * float(i), -3.0);
      e.y *= 1.0 / (0.25 + 0.75 * abs(flap * 0.6 + 0.55)) * (flap * 0.6 + 0.55 < 0.0 ? -1.0 : 1.0) / s;
      float wing = max(e.y, max(-e.y - 34.0, abs(e.x - 0.22 * e.y - 2.0) - 9.0 * sqrt(clamp(1.0 + e.y / 35.0, 0.0, 1.0))));
      float quill = abs(fract((e.x - 0.5 * e.y) / 4.2) - 0.5) * 4.2;
      st(c, mix(i == 0 ? b : a, w, 0.6 * smoothstep(0.7, 0.2, quill)), wing);
    }
    st(c, w, length(q - vec2(-18.5, -4.0)) - 1.3);
    st(c, b, max(abs(q.y + 2.0) - 0.26 * (q.x + 28.5), max(-28.5 - q.x, q.x + 21.0)));
  } else if (kind < 3.5) {
    // A flower, all petals.
    float an = atan(p.y, p.x);
    float l = length(p) * (1.0 + 0.03 * sin(t * 0.9));
    c = mix(w, a, 0.2 + 0.3 * step(0.5, fract(l / 5.2)));
    for (int i = 0; i < 2; i++) {
      float f = float(i);
      float g = (an + 0.05 * t * (1.0 - 2.0 * f)) / TAU * 8.0 + 0.5 * f;
      float m = (fract(g) - 0.5) / 8.0 * TAU * l;
      float petal = abs(m) - (9.0 - 2.0 * f) * sqrt(clamp(1.0 - pow((l - 21.0 + 5.0 * f) / (16.0 - 3.0 * f), 2.0), 0.0, 1.0));
      st(c, i == 0 ? b : mix(b, w, 0.5), petal);
      st(c, w, max(abs(m) - 0.5, petal + 1.5));
    }
    st(c, a, l - 8.0);
    st(c, w, length(fract(turn(p, 0.4) / 3.6) - 0.5) * 3.6 - 0.9 + max(l - 6.5, 0.0));
  } else if (kind < 4.5) {
    // The world, turning.
    float l = length(p);
    float z = sqrt(max(1.0 - l * l / 961.0, 0.0));
    c = mix(w, b, 0.22 + 0.4 * fine);
    if (l < 31.5) {
      float lat = p.y / 31.0;
      float lon = atan(p.x / 31.0, z) + 0.22 * t;
      float land = fbm3(vec2(cos(lon), sin(lon)) * 1.4 * sqrt(max(1.0 - lat * lat, 0.0)) + vec2(3.0, lat * 1.9 + 5.0));
      vec3 e = mix(mix(a, w, 0.55), a, smoothstep(0.0, 1.0, 1.0 - z));
      e = mix(e, b, smoothstep(0.49, 0.51, land));
      float g1 = abs(fract(lon / TAU * 12.0) - 0.5) / 12.0 * TAU * 31.0 * z;
      e = mix(e, w, 0.55 * smoothstep(0.9, 0.3, g1) + 0.55 * smoothstep(0.8, 0.3, abs(fract(lat * 3.0) - 0.5) * 10.0));
      c = mix(c, e, smoothstep(0.6, -0.6, l - 30.5));
    }
    st(c, a, abs(l - 31.0) - 0.8);
    float o = length(vec2(p.x * 0.72 + p.y * 0.3, (p.y - 0.4 * p.x) * 3.0)) - 40.0;
    st(c, a, max(abs(o) - 1.0, l < 31.0 && p.y - 0.4 * p.x < 0.0 ? 9.0 : -9.0));
    float an = t * 0.7;
    vec2 m = 40.0 * vec2(cos(an), sin(an) / 3.0);
    vec2 pos = vec2(m.x / 0.84 - 0.3 / 0.84 * m.y, 0.0);
    pos.y = m.y + 0.4 * pos.x;
    if (sin(an) > -0.1 || length(pos) > 33.0) st(c, b, length(p - pos) - 3.0);
  } else if (kind < 5.5) {
    // An airplane over somebody's fields.
    for (int i = 0; i < 2; i++) {
      float f = float(i);
      float x = p.x + t * (5.0 + 6.0 * f);
      float y = p.y - 14.0 - 11.0 * f - 5.0 * sin(x * 0.05 + 2.0 * f);
      st(c, mix(i == 0 ? mix(a, w, 0.35) : a, w, 0.5 * smoothstep(0.7, 0.3, abs(fract((x + 1.4 * y) / 4.4) - 0.5) * 4.4)), -y);
    }
    vec2 q = turn(p - vec2(0.0, -10.0 + 2.0 * sin(t * 0.8)), -0.1 + 0.05 * sin(t * 0.8 + 1.0));
    float plane = min(length(q / vec2(5.4, 1.0)) - 6.0, max(abs(q.x - 27.0 - 0.5 * q.y) - 4.0, max(q.y, -q.y - 13.0)));
    st(c, b, plane);
    st(c, w, max(abs(q.y - 0.5) - 1.0, abs(q.x) - 24.0));
    float wing = max(abs(q.x + 4.0 - 0.7 * (q.y - 2.0)) - 7.0, max(1.5 - q.y, q.y - 18.0));
    st(c, a, wing);
    st(c, a, length((q - vec2(-33.0, 0.0)) / vec2(0.12, 1.0)) - 9.0 * abs(sin(t * 9.0)) - 2.0);
  } else if (kind < 6.5) {
    // A lyre, for the postal union of the muses; its strings have just been touched.
    float an = atan(p.x, -p.y);
    c = mix(w, a, 0.18 + 0.32 * step(0.5, fract(an / TAU * 24.0)));
    st(c, w, length(p) - 34.0);
    st(c, a, abs(length(p) - 33.0) - 0.7);
    vec2 q = vec2(abs(p.x), p.y);
    float horn = abs(length(q - vec2(6.0, 8.0)) - 15.0) - 3.0 + (q.y < -2.0 ? 9.0 : 0.0);
    horn = min(horn, abs(length(q - vec2(27.0, -11.0)) - 11.0) - 2.4 + (q.x > 27.0 || q.y > 2.0 ? 9.0 : 0.0));
    horn = min(horn, abs(length(q - vec2(11.0, -21.0)) - 6.6) - 2.0 + (q.y > -18.0 ? 9.0 : 0.0));
    st(c, b, horn);
    st(c, b, max(abs(p.y + 16.0) - 1.8, q.x - 19.0));
    st(c, b, length((p - vec2(0.0, 23.0)) / vec2(1.7, 1.0)) - 6.0);
    for (int i = 0; i < 5; i++) {
      float f = float(i) - 2.0;
      float x = p.x - 4.4 * f - 0.9 * sin(p.y * 0.1 + 2.0) * sin(t * (17.0 + 3.0 * f)) * (0.4 + 0.6 * sin(t * 0.9 + f));
      st(c, a, max(abs(x) - 0.55, abs(p.y - 2.0) - 18.0));
    }
  } else if (kind < 7.5) {
    // A fish that is mostly a drawing of a fish.
    for (int i = 0; i < 4; i++) st(c, w, abs(p.y + 27.0 - 17.0 * float(i) - 2.2 * sin(p.x * 0.12 - t * 1.3 + float(i) * 1.7)) - 0.8);
    float s = p.x / 40.0;
    vec2 q = vec2(p.x, p.y - 3.6 * sin(t * 2.4 - 2.4 * s) * smoothstep(-0.8, 1.2, s));
    float body = abs(q.y) - 15.5 * sqrt(max(1.0 - pow(abs(q.x + 7.0) / 29.0, 2.0), 0.0)) * (1.0 - 0.006 * (q.x + 7.0));
    body = max(body, abs(q.x + 7.0) - 28.0);
    float tail = max(abs(q.y) - 2.0 - 0.72 * (q.x - 17.0), max(17.0 - q.x, q.x - 36.0 - 0.4 * abs(q.y)));
    st(c, a, tail);
    st(c, w, max(abs(fract(atan(q.y, q.x - 6.0) * 9.0) - 0.5) - 0.12, tail + 1.6) * 3.0);
    st(c, a, max(-q.y - 23.0 + 0.03 * (q.x + 4.0) * (q.x + 4.0), q.y + 8.0));
    vec2 g = vec2(q.x / 6.4 + 0.5 * mod(floor(q.y / 4.6), 2.0), q.y / 4.6);
    float scale = length((fract(g) - vec2(0.1, 0.5)) * vec2(1.0, 0.8));
    st(c, q.x < -20.0 ? b : mix(b, w, 0.75 * smoothstep(0.16, 0.06, abs(scale - 0.46))), body);
    st(c, a, max(abs(length(q - vec2(-40.0, 0.0)) - 20.0) - 0.8, body));
    st(c, w, length(q - vec2(-26.5, -3.0)) - 3.2);
    st(c, a, length(q - vec2(-27.0, -3.0)) - 1.6);
  } else {
    // A lighthouse, and its light.
    vec2 l = p - vec2(16.0, -22.0);
    float an = atan(l.y, l.x);
    float beam = cos(an - 3.3 + 0.24 * sin(t * 0.8));
    c = mix(c, mix(b, w, 0.35), smoothstep(0.972, 0.984, beam));
    st(c, mix(a, w, 0.3 * fine), 20.0 - p.y - 7.0 * exp(-pow((p.x - 18.0) / 22.0, 2.0)));
    float tower = max(abs(p.x - 16.0) - 6.0 - 0.09 * (p.y + 18.0), max(-p.y - 17.0, p.y - 18.0));
    st(c, w, tower);
    st(c, b, max(tower + 0.6, abs(fract(p.y / 13.0) - 0.5) * 13.0 - 3.3));
    st(c, a, max(abs(p.x - 16.0) - 7.6, abs(p.y + 17.0) - 1.1));
    st(c, b, max(abs(p.x - 16.0) - 3.6, abs(p.y + 22.0) - 4.0));
    st(c, a, max(abs(p.x - 16.0) - 5.4 + 0.8 * (-p.y - 26.0), max(p.y + 26.0, -p.y - 33.0)));
    for (int i = 0; i < 2; i++) {
      float y = p.y - 28.0 - 6.0 * float(i) - 1.6 * abs(sin(p.x * 0.14 + (float(i) - 0.5) * t));
      st(c, w, abs(y) - 0.6);
    }
  }
  return c;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.4 * g_pan + vec2(3.0, 20.0);
  // The page: laid paper, ruled in faint squares for whoever writes it up.
  vec3 col = u_c0 * (0.985 + 0.02 * noise(q * vec2(0.6, 0.05)) - 0.012 * step(0.5, fract(q.y / 3.0)));
  vec2 g = abs(fract(q / 10.0) - 0.5) * 10.0;
  col = mix(col, mix(u_c2, u_c0, 0.6), 0.35 * smoothstep(4.4, 5.0, max(g.x, g.y)));
  const vec2 SIZE = vec2(152.0, 114.0);
  vec2 z = q / SIZE;
  z.x += 0.38 * mod(floor(z.y), 2.0) + 0.1;
  vec2 c = floor(z);
  vec2 h = hash22(c + floor(u_seed));
  vec2 d = (fract(z) - 0.5) * SIZE;
  float lift = 0.5 + 0.5 * sin(t * 0.5 + 1.7 * c.x + 2.3 * c.y);
  d = turn(d - 5.0 * (h - 0.5), 0.09 * (h.x - 0.5) + 0.012 * sin(t * 0.7 + 6.0 * h.y));
  // The mount it stands in: a thin double rule.
  vec2 m = abs((fract(z) - 0.5) * SIZE) - vec2(72.0, 53.0);
  float rule = abs(max(m.x, m.y));
  col = mix(col, mix(u_c2, vec3(0.5), 0.5), 0.5 * smoothstep(0.9, 0.3, rule));
  // Torn along the holes.
  vec2 half_ = vec2(65.0, 47.0);
  vec2 k = abs(d) - half_;
  vec2 hole = (fract(d / 6.5 + 0.5) - 0.5) * 6.5;
  float box = max(k.x, k.y);
  float teeth = k.x > k.y ? length(vec2(k.x, hole.y)) : length(vec2(k.y, hole.x));
  float edge = max(box, 2.1 - teeth);
  vec2 k2 = abs(d - vec2(2.0, 3.0) * (0.6 + 1.2 * lift)) - half_;
  col *= 1.0 - (0.26 - 0.1 * lift) * smoothstep(3.0 + 4.0 * lift, -2.0, max(k2.x, k2.y));
  if (edge < 1.0) {
    float kind = floor(mod(c.x * 3.0 + c.y * 4.0 + floor(u_seed), 9.0));
    float tint = floor(h.y * 5.0);
    vec3 a = tint < 0.5 ? u_c2 : tint < 1.5 ? u_c3 : tint < 2.5 ? u_c5 : tint < 3.5 ? u_c1 : mix(u_c2, vec3(0.4, 0.4, 0.45), 0.6);
    vec3 b = tint < 0.5 ? u_c1 : tint < 1.5 ? u_c4 : tint < 2.5 ? u_c4 : tint < 3.5 ? u_c2 : u_c1;
    vec3 paper = vec3(1.0, 0.985, 0.95);
    vec3 look = paper;
    vec2 in_ = abs(d) - vec2(57.0, 39.0);
    float pic = max(in_.x, in_.y);
    if (pic < 1.0) look = mix(look, scene(d, kind, a, b, paper, t + 40.0 * h.x), smoothstep(0.5, -0.5, pic));
    look = mix(look, a, 0.9 * smoothstep(0.9, 0.4, abs(pic - 0.6)));
    // What it cost, in Roman figures, on a plate in the corner.
    vec2 e = d - vec2(-43.0, 29.0);
    float plate = max(abs(e.x) - 12.0, abs(e.y) - 8.0);
    st(look, paper, plate);
    st(look, a, abs(plate + 1.4) - 0.5);
    float v = floor(h.x * 4.0);
    float ex = v < 0.5 ? abs(abs(e.x) - 0.55 * abs(e.y)) - 1.0 : v < 1.5 ? abs(abs(e.x) - 0.36 * (4.5 - e.y)) - 1.0 : v < 2.5 ? abs(abs(e.x) - 2.6) - 0.9 : min(abs(abs(e.x + 3.6) - 0.55 * abs(e.y)), abs(e.x - 5.0)) - 1.0;
    st(look, b, max(ex, abs(e.y) - 4.6));
    // The paper has a grain, and a bend where it lifts.
    look *= 0.985 + 0.03 * lift * sin(d.x * 0.05 + 1.0) - 0.02 * noise(d * 0.7);
    col = mix(col, min(look, 1.0), smoothstep(0.5, -0.5, edge));
  }
  // Postmarks: over some of them, always; and one for each new song, struck hard.
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    vec2 w = i == 0 ? vec2(456.0, 342.0) : vec2(312.0, 228.0);
    vec2 s = i == 0 ? q + vec2(70.0, 40.0) : q + vec2(-130.0, -60.0);
    vec2 n = floor(s / w);
    vec2 o = hash22(n + 13.0 + 5.0 * f);
    if (i == 1 && o.x > 0.55) continue;
    vec2 e = turn(s - (n + 0.35 + 0.3 * o) * w, 0.5 * (o.x - 0.5));
    float hit = i == 0 ? 1.0 + 0.5 * u_move.w * u_move.w : 1.0;
    e /= hit;
    float l = length(e);
    float ring = min(abs(l - 27.0) - 1.1, abs(l - 17.5) - 0.7);
    float an = atan(e.x, -e.y) / TAU * 30.0;
    float text_ = max(abs(l - 22.3) - 2.6, abs(fract(an) - 0.5) - 0.32);
    text_ = max(text_, 0.36 - hash1(floor(an) + 30.0 * floor((l - 19.7) / 1.8) + 7.0 * f) + step(0.86, abs(e.y) / 22.0) * 9.0);
    ring = min(ring, text_);
    for (int j = 0; j < 2; j++) ring = min(ring, max(abs(e.y - 5.0 + 10.0 * float(j)) - 1.4, max(abs(e.x) - 11.0, 0.3 - hash1(floor(e.x / 2.4) + 9.0 * float(j) + 3.0))));
    float wave = abs(fract((e.y - 3.2 * sin(e.x * 0.13)) / 9.0) - 0.5) * 9.0 - 1.0;
    ring = min(ring, max(wave, max(abs(e.y) - 22.0, max(30.0 - e.x, e.x - 118.0))));
    float ink = smoothstep(0.7, -0.4, ring) * (0.5 + 0.5 * smoothstep(0.3, 0.6, noise(q * 0.35 + 9.0 * f)));
    col = mix(col, mix(vec3(0.32, 0.34, 0.42), u_c1 * 0.7, f), (0.62 + 0.3 * u_move.w) * ink);
  }
  return mix(col, u_c0, 0.55 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
