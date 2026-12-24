// Merlot: what a glass of red wine throws on the tablecloth, late, by one candle.
export default { kit: true, source: `
float meRing(vec2 p, vec2 c, vec2 r, float a) { vec2 e = turn(p - c, a) / r; return length(e) - 1.0; }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 w = p + 26.0 * (vec2(fbm3(p * 0.006 + 2.0), fbm3(p * 0.006 + 8.0)) - 0.5);
  float glow = exp(-dot((w - vec2(210.0, 190.0)) / vec2(300.0, 210.0), (w - vec2(210.0, 190.0)) / vec2(300.0, 210.0)));
  vec3 col = mix(u_c0, u_c1, 0.35 + 0.75 * glow);
  col = mix(col, u_c2, 0.85 * glow * glow);
  // Light bent by the bowl gathers along curves.
  float bright = 0.0;
  for (int i = 0; i < 5; i++) {
    float f = float(i);
    float d = meRing(w, vec2(236.0 + 26.0 * f, 204.0 + 15.0 * f), vec2(330.0 - 48.0 * f, 176.0 - 22.0 * f), -0.42 + 0.13 * f);
    float side = 0.5 + 0.5 * sin(atan(w.y - 200.0, w.x - 250.0) + 1.1 * f + 2.4);
    bright += (exp(-max(-d, 0.0) * (13.0 + 3.0 * f)) * step(d, 0.0) + exp(-max(d, 0.0) * 46.0) * step(0.0, d)) * pow(side, 2.2) * (0.9 - 0.12 * f);
  }
  col += u_c3 * 0.3 * bright * (0.35 + 0.65 * glow);
  col += u_c4 * 0.045 * bright * bright * glow;
  spark = u_c5 * 0.03 * bright * bright * glow;
  // The cloth it falls on.
  col *= 0.9 + 0.1 * sin(p.x * 2.1) * sin(p.y * 2.1) + 0.12 * (noise(p * 0.8) - 0.5);
  return col;
}
` }
