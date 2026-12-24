// Murmuration: four in the afternoon, the last of the light on the marsh, and thousands of starlings,
// none of them in charge, folding and unfolding over the reeds before they all, at some one moment nobody
// has ever explained, go to bed. They fly in small companies, and every bird keeps to its own.
export default { fine: true, source: `
const float MANY = 50.0;       // companies
const float WING = 41.0;       // how far from the middle of its company a bird may be
// Where the middle of the flock is.
vec2 heart(float s) { return vec2(396.0 + 178.0 * sin(0.21 * s) + 66.0 * sin(0.47 * s + 1.0), 158.0 + 58.0 * sin(0.33 * s + 0.5) + 26.0 * sin(0.79 * s)); }
// Where a company is from the middle of the flock, by its number, before the whole is turned to the way it is
// going. At rest they would fill an oval, evenly. The oval is drawn out long and gathered in, goes narrow in the
// waist, and is folded one way and then the other. shape: how long, how high, and how narrow in the waist.
vec2 company(float n, float s, vec3 shape) {
  float a = 2.3999632 * n;
  vec2 v = vec2(cos(a), sin(a)) * sqrt((n + 0.5) / MANY) * vec2(168.0, 66.0);
  v *= vec2(shape.x, shape.y * (1.0 - shape.z * exp(-v.x * v.x / 4200.0)));
  v.x += 24.0 * sin(0.03 * v.x - 1.5 * s);
  v.y += 20.0 * sin(0.034 * v.x - 1.17 * s);
  v.x += 50.0 * sin(0.0195 * v.y - 0.61 * s + 1.0);
  v.y += 52.0 * sin(0.0155 * v.x + 0.83 * s);
  return v;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float MARSH = 338.0;
  vec2 q = p + 0.1 * g_pan;
  bool wet = p.y > MARSH + 6.0;
  float o = p.y - MARSH - 6.0;
  vec2 z = q;
  if (wet) {
    z.y = MARSH + 6.0 - o * 1.5 - 1.2 * sin(o * 0.7 + 1.4 * t + 0.03 * p.x);
    z.x += (0.6 + 0.03 * o) * sin(o * 0.55 + 1.7 * t);
  }
  // The sky: apricot at the bottom, then rose, then a blue that is nearly gray.
  float h = clamp((MARSH - z.y) / 340.0, 0.0, 1.0);
  vec3 col = mix(u_c1, u_c2, smoothstep(0.05, 0.42, h));
  col = mix(col, u_c3, smoothstep(0.36, 0.95, h));
  vec2 sun = z - vec2(250.0, MARSH - 34.0);
  col = mix(col, u_c0, 0.85 * exp(-length(sun * vec2(0.55, 1.0)) / 78.0));
  col = mix(col, u_c5, smoothstep(1.0, -1.0, length(sun) - 21.0));
  float bars = fbm(vec2(z.x * 0.0036 + 0.004 * t, z.y * 0.021) + own(1.0));
  col = mix(col, mix(u_c0, u_c2, smoothstep(0.1, 0.6, h)), 0.62 * smoothstep(0.48, 0.66, bars));
  col = mix(col, mix(u_c3, vec3(0.62, 0.56, 0.72), 0.5), 0.36 * smoothstep(0.62, 0.8, bars) * h);
  // The birds. Each company is a scatter of them that keeps its shape as it goes, and turns, and closes up and
  // spreads out a little; a place in the sky looks only at the companies that are near it.
  vec3 ink = u_c4;
  float all_ = 0.0;
  float smoke = 0.0;
  vec2 mid = heart(t);
  if (abs(z.x - mid.x) < 400.0 && abs(z.y - mid.y) < 260.0) {
    vec2 way = heart(t + 0.35) - heart(t - 0.35);
    float head = atan(way.y, way.x);
    float lean = 0.95 * atan(way.y, abs(way.x) + 12.0) * way.x / (abs(way.x) + 14.0) + 0.4 * sin(0.27 * t);
    float long_ = 1.0 + 0.38 * sin(0.37 * t);
    vec3 shape = vec3(long_, 1.0 / sqrt(long_), 0.6 * smoothstep(-0.2, 0.9, sin(0.31 * t + 1.0)));
    // (Turned back the other way once, here, and not every company the one way.)
    vec2 q = turn(z - mid, -lean);
    for (int i = 0; i < 50; i++) {
      float n = float(i);
      vec2 e = q - company(n, t, shape);
      float far = dot(e, e);
      smoke += exp(-far / 620.0);
      if (far > (WING + 5.0) * (WING + 5.0) * 1.2) continue;
      float k1 = hash1(n + 3.0);
      float close_ = 0.92 + 0.15 * sin(0.9 * t + 9.0 * k1);
      float gap = 7.4 * close_;
      float a = 0.5 * sin(0.23 * t + 6.0 * k1) + 6.0 * k1;
      vec2 u = turn(e, a) / gap;
      vec2 cell = floor(u);
      for (int j = 0; j < 9; j++) {
        vec2 c = cell + vec2(mod(float(j), 3.0), floor(float(j) / 3.0)) - 1.0;
        vec2 h = hash22(c + 17.0 * n + 9.0);
        // Thick in the middle of the company and thin toward its edge; and always the same ones.
        if (length(c + 0.5) * 7.4 > WING * (0.24 + 0.76 * h.x)) continue;
        vec2 g = hash22(c + 17.0 * n + 57.0);
        vec2 at = c + 0.5 + 0.4 * vec2(sin(0.9 * t * (0.5 + g.x) + 40.0 * h.y), cos(0.8 * t * (0.5 + g.y) + 40.0 * h.x));
        vec2 o = (u - at) * gap;
        // They bank together, and a darkness goes through the whole flock like wind over barley.
        float bank = 0.5 + 0.5 * sin(0.021 * (z.x - mid.x) + 0.03 * (z.y - mid.y) - 2.3 * t);
        float R = (0.62 + 0.4 * g.x * g.x) * (0.8 + 0.4 * bank);
        o = turn(o, -a + lean - head - 0.9 * (g.y - 0.5));
        if (abs(o.x) > 5.0 || abs(o.y) > 5.0) continue;
        float flap = abs(sin(t * (9.0 + 3.0 * h.y) + 40.0 * g.x));
        float d = min(length(o / vec2(2.3, 1.0)) - R, max(abs(o.x + 0.4 * abs(o.y)) - 0.8 * R, abs(o.y) - R * (1.2 + 2.5 * flap)));
        all_ = max(all_, smoothstep(0.55, -0.35, d) * (0.74 + 0.26 * bank));
      }
    }
  }
  // Where they are thickest the far ones run together into smoke.
  col = mix(col, ink, 0.05 * min(smoke, 6.0));
  col = mix(col, ink, 0.88 * all_);
  // Land: a line of poplars, a church, a windmill that has lost its sails; all of it paper-thin.
  float x = z.x;
  float up = MARSH - z.y;
  float far_ = 5.0 + 6.0 * noise(vec2(x * 0.02, 1.0)) + 5.0 * noise(vec2(x * 0.11, 2.0));
  float n = floor(x / 17.0);
  if (hash1(floor(x / 170.0) + 3.0) > 0.5) far_ = max(far_, (24.0 + 15.0 * hash1(n)) * sqrt(max(1.0 - pow((fract(x / 17.0) - 0.5) * 2.4, 2.0), 0.0)));
  far_ = max(far_, max(18.0 * step(abs(x - 566.0), 17.0), max(37.0 * step(abs(x - 541.0), 7.0), (66.0 - 4.2 * abs(x - 541.0)) * step(abs(x - 541.0), 7.4))));
  far_ = max(far_, max(33.0 * step(abs(x - 92.0), 9.0 - 0.1 * up), 38.0 * step(abs(x - 92.0), 4.0)));
  col = mix(col, mix(u_c4, mix(u_c2, u_c3, 0.5), 0.52), 0.92 * smoothstep(-0.7, 0.7, far_ - up) * step(-6.0, up));
  if (wet) {
    // Standing water, and the wind on it.
    float rip = noise(vec2(p.x * 0.022 + 0.3 * t, o * 0.5 / (1.0 + 0.02 * o) - 0.8 * t));
    col = mix(col, mix(u_c1, u_c0, 0.5), 0.2 + 0.32 * smoothstep(0.55, 0.85, rip));
    col = mix(col, mix(u_c4, u_c3, 0.55), 0.22 * exp(-o / 7.0));
    col = mix(col, u_c5, 0.6 * exp(-pow((p.x - 250.0) / (13.0 + 0.5 * o), 2.0)) * smoothstep(0.45, 0.75, rip));
  }
  // A jetty, and two who have come every evening this week.
  vec2 e = p + 0.2 * g_pan - vec2(152.0, 394.0);
  float wood = max(abs(e.y) - 2.0, e.x - 74.0);
  wood = min(wood, max(abs(fract(e.x / 31.0) - 0.5) * 31.0 - 1.5, max(-e.y - 9.0 * step(48.0, e.x), max(e.y - 22.0, e.x - 74.0))));
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    vec2 m = e - vec2(34.0 + 13.0 * k, -2.0);
    float tall = 25.0 - 5.0 * k;
    float man = min(length(m + vec2(0.0, tall)) - 3.2, max(abs(m.x) - 3.0 - 0.07 * (m.y + tall), max(m.y, -m.y - tall + 4.0)));
    if (i == 0) man = min(man, max(abs(m.y + tall - 9.0 + 0.5 * (m.x - 3.0)) - 1.1, max(-m.x, m.x - 12.0)));
    wood = min(wood, man);
  }
  col = mix(col, mix(u_c4, vec3(0.3, 0.24, 0.32), 0.4), smoothstep(0.7, -0.7, wood));
  // Reeds, near, moving together.
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    float s = 7.0 + 3.0 * f;
    vec2 u = p + (0.35 + 0.15 * f) * g_pan;
    float bend = (9.0 * sin(t * 0.8 + u.x * 0.012 + f) + 4.0 * sin(t * 1.9 + u.x * 0.03)) * pow(clamp((462.0 - u.y) / 120.0, 0.0, 1.0), 1.6);
    float m = floor((u.x - bend) / s);
    vec2 k = hash22(vec2(m, 5.0 + f));
    float place = smoothstep(0.32, 0.62, noise(vec2(m * s * 0.011, 3.0 + f)));
    float tall = (52.0 + 74.0 * k.x) * place * (1.0 - 0.22 * f) + 10.0;
    vec2 v = vec2(u.x - bend - (m + 0.3 + 0.4 * k.y) * s, 456.0 - u.y);
    float reed = max(abs(v.x) - 0.85 - 0.15 * f, v.y - tall);
    reed = min(reed, max(abs(v.x - 0.1 * (v.y - tall)) - 2.3 * sin(3.14159 * clamp((tall + 4.0 - v.y) / 21.0, 0.0, 1.0)), abs(v.y - tall + 6.0) - 10.0) + (k.y > 0.45 ? 0.0 : 9.0));
    col = mix(col, mix(u_c4, u_c2, 0.34 - 0.2 * f), 0.92 * smoothstep(0.7, -0.7, reed));
  }
  return mix(col, u_c0, 0.36 * (1.0 - u_page.x) * smoothstep(300.0, 540.0, p.x) * smoothstep(20.0, 130.0, p.y) * smoothstep(420.0, 280.0, p.y));
}
` }
