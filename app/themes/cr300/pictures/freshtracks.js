// Fresh Tracks: a snowfield from high over it, first thing in the morning, the firs throwing long
// blue shadows, and a few people out early, each drawing one long easy line down it behind them.
export default { fine: true, source: `
vec3 parka(float k) { k = floor(mod(k, 5.0)); return k < 0.5 ? u_c4 : k < 1.5 ? u_c5 : k < 2.5 ? vec3(0.14, 0.42, 0.85) : k < 3.5 ? vec3(0.85, 0.2, 0.5) : vec3(0.12, 0.6, 0.55); }
// The line that skier k draws, across at a height y: and how it slopes there.
vec2 lineAt(float k, float y, vec2 h) {
  float a = y * (0.021 + 0.008 * h.x) + 6.0 * h.y;
  float wide = 26.0 + 20.0 * h.y;
  float b = y * 0.0047 + 3.0 * h.x;
  return vec2(wide * sin(a) + 34.0 * sin(b), wide * (0.021 + 0.008 * h.x) * cos(a) + 0.16 * cos(b));
}
// The ground: long soft rolls, as high as this.
float drift(vec2 q) { return fbm3(q * vec2(0.0042, 0.0066) + own(1.0)); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // The whole slope goes slowly by beneath.
  float fly = 5.0 * t;
  vec2 q = p + 0.4 * g_pan + vec2(0.0, fly);
  float h0 = drift(q);
  float hx = drift(q + vec2(7.0, 0.0)) - h0;
  float hy = drift(q + vec2(0.0, 7.0)) - h0;
  float lit = 0.5 + 9.0 * (hx * 0.75 + hy * 0.55);
  vec3 col = mix(mix(u_c1, u_c0, 0.3), u_c0, smoothstep(-0.05, 0.75, lit));
  // The wind has combed it, and it glitters.
  float comb = noise(vec2(q.x * 0.022 + q.y * 0.03 + 3.0 * h0, q.y * 0.2 - q.x * 0.09));
  col = mix(col, u_c1, 0.13 * smoothstep(0.52, 0.8, comb));
  vec2 g = q / 5.5;
  float glint = step(0.93, hash2(floor(g))) * smoothstep(0.24, 0.06, distance(fract(g), 0.25 + 0.5 * hash22(floor(g) + 3.0)));
  spark = vec3(0.5) * glint * smoothstep(0.4, 1.0, sin(t * 1.1 + 50.0 * hash2(floor(g) + 7.0)));
  // Their tracks, two thin blue grooves with the snow thrown up beside them.
  for (int i = 0; i < 6; i++) {
    float k = float(i);
    vec2 h = hash22(vec2(k + 2.0, 7.0 + floor(u_seed)));
    float x0 = 60.0 + 136.0 * k + 40.0 * (h.x - 0.5);
    // Each comes in at the top, and is gone at the foot, a good while after.
    float pace = 25.0 + 15.0 * h.y;
    float lap = 900.0 + 260.0 * h.x;
    float go = t * pace + 1200.0 * h.y;
    float at = mod(go, lap) - 60.0;              // how far down the screen
    float y = p.y + 0.4 * g_pan.y;
    float x = p.x + 0.4 * g_pan.x;
    float age = at - y;
    float world = y + fly + 700.0 * floor(go / lap);
    vec2 l = lineAt(k, world, h);
    float off = (x - x0 - l.x) / sqrt(1.0 + l.y * l.y);
    if (age > 0.0) {
      // It is cut deeper on the outside of a bend, and the snow is thrown that way.
      float bend = -sign(l.x + 0.001);
      float groove = min(abs(off - 2.4), abs(off + 2.4));
      float fade_ = smoothstep(760.0, 300.0, age);
      col = mix(col, u_c2, 0.75 * fade_ * smoothstep(1.35, 0.45, groove));
      col = mix(col, vec3(1.0), 0.6 * fade_ * smoothstep(3.2, 0.6, abs(off + 5.2)));
      col = mix(col, u_c1, 0.34 * fade_ * smoothstep(9.0, 3.0, abs(off)) * smoothstep(0.3, 0.7, noise(q * 0.35)));
      // Close behind, what has been thrown up hangs in the air.
      float puff = exp(-age / 26.0) * smoothstep(19.0, 0.0, abs(off + bend * 5.0)) * smoothstep(0.25, 0.7, fbm3(q * 0.12 + vec2(0.0, t)));
      col = mix(col, vec3(1.0), 0.85 * puff);
    }
    // The skier: from straight above, a hat, a jacket, two arms, two skis, and a long shadow.
    float wy = at + fly + 700.0 * floor(go / lap);
    vec2 m = lineAt(k, wy, h);
    vec2 d = vec2(x - x0 - m.x, y - at);
    if (abs(d.x) > 46.0 || abs(d.y) > 46.0) continue;
    float way = atan(m.y, 1.0);
    vec3 hue = parka(k + floor(5.0 * h.x));
    vec2 s = d - vec2(9.0, 7.0);
    float shade = length(vec2(dot(s, vec2(0.79, 0.61)) * 0.42, dot(s, vec2(-0.61, 0.79)))) - 4.2;
    col = mix(col, u_c2, 0.62 * smoothstep(1.4, -1.4, shade));
    vec2 e = turn(d, way);
    float ski = min(length(vec2(abs(e.x) - 2.4, max(abs(e.y) - 12.0, 0.0))), 9.0) - 1.1;
    col = mix(col, u_c2 * 0.55, smoothstep(0.6, -0.6, ski));
    float pole = min(length(vec2(abs(e.x) - 8.5 - 0.12 * e.y, max(abs(e.y + 1.0) - 6.0, 0.0))), 9.0) - 0.6;
    col = mix(col, u_c2 * 0.5, smoothstep(0.6, -0.6, pole));
    float body = length(e * vec2(0.72, 1.15)) - 4.8;
    body = min(body, length(vec2(max(abs(e.x) - 6.6, 0.0), e.y - 2.4)) - 1.8);
    col = mix(col, hue * (1.02 - 0.12 * smoothstep(-3.0, 4.0, e.x)), smoothstep(0.6, -0.6, body));
    float hat = length(e - vec2(0.0, 1.0)) - 3.0;
    col = mix(col, parka(k + 3.0 + floor(4.0 * h.y)), smoothstep(0.6, -0.6, hat));
    col = mix(col, vec3(1.0), 0.9 * smoothstep(1.4, 0.4, length(e - vec2(0.0, 1.0))));
  }
  // The firs, in stands, each a star of boughs seen from its tip, heavy with snow.
  for (int j = -1; j <= 1; j++) for (int i = -2; i <= 1; i++) {
    vec2 c = floor(q / 62.0) + vec2(float(i), float(j));
    vec2 h = hash22(c + 31.0 + floor(u_seed));
    float stand = noise(c * 0.27 + own(2.0));
    if (h.x + 1.5 * stand < 1.28) continue;
    vec2 m = (c + 0.2 + 0.6 * h.yx) * 62.0;
    float R = 11.0 + 13.0 * h.y;
    vec2 d = q - m;
    // Its shadow lies long to the lower right, a spear.
    float along = dot(d, vec2(0.79, 0.61));
    float across = dot(d, vec2(-0.61, 0.79));
    float spear = max(abs(across) - R * 0.62 * (1.0 - along / (4.3 * R)) * (0.86 + 0.14 * cos(along * 0.75)), max(-along, along - 4.3 * R));
    col = mix(col, u_c2, 0.52 * smoothstep(1.6, -1.6, spear));
  }
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = floor(q / 62.0) + vec2(float(i), float(j));
    vec2 h = hash22(c + 31.0 + floor(u_seed));
    float stand = noise(c * 0.27 + own(2.0));
    if (h.x + 1.5 * stand < 1.28) continue;
    vec2 m = (c + 0.2 + 0.6 * h.yx) * 62.0;
    float R = 11.0 + 13.0 * h.y;
    vec2 d = q - m;
    float r = length(d);
    if (r > R + 2.0) continue;
    float a = atan(d.y, d.x);
    for (int k = 0; k < 3; k++) {
      float f = 1.0 - 0.3 * float(k);
      float n = 11.0 - 2.0 * float(k);
      float bough = r - R * f * (0.72 + 0.28 * abs(cos(a * n * 0.5 + 9.0 * h.x + float(k))));
      float in_ = smoothstep(0.8, -0.8, bough);
      float sun = dot(d / max(r, 1.0), vec2(-0.79, -0.61));
      vec3 green = mix(u_c3 * 0.92, u_c1, 0.2 + 0.16 * sun);
      vec3 look = mix(green, vec3(1.0), smoothstep(0.35, 0.62, noise(d * 0.36 + 9.0 * h) + 0.28 * sun + 0.1));
      look *= 1.0 - 0.2 * smoothstep(-2.2, 0.0, bough);
      col = mix(col, look, in_);
      spark *= 1.0 - in_;
    }
  }
  return mix(col, u_c0, 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
