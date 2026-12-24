// Morning Fog: hills going away from you, each one half as certain as the last.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = mix(u_c1, u_c0, smoothstep(0.0, 250.0, p.y));
  col = mix(col, u_c4, 0.7 * exp(-pow(length((p - vec2(236.0, 150.0)) / vec2(260.0, 150.0)), 2.0)));
  col = mix(col, u_c5, 0.9 * smoothstep(27.0, 21.0, length(p - vec2(236.0, 128.0))));
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    float x = p.x * (0.0062 - 0.0006 * f) + 4.3 * f;
    float top = 158.0 + 46.0 * f - 62.0 * (fbm3(vec2(x, f)) - 0.34) * (1.0 - 0.06 * f);
    // Trees along the crest of the nearer ones.
    float s = 4.0 + 2.6 * f;
    float k = floor(p.x / s);
    float tree = hash1(k + 17.0 * f);
    float tall = s * (0.8 + 2.3 * tree) * smoothstep(0.35, 0.65, noise(vec2(p.x * 0.012 + 3.0 * f, 7.0)));
    float spire = tall * (1.0 - abs(fract(p.x / s) - 0.5) * (1.7 + 0.4 * tree));
    float d = p.y - top + max(spire, 0.0) * step(1.5, f);
    float depth = p.y - top;
    vec3 hill = mix(u_c1, u_c3, 0.2 + 0.15 * f);
    hill = mix(hill, u_c2, 0.3);
    float fog = smoothstep(-4.0, 66.0 + 6.0 * f, depth + 26.0 * (fbm3(p * vec2(0.007, 0.02) + 5.0 * f) - 0.5));
    hill = mix(hill, mix(u_c0, u_c4, 0.25), fog * (0.96 - 0.05 * f));
    col = mix(col, hill, smoothstep(-0.5, 0.7, d));
  }
  return col;
}
` }
