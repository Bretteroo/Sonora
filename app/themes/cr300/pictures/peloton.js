// Peloton: a stage of some great bicycle race from the helicopter over it: a hundred riders
// strung out along a white road between the fields, shoulder to shoulder, changing places, with
// the people standing two deep at the bends.
export default { fine: true, source: `
vec3 jersey(float k) { k = floor(mod(k, 8.0)); return k < 0.5 ? vec3(0.9, 0.12, 0.1) : k < 1.5 ? vec3(0.08, 0.3, 0.78) : k < 2.5 ? vec3(1.0, 0.75, 0.02) : k < 3.5 ? vec3(0.04, 0.55, 0.4) : k < 4.5 ? vec3(0.95, 0.35, 0.02) : k < 5.5 ? vec3(0.95, 0.95, 0.97) : k < 6.5 ? vec3(0.62, 0.12, 0.55) : vec3(0.1, 0.65, 0.85); }
// The middle of the road at a place along it.
float road(float s) { return 292.0 + 92.0 * sin(s * 0.0043) + 34.0 * sin(s * 0.0101 + 1.0); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float go = 46.0 * t;
  vec2 q = p + 0.3 * g_pan;
  float s = go - q.y + 450.0;                 // along the road, on up the screen
  float x0 = road(s);
  float slope = road(s + 1.0) - road(s - 1.0);
  vec2 here = vec2(q.x, s);
  float k_ = 1.0 / sqrt(1.0 + 0.25 * slope * slope);
  float off = (q.x - x0) * k_;
  vec2 w = vec2(q.x, s);                       // the country, that goes by underneath
  // Fields: long strips, each with a crop of its own, plowed its own way.
  vec2 u = turn(w, 0.33) + vec2(38.0 * sin(w.y * 0.0051), 26.0 * sin(w.x * 0.0072 + w.y * 0.0023));
  vec2 g = u / vec2(236.0, 148.0);
  g.x += 0.37 * floor(g.y);
  vec2 c = floor(g);
  vec2 f = fract(g);
  vec2 h = hash22(c + 7.0);
  vec3 crop = h.x < 0.24 ? u_c2 : h.x < 0.5 ? u_c3 : h.x < 0.72 ? mix(u_c3, u_c0, 0.4) : h.x < 0.88 ? u_c4 : mix(u_c5, u_c3, 0.5);
  vec2 r = turn((f - 0.5) * vec2(236.0, 148.0), 1.5708 * step(0.5, h.y) + 0.2 * (h.x - 0.5));
  float furrow = 0.5 + 0.5 * sin(r.y * (0.5 + 0.35 * h.y));
  vec3 col = crop * (0.92 + 0.09 * furrow + 0.09 * (noise(w * 0.25) - 0.5)) * (0.95 + 0.1 * fbm3(w * 0.012));
  col = mix(col, u_c0, 0.16);
  // Hedges between them, with trees, and their shade.
  vec2 e = min(f, 1.0 - f) * vec2(236.0, 148.0);
  float hedge = min(e.x, e.y) - 3.0 - 3.5 * noise(w * 0.14);
  col *= 1.0 - 0.14 * smoothstep(9.0, 0.0, hedge);
  col = mix(col, u_c5 * (0.9 + 0.25 * noise(w * 0.5)), smoothstep(1.0, -1.0, hedge) * step(0.3, h.x + 0.4 * h.y));
  // Bales in the ones that have been cut.
  if (h.x > 0.72 && h.x < 0.88) {
    vec2 m = r / 47.0;
    vec2 b = (fract(m) - 0.35 - 0.3 * hash22(floor(m) + 5.0 + 3.0 * c)) * 47.0;
    // (Round on the ground, whatever the fields' bent lines would make of it.)
    b = turn(b, -(1.5708 * step(0.5, h.y) + 0.2 * (h.x - 0.5)));
    vec2 jx = turn(vec2(1.0, 0.0), 0.33) + vec2(0.0, 0.1872 * cos(w.x * 0.0072 + w.y * 0.0023));
    vec2 jy = turn(vec2(0.0, 1.0), 0.33) + vec2(0.1938 * cos(w.y * 0.0051), 0.0598 * cos(w.x * 0.0072 + w.y * 0.0023));
    b = vec2(b.x * jy.y - b.y * jy.x, jx.x * b.y - jx.y * b.x) / (jx.x * jy.y - jx.y * jy.x);
    col *= 1.0 - 0.2 * smoothstep(2.0, -2.0, length(b - vec2(3.0, -3.0)) - 5.5);
    col = mix(col, u_c2 * (0.96 + 0.06 * sin(length(b) * 2.6)), smoothstep(0.8, -0.8, length(b) - 5.6));
  }
  // The road: verge, then asphalt, pale, with a broken line down it and names painted across.
  const float HALF = 58.0;
  float d = abs(off) - HALF;
  col *= 1.0 - 0.1 * smoothstep(20.0, 0.0, d);
  col = mix(col, mix(u_c3, u_c0, 0.42) * (0.95 + 0.1 * noise(w * 0.7)), smoothstep(16.0, 13.0, d + 3.0 * noise(w * 0.1)));
  // The people: a row at the verge, and another behind, thickest on the bends, with flags.
  if (d > -3.0 && d < 22.0) for (int i = 0; i < 6; i++) {
    float row = floor(float(i) / 3.0);
    float n = floor(s / 6.4 + 0.5 * row) + mod(float(i), 3.0) - 1.0;
    float side = off > 0.0 ? 1.0 : 0.0;
    vec2 o = hash22(vec2(n, row * 2.0 + side + 13.0));
    // Where this one stands: beside the road at a place of their own along it.
    float at = (n + 0.5 - 0.5 * row) * 6.4;
    float crowd = smoothstep(0.25, 0.7, noise(vec2(at * 0.0062, side * 5.0 + 3.0)));
    if (o.x > 0.95 * crowd) continue;
    float lean = 0.5 * (road(at + 1.0) - road(at - 1.0));
    vec2 way = vec2(lean, 1.0) / sqrt(1.0 + lean * lean);
    float out_ = (2.0 * side - 1.0) * (HALF + 5.5 + 6.8 * row + 2.0 * (o.y - 0.5) + 0.9 * abs(sin(t * 5.0 + 9.0 * o.x)) * step(0.6, o.y));
    vec2 to = here - vec2(road(at) + out_ / way.y, at);
    vec2 b = vec2(dot(to, way), to.x * way.y - to.y * way.x);
    col *= 1.0 - 0.2 * smoothstep(1.4, -1.4, length(to - vec2(1.8, -1.6)) - 2.6);
    col = mix(col, jersey(o.x * 41.0), smoothstep(0.7, -0.7, length(b * vec2(1.25, 1.0)) - 2.9));
    col = mix(col, mix(vec3(0.35, 0.2, 0.12), vec3(0.9, 0.7, 0.4), o.y), smoothstep(0.6, -0.6, length(b) - 1.5));
  }
  vec3 tar = mix(u_c1, u_c0, 0.22) * (0.965 + 0.05 * noise(w * 0.8)) * (0.97 + 0.05 * noise(vec2(off * 0.09, s * 0.004)));
  float on = smoothstep(0.8, -0.8, d);
  col = mix(col, tar, on);
  col = mix(col, vec3(1.0), 0.75 * on * smoothstep(1.7, 0.7, abs(off)) * step(0.45, fract(s / 46.0)));
  col = mix(col, vec3(1.0), 0.75 * on * smoothstep(1.5, 0.6, abs(abs(off) - HALF + 5.0)));
  // The riders. Each has a place in the bunch, and drifts about it.
  float bunch = s - go;                        // where in the bunch, from its tail
  vec2 cell0 = floor(vec2((off + 60.0) / 15.0, bunch / 31.0));
  for (int pass_ = 0; pass_ < 2; pass_++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 z = cell0 + vec2(float(i), float(j));
    if (z.x < 0.0 || z.x > 7.0) continue;
    vec2 o = hash22(z + 19.0);
    // It is thick at the front, and strung out behind; two or three have got away.
    float y = z.y * 31.0;
    float many = 0.86 * smoothstep(-40.0, 30.0, y) * smoothstep(400.0, 330.0, y) + 0.06 * step(400.0, y) + 0.3 * smoothstep(20.0, -60.0, y);
    if (hash2(z + 31.0) > many) continue;
    vec2 m = vec2((z.x + 0.5) * 15.0 - 60.0 + 4.2 * sin(t * (0.2 + 0.2 * o.x) + 6.0 * o.y), (z.y + 0.5 + 0.3 * (mod(z.x, 2.0) - 0.5)) * 31.0 + 6.0 * sin(t * (0.13 + 0.16 * o.y) + 6.0 * o.x));
    // Each is a stiff thing, set down on the road at its own place there and headed the way the road
    // goes at that place.
    float at_ = go + m.y;
    float lean_ = 0.5 * (road(at_ + 1.0) - road(at_ - 1.0));
    vec2 way = vec2(lean_, 1.0) / sqrt(1.0 + lean_ * lean_);
    vec2 to = here - vec2(road(at_) + m.x / way.y, at_);
    vec2 b = vec2(to.x * way.y - to.y * way.x, -dot(to, way));
    if (pass_ == 0) {
      to -= vec2(5.5, -6.0);
      vec2 a = vec2(to.x * way.y - to.y * way.x, -dot(to, way));
      float sh = min(length(a * vec2(1.0, 0.62)) - 5.0, max(abs(a.x) - 1.0, abs(a.y) - 12.0));
      col = mix(col, col * vec3(0.7, 0.72, 0.78), 0.8 * smoothstep(1.6, -1.6, sh));
      continue;
    }
    if (abs(b.x) > 8.0 || abs(b.y) > 14.0) continue;
    // The wheel before and the wheel behind; legs going; the back, bent low; arms to the bars; the
    // helmet.
    float bike = max(abs(b.x) - 0.75, abs(b.y) - 12.4);
    col = mix(col, vec3(0.2, 0.2, 0.24), smoothstep(0.6, -0.6, bike));
    float bars = max(abs(b.x) - 4.2, abs(b.y + 7.4) - 0.7);
    col = mix(col, vec3(0.2, 0.2, 0.24), smoothstep(0.6, -0.6, bars));
    float pedal = t * (8.0 + 2.0 * o.x) + 6.0 * o.y;
    float leg = b.x > 0.0 ? sin(pedal) : -sin(pedal);
    float thigh = length(vec2(abs(b.x) - 2.7, max(abs(b.y - 3.0 - 1.6 * leg) - 2.4, 0.0))) - 1.45;
    vec3 skin = mix(vec3(0.95, 0.72, 0.52), vec3(0.42, 0.25, 0.16), o.y * o.y);
    col = mix(col, skin, smoothstep(0.6, -0.6, thigh));
    float arm = length(vec2(abs(b.x) - 3.7, max(abs(b.y + 4.6) - 2.0, 0.0))) - 1.0;
    col = mix(col, skin, smoothstep(0.6, -0.6, arm));
    vec3 team = jersey(floor(o.x * 37.0));
    float back = length(vec2(b.x / (1.0 + 0.16 * clamp(-b.y, -4.0, 4.0)), max(abs(b.y - 0.6) - 3.2, 0.0))) - 3.3;
    col = mix(col, team * (0.98 - 0.13 * smoothstep(-2.0, 3.5, b.x)), smoothstep(0.6, -0.6, back));
    col = mix(col, vec3(1.0), 0.8 * smoothstep(0.6, -0.6, max(abs(b.x) - 1.5, abs(b.y - 1.6) - 1.3)));
    float helmet = length((b + vec2(0.0, 5.0)) * vec2(1.0, 0.78)) - 2.3;
    col = mix(col, mix(vec3(1.0), team, step(0.5, o.y)), smoothstep(0.6, -0.6, helmet));
    col = mix(col, vec3(0.25), 0.7 * smoothstep(0.5, -0.3, max(abs(abs(b.x) - 0.9) - 0.25, abs(b.y + 5.0) - 1.7)));
  }
  // The shadow of a cloud, now and then.
  col *= 1.0 - 0.1 * smoothstep(0.52, 0.7, fbm3(w * 0.0034 + vec2(-0.02 * t, 0.0)));
  return mix(col, u_c0, 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
