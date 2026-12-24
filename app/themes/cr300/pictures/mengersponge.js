// Menger Sponge: a cube with the middle taken out of every side, and out of every cube that leaves, and so
// on, until it is all surface and no inside.
export default { kit: true, source: `
float mgBox(vec3 v, float b) { vec3 d = abs(v) - b; return min(max(d.x, max(d.y, d.z)), 0.0) + length(max(d, 0.0)); }
float mgAt(vec3 v) {
  float d = mgBox(v, 1.0);
  float s = 1.0;
  for (int i = 0; i < 4; i++) {
    vec3 a = mod(v * s, 2.0) - 1.0;
    s *= 3.0;
    vec3 r = abs(1.0 - 3.0 * abs(a));
    float c = (min(max(r.x, r.y), min(max(r.y, r.z), max(r.z, r.x))) - 1.0) / s;
    d = max(d, c);
  }
  return d;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = vec2(p.x - 366.0, 240.0 - p.y) / 372.0;
  vec3 F = normalize(vec3(-1.0, -0.86, -1.24));
  vec3 R = normalize(cross(F, vec3(0.0, 1.0, 0.0)));
  vec3 U = cross(R, F);
  vec3 o = vec3(0.62, 0.62, 0.62) + q.x * R + q.y * U - 2.4 * F;
  float s = 0.0;
  float d = 0.0;
  for (int i = 0; i < 100; i++) { d = mgAt(o + s * F); if (d < 0.0006 || s > 6.0) break; s += d; }
  if (s > 6.0) return u_c0;
  vec3 v = o + s * F;
  vec2 e = vec2(0.0012, 0.0);
  vec3 n = normalize(vec3(mgAt(v + e.xyy) - mgAt(v - e.xyy), mgAt(v + e.yxy) - mgAt(v - e.yxy), mgAt(v + e.yyx) - mgAt(v - e.yyx)));
  vec3 w = max(n, 0.0);
  // The top is in the light, one side is warm, and the other is in the shade.
  vec3 col = u_c0 * w.y + mix(u_c2, u_c1, 0.45) * w.x + mix(u_c3, u_c4, 0.5) * w.z;
  col += 0.5 * (u_c3 * max(-n.x, 0.0) + u_c4 * max(-n.z, 0.0) + u_c3 * max(-n.y, 0.0));
  float open_ = 0.0;
  for (int i = 1; i < 6; i++) { float k = 0.035 * float(i) * float(i) * 0.5 + 0.012; open_ += clamp(mgAt(v + n * k) / k, 0.0, 1.0) * 0.2; }
  vec3 L = normalize(vec3(0.42, 0.86, 0.2));
  float sun = 1.0;
  float k = 0.012;
  for (int i = 0; i < 34; i++) { float h = mgAt(v + n * 0.002 + L * k); sun = min(sun, 14.0 * h / k); k += clamp(h, 0.008, 0.16); if (sun < 0.02 || k > 2.0) break; }
  sun = clamp(sun, 0.0, 1.0);
  col *= 0.68 + 0.3 * open_ + 0.06 * sun;
  col = mix(col, mix(col, u_c4, 0.3), (1.0 - sun) * w.y);
  return mix(col, u_c0, 0.28 * smoothstep(2.0, 4.6, s));
}
` }
