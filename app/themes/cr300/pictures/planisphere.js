// Planisphere: a wheel of the night sky, engraved and gilded, its pole at the controller's own
// wheel: turn that and the heavens go round. The figures drawn on it are of nobody's stars.
export default { fine: true, source: `
const float PL_RING = 88.0;
// Star n of ring k: its angle on the chart, how far out, and how bright.
vec3 starAt(float k, float n, float many) {
  vec2 h = hash22(vec2(mod(n, many), k * 7.0 + 3.0 + floor(u_seed)));
  float m = hash2(vec2(k + 11.0, mod(n, many) + 40.0 + floor(u_seed)));
  return vec3((n + 0.5 + 0.72 * (h.x - 0.5)) / many * TAU, (k + 0.5 + 0.7 * (h.y - 0.5)) * PL_RING, m);
}
float segAt(vec2 p, vec2 a, vec2 b) { vec2 q = p - a; vec2 d = b - a; return length(q - d * clamp(dot(q, d) / max(dot(d, d), 0.01), 0.0, 1.0)); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  float turned = 0.006 * t + 0.048 * u_move.y;
  float b = a + turned;
  vec2 q = r * vec2(cos(b), sin(b));
  const float DISK = ARC + 56.0;
  vec3 col;
  float fan = pow(abs(cos(a * 2.0 - 0.45 + 0.1 * sin(t * 0.07))), 8.0) + 0.5 * pow(abs(cos(a * 2.9 + 0.8)), 20.0);
  float brush = 0.8 + 0.2 * noise(vec2(r * 1.5, 3.0));
  if (r > DISK + 26.0) {
    // The case it turns in: walnut, waxed.
    vec2 w = p + 0.2 * g_pan;
    float grain = noise(vec2(w.x * 0.32 + 5.0 * noise(vec2(w.x * 0.016, w.y * 0.006)), w.y * 0.011));
    col = u_c5 * (0.12 + 0.34 * grain) * (0.75 + 0.35 * fbm3(w * 0.006));
    col *= 1.0 - 0.55 * exp(-(r - DISK - 26.0) / 9.0);
    col += u_c2 * 0.05 * smoothstep(1.4, 0.4, abs(r - DISK - 58.0));
  } else if (r > DISK) {
    // The brass ring round it, with the hours cut in it.
    float in_ = r - DISK;
    col = u_c2 * (0.055 + 0.17 * fan) * brush;
    col *= 1.0 - 0.6 * smoothstep(2.0, 0.5, min(in_, 26.0 - in_));
    float h = a / TAU * 288.0;
    float near = abs(fract(h + 0.5) - 0.5) / 288.0 * TAU * r;
    float n = floor(h + 0.5);
    float big = step(abs(mod(n, 12.0)), 0.5);
    float tick = smoothstep(1.3 + 0.6 * big, 0.5, near) * step(in_, 8.0 + 9.0 * big + 4.0 * step(abs(mod(n, 6.0)), 0.5)) * step(3.0, in_);
    col = mix(col, u_c0, 0.85 * tick);
    spark += u_c3 * 0.08 * fan * fan * brush * (1.0 - tick);
  } else {
    // The sky: deep blue, a cloud of the Milky Way across it, ruled in gold.
    float cloud = fbm(q * 0.0062 + own(1.0));
    col = mix(u_c0, u_c1, 0.32 + 0.4 * cloud);
    float way = (q.x * 0.56 + q.y * 0.83 + 210.0 * sin(q.x * 0.0024)) / 105.0;
    float milk = exp(-way * way) * smoothstep(0.34, 0.72, fbm(q * 0.013 + own(2.0)));
    col += u_c4 * 0.085 * milk;
    float gold = 0.0;
    float circ = abs(mod(r + 0.5 * PL_RING, PL_RING) - 0.5 * PL_RING);
    gold = max(gold, 0.42 * smoothstep(1.0, 0.25, circ));
    float ray = abs(fract(b / TAU * 24.0 + 0.5) - 0.5) / 24.0 * TAU * r;
    gold = max(gold, 0.34 * smoothstep(1.0, 0.25, ray));
    // The path of the sun, a circle set off from the pole, dashed.
    float ecl = length(q - 176.0 * vec2(cos(0.8), sin(0.8))) - 452.0;
    float dash = step(0.38, fract(atan(q.y - 126.0, q.x - 122.0) * 26.0));
    gold = max(gold, 0.6 * smoothstep(1.2, 0.35, abs(ecl)) * dash);
    // The rim of the chart, with the days of the year.
    float rim = DISK - r;
    float day = b / TAU * 365.0;
    float dn = abs(fract(day + 0.5) - 0.5) / 365.0 * TAU * r;
    float week = step(abs(mod(floor(day + 0.5), 5.0)), 0.5);
    float month = step(abs(mod(floor(day + 0.5), 30.0)), 0.5);
    gold = max(gold, 0.8 * smoothstep(1.1, 0.4, dn) * step(4.0, rim) * step(rim, 10.0 + 6.0 * week + 12.0 * month));
    gold = max(gold, 0.8 * smoothstep(1.1, 0.3, min(abs(rim - 34.0), abs(rim - 3.0))));
    float shown = smoothstep(38.0, 44.0, rim);
    // The stars, and the figures: each star is joined to one or two of those next to it.
    vec3 stars = vec3(0.0);
    vec3 fire = vec3(0.0);
    float k0 = floor(r / PL_RING);
    for (int j = -1; j <= 1; j++) {
      float k = k0 + float(j);
      if (k < 1.0) continue;
      float many = floor(5.0 + 3.6 * k);
      float n0 = floor(b / TAU * many);
      for (int i = -1; i <= 1; i++) {
        float n = n0 + float(i);
        vec3 s = starAt(k, n, many);
        vec2 at = s.y * vec2(cos(s.x), sin(s.x));
        float e = distance(q, at);
        float R = 1.3 + 3.0 * s.z * s.z * s.z;
        float tw = 0.82 + 0.18 * sin(t * (0.6 + 1.6 * s.z) + 40.0 * s.x);
        // A star of the first size has points to it, as they are drawn on charts.
        vec2 g = q - at;
        float point = step(0.8, s.z) * max(smoothstep(1.0, 0.0, abs(g.x) * 0.9 + abs(g.y) * 0.085), smoothstep(1.0, 0.0, abs(g.y) * 0.9 + abs(g.x) * 0.085));
        float body = max(smoothstep(R + 0.6, R - 0.6, e), 0.8 * point);
        stars += u_c3 * 0.3 * body * tw;
        fire += u_c3 * (0.5 * body + 0.05 * exp(-e / 7.0) * s.z) * tw;
        gold = max(gold, 0.75 * step(0.62, s.z) * smoothstep(1.0, 0.2, abs(e - R - 4.2)) * shown);
        // Its links: on to the next round the ring, and out to the ring beyond.
        float link = hash2(vec2(mod(n, many) + 5.0, k + 70.0 + floor(u_seed)));
        if (link < 0.56) {
          vec3 o = starAt(k, n + 1.0, many);
          vec2 to = o.y * vec2(cos(o.x), sin(o.x));
          float l = segAt(q, at, to);
          float clear = smoothstep(7.0, 11.0, min(e, distance(q, to)));
          gold = max(gold, 0.72 * smoothstep(1.15, 0.35, l) * clear);
        }
        if (link > 0.36) {
          float more = floor(5.0 + 3.6 * (k + 1.0));
          vec3 o = starAt(k + 1.0, floor(s.x / TAU * more), more);
          vec2 to = o.y * vec2(cos(o.x), sin(o.x));
          float l = segAt(q, at, to);
          float clear = smoothstep(7.0, 11.0, min(e, distance(q, to)));
          gold = max(gold, 0.72 * smoothstep(1.15, 0.35, l) * clear);
        }
      }
    }
    // Small stars, without number.
    vec2 g = q / 11.0;
    vec2 cell = floor(g);
    vec2 h = hash22(cell);
    float small = step(0.8 - 0.3 * milk, h.x) * smoothstep(0.1, 0.02, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0))) * (0.3 + 0.7 * h.y);
    col += u_c2 * 0.24 * gold * (0.62 + 0.6 * fan);
    spark += u_c2 * 0.09 * gold * fan;
    col += stars * shown + u_c3 * 0.09 * small * shown;
    spark += (fire * 0.75 + u_c3 * 0.22 * small) * shown;
    col *= 1.0 - 0.35 * exp(-rim / 5.0);
  }
  return col * (1.0 + 0.25 * u_move.w);
}
` }
