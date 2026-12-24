// Northern Pines: ridge behind ridge, with the mist lying between them, before anyone is up.
export default { kit: true, source: `
// How far below the tops of the trees a place is, on a ridge at that depth.
float npTrees(vec2 p, float f, float size) {
  float best = -99.0;
  float x = p.x / size + 13.0 * f;
  for (int i = -1; i <= 1; i++) for (int j = 0; j < 2; j++) {
    float k = floor(x) + float(i) + 0.5 * float(j);
    vec2 h = hash22(vec2(k * 2.0, f + 3.0));
    float at = (k + 0.2 + 0.6 * h.x - 13.0 * f) * size;
    float ridge = 128.0 + 56.0 * f + 74.0 * (fbm3(vec2(at * 0.0042 + 5.0 * f, f)) - 0.5) - 16.0 * f * (at / 800.0 - 0.4) * (mod(f, 2.0) * 2.0 - 1.0);
    float tall = size * (1.7 + 1.6 * h.y);
    float down = p.y - (ridge - tall);
    if (down < 0.0) continue;
    // Boughs in tiers, each a little wider than the one above.
    float tier = fract(down / (size * 0.3) + 0.4 * h.x);
    float wide = down * 0.19 * (0.62 + 0.5 * tier) + 0.25;
    best = max(best, wide - abs(p.x - at) - 0.1 * size * noise(vec2(p.x * 0.9, p.y * 0.9)));
    best = max(best, p.y - ridge);
  }
  return best;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = mix(u_c2, u_c3, 0.25 + 0.55 * smoothstep(0.0, 190.0, p.y) + 0.2 * (fbm3(p * vec2(0.004, 0.014)) - 0.5));
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    float size = 7.0 + 6.4 * f;
    float in_ = smoothstep(0.0, 0.9, npTrees(p, f, size));
    vec3 tree = mix(mix(u_c2, u_c3, 0.35), u_c0, smoothstep(0.0, 1.0, (f + 0.6) / 5.4));
    tree = mix(tree, u_c4, 0.25);
    // Mist rises from the valley in front of each ridge.
    float base = 150.0 + 56.0 * f;
    float mist = smoothstep(base - 30.0, base + 78.0, p.y + 46.0 * (fbm3(p * vec2(0.006, 0.018) + 9.0 * f) - 0.5));
    tree = mix(tree, mix(u_c3, u_c1, 0.18 + 0.15 * f), 0.86 * mist * (1.0 - 0.13 * f));
    col = mix(col, tree, in_);
  }
  return col;
}
` }
