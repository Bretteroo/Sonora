// Night Cab: the back seat, late, in the rain: shopfronts, neon, lampposts, and people under umbrellas going
// by the window, all of it running in the wet road; and the rain running down the glass, blown back by the
// speed, with the whole street again in every drop, upside down.
export default { fine: true, source: `
const float KERB = 322.0;
float ncBox(vec2 p, vec2 h, float soft) { vec2 d = abs(p) - h; return smoothstep(soft, -soft, max(d.x, d.y)); }
vec3 ncHue(float h) { return h < 0.3 ? u_c3 : h < 0.55 ? u_c4 : h < 0.72 ? u_c5 : h < 0.88 ? u_c2 : vec3(1.0, 0.12, 0.1); }
// The street, out of focus by so many points; and in lit, what in it is bright enough to dazzle.
vec3 street(vec2 p, float t, float soft, out vec3 lit) {
  lit = vec3(0.0);
  bool wet = p.y > KERB;
  float down = max(p.y - KERB, 0.0);
  vec2 q = p;
  if (wet) { q.y = KERB - down * 1.5; soft += 0.16 * down; }
  // Buildings, far back, with a window lit here and there.
  float x = q.x + 15.0 * t;
  float b = floor(x / 158.0);
  float top = 26.0 + 118.0 * hash1(b + 3.0);
  float wall = smoothstep(-4.0, 4.0, q.y - top);
  vec3 col = mix(u_c0 + u_c1 * 0.24 * smoothstep(-40.0, 260.0, q.y), u_c1 * (0.1 + 0.1 * hash1(b + 9.0)), wall);
  vec2 g = vec2(x / 14.0, q.y / 19.0);
  vec2 c = floor(g);
  float on = step(0.7, hash2(c + 5.0)) * wall * step(q.y, 205.0);
  col += mix(u_c2, vec3(1.0, 0.9, 0.75), 0.4 * hash2(c + 9.0)) * 0.085 * on * ncBox((fract(g) - 0.5) * vec2(14.0, 19.0), vec2(3.4, 5.4), 0.45 * soft);
  // The shops: each with its window lit, its things in it, a sign over it, and some with one hung out.
  x = q.x + 74.0 * t;
  float n = floor(x / 206.0);
  float at = x - (n + 0.5) * 206.0;
  vec2 h = hash22(vec2(n, 5.0));
  vec2 k = hash22(vec2(n, 21.0));
  vec3 warm = h.x < 0.55 ? mix(u_c2, vec3(1.0, 0.72, 0.36), 0.4) : h.x < 0.78 ? mix(u_c4, vec3(0.7, 0.92, 1.0), 0.3) : mix(u_c3, vec3(1.0, 0.7, 0.75), 0.25);
  vec3 sign_ = ncHue(k.x);
  float wide = 66.0 + 16.0 * h.y;
  vec2 e = vec2(at, q.y - 268.0);
  float pane = ncBox(e, vec2(wide, 47.0), soft);
  float bars = smoothstep(0.6 * soft + 2.2, 0.6 * soft, abs(fract(at / 44.0 + 0.5) - 0.5) * 44.0);
  float goods = smoothstep(0.35, 0.75, noise(vec2(at * 0.055 + 9.0 * n, 3.0)) - (e.y + 6.0) * -0.017) * 0.7;
  float glow = pane * (1.0 - 0.7 * bars) * (1.0 - goods) * (0.62 + 0.38 * smoothstep(50.0, -50.0, e.y)) * step(0.12, h.y);
  col = mix(col, u_c1 * 0.1, 0.85 * smoothstep(196.0, 204.0, q.y));
  col += warm * 0.13 * glow;
  lit += warm * 0.13 * glow;
  // The sign: a tube of light bent round a board.
  vec2 s = vec2(at - 10.0 * (k.y - 0.5), q.y - 207.0);
  vec2 sd = abs(s) - vec2(26.0 + 30.0 * h.y, 6.0);
  float tube = abs(length(max(sd, 0.0)) + min(max(sd.x, sd.y), 0.0) - 3.0);
  float word = ncBox(s, vec2(18.0 + 28.0 * h.y, 2.2), 0.4 * soft + 0.6) * step(0.3, fract(s.x / 8.7 + k.x));
  float neon = exp(-tube * tube / (0.55 * soft * soft + 1.0));
  col += sign_ * (0.1 * neon + 0.05 * exp(-tube / 14.0) + 0.09 * word);
  lit += sign_ * (0.3 * neon + 0.22 * word);
  if (k.y > 0.42) {
    vec3 hung = ncHue(fract(k.x + 0.4));
    vec2 v = vec2(at - wide - 17.0, q.y - 138.0);
    vec2 vd = abs(v) - vec2(5.0, 40.0);
    float vt = abs(length(max(vd, 0.0)) + min(max(vd.x, vd.y), 0.0) - 3.0);
    float vn = exp(-vt * vt / (0.55 * soft * soft + 1.0));
    float marks = ncBox(vec2(v.x, (fract(v.y / 15.0) - 0.5) * 15.0), vec2(3.4, 3.8), 0.4 * soft + 0.6) * step(abs(v.y), 38.0);
    col += hung * (0.1 * vn + 0.045 * exp(-vt / 15.0) + 0.09 * marks);
    lit += hung * (0.28 * vn + 0.24 * marks);
  }
  // Somebody walking home, and somebody waiting; dark against the glass, under an umbrella.
  float w = q.x + 74.0 * t + 11.0 * t;
  float m = floor(w / 118.0);
  vec2 o = hash22(vec2(m, 33.0));
  if (o.x > 0.36) {
    vec2 f = vec2(w - (m + 0.3 + 0.4 * o.y) * 118.0, q.y - KERB + 1.6 * abs(sin(3.6 * t + 9.0 * o.x)));
    float man = max(ncBox(f - vec2(0.0, -21.5), vec2(6.4 + 0.06 * f.y, 22.0), 0.45 * soft), smoothstep(5.0 + 0.45 * soft, 5.0 - 0.45 * soft, length(f - vec2(0.0, -45.5))));
    float dome = max(length((f - vec2(1.0, -46.0)) / vec2(1.2, 0.95)) - 17.0, f.y + 48.5);
    man = max(man, smoothstep(0.5 * soft, -0.5 * soft, dome));
    col = mix(col, u_c0 * 0.6 + ncHue(o.y) * 0.012 * smoothstep(-52.0, -66.0, f.y), 0.94 * man);
    lit *= 1.0 - 0.95 * man;
  }
  // Lampposts, near, and quick.
  w = q.x + 132.0 * t;
  m = floor(w / 384.0);
  vec2 l = vec2(w - (m + 0.5) * 384.0, q.y);
  float post = ncBox(l - vec2(0.0, 210.0), vec2(1.9, 130.0), 0.4 * soft + 0.5);
  col = mix(col, u_c0 * 0.7, 0.9 * post);
  lit *= 1.0 - 0.9 * post;
  float lamp = length((l - vec2(13.0, 84.0)) / vec2(1.5, 1.0));
  col += u_c2 * (0.05 * exp(-lamp / 30.0) + 0.14 * smoothstep(6.0 + soft, 6.0 - 0.6 * soft, lamp));
  lit += mix(u_c2, vec3(1.0), 0.5) * 0.42 * smoothstep(6.0 + 0.8 * soft, 5.0 - 0.6 * soft, lamp);
  // The road: everything over again in it, long and broken; and a car or two, their lights lying toward us.
  if (wet) {
    float run = 0.35 + 0.9 * noise(vec2((p.x + 74.0 * t) * 0.11, down * 0.034)) * (0.55 + 0.45 * noise(vec2((p.x + 74.0 * t) * 0.021, down * 0.2 - 2.0 * t)));
    float far_ = exp(-down / 78.0);
    col = mix(u_c0 * 1.2, col, 0.72 * run * far_);
    lit *= 0.62 * run * far_;
  }
  w = p.x + 21.0 * t + 24.0 * sin(0.17 * t);
  m = floor(w / 470.0);
  vec2 r = vec2(w - (m + 0.5) * 470.0, p.y - 352.0);
  float car = max(ncBox(r, vec2(74.0, 13.0), 0.6 * soft), ncBox(r - vec2(-4.0, -17.0), vec2(40.0 + 0.5 * r.y, 11.0), 0.6 * soft));
  col = mix(col, u_c1 * 0.1, 0.96 * car);
  lit *= 1.0 - car;
  col += u_c4 * 0.018 * ncBox(r - vec2(-4.0, -17.0), vec2(34.0, 7.0), 0.6 * soft);
  float tail = length((r - vec2(-73.0, -2.0)) / vec2(0.7, 1.0));
  vec3 red = vec3(1.0, 0.07, 0.05);
  col += red * (0.18 * smoothstep(5.0 + soft, 4.0 - 0.5 * soft, tail) + 0.055 * exp(-tail / 20.0));
  lit += red * 0.5 * smoothstep(5.0 + 0.8 * soft, 4.0 - 0.5 * soft, tail);
  float lying = exp(-pow((r.x + 73.0) / (6.0 + 0.07 * max(r.y, 0.0)), 2.0)) * step(4.0, r.y) * exp(-r.y / 46.0);
  col += red * 0.13 * lying * (0.5 + 0.8 * noise(vec2(r.x * 0.3, r.y * 0.16 - 3.0 * t)));
  return col;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  vec2 back = p + 0.3 * g_pan;
  // The rain on the glass. All of it runs: in slanting lanes, down and back, by fits and starts but never
  // stopping, each drop drawing a thread of water after it.
  vec2 n = vec2(0.0);
  float in_ = 0.0;
  float size = 1.0;
  float thread = 0.0;
  vec2 bend = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    float lane = 12.0 + 8.0 * f + 3.0 * f * f;
    float u = p.x + (0.3 + 0.03 * f) * p.y + 3.5 * sin(p.y * 0.031 + 2.0 * f) + 1.6 * sin(p.y * 0.083 + f);
    float c = floor(u / lane);
    vec2 h = hash22(vec2(c, 7.0 + 11.0 * f + floor(u_seed)));
    float gap = 120.0 + 190.0 * h.y + 40.0 * f;
    float pace = (62.0 + 78.0 * h.x) * (0.75 + 0.3 * f);
    float fall = pace * (t + (0.46 / (0.8 + h.x)) * sin(t * (0.8 + h.x) + 20.0 * h.y));
    float g = (p.y - fall) / gap + 9.0 * h.x;
    float j = floor(g);
    vec2 k = hash22(vec2(c + 31.0 * f, j));
    if (k.x < 0.16) continue;
    float R = (1.5 + 1.35 * f) * (0.75 + 0.55 * k.y);
    vec2 d = vec2(u - (c + 0.5 + 0.44 * (k.y - 0.5)) * lane, (g - j - 0.72) * gap);
    // Long, and narrower above than below.
    float r = length(vec2(d.x * (1.0 + 0.34 * clamp(-d.y / R, 0.0, 1.6)), d.y * (d.y < 0.0 ? 0.55 : 0.85)));
    float o = smoothstep(R + 0.3, R - 0.8, r);
    if (o > in_) { in_ = o; n = vec2(d.x, d.y * 0.7) / R; size = R; }
    float above = -d.y;
    if (above > 0.0) {
      float long_ = 0.68 * gap;
      float w = 0.62 * R * (1.0 - above / long_) * (0.8 + 0.3 * sin(above * 0.23 + 9.0 * k.x));
      float line = smoothstep(w + 0.7, w - 0.7, abs(d.x)) * step(above, long_);
      thread = max(thread, line * (0.35 + 0.16 * f));
      bend += line * vec2(d.x / max(w, 0.6), 0.0) * (2.0 + 2.0 * f);
    }
  }
  vec3 lit;
  vec3 col = street(back + 2.6 * bend, t, mix(5.2, 3.0, thread), lit);
  // Spray, too fine to see as drops, sliding too, that takes the light and spreads it.
  vec2 z = vec2(p.x + 0.3 * p.y, p.y - 21.0 * t) / 5.0;
  float fine_ = smoothstep(0.32, 0.1, distance(fract(z), 0.25 + 0.5 * hash22(floor(z)))) * step(0.45, hash2(floor(z) + 9.0));
  lit *= 0.92 + 0.5 * fine_ + 0.5 * thread;
  col = mix(col, col * 1.1 + u_c1 * 0.05, 0.4 * fine_);
  if (in_ > 0.0) {
    // A drop is a lens: the street in it, small and the wrong way up, dark at the brim, with a glint.
    float l = min(length(n), 1.0);
    vec3 hot;
    vec3 seen = street(vec2(back.x - n.x * (60.0 + 11.0 * size), 236.0 - n.y * 150.0), t, 3.4, hot) * 1.5;
    seen *= 1.0 - 0.6 * smoothstep(0.6, 1.0, l);
    col = mix(col, seen + u_c1 * 0.03, in_);
    lit = mix(lit, hot * 1.15 * (1.0 - 0.6 * smoothstep(0.7, 1.0, l)), in_);
    lit += (0.6 * vec3(0.9, 0.95, 1.0)) * in_ * smoothstep(0.34, 0.1, length(n - vec2(-0.3, -0.42))) * smoothstep(1.4, 3.4, size);
    lit += u_c3 * 0.1 * in_ * smoothstep(0.55, 0.95, l) * smoothstep(0.1, 0.9, n.y);
  }
  // The foot of the window, dark, and one light from the dash lying along it.
  float frame = smoothstep(428.0, 436.0, p.y + 9.0 * sin(p.x * 0.004 + 1.0));
  col = mix(col, u_c0 * 0.7 + u_c3 * 0.014 * exp(-abs(p.y - 434.0) / 3.0), frame);
  float hush = 1.0 - 0.6 * smoothstep(330.0, 460.0, p.x) * (1.0 - u_page.x);
  spark = lit * (1.0 - frame) * hush;
  return col * (1.0 + 0.3 * u_move.w) * mix(1.0, hush, 0.6);
}
` }
