// Supergraphic: stripes in brown, rust, orange, and gold, painted along a wall in 1974 and round the
// corner by the wheel.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // They run in along the floor, turn up round the lens, and run out along the ceiling.
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float o = r - ARC - 16.0;
  float wide = 21.0;
  float k = floor(o / wide);
  vec3 wall = u_c0 * (0.92 + 0.12 * noise(p * 0.4));
  vec3 col = wall;
  float n = -1.0;
  if (o > 0.0 && k < 5.0) n = k;
  // A second set, the other way about, from the lower left corner.
  vec2 e = p - vec2(-40.0, 560.0);
  float l = length(e) - 228.0;
  float m = floor(l / wide);
  if (l > 0.0 && m < 5.0) n = 4.0 - m;
  if (n >= 0.0) col = n < 0.5 ? u_c5 * 0.13 : n < 1.5 ? u_c4 * 0.15 : n < 2.5 ? u_c3 * 0.27 : n < 3.5 ? u_c2 * 0.5 : u_c1 * 0.8;
  // Painted by hand with a roller: the wall's own texture comes through.
  float tooth = noise(p * 0.7) * 0.5 + noise(p * 0.24 + 3.0) * 0.5;
  col *= 0.88 + 0.22 * tooth;
  col *= 1.1 - 0.35 * smoothstep(120.0, 800.0, length(p - vec2(180.0, 60.0)));
  if (n >= 0.0 && n < 1.5) spark = col * 0.35;
  return col;
}
` }
