// Window Cat: a ginger cat on the sill, its back to the room, watching the bird on the branch: wherever that
// hops, its head turns after it. Now and then its tail swings, slowly, and then hangs still again; and its
// ears go one at a time.
export default { fine: true, source: `
float wcSeg(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 q = p - a; vec2 d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return length(q - d * h) - mix(ra, rb, h); }
float wcMin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
void wc(inout vec3 col, vec3 c, float d) { col = mix(col, c, smoothstep(0.7, -0.7, d)); }
// Where along its branch the bird is: it stays awhile, and then it is somewhere else. hop: how far through going there.
float wcBird(float t, out float from, out float to, out float hop) {
  float n = floor(t * 0.31);
  from = 500.0 + 190.0 * hash1(n + 1.0);
  to = 500.0 + 190.0 * hash1(n + 2.0);
  hop = smoothstep(0.86, 1.0, fract(t * 0.31));
  return mix(from, to, hop);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.16 * g_pan;
  const float SILL = 330.0;
  // The wall: paper with a small sprig on it, and the sun lying across.
  vec3 col = mix(u_c0, vec3(0.95, 0.86, 0.74), 0.24);
  vec2 g = q / vec2(38.0, 34.0);
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 f = (fract(g) - 0.5) * vec2(38.0, 34.0);
  float sprig = min(length(f) - 2.3, min(length(f - vec2(4.4, 3.4)) - 1.4, length(f + vec2(4.4, -3.4)) - 1.4));
  col = mix(col, mix(u_c2, u_c0, 0.25), 0.7 * smoothstep(0.6, -0.6, sprig));
  float ray = q.x + 0.62 * q.y;
  float pane = smoothstep(0.0, 20.0, ray - 70.0) * smoothstep(0.0, 20.0, 290.0 - ray) * (1.0 - 0.75 * smoothstep(10.0, 4.0, abs(ray - 180.0)));
  pane *= 1.0 - 0.75 * smoothstep(10.0, 4.0, abs(q.y - 250.0));
  col = mix(col, vec3(1.0), 0.6 * pane * step(q.x, 330.0));
  // The window: four panes, and past them a garden in the sun, soft, with a branch across it.
  vec2 w = q - vec2(566.0, 170.0);
  vec2 aw = abs(w);
  float hole = max(aw.x - 206.0, aw.y - 150.0);
  if (hole < 0.0) {
    vec2 s = p + 0.04 * g_pan;
    vec3 day = mix(u_c1, vec3(1.0), 0.2 + 0.6 * smoothstep(20.0, 250.0, s.y));
    for (int i = 0; i < 2; i++) {
      float k = float(i);
      vec2 b = s / (54.0 + 36.0 * k) + 7.0 * k + vec2(0.05 * sin(t * 0.3), 0.0);
      vec2 h = hash22(floor(b) + 3.0);
      float R = 0.26 + 0.18 * h.y;
      float leaf = smoothstep(R, R - 0.16, distance(fract(b), 0.35 + 0.3 * h));
      float low = smoothstep(60.0, 300.0, s.y + 60.0 * (h.x - 0.5));
      day = mix(day, mix(u_c2, vec3(1.0, 1.0, 0.78), 0.55 * h.x), 0.62 * leaf * low);
    }
    day = mix(day, mix(u_c2, u_c1, 0.2), 0.75 * smoothstep(262.0, 312.0, s.y + 10.0 * sin(s.x * 0.02)));
    // The branch, its leaves, and a bird on it that cannot keep still.
    float yb = 112.0 + 0.09 * (s.x - 560.0) + 9.0 * sin(s.x * 0.015) + 1.4 * sin(t * 0.9);
    float limb = abs(s.y - yb) - 2.8 - 0.006 * (770.0 - s.x);
    limb = max(limb, 452.0 - s.x);
    wc(day, vec3(0.62, 0.48, 0.38), limb);
    for (int i = 0; i < 9; i++) {
      float k = float(i);
      float x = 470.0 + 35.0 * k;
      vec2 m = s - vec2(x, 112.0 + 0.09 * (x - 560.0) + 9.0 * sin(x * 0.015) + 1.4 * sin(t * 0.9));
      m = turn(m, (mod(k, 2.0) < 0.5 ? 0.9 : -0.9) + 0.12 * sin(t * 1.4 + k));
      m.y += mod(k, 2.0) < 0.5 ? 9.0 : -9.0;
      wc(day, mix(u_c2, vec3(0.45, 0.68, 0.35), 0.4 + 0.3 * sin(k * 3.0)), max(length(m - vec2(3.6, 0.0)), length(m + vec2(3.6, 0.0))) - 8.6);
    }
    float x0;
    float x1;
    float go;
    float bx = wcBird(t, x0, x1, go);
    vec2 b = s - vec2(bx, 112.0 + 0.09 * (bx - 560.0) + 9.0 * sin(bx * 0.015) + 1.4 * sin(t * 0.9) - 11.0 - 34.0 * 4.0 * go * (1.0 - go));
    if (x1 < x0) b.x = -b.x;
    float peck = 0.4 * step(0.8, sin(t * 2.3)) * (1.0 - step(0.01, go));
    vec2 hb = turn(b - vec2(6.0, -7.0), -peck);
    float tail = wcSeg(b, vec2(-6.0, 1.0), vec2(-19.0, 5.0), 3.0, 1.6);
    wc(day, vec3(0.32, 0.45, 0.68), tail);
    wc(day, vec3(0.38, 0.55, 0.8), length(b / vec2(1.25, 1.0)) - 8.4);
    wc(day, vec3(0.98, 0.7, 0.5), length((b - vec2(3.0, 2.6)) / vec2(1.3, 1.0)) - 5.6);
    wc(day, vec3(0.38, 0.55, 0.8), length(hb) - 5.8);
    wc(day, vec3(0.95, 0.7, 0.25), max(abs(hb.y) - 1.9 + 0.32 * (hb.x - 4.0), max(4.0 - hb.x, hb.x - 10.0)));
    wc(day, vec3(0.1), length(hb - vec2(2.4, -1.4)) - 1.3);
    // Others go over, higher.
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      vec2 m = s - vec2(mod(t * (22.0 + 6.0 * k) + 330.0 * k, 900.0) - 60.0, 44.0 + 22.0 * k + 9.0 * sin(t * 0.8 + 2.0 * k));
      float flap = 0.5 + 0.9 * sin(t * 9.0 + 2.0 * k);
      float wing = abs(m.y + flap * abs(m.x) * 0.5 - 0.035 * m.x * m.x) - 1.5 * (1.0 - abs(m.x) / 11.0);
      wc(day, vec3(0.4, 0.45, 0.55), max(wing, abs(m.x) - 10.0));
    }
    day = mix(day, vec3(1.0), 0.13 + 0.2 * smoothstep(26.0, 0.0, abs(w.x * 0.8 + w.y + 40.0) - 20.0));
    col = day;
  }
  // Its frame, white, thick with old paint; and the bars.
  float frame = max(hole - 13.0, -hole);
  float bar = min(max(abs(w.x) - 4.4, aw.y - 150.0), max(abs(w.y + 12.0) - 4.4, aw.x - 206.0));
  col *= 1.0 - 0.1 * smoothstep(9.0, 0.0, min(-hole, bar)) * step(hole, 0.0);
  wc(col, mix(vec3(1.0), u_c1, 0.12 + 0.1 * smoothstep(-3.0, 3.0, w.x)), bar);
  wc(col, mix(vec3(1.0), u_c1, 0.08 + 0.13 * smoothstep(5.0, 12.0, hole)), frame);
  // Curtains, breathing in and out.
  for (int i = 0; i < 2; i++) {
    float side = i == 0 ? -1.0 : 1.0;
    float x = w.x * side - 160.0;
    float y = (w.y + 176.0) / 330.0;
    if (y < 0.0 || y > 1.1) continue;
    float edge = 14.0 - 18.0 * sin(3.14159 * min(y, 1.0)) - 9.0 * sin(t * 0.6 + 3.0 * y + float(i)) * y;
    float cloth = max(edge - x, x - 96.0);
    float fold = 0.5 + 0.5 * sin((x + 26.0 * y) * 0.29 + 1.6 * sin(t * 0.5 + 2.0 * y));
    vec3 c = mix(vec3(1.0), mix(u_c3, vec3(1.0), 0.62), 0.2 + 0.5 * fold);
    col = mix(col, c, 0.93 * smoothstep(0.8, -0.8, cloth));
  }
  // The sill, and what stands on it.
  vec2 e = q - vec2(566.0, SILL);
  float board = max(abs(e.x) - 246.0, abs(e.y - 7.0) - 9.0);
  col *= 1.0 - 0.14 * smoothstep(16.0, 0.0, max(abs(e.x - 5.0) - 246.0, abs(e.y - 21.0) - 9.0)) * step(9.0, e.y);
  for (int i = 0; i < 2; i++) {
    vec2 m = e - vec2(i == 0 ? -176.0 : 172.0, 0.0);
    float pot = max(abs(m.x) - 13.0 + 0.13 * m.y, max(m.y, -m.y - 32.0));
    float lip = max(abs(m.x) - 19.0, abs(m.y + 31.0) - 4.6);
    vec3 clay = vec3(0.9, 0.52, 0.34) * (1.02 - 0.012 * (m.x + 8.0));
    if (i == 0) {
      // A geranium.
      for (int j = 0; j < 7; j++) {
        float k = float(j);
        vec2 l = m - vec2(17.0 * sin(k * 2.4), -46.0 - 11.0 * abs(cos(k * 1.7)));
        wc(col, mix(u_c2, vec3(0.4, 0.62, 0.32), 0.3 + 0.4 * fract(k * 0.4)), length(l) - 10.0 - 1.2 * sin(atan(l.y, l.x) * 6.0));
      }
      for (int j = 0; j < 4; j++) {
        float k = float(j);
        vec2 l = m - vec2(-17.0 + 12.0 * k, -70.0 - 8.0 * sin(k * 2.0) + 0.6 * sin(t + k));
        wc(col, vec3(0.95, 0.28, 0.34), length(l) - 6.6 - 1.7 * sin(atan(l.y, l.x) * 5.0 + k));
        wc(col, vec3(1.0, 0.62, 0.62), length(l + 1.5) - 2.2);
      }
    } else {
      // A cactus, very pleased with itself.
      float cac = min(wcSeg(m, vec2(0.0, -34.0), vec2(0.0, -78.0), 11.0, 10.0), min(wcSeg(m, vec2(10.0, -52.0), vec2(20.0, -56.0), 4.5, 4.5), wcSeg(m, vec2(20.0, -56.0), vec2(20.0, -69.0), 4.5, 4.0)));
      float rib = abs(fract(m.x / 5.5 + 0.5) - 0.5) * 5.5;
      wc(col, mix(vec3(0.4, 0.66, 0.42), vec3(0.62, 0.82, 0.55), smoothstep(0.4, 1.6, rib)), cac);
      vec2 l = m - vec2(3.0, -91.0);
      wc(col, vec3(1.0, 0.5, 0.66), length(l) - 5.0 - 1.4 * sin(atan(l.y, l.x) * 5.0));
    }
    wc(col, clay, pot);
    wc(col, clay * 1.06, lip);
  }
  wc(col, mix(vec3(1.0), u_c1, 0.1 + 0.022 * (e.y + 2.0)), board);
  col *= 1.0 - 0.09 * smoothstep(1.3, 0.3, abs(e.y + 1.2)) * step(abs(e.x), 246.0);
  // The cat.
  vec2 c = q - vec2(540.0, SILL + 3.0);
  float breath = 1.0 + 0.012 * sin(t * 1.3);
  // It sees the bird go a moment after it has gone, and turns all at once, as cats do.
  float x0;
  float x1;
  float go;
  float seen = wcBird(t - 0.22, x0, x1, go) + 0.04 * g_pan.x - (540.0 - 0.16 * g_pan.x);
  float turned = clamp((seen - 34.0) / 112.0, -1.0, 1.0);
  float look = 23.0 * turned;
  // Sun comes round the edge of it.
  float body = length((c - vec2(0.0, -34.0)) / vec2(1.2, 1.0) / breath) - 36.0;
  body = wcMin(body, length((c - vec2(-1.0, -78.0)) / vec2(0.82, 1.1) / breath) - 34.0, 22.0);
  body = max(body, c.y);
  vec2 hd = turn(c - vec2(0.45 * look, -128.0), -0.016 * look);
  float head = length(hd / vec2(1.13, 1.0)) - 24.0;
  // (Seen from behind, a head that turns carries its ears round with it, and one of them goes out of sight a little.)
  float round_ = hd.x - 7.0 * turned;
  vec2 ha = vec2(abs(round_) * (1.0 + 0.16 * turned * sign(round_)), hd.y);
  float twitch = hd.x > 0.0 ? smoothstep(0.94, 1.0, sin(t * 0.9)) : smoothstep(0.95, 1.0, sin(t * 0.7 + 2.0));
  vec2 er = turn(ha - vec2(16.0, -17.0), -0.42 - 0.35 * twitch);
  float ear = max(abs(er.x) - 9.6 - 0.62 * er.y, max(er.y - 7.0, -er.y - 19.0));
  // And on the side it has turned to, its cheek and its nose come into view.
  float side_ = turned < 0.0 ? -1.0 : 1.0;
  float muzzle = length((hd - vec2(side_ * (17.0 + 11.0 * abs(turned)), 7.0)) / vec2(1.15, 1.0)) - 8.4;
  head = wcMin(head, muzzle, 5.0);
  float all_ = wcMin(min(head, ear), wcSeg(c, vec2(0.0, -96.0), vec2(0.3 * look, -118.0), 21.0, 18.0), 7.0);
  all_ = wcMin(all_, body, 8.0);
  // The tail: over the edge of the sill. For a while it swings, a long slow sweep each way, and then it
  // comes to rest, a little to one side or the other, and only its tip stirs, once.
  float turn_ = t / 36.0;
  float n_ = floor(turn_);
  float f_ = fract(turn_);
  float going = smoothstep(0.0, 0.12, f_) * smoothstep(0.5, 0.3, f_);
  float lies = mix(hash1(n_ + 3.0), hash1(n_ + 4.0), smoothstep(0.05, 0.5, f_)) - 0.5;
  float sw = 0.6 * lies + 0.56 * going * sin(TAU * f_ * 36.0 / 10.0);
  float tip_ = clamp((f_ - 0.74) / 0.1, 0.0, 1.0);
  float stir = 0.26 * sin(TAU * tip_) * sin(3.14159265 * tip_);
  float tail = 99.0;
  vec2 a = vec2(30.0, -10.0);
  float an = 0.35;
  for (int i = 0; i < 16; i++) {
    float k = float(i);
    an += i < 5 ? 0.235 : 0.0465 * sw * (0.5 * k - 0.5) - 0.027 + (i > 10 ? 0.6 * stir : 0.0);
    vec2 b = a + 7.6 * vec2(cos(an), sin(an));
    tail = min(tail, wcSeg(c, a, b, 8.4 - 0.18 * k, 8.22 - 0.18 * k));
    a = b;
  }
  col *= 1.0 - 0.12 * smoothstep(9.0, -5.0, tail - 1.0) * step(16.0, c.y);
  vec3 coat = mix(u_c3, vec3(1.0, 0.86, 0.66), 0.16 + 0.12 * noise(c * vec2(0.5, 0.16)));
  // Stripes: down the back in bars, on the crown in three, round the tail in rings.
  float bars = smoothstep(0.42, 0.6, sin(c.y * 0.42 + 0.0098 * c.x * c.x + noise(c * 0.1)) - 0.012 * abs(c.x) + 0.12);
  float spine = smoothstep(5.0, 2.0, abs(c.x + 1.5 * sin(c.y * 0.1)));
  vec3 fur = mix(coat, u_c4, 0.75 * max(bars * smoothstep(-104.0, -92.0, c.y), 0.8 * spine * smoothstep(-108.0, -94.0, c.y)));
  float crown = smoothstep(2.6, 1.2, abs(abs(round_) - 7.5 + 0.1 * hd.y)) + smoothstep(2.2, 1.0, abs(round_));
  fur = mix(fur, u_c4, 0.7 * clamp(crown, 0.0, 1.0) * step(hd.y, 2.0) * smoothstep(1.0, -1.0, head));
  float rim = smoothstep(-7.0, 0.0, all_);
  fur = mix(fur, vec3(1.0, 0.95, 0.82), 0.6 * rim);
  fur *= 1.0 - 0.1 * smoothstep(-60.0, 0.0, c.y);
  wc(col, fur, all_);
  float inner = max(abs(er.x) - 6.0 - 0.62 * er.y, max(er.y - 4.0, -er.y - 12.0));
  col = mix(col, u_c4 * 1.02, 0.5 * smoothstep(0.8, -0.8, inner) * step(0.0, head));
  float nose = length((hd - vec2(side_ * (25.5 + 11.6 * abs(turned)), 4.0)) / vec2(1.0, 0.8)) - 2.4;
  col = mix(col, vec3(0.86, 0.42, 0.4), smoothstep(0.7, -0.7, nose) * smoothstep(0.45, 0.8, abs(turned)));
  // Whiskers, either side, against the light; longer on the side its face is turned to.
  for (int i = 0; i < 3; i++) {
    float k = float(i) - 1.0;
    float out_ = abs(hd.x) - 24.0 - 9.0 * max(turned * sign(hd.x), 0.0);
    float y = hd.y - 6.0 - 3.4 * k - 0.1 * k * out_ + 0.006 * out_ * out_;
    col = mix(col, vec3(1.0), 0.85 * smoothstep(0.9, 0.2, abs(y)) * step(0.0, out_) * step(out_, 21.0 + 7.0 * turned * sign(hd.x)));
  }
  float rings = smoothstep(0.35, 0.6, sin((c.y + 0.4 * c.x) * 0.36));
  vec3 tf = mix(coat, u_c4, 0.75 * rings);
  tf = mix(tf, u_c4, smoothstep(76.0, 96.0, c.y));
  tf *= 1.0 - 0.13 * smoothstep(-4.0, 6.0, tail + 5.0);
  wc(col, tf, tail);
  return mix(col, u_c0, 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
