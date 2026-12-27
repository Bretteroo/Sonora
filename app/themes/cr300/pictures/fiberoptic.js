// Fiber Optic: a lamp of glass threads set behind the cover of what plays: hundreds of them springing
// out of its foot and arching over by their own weight, dark along their length and bright at their
// very ends, the color under them going round.
export default { fine: true, source: `
vec3 fiberHue(float h) {
  h = fract(h) * 4.0;
  return h < 1.0 ? mix(u_c1, u_c2, h) : h < 2.0 ? mix(u_c2, u_c3, h - 1.0) : h < 3.0 ? mix(u_c3, u_c4, h - 2.0) : mix(u_c4, u_c1, h - 3.0);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 mid = mix(u_ring.xy, u_art.xy, u_move.x);
  float body = mix(u_ring.z, u_art.z, u_move.x);
  vec2 foot = mid + vec2(0.0, 0.72 * body);
  vec3 col = u_c0 + u_c5 * 0.5 * exp(-distance(p, foot) / 330.0);
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    float size = body * (3.1 + 0.95 * f);
    // The breath of the room moves them, all together and each a little by itself.
    vec2 q = (p - foot) / size;
    q.x += 0.03 * sin(t * 0.35 + 1.7 * f) * dot(q, q) + 0.012 * sin(t * 0.83 + 5.0 * f + 6.0 * q.x);
    // A thread let go at an angle falls away from its line by the square of its length. Worked
    // back from the point: which thread would come through here (its angle), and how far along it.
    float sag = 0.42 + 0.05 * f;
    float b = 2.0 * q.y * sag + 1.0;
    float e = b * b - 4.0 * sag * sag * dot(q, q);
    if (e < 0.0 || b < 0.0) continue;
    float s2 = (b - sqrt(e)) / (2.0 * sag * sag);
    float s = sqrt(max(s2, 0.00001));
    float a = atan(-(q.y - sag * s2), q.x);
    if (a < -0.9 || a > 4.04) continue;
    float many = 66.0 + 13.0 * f;
    float g = a / 3.14159265 * many;
    for (int j = 0; j < 2; j++) {
      float k = floor(g) + float(j);
      vec2 h = hash22(vec2(k, 3.0 + 11.0 * f + floor(u_seed)));
      float at = (k + 0.7 * (h.x - 0.5)) / many * 3.14159265;
      float long_ = 0.4 + 0.52 * h.y;
      float off = (a - at) * s * size;
      float left = (long_ - s) * size;
      vec3 hue = fiberHue(at * 0.21 + 0.07 * f + 0.055 * t + 0.1 * h.x);
      // The thread: a little light leaks out of it all the way.
      float body_ = exp(-off * off / 0.5) * smoothstep(-0.5, 0.5, left);
      col += hue * 0.055 * body_ * (0.35 + 0.65 * s / long_);
      // Its end.
      float d2 = off * off + left * left;
      float twinkle = 0.62 + 0.38 * sin(t * (0.8 + 1.7 * h.y) + 40.0 * h.x);
      float tip = exp(-d2 / 2.1);
      col += hue * twinkle * (0.34 * tip + 0.1 * exp(-sqrt(d2) / 5.0)) * (1.0 + 0.6 * u_move.w);
      spark += mix(hue, vec3(1.0), 0.45) * 0.55 * twinkle * tip;
    }
  }
  return col;
}
` }
