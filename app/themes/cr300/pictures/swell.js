// Swell: one surface drawn in single lines, each hiding what goes on behind it: two rings of waves, going out
// from two places and through each other.
export default { fine: true, source: `
vec3 thin(vec3 c, float k) {
  float m = 1.0 - luma(c);
  float most = 1.0 - u_look.x;
  float knee = 0.55 * most;
  float f = m > knee ? (knee + (most - knee) * (1.0 - exp(-(m - knee) / (most - knee)))) / m : 1.0;
  return (f - 1.0) * (1.0 - c) * k;
}
vec2 one(vec2 g, vec2 c, float t) {
  vec2 d = g - c;
  float r = length(d) + 0.001;
  float a = 6.0 * r - 0.8 * t;
  float f = exp(-0.55 * r);
  // Its height, and how it slopes across the screen.
  return vec2(sin(a) * f, (6.0 * cos(a) - 0.55 * sin(a)) * f * d.x / r);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.3 * g_pan;
  vec3 col;
  vec2 c1 = vec2(-0.75 + 0.2 * sin(0.1 * t), 0.1);
  vec2 c2 = vec2(1.15 + 0.2 * cos(0.083 * t), -0.35 + 0.2 * sin(0.07 * t));
  // From the nearest row the point could be behind, going back, till there is nothing left to see through.
  float first = floor((478.0 - q.y - 74.0) / 10.5);
  float left = 1.0;
  float ink = 0.0;
  col = vec3(0.0);
  for (int i = 0; i < 17; i++) {
    float k = max(first, -7.0) + float(i);
    float base = 478.0 - 10.5 * k;
    float deep = 1.0 / (1.0 + 0.012 * k);
    vec2 g = vec2((q.x - 400.0) / 250.0 / deep, (k - 21.0) * 0.105);
    vec2 h = one(g, c1, t) + one(g, c2, t);
    float slope = 36.0 * h.y / 250.0;
    float off = (q.y - base + 36.0 * h.x * deep) / sqrt(1.0 + slope * slope);
    if (off < -1.8) continue;
    float hi = clamp(0.5 + 0.42 * h.x, 0.0, 1.0) * 4.0;
    vec3 c = hi < 1.0 ? mix(u_c5, u_c4, hi) : hi < 2.0 ? mix(u_c4, u_c3, hi - 1.0) : hi < 3.0 ? mix(u_c3, u_c1, hi - 2.0) : mix(u_c1, u_c2, hi - 3.0);
    float line = exp(-off * off / 0.8);
    float over = max(line, smoothstep(-0.4, 0.4, off));
    vec3 body = mix(u_c0, c, 0.1 + 0.2 * clamp(0.5 + 0.5 * h.x, 0.0, 1.0) * exp(-max(off, 0.0) / 9.0));
    col += left * over * mix(body, c, line);
    ink += left * over * line;
    left *= 1.0 - over;
    if (left < 0.01) break;
  }
  col += left * u_c0;
  // Toward plain paper behind the song's words.
  float words = 0.34 * (1.0 - u_page.x) * smoothstep(345.0, 440.0, p.x) * smoothstep(62.0, 112.0, p.y) * smoothstep(384.0, 344.0, p.y);
  col = mix(col, u_c0, words);
  spark = thin(col, 0.6 * ink * (1.0 - words));
  return col;
}
` }
