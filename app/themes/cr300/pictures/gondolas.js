// Gondolas: a clear cold day in the mountains and the lift running: bright little cabins going up
// on the one side and coming down on the other, over the firs, with nobody in any hurry.
export default { fine: true, source: `
vec3 cabin(float k) { k = floor(mod(k, 5.0)); return k < 0.5 ? u_c4 : k < 1.5 ? u_c5 : k < 2.5 ? vec3(0.1, 0.45, 0.8) : k < 3.5 ? vec3(0.1, 0.62, 0.52) : vec3(0.86, 0.22, 0.48); }
// The line of a range: peaks of several sizes, one within another.
float crag(float x, float k) {
  float y = 0.0;
  float a = 1.0;
  float w = 1.0;
  for (int i = 0; i < 4; i++) {
    float n = x * w + 7.3 * k + 3.1 * float(i);
    float c = floor(n);
    float f = fract(n);
    y += a * mix(hash2(vec2(c, k + 5.0)), hash2(vec2(c + 1.0, k + 5.0)), f);
    a *= 0.46;
    w *= 2.1;
  }
  return y / 1.8;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 s = p + 0.05 * g_pan;
  vec3 col = mix(u_c1, u_c0, smoothstep(-40.0, 300.0, s.y));
  float cloud = fbm(s * vec2(0.0048, 0.0125) + vec2(-0.012 * t, 0.0) + own(1.0));
  col = mix(col, vec3(1.0), 0.75 * smoothstep(0.5, 0.72, cloud));
  // Three ranges, the far one palest, each with its snow and its shaded side.
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 q = p + (0.08 + 0.1 * k) * g_pan * vec2(1.0, 0.5);
    float x = q.x * (0.0052 - 0.0009 * k) + own(3.0 + k).x;
    float y = 62.0 + 76.0 * k + (190.0 - 34.0 * k) * (1.0 - crag(x, k));
    float d = q.y - y;
    float in_ = smoothstep(-0.8, 0.8, d);
    // Which way the slope faces is what the line is doing just above.
    float lean = crag(x - 0.02 - 0.0006 * d, k) - crag(x + 0.02 - 0.0006 * d, k);
    float rough = fbm3(vec2(q.x * 0.03 + 0.018 * d, d * 0.021) + 5.0 * k);
    float shade = smoothstep(-0.035, 0.05, lean + 0.09 * (rough - 0.5));
    vec3 snow = mix(vec3(1.0), mix(u_c1, u_c2, 0.42), 0.85 * shade);
    vec3 rock = mix(u_c2, u_c0, 0.15 + 0.2 * (1.0 - shade));
    float bare = smoothstep(0.5, 0.66, rough + 0.0022 * d - 0.16) * (0.55 + 0.45 * shade);
    vec3 look = mix(snow, rock, 0.8 * bare);
    look = mix(look, mix(u_c1, u_c0, 0.55), 0.56 - 0.23 * k + 0.25 * smoothstep(20.0, 170.0, d));
    col = mix(col, look, in_);
  }
  // The near slope, white, with firs all down it.
  vec2 q = p + 0.36 * g_pan * vec2(1.0, 0.5);
  float hill = 372.0 - 0.16 * (q.x - 400.0) + 15.0 * sin(q.x * 0.0082 + 1.0);
  for (int j = 0; j < 3; j++) {
    float k = float(j);
    float gap = 23.0 + 7.0 * k;
    float base = hill + 17.0 * k * k + 9.0 * k;
    float n = floor(q.x / gap);
    col = mix(col, mix(vec3(1.0), u_c1, 0.18 + 0.14 * noise(q * vec2(0.012, 0.04))), smoothstep(-1.0, 1.0, q.y - base + 5.0));
    for (int i = -1; i <= 1; i++) {
      float m = n + float(i);
      vec2 h = hash22(vec2(m + 40.0, k + 3.0 + floor(u_seed)));
      if (h.x < 0.2 + 0.1 * k) continue;
      float x = (m + 0.5 + 0.55 * (h.y - 0.5)) * gap;
      float foot = 372.0 - 0.16 * (x - 400.0) + 15.0 * sin(x * 0.0082 + 1.0) + 17.0 * k * k + 9.0 * k + 3.0;
      float tall = (31.0 + 17.0 * k) * (0.7 + 0.6 * h.y);
      float u = (foot - q.y) / tall;
      if (u < 0.0 || u > 1.0) continue;
      float tier = fract(u * 5.0);
      float wide = tall * 0.27 * (1.0 - u) * (0.72 + 0.5 * (1.0 - tier));
      float dx = q.x - x - 0.5 * sin(t * 0.8 + m) * u;
      float in_ = smoothstep(0.8, -0.8, abs(dx) - wide);
      vec3 green = mix(u_c3, u_c1, 0.38 - 0.16 * k) * (1.0 - 0.1 * smoothstep(0.0, wide, dx));
      float white = smoothstep(0.4, 0.75, tier + 0.35 * noise(q * 0.4) - 0.14 - 0.2 * dx / max(wide, 1.0));
      col = mix(col, mix(green, vec3(1.0), 0.9 * white), in_);
    }
  }
  // The lift: towers, two ropes, and the cabins hung from them.
  vec2 g = p + 0.5 * g_pan * vec2(1.0, 0.5);
  float slope = -0.27;
  for (int i = 0; i < 3; i++) {
    float x = 46.0 + 330.0 * float(i);
    float y = 262.0 + slope * (x - 400.0);
    vec2 d = g - vec2(x, y);
    float mast = max(abs(d.x) - 3.2 - 0.022 * d.y, max(-d.y - 9.0, d.y - 190.0));
    col = mix(col, mix(u_c2, vec3(1.0), 0.32 - 0.05 * d.x), smoothstep(0.8, -0.8, mast));
    float arm = max(abs(d.y + 6.0) - 2.6, abs(d.x) - 33.0);
    col = mix(col, mix(u_c2, vec3(1.0), 0.25), smoothstep(0.8, -0.8, arm));
  }
  for (int j = 0; j < 2; j++) {
    float back = j == 0 ? 1.0 : 0.0;           // the far rope first, coming down
    vec2 off = back > 0.5 ? vec2(23.0, -7.0) : vec2(-23.0, 5.0);
    float size = back > 0.5 ? 0.82 : 1.0;
    vec2 m = g - off;
    // Between one tower and the next it hangs a little.
    float span = (m.x - 46.0) / 330.0;
    float f = fract(span);
    float sag = 15.0 * 4.0 * f * (1.0 - f);
    float line = 256.0 + slope * (m.x - 400.0) + sag;
    col = mix(col, mix(u_c2 * 0.72, u_c1, 0.3 * back), smoothstep(1.4, 0.5, abs(m.y - line)));
    float pace = (back > 0.5 ? -1.0 : 1.0) * 17.0 * t;
    const float GAP = 172.0;
    float n = floor((m.x - pace) / GAP);
    for (int i = 0; i < 2; i++) {
      float c = n + (i == 0 ? 0.0 : fract((m.x - pace) / GAP) > 0.5 ? 1.0 : -1.0);
      float x = (c + 0.5) * GAP + pace;
      float sf = fract((x - 46.0) / 330.0);
      float y = 256.0 + slope * (x - 400.0) + 60.0 * sf * (1.0 - sf);
      vec2 e = m - vec2(x, y);
      if (abs(e.x) > 46.0 || e.y < -8.0 || e.y > 92.0) continue;
      e = turn(e, 0.05 * sin(t * 1.1 + 2.0 * c) + 0.02) / size;
      // The hanger, the cabin, its windows with the sky in them, skis in the rack, heads inside.
      float rod = min(max(abs(e.x) - 1.6, max(-e.y, e.y - 27.0)), max(abs(e.x) - 7.0, abs(e.y) - 2.4));
      col = mix(col, u_c2 * 0.72, smoothstep(0.7, -0.7, rod));
      vec2 b = e - vec2(0.0, 47.0);
      float body = length(max(abs(b) - vec2(15.0 - 0.07 * b.y, 13.0), 0.0)) - 8.0;
      vec3 hue = mix(cabin(c + 2.0 * back + 3.0), u_c1, 0.22 * back);
      vec3 look = hue * (1.03 - 0.13 * smoothstep(-16.0, 20.0, b.x));
      look = mix(look, vec3(1.0), 0.85 * smoothstep(0.7, -0.7, abs(b.y - 5.5) - 1.3));
      float glass = length(max(abs(b + vec2(0.0, 6.0)) - vec2(14.0, 5.5), 0.0)) - 3.0;
      vec3 pane = mix(mix(u_c1, u_c2, 0.3), vec3(1.0), 0.3 + 0.5 * smoothstep(1.5, -1.5, abs(b.x + 0.6 * b.y + 3.0) - 3.5));
      vec2 o = hash22(vec2(c, 5.0 + back));
      for (int h = 0; h < 2; h++) {
        vec2 w = b - vec2(h == 0 ? -6.5 : 6.0, -1.5);
        float head = min(length(w + vec2(0.0, 3.0)) - 3.0, max(abs(w.x) - 4.4, max(-w.y - 0.5, w.y - 5.0)));
        float on = step(0.35, h == 0 ? o.x : o.y);
        pane = mix(pane, mix(cabin(c + 7.0 * float(h) + 1.0), u_c2, 0.35), 0.75 * on * smoothstep(0.7, -0.7, head));
      }
      look = mix(look, pane, smoothstep(0.7, -0.7, glass));
      look = mix(look, hue * 0.9, smoothstep(0.7, -0.7, abs(b.x) - 0.9) * step(b.y, 3.0));
      look *= 1.0 - 0.16 * smoothstep(-2.0, 0.0, body);
      float ski = max(abs(abs(b.x - 24.5) - 1.6) - 0.8, abs(b.y - 1.0) - 15.0);
      col = mix(col, cabin(c + 1.0), smoothstep(0.6, -0.6, ski) * (1.0 - back));
      col = mix(col, look, smoothstep(0.7, -0.7, body));
      float roof = max(abs(b.x) - 13.0, abs(b.y + 21.0) - 1.6 - 1.3 * sqrt(max(1.0 - pow(b.x / 13.0, 2.0), 0.0)));
      col = mix(col, vec3(1.0), smoothstep(0.7, -0.7, roof));
    }
  }
  return mix(col, u_c0, 0.52 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
