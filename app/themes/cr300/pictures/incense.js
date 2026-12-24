// Incense: one stick burning in a still room: its smoke goes up as straight as a string, wavers, and
// comes apart into folds and veils, each of them the same thin sheet seen edge-on and full on.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 foot = vec2(618.0, 408.0) + 0.3 * g_pan;
  vec2 d = p - foot;
  vec3 col = mix(u_c0, u_c1, 0.3 + 0.7 * exp(-length((p - vec2(560.0, 150.0)) / vec2(360.0, 260.0))));
  float up = -d.y / 400.0;
  // The sheet of smoke, taken as threads side by side: where the sheet turns edge-on they crowd
  // together and it is bright, and where it is spread they part and it is only a veil.
  if (up > 0.0 && abs(d.x) < 30.0 + 330.0 * smoothstep(0.1, 0.7, up)) {
    float loose = smoothstep(0.16, 1.0, up);
    vec3 smoke = vec3(0.0);
    float last = 0.0;
    float rise = up * 2.1 - t * 0.17;
    for (int i = 0; i < 18; i++) {
      float s = float(i) / 17.0;
      float k = s * 0.95;
      float a = noise(vec2(rise * 1.15 + 0.35 * k, 3.0 + 1.3 * k + t * 0.02)) - 0.5;
      float b = noise(vec2(rise * 2.7 - 0.6 * k + 9.0, 7.0 + 2.1 * k - t * 0.03)) - 0.5;
      float c = sin(rise * 14.0 + 3.1 * k + 5.0 * b);
      float x = 460.0 * a * loose * (0.35 + 0.65 * loose) + 210.0 * b * loose * loose + 13.0 * c * loose * loose;
      x += (s - 0.5) * (3.0 + 46.0 * loose) - 34.0 * loose + 5.0 * sin(up * 9.0 - t * 0.9) * smoothstep(0.03, 0.2, up);
      if (i > 0) {
        // Between this thread and the last, the sheet is as thick as the two are near.
        float lo = min(x, last);
        float hi = max(x, last);
        float wide = hi - lo + 1.1;
        float in_ = smoothstep(lo - 1.6, lo + 0.4, d.x) * smoothstep(hi + 1.6, hi - 0.4, d.x);
        smoke += 1.35 * in_ * mix(u_c2, u_c4, 0.7 * s * loose) / wide;
      }
      last = x;
    }
    float thin = mix(1.0, 0.8, loose) * smoothstep(1.08, 0.7, up) * (0.86 + 0.14 * noise(vec2(t * 0.6, 2.0)));
    smoke *= thin * (1.0 + 0.5 * u_move.w);
    col += 0.4 * smoke * mix(0.3, 1.0, smoothstep(0.0, 0.25, up));
    spark += 0.14 * smoke * smoke;
    col += u_c2 * 0.02 * loose * exp(-pow(d.x / 170.0, 2.0)) * fbm3(p * 0.008 + vec2(0.0, t * 0.1));
  }
  // The stick, leaning a little, the coal at its end breathing, and the brass it stands in.
  vec2 s = turn(d, -0.11);
  float stick = smoothstep(1.5, 0.6, abs(s.x)) * step(0.0, s.y) * step(s.y, 60.0);
  float ash = smoothstep(9.0, 4.0, s.y);
  float draw = 0.6 + 0.4 * noise(vec2(t * 0.8, 5.0));
  col = mix(col, mix(vec3(0.05, 0.028, 0.016), vec3(0.1), ash), stick);
  float r = length(s - vec2(0.0, 1.0));
  col += u_c3 * draw * (0.34 * exp(-r / 5.0) + 0.05 * exp(-r / 34.0));
  spark += mix(u_c3, vec3(1.0, 0.8, 0.5), 0.35) * draw * 0.9 * exp(-r * r / 4.5);
  return col;
}
` }
