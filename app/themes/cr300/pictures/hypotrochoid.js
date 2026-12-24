// Hypotrochoid: toothed wheels rolled round inside a ring of ninety-six teeth, with a colored pen in one
// hole and then the next, as on a wet afternoon.
export default { kit: true, source: `
// One line of it: a wheel of m teeth, the pen in a hole h of the way to its rim. n is how many times it comes out to
// the ring before it meets itself; all of those are the same bow, turned, so only one is looked at.
float sgLine(float r, float a, float size, float m, float h, float n) {
  m /= 96.0;
  float each = TAU / n;
  float best = 9.0;
  vec2 was = vec2(0.0);
  for (int i = 0; i <= 34; i++) {
    float u = 3.14159265 * m * (float(i) / 17.0 - 1.0);
    float v = u * (1.0 - m) / m;
    vec2 P = (1.0 - m) * vec2(cos(u), sin(u)) + m * h * vec2(cos(v), -sin(v));
    if (i > 0) {
      vec2 mid = 0.5 * (P + was);
      float off = a - atan(mid.y, mid.x);
      float b = a - each * floor(off / each + 0.5);
      best = min(best, seg(r / size * vec2(cos(b), sin(b)), was, P));
    }
    was = P;
  }
  return best * size;
}
void sgSet(inout vec3 col, inout vec3 spark, vec2 p, vec2 at, float size, float m, float n, float h, float less, vec3 one, vec3 two) {
  vec2 q = p - at;
  float r = length(q);
  if (r > size) return;
  float a = atan(q.y, q.x) + 0.01 * at.x;
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    pen(col, spark, mix(one, two, k / 3.0), 0.8 * hair(sgLine(r, a, size, m, h - less * k, n), 0.36), 0.22, p.x);
  }
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = mix(u_c0, u_c1, 0.5 * noise(p * vec2(0.9, 0.9)) + 0.4 * smoothstep(0.0, 450.0, p.y));
  sgSet(col, spark, p, vec2(36.0, 58.0), 112.0, 40.0, 12.0, 0.92, 0.17, u_c2, u_c5);
  sgSet(col, spark, p, vec2(286.0, 54.0), 86.0, 60.0, 8.0, 0.86, 0.14, u_c3, u_c3);
  sgSet(col, spark, p, vec2(452.0, 150.0), 124.0, 52.0, 24.0, 0.9, 0.2, u_c4, u_c2);
  sgSet(col, spark, p, vec2(640.0, 52.0), 92.0, 80.0, 6.0, 0.8, 0.12, u_c5, u_c5);
  sgSet(col, spark, p, vec2(752.0, 196.0), 104.0, 36.0, 8.0, 0.95, 0.16, u_c3, u_c5);
  sgSet(col, spark, p, vec2(588.0, 320.0), 116.0, 30.0, 16.0, 0.94, 0.2, u_c2, u_c2);
  sgSet(col, spark, p, vec2(338.0, 372.0), 118.0, 56.0, 12.0, 0.88, 0.16, u_c5, u_c3);
  sgSet(col, spark, p, vec2(62.0, 442.0), 98.0, 45.0, 32.0, 0.9, 0.22, u_c4, u_c4);
  sgSet(col, spark, p, vec2(764.0, 412.0), 96.0, 72.0, 4.0, 0.9, 0.12, u_c4, u_c2);
  return col;
}
` }
