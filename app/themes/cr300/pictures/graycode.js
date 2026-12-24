// Gray Code: what is printed on the disk inside a wheel like this one, so that it knows which way it has
// been turned: from each step to the next, only one of the rings changes.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p - vec2(WX, WY);
  float r = length(q);
  float a = atan(q.y, -q.x) / 1.12 + 0.5;       // the part of the disk that can be seen, from 0 to 1
  const float WIDE = 74.0;
  // The lens begins where one ring meets the next. The finest ring is the outermost.
  float n = (r - ARC) / WIDE;
  float ring = floor(n);
  float f = (n - ring) * WIDE;
  float j = ring + 5.0;
  vec3 col = u_c0;
  if (j < 0.0 || j > 9.0) return col;
  float times = exp2(j - 1.0);
  float x = fract(a * times + 0.25);
  float edge = min(abs(x - 0.5), min(x, 1.0 - x)) / times * 1.12 * r;
  float on = step(0.5, x);
  float gap = min(f, WIDE - f) - 2.0;
  vec3 hue = j < 1.5 ? u_c5 : j < 2.5 ? u_c4 : j < 3.5 ? mix(u_c4, u_c3, 0.55) : j < 4.5 ? u_c3 : j < 5.5 ? u_c2 : j < 6.5 ? mix(u_c2, u_c1, 0.5) : u_c1;
  float in_ = on * smoothstep(-0.4, 0.4, min(gap, edge - 0.2));
  col = mix(col, hue, in_ * 0.94);
  spark = -(1.0 - hue) * 0.07 * in_ * (1.0 - 0.6 * smoothstep(320.0, 430.0, p.x));
  return col;
}
` }
