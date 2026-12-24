// Boomerang: the counter of a diner that has not been changed since it was new.
export default { kit: true, source: `
float boShape(vec2 q) {
  // Two arms and a rounded elbow, each arm coming to a soft end.
  q.x = abs(q.x);
  vec2 a = vec2(0.0, -0.32);
  vec2 b = vec2(0.86, 0.34);
  vec2 d = b - a;
  float h = clamp(dot(q - a, d) / dot(d, d), 0.0, 1.0);
  return length(q - a - d * h) - mix(0.36, 0.17, h);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = u_c0;
  // A linen fleck in the plastic itself.
  col *= 0.985 + 0.03 * noise(vec2(p.x * 1.6, p.y * 0.12)) * noise(vec2(p.x * 0.12, p.y * 1.6)) * 2.0;
  for (int k = 0; k < 3; k++) {
    float f = float(k);
    float size = 128.0 - 22.0 * f;
    vec2 g = p / size + 3.1 * f + vec2(0.2, 0.6);
    vec2 c0 = floor(g);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = c0 + vec2(float(x), float(y));
      vec2 h = hash22(c + 5.0 + 9.0 * f);
      vec2 at = c + 0.5 + 0.4 * (hash22(c + 31.0 + f) - 0.5);
      float R = 0.3 - 0.03 * f;
      vec2 q = turn(g - at, TAU * h.x) / R;
      if (length(q) > 1.7) continue;
      float d = boShape(q) * R * size;
      vec3 hue = h.y < 0.36 ? u_c1 : h.y < 0.62 ? u_c2 : h.y < 0.84 ? u_c3 : u_c4;
      // Some are filled, some are only drawn, and where two cross you see them both.
      if (hash2(c + 77.0) < 0.56) col = mix(col, col * mix(vec3(1.0), hue, 0.82), smoothstep(0.6, -0.6, d));
      else { col = mix(col, u_c4 * 0.9, 0.9 * smoothstep(0.7, 0.1, abs(d) - 0.7)); spark -= vec3(0.09) * smoothstep(0.7, 0.1, abs(d) - 0.5); }
    }
  }
  vec4 s = cells(p / 13.0, 1.0);
  col = mix(col, u_c4, 0.55 * step(0.9, hash2(s.zw)) * step(s.x, 0.075));
  return col;
}
` }
