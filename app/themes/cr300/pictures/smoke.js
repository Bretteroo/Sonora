// Smoke: one long breath of it, caught by a flash in a dark room.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = turn(p - vec2(260.0, 240.0), -0.5) / 210.0;
  // Folded over and over, thinner each time.
  vec2 w = q;
  float sheet = 0.0;
  float veil = 0.0;
  for (int i = 0; i < 5; i++) {
    float f = float(i);
    w += 0.62 / (1.0 + 0.55 * f) * vec2(sin(1.9 * w.y + 1.7 * f + 0.6), cos(1.6 * w.x + 2.3 * f + 1.1));
    float d = abs(w.y + 0.35 * sin(w.x * 1.3 + f));
    sheet += exp(-d * (17.0 + 6.0 * f)) * (0.55 - 0.06 * f);
    veil += exp(-d * d * 4.5) * 0.24;
  }
  float reach = exp(-dot(q * vec2(0.62, 0.95), q * vec2(0.62, 0.95)) * 0.62);
  float thin = 0.55 + 0.6 * noise(w * 3.0);
  vec3 col = mix(u_c0, u_c1, 0.35 + 0.6 * reach);
  col += u_c2 * 0.62 * veil * reach * thin;
  col += mix(u_c3, u_c4, smoothstep(-0.4, 1.0, w.x * 0.4)) * 0.3 * sheet * reach * thin;
  spark = u_c5 * 0.05 * pow(sheet, 2.0) * reach * reach * thin;
  return col;
}
` }
