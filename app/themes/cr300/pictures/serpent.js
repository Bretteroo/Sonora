// Serpent: coil on coil of it round the controller's wheel, every scale of it cut like a stone, and
// all of it, very slowly, on the move; its head goes before it down the outermost turn, tasting the air.
export default { fine: true, source: `
// How wide it is, half across, x points on from its neck: it narrows to the neck, spreads at the jaw, and
// comes in again to a blunt nose, a hundred and fifty-two on.
float girth(float x, float body) {
  float w = mix(body, 29.0, smoothstep(-170.0, -6.0, x));
  w = mix(w, 42.0, smoothstep(-4.0, 46.0, x));
  w *= mix(1.0, 0.5, smoothstep(58.0, 128.0, x));
  return x > 128.0 ? 21.0 * sqrt(max(1.0 - (x - 128.0) * (x - 128.0) / 576.0, 0.0)) : w;
}
// Its skin: s along it, y across, wide half as wide as it is there, and x how far on from the neck. What
// it is colored, and in lit what it gives back of the lamp.
vec3 hide(float s, float y, float wide, float x, float t, out vec3 lit) {
  float v = clamp(y / wide, -0.999, 0.999);
  float w = asin(v) * wide;                              // round it, so scales close up at the sides
  vec2 g = vec2(s / 15.0 + w / 12.4, s / 15.0 - w / 12.4);
  vec2 c = floor(g);
  vec2 f = fract(g);
  float along = f.x + f.y - 1.0;                         // -1 behind to 1 in front
  float over = f.x - f.y;
  float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  // The middle of the scale, for what color all of it is.
  float cs = (c.x + c.y + 1.0) * 7.5;
  float cw = (c.x - c.y) * 6.2;
  float h = hash2(mod(c, 97.0));
  // Down its back a chain of diamonds, black, edged in gold; along its flank smaller ones between.
  float d1 = abs(fract(cs / 150.0) - 0.5) * 150.0 * 0.62 + abs(cw) - 34.0;
  float d2 = abs(fract(cs / 150.0 + 0.5) - 0.5) * 150.0 * 0.62 + abs(abs(cw) - 58.0) - 17.0;
  float dia = min(d1, d2);
  vec3 base = mix(u_c1, u_c3, 0.24 + 0.4 * smoothstep(30.0, 72.0, abs(cw)) + 0.24 * (h - 0.5));
  base = mix(base, u_c2, smoothstep(9.0, 6.5, abs(dia - 1.0)));
  base = mix(base, u_c0 + u_c3 * 0.13, smoothstep(-5.0, -7.5, dia));
  base = mix(base, u_c1 * 0.8, smoothstep(-20.0, -22.5, d1));
  base = mix(base, mix(u_c5, u_c2, 0.4) * 0.8, smoothstep(74.0, 82.0, abs(cw)));
  // On the head the last of the diamonds becomes an arrow that points down its nose, and a dark stripe goes
  // back from each eye: each scale is one color or another, all of it.
  float hx = x + cs - s;
  if (hx > -8.0) {
    float hy = abs(sin(clamp(cw / wide, -1.5, 1.5))) * wide;
    float arrow = hy - 1.0 - 0.2 * (136.0 - hx);
    vec3 crown = mix(u_c1, u_c3, 0.2 + 0.24 * (h - 0.5));
    crown = mix(crown, u_c2, step(abs(arrow - 1.0), 4.6));
    crown = mix(crown, u_c0 + u_c3 * 0.13, step(arrow, -3.6));
    crown = mix(crown, u_c1 * 0.8, step(hy, 3.4) * step(hx, 84.0) * step(20.0, hx));
    float stripe = abs(hy - mix(27.0, 32.0, smoothstep(92.0, 40.0, hx)));
    crown = mix(crown, u_c0 + u_c3 * 0.13, step(stripe, 4.8) * step(hx, 94.0) * step(4.0, arrow));
    base = mix(base, crown, step(6.0 * (h - 0.5), hx));
  }
  // Each scale rises to its front, and has a keel down it.
  float round_ = sqrt(max(1.0 - v * v, 0.0));
  float lamp = clamp(0.2 + 0.86 * dot(vec2(-v, round_), normalize(vec2(0.62, 0.78))), 0.0, 1.0);
  float rise = 0.62 + 0.38 * smoothstep(-0.9, 0.7, along);
  float gap = smoothstep(0.02, 0.13, edge);
  lit = base * lamp * lamp * rise * gap * 0.32;
  // Oil on it: as the light goes over it, green runs to blue, and gold to red.
  float shine = pow(max(sin(s * 0.012 - 0.5 * t + 1.4 * v + 0.35 * h), 0.0), 9.0) * smoothstep(0.12, 0.8, lamp);
  vec3 oil = 0.5 + 0.5 * cos(TAU * (0.5 * v + 0.004 * s + vec3(0.42, 0.1, 0.78)));
  lit += (base + 0.35 * oil) * 0.42 * shine * rise * gap;
  lit += u_c5 * 0.34 * pow(lamp, 7.0) * smoothstep(0.24, 0.04, abs(over)) * smoothstep(-0.8, 0.5, along) * gap;
  return base * (0.02 + 0.1 * lamp) * rise * (0.35 + 0.65 * gap);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  // It lies on leaves, in the dark.
  vec2 q = p + 0.2 * g_pan;
  float leaf = fbm3(turn(q, 0.7) * vec2(0.012, 0.045));
  vec3 col = u_c0 + (u_c3 * 0.05 + u_c1 * 0.022) * smoothstep(0.3, 0.8, leaf);
  // How far it has slid, and how it draws itself in when it is disturbed.
  float slid = 46.0 * sin(t * 0.11) + 15.0 * sin(t * 0.27 + 1.0);
  float squirm = 5.0 * sin(a * 5.0 + 0.5 * t) + u_move.z * 11.0 * sin(a * 8.0 - 5.0 * t);
  float breath = 1.0 + 0.014 * sin(t * 0.8);
  const float PITCH = 96.0;
  float outer = ARC + 58.0;
  float neck = -0.075 + slid / outer;                    // where round the wheel the neck is
  // The head is the last of the body, and goes where the body leads it, casting a little from side to side.
  float x = (a - neck) * (outer - PITCH * a / TAU);
  float reach = max(x + 60.0, 0.0) / 210.0;
  float cast_ = reach * reach * (15.0 * sin(t * 0.43) + 6.0 * sin(t * 1.1 + 2.0));
  float n0 = floor((outer + 0.5 * PITCH - (r + PITCH * a / TAU)) / PITCH);
  // The turn that is here, or the one outside it, which lies a little over.
  bool done = false;
  float dark = 1.0;
  float top = 99.0;                                      // how far off the head and neck are
  for (int i = 0; i < 3; i++) {
    float n = n0 - 1.0 + float(i);
    if (n < 0.0 || done) continue;
    bool first = n < 0.5;
    float mid = outer - PITCH * n - PITCH * a / TAU + squirm * (1.0 - 0.1 * n) * (first ? 1.0 - 0.8 * smoothstep(-160.0, 0.0, x) : 1.0);
    float wide = (54.0 - 1.6 * n) * breath;
    float off;
    if (first) {
      mid += cast_;
      float w1 = girth(x + 1.5, wide);
      wide = girth(x, wide);
      float lean = (w1 - wide) / 1.5;
      off = x > 128.0 ? length(vec2((x - 128.0) * 0.875, r - mid)) - 21.0 : (abs(r - mid) - wide) / sqrt(1.0 + lean * lean);
      if (x > -170.0) top = off;
      wide = max(wide, 1.0);
    } else off = abs(r - mid) - wide;
    float y = r - mid;
    if (off < 0.7) {
      vec3 lit;
      // (the skin goes with the snake)
      float s = a * mid + 377.0 * n - slid;
      vec3 c = hide(s, y, wide, first ? x : -999.0, t, lit);
      if (first && x > 40.0) {
        float ey = abs(y);
        float v = ey / wide;
        // A ridge over each eye, that catches the lamp, the crown between them a little hollow, and the nose
        // going down and away.
        float brow = exp(-pow((ey - 19.8 + 0.06 * (x - 92.0)) / 2.4, 2.0)) * smoothstep(66.0, 82.0, x) * smoothstep(122.0, 106.0, x);
        float nose_ = 1.0 - 0.55 * smoothstep(122.0, 152.0, x);
        c *= nose_;
        lit = lit * nose_ * (1.0 - 0.3 * exp(-ey * ey / 90.0) * smoothstep(60.0, 90.0, x)) + (u_c1 + 0.5 * u_c2) * 0.34 * brow * (0.35 + 0.65 * step(y, 0.0));
        // The lip, and a nostril either side.
        lit *= 1.0 - 0.75 * smoothstep(1.6, 0.4, abs(v - 0.9) * wide) * step(52.0, x);
        float hole = length((vec2(x, ey) - vec2(140.0, 6.6)) / vec2(1.6, 1.0)) - 1.7;
        c *= smoothstep(-0.7, 0.7, hole);
        lit *= smoothstep(-0.7, 0.7, hole);
        // The eye, set in under the ridge: gold, slit, and wet.
        vec2 at = vec2(x, ey) - vec2(97.0, 24.6);
        at = turn(at, 0.16);
        float eye = (length(at / vec2(1.5, 1.0)) - 5.6);
        float in2 = smoothstep(0.7, -0.7, eye);
        float ring = smoothstep(0.7, -0.7, eye - 1.7);
        c = mix(c, u_c0, ring);
        lit *= 1.0 - ring;
        float slit = length(at / vec2(0.62 + 0.12 * sin(t * 0.4), 4.6)) - 1.0;
        vec3 iris = mix(u_c2, u_c4, 0.45 * smoothstep(2.0, 6.0, length(at)));
        lit += iris * (0.7 + 0.3 * u_move.w) * in2 * smoothstep(-0.1, 0.5, slit) * (0.75 + 0.25 * sin(atan(at.y, at.x) * 18.0));
        lit += vec3(0.75) * smoothstep(1.7, 0.6, length(at - vec2(2.2, y < 0.0 ? 2.0 : -2.2)));
      }
      float in_ = smoothstep(0.7, -0.7, off);
      col = mix(col, c, in_) * mix(1.0, dark, in_);
      spark = mix(spark, lit * dark, in_);
      done = true;
    } else dark *= 0.3 + 0.7 * smoothstep(0.0, 30.0, off);
  }
  if (!done) col *= dark;
  // A tongue, out for a moment every little while, forked, never quite still.
  if (x > 140.0 && x < 225.0 && top > -1.0) {
    float cyc = fract(t / 5.3) * 5.3;
    float out_ = smoothstep(0.0, 0.12, cyc) * smoothstep(0.95, 0.75, cyc);
    out_ = max(out_, smoothstep(0.1, 0.5, u_move.w));
    float y = r - (outer - PITCH * a / TAU + 0.2 * squirm + cast_) + 5.0 * sin(t * 24.0) * smoothstep(150.0, 215.0, x);
    float z = x - 150.0;
    float len = 58.0 * out_;
    float fork = z > len * 0.6 ? abs(abs(y) - 0.42 * (z - len * 0.6)) : abs(y);
    float tongue = max(fork - 1.6, z - len);
    float in_ = smoothstep(0.7, -0.7, tongue) * step(0.01, out_) * smoothstep(-0.7, 0.7, top);
    col = mix(col, u_c4 * 0.09, in_);
    spark = mix(spark, u_c4 * 0.42, in_);
  }
  float hush = 1.0 - 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col * mix(1.0, hush, 0.8);
}
` }
