// Acoustic Foam: the walls of the booth, in tiles of ridges turned one against the next, with the red
// light on.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float S = 112.0;
  vec2 g = (p + vec2(26.0, 38.0)) / S;
  vec2 i = floor(g);
  vec2 f = fract(g);
  float turned = mod(i.x + i.y, 2.0);
  float x = turned > 0.5 ? f.x : f.y;
  // Wedges, each with one face to the light and one from it.
  float v = x * 6.0;
  float w = fract(v);
  float up = 1.0 - abs(2.0 * w - 1.0);
  float face = step(w, 0.5);
  float pores = noise(p * 1.1) * 0.6 + noise(p * 2.3) * 0.4;
  float bright = turned > 0.5 ? 0.86 : 1.0;
  vec3 col = mix(u_c1, u_c2, face) * bright;
  col *= 0.16 + 0.95 * pow(up, 0.8);
  col += u_c3 * 0.16 * smoothstep(0.86, 1.0, up);
  col *= 0.72 + 0.5 * pores;
  // The lamp over the door is red, and off to the left.
  float lamp = exp(-length((p - vec2(-30.0, 60.0)) / vec2(330.0, 300.0)));
  float to = turned > 0.5 ? face : 0.5 + 0.35 * face;
  col += u_c4 * 0.34 * lamp * to * up * (0.7 + 0.4 * pores);
  vec2 e = min(f, 1.0 - f) * S;
  col *= 0.25 + 0.75 * smoothstep(0.4, 2.2, min(e.x, e.y));
  col *= 1.12 - 0.4 * smoothstep(80.0, 780.0, length(p - vec2(150.0, 50.0)));
  return col;
}
` }
