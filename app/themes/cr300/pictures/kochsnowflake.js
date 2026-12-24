// Koch Snowflake: an edge that has no end around a shape that does. Large ones, tip to tip, leave room
// between them for small ones exactly.
export default { kit: true, source: `
// How far outside its edge a place is, for one that is made from a triangle a unit along each side.
float kcEdge(vec2 q) {
  q.x = abs(q.x);
  q.y -= 0.28867513;
  vec2 n = vec2(0.5, -0.8660254);
  q -= max(0.0, dot(q - vec2(0.5, 0.0), n)) * n * 2.0;
  float s = 1.0;
  n = vec2(0.8660254, -0.5);
  q.x += 0.5;
  for (int i = 0; i < 4; i++) {
    q *= 3.0;
    s *= 3.0;
    q.x = abs(q.x - 1.5) - 0.5;
    q -= min(0.0, dot(q, n)) * n * 2.0;
  }
  float d = length(q - vec2(clamp(q.x, -1.0, 1.0), 0.0));
  return (q.y > 0.0 ? d : -d) / s;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float D = 158.0;             // from the middle of one to the middle of the next
  const float S = D * 0.8660254;     // the side of the triangle it is made from
  vec2 q = turn(p - vec2(152.0, 243.0), 0.13);
  vec2 g = vec2(q.x / (0.8660254 * D), 0.0);
  // The nearest large one, and the nearest of the gaps between.
  float best = 9999.0;
  vec2 big = vec2(0.0);
  float c0 = floor(g.x + 0.5);
  for (int i = -1; i <= 1; i++) {
    float c = c0 + float(i);
    float o = 0.5 * mod(c, 2.0);
    vec2 m = vec2(c * 0.8660254 * D, (floor(q.y / D - o + 0.5) + o) * D);
    if (distance(q, m) < best) { best = distance(q, m); big = m; }
  }
  vec2 e = q - big;
  float d = kcEdge(e / S) * S;
  float a = floor(atan(e.y, e.x) / 1.0471976 + 0.5) * 1.0471976;
  vec2 gap = big + vec2(cos(a), sin(a)) * D / 1.7320508;
  vec2 f = turn(q - gap, 1.5707963);
  float s = kcEdge(f / (S / 1.7320508)) * S / 1.7320508;
  float in_ = smoothstep(0.7, -0.7, d);
  vec2 L = vec2(3.4, 5.6);
  float under = kcEdge((e - L) / S) * S;
  float hue = hash2(big / D * 3.0 + 7.0);
  vec3 one = mix(mix(u_c0, u_c1, 0.35), mix(u_c2, u_c3, step(0.5, hue)), 0.1 + 0.16 * fract(hue * 7.0));
  vec3 two = mix(u_c2, u_c3, 0.5 + 0.5 * sin(gap.x * 0.013 + gap.y * 0.008));
  vec3 col = mix(two, u_c1, 0.32 + 0.3 * smoothstep(0.0, -26.0, s));
  col *= 1.0 - 0.16 * smoothstep(5.0, -4.0, under);
  // Inside each, the same edge again and again, to nothing.
  for (int i = 1; i < 6; i++) {
    float k = pow(0.62, float(i));
    float r = kcEdge(turn(e, 0.5235988 * float(i)) / (S * k)) * S * k;
    one = mix(one, mix(u_c4, u_c3, step(0.5, hue)), (mod(float(i), 2.0) < 0.5 ? 0.0 : 0.2) * smoothstep(0.6, -0.6, r));
    one = mix(one, i == 1 ? u_c4 : u_c2, 0.62 * hair(r, 0.3));
    float r2 = kcEdge(turn(f, 0.5235988 * float(i)) / (S * k / 1.7320508)) * S * k / 1.7320508;
    if (i < 4) col = mix(col, u_c5, 0.75 * hair(r2, 0.35));
  }
  col = mix(col, one, in_);
  col = mix(col, u_c5, 0.8 * smoothstep(1.5, 0.3, abs(d + 0.9)));
  return col;
}
` }
