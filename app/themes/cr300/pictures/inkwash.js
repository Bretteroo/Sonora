// Ink Wash: rain-colored paper, one stick of ink, and a brush that is never seen. The painting is there: hills on
// a river, a man in a boat, a red sun, bamboo. Every little while one thing in it is washed away, a hill or the
// boat or the sun, and the brush comes back and paints it again. The rest is always there.
export default { fine: true, source: `
float iwSeg(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 q = p - a; vec2 d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return length(q - d * h) - mix(ra, rb, h); }
// How far along a thing is that is begun at a and done at b.
float done(float now, float a, float b) { return clamp((now - a) / (b - a), 0.0, 1.0); }
// Hills like those on the river there: thumbs, and knuckles, and now and then a tooth. How high the one numbered c
// in the rank f stands at x, or nothing if there is none; and in side, how far across it x is, from about -1.7 to 1.7.
float hill(float x, float f, float c, out float side) {
  float w = 74.0 + 22.0 * f;
  vec2 h = hash22(vec2(c, 3.0 + 7.0 * f + floor(u_seed)));
  side = (x - (c + 0.2 + 0.6 * h.y) * w) / (w * (0.26 + 0.34 * h.x));
  return h.x < 0.22 ? 0.0 : (70.0 + 112.0 * h.y * h.x + 26.0 * f) * exp(-pow(abs(side), 2.6));
}
// One hill or a rank of them, tall high here, painted age seconds ago: how much ink there is, and in in_, whether
// this is in front of its skyline or over it. Ink runs down from the top of each, and is gone before the bottom.
float inked(vec2 q, float up, float f, float tall, float side, float age, float t, float wet, out float in_) {
  in_ = smoothstep(-1.4, 1.4, tall - up);
  if (in_ <= 0.0) return 0.0;
  float down = tall - up;                              // from the top of it to here
  float body = exp(-max(down, 0.0) / (34.0 + 12.0 * f)) * (0.5 + 0.16 * f);
  // Strokes of a drier brush down the shaded side, for the rock; dots along the top, for trees.
  float dry = noise(vec2(q.x * 0.24 + 0.05 * down, down * 0.028 + 3.0 * f)) * 0.6 + 0.4 * noise(vec2(q.x * 0.62, down * 0.06));
  float cun = smoothstep(0.5, 0.78, dry) * exp(-max(down, 0.0) / (62.0 + 12.0 * f)) * smoothstep(-0.7, 0.5, side) * (0.3 + 0.17 * f);
  float edge = smoothstep(3.4, 0.2, abs(down - 1.0)) * (0.16 + 0.1 * f) * (0.4 + 0.9 * noise(vec2(q.x * 0.07, f + 5.0)));
  float tree = smoothstep(2.6, 1.0, length(vec2((fract(q.x / 6.4) - 0.5) * 6.4, down - 1.0 - 3.0 * hash1(floor(q.x / 6.4) + 9.0 * f)))) * step(0.45, noise(vec2(q.x * 0.04, 9.0 + f))) * (0.2 + 0.14 * f);
  // It comes down off the stroke, quick and then slow; it is dark while it is wet, and dries paler.
  float ran = 150.0 * (1.0 - exp(-age * 0.85)) + 7.0 * noise(vec2(q.x * 0.16, f + 3.0));
  float come = smoothstep(ran + 3.0, ran - 13.0, down);
  float fresh = exp(-age * 0.7) * smoothstep(5.0, 3.0, age);
  float a = (body * (1.0 + 0.8 * fresh) + cun * done(age, 0.8, 2.2) + edge * (1.0 + 1.6 * fresh) + tree * done(age, 1.4, 2.4)) * wet * come;
  // Where it has run to, a line of it gathers.
  a += 0.3 * fresh * exp(-abs(down - ran + 5.0) / 3.0) * step(2.0, down);
  float fog = fbm3(vec2(q.x * 0.0056 - 0.045 * t, q.y * 0.015 + 0.012 * t) + 3.0 * f);
  a *= 1.0 - 0.75 * smoothstep(0.4, 0.68, fog) * smoothstep(0.0, 70.0, down);
  return clamp(a * smoothstep(-6.0, 34.0, up), 0.0, 0.94);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // Nothing is missing when it is first seen. Then, every nine seconds, it is some one thing's turn: it goes, as the
  // water finds it, there is a moment without it, and it is painted again. (now: seconds since the brush came back
  // to it; long ago, for everything whose turn it is not.)
  const float TURN = 9.0;
  float n_ = floor((t - 64.0) / TURN);
  float s_ = t - 64.0 - n_ * TURN;
  float which = n_ < 0.0 ? 9.0 : hash1(n_ * 1.37 + 5.0);
  float going = min(s_ / 2.6, 1.0);
  float gone = s_ < 3.2 ? smoothstep(0.0, 0.3, going * 1.4 - 0.7 * noise(p * 0.015 + n_) - 0.3 * noise(p * 0.05 + 7.0)) : 0.0;
  float now = s_ < 3.2 ? 99.0 : s_ - 3.2;
  float aSun = step(0.44, which) * step(which, 0.53);
  float aRiver = step(0.53, which) * step(which, 0.62);
  float aBoat = step(0.62, which) * step(which, 0.74);
  float aCane = step(0.74, which) * step(which, 0.93);
  float aSeal = step(0.93, which) * step(which, 1.0);
  // Which hill it is, if it is a hill: one of those standing in view as its turn comes.
  float rank = which < 0.44 ? floor(hash1(n_ + 11.3) * 3.999) : 9.0;
  float col_ = floor((hash1(n_ + 23.7) * 800.0 + 0.7 * (64.0 + n_ * TURN) * (0.4 + 0.3 * rank)) / (74.0 + 22.0 * rank));
  for (int i = 0; i < 3; i++) if (hash22(vec2(col_, 3.0 + 7.0 * rank + floor(u_seed))).x < 0.22) col_ += 1.0;
  // The paper: long fibers in it, and a tide-mark or two.
  float fib = noise(turn(p, 0.4) * vec2(0.03, 0.9)) * 0.5 + 0.5 * noise(turn(p, -0.9) * vec2(0.04, 1.1));
  vec3 paper = mix(u_c0, u_c1, 0.16 + 0.42 * fib * fib + 0.2 * smoothstep(0.45, 0.7, fbm3(p * 0.006 + 2.0)));
  float ink = 0.0;                                       // how much of it there is here, 0 to 1
  float wet = 0.75 + 0.5 * noise(p * 0.05) * noise(p * 0.21 + 3.0);
  // A red sun, small, not round.
  vec2 s = p + 0.04 * g_pan - vec2(604.0, 84.0);
  float sun = length(s) + 1.6 * noise(s * 0.2);
  float mist0 = fbm3(vec2(p.x * 0.004 - 0.03 * t, p.y * 0.012));
  vec3 red = u_c4;
  float red_ = 0.72 * smoothstep(23.0, 20.0, sun) * mix(1.0, (1.0 - gone) * smoothstep(0.0, 0.12, 1.12 * done(now, 0.2, 1.9) - fract(atan(s.x, -s.y) / TAU)), aSun) * (0.72 + 0.4 * noise(s * 0.13 + 4.0)) * (1.0 - 0.6 * smoothstep(0.45, 0.7, mist0));
  // Four ranks of hills, the last the darkest.
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    vec2 q = p + (0.05 + 0.06 * f) * g_pan + vec2(0.7 * t * (0.4 + 0.3 * f), 0.0);
    float up = 236.0 + 37.0 * f - q.y;
    float x = q.x + 1.6 * noise(q * 0.13);
    float mine = abs(f - rank) < 0.5 ? col_ : -999.0;
    float c0 = floor(x / (74.0 + 22.0 * f));
    float tall = 0.0;
    float side = 0.0;
    for (int j = -1; j <= 1; j++) {
      float c = c0 + float(j);
      float e;
      float h = abs(c - mine) < 0.5 ? 0.0 : hill(x, f, c, e);
      if (h > tall) { tall = h; side = e; }
    }
    float rough = 5.0 * noise(vec2(x * 0.06, f)) + 2.6 * noise(vec2(x * 0.21, 3.0 + f)) - 4.0;
    float in_;
    float a = inked(q, up, f, tall + rough, side, 99.0, t, wet, in_);
    // Paper-white lies in front of what is behind; that is how one knows there is mist.
    float white = 0.86 - 0.5 * exp(-max(up, 0.0) / 30.0);
    float with = mix(ink * (1.0 - in_ * white), a, in_);
    if (mine > -900.0) {
      // The one whose turn it is, over the rest of its rank as it would be without it.
      float e;
      float one = hill(x, f, mine, e);
      if (one > tall) {
        // The stroke goes up it, over, and down.
        float since = now - 1.3 * (e + 1.7) / 3.4;
        float there = (1.0 - gone) * smoothstep(0.0, 0.08, since);
        float in2;
        float a2 = inked(q, up, f, one + rough, e, max(since, 0.0), t, wet, in2);
        with = mix(with, mix(ink * (1.0 - in2 * white), a2, in2), there);
        in_ = mix(in_, in2, there);
      }
    }
    ink = with;
    red_ *= 1.0 - in_;
  }
  // The river: three or four strokes, that you may take for it.
  vec2 z = p + 0.3 * g_pan;
  float o = z.y - 352.0;
  if (o > -8.0) {
    float k = o / 98.0;
    float line = abs(fract(o / 17.0 + 0.12 * sin(z.x * 0.012 + floor(o / 17.0) * 2.0 + 0.3 * t)) - 0.5) * 17.0;
    float where_ = smoothstep(0.0, 70.0, 900.0 * mix(1.0, done(now, 0.45 * floor(o / 17.0), 1.8 + 0.45 * floor(o / 17.0)), aRiver) - z.x) * smoothstep(0.52, 0.72, noise(vec2(z.x * 0.0072 + 0.02 * t + 3.0 * floor(o / 17.0), floor(o / 17.0) * 5.0)));
    where_ *= 1.0 - gone * aRiver;
    ink = max(ink, 0.24 * where_ * smoothstep(1.5, 0.2, 8.5 - line) * smoothstep(-8.0, 6.0, o));
    ink = max(ink, 0.09 * smoothstep(0.5, 0.8, noise(vec2(z.x * 0.01 - 0.03 * t, o * 0.06))) * (1.0 - k) * mix(1.0, (1.0 - gone) * done(now, 0.5, 3.0), aRiver));
  }
  // The man in the boat. He has not caught anything, and there is a bird watching to see that he doesn't.
  vec2 e = z - vec2(168.0 + 40.0 * sin(t * 0.043), 386.0 + 1.3 * sin(t * 0.9));
  e = turn(e, 0.02 * sin(t * 0.8));
  float drawn = mix(1.0, (1.0 - gone) * smoothstep(0.0, 9.0, 178.0 * done(now, 0.0, 2.6) - 78.0 - e.x), aBoat);
  if (abs(e.x) < 90.0 && abs(e.y) < 70.0 && drawn > 0.0) {
    float hull = max(-e.y - 1.0 - 0.0035 * e.x * e.x, max(e.y - 6.0, abs(e.x) - 47.0 + 1.1 * max(e.y, 0.0)));
    float roof = max(abs(length(e - vec2(17.0, 9.0)) - 21.0) - 1.2, e.y + 1.0);
    float man = min(max(abs(e.x + 17.0) - 5.4 + 0.24 * (-e.y - 14.0) * step(e.y, -4.0), max(e.y + 1.0, -e.y - 17.0)), length(e - vec2(-17.0, -20.0)) - 3.0);
    float hat = max(abs(e.x + 17.0) - 9.0 + 1.5 * (-e.y - 20.0), max(e.y + 20.0, -e.y - 27.0));
    float rod = iwSeg(e, vec2(-20.0, -11.0), vec2(-62.0, -36.0), 0.8, 0.4);
    float wire = max(abs(e.x + 62.0) - 0.35, max(-e.y - 36.0, e.y - 7.0));
    float bird = min(length((e - vec2(41.0, -9.0)) / vec2(1.4, 1.0)) - 2.9, iwSeg(e, vec2(37.4, -11.0), vec2(34.0, -15.0), 1.3, 0.9));
    float d = min(min(hull, roof), min(min(man, hat), bird));
    ink = max(ink, 0.86 * wet * drawn * smoothstep(0.9, -0.7, d));
    ink = max(ink, 0.62 * drawn * smoothstep(0.7, -0.3, min(rod, wire)));
    float refl = max(abs(e.x + 1.4 * sin(e.y * 0.9 + 2.0 * t)) - 40.0 + 1.6 * (e.y - 6.0), max(6.0 - e.y, e.y - 20.0));
    ink = max(ink, 0.24 * drawn * smoothstep(1.4, -1.0, refl) * step(0.35, noise(vec2(e.x * 0.1, e.y * 0.6))));
    ink = max(ink, 0.3 * drawn * smoothstep(1.0, 0.2, abs(length((e - vec2(-62.0, 8.0)) / vec2(1.0, 0.3)) - 3.0 - 12.0 * fract(t * 0.4))) * (1.0 - fract(t * 0.4)));
  }
  // Geese, in a line, not a straight one, about once a minute.
  for (int i = 0; i < 7; i++) {
    float k = float(i);
    vec2 m = vec2(850.0 - 46.0 * mod(t + 14.0, 57.0) + 21.0 * abs(k - 2.0) + 3.0 * sin(k * 3.0), 66.0 + 10.0 * k + 4.0 * sin(t * 0.5 + 0.6 * k));
    vec2 g = p - m;
    if (abs(g.x) > 14.0 || abs(g.y) > 11.0) continue;
    float flap = sin(t * 4.0 - 0.8 * k);
    float x = abs(g.x);
    ink = max(ink, 0.7 * smoothstep(0.9, -0.5, max(abs(g.y + 0.62 * flap * x - 0.03 * x * x) - 1.5 + 0.1 * x, x - 10.0)));
  }
  // Bamboo, close to, wet ink and dry: stalks in one push each, joint to joint; leaves in one pull.
  vec2 b = p + 0.5 * g_pan;
  float wind = 0.5 * sin(t * 0.6) + 0.3 * sin(t * 1.3 + 1.0) + 0.8 * u_move.z;
  if (b.x < 210.0) {
    float cane = 0.0;
    float its = floor(hash1(n_ + 31.0) * 2.999);
    float leaf = 0.0;
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float h = clamp((460.0 - b.y) / 460.0, 0.0, 1.2);
      float x = b.x - (22.0 + 47.0 * k + 34.0 * (0.2 + 0.4 * k) * h * h + 13.0 * wind * h * h);
      float w = 6.4 - 1.7 * k;
      float len = 84.0 - 13.0 * k;
      float seg = (b.y + 31.0 * k) / len;
      float y = abs(fract(seg) - 0.5) * len;
      float gap = 0.5 * len - y;
      float push = smoothstep(1.0, -1.0, abs(x) - w - 1.3 * exp(-gap / 3.0)) * smoothstep(1.0, 2.6, gap);
      // Up from the foot of the paper, joint by joint.
      float turn_ = aCane * step(abs(k - its), 0.5);
      float since = turn_ > 0.5 ? now : 99.0;
      float stays = 1.0 - gone * turn_;
      float grown = 1.3 * done(since, 0.0, 2.7);
      push *= stays;
      push *= smoothstep(0.0, 0.03, floor(grown * 6.0 + smoothstep(0.0, 0.7, fract(grown * 6.0))) / 6.0 + smoothstep(0.0, 0.7, fract(grown * 6.0)) / 6.0 - h);
      float dry = 0.5 + 0.55 * noise(vec2(x * 0.7 + 9.0 * k, b.y * 0.02)) + 0.2 * smoothstep(-w, w, x);
      cane = max(cane, push * dry * (0.8 - 0.21 * k));
      // At every other joint a spray of them, hanging the way the wind lets them.
      float n = floor(seg + 0.5);
      if (mod(n + k, 2.0) > 0.5) continue;
      float jy = n * len - 31.0 * k;
      float jh = clamp((460.0 - jy) / 460.0, 0.0, 1.2);
      vec2 j0 = b - vec2(22.0 + 47.0 * k + 34.0 * (0.2 + 0.4 * k) * jh * jh + 13.0 * wind * jh * jh, jy);
      for (int m = 0; m < 5; m++) {
        float f = float(m);
        float a = 0.5 + 0.5 * f + 0.4 * sin(n * 3.0 + f * 1.7) + 0.12 * wind * (1.0 + 0.2 * f) + (f > 2.5 ? 2.1 : 0.0);
        vec2 v = turn(j0 - vec2(6.0 * cos(a), 3.0), 1.5708 - a);
        float L = (50.0 + 12.0 * sin(f * 2.3 + n)) * (1.0 - 0.42 * abs(sin(a)));     // those that hang are shorter
        float pull = done(since, 2.0 + 1.9 * jh + 0.18 * f, 2.35 + 1.9 * jh + 0.18 * f);
        if (pull <= 0.0) continue;
        L *= sqrt(pull);
        float u = v.y / L;
        float d = abs(v.x - 0.0016 * v.y * v.y) - 6.6 * sin(3.14159 * pow(clamp(u, 0.0, 1.0), 0.62)) * (1.0 - 0.3 * u);
        float on = stays * smoothstep(0.9, -0.7, max(d, max(-v.y, v.y - L)));
        leaf = max(leaf, on * (0.92 - 0.2 * k) * (0.7 + 0.4 * noise(vec2(v.x * 0.9, v.y * 0.05 + f))));
      }
    }
    ink = max(ink, max(cane, leaf) * (0.86 + 0.24 * noise(b * 0.11)));
    red_ *= 1.0 - max(cane, leaf);
  }
  // When a song begins, a drop falls on it from the brush, and spreads.
  if (u_move.w > 0.01) {
    float a = 1.0 - u_move.w;
    vec2 c = vec2(430.0 + 250.0 * (hash1(floor(t / 3.0)) - 0.5), 210.0);
    float r = length(p - c) + 26.0 * (fbm3((p - c) * 0.03 + 4.0) - 0.5) * (0.4 + a);
    float R = 96.0 * sqrt(a);
    ink = max(ink, u_move.w * (0.5 * smoothstep(R, R - 26.0, r) + 0.4 * smoothstep(6.0, 0.0, abs(r - R))));
  }
  vec3 col = mix(paper, mix(u_c3, u_c2, smoothstep(0.25, 0.8, ink)), clamp(ink, 0.0, 1.0) * (0.93 + 0.1 * fib));
  col = mix(col, red, red_);
  // His seal, in the corner, cut by himself, not very well.
  // (put back, it comes down on the paper, large and then the size it is)
  vec2 g = (p - vec2(752.0, 398.0)) / (1.0 + 0.5 * aSeal * smoothstep(0.9, 0.6, now));
  float seal = max(abs(g.x), abs(g.y)) - 15.0 - 0.9 * noise(p * 0.4);
  float cut = abs(max(abs(g.x), abs(g.y)) - 11.6) - 0.8;
  cut = min(cut, min(max(abs(g.x + 4.4) - 1.0, abs(g.y) - 7.0), abs(length(g - vec2(3.6, -3.0)) - 3.6) - 0.9));
  cut = min(cut, min(max(abs(g.y - 5.6) - 0.9, abs(g.x - 3.4) - 4.4), max(abs(g.y) - 0.8, abs(g.x + 4.4) - 3.4)));
  col = mix(col, red, 0.9 * mix(1.0, smoothstep(0.6, 0.8, now) * (1.0 - gone), aSeal) * smoothstep(0.7, -0.7, seal) * smoothstep(-0.5, 0.6, cut) * (0.8 + 0.3 * noise(p * 0.7)));
  return mix(col, u_c0, 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
