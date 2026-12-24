// Harmonics: a note taken apart: its fundamental and the overtones over it, each a ribbon of colored
// light swinging twice, three times, four times as often as the first, and the white line that is
// all of them together. Each song mixes them in its own way.
export default { fine: true, source: `
// How much of overtone n a song has in it.
float partOf(float n, float which) {
  float h = hash2(vec2(n + 3.0, which * 7.0 + 2.0 + floor(u_seed)));
  return (0.32 + 0.95 * h) / pow(n, 0.62);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.3 * g_pan;
  float mid = 232.0;
  float x = q.x / W;
  vec3 col = u_c0 + u_c1 * 0.05 * exp(-abs(q.y - mid) / 120.0);
  float over = smoothstep(0.0, 1.0, u_tune.z);
  float swell = 1.0 + 0.45 * u_move.w;
  float sum = 0.0;
  float steep = 0.0;
  for (int i = 0; i < 7; i++) {
    float n = float(i) + 1.0;
    float part = mix(partOf(n, u_tune.y), partOf(n, u_tune.x), over);
    // Each breathes by itself, and leans in from the two ends of the screen.
    float breath = 0.62 + 0.38 * sin(t * (0.19 + 0.043 * n) + 1.7 * n);
    float amp = 172.0 * part * breath * swell * (0.45 + 0.55 * u_page.z);
    float ends = sin(3.14159265 * clamp(x * 0.92 + 0.04, 0.0, 1.0));
    float w = n * 4.1;
    float ph = w * x - t * (0.34 + 0.055 * n) + 2.1 * n;
    float y = amp * ends * sin(ph);
    float dy = amp * ends * cos(ph) * w / W;
    sum += y;
    steep += dy;
    vec3 hue = n < 1.5 ? u_c1 : n < 2.5 ? u_c2 : n < 3.5 ? u_c3 : n < 4.5 ? u_c4 : n < 5.5 ? u_c5 : n < 6.5 ? u_c2 : u_c3;
    // The ribbon: from the still line out to the wave, brightest at its edge.
    float d = q.y - mid;
    float in_ = smoothstep(0.0, 1.0, d / (y + 0.0001)) * smoothstep(1.0 + 1.5 / (abs(y) + 1.0), 1.0, d / (y + 0.0001)) * step(0.0, d * y);
    float off = abs(d - y) / sqrt(1.0 + dy * dy);
    float edge = exp(-off * off / 2.0);
    float dim = 1.0 / (0.75 + 0.25 * n);
    col += hue * dim * (0.1 * in_ * pow(clamp(d / (y + 0.0001), 0.0, 1.0), 2.2) + 0.34 * edge + 0.05 * exp(-off / 11.0));
    spark += hue * dim * 0.16 * edge;
    // Its echoes: the same wave a moment ago, and before that, going fainter.
    for (int j = 1; j < 3; j++) {
      float b = float(j);
      float ph2 = ph + 0.11 * b * n;
      float y2 = amp * ends * sin(ph2) * (1.0 - 0.13 * b);
      float dy2 = amp * ends * cos(ph2) * w / W;
      float o2 = abs(d - y2) / sqrt(1.0 + dy2 * dy2);
      col += hue * dim * 0.085 * exp(-o2 * o2 / 1.7) * (1.0 - 0.27 * b);
    }
  }
  float all = abs(q.y - mid - 0.42 * sum) / sqrt(1.0 + 0.18 * steep * steep);
  col += vec3(0.75, 0.86, 1.0) * (0.2 * exp(-all * all / 2.6) + 0.028 * exp(-all / 9.0));
  spark += vec3(0.85, 0.92, 1.0) * 0.4 * exp(-all * all / 1.3);
  return col;
}
` }
