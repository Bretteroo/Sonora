// Blue Hour: a mountain lake with no wind on it, and one window lit on the far side.
export default { kit: true, source: `
// A range of peaks at that depth: how far below its skyline a place is, how far below the top of the peak it is on,
// and which face of that peak it is on (to 1 for the one in the light).
vec3 bhRange(vec2 p, float f) {
  float top = 999.0;
  vec2 of = vec2(0.0);
  float rough = 15.0 * (fbm(vec2(p.x * 0.03 + 9.0 * f, 2.0)) - 0.5);
  for (int i = 0; i < 6; i++) {
    float k = float(i);
    vec2 h = hash22(vec2(k + 3.0, 7.0 + 5.0 * f));
    vec2 c = vec2(-40.0 + 168.0 * k + 90.0 * h.x, mix(96.0, 172.0, h.y) + 52.0 * f);
    float slope = mix(0.52, 0.86, hash1(k + 11.0 * f)) - 0.2 * f;
    float e = p.x - c.x;
    float y = c.y + abs(e) * slope * (0.86 + 0.3 * noise(vec2(e * 0.03, k)));
    if (y < top) { top = y; of = c; }
  }
  top += rough;
  float d = p.y - of.y;
  float line = of.x + 20.0 * sin(d * 0.055 + of.x) * smoothstep(0.0, 40.0, d) + 0.22 * d + 24.0 * (noise(vec2(d * 0.06, of.x)) - 0.5);
  return vec3(p.y - top, d, smoothstep(4.0, -4.0, p.x - line));
}
vec3 bhLand(vec2 p) {
  float y = p.y;
  vec3 col = mix(u_c1, u_c2, smoothstep(0.0, 200.0, y));
  col = mix(col, u_c3, 0.6 * smoothstep(120.0, 262.0, y));
  col += u_c4 * 0.035 * smoothstep(170.0, 262.0, y) * exp(-pow((p.x - 240.0) / 230.0, 2.0));
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    vec3 m = bhRange(p, f);
    if (m.x < 0.0) continue;
    // Rock shows through the snow more the lower down, in streaks that run with the slope.
    float streak = fbm(vec2((p.x + (m.z > 0.5 ? 0.7 : -0.7) * m.y) * 0.06, m.y * 0.016 + 5.0 * f));
    float snow = smoothstep(0.62, 0.4, streak + 0.0052 * m.y - 0.12) * (1.0 - 0.35 * f);
    vec3 rock = mix(u_c1, u_c0, 0.3 + 0.2 * f);
    vec3 white = mix(mix(u_c1, u_c2, 0.75), mix(u_c2, u_c3, 0.95), m.z);
    vec3 hill = mix(rock * (0.8 + 0.5 * m.z), white, snow);
    hill = mix(hill, mix(u_c2, u_c3, 0.3), (0.34 - 0.12 * f) + 0.4 * smoothstep(60.0, 170.0, m.y));
    col = mix(col, hill, smoothstep(0.0, 1.2, m.x));
  }
  // The trees along the shore.
  float k = floor(p.x / 5.0);
  float tall = 5.0 + 13.0 * hash1(k + 3.0) * smoothstep(0.3, 0.7, noise(vec2(p.x * 0.011, 4.0)));
  float tree = 262.0 - tall + abs(fract(p.x / 5.0) - 0.5) * 2.0 * tall;
  col = mix(col, u_c0 * 1.2, smoothstep(-0.6, 0.6, y - min(tree, 259.0)));
  return col;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float SHORE = 263.0;
  vec3 col;
  vec2 lamp = vec2(196.0, 257.5);
  if (p.y < SHORE) {
    col = bhLand(p);
    vec4 s = cells(p / 34.0, 1.0);
    spark = vec3(0.8, 0.9, 1.0) * step(0.7, hash2(s.zw)) * smoothstep(0.03, 0.01, s.x) * smoothstep(120.0, 10.0, p.y) * (0.1 + 0.6 * pow(hash2(s.zw + 5.0), 4.0));
    vec2 e = abs(p - lamp);
    spark += u_c4 * (0.85 * step(max(e.x - 0.5, e.y), 1.3) + 0.12 * exp(-length(p - lamp) / 5.0));
  } else {
    float d = p.y - SHORE;
    float still_ = 0.25 + 0.9 * smoothstep(0.45, 0.7, noise(vec2(p.x * 0.004, d * 0.06 + 3.0)));
    float ripple = (noise(vec2(p.x * 0.03, d * 0.55 + 7.0)) - 0.5) * (1.0 + d * 0.05) * still_;
    vec2 q = vec2(p.x + 3.0 * ripple, SHORE - d * 0.94 + 5.0 * ripple);
    col = bhLand(q) * mix(0.82, 0.52, clamp(d / 190.0, 0.0, 1.0));
    col = mix(col, u_c3 * 0.6, 0.5 * smoothstep(3.0, 0.0, d));
    spark = u_c4 * 0.5 * exp(-pow((q.x - lamp.x) / 1.6, 2.0)) * smoothstep(56.0, 0.0, d) * (0.35 + 0.9 * step(0.45, noise(vec2(3.0, d * 0.7))));
  }
  return col;
}
` }
