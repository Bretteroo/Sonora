// Plum: sheets of the one color, laid in long curves, each a little in the shade of the next.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = mix(u_c2, u_c1, p.y / 450.0);
  for (int i = 0; i < 7; i++) {
    float f = float(i);
    float x = p.x / 800.0;
    float y = 20.0 + 62.0 * f + 56.0 * sin(2.6 * x + 0.62 * f + 0.4) + 30.0 * sin(4.3 * x - 0.9 * f + 2.0) + 60.0 * (0.5 - x) * (0.5 + 0.12 * f);
    float d = p.y - y;
    // The sheet above throws its shade on this one, softly.
    col *= 1.0 - 0.6 * exp(-max(-d, 0.0) / (20.0 + 4.0 * f)) * step(d, 0.0);
    if (d > 0.0) {
      float v = clamp(d / 150.0, 0.0, 1.0);
      float along = 0.5 + 0.5 * sin(3.1 * x + 1.7 * f);
      col = mix(mix(u_c3, u_c2, 0.45 + 0.4 * along), mix(u_c1, u_c4, 0.5 * along), smoothstep(0.0, 0.9, v));
      col *= 0.9 + 0.5 * exp(-d / 5.0) * along;
      col += u_c5 * 0.05 * exp(-d / 1.3) * along;
    }
  }
  return col * (1.12 - 0.35 * smoothstep(100.0, 800.0, length(p - vec2(170.0, 60.0))));
}
` }
