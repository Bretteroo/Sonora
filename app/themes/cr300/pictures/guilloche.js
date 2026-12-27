// Guilloche: the engine-turned lines of banknotes and watch dials: a rosette about the cover of what
// plays and braided bands across the sheet, all of single fine lines, turning through one another so
// that new figures keep coming up where they cross.
export default { fine: true, source: `
// How much of a set of turned lines is at a point: n lines, each a circle drawn in and out many times
// as it goes round, and each set off from the last.
float rosette(float r, float a, float from, float gap, float many, float deep, float lobes, float shift, float turn_) {
  float ink = 0.0;
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    if (k >= many) break;
    float th = lobes * a + shift * k + turn_;
    float R = from + gap * k + deep * sin(th) + 0.28 * deep * sin(2.0 * th + turn_);
    float steep = deep * lobes * (cos(th) + 0.56 * cos(2.0 * th + turn_)) / max(r, 1.0);
    float d = abs(r - R) / sqrt(1.0 + steep * steep);
    ink = max(ink, smoothstep(0.95, 0.15, d));
  }
  return ink;
}
float braid(vec2 p, float mid, float high, float wave, float t, float flip) {
  float ink = 0.0;
  for (int i = 0; i < 9; i++) {
    float k = float(i) / 9.0 * TAU;
    float th = p.x * wave + k + t;
    float swell = high * (0.62 + 0.38 * sin(p.x * 0.011 + 0.3 * t));
    float y = mid + flip * swell * sin(th);
    float steep = swell * wave * cos(th);
    ink = max(ink, smoothstep(0.9, 0.15, abs(p.y - y) / sqrt(1.0 + steep * steep)));
  }
  return ink;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 mid = mix(u_ring.xy, u_art.xy, u_move.x);
  float body = mix(u_ring.z, u_art.z, u_move.x);
  // The ground: a tint of the finest lines, that rise and fall over a shape too faint to name.
  vec3 paper = mix(u_c0, u_c4, 0.3 + 0.4 * noise(p * 0.004 + own(1.0)));
  float lift = 5.0 * sin(p.x * 0.011 + 0.09 * t) * sin(p.y * 0.017 - 0.05 * t);
  float tint_ = smoothstep(0.42, 0.24, abs(fract((p.y + lift + 0.4 * g_pan.y) / 4.4) - 0.5));
  vec3 col = mix(paper, mix(u_c1, u_c3, 0.5 + 0.5 * sin(p.x * 0.006 + 0.07 * t)), 0.2 * (1.0 - tint_));
  // Bands braided from side to side.
  vec2 q = p + vec2(0.4, 0.25) * g_pan;
  float b = braid(q, 61.0, 31.0, 0.031, 0.31 * t, 1.0);
  col = mix(col, u_c3, 0.8 * b);
  b = braid(q, 61.0, 31.0, 0.031, 0.31 * t + 0.35, -1.0);
  col = mix(col, u_c1, 0.7 * b);
  b = braid(q, 389.0, 36.0, 0.026, -0.27 * t, 1.0);
  col = mix(col, u_c2, 0.75 * b);
  b = braid(q, 389.0, 36.0, 0.026, -0.27 * t + 0.35, -1.0);
  col = mix(col, u_c5, 0.75 * b);
  // The rosette: three sets of lines about the cover, turning at three rates.
  vec2 d = p - mid;
  float r = length(d);
  float a = atan(d.y, d.x);
  float breath = 1.0 + 0.05 * sin(0.21 * t);
  if (r < 3.4 * body) {
    float clear = smoothstep(3.1 * body, 2.2 * body, r) * smoothstep(0.8 * body, 1.0 * body, r);
    col = mix(col, paper, 0.72 * clear);
    float one = rosette(r, a, 1.36 * body, 0.052 * body, 9.0, 0.19 * body * breath, 12.0, 0.22, 0.33 * t);
    float two = rosette(r, a, 1.72 * body, 0.055 * body, 9.0, 0.24 * body * breath, 18.0, -0.26, -0.27 * t);
    float three = rosette(r, a, 2.25 * body, 0.05 * body, 9.0, 0.3 * body, 8.0, 0.3, 0.19 * t);
    col = mix(col, u_c2, 0.8 * three);
    col = mix(col, u_c3, 0.85 * two);
    col = mix(col, u_c1, 0.92 * one);
  }
  col *= 0.985 + 0.03 * noise(p * 0.8);
  return mix(col, u_c0, 0.42 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x) * smoothstep(80.0, 110.0, p.y) * smoothstep(372.0, 345.0, p.y));
}
` }
