// Reuleaux: shapes that are as wide one way as every other, like a circle, and are not circles. Any of
// them would do for a roller, or a manhole cover, or a coin.
export default { kit: true, source: `
// One with n sides, n odd, w wide: each side is a part of a circle about the corner across from it.
float rxShape(vec2 q, float w, float n, float a) {
  float far = 0.0;
  float c = 0.5 * w / cos(1.5707963 / n);
  for (int i = 0; i < 7; i++) {
    if (float(i) > n - 0.5) break;
    float b = a + TAU * float(i) / n;
    far = max(far, distance(q, c * vec2(cos(b), sin(b))));
  }
  return far - w;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = u_c0 * (0.985 + 0.02 * noise(p * 0.8));
  for (int i = 0; i < 28; i++) {
    float k = float(i);
    vec2 h = hash22(vec2(k * 2.3 + 1.0, 9.0));
    // Seven across and four down, each strayed some way from its place, and large and small by turns.
    vec2 c = vec2(mod(k, 7.0), floor(k / 7.0));
    vec2 at = vec2(32.0 + 124.0 * c.x + 62.0 * mod(c.y, 2.0), 40.0 + 122.0 * c.y) + vec2(74.0, 66.0) * (h - 0.5);
    float w = mod(c.x + 2.0 * c.y, 3.0) < 0.5 ? 118.0 + 40.0 * h.y : 46.0 + 46.0 * h.x;
    float n = hash1(k * 1.9 + 5.0) < 0.8 ? 3.0 : 5.0;
    vec2 q = p - at;
    if (dot(q, q) > w * w) continue;
    float a = TAU * hash1(k + 31.0);
    float d = rxShape(q, w, n, a);
    vec3 hue = pal(1.0 + floor(4.99 * hash1(k * 3.1 + 8.0)));
    float kind = hash1(k * 1.3 + 14.0);
    if (kind < 0.68) {
      // Printed one over another, so that two make a third color.
      col = mix(col, col * mix(hue, vec3(1.0), 0.1), smoothstep(0.5, -0.5, d));
      if (kind < 0.2) col = mix(col, u_c0, smoothstep(0.5, -0.5, rxShape(q, w * 0.46, n, a)));
    } else {
      for (int j = 0; j < 4; j++) pen(col, spark, hue, hair(rxShape(q, w * (1.0 - 0.2 * float(j)), n, a), 0.95), 0.14, p.x);
    }
  }
  return col;
}
` }
