// Night Blossoms: a cherry tree in full flower after dark, lit from the lanterns under it, with
// the petals coming down a few at a time, and a great many together when the song changes.
export default { fine: true, source: `
// The boughs: where bough k runs, and how far its flowers spread to each side of it there.
vec2 bough(float x, float k) {
  return k < 0.5 ? vec2(28.0 + 0.16 * x + 20.0 * sin(x * 0.011 + 0.4), 25.0 + 11.0 * sin(x * 0.019))
       : k < 1.5 ? vec2(-52.0 + 0.36 * x + 17.0 * sin(x * 0.013 + 2.0), 22.0 + 10.0 * sin(x * 0.023 + 1.0))
       : k < 2.5 ? vec2(410.0 - 0.42 * x + 24.0 * sin(x * 0.01 + 1.0), 20.0 + 11.0 * sin(x * 0.02 + 2.0))
       : vec2(455.0 - 0.19 * x + 18.0 * sin(x * 0.014 + 4.0), 24.0 + 9.0 * sin(x * 0.017));
}
float thick(vec2 q) {
  float d = -9.0;
  for (int i = 0; i < 4; i++) { vec2 b = bough(q.x, float(i)); d = max(d, 1.0 - abs(q.y - b.x) / b.y); }
  return d;
}
// One flower, its middle at 0 and as big as 1: how much of it is here (w), and its light.
vec4 flower(vec2 e, vec2 h, float lit) {
  float r = length(e);
  float a = atan(e.y, e.x) + 6.0 * h.x;
  float s = abs(fract(a / TAU * 5.0) - 0.5) * 2.0;          // 0 down the middle of a petal, 1 between two
  float edge = (0.66 + 0.34 * sqrt(max(1.0 - s * s, 0.0))) * (1.0 - 0.13 * smoothstep(0.16, 0.0, s));
  float in_ = smoothstep(0.06, -0.06, r - edge);
  vec3 c = mix(u_c2, u_c3, smoothstep(0.1, 0.85, r) * (0.75 + 0.25 * h.y));
  c *= 0.8 + 0.3 * lit - 0.22 * smoothstep(0.62, 1.0, s) * smoothstep(0.2, 0.7, r);
  // The heart, deep, and the threads that stand up out of it.
  c = mix(c, vec3(0.75, 0.08, 0.22), 0.8 * smoothstep(0.24, 0.08, r));
  float b = a / TAU * 15.0;
  float x = (fract(b) - 0.5) / 15.0 * TAU * r;
  float long_ = 0.32 + 0.16 * hash1(floor(b) + 9.0 * h.x);
  c = mix(c, vec3(1.0, 0.86, 0.45), 0.85 * smoothstep(0.055, 0.02, length(vec2(x, r - long_))));
  return vec4(c, in_);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // The sky, and lanterns, blurred, along the foot of it.
  float glow = exp(-length((p - vec2(300.0, 520.0)) / vec2(460.0, 210.0)));
  vec3 col = mix(u_c0, u_c1, 0.3 + 0.35 * smoothstep(-50.0, 450.0, p.y)) + u_c5 * 0.05 * glow;
  for (int i = 0; i < 7; i++) {
    float k = float(i);
    vec2 h = hash22(vec2(k + 2.0, 6.0 + floor(u_seed)));
    vec2 m = vec2(-20.0 + 140.0 * k + 40.0 * h.x, 424.0 - 32.0 * h.y + 2.0 * sin(t * 0.5 + k)) - 0.1 * g_pan;
    float r = length((p - m) * vec2(1.0, 0.86));
    float R = 17.0 + 7.0 * h.y;
    col += mix(u_c5, vec3(1.0, 0.36, 0.2), 0.5 * h.x) * 0.1 * smoothstep(R, R - 7.0, r);
    spark += u_c5 * 0.055 * exp(-r / 24.0) + u_c5 * 0.09 * smoothstep(R, R - 9.0, r);
  }
  float sway = 2.6 * sin(t * 0.6) + 1.3 * sin(t * 1.37);
  // Far flowers, out of focus, then near ones, one tree in front of another.
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    vec2 q = p + (0.12 + 0.22 * f) * g_pan + (0.5 + 0.5 * f) * vec2(sway, 0.4 * sway) + (i == 0 ? vec2(170.0, 46.0) : vec2(0.0));
    // The wood of it.
    if (i > 0) for (int j = 0; j < 4; j++) {
      float k = float(j);
      vec2 b = bough(q.x, k);
      float slope = bough(q.x + 2.0, k).x - bough(q.x - 2.0, k).x;
      float off = (q.y - b.x) / sqrt(1.0 + slope * slope / 16.0);
      float wide = (k < 1.5 ? mix(8.0, 1.5, clamp(q.x / 760.0, 0.0, 1.0)) : mix(1.5, 8.0, clamp(q.x / 800.0, 0.0, 1.0))) * (0.9 + 0.25 * noise(vec2(q.x * 0.05, k)));
      float in_ = smoothstep(0.8, -0.8, abs(off) - wide);
      vec3 bark = u_c4 * (0.35 + 0.5 * noise(vec2(q.x * 0.03, off * 0.7))) + u_c5 * 0.05 * smoothstep(0.0, wide, off);
      col = mix(col, bark, in_);
      spark *= 1.0 - in_;
    }
    float size = i == 0 ? 25.0 : 21.0;
    vec2 g = q / size;
    vec2 c0 = floor(g);
    float top_ = -1.0;
    vec4 got = vec4(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = c0 + vec2(float(x), float(y));
      vec2 h = hash22(c + 13.0 * f + floor(u_seed));
      vec2 m = (c + 0.5 + 0.62 * (hash22(c + 29.0) - 0.5)) * size;
      float many = thick(m);
      if (h.x > 1.5 * many + 0.42) continue;
      float R = size * (0.5 + 0.22 * h.y);
      vec2 e = (q - m) / R;
      // Some are turned aside, and seen narrow.
      e = turn(e, 6.0 * h.y);
      e.y /= 0.62 + 0.38 * hash2(c + 37.0);
      if (length(e) > 1.15) continue;
      float lit = 0.35 + 0.9 * smoothstep(40.0, 430.0, m.y) + 0.3 * h.y;
      if (h.y > top_) {
        vec4 n = i == 0 ? vec4(mix(u_c2, u_c3, h.y) * (0.6 + 0.4 * lit), smoothstep(1.0, 0.35, length(e))) : flower(e, h, lit);
        if (n.w > 0.02) { got = vec4(n.rgb * (0.55 + 0.6 * lit), n.w); if (n.w > 0.5) top_ = h.y; }
      }
    }
    // The light comes up through them from below; the topmost are nearly dark.
    float near = i == 0 ? 0.42 : 1.0;
    col = mix(col, got.rgb * 0.1 * near, got.w * (i == 0 ? 0.6 : 1.0));
    spark = mix(spark, got.rgb * got.rgb * 0.27 * near, got.w * (i == 0 ? 0.5 : 1.0));
  }
  // Petals, coming down.
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float size = 64.0 + 30.0 * k;
    float fall = 17.0 + 8.0 * k;
    vec2 q = p + (0.3 + 0.3 * k) * g_pan + vec2(24.0 * sin(p.y * 0.009 + 0.4 * t + 2.0 * k) + 9.0 * t, -fall * t);
    vec2 g = q / size + 7.0 * k;
    vec2 c = floor(g);
    vec2 h = hash22(c + 11.0 * k + 3.0);
    float on = step(0.66 - 0.5 * u_move.w, h.x);
    vec2 e = (fract(g) - 0.25 - 0.5 * hash22(c + 23.0)) * size;
    float spin = t * (0.9 + 1.3 * h.y) + 6.0 * h.x;
    e = turn(e, spin);
    e.y /= 0.25 + 0.75 * abs(cos(spin * 1.7 + h.y));
    float R = 3.6 + 1.5 * k;
    float petal = length(vec2(e.x * (0.72 + 0.14 * e.y / R), e.y * 0.86)) - R + 0.9 * smoothstep(1.6, 0.0, abs(e.x)) * step(e.y, 0.0);
    float in_ = smoothstep(0.8, -0.8, petal) * on;
    float lit = 0.4 + 0.8 * smoothstep(60.0, 430.0, p.y);
    vec3 c2 = mix(u_c2, u_c3, 0.35 + 0.5 * h.y);
    col = mix(col, c2 * 0.09 * lit, in_);
    spark = mix(spark, c2 * 0.24 * lit, in_);
  }
  float hush = 1.0 - 0.45 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col * hush;
}
` }
