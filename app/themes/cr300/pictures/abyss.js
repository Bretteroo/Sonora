// Abyss: looking up from sixty feet, where the light comes down in shafts, and then from farther than
// that.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float y = p.y / 450.0;
  vec2 from = p - vec2(250.0, -170.0);
  float a = atan(from.x, from.y);
  float l = length(from);
  float near = exp(-pow((p.x - 230.0) / 330.0, 2.0));
  vec3 col = mix(u_c2, u_c1, smoothstep(0.0, 0.42, y + 0.35 * (1.0 - near)));
  col = mix(col, u_c4, smoothstep(0.3, 0.8, y + 0.25 * (1.0 - near)));
  col = mix(col, u_c0, smoothstep(0.62, 1.1, y));
  float shafts = 0.0;
  for (int i = 0; i < 3; i++) { float f = float(i); shafts += smoothstep(0.5, 0.85, noise(vec2(a * (17.0 + 19.0 * f) + 5.0 * f, 2.0 * f + l * 0.0008))) * (0.6 - 0.14 * f); }
  float fade = exp(-l / 230.0) * near;
  col += u_c3 * 0.62 * shafts * fade;
  // The surface, from below: a bright net, seen at a slant.
  float s = max(1.0 - y * 5.2, 0.0);
  vec2 net = vec2((p.x - 250.0) * (0.02 + 0.03 * s), 6.0 / (0.12 + y * 2.6));
  float web = smoothstep(0.7, 1.0, vein(net * vec2(0.6, 0.55)));
  col += u_c3 * 0.35 * web * s * near;
  spark = u_c5 * 0.14 * web * web * s * s * near;
  // What drifts.
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    vec4 c = cells(p / (31.0 + 22.0 * f) + 9.0 * f, 1.0);
    spark += u_c5 * step(0.62, hash2(c.zw + f)) * smoothstep(0.05 - 0.012 * f, 0.01, c.x) * (0.05 + 0.16 * near * (1.0 - 0.7 * y));
  }
  return col;
}
` }
