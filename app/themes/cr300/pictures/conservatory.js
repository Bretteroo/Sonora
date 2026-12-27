// Conservatory: under glass, in among the great leaves: cheese plants and palms and bananas, green
// behind green, all of them a little on the move, with the sun coming down through the panes.
export default { fine: true, source: `
// A leaf lying along x from its stalk at 0 to its tip at 1. Its shape is in x (how far outside),
// how far along the nearest of its side ribs in y, how far from its middle in z.
vec3 monstera(vec2 q) {
  float x = q.x;
  float w = 0.52 * pow(clamp(x + 0.13, 0.0, 1.0), 0.42) * pow(clamp(1.03 - x, 0.0, 1.0), 0.62) * 1.32;
  if (x < 0.02) w = 0.38 * sqrt(max(1.0 - pow((x - 0.02) / 0.15, 2.0), 0.0));
  float y = abs(q.y);
  // Cut in from the edge between one rib and the next, and holed near the middle.
  float v = (x - 0.42 * y) * 7.0;
  float f = abs(fract(v) - 0.5);
  float d = y - w;
  d = max(d, (0.13 * smoothstep(0.36, 0.7, y / max(w, 0.02)) - f) * 0.14);
  vec2 h = vec2((fract(v) - 0.5) / 7.0, y - 0.2 * w);
  float hole = length(h * vec2(1.0, 0.62)) - 0.017;
  d = max(d, -hole);
  return vec3(d, 0.5 - f, y);
}
vec3 banana(vec2 q) {
  float x = q.x;
  float w = 0.2 * pow(clamp(x, 0.0, 1.0), 0.3) * pow(clamp(1.0 - x, 0.0, 1.0), 0.42) * 1.35;
  float y = abs(q.y);
  float v = (x - 0.5 * y) * 26.0;
  float torn = step(0.8, hash1(floor(v) + (q.y > 0.0 ? 40.0 : 0.0)));
  float d = y - w;
  d = max(d, torn * (0.018 * smoothstep(0.2, 1.0, y / max(w, 0.01)) - abs(fract(v) - 0.5) / 26.0));
  return vec3(d, 0.5 - abs(fract(v) - 0.5), y);
}
vec3 palm(vec2 q) {
  float x = q.x;
  float y = abs(q.y);
  float w = 0.3 * pow(clamp(x, 0.0, 1.0), 0.4) * pow(clamp(1.0 - x, 0.0, 1.0), 0.5) * 1.45;
  float v = (x - 0.62 * y) * 24.0;
  float f = abs(fract(v) - 0.5);
  float blade = (f - 0.36 * (1.0 - 0.8 * y / max(w, 0.01))) / 24.0 * 0.85;
  float d = max(y - w, blade);
  d = min(d, max(y - 0.006, max(-x, x - 1.0)));
  return vec3(d, f, y);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // The house itself: white iron and old glass, going up to a ridge, and the day past it.
  vec2 q = p + 0.08 * g_pan;
  vec3 col = mix(u_c1, u_c0, 0.35 + 0.65 * smoothstep(420.0, 0.0, length(q - vec2(250.0, 10.0))));
  float bar = min(abs(fract(q.x / 66.0 + 0.0011 * (q.x - 400.0) * q.y / 66.0) - 0.5) * 66.0, 40.0);
  bar = 33.0 - bar;
  float arch = abs(fract((q.y + 0.00055 * (q.x - 400.0) * (q.x - 400.0)) / 104.0) - 0.5) * 104.0;
  arch = 52.0 - arch;
  vec2 pane = floor(vec2(q.x / 66.0 + 0.0011 * (q.x - 400.0) * q.y / 66.0, (q.y + 0.00055 * (q.x - 400.0) * (q.x - 400.0)) / 104.0));
  col = mix(col, u_c0, 0.5 * hash2(pane + 3.0));
  col = mix(col, mix(u_c1, u_c3, 0.26), 0.55 * max(smoothstep(2.2, 1.0, bar), smoothstep(3.4, 2.0, arch)));
  col = mix(col, mix(u_c2, u_c1, 0.5), 0.5 * smoothstep(0.42, 0.62, fbm3(q * 0.009 + own(1.0))) * smoothstep(120.0, 420.0, q.y));
  float sway = sin(t * 0.64);
  // The leaves: the far ones first, small and pale; the near ones great, and dark, from the corners.
  for (int i = 0; i < 15; i++) {
    float k = float(i);
    vec2 h = hash22(vec2(k + 1.0, 8.0 + floor(u_seed)));
    float near = k / 14.0;
    float long_ = mix(150.0, 330.0, near) * (0.86 + 0.28 * h.x);
    float turn_ = fract(k * 0.618 + 0.13 * h.y);
    // Round the edge of the screen, all pointing in.
    vec2 root = turn_ < 0.3 ? vec2(-46.0, 470.0 * turn_ / 0.3) : turn_ < 0.72 ? vec2(-20.0 + 860.0 * (turn_ - 0.3) / 0.42, 478.0) : vec2(850.0, 470.0 * (1.0 - (turn_ - 0.72) / 0.28));
    vec2 aim = vec2(400.0, 150.0) + vec2(330.0, 150.0) * (hash22(vec2(k + 9.0, 3.0)) - 0.5) - root;
    float a = atan(aim.y, aim.x) + 0.5 * (h.y - 0.5) + (0.05 + 0.05 * h.x) * sin(t * (0.56 + 0.4 * h.y) + 6.0 * h.x) + 0.035 * sin(t * 0.64 - 0.004 * root.x);
    vec2 e = p + (0.12 + 0.4 * near) * g_pan - root;
    // Its shade falls on those behind it.
    vec2 es = turn(e - vec2(9.0, 15.0) * (0.4 + near), -a) / long_;
    vec2 el = turn(e, -a) / long_;
    if (el.x < -0.3 || el.x > 1.1 || abs(el.y) > 0.75) continue;
    float bend = 0.16 * (h.x - 0.5) + 0.035 * sin(t * (0.8 + 0.4 * h.y) + 6.0 * h.x + 1.0);
    el.y += bend * el.x * el.x * 2.0;
    es.y += bend * es.x * es.x * 2.0;
    float kind = mod(k, 3.0);
    vec3 s = kind < 0.5 ? monstera(el) : kind < 1.5 ? palm(el) : banana(el);
    float ds = kind < 0.5 ? monstera(es).x : kind < 1.5 ? palm(es).x : banana(es).x;
    col *= 1.0 - (0.1 + 0.12 * near) * smoothstep(0.02, -0.03, ds);
    float px = 0.9 / long_;
    float in_ = smoothstep(px, -px, s.x);
    if (in_ <= 0.0) continue;
    vec3 green = mix(mix(u_c2, u_c3, 0.25 + 0.6 * h.y), u_c4, 0.55 * near * h.x);
    green = mix(green, u_c1, 0.5 * (1.0 - near));
    // One half of it is turned to the light more than the other; between the ribs it swells.
    float half_ = el.y > 0.0 ? 1.0 : -1.0;
    vec2 nrm = vec2(-sin(a), cos(a)) * half_;
    green *= 1.0 + 0.13 * dot(nrm, vec2(-0.5, -0.86)) + 0.12 * (s.y - 0.2);
    green = mix(green, u_c5, 0.2 * smoothstep(0.1, 0.5, s.y) * smoothstep(-0.2, 0.9, dot(nrm, vec2(-0.5, -0.86))));
    // Light through it, where nothing is in the way.
    float sun = smoothstep(0.48, 0.68, fbm3(p * 0.0075 + vec2(0.12 * sway, 0.04 * t) + 3.0 * near));
    green = mix(green, mix(u_c2, u_c5, 0.45), 0.42 * sun);
    float mid = smoothstep(2.0, 0.6, abs(el.y) * long_);
    float rib = kind < 1.5 && kind > 0.5 ? 0.0 : smoothstep(1.1, 0.2, (kind < 0.5 ? (0.5 - s.y) / 7.0 : (0.5 - s.y) / 26.0) * long_) * 0.55;
    green = mix(green, mix(u_c2, u_c0, 0.55), 0.7 * max(mid, rib));
    green *= 1.0 - 0.14 * smoothstep(-0.012, 0.0, s.x);
    col = mix(col, green, in_);
  }
  // Shafts of the sun, with motes in them.
  float ray = p.x * 0.8 + p.y * 0.6;
  float shaft = smoothstep(0.46, 0.7, noise(vec2(ray * 0.012 + 0.056 * t, 2.0))) * smoothstep(460.0, 60.0, p.y);
  col = mix(col, u_c5, 0.3 * shaft);
  vec2 m = p / 27.0 + vec2(0.16 * t, -0.104 * t);
  spark = vec3(0.35) * shaft * step(0.6, hash2(floor(m) + 5.0)) * smoothstep(0.055, 0.02, distance(fract(m), 0.2 + 0.6 * hash22(floor(m))));
  return mix(col, u_c0, 0.52 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
