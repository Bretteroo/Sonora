// Truchet: one square tile with two bends on it, at three sizes, each laid down whichever way it happens
// to fall: the ends always meet.
export default { kit: true, source: `
// Whether a square of side s at c is cut into four.
bool tcBig(vec2 c) { return hash2(c * 1.7 + 3.0) < 0.78; }
bool tcCut(vec2 c, float s) {
  if (s > 100.0) return tcBig(c);
  // (The smallest never lie against the largest: their ends would have nothing there to meet.)
  vec2 of = floor(c * 0.5);
  vec2 to = 2.0 * (c - 2.0 * of) - 1.0;
  return s > 50.0 && tcBig(of) && tcBig(of + vec2(to.x, 0.0)) && tcBig(of + vec2(0.0, to.y)) && hash2(c * 2.3 + 11.0) < 0.56;
}
bool tcIs(vec2 c, float s) {
  if (s > 100.0) return !tcCut(c, s);
  if (s > 50.0) return tcCut(floor(c * 0.5), 2.0 * s) && !tcCut(c, s);
  return tcCut(floor(c * 0.5), 2.0 * s);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float on = 0.0;
  float S = 128.0;
  for (int k = 0; k < 3; k++) {
    // The small ones lie over the large, with light and dark changed about.
    float flip = mod(float(k), 2.0);
    vec2 g = (p + vec2(40.0, 30.0)) / S;
    vec2 c0 = floor(g);
    float w = 0.6 / S;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = c0 + vec2(float(x), float(y));
      if (!tcIs(c, S)) continue;
      vec2 q = g - c - 0.5;
      if (max(abs(q.x), abs(q.y)) > 0.85) continue;
      float in_ = smoothstep(w, -w, max(abs(q.x), abs(q.y)) - 0.5);
      if (hash2(c * 3.1 + 40.0 * float(k) + 7.0) < 0.5) q.x = -q.x;
      // Two bends, about two corners across from each other, a third as wide as the tile.
      float d = min(abs(length(q - 0.5) - 0.5), abs(length(q + 0.5) - 0.5)) - 0.1666667;
      float here = smoothstep(w, -w, d);
      on = mix(on, flip > 0.5 ? 1.0 - here : here, in_);
      // Its corners and its sides are rounded out past its own edge, to meet what is beside it.
      vec2 a = abs(q);
      float corner = length(a - 0.5) - 0.3333333;
      float side = length(a.x > a.y ? a - vec2(0.5, 0.0) : a - vec2(0.0, 0.5)) - 0.1666667;
      on = mix(on, flip, smoothstep(w, -w, corner));
      on = mix(on, 1.0 - flip, smoothstep(w, -w, side));
    }
    S *= 0.5;
  }
  float g = clamp((p.x + 0.5 * p.y) / 1000.0, 0.0, 1.0) * 3.0;
  vec3 hue = g < 1.0 ? mix(u_c1, u_c2, g) : g < 2.0 ? mix(u_c2, u_c3, g - 1.0) : mix(u_c3, u_c4, g - 2.0);
  return mix(mix(u_c0, hue, 0.08), hue, on);
}
` }
