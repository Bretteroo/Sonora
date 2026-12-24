// Laser Show: fans of green, blue, and pink light over a crowd in the dark, opening and closing and
// crossing one another, each beam seen only where the smoke drifts through it.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.25 * g_pan;
  // The smoke: slow sheets of it, and finer wisps in them.
  float smoke = fbm(q * 0.0055 + vec2(-t * 0.045, t * 0.012) + own(1.0));
  float wisp = fbm3(q * 0.021 + vec2(-t * 0.11, t * 0.03));
  float air = 0.22 + 1.25 * smoothstep(0.28, 0.75, smoke) * (0.55 + 0.75 * wisp);
  vec3 col = u_c0 + u_c4 * 0.35 * air * smoothstep(460.0, 120.0, p.y);
  float beat = 1.0 + 0.8 * u_move.w;
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    // Two at the foot of the stage, two up in the rig.
    vec2 from = i == 0 ? vec2(-30.0, 420.0) : i == 1 ? vec2(840.0, 432.0) : i == 2 ? vec2(255.0, -26.0) : vec2(640.0, -26.0);
    float aim = i == 0 ? -0.52 : i == 1 ? 3.6 : i == 2 ? 1.25 : 1.95;
    float slow = t * (0.16 + 0.021 * f) + 1.7 * f;
    aim += 0.34 * sin(slow) + 0.1 * sin(2.3 * slow + f);
    float open = 0.07 + 0.95 * pow(0.5 + 0.5 * sin(t * (0.21 + 0.017 * f) + 2.1 * f), 1.5);
    vec3 hue = i == 0 ? u_c1 : i == 1 ? u_c3 : i == 2 ? u_c2 : mix(u_c1, u_c2, 0.35);
    vec2 d = q - from;
    float r = length(d);
    float a = atan(d.y, d.x) - aim;
    a = mod(a + 3.14159265, TAU) - 3.14159265;
    // Eleven beams to a fan, evenly over it: only the nearest two can be seen from here.
    float g = clamp(a / open + 0.5, -0.12, 1.12) * 10.0;
    for (int j = 0; j < 2; j++) {
      float k = floor(g) + float(j);
      if (k < 0.0 || k > 10.0) continue;
      float off = (a - (k / 10.0 - 0.5) * open) * r;
      if (abs(a) > 1.5) continue;
      // Every so often a beam is shut for a moment.
      float on = smoothstep(0.12, 0.3, noise(vec2(t * 0.8 + 7.0 * k, 5.0 + 11.0 * f)));
      float far = 1.0 / (1.0 + r / 620.0);
      float core = exp(-off * off / 1.5);
      col += hue * on * far * air * beat * (0.36 * core + 0.055 * exp(-abs(off) / 7.0));
      spark += mix(hue, vec3(1.0), 0.25) * on * far * (0.12 + 0.88 * smoothstep(0.3, 1.1, air)) * core * 0.3 * beat;
    }
    // Between the beams, the sheet of light they sweep, faint.
    col += hue * 0.05 * air * smoothstep(0.6 * open + 0.05, 0.4 * open, abs(a)) / (1.0 + r / 400.0) * beat;
    // The lamp itself.
    spark += hue * 0.5 * exp(-r / 16.0);
  }
  // The crowd: heads, and arms here and there in the air.
  float x = p.x + 0.45 * g_pan.x;
  float crowd = 460.0;
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    float size = 21.0 + 10.0 * f;
    for (int j = -1; j <= 1; j++) {
      float c = floor(x / size) + float(j);
      vec2 h = hash22(vec2(c, 5.0 + 3.0 * f));
      float cx = (c + 0.25 + 0.5 * h.x) * size;
      float top = 423.0 + 13.0 * f - 13.0 * h.y - 2.2 * abs(sin(t * 2.1 + 6.0 * h.x));
      float rr = size * 0.36;
      float dx = (x - cx) / rr;
      if (abs(dx) < 1.0) crowd = min(crowd, top + rr * (1.0 - sqrt(1.0 - dx * dx)));
      // Shoulders.
      crowd = min(crowd, top + 1.9 * rr + 0.35 * dx * dx * rr);
      if (h.y > 0.8) {
        // An arm up, thinner toward the wrist, and the hand at its end.
        float tip = top - 17.0 - 9.0 * h.x;
        float up = clamp((top + 14.0 - p.y) / (top + 14.0 - tip), 0.0, 1.0);
        float ax = cx + rr * 1.25 + (5.0 * (h.x - 0.5) + 2.6 * sin(t * 2.1 + 6.0 * h.x)) * up;
        if (abs(x - ax) < mix(2.5, 1.1, up) + 0.3 * f) crowd = min(crowd, tip);
        float hand = length(vec2(x - ax, (p.y - tip) * 0.8)) - 2.1 - 0.4 * f;
        if (hand < 0.0) crowd = min(crowd, p.y - 1.0);
      }
    }
  }
  float dark = smoothstep(crowd - 0.8, crowd + 0.8, p.y);
  col = mix(col, u_c0 * 0.5 + 0.12 * col * smoothstep(crowd + 5.0, crowd, p.y), dark);
  spark *= 1.0 - dark;
  return col;
}
` }
