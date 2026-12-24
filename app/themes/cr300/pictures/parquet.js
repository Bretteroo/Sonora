// Parquet: chevrons, in an apartment on the Rue de Rivoli, with the shutters half open.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float S = 98.0;
  float x = p.x / S + 0.66;
  float k = floor(x);
  float f = fract(x);
  float side = mod(k, 2.0) * 2.0 - 1.0;
  float slope = 0.92;
  float v = (p.y - side * (f - 0.5) * S * slope) / 27.0;
  float n = floor(v);
  float g = fract(v) * 27.0 * cos(atan(slope));
  float h = hash2(vec2(k, n) + 5.0);
  vec2 along = normalize(vec2(1.0, side * slope));
  float a = dot(p, along);
  float b = dot(p, vec2(-along.y, along.x));
  float grain = noise(vec2(a * 0.024 + 40.0 * h, b * 0.62 + 9.0 * h)) * 0.55 + noise(vec2(a * 0.06 + 11.0 * h, b * 1.8)) * 0.45;
  vec3 col = mix(u_c0, u_c1, 0.15 + 0.8 * h);
  col = mix(col, u_c2, 0.5 * smoothstep(0.5, 0.82, grain));
  col = mix(col, u_c2, 0.3 * step(0.86, hash2(vec2(n, k) + 31.0)));
  col = mix(col, u_c4, 0.5 * smoothstep(0.4, 0.2, grain));
  // The two ways of lying take the window differently.
  col *= side > 0.0 ? 1.015 : 0.955;
  float w = 27.0 * cos(atan(slope));
  float gap = min(min(g, w - g), min(f, 1.0 - f) * S);
  col = mix(col, u_c3, 0.72 * smoothstep(1.0, 0.3, gap));
  spark = -vec3(0.05, 0.06, 0.06) * smoothstep(0.8, 0.2, gap);
  // Slats of sun across it.
  float beam = p.x * 0.34 + p.y;
  float lit_ = smoothstep(0.0, 5.0, abs(mod(beam, 38.0) - 19.0) - 6.0) * smoothstep(60.0, 96.0, p.x + 0.2 * p.y) * smoothstep(312.0, 280.0, p.x + 0.2 * p.y - 40.0);
  col = mix(col * 0.965, col * vec3(1.06, 1.04, 0.98) + 0.015, lit_);
  return col;
}
` }
