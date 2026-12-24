// Snapshots: the kind that come out of the front of the camera, gray, and you wave them about, and
// there it is: the cover of what plays, near and far off and cut in half by a thumb; a tableful,
// some of them still coming up.
export default { fine: true, source: `
float snBox(vec2 p, vec2 h, float r) { vec2 d = abs(p) - h + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
// One of them, 138 by 164, its middle at 0; done says how far it has come up.
vec3 snap(vec2 p, vec2 h, vec2 h2, float done, float t) {
  vec3 paper = vec3(0.995, 0.985, 0.965) * (0.98 + 0.03 * noise(p * 0.5));
  vec2 q = p + vec2(0.0, 12.0);
  float pic = snBox(q, vec2(59.0, 59.0), 1.5);
  if (pic < 1.0) {
    // Taken from here, or from over there, or much too near.
    float zoom = h.x < 0.3 ? 1.0 : h.x < 0.62 ? 0.62 : h.x < 0.84 ? 0.36 : 1.5;
    vec2 at_ = 0.5 + (h.x < 0.3 ? 0.0 : 0.42) * (h2 - 0.5);
    vec2 uv = at_ + turn(q / 118.0, h.x < 0.3 ? 0.0 : 0.5 * (h.y - 0.5)) * zoom;
    vec3 c = sleeveInk(uv);
    // Each packet of film had ideas of its own about color.
    float film = floor(h2.y * 5.0);
    float l = luma(c);
    if (film < 0.5) c = mix(c, c * vec3(1.12, 1.0, 0.8) + vec3(0.05, 0.02, 0.0), 0.8);
    else if (film < 1.5) c = mix(c, c * vec3(0.86, 1.0, 1.14) + vec3(0.0, 0.03, 0.06), 0.8);
    else if (film < 2.5) c = mix(vec3(l), vec3(l) * vec3(1.06, 1.0, 0.92) + 0.02, 0.8);
    else if (film < 3.5) c = 0.12 + 0.86 * c;
    c = mix(c, vec3(1.0, 0.93, 0.84), 0.1);
    c *= 1.0 - 0.34 * dot(q / 74.0, q / 74.0);
    // Coming up: out of a flat gray-green, the darks first, the reds last.
    vec3 blank = vec3(0.6, 0.64, 0.58) * (0.94 + 0.1 * noise(p * 0.03 + 9.0 * h));
    float d = clamp(done * 1.5 - 0.3 * noise(p * 0.024 + 5.0 * h) - 0.1, 0.0, 1.0);
    vec3 pale = mix(blank, vec3(l), 0.6);
    vec3 look = mix(blank, mix(pale, c, smoothstep(0.35, 1.0, d)), smoothstep(0.0, 0.55, d));
    paper = mix(paper, look, smoothstep(0.7, -0.7, pic));
    paper *= 1.0 - 0.13 * smoothstep(2.4, 0.2, abs(pic + 0.6)) * step(q.y + q.x, 0.0);
  }
  // Somebody has written on it; the date, or who it was.
  if (h2.x > 0.36 && p.y > 52.0) {
    float x = p.x + 34.0;
    float w = 40.0 + 34.0 * h.y;
    float y = p.y - 64.0 - 0.04 * x;
    float line = abs(y - 3.6 * sin(x * 0.55 + 2.0 * sin(x * 0.17 + 9.0 * h.x)) * (0.5 + 0.5 * noise(vec2(x * 0.09, 9.0 * h.y))) - 1.4 * sin(x * 1.3 + h.x));
    float gap = step(0.2, noise(vec2(floor(x / 13.0), 9.0 * h.x)));
    vec3 ink = h.y < 0.5 ? vec3(0.3, 0.36, 0.6) : vec3(0.36, 0.32, 0.34);
    paper = mix(paper, ink, 0.85 * gap * smoothstep(1.3, 0.4, line * 0.7) * step(0.0, x) * step(x, w));
  }
  // Glossy: the window goes across it as you tilt it.
  float gl = p.x * 0.8 + p.y * 0.6 - 170.0 * sin(t * 0.13 + 9.0 * h.x);
  paper = mix(paper, vec3(1.0), 0.17 * smoothstep(30.0, 0.0, abs(gl)) * smoothstep(1.0, -1.0, pic));
  return paper;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.4 * g_pan;
  // The table: boards, painted white some time ago.
  float board = floor(q.y / 58.0);
  float grain = noise(vec2(q.x * 0.011 + 7.0 * board + 0.5 * noise(q * 0.02), q.y * 0.42)) * 0.6 + 0.4 * noise(vec2(q.x * 0.05, q.y * 1.6 + 9.0 * board));
  vec3 col = mix(u_c0, u_c1, 0.18 + 0.55 * grain);
  col = mix(col, vec3(0.76, 0.66, 0.56), 0.5 * smoothstep(0.7, 0.86, grain));
  float seam = abs(fract(q.y / 58.0) - 0.5) * 58.0;
  col *= 1.0 - 0.24 * smoothstep(27.2, 28.8, seam);
  float jolt = u_move.w;
  // Two lots of them, one thrown down over the other.
  for (int layer = 0; layer < 2; layer++) {
    float f = float(layer);
    const vec2 S = vec2(182.0, 196.0);
    vec2 z = turn(q, 0.12 - 0.26 * f) / S + 5.0 * f + vec2(0.24, 0.31);
    vec2 c0 = floor(z - 0.5);
    for (int j = 0; j < 4; j++) {
      vec2 c = c0 + vec2(mod(float(j), 2.0), floor(float(j) * 0.5));
      vec2 k = hash22(c + 13.0 * f + floor(u_seed));
      if (layer == 1 && k.x < 0.26) continue;
      // Every one of them is some time put there again: another, on top of where it was.
      float per = 46.0 + 30.0 * k.y;
      float s = fract(t / per + k.x) * per;
      float n = floor(t / per + k.x);
      vec2 m = (c + 0.5) * S - (5.0 * f + vec2(0.24, 0.31)) * S;
      m = turn(m, -0.12 + 0.26 * f);
      for (int i = 0; i < 2; i++) {
        // (The one before it is there till this one has landed.)
        if (i == 0 && s > 0.5) continue;
        float nn = n - 1.0 + float(i);
        vec2 h = hash22(c + vec2(31.0 * f + 7.0 * mod(nn, 11.0), 3.0));
        vec2 h2 = hash22(c + vec2(9.0, 5.0 + 3.0 * mod(nn, 11.0) + 40.0 * f));
        float fall = i == 1 ? 1.0 - smoothstep(0.0, 0.42, s) : 0.0;
        vec2 e = q - m - 44.0 * (h2 - 0.5) + vec2(0.0, 40.0 * fall);
        float lean = 0.62 * (h.y - 0.5) + 0.02 * sin(t * 0.5 + 9.0 * h.x) * jolt;
        e = turn(e, lean) / (1.0 + 0.3 * fall + 0.02 * jolt * sin(9.0 * h.x));
        float card = snBox(e, vec2(69.0, 82.0), 2.5);
        if (card > 22.0) continue;
        vec2 off = turn(vec2(4.0, 6.0) * (1.0 + 4.0 * fall), lean);
        float show = i == 1 ? smoothstep(0.0, 0.2, s) : 1.0;
        col *= 1.0 - (0.24 - 0.1 * fall) * show * smoothstep(8.0 + 14.0 * fall, -5.0, snBox(e - off, vec2(69.0, 82.0), 4.0));
        float in_ = smoothstep(0.7, -0.7, card) * show;
        if (in_ <= 0.0) continue;
        float done = i == 1 ? smoothstep(1.0, 13.0, s) : 1.0;
        done = min(done, 1.0 - 0.5 * jolt * h2.x);
        vec3 c3 = snap(e, h, h2, done, t);
        c3 *= 1.0 - 0.05 * smoothstep(-2.4, 0.0, card);
        col = mix(col, c3, in_);
        // Held down, some of them, with a bit of paper tape.
        if (h.x > 0.72 && i == 1 && s > 0.5) {
          vec2 u = turn(e - vec2(0.0, -80.0), 0.3 * (h2.x - 0.5));
          float tape = max(abs(u.x) - 23.0 - 1.4 * step(0.5, fract(u.y / 3.0)), abs(u.y) - 8.4);
          vec3 tp = h2.y < 0.4 ? u_c2 : h2.y < 0.7 ? u_c3 : u_c4;
          col = mix(col, mix(tp, vec3(1.0), 0.4 + 0.24 * step(0.5, fract((u.x + u.y) / 9.0))), 0.8 * smoothstep(0.7, -0.7, tape));
        }
      }
    }
  }
  float shade = smoothstep(0.42, 0.64, fbm3(p * 0.0066 + vec2(0.12 * sin(t * 0.23), 0.03 * t) + own(4.0)));
  col *= 1.0 - 0.08 * shade;
  return mix(col, u_c0, 0.55 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
