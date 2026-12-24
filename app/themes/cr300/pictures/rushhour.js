// Rush Hour: the city from straight over it, about seven in the evening, in the rain's last ten
// minutes: everybody going home at once along the wheel's own curve, white one way and red the
// other, and a man in a helicopter to tell them so on the radio.
export default { fine: true, source: `
float rhBox(vec2 p, vec2 h, float r) { vec2 d = abs(p) - h + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
// Cars along a road: s how far along it, going up; v across the lane; way 1 or -1. Their light, and
// the car itself in (a): how much of one is here. red: 1 when we have it from behind, 0 from in front.
vec4 cars(float s, float v, float way, float lane, float t, float pace, float gap, float full, float size, float red) {
  float at_ = s * way - pace * t + 37.0 * lane;
  float n = floor(at_ / gap);
  vec3 lit = vec3(0.0);
  float in_ = 0.0;
  for (int i = 0; i < 2; i++) {
    float k = n + float(i);                              // this one, and the next one's long tail
    vec2 h = hash22(vec2(mod(k, 401.0), lane + 3.0));
    if (h.x > full) continue;
    float x = (at_ - (k + 0.3 + 0.4 * h.y) * gap) / size;
    float y = (v - 1.1 * size * (h.x - 0.4)) / size;
    float yy = abs(abs(y) - 2.2);
    lit += u_c1 * mix(1.0, 0.5, red) * smoothstep(1.7, 0.3, length(vec2(x - 6.4, yy)));
    float cone = x - 6.6;
    if (cone > 0.0) lit += u_c1 * mix(0.62, 0.17, red) * exp(-cone / 19.0) * smoothstep(3.0 + 0.1 * cone, 0.6, abs(y));
    lit += u_c2 * mix(0.3, 1.0, red) * smoothstep(1.8, 0.4, length(vec2((x + 6.4) * 0.8, yy)));
    float tail = -x - 6.0;
    if (tail > 0.0) lit += mix(u_c1 * 0.17, u_c2 * 0.85, red) * exp(-tail / 23.0) * smoothstep(1.5, 0.3, yy);
    in_ = max(in_, smoothstep(0.7, -0.7, rhBox(vec2(x, y), vec2(6.8, 3.2), 2.2)));
  }
  return vec4(lit, in_);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.05 * g_pan;
  vec2 d = q - vec2(WX, WY);
  float r = length(d);
  const float MID = 706.0;
  float v = r - MID;
  float s = atan(d.y, -d.x) * MID;
  float wet = fbm3(q * 0.03);
  vec3 col = u_c0;
  vec3 lit = vec3(0.0);
  // Blocks, on a grid that somebody laid out with a ruler and no thought of the river.
  const vec2 LOT = vec2(104.0, 78.0);
  vec2 g = turn(q - vec2(40.0, 10.0), 0.21);
  vec2 c = floor(g / LOT);
  vec2 e = (fract(g / LOT) - 0.5) * LOT;                 // from the middle of the block
  vec2 edge = LOT * 0.5 - abs(e);
  float road = 9.0 - min(edge.x, edge.y);                // over 0 on a street
  vec3 tar = u_c4 * (0.05 + 0.05 * wet);
  col = tar;
  // Lamps at the corners and halfway; each has its own piece of the street.
  float pool = min(length(vec2(abs(abs(e.x) - 26.0) - 26.0, edge.y - 11.0)), length(vec2(edge.x - 11.0, e.y)));
  lit += u_c3 * (0.15 * exp(-pool / 8.0) + 0.5 * smoothstep(1.4, 0.4, pool)) * smoothstep(-14.0, 2.0, road);
  lit += u_c3 * 0.02 * smoothstep(-4.0, 3.0, road);
  // Who is on it.
  if (road > -3.0) {
    bool across_ = edge.y < edge.x;
    float k = across_ ? floor(g.y / LOT.y + 0.5) : floor(g.x / LOT.x + 0.5) + 40.0;
    float off = across_ ? g.y - k * LOT.y : g.x - (k - 40.0) * LOT.x;
    float side = off > 0.0 ? 1.0 : -1.0;
    vec4 z = cars(across_ ? g.x : g.y, off - 4.0 * side, across_ ? -side : side, k * 2.0 + side, t, 15.0 + 5.0 * hash1(k + 9.0), 38.0, 0.46, 0.5, side > 0.0 ? 0.0 : 1.0);
    lit = mix(lit, vec3(0.0), 0.6 * z.a) + 0.62 * z.rgb * smoothstep(9.0, 7.0, abs(off));
  }
  // Roofs. Four to a block, or two, or one; what is on them; and the light out of the windows.
  vec2 h = hash22(c + 7.0);
  if (road < 0.0) {
    vec2 cut = vec2(h.x < 0.62 ? (h.y - 0.5) * 26.0 : 99.0, h.y < 0.6 ? (h.x - 0.5) * 20.0 : 99.0);
    vec2 id = step(cut, e);
    vec2 lo = mix(-LOT * 0.5 + 9.0, cut, id);
    vec2 hi = mix(min(cut, LOT * 0.5 - 9.0), LOT * 0.5 - 9.0, id);
    vec2 b = e - 0.5 * (lo + hi);
    vec2 hh = 0.5 * (hi - lo) - 1.6;
    vec2 k = hash22(c * 3.0 + id + 19.0);
    // Taller ones lean away from under us, a little, and you see a side, all windows.
    float tall = 0.012 + 0.07 * k.x * k.x;
    vec2 lean = clamp((q - vec2(400.0, 225.0)) * tall, -19.0, 19.0);
    vec2 bt = b - turn(lean, 0.21);
    float roof = rhBox(bt, hh - 0.6 - 1.5 * k.x, 1.0);
    float foot = rhBox(b, hh, 1.0);
    if (foot < 0.0) {
      vec2 w = vec2(b.x + b.y, foot) / vec2(4.2, 3.4);
      vec2 wh = hash22(floor(w) + 40.0 * k);
      vec3 pane = mix(u_c3, u_c1, wh.y) * step(0.44, wh.x) * smoothstep(0.42, 0.26, abs(fract(w.x) - 0.5)) * smoothstep(0.46, 0.3, abs(fract(w.y) - 0.5));
      col = u_c4 * 0.09;
      lit = pane * 0.36 * (0.8 + 0.2 * sin(t * 0.7 + 40.0 * wh.x)) + u_c3 * 0.03;
    }
    float ri = smoothstep(0.7, -0.7, roof);
    vec3 top_ = u_c4 * (0.12 + 0.12 * k.y + 0.04 * wet) * (0.86 + 0.24 * smoothstep(-2.6, -1.0, roof));
    vec3 tl = u_c4 * (0.05 + 0.06 * k.y) + u_c3 * 0.03 * smoothstep(-2.4, 0.0, roof);
    // A tank; a hut with a fan going; a garden; a pool, lit; a place to put a helicopter down.
    float kind = fract(k.x * 7.0 + k.y * 3.0);
    if (kind < 0.24) {
      float tank = length(bt - 0.3 * hh) - 5.4;
      top_ = mix(top_, u_c4 * 0.3, smoothstep(0.7, -0.7, tank));
      tl = mix(tl, u_c4 * (0.12 + 0.1 * step(0.0, bt.x - 0.3 * hh.x)), smoothstep(0.7, -0.7, tank));
    } else if (kind < 0.5) {
      vec2 f = bt + 0.25 * hh;
      float hut = rhBox(f, vec2(6.4, 6.4), 1.0);
      top_ = mix(top_, u_c4 * 0.24, smoothstep(0.7, -0.7, hut));
      float fan = max(length(f) - 4.6, abs(sin(atan(f.y, f.x) * 1.5 + t * 9.0)) * length(f) - 1.2);
      tl = mix(tl, u_c4 * 0.42, smoothstep(0.7, -0.7, fan));
    } else if (kind < 0.68 && min(hh.x, hh.y) > 11.0) {
      float pl = rhBox(bt, min(hh * 0.5, vec2(17.0, 8.0)), 2.0);
      float rip = noise(bt * 0.42 + vec2(0.6 * t, 0.2 * t));
      tl = mix(tl + u_c5 * 0.14 * exp(-max(pl, 0.0) / 5.0), u_c5 * (0.42 + 0.34 * smoothstep(0.5, 0.75, rip)), smoothstep(0.7, -0.7, pl));
      top_ = mix(top_, u_c5 * 0.06, smoothstep(0.7, -0.7, pl));
    } else if (kind > 0.95 && min(hh.x, hh.y) > 12.0) {
      float o = length(bt);
      float sign_ = min(abs(o - 9.4) - 0.8, max(min(abs(abs(bt.x) - 3.0) - 0.9, max(abs(bt.y) - 0.9, abs(bt.x) - 3.0)), abs(bt.y) - 4.6));
      tl = mix(tl, u_c1 * 0.42, smoothstep(0.6, -0.6, sign_));
      float a4 = (floor(atan(bt.y, bt.x) / TAU * 8.0) + 0.5) / 8.0 * TAU;
      tl += u_c2 * 0.8 * smoothstep(1.5, 0.4, length(bt - 11.6 * vec2(cos(a4), sin(a4)))) * step(0.5, fract(t * 0.8));
    }
    col = mix(col, top_, ri);
    lit = mix(lit, tl, ri);
    // Something red on the tallest, for airplanes.
    if (k.x > 0.72) lit += u_c2 * (0.7 * smoothstep(1.9, 0.5, length(bt)) + 0.1 * exp(-length(bt) / 6.0)) * (0.35 + 0.65 * smoothstep(0.3, 0.9, sin(t * 1.4 + 20.0 * k.y)));
  }
  // The highway goes over the lot of it. Its shade first; a wall; four lanes, a rail, four lanes.
  const float half_ = 56.0;
  float over = abs(v) - half_;
  col *= 1.0 - 0.75 * smoothstep(22.0, -2.0, abs(v - 5.0) - half_);
  lit *= 1.0 - 0.7 * smoothstep(20.0, -2.0, abs(v - 5.0) - half_);
  // A way on, and a way off.
  float ramp = abs(length(q - vec2(170.0, 470.0)) - 92.0) - 11.0;
  if (over > 0.0 && v > 0.0 && ramp < 1.0) {
    float in_ = smoothstep(0.8, -0.8, ramp);
    col = mix(col, tar * 1.5, in_);
    lit = mix(lit, u_c3 * 0.02 + u_c1 * 0.12 * smoothstep(2.0, 0.6, abs(ramp + 2.0)), in_);
    vec2 f = q - vec2(170.0, 470.0);
    float a = atan(-f.x, -f.y) * 92.0;
    vec4 z = cars(a, length(f) - 92.0, 1.0, 71.0, t, 31.0, 41.0, 0.8, 1.0, 1.0);
    lit = mix(lit, vec3(0.0), 0.7 * z.a * in_) + z.rgb * in_;
  }
  if (over < 1.0) {
    float in_ = smoothstep(0.8, -0.8, over);
    float sheen = 0.5 + 0.8 * noise(vec2(s * 0.02, v * 0.6));
    vec3 deck = u_c4 * (0.06 + 0.06 * wet);
    vec3 dl = u_c3 * 0.01 * sheen;
    float w = abs(v);
    float lane = floor((w - 4.0) / 12.6);
    float mark = min(abs(mod(w - 4.0 + 6.3, 12.6) - 6.3), 9.0);
    if (w > 10.0 && w < 50.0) dl += u_c1 * 0.07 * smoothstep(0.9, 0.2, mark) * step(0.5, fract(s / 21.0));
    dl += u_c1 * 0.14 * smoothstep(0.9, 0.2, abs(w - 54.4)) + u_c3 * 0.2 * smoothstep(1.0, 0.2, abs(w - 4.0));
    // Lamps down the middle, two heads to a post.
    float lx = (fract(s / 92.0) - 0.5) * 92.0;
    dl += u_c3 * (0.11 * exp(-length(vec2(lx, w - 15.0)) / 21.0) + 0.9 * smoothstep(2.1, 0.7, length(vec2(lx, w - 6.0))));
    if (lane > -0.5 && lane < 3.5) {
      float way = v > 0.0 ? 1.0 : -1.0;
      float y = w - 4.0 - (lane + 0.5) * 12.6;
      // It moves in lumps: quick, and then for no reason not.
      float lump = 13.0 * sin(s * 0.012 * way - 0.5 * t + lane);
      vec4 z = cars(s + lump * way, y, way, lane + 5.0 * way + 11.0, t, 56.0 - 7.0 * lane, 41.0, 0.86 - 0.05 * lane, 1.0, v > 0.0 ? 0.0 : 1.0);
      deck = mix(deck, u_c4 * 0.05, z.a);
      dl = mix(dl, u_c4 * 0.02, z.a) + z.rgb;
      // And, long, on the wet: where they have all just been.
      dl += (v > 0.0 ? u_c1 * 0.05 : u_c2 * 0.16) * noise(vec2(s * 0.03 - way * 1.7 * t, lane * 7.0 + 3.0 * way)) * smoothstep(1.5, 0.3, abs(abs(y) - 2.2));
    }
    col = mix(col, deck, in_);
    lit = mix(lit, dl, in_);
    lit += u_c1 * 0.1 * smoothstep(1.6, 0.4, abs(over + 0.8));
  }
  // The traffic, from the air: there it is, and there is its light, looking.
  float ha = t * 0.071;
  vec2 hp = vec2(420.0 + 330.0 * sin(ha), 220.0 + 150.0 * sin(1.7 * ha + 1.0));
  vec2 hv = normalize(vec2(330.0 * cos(ha), 255.0 * cos(1.7 * ha + 1.0)));
  vec2 look = hp + 74.0 * hv + vec2(30.0 * sin(t * 0.7), 24.0 * sin(t * 0.93));
  float beam = smoothstep(32.0, 19.0, length(q - look));
  lit += (u_c1 * 0.05 + 1.5 * col) * beam;
  vec2 m = p + 0.16 * g_pan - hp;
  if (dot(m, m) < 1800.0) {
    m = vec2(dot(m, hv), dot(m, vec2(-hv.y, hv.x)));
    float disc = length(m - vec2(1.0, 0.0)) - 24.0;
    float body = min(length(m / vec2(1.7, 1.0)) - 6.4, max(abs(m.y) - 1.5 - 0.05 * (m.x + 28.0), abs(m.x + 16.0) - 13.0));
    body = min(body, max(abs(m.x + 28.0) - 1.4, abs(m.y) - 5.0));
    float bi = smoothstep(0.7, -0.7, body);
    col = mix(col, u_c4 * 0.14, bi);
    lit = mix(lit, u_c4 * (0.14 + 0.2 * smoothstep(0.0, 6.0, m.x)), bi);
    float blade = min(abs(sin(atan(m.y, m.x - 1.0) + 25.0 * t)), 1.0) * length(m - vec2(1.0, 0.0));
    lit += u_c4 * 0.24 * smoothstep(0.7, -0.7, disc) * (0.35 + 0.8 * smoothstep(3.0, 0.0, blade));
    lit += u_c2 * (smoothstep(1.9, 0.6, length(m + vec2(29.0, 0.0))) + 0.2 * exp(-length(m + vec2(29.0, 0.0)) / 6.0)) * step(0.62, fract(t * 1.1));
    lit += vec3(0.4, 1.0, 0.5) * smoothstep(1.6, 0.5, length(m - vec2(2.0, 6.6))) + u_c2 * smoothstep(1.6, 0.5, length(m - vec2(2.0, -6.6)));
  }
  // Cloud, low, between us and all of it.
  float mist = fbm(p * 0.0046 + vec2(0.017 * t, 0.006 * t) + own(4.0));
  float veil = smoothstep(0.5, 0.86, mist);
  col = mix(col, u_c4 * 0.13, 0.5 * veil);
  lit = mix(lit, lit * 0.45 + mix(u_c3, u_c4, 0.55) * 0.055, veil);
  spark = lit * (1.0 + 0.25 * u_move.w);
  float hush = 1.0 - 0.66 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col * mix(1.0, hush, 0.8);
}
` }
