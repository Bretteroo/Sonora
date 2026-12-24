// Kites: a good steady wind off the sea, and everyone out on the sand: diamonds, deltas, and great
// six-sided ones, dipping and climbing, their tails streaming out behind them.
export default { fine: true, source: `
vec3 sail(float k) { k = floor(mod(k, 5.0)); return k < 0.5 ? u_c2 : k < 1.5 ? u_c3 : k < 2.5 ? u_c4 : k < 3.5 ? u_c5 : vec3(0.98, 0.52, 0.66); }
// Where kite k is, and how it leans.
vec3 kiteAt(float k, float t) {
  vec2 h = hash22(vec2(k + 1.0, 5.0 + floor(u_seed)));
  float a = t * (0.16 + 0.1 * h.x) + 7.0 * h.y;
  float b = t * (0.23 + 0.12 * h.y) + 5.0 * h.x;
  float x = 60.0 + 700.0 * fract(0.618 * k + 0.2 * h.x) + 44.0 * sin(a) + 16.0 * sin(2.3 * b);
  float y = 70.0 + 215.0 * fract(0.38 * k + 0.31 * h.y + 0.1) + 24.0 * sin(b + 1.0) + 9.0 * sin(3.1 * a);
  float lean = -0.42 + 0.3 * cos(a) + 0.13 * sin(5.0 * b);
  return vec3(x, y, lean);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.15 * g_pan;
  float y = q.y / H;
  vec3 col = mix(u_c1, u_c0, smoothstep(-0.05, 0.82, y + 0.06 * sin(q.x * 0.004)));
  // High thin cloud, and lower ones going over.
  float high = fbm(q * vec2(0.0042, 0.013) + vec2(-0.012 * t, 0.0) + own(1.0));
  col = mix(col, vec3(1.0), 0.5 * smoothstep(0.46, 0.8, high) * smoothstep(0.9, 0.2, y));
  vec2 c = q * vec2(0.0065, 0.0125) + vec2(-0.03 * t, 0.0) + own(2.0);
  float puff = fbm(c + 0.35 * vec2(fbm3(c * 1.9 + 3.0), 0.0));
  float in0 = smoothstep(0.55, 0.64, puff - 0.42 * abs(y - 0.42));
  float under = fbm(c + vec2(0.05, -0.09));
  col = mix(col, mix(u_c0, vec3(1.0), smoothstep(-0.07, 0.07, under - puff + 0.03)), 0.86 * in0);
  // The sea, and the sand with the wind on it.
  float sea = 371.0;
  if (q.y > sea) {
    float d = q.y - sea;
    vec3 water = mix(mix(u_c1, u_c4, 0.32), u_c0, 0.3 + 0.35 * noise(vec2(q.x * 0.03, d * 0.5 + 0.3 * t)));
    water = mix(water, vec3(1.0), 0.6 * smoothstep(0.7, 0.86, noise(vec2(q.x * 0.02 + 3.0, d * 0.34 + 0.35 * t))));
    float beach = 407.0 + 6.0 * sin(q.x * 0.011) + 2.5 * sin(t * 0.7 + q.x * 0.02);
    vec3 sand = mix(u_c3, vec3(1.0), 0.72) * (0.965 + 0.05 * noise(q * vec2(0.03, 0.4)));
    col = mix(water, sand, smoothstep(-1.0, 1.0, q.y - beach));
    col = mix(col, vec3(1.0), 0.85 * smoothstep(3.0, 0.5, abs(q.y - beach + 1.0)));
  }
  // The kites, the far ones first.
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    vec2 h = hash22(vec2(k + 1.0, 5.0 + floor(u_seed)));
    float size = 13.0 + 3.6 * k;
    vec3 at = kiteAt(k, t);
    vec2 g = (0.15 + 0.06 * k) * g_pan;
    vec2 m = p + g - at.xy;
    vec3 hue = sail(k + floor(5.0 * h.x));
    vec3 other = sail(k + floor(5.0 * h.x) + 1.0 + floor(3.0 * h.y));
    float kind = mod(k + floor(3.0 * h.x), 3.0);
    // Its string, sagging away down to whoever has hold of it.
    vec2 hand = vec2(at.x + 170.0 - 40.0 * h.x, 425.0) - at.xy;
    float u = clamp(m.y / hand.y, 0.0, 1.0);
    float line = hand.x * (0.55 * u + 0.45 * u * u) - m.x;
    float slope = hand.x * (0.55 + 0.9 * u) / hand.y;
    col = mix(col, u_c5 * 0.5, 0.34 * smoothstep(1.0, 0.2, abs(line) / sqrt(1.0 + slope * slope)) * step(0.0, m.y) * step(m.y, hand.y));
    if (abs(m.x) > 13.0 * size || abs(m.y) > 13.0 * size) continue;
    vec2 e = turn(m, -at.z) / size;
    // The tail: it goes where the kite has just been, and the wind runs along it.
    float foot = kind < 0.5 ? 1.5 : kind < 1.5 ? 0.62 : 1.05;
    float s = e.y - foot;
    if (s > 0.0 && s < 6.6) {
      for (int j = 0; j < 2; j++) {
        float o = float(j) * 2.0 - 1.0;
        if (kind < 0.5 && j > 0) break;
        float x = (kind < 0.5 ? 0.0 : 0.34 * o) - 0.0765 * s * s + 0.05 * s * s * sin(1.3 * s - 2.6 * t + 4.0 * k + 0.6 * o);
        x += 0.1 * s * sin(2.4 * s - 4.0 * t + k);
        float wide = (kind < 0.5 ? 0.045 : 0.15) * (1.0 - 0.1 * s);
        float twist = 0.6 + 0.4 * cos(2.4 * s - 4.0 * t + k + o);
        vec3 band = mod(floor(s * 1.2), 2.0) < 0.5 ? hue : other;
        col = mix(col, band * (0.9 + 0.16 * twist), smoothstep(0.035, -0.035, abs(e.x - x) - wide * (kind < 0.5 ? 1.0 : twist)));
        if (kind < 0.5) {
          // A diamond has bows tied along it.
          float n = floor(s / 0.95 + 0.5);
          float v = 0.95 * n;
          float bx = v * v * (0.05 * sin(1.3 * v - 2.6 * t + 4.0 * k - 0.6) - 0.0765) + 0.1 * v * sin(2.4 * v - 4.0 * t + k);
          vec2 b = vec2(e.x - bx, s - v);
          b = turn(b, 0.5 * sin(3.0 * t + 2.0 * n + k));
          float bow = max(abs(b.y) - 0.62 * abs(b.x) - 0.02, abs(b.x) - 0.27);
          col = mix(col, mod(n, 2.0) < 0.5 ? other : hue, smoothstep(0.04, -0.04, bow) * step(0.5, n) * step(n, 6.4));
        }
      }
    }
    // The sail.
    float d;
    vec3 look;
    float side = e.x > 0.0 ? 1.0 : 0.0;
    if (kind < 0.5) {
      d = e.y < -0.12 ? abs(e.x) / 0.84 + (-e.y - 0.12) / 0.83 - 1.0 : abs(e.x) / 0.84 + (e.y + 0.12) / 1.62 - 1.0;
      d *= 0.62;
      look = (side > 0.5) == (e.y > -0.12) ? hue : other;
      look = mix(look, u_c5 * 0.6, 0.5 * smoothstep(0.045, 0.015, min(abs(e.x), abs(e.y + 0.12))));
    } else if (kind < 1.5) {
      // A delta: wide wings, swept back.
      float up = e.y + 0.72;
      d = max(max(abs(e.x) * 0.55 - up * 0.84, e.y - 0.62 + 0.2 * abs(e.x) - 0.16 * cos(e.x * 5.0)), abs(e.x) - 1.5) * 0.8;
      look = mod(floor(abs(e.x) * 2.6 + 0.2), 2.0) < 0.5 ? hue : other;
      look = mix(look, u_c5 * 0.6, 0.5 * smoothstep(0.04, 0.01, abs(e.x)));
    } else {
      // Six sides, tall, with a disk painted on it.
      d = max(max(abs(e.x) - 0.84, abs(e.x) * 0.42 + abs(e.y) - 1.28), abs(e.y) - 1.28) * 0.92;
      look = mix(vec3(0.99, 0.97, 0.93), hue, smoothstep(0.03, -0.03, length(e) - 0.5));
      look = mix(look, other, step(0.86, abs(e.y) + 0.12 * abs(e.x)));
      look = mix(look, u_c5 * 0.6, 0.4 * smoothstep(0.035, 0.01, min(abs(e.x), abs(abs(e.y) - 0.72))) * step(0.03, abs(length(e) - 0.5)));
    }
    // It bellies in the wind, and the light comes through it.
    float belly = 0.94 + 0.13 * smoothstep(-1.0, 0.6, -e.x * 0.8 - e.y * 0.5) + 0.04 * sin(9.0 * e.y + 7.0 * t + k) * smoothstep(0.2, 0.9, abs(e.x));
    look = clamp(look * belly, 0.0, 1.0);
    look *= 1.0 - 0.18 * smoothstep(-0.07, 0.0, d);
    col = mix(col, look, smoothstep(0.9, -0.9, d * size));
  }
  return mix(col, u_c0, 0.48 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
