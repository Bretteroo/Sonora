// Snow Globe: a village at night with the snow coming down on it: every window lit, smoke going up
// from the chimneys, and flakes from right against the glass to far off over the hill. Turn the
// wheel and it swirls, as it would if the whole of it were a globe that had been picked up.
export default { fine: true, source: `
float snowHill(float x, float k) {
  return k < 0.5 ? 262.0 - 46.0 * sin(x * 0.0061 + 0.6) - 20.0 * sin(x * 0.0137 + 2.0)
       : k < 1.5 ? 318.0 + 21.0 * sin(x * 0.0071 + 2.2) + 8.0 * sin(x * 0.019)
       : 384.0 + 17.0 * sin(x * 0.0083 + 0.4) + 6.0 * sin(x * 0.024 + 1.0);
}
// A house: d from the middle of its foot, up being less; w half its width, h to its eaves. Gives how
// much of it is here (x), its roof (y), its windows (z), and the snow on it (w).
vec4 house(vec2 d, float w, float h, float k) {
  float wall = max(abs(d.x) - w, max(-d.y - h, d.y - 6.0));
  float pitch = w * 0.95;
  float roof = max((abs(d.x) * 0.95 - (pitch + 5.0 + d.y + h)) * 0.72, d.y + h);
  float chimney = max(abs(d.x - 0.5 * w) - 3.4, max(d.y + h, -d.y - h - pitch * 0.94));
  float in_ = smoothstep(0.7, -0.7, min(min(wall, roof), chimney));
  float cap = smoothstep(0.7, -0.7, roof);
  float slope = (abs(d.x) * 0.95 - (pitch + 5.0 + d.y + h)) * 0.72;
  float snow = smoothstep(0.7, -0.7, max(roof, -(slope + 4.6 + 0.5 * sin(d.x * 0.5 + k))));
  snow = max(snow, smoothstep(0.7, -0.7, max(abs(d.x - 0.5 * w) - 4.4, abs(d.y + h + pitch * 0.94) - 2.0)));
  // Windows in twos, one of them a door on the ground, and a small one under the roof.
  vec2 c = vec2(abs(d.x) - 0.48 * w, mod(-d.y, 21.0) - 12.0);
  float floor_ = floor(-d.y / 21.0);
  float win = max(abs(c.x) - 3.9, abs(c.y) - 5.2);
  float lit = step(0.24, hash2(vec2(floor_ + (d.x > 0.0 ? 7.0 : 0.0), k + 3.0 + floor(u_seed))));
  float win_ = smoothstep(0.7, -0.6, win) * step(-h + 3.0, d.y) * step(d.y, -4.0) * lit;
  float bars = max(smoothstep(0.35, 0.9, abs(c.x)), 0.35) * max(smoothstep(0.35, 0.9, abs(c.y)), 0.35);
  float attic = smoothstep(0.7, -0.6, length(d - vec2(0.0, -h - 0.3 * pitch)) - 2.7);
  return vec4(in_, cap, max(win_ * bars, attic), snow);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float stir = u_move.z;
  // The sky, light with snow, and the moon somewhere behind it.
  float moon = exp(-length((p - vec2(604.0, 74.0)) / vec2(1.25, 1.0)) / 92.0);
  float cloud = fbm3(p * vec2(0.0042, 0.0075) + vec2(t * 0.012, 0.0) + own(1.0));
  vec3 col = mix(u_c0, u_c1, 0.32 + 0.5 * smoothstep(-40.0, 330.0, p.y) + 0.26 * (cloud - 0.5));
  col += u_c2 * 0.11 * moon * (0.7 + 0.6 * cloud);
  spark += u_c2 * 0.16 * smoothstep(23.0, 19.0, length(p - vec2(604.0, 74.0))) * (0.5 + 0.5 * cloud);
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 q = p + (0.15 + 0.3 * k) * g_pan * vec2(1.0, 0.35);
    float y = snowHill(q.x, k);
    float shade = 0.3 + 0.2 * k;
    // The firs along the top of it.
    float gap = 34.0 + 15.0 * k;
    float n = floor(q.x / gap);
    for (int j = -1; j <= 1; j++) {
      float m = n + float(j);
      vec2 h = hash22(vec2(m + 60.0, k * 9.0 + 4.0 + floor(u_seed)));
      if (h.x < 0.42) continue;
      float x = (m + 0.5 + 0.5 * (h.y - 0.5)) * gap;
      float tall = (24.0 + 13.0 * k) * (0.75 + 0.6 * h.y);
      vec2 d = vec2(q.x - x, q.y - snowHill(x, k) - 3.0);
      float u = -d.y / tall;
      if (u < 0.0 || u > 1.05) continue;
      float tier = fract(u * 4.0);
      float wide = tall * 0.31 * (1.0 - u) * (0.72 + 0.5 * (1.0 - tier));
      float in_ = smoothstep(0.8, -0.8, abs(d.x) - wide);
      float snow = smoothstep(0.42, 0.75, tier + 0.4 * noise(q * 0.4) - 0.2 - 0.2 * d.x / max(wide, 1.0));
      col = mix(col, mix(u_c4 * (0.5 + 0.3 * k), mix(u_c1, u_c2, shade) * 0.52, snow), in_);
      spark *= 1.0 - in_;
    }
    // The houses, along the two nearer hills.
    if (i > 0) {
      float lot = 96.0 + 30.0 * k;
      float c0 = floor(q.x / lot);
      for (int j = -1; j <= 1; j++) {
        float m = c0 + float(j);
        vec2 h = hash22(vec2(m + 20.0, k * 5.0 + 2.0 + floor(u_seed)));
        if (h.x < 0.2) continue;
        float size = 0.72 + 0.34 * k;
        float x = (m + 0.5 + 0.36 * (h.y - 0.5)) * lot;
        float foot = snowHill(x, k);
        vec2 d = (q - vec2(x, foot)) / size;
        // Its smoke, leaning with the wind.
        float w = 17.0 + 8.0 * h.y;
        float tall = h.x > 0.7 ? 42.0 : 23.0;
        vec2 top_ = vec2(0.5 * w, -tall - 0.94 * 0.95 * w);
        vec2 e = d - top_;
        if (e.y < 0.0 && e.y > -110.0) {
          float up = -e.y / 110.0;
          float bend = 26.0 * up * up + 7.0 * sin(up * 9.0 - t * 0.7 + 5.0 * h.x) * up;
          float smoke = exp(-pow((e.x - bend) / (2.6 + 13.0 * up), 2.0)) * (1.0 - up) * smoothstep(0.0, 0.05, up);
          col = mix(col, u_c2 * 0.2, 0.75 * smoke * (0.5 + 0.7 * noise(vec2(e.x * 0.14, e.y * 0.1 + t * 1.1))));
        }
        // The light from its windows on the snow before it.
        vec2 g = (q - vec2(x, foot + 9.0)) / size;
        float pool = exp(-dot(g / vec2(27.0, 9.0), g / vec2(27.0, 9.0)));
        vec4 b = house(d, w, tall, m + 11.0 * k);
        col = mix(col, u_c4 * 0.8 + u_c3 * 0.012 * smoothstep(-tall, 0.0, d.y), b.x);
        spark *= 1.0 - b.x;
        col = mix(col, mix(u_c1, u_c2, shade + 0.1) * 0.6, b.w);
        col = mix(col, u_c3 * 0.3, b.z);
        spark += u_c3 * b.z * (0.5 + 0.06 * sin(t * 1.3 + 9.0 * h.x));
        spark += u_c3 * 0.045 * exp(-length(d + vec2(0.0, 0.5 * tall)) / 22.0) * (1.0 - b.x);
        col += u_c3 * 0.05 * pool * step(snowHill(q.x, k), q.y);
      }
    }
    // The hill itself: snow, blue in the hollows.
    float in_ = smoothstep(-0.8, 0.8, q.y - y);
    float roll = smoothstep(0.0, 90.0, q.y - y);
    vec3 white = mix(u_c1, u_c2, shade + 0.16 * noise(q * vec2(0.012, 0.03)) - 0.24 * roll) * (0.4 + 0.1 * k);
    white += u_c2 * 0.05 * exp(-(q.y - y) / 5.0);
    // What was added before the hill that is its windows' light stays on it.
    col = mix(col, white + max(col - u_c4, 0.0) * 0.25, in_);
    spark *= 1.0 - in_;
    vec2 gl = q / 7.0;
    float glint = step(0.86, hash2(floor(gl))) * smoothstep(0.17, 0.04, distance(fract(gl), 0.2 + 0.6 * hash22(floor(gl) + 3.0))) * smoothstep(0.5, 0.62, noise(q * 0.09 + t * 0.12));
    spark += u_c5 * 0.2 * glint * in_ * (0.4 + 0.3 * k);
  }
  // The snow, five deep.
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    float size = 17.0 + 13.0 * k + 5.0 * k * k;
    float fall = 13.0 + 9.0 * k;
    vec2 q = p + (0.2 + 0.32 * k) * g_pan;
    // Stirred, it goes round.
    vec2 m = q - vec2(300.0, 260.0);
    q += stir * (26.0 + 16.0 * k) * vec2(sin(m.y * 0.012 + t * 0.9 + k), cos(m.x * 0.010 - t * 0.8 + 2.0 * k));
    q.x += 11.0 * sin(q.y * 0.011 + t * 0.32 + 2.0 * k) + t * (4.0 + 2.5 * k);
    q.y -= t * fall;
    vec2 g = q / size + 13.0 * k;
    vec2 cell = floor(g);
    vec2 h = hash22(cell + 5.0 * k + floor(u_seed));
    float R = (0.6 + 0.62 * k) * (0.6 + 0.6 * h.y);
    vec2 at = 0.22 + 0.56 * hash22(cell + 41.0);
    float d = distance(fract(g), at) * size;
    float soft = 0.5 + 0.5 * k * k * 0.22;
    float flake = smoothstep(R + soft, R - soft, d) * step(0.26, h.x);
    float a = (0.75 - 0.1 * k) * flake;
    col = mix(col, u_c2 * 0.14, a * 0.5);
    spark += u_c5 * vec3(0.8, 0.88, 1.0) * a * (0.24 - 0.022 * k);
  }
  float hush = 1.0 - 0.35 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col * hush * (1.0 + 0.2 * u_move.w);
}
` }
