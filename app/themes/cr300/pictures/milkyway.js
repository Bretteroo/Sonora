// Milky Way: the galaxy edge on, from the inside, over a hill with one tree on it.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = turn(p - vec2(330.0, 190.0), 0.62);
  float bulge = exp(-pow((q.x + 60.0) / 210.0, 2.0));
  float d = q.y + 26.0 * (fbm3(vec2(q.x * 0.006, 3.0)) - 0.5);
  float band = exp(-pow(d / (64.0 + 46.0 * bulge), 2.0));
  float cloud = fbm(p * 0.011 + 0.9 * vec2(fbm3(p * 0.017), fbm3(p * 0.017 + 5.0)));
  // Dust lies down the middle of it, in lanes.
  float dust = smoothstep(0.42, 0.7, fbm(vec2(q.x * 0.011, q.y * 0.026) + 1.4 * vec2(fbm3(q * 0.012), fbm3(q * 0.012 + 8.0)))) * exp(-pow((d - 6.0) / 46.0, 2.0));
  float glow = band * (0.35 + 1.1 * cloud);
  vec3 col = mix(u_c0, u_c1, 0.35 + 0.65 * smoothstep(500.0, 0.0, abs(q.y)));
  col += mix(u_c2, u_c3, bulge) * 0.42 * glow;
  col += u_c4 * 0.13 * glow * glow * bulge;
  col *= 1.0 - 0.82 * dust;
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    float s = 4.2 + 5.5 * f;
    vec4 c = cells(p / s + 19.0 * f, 1.0);
    vec2 h = hash22(c.zw + 3.0 + f);
    float m = hash2(c.zw + 40.0);
    vec3 hue = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.82, 0.64), h.y);
    spark += hue * step(0.93 - 0.42 * glow * (1.0 - 0.8 * dust), h.x) * smoothstep(0.75 / s, 0.15 / s, c.x) * (0.06 + 0.1 * f * m + 0.5 * pow(m, 9.0));
  }
  float hill = 408.0 + 20.0 * sin(p.x * 0.006 + 2.2) + 5.0 * noise(vec2(p.x * 0.05, 2.0)) - 30.0 * exp(-pow((p.x - 604.0) / 150.0, 2.0));
  float land = smoothstep(-0.7, 0.7, p.y - hill);
  // One tree.
  vec2 e = p - vec2(604.0, 372.0);
  float trunk = max(abs(e.x + 1.5 * sin(e.y * 0.08)) - 1.2 - 0.05 * max(e.y + 20.0, 0.0), max(-e.y - 34.0, e.y - 16.0));
  float crown = length((e - vec2(0.0, -46.0)) * vec2(0.92, 1.25)) - 27.0 + 15.0 * (fbm(e * 0.12 + 3.0) - 0.35);
  land = max(land, smoothstep(0.6, -0.6, min(trunk, crown)) * step(0.27, noise(e * 0.32 + 8.0) + step(crown, -9.0) + step(trunk, 0.0)));
  spark *= 1.0 - land;
  return mix(col, u_c0 * 0.35, land);
}
` }
