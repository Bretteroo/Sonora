// Confetti: on the tablecloth, the morning after.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float linen = noise(vec2(p.x * 1.5, p.y * 0.1)) * 0.5 + noise(vec2(p.x * 0.1, p.y * 1.5)) * 0.5;
  vec3 col = u_c0 * (0.965 + 0.05 * linen);
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float size = 34.0 + 7.0 * fk;
    vec2 g = turn(p, 0.7 * fk) / size + 5.0 * fk;
    vec2 c0 = floor(g);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = c0 + vec2(float(x), float(y));
      vec2 h = hash22(c + 3.0 + 7.0 * fk);
      vec2 at = c + 0.5 + 0.7 * (hash22(c + 21.0) - 0.5);
      vec2 world = turn((at - 5.0 * fk) * size, -0.7 * fk);
      // All over it, and thicker here and there.
      float drift = 0.68 + 0.00022 * world.x + 0.5 * (fbm3(world * 0.007) - 0.5);
      if (h.x > drift * 0.62) continue;
      vec2 e = turn((g - at) * size, TAU * h.y);
      float pick = hash2(c + 44.0);
      vec3 hue = pick < 0.2 ? u_c1 : pick < 0.4 ? u_c2 : pick < 0.6 ? u_c3 : pick < 0.8 ? u_c4 : u_c5;
      float R = 3.4 + 1.5 * hash2(c + 9.0);
      float kind = hash2(c + 61.0);
      vec2 o = e - turn(vec2(1.2, 1.8), TAU * h.y - 0.7 * fk);
      float d = kind < 0.62 ? length(e) - R : kind < 0.84 ? box(e, vec2(R * 1.5, R * 0.42), 0.3) : max(abs(e.y - 2.2 * sin(e.x * 0.5)) - 1.1, abs(e.x) - R * 2.4);
      float s = kind < 0.62 ? length(o) - R : kind < 0.84 ? box(o, vec2(R * 1.5, R * 0.42), 0.3) : max(abs(o.y - 2.2 * sin(o.x * 0.5)) - 1.1, abs(o.x) - R * 2.4);
      col *= 1.0 - 0.11 * smoothstep(1.4, -1.0, s);
      // Each is bent a little, so one side of it is lighter.
      col = mix(col, hue * (0.96 + 0.09 * smoothstep(-R, R, e.x)), smoothstep(0.35, -0.35, d));
    }
  }
  return col;
}
` }
