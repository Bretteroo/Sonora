// Ginkgo: the one night in November when all the leaves come down at once.
export default { kit: true, source: `
float giLeaf(vec2 q, out float ribs) {
  // A fan on a stalk, split at the middle.
  float a = atan(q.x, -q.y);
  float l = length(q);
  float edge = 1.0 - 0.2 * smoothstep(0.24, 0.0, abs(a)) - 0.1 * smoothstep(0.9, 1.25, abs(a)) + 0.03 * sin(a * 17.0);
  float fan = max(l - edge, (abs(a) - 1.16) * l * 0.9);
  float stalk = max(abs(q.x - 0.12 * q.y * q.y) - 0.022, max(-q.y - 0.02, q.y - 0.62));
  ribs = abs(fract(a * 9.0) - 0.5) * l;
  return min(fan, stalk);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = mix(u_c2, u_c1, smoothstep(0.0, 520.0, length(p - vec2(170.0, 60.0))));
  col = mix(col, u_c0, smoothstep(260.0, 800.0, length(p - vec2(170.0, 60.0))));
  for (int k = 0; k < 3; k++) {
    float f = float(k);
    float size = 88.0 + 42.0 * f;
    vec2 g = p / size + 5.3 * f + vec2(0.1, 0.4);
    vec2 c0 = floor(g);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = c0 + vec2(float(x), float(y));
      vec2 h = hash22(c + 3.0 + 7.0 * f);
      // More of them lower down, where they have fallen.
      vec2 at = (c + 0.5 + 0.6 * (hash22(c + 29.0) - 0.5) - 5.3 * f) * size;
      if (h.x > 0.36 + 0.5 * smoothstep(60.0, 440.0, at.y) + 0.12 * step(at.x, 260.0)) continue;
      float s = (15.0 + 9.0 * f) * (0.85 + 0.3 * h.y);
      vec2 q = turn(p - at, TAU * h.y) / s;
      q.x *= 1.0 + 0.7 * hash2(c + 51.0);
      if (length(q) > 1.4) continue;
      float r2;
      float under = giLeaf(turn(p - at - vec2(3.0, 5.0) * (1.0 + 0.5 * f), TAU * h.y) * vec2(1.0, 1.0) / s, r2) * s;
      col *= 1.0 - 0.45 * smoothstep(4.0, -3.0, under);
      spark *= 1.0 - 0.45 * smoothstep(4.0, -3.0, under);
      float ribs;
      float d = giLeaf(q, ribs) * s;
      float in_ = smoothstep(0.6, -0.6, d);
      float light = 0.3 + 0.32 * f + 0.4 * dot(turn(vec2(0.0, -1.0), -TAU * h.y), vec2(-0.5, -0.8)) + 0.3 * smoothstep(620.0, 60.0, length(p - vec2(170.0, 90.0)));
      vec3 gold = mix(u_c4, u_c3, clamp(light, 0.0, 1.0));
      gold *= 1.0 - 0.32 * smoothstep(0.1, 0.02, ribs);
      col = mix(col, gold * 0.14, in_);
      spark = mix(spark, gold * (0.06 + 0.2 * clamp(light, 0.0, 1.2)) + u_c5 * 0.08 * smoothstep(1.4, 0.2, abs(d + 0.9)) * light, in_);
    }
  }
  return col;
}
` }
