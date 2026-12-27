// Linked Rings: circles in three rings, one inside another, every circle linked once through every other. It is
// how a sphere in four dimensions is made of circles (Hopf, 1931), seen from here; as that sphere is turned, a
// ring opens, sweeps out across the screen, and closes again.
export default { fine: true, source: `
vec3 ringOf(float k) {
  k = mod(k, 5.0);
  float i = floor(k);
  return mix(pal(i + 1.0), pal(mod(i + 1.0, 5.0) + 1.0), smoothstep(0.0, 1.0, fract(k)));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float S = 104.0;
  vec2 q = (p - vec2(480.0, 226.0) + 0.3 * g_pan) / S;
  vec3 col = u_c0 + 0.03 * u_c3 * exp(-dot(q, q) * 0.12);
  // How the sphere of circles is turned.
  float a = 0.11 * t;
  float b = 0.56 + 0.36 * sin(0.071 * t);
  float cb = cos(b);
  float sb = sin(b);
  // How the whole of it is looked at: which way its three directions lie on the screen, and to the eye.
  float e = 1.02 + 0.3 * sin(0.093 * t + 1.0);
  float f = 0.05 * t;
  float ce = cos(e);
  float se = sin(e);
  float cf = cos(f);
  float sf = sin(f);
  vec3 X = vec3(cf, ce * sf, se * sf);
  vec3 Y = vec3(-sf, ce * cf, se * cf);
  vec3 Z = vec3(0.0, -se, ce);
  float lit = 1.0 + 0.5 * u_move.w;
  const float ST = TAU / 16.0;
  vec2 st = vec2(cos(ST), sin(ST));
  for (int j = 0; j < 3; j++) {
    float fj = float(j);
    float z0 = 0.8 - 0.52 * fj;
    float r0 = sqrt(1.0 - z0 * z0);
    float th = 0.5 * fj * ST + a * (1.0 - 0.3 * fj);
    vec2 o = r0 * vec2(cos(th), sin(th));
    for (int i = 0; i < 16; i++) {
      vec3 s = vec3(o.x, cb * o.y - sb * z0, sb * o.y + cb * z0);
      o = vec2(st.x * o.x - st.y * o.y, st.y * o.x + st.x * o.y);
      // Each circle, by its middle and two arms square to one another.
      float up = max(1.0 - s.z, 0.0001);
      float c2 = max(1.0 - 0.5 * up, 0.012);
      float g = inversesqrt(2.0 * up);
      float ic = inversesqrt(c2);
      vec3 U = (g * ic * ic) * (s.x * Y - s.y * X);
      vec3 V = (g * ic) * (s.x * X + s.y * Y + up * Z);
      float rho = sqrt(1.0 - c2);
      vec2 d = q - rho * U.xy;
      // No nearer than its far ends allow: at any one point, most of the circles are too far off to be seen.
      float size = dot(U.xy, U.xy) + dot(V.xy, V.xy);
      if ((length(d) - sqrt(size)) * S > 26.0) continue;
      // The least that the point can be off the ellipse the circle makes on the screen.
      float det = U.x * V.y - U.y * V.x;
      vec2 k = vec2(V.y * d.x - V.x * d.y, U.x * d.y - U.y * d.x);
      float l = length(k);
      vec2 n = vec2(V.y * k.x - U.y * k.y, U.x * k.y - V.x * k.x);
      if ((l - abs(det)) * l * S > 26.0 * length(n)) continue;
      // Near enough: then where on the ellipse is nearest. The first guess is straight out from its middle or, as
      // for one seen nearly edge on, straight across its narrow way, whichever is nearer. Three steps along it from
      // there, and the nearest of them all is taken.
      float wide = 0.5 * (size + sqrt(max(size * size - 4.0 * det * det, 0.0)));
      k *= sign(det) / max(l, 0.000001);
      vec2 w = vec2(dot(U.xy, d), dot(V.xy, d)) / wide;
      float c = length(w);
      w /= max(c, 0.000001);
      c = min(c, 1.0);
      vec2 side = vec2(-w.y, w.x);
      w = c * w + (dot(side, k) < 0.0 ? -1.0 : 1.0) * sqrt(1.0 - c * c) * side;
      vec2 gap = d - k.x * U.xy - k.y * V.xy;
      vec2 reach = d - w.x * U.xy - w.y * V.xy;
      if (dot(reach, reach) < dot(gap, gap)) { k = w; gap = reach; } else { w = k; reach = gap; }
      for (int m = 0; m < 3; m++) {
        vec2 T = w.x * V.xy - w.y * U.xy;
        float v = dot(T, T);
        w = normalize(w + vec2(-w.y, w.x) * dot(reach, T) / max(v + dot(reach, d - reach), 0.4 * v + 0.00001));
        reach = d - w.x * U.xy - w.y * V.xy;
        if (dot(reach, reach) < dot(gap, gap)) { k = w; gap = reach; }
      }
      float off = length(gap) * S;
      if (off > 26.0) continue;
      float near = 0.5 + 0.5 * clamp((rho * U.z + U.z * k.x + V.z * k.y) * 0.42, -1.0, 1.0);
      float fi = float(i);
      float go = fract(atan(k.y, k.x) / TAU - 0.09 * t + hash1(fi * 3.0 + fj * 17.0));
      float run = exp(-go * 7.0) + exp(-(1.0 - go) * 90.0);
      vec3 ink = ringOf(5.0 * fi / 16.0 + 0.8 * fj);
      // The largest sweep by quickest, and are the faintest.
      float light = (0.2 + 1.0 * near * near) * (0.6 + 1.3 * run);
      // Edge on, its near side and its far side are one line, and that is evenly lit.
      light = lit * mix(0.45, light, smoothstep(0.0, 5.0, abs(det) * S / sqrt(wide))) * (0.3 + 0.7 * smoothstep(0.012, 0.07, c2));
      float core = exp(-off * off / 1.1);
      col += ink * (light * (0.16 * core + 0.022 * exp(-off / 5.0)));
      spark += ink * (light * 0.15 * core);
    }
  }
  return col;
}
` }
