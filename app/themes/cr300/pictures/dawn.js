// Dawn: the first five minutes, when the light has reached the clouds and not the ground.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float y = p.y / 450.0;
  vec3 col = mix(u_c0, u_c1, smoothstep(0.0, 0.46, y));
  col = mix(col, u_c2, smoothstep(0.36, 0.76, y));
  col = mix(col, u_c3, 0.75 * smoothstep(0.68, 1.02, y));
  vec2 sun = vec2(196.0, 420.0);
  float l = length((p - sun) * vec2(1.0, 1.25));
  col = mix(col, u_c4, 0.95 * exp(-pow(l / 190.0, 1.5)));
  col = mix(col, u_c5, smoothstep(34.0, 30.0, length(p - sun)));
  for (int i = 0; i < 5; i++) {
    float f = float(i);
    vec2 q = vec2(p.x * 0.0031 * (1.0 + 0.3 * f) + 5.0 * f, p.y * 0.019 * (1.0 + 0.22 * f));
    vec2 w = 0.5 * vec2(fbm3(q * 1.9 + 3.0), fbm3(q * 1.9 + 8.0));
    float c = fbm(q + w);
    float below = fbm(q + w + vec2(0.0, 0.11));
    float at = 0.16 + 0.17 * f;
    float band = smoothstep(at - 0.17, at, y) * smoothstep(at + 0.2, at + 0.05, y);
    float cloud = smoothstep(0.47, 0.68, c) * band;
    // Lilac on top, and lit along the underside.
    float under = smoothstep(0.0, 0.1, c - below);
    vec3 top = mix(vec3(0.7, 0.66, 0.84), u_c1, 0.4);
    col = mix(col, mix(top, mix(u_c3, u_c4, 0.35), 0.25 + 0.75 * under), cloud * (0.72 - 0.07 * f));
  }
  return col;
}
` }
