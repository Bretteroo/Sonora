// Swiss: a concert poster from Zurich: circles in one red, each half as far round again as the last.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = u_c0 * (0.985 + 0.02 * noise(p * 0.8));
  // Arcs about the wheel, in widths that double, each turned on from the one within it.
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  float R = ARC + 14.0;
  float w = 5.0;
  float ink = 0.0;
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    float from = -0.66 + 0.19 * f - 0.1 * mod(f, 2.0);
    float to = from + 0.52 + 0.05 * f;
    float in_ = step(R, r) * step(r, R + w) * step(from, a) * step(a, to);
    ink = max(ink, in_);
    R += w + 7.0 + 2.0 * f;
    w *= 1.62;
  }
  // And inside the lens, where there are words, the same again in gray.
  float q = 0.0;
  R = ARC - 24.0;
  w = 5.0;
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    float from = -0.5 + 0.13 * f;
    q = max(q, step(r, R) * step(R - w, r) * step(from, a) * step(a, from + 0.44));
    R -= w + 10.0 + 3.0 * f;
    w *= 1.55;
  }
  col = mix(col, u_c3, 0.9 * q);
  float press = 0.96 + 0.05 * noise(p * 0.5) + 0.03 * noise(p * 1.6);
  col = mix(col, u_c1 * press, ink);
  return col;
}
` }
