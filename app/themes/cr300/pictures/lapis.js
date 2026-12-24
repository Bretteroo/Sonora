// Lapis: the blue that painters ground up for robes, with fool's gold in it.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p / 130.0;
  vec2 w = vec2(fbm(q * 1.3 + 2.0), fbm(q * 1.3 + 7.0)) - 0.5;
  float a = fbm(q * 1.6 + 2.4 * w);
  float b = fbm(q * 5.0 + 3.0 * w + 9.0);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.28, 0.62, a));
  col = mix(col, u_c2, 0.85 * smoothstep(0.45, 0.8, 0.5 * a + 0.5 * b));
  col *= 0.7 + 0.55 * noise(p * 0.34);
  // White wisps of calcite.
  float wisp = smoothstep(0.9, 1.0, vein(q * vec2(0.8, 1.5) + 1.4 * w + 4.0)) * smoothstep(0.5, 0.8, fbm3(q * 1.2 + 19.0));
  col = mix(col, u_c4 * 0.45, 0.6 * wisp * (0.4 + 0.6 * noise(p * 0.2)));
  // The gold gathers in drifts.
  float drift = smoothstep(0.42, 0.78, fbm(q * 1.5 + 1.8 * w + 25.0));
  for (int i = 0; i < 3; i++) {
    float s = 4.6 + 4.4 * float(i);
    vec4 c = cells(p / s + 13.0 * float(i), 0.9);
    vec2 h = hash22(c.zw + 5.0 + float(i));
    float fleck = step(1.0 - 0.34 * drift * (1.0 - 0.24 * float(i)), h.x) * step(c.x, 0.12 + 0.24 * h.y * h.y);
    spark += u_c3 * fleck * (0.22 + 0.5 * hash2(c.zw + 41.0));
  }
  return col;
}
` }
