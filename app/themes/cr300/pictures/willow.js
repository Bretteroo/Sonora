// Willow: boughs that grow by the river, printed in three greens for a bedroom in 1887.
export default { kit: true, source: `
void wiLeaf(inout vec3 col, vec2 p, vec2 a, vec2 b, float w, float tone) {
  float d = leaf(p, a, b, w);
  if (d > 1.6) return;
  vec2 e = normalize(b - a);
  float x = dot(p - a, vec2(-e.y, e.x));
  col = mix(col, u_c0, smoothstep(1.6, 0.9, d));
  vec3 c = mix(u_c2, u_c3, tone + (x > 0.0 ? 0.24 : 0.0));
  c = mix(c, u_c1, 0.75 * smoothstep(0.75, 0.3, abs(x)));
  col = mix(col, c, smoothstep(0.35, -0.35, d));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = u_c0 * (0.985 + 0.025 * noise(p * 0.7));
  // Dots, to fill the ground.
  vec2 z = mod(p, vec2(9.0, 10.0)) - vec2(4.5, 5.0);
  col = mix(col, u_c1, 0.8 * step(length(z), 1.0));
  // Stems wander down, each with its leaves, those of one lying over the last.
  for (int k = 0; k < 2; k++) {
    float f = float(k);
    float wide = 92.0;
    float x0 = floor((p.x + 46.0 * f) / wide + 0.5);
    for (int j = -1; j <= 1; j++) {
      float n = x0 + float(j);
      float h = hash1(n * 2.0 + f + 9.0);
      float base = n * wide - 46.0 * f;
      float y = p.y + 200.0 * h;
      float swing = 24.0 * sin(y * 0.0135 + 5.0 * h) + 8.0 * sin(y * 0.031 + 9.0 * h);
      float x = p.x - base - swing;
      if (abs(x) > 62.0) continue;
      float slope = 24.0 * 0.0135 * cos(y * 0.0135 + 5.0 * h) + 8.0 * 0.031 * cos(y * 0.031 + 9.0 * h);
      float stem = abs(x) / sqrt(1.0 + slope * slope);
      col = mix(col, u_c0, step(stem, 2.0));
      col = mix(col, u_c4, step(stem, 1.0));
      float s = floor(y / 25.0);
      for (int i = -2; i <= 1; i++) {
        float m = s + float(i);
        vec2 r = hash22(vec2(m, n + 7.0 * f));
        float at = (m + 0.5) * 25.0;
        float cx = base + 24.0 * sin(at * 0.0135 + 5.0 * h) + 8.0 * sin(at * 0.031 + 9.0 * h);
        vec2 a = vec2(cx, at - 200.0 * h);
        float side = mod(m, 2.0) < 0.5 ? 1.0 : -1.0;
        vec2 to = vec2(side * (24.0 + 14.0 * r.x), 34.0 + 13.0 * r.y);
        wiLeaf(col, p, a, a + to, 4.9, 0.1 + 0.4 * r.x + 0.16 * f);
        wiLeaf(col, p, a + vec2(0.0, 11.0), a + vec2(-to.x * 0.8, to.y * 0.95 + 11.0), 4.4, 0.05 + 0.4 * r.y + 0.16 * f);
      }
    }
  }
  return col;
}
` }
