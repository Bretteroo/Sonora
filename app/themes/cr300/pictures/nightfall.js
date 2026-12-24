// Nightfall: ten minutes after the sun has gone, with the last of it under the clouds.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float y = p.y / 450.0;
  vec3 col = mix(u_c0, u_c1, smoothstep(0.0, 0.5, y));
  col = mix(col, u_c2, smoothstep(0.42, 0.78, y));
  float sun = exp(-pow((p.x - 190.0) / 420.0, 2.0));
  col = mix(col, u_c3, smoothstep(0.7, 0.97, y) * (0.35 + 0.6 * sun));
  col += u_c4 * 0.09 * sun * smoothstep(0.84, 1.0, y);
  // Long clouds, flat beneath, and lit from under there.
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    vec2 q = vec2(p.x * 0.0036 * (1.0 + 0.25 * f) + 7.0 * f, p.y * 0.021 * (1.0 + 0.2 * f));
    float c = fbm(q + 0.4 * vec2(fbm3(q * 1.7), 0.0));
    float below = fbm(q + vec2(0.0, 0.14) + 0.4 * vec2(fbm3(q * 1.7), 0.0));
    float level_ = smoothstep(0.32 + 0.12 * f, 0.46 + 0.12 * f, y) * smoothstep(0.78 + 0.08 * f, 0.58 + 0.1 * f, y);
    float cloud = smoothstep(0.5, 0.72, c) * level_;
    float under = smoothstep(0.02, 0.12, c - below) * cloud;
    col = mix(col, mix(u_c0, u_c2, 0.35 + 0.5 * y), 0.62 * cloud);
    col += mix(u_c3, u_c4, 0.45) * 0.3 * under * (0.25 + sun) * smoothstep(0.2, 0.8, y);
  }
  vec4 s = cells(p / 27.0, 1.0);
  spark = u_c5 * step(0.72, hash2(s.zw)) * smoothstep(0.045, 0.015, s.x) * smoothstep(0.42, 0.05, y) * (0.12 + 0.5 * pow(hash2(s.zw + 4.0), 3.0));
  return col;
}
` }
