// Apricot: rings about the wheel, each a little riper than the one inside it.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  float v = (r - ARC) / 56.0;
  float n = floor(v);
  float f = v - n;
  float ripe = clamp((n + 7.0) / 14.0, 0.0, 1.0);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.0, 0.42, ripe));
  col = mix(col, u_c2, smoothstep(0.38, 0.72, ripe));
  col = mix(col, u_c3, 0.85 * smoothstep(0.7, 1.0, ripe));
  // Each stands on the one outside it, and is rounded over at the edge.
  float sweep = 0.5 + 0.5 * sin(a * 3.4 + 0.7 * n + 0.5);
  col = mix(col, u_c4, 0.36 * sweep);
  float in_ = f * 56.0;
  col *= 1.0 - 0.13 * exp(-in_ / 9.0) * (0.6 + 0.4 * sweep);
  col = mix(col, u_c5, 0.62 * smoothstep(3.4, 0.4, 56.0 - in_) * (0.4 + 0.6 * sweep));
  col *= 0.99 + 0.02 * noise(p * 0.8);
  return col;
}
` }
