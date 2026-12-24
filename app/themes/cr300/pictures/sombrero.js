// Sombrero: the sine of a distance divided by the distance: the first thing everyone draws who has
// something new to draw with.
export default { kit: true, source: `
float smHigh(vec2 v) { float r = length(v) + 0.0001; return 4.4 * sin(r * 1.16) / (r * 1.16); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float S = 34.0;
  vec2 q = vec2(p.x - 452.0, 262.0 - p.y) / S;
  float a = 0.62;           // how far up we stand, and to which side
  float b = 0.56;
  vec3 R = vec3(cos(b), 0.0, sin(b));
  vec3 F = vec3(-sin(b) * cos(a), -sin(a), cos(b) * cos(a));
  vec3 U = vec3(-sin(b) * sin(a), cos(a), cos(b) * sin(a));
  vec3 o = q.x * R + q.y * U;
  float s = (4.6 - o.y) / F.y;
  vec3 v = o + s * F;
  float gap = 0.0;
  for (int i = 0; i < 110; i++) {
    v = o + s * F;
    gap = v.y - smHigh(v.xz);
    if (gap < 0.002) break;
    s += 0.42 * gap + 0.002;
  }
  float e = 0.02;
  float h = smHigh(v.xz);
  vec3 n = normalize(vec3(h - smHigh(v.xz + vec2(e, 0.0)), e, h - smHigh(v.xz + vec2(0.0, e))));
  float k = h / 4.4;
  vec3 hue = k < 0.0 ? mix(u_c2, u_c1, smoothstep(0.0, -0.2, k)) : k < 0.3 ? mix(u_c2, u_c3, smoothstep(0.0, 0.3, k)) : mix(u_c3, u_c4, smoothstep(0.3, 1.0, k));
  float light = dot(n, normalize(vec3(-0.6, 0.72, -0.35)));
  vec3 col = mix(hue, u_c0, 0.34);
  col = mix(col, u_c5, 0.55 * smoothstep(0.62, 1.0, light));
  col *= 0.9 + 0.12 * smoothstep(0.1, 0.75, light);
  // Its net: how fast each way across the floor goes by on the screen, so that every line is as fine.
  float to = 1.0 / dot(n, F);
  vec2 du = vec2(R.x - F.x * dot(n, R) * to, U.x - F.x * dot(n, U) * to);
  vec2 dw = vec2(R.z - F.z * dot(n, R) * to, U.z - F.z * dot(n, U) * to);
  float x = (fract(v.x / 0.62 + 0.5) - 0.5) * 0.62 * S / max(length(du), 0.2);
  float z = (fract(v.z / 0.62 + 0.5) - 0.5) * 0.62 * S / max(length(dw), 0.2);
  float line = max(hair(x, 0.4), hair(z, 0.4));
  float far = smoothstep(9.0, 21.0, length(v.xz));
  col = mix(col, u_c0, 0.55 * far);
  pen(col, spark, hue * hue, 0.62 * line * (1.0 - 0.5 * far), 0.14, p.x);
  return col;
}
` }
