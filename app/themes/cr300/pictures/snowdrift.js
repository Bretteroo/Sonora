// Snowdrift: blown into shapes overnight, blue in the hollows and warm along the tops.
export default { kit: true, source: `
float snH(vec2 p) {
  float x = p.x / 800.0;
  float h = 0.0;
  h += 74.0 * sin(p.y * 0.0095 + 2.2 * sin(x * 2.6 + 0.6) + 0.5);
  h += 30.0 * sin(p.y * 0.021 - 2.7 * sin(x * 3.3 + 2.0) + 1.7 + 2.0 * x);
  h += 34.0 * (fbm3(p * vec2(0.0045, 0.008) + 4.0) - 0.5);
  // The wind has cut ripples across the tops.
  h += 1.5 * sin((p.y + 0.35 * p.x + 24.0 * noise(p * 0.011)) * 0.42) * smoothstep(0.2, 0.8, noise(p * vec2(0.006, 0.01) + 7.0));
  return h;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float h = snH(p);
  vec3 n = normalize(vec3(h - snH(p + vec2(1.5, 0.0)), h - snH(p + vec2(0.0, 1.5)), 1.9));
  float light = dot(n, normalize(vec3(-0.62, -0.56, 0.5)));
  vec3 col = mix(u_c3, u_c2, smoothstep(-0.25, 0.25, light));
  col = mix(col, u_c1, smoothstep(0.12, 0.5, light));
  col = mix(col, u_c0, smoothstep(0.42, 0.78, light));
  col = mix(col, u_c4, 0.5 * smoothstep(0.72, 1.0, light));
  col *= 0.985 + 0.025 * noise(p * 0.9);
  // Here and there a crystal faces the right way.
  vec4 c = cells(p / 9.0, 1.0);
  col = mix(col, u_c5, step(0.9, hash2(c.zw)) * smoothstep(0.13, 0.04, c.x));
  spark = -vec3(0.06, 0.04, 0.02) * step(0.93, hash2(c.zw + 9.0)) * smoothstep(0.1, 0.04, c.x);
  return col;
}
` }
