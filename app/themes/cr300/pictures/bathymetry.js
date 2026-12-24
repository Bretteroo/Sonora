// Bathymetry: the floor of a sea, cut in paper by the fathom, the shallows nearest you.
export default { kit: true, source: `
float baH(vec2 p) { return fbm3(p * 0.0042 + 6.0) + 0.24 * fbm3(p * 0.011 + 2.0) - 0.0002 * (p.x - 300.0); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float h = (baH(p) - 0.32) * 17.0;
  float n = floor(h);
  vec2 g = vec2(baH(p + vec2(1.5, 0.0)) - baH(p - vec2(1.5, 0.0)), baH(p + vec2(0.0, 1.5)) - baH(p - vec2(0.0, 1.5))) * 17.0 / 3.0;
  float slope = max(length(g), 0.004);
  // Each sheet throws its shadow on the one below it, down and to the right.
  float above = (baH(p - vec2(5.0, 7.0)) - 0.32) * 17.0;
  float wide = (baH(p - vec2(11.0, 15.0)) - 0.32) * 17.0;
  float shade = 0.5 * step(n + 1.0, above) + 0.3 * smoothstep(n + 0.75, n + 1.2, wide);
  float v = clamp(n / 11.0, 0.0, 1.0);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.0, 0.35, v));
  col = mix(col, u_c2, smoothstep(0.3, 0.68, v));
  col = mix(col, u_c3, smoothstep(0.66, 1.0, v));
  col *= 0.95 + 0.1 * noise(p * 0.9);
  col *= 1.0 - shade;
  float edge = (h - n) / slope;
  col += u_c4 * 0.06 * smoothstep(1.6, 0.4, edge);
  spark = u_c4 * 0.07 * smoothstep(1.1, 0.2, edge) * smoothstep(0.1, 0.7, v);
  return col;
}
` }
