// Vortex Street: how water goes round a post in a stream, and the eddies it lets go behind it, from one
// side and then the other.
export default { kit: true, source: `
// How much of the stream goes by between here and the middle: along a line where this is the same, the water goes.
float vsFlow(vec2 p) {
  vec2 q = vec2(p.x - 152.0, 243.0 - p.y);
  const float A = 124.0;
  float f = q.y * (1.0 - A * A / max(dot(q, q), 900.0) * smoothstep(520.0, 40.0, q.x));
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float side = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
    vec2 e = q - vec2(196.0 + 104.0 * k, side * (34.0 + 5.0 * k));
    f += side * 27.0 * smoothstep(-1.0, 2.0, k) * log((dot(e, e) + 260.0) / 60000.0);
  }
  return f;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float f = vsFlow(p);
  float e = 0.6;
  float fast = length(vec2(vsFlow(p + vec2(e, 0.0)) - f, vsFlow(p + vec2(0.0, e)) - f)) / e;
  // Two dyes were let into it, one at each side of the post; the eddies wind them together.
  float side = smoothstep(-24.0, 24.0, 243.0 - p.y + 32.0 * cos(3.14159265 * (p.x - 348.0) / 104.0) * smoothstep(210.0, 400.0, p.x));
  vec3 dye = mix(u_c3, u_c2, side);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.0, 450.0, p.y));
  col = mix(col, mix(u_c5, u_c4, side), 0.4 * smoothstep(170.0, 30.0, abs(p.y - 243.0)) * smoothstep(120.0, 330.0, p.x));
  const float GAP = 9.6;
  float d = (fract(f / GAP) - 0.5) * GAP / max(fast, 0.12);
  // Heavier each fifth line, and lighter far out where nothing disturbs it.
  float fifth = mod(floor(f / GAP), 5.0) < 0.5 ? 1.0 : 0.0;
  float a = hair(d, 0.42 + 0.42 * fifth) * smoothstep(0.1, 0.4, fast) * (0.62 + 0.38 * fifth);
  pen(col, spark, dye, a * (0.62 + 0.38 * smoothstep(190.0, 40.0, abs(f))), 0.26, p.x);
  float post = length(p - vec2(152.0, 243.0)) - 124.0;
  col = mix(col, mix(u_c0, u_c1, 0.5), smoothstep(0.5, -0.5, post));
  spark *= smoothstep(-0.5, 0.5, post);
  pen(col, spark, u_c4, hair(post, 0.7), 0.1, p.x);
  return col;
}
` }
