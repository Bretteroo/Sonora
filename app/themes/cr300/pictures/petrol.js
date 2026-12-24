// Petrol: one deep blue-green, stepped away from the wheel in rings, as if it had been turned in glass.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  float v = (r - ARC) / 47.0;
  float n = floor(v);
  float f = v - n;
  // Every ring is hollowed: dark at its inner edge and light at its outer.
  float sweep = 0.5 + 0.5 * sin(a * 3.1 + 0.55 * n + 1.0);
  vec3 col = mix(u_c1, u_c2, smoothstep(-6.0, 6.0, n) * 0.8 + 0.2 * sweep);
  col = mix(col, u_c4, 0.45 * (1.0 - sweep));
  col *= 0.56 + 0.72 * smoothstep(0.0, 1.0, f) * (0.6 + 0.4 * sweep);
  col += u_c3 * 0.12 * smoothstep(0.7, 1.0, f) * sweep;
  float edge = (1.0 - f) * 47.0;
  spark = u_c5 * 0.13 * smoothstep(1.3, 0.3, edge) * pow(sweep, 3.0);
  col *= 1.0 - 0.45 * smoothstep(5.0, 0.0, f * 47.0);
  return col * (1.08 - 0.3 * smoothstep(120.0, 800.0, length(p - vec2(160.0, 90.0))));
}
` }
