// Ruled Surface: threads pulled straight between two hoops. Turn one hoop, and they lean together into a
// waist, though every one is as straight as it was: the string models geometers had made in brass and silk.
// Three of them stand one inside another here, turning opposite ways.
export default { fine: true, source: `
vec3 col;
float deep;
vec2 q;
mat3 M;
vec3 thin(vec3 c, float k) {
  float m = 1.0 - luma(c);
  float most = 1.0 - u_look.x;
  float knee = 0.55 * most;
  float f = m > knee ? (knee + (most - knee) * (1.0 - exp(-(m - knee) / (most - knee)))) / m : 1.0;
  return (f - 1.0) * (1.0 - c) * k;
}
vec3 ringOf(float k) {
  k = mod(k, 5.0);
  float i = floor(k);
  return mix(pal(i + 1.0), pal(mod(i + 1.0, 5.0) + 1.0), fract(k));
}
// One thread, from a place on the upper hoop to the one it goes to on the lower.
void thread(float a, float b, float R, float hi, vec3 ink, float light) {
  vec3 A = M * vec3(R * cos(a), -hi, R * sin(a));
  vec3 B = M * vec3(R * cos(b), hi, R * sin(b));
  vec2 d = B.xy - A.xy;
  vec2 e = q - A.xy;
  float h = clamp(dot(e, d) / dot(d, d), 0.0, 1.0);
  e -= d * h;
  float off = dot(e, e);
  float near = 0.36 + 0.64 * smoothstep(-0.9 * R, 0.9 * R, mix(A.z, B.z, h));
  float a_ = exp(-off / (0.45 + 0.4 * near)) * light * near;
  col *= 1.0 - (1.0 - ink) * (a_ * 0.92 + 0.05 * near * light * exp(-off / 9.0));
  deep = max(deep, a_);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  q = p - vec2(520.0, 226.0) + 0.3 * g_pan;
  col = mix(u_c0, vec3(1.0), 0.4 * exp(-dot(q, q) / 50000.0));
  deep = 0.0;
  float ti = 0.42 + 0.2 * sin(0.09 * t);
  float le = 0.24 * sin(0.071 * t) + 0.12;
  float ct = cos(ti);
  float st = sin(ti);
  float cl = cos(le);
  float sl = sin(le);
  M = mat3(cl, sl, 0.0, -sl, cl, 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, ct, st, 0.0, -st, ct);
  // The line of sight, in the model's own directions.
  vec3 o = vec3(q, 0.0) * M;
  vec3 d = vec3(0.0, 0.0, 1.0) * M;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float R = 262.0 - 78.0 * fk;
    float hi = 176.0 + 22.0 * fk;
    float way = k == 1 ? -1.0 : 1.0;
    float N = 64.0 - 14.0 * fk;
    float step_ = TAU / N;
    float turn_ = way * (0.05 + 0.02 * fk) * t;
    float tw = 1.5 + 1.2 * sin(0.115 * t + 1.5 * fk);
    // The threads lie on a hyperboloid: x2 + z2 = R2 (1 - 2 u (1 - u) k), u going from the one hoop to the other.
    float c2 = 1.0 - cos(tw);
    float al = 0.5 * c2 * R * R / (hi * hi);
    float base = R * R * (1.0 - 0.5 * c2);
    float a = d.x * d.x + d.z * d.z - al * d.y * d.y;
    float b = o.x * d.x + o.z * d.z - al * o.y * d.y;
    float c = o.x * o.x + o.z * o.z - al * o.y * o.y - base;
    float di = b * b - a * c;
    float tol = 700.0 * abs(a) + 200.0;
    if (di < -tol * 4.0) continue;
    di = sqrt(max(di, 0.0));
    float go = fract(0.05 * t * way) * N;
    for (int j = 0; j < 2; j++) {
      float s = abs(a) < 0.0001 ? -0.5 * c / b : (-b + (j == 0 ? di : -di)) / a;
      vec3 x = o + d * s;
      if (abs(x.y) > hi + 3.0) continue;
      float u = clamp(0.5 + 0.5 * x.y / hi, 0.0, 1.0);
      float psi = atan(u * sin(tw), 1.0 - u + u * cos(tw));
      float at = atan(x.z, x.x) - turn_;
      float n1 = floor((at - psi) / step_ + 0.5);
      float n2 = floor((at + psi) / step_ + 0.5);
      float a1 = n1 * step_ + turn_;
      float a2 = n2 * step_ + turn_;
      thread(a1, a1 + tw, R, hi, ringOf(5.0 * n1 / N + 1.6 * fk), 0.62 + 0.38 * exp(-mod(go - n1, N) / 6.0));
      thread(a2, a2 - tw, R, hi, ringOf(5.0 * n2 / N + 1.6 * fk + 1.0), 0.62 + 0.38 * exp(-mod(go + n2, N) / 6.0));
    }
    // The hoops.
    for (int j = 0; j < 2; j++) {
      vec3 C = M * vec3(0.0, j == 0 ? -hi : hi, 0.0);
      vec2 e = q - C.xy;
      e = vec2(cl * e.x + sl * e.y, -sl * e.x + cl * e.y);
      vec2 g = vec2(e.x / R, e.y / (R * st));
      float l = length(g);
      float off = abs(l - 1.0) * l / length(vec2(g.x / R, g.y / (R * st)));
      float a_ = 0.7 * exp(-off * off / 1.5);
      col *= 1.0 - (1.0 - vec3(0.62, 0.36, 0.1)) * a_ * 0.8;
      deep = max(deep, a_);
    }
  }
  // Toward plain paper behind the song's words.
  float words = 0.42 * (1.0 - u_page.x) * smoothstep(345.0, 440.0, p.x) * smoothstep(62.0, 112.0, p.y) * smoothstep(384.0, 344.0, p.y);
  col = mix(col, u_c0, words);
  spark = thin(col, 0.6 * deep * (1.0 - words));
  return col;
}
` }
