// Galaxy Granite: black granite from Andhra Pradesh, polished, with bronze in it like stars.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec4 g = cells(p / 7.0, 1.0);
  float grain = hash2(g.zw);
  vec3 col = mix(u_c0, u_c1, grain) * (0.7 + 0.5 * smoothstep(0.0, 0.3, g.y - g.x));
  col = mix(col, u_c2, 0.6 * step(0.86, grain) * noise(p * 0.6));
  float drift = 0.35 + 0.65 * smoothstep(0.35, 0.7, fbm3(p * 0.006 + 4.0));
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float s = 9.0 + 11.0 * f;
    vec4 c = cells(p / s + 17.0 * f, 0.9);
    vec2 h = hash22(c.zw + 3.0 + f);
    float there = step(0.8 - 0.14 * drift, h.x);
    // Each fleck is a small flat crystal, and shines or not as it lies.
    vec2 e = turn(p / s - c.zw, 6.28 * h.y);
    float R = (0.05 + 0.13 * h.y * h.y);
    float shape = step(c.x, R * (0.75 + 0.5 * noise(p * 0.8)));
    float shine = pow(hash2(c.zw + 21.0), 2.2);
    vec3 hue = mix(u_c3, u_c4, step(0.86, hash2(c.zw + 33.0)));
    spark += there * hue * (shape * (0.08 + 0.72 * shine) + 0.1 * shine * exp(-c.x * c.x * 60.0));
  }
  col += u_c5 * 0.012 * smoothstep(230.0, 0.0, abs(p.x * 0.7 + p.y - 210.0));
  return col;
}
` }
