// Night Flight: coming in low over a city after dark: towers and rooftops with their windows lit, streets with
// cars in them, a motorway, a river with bridges over it, and dark parks; thin cloud sliding by under the
// wing; and every so often the plane banks, one way or the other, and the whole of it leans.
export default { fine: true, source: `
// All of it is measured in blocks: a street runs along every whole number, either way.
const float FAR = 58.0;
float river(vec2 q) { return abs(q.x - 0.32 * q.y - 7.0 * sin(q.y * 0.037) - 3.0 * sin(q.y * 0.101 + 1.0) - 38.0 * floor((q.x - 0.32 * q.y) / 38.0) - 19.0) - 1.9; }
float motorway(vec2 q) { float x = q.x + 0.42 * q.y + 5.0 * sin(q.y * 0.052 + 2.0); return x - 31.0 * floor(x / 31.0) - 15.5; }
// How high it is built on a block: towers where the middle of things is, roofs elsewhere, nothing on the
// river, along the motorway, or in a park.
float high(vec2 c) {
  vec2 m = c + 0.5;
  if (river(m) < 0.75 || abs(motorway(m)) < 1.25) return 0.0;
  if (noise(c * 0.21 + 40.0) < 0.27) return 0.0;
  vec2 h = hash22(c + 5.0);
  float mid = smoothstep(0.5, 0.74, noise(c * 0.083 + own(1.0)));
  return 0.16 + 0.34 * h.x + mid * (0.35 + 2.6 * h.y * h.y);
}
// What lies on the ground at a place, a point of the screen being so wide there.
vec3 ground(vec2 q, float t, float px, inout vec3 hot) {
  vec2 c = floor(q);
  float wet = river(q);
  float way = motorway(q);
  vec2 line = floor(q + 0.5);
  vec2 off = q - line;
  float park = smoothstep(0.29, 0.25, noise(c * 0.21 + 40.0));
  vec3 col = u_c1 * 0.035 + u_c2 * 0.012 * (1.0 - park);
  col = mix(col, vec3(0.004, 0.012, 0.009) * (0.6 + 0.8 * noise(q * 6.0)), park);
  vec3 lights = vec3(0.0);
  float bridge = 0.0;
  for (int i = 0; i < 2; i++) {
    float o = i == 0 ? off.x : off.y;
    float s = i == 0 ? q.y : q.x;
    float id = i == 0 ? line.x : line.y + 61.0;
    float big = step(abs(mod(i == 0 ? line.x : line.y, i == 0 ? 5.0 : 4.0)), 0.5);
    // Only the avenues go over the water.
    float here = mix(step(0.12, wet), 1.0, big) * step(0.42, abs(way) + big);
    float wide = 0.055 + 0.055 * big;
    float road = smoothstep(wide + px, wide - px, abs(o));
    col = mix(col, u_c1 * 0.075 + u_c2 * 0.03 * (0.5 + big), road * here);
    if (wet < 0.12) bridge = max(bridge, road * here);
    // Lamps down both sides of it, their light lying on the road; and the cars.
    float gap = 0.25;
    float a = (fract(s / gap) - 0.5) * gap;
    float r = length(vec2(abs(o) - wide, a));
    float w = max(0.016, 0.7 * px);
    float lamp = exp(-r * r / (w * w)) * min(0.016 / w, 1.0);
    vec3 hue = mix(u_c2, mix(u_c2, u_c3, 0.75), step(0.74, hash1(id * 1.7 + 3.0)));
    lights += here * hue * (0.06 + 0.08 * big) * exp(-abs(o) / (0.09 + px)) * (1.0 - 0.6 * park);
    hot += here * hue * lamp * (0.7 + 0.6 * big);
    float dir = o > 0.0 ? 1.0 : -1.0;
    float pace = dir * (0.55 + 0.5 * big);
    float k = (s - pace * t) / (1.5 - 0.7 * big) + 9.0 * hash1(id + 7.0 * dir);
    float n = floor(k);
    float x = (fract(k) - 0.5) * (1.5 - 0.7 * big);
    float there = step(0.45 - 0.25 * big, hash2(vec2(n, id + 3.0 * dir)));
    float cw = max(0.02, 0.75 * px);
    float car = there * here * exp(-pow((abs(o) - 0.4 * wide) / cw, 2.0) - pow(x / (1.6 * cw), 2.0)) * min(0.024 / cw, 1.0);
    hot += (dir > 0.0 ? u_c4 : u_c3) * car * 0.95;
  }
  col += lights;
  // The motorway: eight lanes of it, one half white and the other red, thick with traffic.
  float road = smoothstep(0.36 + px, 0.36 - px, abs(way));
  col = mix(col, u_c1 * 0.1 + u_c2 * 0.03, road);
  hot *= 1.0 - 0.85 * road;
  float side = way > 0.0 ? 1.0 : -1.0;
  float lane = floor(abs(way) / 0.085);
  float s = q.y * 1.08;
  float k = (s - side * (1.6 + 0.35 * lane) * t) / 0.52 + 5.0 * lane + 11.0 * side;
  float cw = max(0.022, 0.8 * px);
  float car = step(0.32, hash2(vec2(floor(k), lane + 9.0 * side))) * exp(-pow((abs(way) - (lane + 0.5) * 0.085) / cw, 2.0) - pow((fract(k) - 0.5) * 0.52 / (1.8 * cw), 2.0)) * min(0.026 / cw, 1.0);
  hot += (side > 0.0 ? u_c4 : u_c3) * car * step(lane, 3.5) * 1.1;
  col += (side > 0.0 ? u_c4 : u_c3) * 0.055 * road;
  float edge = abs(abs(way) - 0.4);
  hot += mix(u_c2, u_c3, 0.3) * 0.8 * exp(-pow(edge / max(0.02, 0.7 * px), 2.0) - pow((fract(s / 0.4) - 0.5) * 0.4 / max(0.02, 0.7 * px), 2.0)) * min(0.02 / max(0.02, 0.7 * px), 1.0);
  // The water, dark, with the lights of its banks let down into it.
  float in_ = smoothstep(0.0, -0.1 - px, wet) * (1.0 - bridge) * (1.0 - road);
  float ripple = 0.4 + 0.9 * noise(vec2(q.x * 9.0 + 0.6 * t, q.y * 2.2)) * noise(vec2(q.x * 3.1, q.y * 6.0 - t));
  col = mix(col, u_c0 + u_c1 * 0.14 * ripple + u_c2 * 0.1 * ripple * exp(wet * 2.4), in_);
  hot *= 1.0 - in_;
  hot += u_c2 * 0.8 * exp(-pow((wet - 0.06) / max(0.02, 0.7 * px), 2.0) - pow((fract(q.y * 3.0) - 0.5) / 3.0 / max(0.02, 0.7 * px), 2.0)) * min(0.02 / max(0.02, 0.7 * px), 1.0) * (1.0 - bridge);
  return col;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // It flies straight for a while, and then turns a little, one way or the other, and leans as it does.
  const float LEG = 17.0;
  float leg = floor(t / LEG);
  float s = clamp((t / LEG - leg - 0.3) / 0.6, 0.0, 1.0);
  float was = 0.62 * (hash1(leg + 3.0) - 0.5) + 0.2 * (mod(leg, 2.0) * 2.0 - 1.0);
  float will = 0.62 * (hash1(leg + 4.0) - 0.5) - 0.2 * (mod(leg, 2.0) * 2.0 - 1.0);
  float yaw = mix(was, will, s * s * s * (s * (s * 6.0 - 15.0) + 10.0));
  float bank = (will - was) * s * s * (1.0 - s) * (1.0 - s) * 16.0 * 0.17 + 0.008 * sin(0.5 * t);
  vec2 e = turn(p - vec2(400.0, 190.0), bank);
  const float LENS = 560.0;
  vec3 d = normalize(vec3(e.x + 0.4 * g_pan.x, LENS, -(e.y + 62.0 + 0.12 * g_pan.y)));
  d.xy = turn(d.xy, yaw - 0.42);
  const float UP = 8.6;
  vec3 col = mix(u_c0, u_c1 * 0.8, smoothstep(0.2, 0.0, d.z));
  float level = abs(d.z);
  col += u_c2 * 0.06 * exp(-level / 0.03);
  float down = -d.z;
  if (down < 0.004) {
    vec2 g = p / 12.0;
    vec2 h = hash22(floor(g));
    spark += u_c3 * 0.4 * step(0.92, h.x) * h.y * smoothstep(0.1, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(floor(g) + 5.0))) * smoothstep(0.02, 0.12, d.z);
  } else {
    vec3 o = vec3(turn(vec2(0.0, 1.15 * t), -0.42) + 60.0 * hash1(floor(u_seed)), UP);
    float reach = UP / down;                              // to the ground
    float px = reach / LENS;                              // how wide a point of the screen is there
    float haze = exp(-reach * 0.0105);
    vec3 hot = vec3(0.0);
    vec3 here = vec3(0.0);
    float left = 1.0;                                     // how much is still to be seen past what has been met
    // Down through the last three blocks' height, from one block to the next, to the first thing met.
    float tall = 3.1 * smoothstep(FAR, 34.0, reach);
    if (tall > 0.05) {
      float z0 = max((UP - tall) / down, 0.0);
      vec2 q = o.xy + d.xy * z0;
      vec2 c = floor(q);
      vec2 way = sign(d.xy);
      vec2 inv = 1.0 / (abs(d.xy) + 0.0001);
      for (int i = 0; i < 22; i++) {
        vec2 out_ = ((c + 0.5 + 0.5 * way) - o.xy) * way * inv;     // where it leaves this block, each way
        float leave = min(out_.x, out_.y);
        float H_ = high(c) * smoothstep(FAR, 34.0, reach);
        if (H_ > 0.0) {
          vec2 h = hash22(c + 17.0);
          vec2 half_ = vec2(0.36, 0.36) - 0.1 * h * step(0.7, H_);
          vec2 mid = (c + 0.5 - o.xy) * way * inv;
          vec2 a = mid - half_ * inv;
          vec2 b = mid + half_ * inv;
          float in_ = max(a.x, a.y);
          float end = min(b.x, b.y);
          // How far inside its outline this is, in points of the screen: at the sides, and over the far edge of its roof.
          float cover = min((end - in_) * 0.62 * min(abs(d.x), abs(d.y)) / max(abs(d.x), abs(d.y)) + 0.0, H_ - UP + down * end) / (max(in_, 1.0) / LENS);
          if (cover > 0.0) {
            vec3 mine = here;
            vec3 mineHot = hot;
            here = vec3(0.0);
            hot = vec3(0.0);
            float z = UP - down * in_;
            bool wall = z < H_;
            float at = wall ? in_ : (UP - H_) / down;
            vec3 x = o + d * at;
            float w1 = at / LENS;
            if (wall) {
              bool side = a.x > a.y;
              float u = (side ? x.y - c.y : x.x - c.x) - 0.5;
              // Glass or stone, dim, lighter at the foot where the street is; and its windows.
              here = u_c1 * (side ? 0.07 : 0.15) * (0.6 + 0.7 * h.x) + u_c2 * 0.1 * exp(-x.z / 0.14);
              vec2 pitch = vec2(0.09, 0.115);
              vec2 g = vec2(u, x.z) / pitch;
              vec2 k = floor(g);
              float seen = smoothstep(0.62, 0.3, w1 / pitch.x);
              float on = step(0.4 + 0.3 * h.y, hash2(k + c * 7.0 + (side ? 3.0 : 41.0)));
              vec2 f = abs(fract(g) - 0.5);
              float pane = smoothstep(0.42, 0.42 - w1 / pitch.x - 0.06, f.x) * smoothstep(0.36, 0.36 - w1 / pitch.y - 0.06, f.y) * step(0.05, x.z) * step(x.z, H_ - 0.05);
              // (Too far off to be told apart, they run together, and so do their colors.)
              vec3 hue = mix(u_c2 * vec3(1.0, 1.1, 1.5), u_c3, mix(0.42, step(0.7, hash2(k + c * 3.0 + 9.0)), seen));
              float many = mix(0.17, on * pane, seen);
              here += hue * 0.06 * many;
              hot += hue * (0.45 + 0.5 * mix(0.5, hash2(k + c * 5.0 + 23.0), seen)) * many * (side ? 0.72 : 1.0) * mix(0.4, 1.0, seen);
              // A line of light round the top of some of the tall ones.
              hot += (h.x < 0.5 ? u_c3 : u_c2) * 0.55 * step(1.2, H_) * step(0.45, h.y) * smoothstep(0.03 + w1, 0.0, abs(H_ - x.z - 0.03));
            } else {
              vec2 r = x.xy - c - 0.5;
              here = u_c1 * (0.07 + 0.05 * h.x) + u_c2 * 0.012;
              vec2 box = abs(r - 0.12 * (h - 0.5)) - vec2(0.11, 0.08);
              here = mix(here, u_c1 * 0.17, smoothstep(w1, -w1, max(box.x, box.y)));
              float rim = min(half_.x - abs(r.x), half_.y - abs(r.y));
              here += u_c1 * 0.08 * smoothstep(0.03 + w1, 0.0, rim);
              // A red lamp on the tallest.
              float beat = 0.3 + 0.7 * smoothstep(0.0, 1.0, sin(1.9 * t + 6.0 * h.x));
              hot += u_c4 * step(1.35, H_) * beat * (exp(-dot(r, r) / max(0.0016, 1.2 * w1 * w1)) + 0.14 * exp(-length(r) / 0.12));
            }
            cover = min(cover * 0.8, 1.0);
            here = mine + left * cover * here;
            hot = mineHot + left * cover * hot;
            left *= 1.0 - cover;
            if (left < 0.02) break;
          }
        }
        if (UP - down * leave <= 0.0) break;
        if (out_.x < out_.y) c.x += way.x; else c.y += way.y;
      }
    }
    if (left >= 0.02) {
      vec2 q = o.xy + d.xy * reach;
      vec3 mine = here;
      vec3 mineHot = hot;
      hot = vec3(0.0);
      here = ground(q, t, px, hot);
      // Far off there are no streets to be seen, only the glow of them.
      float melt = smoothstep(0.03, 0.11, px);
      float built = smoothstep(-0.2, 0.6, river(q)) * smoothstep(0.24, 0.34, noise(floor(q) * 0.21 + 40.0));
      here = mix(here, u_c2 * 0.055 * built * (0.35 + 1.3 * noise(q * 0.5)), melt);
      hot *= 1.0 - 0.8 * melt;
      hot += mix(u_c2, u_c3, 0.25) * 0.42 * melt * built * smoothstep(0.5, 0.8, noise(q * vec2(1.7, 1.1))) * noise(q * 0.7);
      here = mine + left * here;
      hot = mineHot + left * hot;
    }
    col = mix(mix(u_c0, u_c1, 0.5) + u_c2 * 0.03, here, haze);
    spark += hot * 0.95 * haze;
  }
  // Cloud between us and it, lit from below.
  float under = e.y + 62.0;
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    float z = 260.0 / max(under + 150.0 - 60.0 * f, 20.0);
    vec2 c = vec2(e.x * z * 0.006 + 1.6 * yaw, z * 2.2) + vec2(0.03, 0.42 + 0.2 * f) * t * (0.5 + 0.5 * f) + 9.0 * f;
    float wisp = smoothstep(0.56, 0.86, fbm(c * vec2(0.8, 1.3)));
    col = mix(col, u_c5 * 0.32 + u_c2 * 0.028, 0.62 * wisp * smoothstep(-60.0, 60.0, under));
    spark *= 1.0 - 0.8 * wisp;
  }
  // The wing, out at the right: its edge, and the light at its tip.
  vec2 w = p - vec2(812.0, 330.0) - 0.05 * g_pan;
  // Its leading edge and its trailing one draw together to the tip, and the tip turns up.
  float wing = max(w.y - 0.33 * w.x - 151.0, -(w.y + 0.4 * w.x));
  wing = max(wing, -w.x - 194.0);
  vec2 up_ = w - vec2(-194.0, 82.0);
  float fin = max(max(-up_.y - 27.0, up_.y - 4.0), abs(up_.x - 3.0 + 0.3 * (up_.y + 27.0) - 8.0) - 5.0 - 0.13 * (up_.y + 27.0));
  wing = min(wing, fin);
  float in_ = smoothstep(0.9, -0.9, wing);
  float skin = 0.5 + 0.5 * smoothstep(60.0, 0.0, w.y + 0.4 * w.x);
  col = mix(col, u_c5 * 0.13 * skin * (1.0 - 0.5 * smoothstep(0.8, 0.2, abs(mod(w.x + 0.4 * w.y, 58.0) - 29.0))), in_);
  spark *= 1.0 - in_;
  // The light is on the tip of it, and shines on the metal round it.
  vec2 tip = w - vec2(-184.0, 56.0);
  float blink = smoothstep(0.0, 0.02, fract(t * 0.62)) * smoothstep(0.13, 0.04, fract(t * 0.62));
  col += u_c4 * 0.22 * exp(-length(tip) / 10.0) + u_c3 * 0.24 * blink * exp(-length(tip) / 30.0);
  spark += u_c4 * 0.55 * exp(-dot(tip, tip) / 5.0) + u_c3 * 0.6 * blink * exp(-length(tip) / 7.0);
  float hush = 1.0 - 0.5 * smoothstep(330.0, 460.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col;
}
` }
