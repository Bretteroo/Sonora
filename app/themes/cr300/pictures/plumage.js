// Plumage: the breast of some large pale bird, asleep: feather over feather, each with its shaft and its down, and a
// breeze going over them that lifts them one after another and lets them down.
export default { fine: true, source: `
const float WIDE = 62.0;       // from one feather to the next beside it
const float ROW = 33.0;        // and to the row below
// How far the breeze has lifted the feathers at a place, 0 to 1: it comes in gusts, from the left.
float plGust(vec2 c, float t) {
  float g = sin(0.0088 * c.x + 0.0046 * c.y - 0.95 * t) + 0.5 * sin(0.0135 * c.x - 0.007 * c.y - 1.37 * t + 1.0);
  float some = noise(vec2(c.x * 0.0036 - 0.32 * t, c.y * 0.004 + 0.05 * t));
  return smoothstep(-0.2, 1.3, g) * smoothstep(0.12, 0.5, some);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.4 * g_pan;
  // They lie along the curve of the bird, away from the wheel.
  vec2 d = q - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  vec2 s = vec2(a * 640.0, r - 200.0);                 // across, and outward: a feather's tip is outward
  vec3 col = u_c2;
  float left = 1.0;
  vec3 sum = vec3(0.0);
  float shade = 0.0;
  // From the top one down: each hides the roots of those farther out, so the first that has this place is the one seen.
  float n0 = floor(s.y / ROW);
  for (int k = 0; k < 6; k++) {
    float n = n0 - 4.0 + float(k);
    float off = 0.5 * mod(n, 2.0);
    for (int j = -1; j <= 1; j++) {
      float m = floor(s.x / WIDE - off + 0.5) + float(j);
      vec2 h = hash22(vec2(m, n) + 7.0);
      vec2 root = vec2((m + off) * WIDE + 5.0 * (h.x - 0.5), n * ROW);
      float up = plGust(vec2(WX - (root.y + 200.0), WY + root.x), t - 0.12 * h.y);
      vec2 e = s - root;
      if (abs(e.x) > 68.0) continue;
      e = turn(e, 0.09 * (h.y - 0.5) + 0.2 * up * sin(2.6 * t + 9.0 * h.x));
      // Lifted, it is seen a little shorter, and it shows more of what is under it.
      float long_ = (118.0 + 12.0 * h.x) * (1.0 - 0.1 * up);
      float v = e.y / long_;
      if (v < 0.0 || v > 1.22) continue;
      float half_ = 43.0 * pow(sin(3.14159 * clamp(0.14 + 0.86 * v, 0.0, 1.0)), 0.52);
      // Barbs lean out from the shaft toward the tip; at the edge they part here and there.
      float side = sign(e.x);
      float barb = e.y - abs(e.x) * 0.95 + 0.0085 * e.x * e.x;
      float part = smoothstep(0.66, 0.84, noise(vec2(barb * 0.075 + 20.0 * h.x, side * 3.0 + 9.0 * h.y))) * (3.0 + 6.0 * up);
      float hairs = noise(vec2(barb * 1.7, h.x * 30.0 + 3.0 * side)) * 0.6 + noise(vec2(barb * 0.6, h.y * 30.0 + 3.0 * side)) * 0.4;
      // Its edge is down: hairs of one length and another, with nothing between them.
      float edge = half_ - abs(e.x) - part * smoothstep(0.5, 1.0, abs(e.x) / max(half_, 1.0));
      edge = min(edge, 0.9 * (1.0 - v) * long_ - 1.6);
      float in_ = smoothstep(-1.0 - 4.5 * hairs, 4.5 - 4.0 * hairs, edge + 1.6);
      float under = smoothstep(-15.0 - 8.0 * up, 1.0, edge) * (1.0 - in_);
      if (in_ > 0.002) {
        float tone = 0.35 * h.x + 0.65 * noise(root * 0.007 + 4.0);
        vec3 base = mix(u_c1, u_c0, smoothstep(0.2, 0.6, tone));
        vec3 far = mix(u_c3, u_c4, smoothstep(0.32, 0.66, noise(root * 0.0042 + 11.0) + 0.12 * (h.y - 0.5)));
        // Down at the root, plain in the middle, and a band of color at the tip.
        vec3 c = mix(base, far, 0.62 * smoothstep(0.56, 0.86, v));
        c = mix(c, u_c0, 0.62 * smoothstep(9.0, 1.0, edge) * smoothstep(0.6, 0.8, v));
        c *= 0.955 + 0.07 * hairs;
        // Bowed across, and lit from the upper left; more so as it lifts.
        vec2 out_ = d / r;
        vec2 round_ = vec2(out_.y, -out_.x);
        float light = dot(round_ * (e.x / 40.0) - out_ * (0.35 + 0.9 * up) * (v - 0.35), vec2(-0.55, -0.83));
        c *= 1.0 + 0.1 * light;
        c = mix(c, vec3(1.0), clamp(0.34 * light * (0.5 + 1.1 * up) + 0.42 * up * smoothstep(0.55, 0.95, v), 0.0, 0.7));
        // The shaft.
        float shaft = abs(e.x) - 1.0 * (1.0 - v);
        c = mix(c, u_c5, 0.17 * smoothstep(1.6, 0.3, abs(e.x - 1.1)) * smoothstep(0.92, 0.6, v));
        c = mix(c, vec3(1.0), 0.75 * smoothstep(0.6, -0.4, shaft) * smoothstep(0.95, 0.74, v));
        c *= 1.0 - 0.3 * shade;
        sum += left * in_ * c;
        left *= 1.0 - in_;
      }
      shade = max(shade, under * (0.55 + 0.6 * up));
      if (left < 0.01) break;
    }
    if (left < 0.01) break;
  }
  col = sum + left * mix(u_c2, u_c5, 0.3);
  spark = -vec3(0.05, 0.05, 0.03) * shade;
  return mix(col, u_c0, 0.45 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
