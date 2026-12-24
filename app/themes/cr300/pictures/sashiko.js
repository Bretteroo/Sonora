// Sashiko: a work jacket mended so many times, in white running stitch, that the mending is the pattern.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // Indigo cotton, washed.
  float weave = 0.5 + 0.25 * sin(p.x * 2.4) * sin(p.y * 2.4) + 0.34 * (noise(vec2(p.x * 1.6, p.y * 0.14)) + noise(vec2(p.x * 0.14, p.y * 1.6)) - 1.0);
  vec3 col = mix(u_c0, u_c1, 0.45 + 0.65 * weave);
  col = mix(col, u_c2, 0.6 * smoothstep(0.45, 0.8, fbm3(p * 0.009 + 4.0)));
  // Rings that share their quarters, which is good fortune going on in every direction.
  const float S = 86.0;
  vec2 g = p / S + vec2(0.23, 0.17);
  float best = 9.0;
  float along = 0.0;
  for (int i = 0; i < 2; i++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = floor(g - 0.5 * float(i)) + 0.5 * float(i) + vec2(float(x), float(y)) + 0.5;
    vec2 e = g - c;
    float d = abs(length(e) - 0.7071) * S;
    if (d < best) { best = d; along = atan(e.y, e.x) / TAU * 56.0 + 0.5; }
  }
  float dash = smoothstep(0.36, 0.3, abs(fract(along) - 0.5));
  float thread = smoothstep(1.35, 0.9, best) * dash;
  float pucker = exp(-best * best / 14.0);
  col *= 1.0 - 0.3 * pucker + 0.2 * exp(-pow(best - 4.0, 2.0) / 5.0);
  col = mix(col, u_c4, 0.5 * thread);
  spark = u_c3 * thread * (0.19 + 0.1 * noise(p * 1.4)) * (0.6 + 0.6 * smoothstep(620.0, 100.0, length(p - vec2(150.0, 60.0))));
  col *= 1.16 - 0.4 * smoothstep(80.0, 780.0, length(p - vec2(150.0, 50.0)));
  return col;
}
` }
