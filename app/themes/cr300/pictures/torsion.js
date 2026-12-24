// Torsion: a great many cards set out along a curve, each turned a little from the one before, and all of them
// turning, so that a twist runs down the whole length of it.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.3 * g_pan;
  vec3 col = u_c0;
  float shade = 1.0;
  for (int i = 0; i < 96; i++) {
    float f = 1.0 - float(i) / 95.0;
    float x = -90.0 + 990.0 * f;
    vec2 c = vec2(x, 330.0 - 190.0 * f * f + 58.0 * sin(3.4 * f + 0.21 * t));
    vec2 d = q - c;
    float a = 3.6 * f + 1.1 * sin(2.4 * f - 0.34 * t) + 0.17 * t;
    float size = 74.0 + 22.0 * sin(5.0 * f - 0.4 * t) + 30.0 * f;
    // Each card is seen from a little to one side.
    d.x *= 1.75;
    d = turn(d, -a);
    vec2 h = abs(d) - size;
    float e = max(h.x, h.y);
    if (e < 0.7) {
      float k = f * 4.0;
      vec3 ink = k < 1.0 ? mix(u_c1, u_c2, k) : k < 2.0 ? mix(u_c2, u_c3, k - 1.0) : k < 3.0 ? mix(u_c3, u_c4, k - 2.0) : mix(u_c4, u_c5, k - 3.0);
      float line = exp(-(e + 1.0) * (e + 1.0) / 2.2);
      vec3 card = mix(ink, vec3(1.0), 0.16 + 0.22 * sin(a * 2.0));
      card = mix(card, vec3(1.0), 0.75 * line);
      col = mix(col, card, smoothstep(0.7, -0.3, e));
      break;
    }
  }
  return col;
}
` }
