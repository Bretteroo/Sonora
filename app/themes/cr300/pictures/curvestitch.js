// Curve Stitching: colored thread drawn straight from peg to peg, and curves come up where the threads cross,
// though none of them is bent (Mary Everest Boole taught it to children). The spokes that hold the pegs turn,
// and lengthen and shorten by turns, so the star they make keeps changing.
export default { fine: true, source: `
vec3 col;
float deep;
vec2 z;
// Ink thin enough may be deeper than the bound holds a field of color to: this much of what the bound
// takes from it is given back.
vec3 thin(vec3 c, float k) {
  float m = 1.0 - luma(c);
  float most = 1.0 - u_look.x;
  float knee = 0.55 * most;
  float f = m > knee ? (knee + (most - knee) * (1.0 - exp(-(m - knee) / (most - knee)))) / m : 1.0;
  return (f - 1.0) * (1.0 - c) * k;
}
void thread(vec2 a, vec2 b, vec3 ink, float light) {
  vec2 d = b - a;
  vec2 e = z - a;
  float h = clamp(dot(e, d) / dot(d, d), 0.0, 1.0);
  e -= d * h;
  float off = dot(e, e);
  if (off > 90.0) return;
  float core = exp(-off / 0.62);
  float a_ = core * light;
  col *= 1.0 - (1.0 - ink) * (a_ * 0.9 + 0.035 * light * exp(-off / 14.0));
  deep = max(deep, a_);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  vec2 q = p - vec2(520.0, 226.0) + 0.3 * g_pan;
  col = u_c0;
  deep = 0.0;
  q = turn(q, 0.045 * t);
  // Eight spokes, long and short in turn: one fold holds them all.
  const float A = 0.78539816;
  float a = atan(q.y, q.x);
  a = abs(mod(a + A, 2.0 * A) - A);
  z = length(q) * vec2(cos(a), sin(a));
  float s1 = sin(0.29 * t);
  float s2 = sin(0.22 * t + 1.3);
  float L1 = 330.0 + 120.0 * s1;
  float L2 = 330.0 - 120.0 * s1;
  float M1 = 170.0 + 70.0 * s2;
  float M2 = 170.0 - 70.0 * s2;
  vec2 u = vec2(cos(A), sin(A));
  float needle = 0.24 * t;
  for (int i = 0; i < 27; i++) {
    float f = (float(i) + 0.5) / 27.0;
    float n1 = exp(-14.0 * abs(fract(f - needle) - 0.5));
    float n2 = exp(-14.0 * abs(fract(f + needle + 0.3) - 0.5));
    thread(vec2(L1 * f, 0.0), u * L2 * (1.0 - f), mix(u_c1, u_c2, f), 0.55 + 0.45 * n1);
    thread(vec2(M1 * f, 0.0), u * M2 * (1.0 - f), mix(u_c4, u_c5, f), 0.55 + 0.45 * n2);
    // From one long spoke across the short one to the next, and what comes back over it.
    float r1 = (L1 + 60.0) * f;
    float r2 = (L1 + 60.0) * (1.0 - f);
    vec2 far = vec2(0.0, r2);
    thread(vec2(r1, 0.0), far, mix(u_c3, u_c4, f), 0.42 + 0.4 * n2);
  }
  // Toward plain paper behind the song's words.
  float words = 0.42 * (1.0 - u_page.x) * smoothstep(345.0, 440.0, p.x) * smoothstep(62.0, 112.0, p.y) * smoothstep(384.0, 344.0, p.y);
  col = mix(col, u_c0, 0.04 + 0.96 * words);
  spark = thin(col, 0.62 * deep * (1.0 - words));
  return col;
}
` }
