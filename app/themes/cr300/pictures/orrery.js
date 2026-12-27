// Orrery: a brass model of the planets, and the cover of what plays for its sun: each goes round on
// its own ring, near ones quickly and far ones slowly, lit from the middle, its moons about it.
export default { fine: true, source: `
const float OR_TILT = 0.42;
// A ring of brass R from the middle, seen aslant: how far off it a point is, and where round it.
vec2 orRing(vec2 d, float R) {
  vec2 q = vec2(d.x, d.y / OR_TILT);
  float r = max(length(q), 0.001);
  // The distance on the screen: how far off in the ring's own plane, by how steeply that is seen.
  vec2 n = vec2(q.x, q.y / OR_TILT) / r;
  return vec2((r - R) / length(n), atan(q.y, q.x));
}
vec3 orSkin(float k, vec3 v, float t) {
  float lat = v.y;
  float swirl = fbm3(vec2(atan(v.x, v.z) * 1.6 + 0.12 * t + 3.0 * k, lat * 4.0 + k));
  if (k < 0.5) return mix(vec3(0.42, 0.34, 0.28), vec3(0.75, 0.62, 0.5), swirl);
  if (k < 1.5) return mix(vec3(0.95, 0.75, 0.42), vec3(1.0, 0.92, 0.72), swirl);
  if (k < 2.5) return mix(mix(u_c4 * 0.8, vec3(0.32, 0.62, 0.34), smoothstep(0.5, 0.56, swirl)), vec3(1.0), 0.8 * smoothstep(0.62, 0.8, fbm3(vec2(atan(v.x, v.z) * 2.4 + 0.2 * t, lat * 6.0 + 9.0))));
  if (k < 3.5) return mix(u_c5, vec3(0.85, 0.52, 0.32), swirl);
  if (k < 4.5) { float b = 0.5 + 0.5 * sin(lat * 15.0 + 3.0 * swirl); return mix(vec3(0.82, 0.58, 0.38), vec3(0.98, 0.9, 0.76), b); }
  return mix(vec3(0.86, 0.72, 0.46), vec3(0.98, 0.88, 0.66), 0.5 + 0.5 * sin(lat * 11.0 + swirl));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 mid = mix(u_ring.xy, u_art.xy, u_move.x);
  float body = mix(u_ring.z, u_art.z, u_move.x);
  vec2 lean = vec2(cos(-0.17), sin(-0.17));
  vec2 d0 = p - mid;
  vec2 d = vec2(lean.x * d0.x - lean.y * d0.y, lean.y * d0.x + lean.x * d0.y);
  vec3 col = mix(u_c0, u_c1, 0.2 + 0.7 * exp(-length(d0) / (3.4 * body)));
  vec2 g = (p + 0.1 * g_pan) / 19.0;
  vec2 cell = floor(g);
  vec2 h = hash22(cell);
  spark += u_c3 * 0.3 * step(0.9, h.x) * h.y * smoothstep(0.07, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0)));
  // The light the sun of it gives.
  col += u_c3 * 0.05 * exp(-max(length(d0) - body, 0.0) / (0.55 * body)) * (1.0 + 0.8 * u_move.w);
  for (int i = 0; i < 6; i++) {
    float k = float(i);
    float R = body * (1.62 + 0.62 * k + 0.055 * k * k);
    vec2 e = orRing(d, R);
    // The ring, bright where the light of the middle catches its edge, engraved in degrees.
    float fan = 0.35 + 0.65 * pow(abs(cos(e.y - 0.6)), 6.0);
    float wide = 1.15 + 0.12 * k;
    float in_ = smoothstep(wide + 0.8, wide - 0.4, abs(e.x));
    float mark = fract(e.y / TAU * (72.0 + 24.0 * k));
    float tick = smoothstep(0.1, 0.05, abs(mark - 0.5)) * smoothstep(4.0, 3.0, abs(e.x + 4.5)) * step(e.x, 0.0);
    col += u_c2 * (0.3 * fan * in_ + 0.05 * tick);
    spark += u_c3 * 0.1 * in_ * pow(abs(cos(e.y - 0.6)), 24.0);
    // Its planet, and the arm that carries it out from the middle.
    float turn_ = -t * 0.34 / pow(1.0 + 0.62 * k, 1.35) + 2.4 * k + TAU * hash1(k + floor(u_seed));
    vec2 at = R * vec2(cos(turn_), OR_TILT * sin(turn_));
    vec2 v = d - at;
    float s = clamp(dot(d, at) / dot(at, at), 0.0, 1.0);
    float arm = length(d - at * s);
    col += u_c2 * 0.12 * smoothstep(1.4, 0.4, arm) * smoothstep(0.2, 0.5, s);
    float size = k < 0.5 ? 9.0 : k < 1.5 ? 13.5 : k < 2.5 ? 16.0 : k < 3.5 ? 12.0 : k < 4.5 ? 29.0 : 24.0;
    size *= (0.72 + 0.0038 * body) * (1.0 + 0.2 * sin(turn_));
    if (length(v) > size * 3.4 + 16.0) continue;
    float r = length(v);
    // The last but one goes with rings of its own, half before it and half behind.
    if (k > 4.5) {
      vec2 w = turn(v, -0.32);
      float rr = length(vec2(w.x, w.y / 0.3)) / size;
      float band = smoothstep(1.32, 1.4, rr) * smoothstep(2.3, 2.2, rr) * (0.5 + 0.5 * step(0.09, abs(rr - 1.88))) * (0.7 + 0.3 * sin(rr * 40.0));
      float front = step(0.0, w.y);
      float over = max(front, step(size, r));
      col = mix(col, u_c3 * 0.22, 0.85 * band * over);
    }
    float ball = smoothstep(size + 0.7, size - 0.7, r);
    if (ball > 0.0) {
      vec3 n = vec3(v / size, sqrt(max(1.0 - r * r / (size * size), 0.0)));
      vec3 toward = normalize(vec3(-at, 0.32 * R));
      float lit = max(dot(n, toward), 0.0);
      vec3 skin = orSkin(k, vec3(n.x, n.y, n.z), t);
      vec3 look = skin * (0.012 + 0.34 * lit);
      float gleam = pow(max(dot(reflect(-toward, n), vec3(0.0, 0.0, 1.0)), 0.0), 18.0);
      if (k > 4.5) {
        vec2 w = turn(v, -0.32);
        float rr = length(vec2(w.x, w.y / 0.3)) / size;
        ball *= 1.0 - step(0.0, w.y) * smoothstep(1.32, 1.4, rr) * smoothstep(2.3, 2.2, rr);
      }
      col = mix(col, look, ball);
      spark *= 1.0 - ball;
      spark += (skin * 0.16 * lit * lit + u_c3 * 0.3 * gleam) * ball;
    }
    // Its moons.
    for (int j = 0; j < 2; j++) {
      float m = float(j);
      if (k < 1.5 || (k < 2.5 && m > 0.5)) continue;
      float a = t * (0.9 - 0.35 * m) + 3.0 * m + k;
      vec2 mo = v - size * (1.75 + 0.75 * m) * vec2(cos(a), 0.42 * sin(a));
      if (sin(a) < 0.0 && r < size) continue;
      float ms = 1.9 + 0.5 * m;
      float in2 = smoothstep(ms + 0.6, ms - 0.6, length(mo));
      col = mix(col, u_c3 * 0.3, in2);
      spark += u_c3 * 0.22 * in2;
    }
  }
  return col;
}
` }
