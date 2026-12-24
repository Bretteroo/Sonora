// Arcade Carpet: what was on the floor of every bowling alley in 1991, under black light.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float tuft = 0.6 + 0.5 * noise(p * 1.2) + 0.25 * (noise(p * 2.6) - 0.5);
  vec3 col = mix(u_c0, u_c1, 0.6 + 0.5 * noise(p * 0.02)) * tuft;
  vec2 g = p / 92.0 + vec2(0.3, 0.1);
  vec2 c0 = floor(g);
  vec3 ink = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = c0 + vec2(float(x), float(y));
    vec2 h = hash22(c + 13.0);
    vec2 k = hash22(c + 41.0);
    vec2 e = turn((g - c - 0.5 - 0.5 * (h - 0.5)) * 92.0, TAU * k.x);
    vec3 hue = k.y < 0.25 ? u_c2 : k.y < 0.5 ? u_c3 : k.y < 0.75 ? u_c4 : u_c5;
    float d;
    float kind = floor(h.x * 6.0);
    if (kind < 1.0) d = abs(length(e) - 17.0) - 2.6;
    else if (kind < 2.0) d = abs(e.y - 8.0 * asin(sin(e.x * 0.2)) * 0.8) - 2.4 + 90.0 * step(29.0, abs(e.x));
    else if (kind < 3.0) { vec2 q = vec2(abs(e.x), e.y + 6.0); d = abs(max(q.x * 0.866 + q.y * 0.5, -q.y) - 11.0) - 2.2; }
    else if (kind < 4.0) d = min(max(abs(length(e - vec2(9.0, 0.0)) - 9.0) - 2.4, e.y), max(abs(length(e + vec2(9.0, 0.0)) - 9.0) - 2.4, -e.y));
    else if (kind < 5.0) { float a = atan(e.y, e.x); d = (length(e) - 13.0 - 6.0 * cos(5.0 * a)) * 0.6; }
    else d = min(max(abs(e.x) - 14.0, abs(e.y) - 2.2), max(abs(e.y) - 14.0, abs(e.x) - 2.2));
    ink = mix(ink, hue, smoothstep(0.7, -0.7, d));
  }
  // Confetti between them.
  vec4 s = cells(p / 19.0, 1.0);
  float dot_ = step(0.8, hash2(s.zw + 3.0)) * step(s.x, 0.12);
  float pick = hash2(s.zw + 8.0);
  ink = mix(ink, pick < 0.3 ? u_c3 : pick < 0.6 ? u_c4 : u_c2, dot_ * step(luma(ink), 0.001));
  float on = step(0.001, luma(ink));
  col = mix(col, ink * 0.1 * tuft, on);
  spark = ink * on * 0.17 * tuft * (0.55 + 0.6 * smoothstep(600.0, 60.0, length(p - vec2(170.0, 80.0))));
  return col;
}
` }
