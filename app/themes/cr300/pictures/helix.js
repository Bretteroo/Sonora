// Double Helix: what you are, at a magnification of ten million, lit up so that you can follow it:
// two long threads and a ladder between; and something going up the ladder one rung to the beat,
// undoing it in front and doing it up again behind, and hardly ever getting it wrong.
export default { fine: true, source: `
// Which of the four a place in the ladder has; its other half follows from it.
vec3 letter(float k) { return k < 0.5 ? u_c3 : k < 1.5 ? u_c5 : k < 2.5 ? u_c4 : vec3(0.66, 0.42, 1.0); }
// A length of it, seen from the side. s along it, v across. open: how far undone here. In color, and
// how much of what is behind still shows.
vec4 ladder(float s, float v, float ph, float R, float size, float open, float blur, float gone) {
  const float RISE = 0.0165;                             // turns to a point, in radians
  float a = s / size * RISE * 2.0 + ph;
  float A = R * (1.0 + 0.95 * open);
  float c = cos(a);
  float z = sin(a);
  vec3 lit = vec3(0.0);
  float see = 1.0;
  float slope = R / size * RISE * 2.0 * abs(z) * (1.0 + 0.95 * open);
  float lean = 1.0 / sqrt(1.0 + slope * slope);
  // The rung nearest, and what turn it has.
  float gap = 15.4 * size;
  float n = floor(s / gap + 0.5);
  float sn = n * gap;
  float an = sn / size * RISE * 2.0 + ph;
  float cn = cos(an);
  float zn = sin(an);
  float An = A * cn;
  // Behind first: the thread that is on the far side.
  float w = 7.0 * size;
  for (int i = 0; i < 2; i++) {
    float near = i == 0 ? -1.0 : 1.0;
    // one thread is at +c and has depth z; the other at -c, and -z
    float who = z * near > 0.0 ? 1.0 : -1.0;
    float x = (v - who * A * c) * lean;
    float close_ = z * who;                              // -1 as far off as it gets, 1 as near
    float d = abs(x) - w * (1.0 + 0.15 * close_);
    float in_ = smoothstep(blur, -blur, d);
    float u = clamp(x / w, -1.0, 1.0);
    float up = sqrt(max(1.0 - u * u, 0.0));
    vec3 hue = who > 0.0 ? u_c1 : u_c2;
    float deep = 0.3 + 0.7 * smoothstep(-0.6, 0.5, close_);
    float bead = 0.72 + 0.28 * smoothstep(0.9, 0.2, abs(fract(s / gap + 0.5) - 0.5) * 2.0);
    vec3 tube = hue * (0.2 + 0.36 * up + 0.5 * pow(1.0 - up, 3.0)) * bead + vec3(1.0) * 0.6 * smoothstep(0.3, 0.0, abs(u + 0.42)) * up * (0.6 + 0.4 * bead);
    if (i == 1) {
      // Between the threads: the rung, half one letter and half another.
      float rd = abs(s - sn) - 3.3 * size;
      float reach = abs(An);
      float span = max(rd, abs(v) - reach);
      float ri = smoothstep(blur, -blur, span) * (1.0 - gone);
      float pick = floor(4.0 * hash1(mod(n, 331.0) + 7.0));
      float mate = pick < 0.5 ? 1.0 : pick < 1.5 ? 0.0 : pick < 2.5 ? 3.0 : 2.0;
      float upper = v * cn > 0.0 ? 1.0 : 0.0;
      vec3 base = letter(upper > 0.5 ? pick : mate);
      float mid = abs(v) / max(reach, 1.0);
      float bond = smoothstep(1.4 * size, 0.6 * size, abs(v));
      float cut = open > 0.02 ? smoothstep(0.02, 0.4, open) : 0.0;
      float has = smoothstep(cut * 0.86 - 0.03, cut * 0.86 + 0.03, mid + 0.03);
      float ru = clamp((s - sn) / (3.3 * size), -1.0, 1.0);
      float rl = sqrt(max(1.0 - ru * ru, 0.0));
      vec3 rung = base * (0.26 + 0.42 * rl) * (0.55 + 0.45 * abs(zn) + 0.2) + vec3(1.0) * 0.4 * smoothstep(0.4, 0.0, abs(ru + 0.35)) * rl;
      rung = mix(rung, rung * 0.35, bond);
      lit = mix(lit, rung, ri * has);
      see *= 1.0 - ri * has;
      lit += base * 0.09 * exp(-max(span, 0.0) / (7.0 * size)) * has * (1.0 - gone);
    }
    lit = mix(lit, tube * deep, in_);
    see *= 1.0 - in_;
    lit += hue * 0.1 * deep * exp(-max(d, 0.0) / (8.0 * size));
  }
  return vec4(lit, see);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float beat = pow(0.5 + 0.5 * cos(t * 6.2832), 8.0) * u_page.z;
  vec2 q = p + 0.05 * g_pan;
  // The water it is in: blue, not quite still, with a great deal going on in it out of focus.
  float murk = fbm(q * 0.0052 + vec2(0.02 * t, -0.013 * t) + own(2.0));
  vec3 col = u_c0 + mix(u_c2, u_c1, 0.4) * 0.075 * smoothstep(0.3, 0.85, murk);
  spark += mix(u_c2, u_c1, 0.5) * 0.06 * smoothstep(0.42, 0.9, murk);
  // Two more, further off; you could not read them.
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    vec2 e = turn(p + (0.02 + 0.02 * f) * g_pan - vec2(590.0 + 90.0 * f, 150.0 + 190.0 * f), 0.7 - 1.25 * f);
    float bow = 0.0006 * e.y * e.y;
    vec4 l = ladder(e.y - (6.0 - 3.0 * f) * t, e.x - bow, 0.34 * t * (1.0 - 2.0 * f) + 2.0 * f + 0.09 * u_move.y, 30.0 - 7.0 * f, 0.62 - 0.15 * f, 0.0, 4.2 - 0.8 * f, 0.0);
    spark = mix(l.rgb * (0.2 - 0.05 * f), spark, mix(1.0, l.a, 0.75));
  }
  // Loose letters, adrift, waiting to be wanted.
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    float size = 92.0 - 26.0 * f;
    vec2 g = (q + vec2(9.0 * sin(0.3 * t + q.y * 0.01), -t * (7.0 - 3.0 * f))) / size + 5.0 * f;
    vec2 c = floor(g);
    vec2 h = hash22(c);
    if (h.x < 0.45) continue;
    vec2 cf = abs(fract(g) - 0.5);
    float room = smoothstep(0.5, 0.4, max(cf.x, cf.y));
    vec2 e = turn((fract(g) - 0.32 - 0.36 * hash22(c + 17.0)) * size, t * (h.y - 0.5) + 6.0 * h.x);
    float d = length(vec2(max(abs(e.x) - 5.0, 0.0), e.y)) - 3.0;
    float ball = length(e - vec2(9.0, 0.0)) - 4.4;
    vec3 hue = letter(floor(h.y * 4.0));
    float soft = 1.2 + 2.0 * f;
    spark += hue * (0.32 - 0.14 * f) * (smoothstep(soft, -soft, min(d, ball)) + 0.22 * room * exp(-max(min(d, ball), 0.0) / 6.0));
  }
  // The one we came to see: along the wheel's own curve.
  vec2 d = p + 0.12 * g_pan - vec2(WX, WY);
  float r = length(d);
  const float R0 = 700.0;
  float s = atan(d.y, -d.x) * R0;
  float v = r - R0;
  float ph = 0.42 * t + 0.16 * u_move.y;
  // Up it comes, one rung to a beat; by the time it is out of the top there is another.
  const float GAP = 15.4;
  float n = floor(t);
  float hop = n + smoothstep(0.0, 0.34, fract(t));
  float at_ = 330.0 - mod(hop * GAP, 700.0);
  float o = s - at_;
  float open = exp(-pow(o / (o < 0.0 ? 40.0 : 60.0), 2.0));
  if (abs(v) < 190.0) {
    vec4 l = ladder(s, v, ph, 46.0, 1.0, open, 0.8, 0.0);
    // The glow of it on everything near.
    spark += mix(u_c1, u_c2, 0.5 + 0.5 * sin(s * 0.033 + ph)) * 0.05 * exp(-max(abs(v) - 46.0, 0.0) / 40.0);
    col *= 1.0 - 0.5 * smoothstep(40.0, 0.0, abs(v) - 46.0);
    spark = mix(l.rgb, spark, l.a);
    // Whoever is doing the undoing: round, soft, busy; you can see the ladder through it.
    vec2 e = vec2(o, v);
    float wob = 4.0 * sin(atan(e.y, e.x) * 3.0 + 1.7 * t) + 2.6 * sin(atan(e.y, e.x) * 5.0 - 2.3 * t);
    float blob = length(e / vec2(1.0, 1.16)) - 58.0 - wob - 5.0 * beat;
    float skin = smoothstep(-26.0, 0.0, blob) * smoothstep(1.2, -1.2, blob);
    float in_ = smoothstep(1.2, -1.2, blob);
    vec3 body = mix(u_c4, u_c3, 0.35);
    float grain = noise(e * 0.13 + vec2(0.0, 0.4 * t)) * noise(e * 0.05 - 0.2 * t);
    spark += body * (0.055 + 0.3 * skin * skin + 0.2 * grain * in_ + 0.05 * beat) * in_;
    spark += body * 0.09 * exp(-max(blob, 0.0) / 17.0) * (1.0 - in_);
    spark += vec3(1.0) * 0.32 * in_ * smoothstep(15.0, 0.0, length((e - vec2(-30.0, 30.0)) / vec2(1.0, 0.62)));
    // Two eyes would be silly. Two active sites, then.
    for (int i = 0; i < 2; i++) {
      float f = i == 0 ? -1.0 : 1.0;
      float k = length(e - vec2(-13.0, 21.0 * f));
      spark += u_c3 * in_ * (0.7 * smoothstep(5.5, 3.6, k) + 0.12 * exp(-k / 8.0)) * (0.6 + 0.6 * beat);
    }
  }
  spark *= 1.0 + 0.3 * u_move.w;
  float hush = 1.0 - 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col * mix(1.0, hush, 0.8);
}
` }
