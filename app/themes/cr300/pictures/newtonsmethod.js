// Newton's Method: an equation with three answers, colored by the one that a guess made here would lead
// to. On the borders all three meet, everywhere at once.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 z = turn((p - vec2(452.0, 196.0)) / 178.0, 0.36);
  float n = 0.0;
  float near_ = 9.0;
  float was = 9.0;
  for (int i = 0; i < 26; i++) {
    float r2 = max(dot(z, z), 0.000001);
    // A third of the way from here to one over its square, and that again.
    vec2 sq = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y);
    vec2 to = 2.0 / 3.0 * z + vec2(sq.x, -sq.y) / (3.0 * r2 * r2);
    vec2 c = vec2(to.x * to.x * to.x - 3.0 * to.x * to.y * to.y, 3.0 * to.x * to.x * to.y - to.y * to.y * to.y);
    z = to;
    was = near_;
    near_ = length(c - vec2(1.0, 0.0));
    n += 1.0;
    if (near_ < 0.02) break;
  }
  n += clamp(log(0.02 / max(near_, 0.00001)) / log(max(was, 0.03) / max(near_, 0.00001)) - 1.0, -1.0, 0.0);
  float a = atan(z.y, z.x);
  vec3 hue = abs(a) < 1.0 ? u_c1 : a > 0.0 ? u_c2 : u_c3;
  float deep = smoothstep(2.0, 11.0, n);
  // Paler with every step it takes, with a fold in the color at each.
  float f = fract(n);
  vec3 col = mix(hue, u_c0, 0.12 + 0.62 * deep);
  col *= 0.955 + 0.06 * smoothstep(0.0, 0.7, f) + 0.02 * f;
  col = mix(col, u_c4, 0.55 * smoothstep(0.86, 1.0, f) * (1.0 - 0.5 * deep));
  col = mix(col, u_c5, 0.4 * smoothstep(9.0, 20.0, n));
  spark = -(1.0 - hue) * 0.06 * (1.0 - deep) * smoothstep(0.25, 0.0, f);
  return col;
}
` }
