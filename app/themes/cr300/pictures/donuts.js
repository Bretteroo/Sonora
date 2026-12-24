// Donut Shop: trays and trays of them, just iced: pink, lemon, mint, chocolate, with sprinkles or
// without, rolling slowly by, all giving one small jump to every beat. Somebody has had a bite of
// that one.
export default { fine: true, source: `
vec3 icing(float h) { return h < 0.3 ? u_c2 : h < 0.46 ? u_c3 : h < 0.62 ? u_c4 : h < 0.78 ? vec3(0.62, 0.38, 0.28) : h < 0.9 ? vec3(0.99, 0.97, 0.94) : vec3(0.72, 0.62, 0.95); }
vec3 candy(float h) { h = fract(h) * 6.0; return h < 1.0 ? vec3(1.0, 0.3, 0.45) : h < 2.0 ? vec3(0.25, 0.65, 1.0) : h < 3.0 ? vec3(1.0, 0.85, 0.2) : h < 4.0 ? vec3(0.35, 0.8, 0.45) : h < 5.0 ? vec3(1.0, 0.55, 0.15) : vec3(1.0); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.4 * g_pan + vec2(9.0 * t, -4.0 * t);
  // Paper on the trays, waxed, with a check in it.
  vec2 k = floor(q / 22.0);
  vec3 col = mix(u_c0, u_c1, 0.18 + 0.32 * mod(k.x, 2.0) + 0.32 * mod(k.y, 2.0)) * (0.985 + 0.03 * noise(q * 0.6));
  float beat = t * 1.75;
  float hop = u_page.z * exp(-5.0 * fract(beat)) * sin(min(fract(beat) * 9.0, 3.14159));
  // Set out as oranges are, each row in the gaps of the last.
  const float GX = 118.0;
  const float GY = 102.0;
  for (int pass_ = 0; pass_ < 2; pass_++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    float row = floor(q.y / GY) + float(j);
    float x = q.x / GX - 0.5 * mod(row, 2.0);
    vec2 c = vec2(floor(x) + float(i), row);
    vec2 h = hash22(c + 7.0 + floor(u_seed));
    vec2 h2 = hash22(c + 37.0);
    vec2 m = vec2((c.x + 0.5 + 0.5 * mod(row, 2.0)) * GX, (row + 0.5) * GY) + 7.0 * (h2 - 0.5);
    vec2 d = q - m;
    float R = 45.0 + 4.0 * h2.x;
    float up = hop * (0.5 + 0.5 * h2.y);
    if (length(d) > R + 26.0) continue;
    if (pass_ == 0) {
      vec2 s = d - vec2(6.0, 8.5) * (1.0 + 0.8 * up);
      float l = abs(length(s) - 0.62 * R) - 0.38 * R;
      col *= 1.0 - 0.2 * smoothstep(7.0, -7.0, l);
      continue;
    }
    vec2 e = turn(d / (1.0 + 0.045 * up), 0.09 * t * (h.x - 0.5) + 6.0 * h.y);
    float l = length(e);
    float a = atan(e.y, e.x);
    float ring = abs(l - 0.62 * R) - 0.385 * R;
    // A bite out of one in nine, or of whatever was playing when somebody walked by.
    float bitten = step(0.89, h2.y);
    float bite = 99.0;
    if (bitten > 0.5) for (int b = 0; b < 3; b++) bite = min(bite, length(e - R * vec2(1.02 - 0.05 * abs(float(b) - 1.0), 0.29 * (float(b) - 1.0))) - 0.2 * R);
    ring = max(ring, -bite);
    float in_ = smoothstep(0.7, -0.7, ring);
    if (in_ <= 0.0) continue;
    vec2 lit = turn(vec2(-0.55, -0.83), 0.09 * t * (h.x - 0.5) + 6.0 * h.y);
    // The dough: gold, paler round its waist; it is a tube, and is lit as one.
    float tube = (l - 0.62 * R) / (0.385 * R);
    float slope = tube * dot(e / max(l, 0.1), lit);
    vec3 dough = u_c5 * (0.98 + 0.16 * slope) * (0.96 + 0.08 * noise(e * 0.5 + 9.0 * h));
    dough = mix(dough, vec3(1.0, 0.88, 0.66), 0.55 * smoothstep(0.72, 0.9, abs(tube)));
    dough = mix(dough, vec3(1.0, 0.92, 0.76), smoothstep(5.0, 1.5, bite) * bitten);
    col = mix(col, dough, in_);
    // The icing, that ran a little.
    float run = 3.6 * sin(a * 5.0 + 9.0 * h.x) + 2.2 * sin(a * 9.0 + 5.0 * h.y) + 1.2 * sin(a * 14.0);
    float ice = max(l - 0.885 * R - run * 0.62, 0.355 * R + 0.4 * run - l);
    ice = max(ice, -bite + 1.4);
    vec3 hue = icing(h.x);
    float on = smoothstep(0.7, -0.7, ice);
    vec3 glaze = hue * (1.0 + 0.12 * slope);
    glaze = mix(glaze, vec3(1.0), 0.8 * smoothstep(0.12, 0.03, abs(tube + 0.36 * dot(e / max(l, 0.1), lit) - 0.02)) * smoothstep(0.35, 0.95, dot(e / max(l, 0.1), lit)));
    glaze *= 1.0 - 0.13 * smoothstep(-2.6, 0.0, ice);
    if (h.y < 0.55) {
      // Sprinkles, flung.
      for (int b = 0; b < 2; b++) {
        vec2 g = turn(e, 0.8 * float(b)) / 8.6 + 5.0 * float(b);
        vec2 z = hash22(floor(g) + 3.0 * c);
        vec2 u = turn((fract(g) - 0.35 - 0.3 * hash22(floor(g) + 5.0 + c)) * 8.6, 6.3 * z.y);
        float bar = length(vec2(max(abs(u.x) - 2.1, 0.0), u.y)) - 1.15;
        float there = step(0.34, z.x) * smoothstep(-1.5, -3.5, ice);
        glaze *= 1.0 - 0.18 * there * smoothstep(1.4, 0.0, length(vec2(max(abs(u.x) - 2.1, 0.0), u.y - 0.7)) - 1.2);
        glaze = mix(glaze, candy(z.x * 7.0 + h2.x), there * smoothstep(0.6, -0.6, bar));
      }
    } else if (h.y < 0.8) {
      // Or a thread of another icing, to and fro.
      float line = abs(fract((e.x + 3.0 * sin(e.y * 0.12)) / 11.0) - 0.5) * 11.0 - 1.5;
      glaze = mix(glaze, icing(fract(h.x + 0.47)), 0.94 * smoothstep(0.7, -0.7, line) * smoothstep(-0.5, -2.5, ice));
    } else {
      float dust = smoothstep(0.55, 0.8, noise(e * 0.65 + 3.0 * c));
      glaze = mix(glaze, vec3(1.0), 0.8 * dust);
    }
    col = mix(col, glaze, on * in_);
  }
  return mix(col, u_c0, 0.55 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
