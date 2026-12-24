// Nixie: old number tubes on a dark bench, with every figure from nought to nine stacked in each of
// them in wire, and only one alight: they tell the time, by the same hours as the screen's own clock,
// and stand clear of the cover, wherever it is, so that the whole of it can be read.
export default { fine: true, source: `
float nxSeg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a; vec2 d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
// Half of an oval, the half that m points to; past where it ends, how far it is to the nearer end.
float nxBow(vec2 p, vec2 c, vec2 r, vec2 m) {
  m = normalize(m);
  vec2 q = (p - c) / r;
  if (dot(q, m) > 0.0) return abs(length(q) - 1.0) * min(r.x, r.y);
  vec2 e = r * vec2(-m.y, m.x);
  return min(length(p - c - e), length(p - c + e));
}
// A figure, ten high, bent out of one wire.
float wire(vec2 p, float n) {
  if (n > 8.5) { p = -p; n = 6.0; }
  if (n < 0.5) return abs(length(p / vec2(3.0, 5.0)) - 1.0) * 3.0;
  if (n < 1.5) return nxSeg(p, vec2(0.0, -5.0), vec2(0.0, 5.0));
  if (n < 2.5) return min(min(nxBow(p, vec2(0.0, -2.1), vec2(2.8, 2.9), vec2(0.3, -1.0)), nxSeg(p, vec2(2.5, -0.9), vec2(-2.8, 5.0))), nxSeg(p, vec2(-2.8, 5.0), vec2(3.0, 5.0)));
  if (n < 3.5) return min(min(nxSeg(p, vec2(-2.6, -5.0), vec2(2.6, -5.0)), nxSeg(p, vec2(2.6, -5.0), vec2(0.0, -1.1))), nxBow(p, vec2(0.0, 1.9), vec2(2.9, 3.1), vec2(1.0, 0.25)));
  if (n < 4.5) return min(min(nxSeg(p, vec2(1.3, -5.0), vec2(-3.0, 2.1)), nxSeg(p, vec2(-3.0, 2.1), vec2(3.1, 2.1))), nxSeg(p, vec2(1.5, -5.0), vec2(1.5, 5.0)));
  if (n < 5.5) return min(min(nxSeg(p, vec2(-1.9, -5.0), vec2(2.6, -5.0)), nxSeg(p, vec2(-1.9, -5.0), vec2(-2.3, -0.6))), nxBow(p, vec2(-0.2, 1.9), vec2(3.0, 3.1), vec2(1.0, 0.1)));
  if (n < 6.5) return min(abs(length((p - vec2(0.0, 2.0)) / vec2(2.9, 3.0)) - 1.0) * 2.9, min(nxSeg(p, vec2(1.8, -5.0), vec2(-0.9, -2.9)), min(nxSeg(p, vec2(-0.9, -2.9), vec2(-2.4, -0.4)), nxSeg(p, vec2(-2.4, -0.4), vec2(-2.9, 2.0)))));
  if (n < 7.5) return min(nxSeg(p, vec2(-2.8, -5.0), vec2(2.9, -5.0)), nxSeg(p, vec2(2.9, -5.0), vec2(-0.8, 5.0)));
  return min(abs(length((p + vec2(0.0, 2.6)) / vec2(2.4, 2.4)) - 1.0) * 2.4, abs(length((p - vec2(0.0, 2.3)) / vec2(2.9, 2.7)) - 1.0) * 2.7);
}
// Figure i of the time, m minutes into the day: the hour's two, and then the minute's two.
float figure(float m, float i) {
  m = mod(m, 1440.0);
  float h = floor(m / 60.0);
  float v = i > 1.5 ? m - 60.0 * h : u_hours.y > 0.5 ? mod(h + 11.0, 12.0) + 1.0 : h;
  return mod(i, 2.0) < 0.5 ? floor(v / 10.0) : mod(v, 10.0);
}
// How many tubes that takes: on a twelve-hour clock, three until ten.
float tubes(float m) { return u_hours.y > 0.5 && figure(m, 0.0) < 0.5 ? 3.0 : 4.0; }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.12 * g_pan;
  const float DESK = 358.0;
  float minute = floor(u_hours.x / 60.0);
  float sec = u_hours.x - 60.0 * minute;
  // Where they stand: from the right of the cover, if there is one, as large as there is room for;
  // beside the song's own words, small enough to stand under them.
  float cover = max(u_art.w * (u_art.x + u_art.z + 24.0 - 12.0 * u_page.x), u_ring.w * (u_ring.x + u_ring.z + 12.0));
  float from_ = max(26.0, cover);
  float many = mix(tubes(minute - 1.0), tubes(minute), smoothstep(0.0, 1.4, sec));
  float first = 25.0 + 186.0 * (4.0 - many);              // the bank is laid out for four, at full size
  // With no cover, there are words down the left side: they stand a little lower, and dimmer, for
  // those. And on the page that is the screen's own clock they are out: one clock is enough.
  float bare = 1.0 - max(u_art.w, u_ring.w);
  float lamps = 1.0 - bare * (1.0 - u_page.x) * (1.0 - u_page.y);
  float k = min(min(mix(1.0, 0.56, u_art.w * (1.0 - u_page.x)), 1.0 - 0.2 * bare), (790.0 - from_) / (751.0 - first));
  float fine_ = 0.8 / k;
  // The bench, black and polished: all of it is there again below, upside down.
  float below = step(DESK, q.y);
  vec2 s = below > 0.5 ? vec2(q.x, 2.0 * DESK - q.y) : q;
  s = vec2(first + (s.x - from_) / k, DESK + (s.y - DESK) / k);
  float keep = below > 0.5 ? 0.34 * exp(-(q.y - DESK) / 46.0) : 1.0;
  vec3 col = u_c0;
  vec3 glowAll = vec3(0.0);
  vec3 lit = vec3(0.0);
  vec3 body = vec3(0.0);
  float cover_ = 0.0;
  for (int i = 0; i < 4; i++) {
    float n = float(i);
    // (the first of the four is only there when it has something to say)
    float here = i == 0 ? smoothstep(3.0, 4.0, many) : 1.0;
    if (here <= 0.0) continue;
    vec2 e = s - vec2(92.0 + 186.0 * n + 34.0 * step(1.5, n), 206.0);
    float says = figure(minute, n);
    float was = figure(minute - 1.0, n);
    // The next figure takes a moment to light, and the last to go out.
    float over = smoothstep(0.0, 0.45, sec);
    float hum = here * lamps * (0.96 + 0.04 * sin(t * 47.0 + n) * sin(t * 13.0 + 2.0 * n) + 0.35 * u_move.w);
    glowAll += u_c1 * 0.09 * exp(-length(e * vec2(1.0, 0.72)) / 92.0) * hum;
    if (abs(e.x) > 84.0) continue;
    // The glass: a tall round-shouldered jar with a pip on top.
    float jar = e.y < -86.0 ? length(vec2(e.x, (e.y + 86.0) * 0.92)) - 62.0 : abs(e.x) - 62.0;
    jar = max(jar, e.y - 120.0);
    float pip = max(abs(e.x) - 5.0 + 0.24 * (-e.y - 150.0), max(-e.y - 169.0, e.y + 146.0));
    float glass = min(jar, pip);
    float base = max(abs(e.x) - 67.0 + 4.0 * smoothstep(128.0, 122.0, e.y), abs(e.y - 136.0) - 16.0);
    float in_ = here * smoothstep(fine_, -fine_, glass);
    // Within: a frame, a plate behind, rods, and the stack of ten, each a little behind the next.
    vec3 inside = vec3(0.004, 0.003, 0.003);
    float plate = max(abs(e.x) - 47.0, abs(e.y + 4.0) - 88.0);
    inside += u_c4 * 0.012 * smoothstep(0.8, -0.8, plate);
    float rim = abs(plate) - 1.4;
    inside += u_c4 * 0.05 * smoothstep(0.8, -0.8, rim);
    for (int j = 0; j < 2; j++) {
      float rod = abs(e.x - (j == 0 ? -41.0 : 41.0)) - 1.7;
      inside += u_c4 * 0.05 * smoothstep(0.8, -0.8, max(rod, abs(e.y) - 116.0)) * (0.5 + 0.5 * exp(-rod * rod));
    }
    vec3 fire = vec3(0.0);
    const float BIG = 14.2;
    for (int j = 0; j < 10; j++) {
      float m = float(j);
      vec2 u = (e - vec2(0.52, 0.3) * (m - 4.5)) / BIG;
      float l = wire(u, m) * BIG;
      float dark = smoothstep(2.4, 1.2, l);
      inside = mix(inside, u_c4 * 0.022, 0.62 * dark);
      float on = (abs(m - says) < 0.5 ? over : 0.0) + (abs(m - was) < 0.5 ? 1.0 - over : 0.0);
      // (no nought in front of a twelve-hour clock's hour, not even on its way out)
      if (i == 0 && u_hours.y > 0.5 && m < 0.5) on = 0.0;
      if (on <= 0.0) continue;
      fire += on * (u_c2 * 0.95 * smoothstep(2.7, 1.0, l) + u_c1 * (0.62 * exp(-l / 4.2) + 0.13 * exp(-l / 19.0)) + vec3(1.0, 0.85, 0.6) * 0.35 * smoothstep(1.3, 0.2, l));
    }
    // The net before it all, so fine it is only a grain on the light.
    vec2 h = e / vec2(7.0, 12.1244);
    vec2 ha = fract(h) - 0.5;
    vec2 hb = fract(h + 0.5) - 0.5;
    vec2 hc = dot(ha * vec2(7.0, 12.12), ha * vec2(7.0, 12.12)) < dot(hb * vec2(7.0, 12.12), hb * vec2(7.0, 12.12)) ? ha : hb;
    vec2 he = abs(hc * vec2(7.0, 12.1244));
    float net = smoothstep(0.9, 0.2, 3.5 - max(he.x, dot(he, vec2(0.5, 0.8660254)))) * smoothstep(0.8, -0.8, plate) * smoothstep(0.4, 0.8, k);
    fire *= hum * (1.0 - 0.42 * net);
    inside += u_c1 * 0.03 * net * exp(-length(e) / 80.0) * hum;
    // Violet at the foot, where the leads come in.
    inside += u_c3 * 0.035 * exp(-max(116.0 - e.y, 0.0) / 17.0) * hum;
    // What the glass itself shows: two long lights down it, and a warm line at each side.
    float u = e.x / 62.0;
    float streak = exp(-pow((u + 0.72) / 0.05, 2.0)) + 0.5 * exp(-pow((u - 0.8) / 0.035, 2.0));
    streak *= smoothstep(-118.0, -84.0, e.y) * smoothstep(118.0, 70.0, e.y);
    float edge = smoothstep(-7.0, 0.0, glass);
    vec3 seen = inside + (u_c1 * 0.06 + u_c4 * 0.02) * edge;
    vec3 shine = fire + vec3(0.5, 0.52, 0.6) * 0.2 * streak + u_c1 * 0.16 * edge * edge * hum;
    body = mix(body, seen, in_);
    lit = mix(lit, shine, in_);
    cover_ = max(cover_, in_);
    // The socket, turned brass and black.
    float on2 = here * smoothstep(fine_, -fine_, base);
    float ring = smoothstep(2.4, 1.2, abs(e.y - 124.0)) + smoothstep(2.0, 1.0, abs(e.y - 149.0));
    float round_ = exp(-pow((e.x / 67.0 + 0.4) / 0.2, 2.0)) + 0.5 * exp(-pow((e.x / 67.0 - 0.6) / 0.12, 2.0));
    body = mix(body, vec3(0.006) + (u_c2 * 0.03 * ring + 0.012) * (0.3 + round_) + u_c1 * 0.02 * smoothstep(134.0, 120.0, e.y), on2);
    lit = mix(lit, u_c2 * 0.24 * ring * round_, on2);
    cover_ = max(cover_, on2);
  }
  // Between the hour and the minutes, two small lamps of their own, once a second.
  vec2 e = vec2(s.x - 388.0, abs(s.y - 206.0) - 34.0);
  float l = length(e);
  float f = fract(u_hours.x);
  float tick = lamps * (0.24 + 0.76 * smoothstep(0.0, 0.07, f) * smoothstep(0.66, 0.5, f));
  lit += tick * (u_c2 * 0.95 * smoothstep(8.4, 5.6, l) + u_c1 * 0.36 * exp(-l / 10.0));
  lit += u_c4 * 0.1 * smoothstep(1.6, 0.4, abs(l - 9.4));
  col += glowAll * (0.35 + 0.65 * smoothstep(DESK, 60.0, s.y));
  col = mix(col, body, cover_) * mix(1.0, keep, below) + below * u_c1 * 0.004;
  spark = lit * keep;
  spark += u_c1 * 0.05 * smoothstep(1.6, 0.3, abs(q.y - DESK)) * exp(-abs(p.x - 330.0) / 340.0);
  // Dust on the bench, that only shows where the light is.
  spark += u_c2 * 0.07 * below * step(0.985, hash2(floor(q / 2.6))) * exp(-(q.y - DESK) / 40.0);
  float hush = 1.0 - 0.62 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x);
  hush *= 1.0 - 0.52 * bare * (1.0 - 0.6 * smoothstep(300.0, 360.0, p.x));
  spark *= hush;
  return col * hush;
}
` }
