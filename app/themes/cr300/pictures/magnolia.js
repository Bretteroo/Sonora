// Magnolia: in flower before its leaves, against a sky that is not warm yet.
export default { kit: true, source: `
// A flower seen from the side: petals that open out of a cup, the back ones first. Its own size is 1.
void mnFlower(inout vec3 col, vec2 q, float size, float open_) {
  for (int i = 0; i < 7; i++) {
    float f = float(i);
    float s = i == 0 ? -0.55 : i == 1 ? 0.55 : i == 2 ? 0.0 : i == 3 ? -1.0 : i == 4 ? 1.0 : i == 5 ? -0.36 : 0.36;
    float a = s * open_;
    vec2 e = turn(q, a);
    float len_ = i < 3 ? 1.16 : i < 5 ? 1.05 : 0.86;
    float w = i < 3 ? 0.36 : i < 5 ? 0.3 : 0.35;
    // Broadest past the middle, and rounded at the end.
    float v = clamp(-e.y / len_, 0.0, 1.0);
    float half_ = w * pow(sin(3.1416 * pow(v, 0.78)), 0.75);
    float d = max(abs(e.x - 0.1 * s * v * v) - half_, max(e.y, -e.y - len_)) * size;
    if (d > 1.2) continue;
    float in_ = smoothstep(0.6, -0.6, d);
    float ribs = 0.5 + 0.5 * sin(e.x / max(half_, 0.05) * 7.0);
    vec3 pet = mix(u_c3, u_c2, smoothstep(0.02, 0.92, v + 0.07 * ribs));
    pet = mix(pet, u_c1, 0.34 * smoothstep(0.2, 1.0, e.x / max(half_, 0.05)) + (i < 3 ? 0.14 : 0.0));
    pet = mix(pet, u_c3, 0.3 * smoothstep(2.2, 0.4, abs(d + 0.8)) + 0.12 * (1.0 - ribs) * (1.0 - v));
    col = mix(col, pet, in_);
  }
  // The brown scale it came out of.
  float cup = leaf(q, vec2(0.0, 0.16), vec2(0.0, -0.3), 0.13) * size;
  col = mix(col, u_c4, smoothstep(0.6, -0.6, cup));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = mix(u_c0, u_c1, smoothstep(-40.0, 420.0, p.y + 0.2 * p.x));
  col = mix(col, u_c2, 0.6 * smoothstep(0.45, 0.75, fbm(p * vec2(0.004, 0.009) + 3.0)));
  // The branch comes in at the top left and hangs across, forked.
  float d = 99.0;
  vec2 a = vec2(-20.0, 46.0);
  float w = 6.5;
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    vec2 b = a + (i == 0 ? vec2(92.0, 24.0) : i == 1 ? vec2(84.0, 46.0) : i == 2 ? vec2(100.0, 14.0) : i == 3 ? vec2(112.0, 40.0) : i == 4 ? vec2(120.0, 4.0) : vec2(150.0, 42.0));
    d = min(d, seg(p, a, b) - w * 0.5 - 1.3 * noise(p * 0.16));
    vec2 m = mix(a, b, 0.55);
    vec2 tip = m + (mod(f, 2.0) < 0.5 ? vec2(46.0, 66.0) : vec2(52.0, -50.0));
    d = min(d, seg(p, m, tip) - w * 0.3 - 0.7 * noise(p * 0.2));
    a = b;
    w *= 0.84;
  }
  // Another comes in from the right, lower down.
  a = vec2(830.0, 296.0);
  w = 5.2;
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    vec2 b = a + (i == 0 ? vec2(-86.0, 24.0) : i == 1 ? vec2(-94.0, 8.0) : i == 2 ? vec2(-94.0, 32.0) : vec2(-86.0, 10.0));
    d = min(d, seg(p, a, b) - w * 0.5 - 1.1 * noise(p * 0.16));
    vec2 m = mix(a, b, 0.55);
    d = min(d, seg(p, m, m + (mod(f, 2.0) < 0.5 ? vec2(-40.0, -56.0) : vec2(-44.0, 50.0))) - w * 0.3 - 0.6 * noise(p * 0.2));
    a = b;
    w *= 0.84;
  }
  col = mix(col, u_c4 * (0.94 + 0.16 * noise(p * vec2(0.2, 0.7))), smoothstep(0.6, -0.6, d));
  spark -= vec3(0.09) * smoothstep(0.0, -1.6, d) * (1.0 - 0.6 * smoothstep(320.0, 420.0, p.x));
  // Where each flower is, which way it looks, how large it is, and how far open.
  for (int i = 0; i < 13; i++) {
    vec4 f = i == 0 ? vec4(62.0, 64.0, -0.3, 26.0) : i == 1 ? vec4(77.0, 125.0, -2.53, 54.0) : i == 2 ? vec4(170.0, 45.0, -0.81, 44.0) : i == 3 ? vec4(257.0, 190.0, -2.6, 60.0) : i == 4 ? vec4(370.0, 102.0, -0.81, 50.0) : i == 5 ? vec4(480.0, 238.0, -2.53, 44.0) : i == 6 ? vec4(622.0, 147.0, -0.81, 54.0) : i == 7 ? vec4(638.0, 216.0, -1.84, 44.0) : i == 8 ? vec4(742.0, 253.0, 0.62, 54.0) : i == 9 ? vec4(648.0, 374.0, 2.42, 48.0) : i == 10 ? vec4(558.0, 289.0, 0.62, 56.0) : i == 11 ? vec4(464.0, 418.0, 2.42, 42.0) : vec4(470.0, 370.0, 1.62, 52.0);
    vec2 q = turn(p - f.xy, f.z) / f.w;
    if (dot(q, q) > 2.89) continue;
    mnFlower(col, q, f.w, i == 0 ? 0.3 : i == 1 ? 0.92 : i == 2 ? 0.6 : i == 3 ? 1.05 : i == 4 ? 0.85 : i == 5 ? 0.5 : i == 6 ? 0.95 : i == 7 ? 0.7 : i == 8 ? 0.95 : i == 9 ? 0.7 : i == 10 ? 1.0 : i == 11 ? 0.55 : 0.85);
  }
  // Petals that have come down.
  for (int i = 0; i < 9; i++) {
    float f = float(i);
    vec2 h = hash22(vec2(f + 3.0, 5.0));
    vec2 c = vec2(24.0 + 330.0 * h.x, 330.0 + 96.0 * h.y);
    vec2 e = turn(p - c, 6.0 * h.y + f);
    float pt = leaf(e, vec2(-15.0, 0.0), vec2(15.0, 0.0), 6.4);
    col *= 1.0 - 0.07 * smoothstep(3.0, -2.0, leaf(e - vec2(1.0, 2.0), vec2(-15.0, 0.0), vec2(15.0, 0.0), 6.4));
    col = mix(col, mix(u_c2, u_c3, 0.5 * smoothstep(8.0, -15.0, e.x)), smoothstep(0.6, -0.6, pt));
  }
  return col;
}
` }
