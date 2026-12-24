// Dappled Shade: a pale wall on a summer afternoon, and on it the shadows of leaves outside,
// swaying: the near ones sharp, the far ones soft, and between them the small round suns that come
// through the gaps.
export default { fine: true, source: `
// One spray of leaves on its stem: how much of the sun it keeps from a point. It hangs from
// its root, bends with the wind, and each leaf flutters a little by itself.
float dappleSpray(vec2 p, vec2 root, float ang, float len, float size, float soft, float t, float k) {
  float wind = 0.5 * sin(t * 0.5 + 1.7 * k) + 0.32 * sin(t * 0.83 + 2.9 * k) + 0.9 * (noise(vec2(t * 0.24, k)) - 0.5);
  vec2 q = turn(p - root, -(ang + 0.07 * wind));
  q.y -= (0.16 + 0.07 * wind) * q.x * q.x / len;
  if (q.x < -size || q.x > len + size || abs(q.y) > size * 1.1 + soft) return 0.0;
  float shade = smoothstep(1.6 + soft, 0.4, abs(q.y)) * step(q.x, len);
  float gap = size * 0.46;
  float n = floor(q.x / gap);
  for (int j = 0; j < 4; j++) {
    float id = n - float(j);
    float at = id * gap;
    if (at < 0.0 || at > len) continue;
    float slim = 1.0 - 0.45 * at / len;
    for (int s = 0; s < 2; s++) {
      float side = 2.0 * float(s) - 1.0;
      vec2 h = hash22(vec2(id + 20.0 * k, side));
      vec2 l = vec2(q.x - at - gap * 0.45 * float(s), q.y * side);
      l = turn(l, -(0.45 + 0.6 * h.x + 0.07 * sin(t * (1.1 + h.y) + 9.0 * h.x)));
      float long_ = size * (0.55 + 0.7 * h.y) * slim;
      float u = l.x / long_;
      if (u < -0.15 || u > 1.15) continue;
      float v = clamp(u, 0.0, 1.0);
      float wide = 0.62 * long_ * pow(v, 0.62) * (1.0 - v) + 0.4;
      shade = max(shade, smoothstep(soft + 0.8, -soft - 0.8, abs(l.y) - wide) * smoothstep(-0.06, 0.02, u) * smoothstep(1.06, 0.98, u));
    }
  }
  return shade;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.35 * g_pan;
  float clear = 1.0;
  // Three sprays farther from the wall, large and soft and moving more, and four near it, sharper.
  for (int i = 0; i < 7; i++) {
    float k = float(i) + 1.0;
    vec4 at = i == 0 ? vec4(-60.0, 330.0, -0.62, 430.0) : i == 1 ? vec4(520.0, -70.0, 1.95, 400.0) : i == 2 ? vec4(880.0, 480.0, 3.75, 420.0)
      : i == 3 ? vec4(840.0, 40.0, 2.75, 470.0) : i == 4 ? vec4(250.0, -50.0, 1.05, 400.0) : i == 5 ? vec4(-50.0, 90.0, 0.45, 330.0) : vec4(420.0, 510.0, -1.1, 330.0);
    float size = i < 3 ? 120.0 : 74.5;
    float soft = i < 3 ? 13.4 : 3.5;
    clear *= 1.0 - (i < 3 ? 0.49 : 0.62) * dappleSpray(q, at.xy, at.z, at.w, size, soft, t * (i < 3 ? 0.9 : 1.04), k);
  }
  // Small round suns in the shade, each coming and going as the leaves cross it.
  float suns = 0.0;
  vec2 g = (q + 14.0 * vec2(sin(t * 0.31), cos(t * 0.27))) / 46.0;
  vec2 cell = floor(g);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 c = cell + vec2(float(i), float(j));
      vec2 h = hash22(c + 5.0);
      float d = distance(g, c + 0.2 + 0.6 * h) * 46.0;
      float r = 8.0 + 9.0 * h.y;
      suns += smoothstep(r + 7.0, r - 5.0, d) * smoothstep(0.5, 0.85, noise(vec2(t * 0.22 + 9.0 * h.x, 31.0 * h.y)));
    }
  }
  clear = mix(clear, 1.0, 0.5 * min(suns, 1.0));
  float grain = noise(p * 0.8) - 0.5;
  vec3 col = mix(mix(u_c3, u_c1, smoothstep(0.2, 0.6, clear)), u_c0, smoothstep(0.32, 0.96, clear));
  // At a shadow's edge the light is warm.
  col = mix(col, u_c2, 0.3 * exp(-pow((clear - 0.8) / 0.12, 2.0)));
  return col * (1.0 + 0.02 * grain) * (1.03 - 0.12 * length((p - vec2(620.0, 60.0)) / vec2(900.0, 620.0)));
}
` }
