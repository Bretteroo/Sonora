// Downtown: a city at night as a model maker would show it, from above and to one side: towers
// with their windows lit here and there, neon along a cornice, cars going up and down the avenues.
export default { fine: true, source: `
const float LOT = 66.0;    // from one avenue to the next
const float WAY = 11.0;    // half as wide as an avenue is
const float TOP = 150.0;   // where the lines of sight begin: a taller tower would be met from inside, with no roof
float tallAt(vec2 c) {
  vec2 h = hash22(c + 5.0 + floor(u_seed));
  float mid = noise(c * 0.31 + own(1.0));
  if (h.y > 0.93) return 3.0;                       // a square with trees
  return min(16.0 + 92.0 * h.x * h.x * (0.4 + 1.1 * mid) + 26.0 * mid, TOP);
}
vec3 neon(float k) { return k < 0.34 ? u_c3 : k < 0.67 ? u_c4 : u_c2; }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // The whole of it slides by, slowly.
  vec2 q = p + 0.4 * g_pan + vec2(5.0 * t, 2.2 * t);
  // The line of sight comes in over the rooftops from the near side, and goes back a step for every
  // step it goes down.
  float a = q.x / 0.8660254;
  float b = (q.y + TOP) * 2.0;
  vec2 g = vec2(a + b, b - a) * 0.5;
  float high = TOP;
  // How much can still be seen past what has been met so far: all of it, less at a building's very edge,
  // which covers only part of a point, so that no edge is there in one frame and gone in the next.
  float left = 1.0;
  vec3 all_ = vec3(0.0);
  vec3 lights = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    vec3 col = u_c0;
    vec3 spark = vec3(0.0);
    vec2 c = floor(g / LOT);
    vec2 f = g - c * LOT;
    float next = min(f.x, f.y) + 0.01;
    float H_ = tallAt(c);
    vec2 h = hash22(c + 31.0);
    float inset = WAY + 2.0 * h.y;
    vec2 far = f - (LOT - inset);
    float enter = max(max(far.x, far.y), 0.0);
    float leave = min(f.x, f.y) - inset;
    // (No further down than the pavement: a line of sight that comes to the ground first never gets to the wall.)
    float shown_ = min((LOT - 2.0 * inset - abs(f.x - f.y)) * 0.8660254, min(H_ - high + leave, high - enter));
    if (shown_ > 0.0) {
      // It meets a building here: a wall if it is already below the roof when it gets to it.
      float at = high - enter;
      bool wall = at < H_;
      float z = wall ? at : H_;
      vec2 m = f - (high - z);
      if (wall) {
        bool east = far.x > far.y;
        float u = east ? m.y : m.x;
        float w = LOT - 2.0 * inset;
        u -= inset;
        // Stone or glass, the one side lighter than the other, with the street's glow at its foot.
        vec3 skin = mix(u_c1, u_c0, 0.3 + 0.4 * h.x) * (east ? 0.26 : 0.46);
        skin += mix(u_c2, u_c3, 0.3) * 0.045 * exp(-z / 15.0);
        // Its windows, some lit, going on and off as people come and go.
        vec2 pitch = h.y < 0.5 ? vec2(5.2, 7.4) : vec2(w / floor(w / 7.6), 6.2);
        vec2 cell = floor(vec2(u, z) / pitch);
        vec2 e = (fract(vec2(u, z) / pitch) - 0.5) * pitch;
        vec2 s = hash22(cell + c * 7.0 + (east ? 3.0 : 47.0));
        float on = step(0.52 + 0.24 * h.x, fract(s.x + 0.35 * floor(t / 23.0 + s.y * 9.0) * 0.618));
        float pane = smoothstep(0.6, -0.6, max(abs(e.x) - 1.55, abs(e.y) - 2.1)) * smoothstep(4.6, 5.4, z) * smoothstep(H_ - 3.6, H_ - 4.4, z) * smoothstep(0.4, 1.2, u) * smoothstep(w - 0.4, w - 1.2, u);
        vec3 hue = s.y < 0.62 ? u_c2 : s.y < 0.9 ? u_c5 : u_c4;
        col = skin * (1.0 - 0.35 * pane);
        col += hue * 0.05 * on * pane;
        spark = hue * on * pane * (0.34 + 0.4 * s.y) * (east ? 0.7 : 1.0);
        // Shops along the street.
        float shop = smoothstep(0.6, -0.6, abs(z - 3.2) - 1.7) * step(0.35, hash2(vec2(floor(u / 11.0), 7.0) + c));
        float gap = abs(fract(u / 11.0) - 0.5) * 11.0;
        spark += neon(hash2(vec2(floor(u / 11.0), 3.0) + c)) * 0.42 * shop * smoothstep(5.4, 4.4, gap);
        // Neon, up a corner and along the top, on one in five.
        if (h.x > 0.8 || h.y > 0.86) {
          vec3 tube = neon(fract(h.x * 7.0 + h.y));
          float line = min(abs(H_ - z - 2.6), H_ > 60.0 ? min(u, w - u) + 0.3 + 2.0 * smoothstep(3.4, 1.4, H_ - z) : 9.0);
          spark += tube * (0.6 * smoothstep(1.75, 0.1, line) + 0.09 * exp(-line / 3.2));
          // (At the very top it goes over into the light on the roof, by degrees.)
          spark += tube * 0.075 * smoothstep(1.5, 0.0, H_ - z);
        }
        // Its near corner and its cornice are drawn in, a little lighter.
        col += u_c1 * 0.1 * smoothstep(1.0, 0.2, min(min(u, w - u), H_ - z));
        col = mix(col, u_c1 * (0.3 + 0.07 * h.x), 0.8 * smoothstep(1.3, 0.0, H_ - z));
      } else if (H_ < 5.0) {
        // The square: grass and trees, and a lamp in the middle.
        vec2 e = m - 0.5 * LOT;
        float tree = smoothstep(0.42, 0.62, noise(m * 0.22 + c * 5.0));
        col = mix(vec3(0.006, 0.02, 0.014), vec3(0.016, 0.055, 0.03), tree);
        float r = length(e);
        col += u_c2 * 0.05 * exp(-r / 9.0);
        spark = u_c5 * 0.6 * smoothstep(1.8, 0.6, r) + u_c2 * 0.06 * exp(-r / 6.0);
      } else {
        // A roof: a parapet, a tank or a box or two, a red lamp on the tall ones.
        vec2 e = m - 0.5 * LOT;
        float half_ = 0.5 * LOT - inset;
        float edge = half_ - max(abs(e.x), abs(e.y));
        col = u_c1 * (0.1 + 0.07 * h.x) * (0.8 + 0.3 * noise(m * 0.6));
        col += u_c1 * 0.2 * smoothstep(2.2, 1.2, edge);
        vec2 box = abs(e - vec2(6.0, -5.0) * (h.y - 0.3)) - vec2(5.0 + 4.0 * h.x, 4.0 + 3.0 * h.y);
        col = mix(col, u_c1 * 0.34, smoothstep(0.7, -0.7, max(box.x, box.y)));
        if (H_ > 74.0) {
          float r = length(e + 5.0);
          float wink = 0.35 + 0.65 * smoothstep(-0.4, 0.6, sin(TAU * (t * 0.4 + h.x * 5.0)));
          spark = vec3(1.0, 0.12, 0.08) * wink * (0.8 * smoothstep(1.9, 0.7, r) + 0.13 * exp(-r / 5.0));
        }
        if (h.x > 0.8 || h.y > 0.86) spark += neon(fract(h.x * 7.0 + h.y)) * 0.1 * exp(-edge / 3.5);
      }
      float cover = min(shown_ / 0.9, 1.0);
      all_ += left * cover * col;
      lights += left * cover * spark;
      left *= 1.0 - cover;
      if (left < 0.01) break;
    }
    if (high - next <= 0.0) {
      // The street: a dark road between lit pavements, a dashed line down it, and the cars.
      vec2 m = f - high;
      vec2 e = min(m, LOT - m);
      float side = min(e.x, e.y);
      col = u_c1 * 0.09 + mix(u_c2, u_c3, 0.2) * 0.02 * smoothstep(3.0, 9.0, side);
      col += u_c1 * 0.11 * smoothstep(0.7, -0.7, abs(side - WAY + 1.2) - 0.7);
      vec2 world = c * LOT + m;
      for (int j = 0; j < 2; j++) {
        // j 0: those that go along x; 1: along y.
        float off = j == 0 ? m.y : m.x;
        float run = j == 0 ? world.x : world.y;
        float road = j == 0 ? c.y : c.x;
        if (off > 0.5 * LOT) { off -= LOT; road += 1.0; }
        if (abs(off) > WAY) continue;
        col += u_c5 * 0.035 * smoothstep(0.7, 0.2, abs(off)) * step(0.5, fract(run / 9.0));
        float lane = off > 0.0 ? 1.0 : -1.0;
        float pace = lane * (15.0 + 9.0 * hash2(vec2(road, 5.0 + float(j) + 3.0 * lane)));
        float s = (run - pace * t) / 31.0 + 7.0 * hash2(vec2(road, lane));
        float n = floor(s);
        float o = hash2(vec2(n, road + 11.0 * float(j) + 5.0 * lane));
        if (o < 0.42) continue;
        float x = (fract(s) - 0.3 - 0.4 * o) * 31.0 * lane;
        float y = abs(off) - 5.0;
        float car = max(abs(x) - 3.6, abs(y) - 1.7);
        col = mix(col, mix(u_c0, neon(o), 0.05), smoothstep(0.6, -0.6, car));
        spark += u_c5 * (0.5 * smoothstep(1.7, 0.2, length(vec2(x - 3.4, abs(y) - 1.2))) + 0.13 * smoothstep(0.0, 2.0, x - 3.0) * exp(-(x - 3.0) / 5.0) * smoothstep(3.4, 1.0, abs(y)));
        spark += vec3(1.0, 0.1, 0.06) * (0.46 * smoothstep(1.7, 0.2, length(vec2(x + 3.6, abs(y) - 1.2))) + 0.05 * exp(-length(vec2(x + 3.6, y)) / 2.4));
      }
      all_ += left * col;
      lights += left * spark;
      break;
    }
    g -= next;
    high -= next;
  }
  vec3 col = all_;
  spark = lights;
  // Haze over it, thicker with the distance, up the screen, and lit from below; thicker again in banks that
  // drift across. The lights are dimmer through it, and dimmer still where there are words.
  float mist = smoothstep(440.0, 10.0, p.y);
  float bank = fbm3(vec2(p.x * 0.0046 - 0.018 * t, p.y * 0.011 + 0.006 * t) + own(3.0));
  mist = clamp(0.22 + 0.66 * mist + 0.42 * (bank - 0.45), 0.0, 0.92);
  vec3 air = mix(u_c1, vec3(0.1, 0.12, 0.26), 0.4) * 0.26 + u_c3 * 0.012 + u_c2 * 0.006;
  col = mix(col, air, 0.82 * mist);
  spark *= 1.0 - 0.86 * mist;
  spark += (u_c2 * 0.5 + u_c3 * 0.5) * 0.012 * mist * smoothstep(0.35, 0.7, bank);
  spark *= mix(1.0, 0.55, u_page.x * smoothstep(ARC + 6.0, ARC - 30.0, distance(p, vec2(WX, WY))));
  float hush = 1.0 - 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col * hush * (1.0 + 0.25 * u_move.w);
}
` }
