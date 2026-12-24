// Monstera: a hothouse after dark, leaf over leaf over leaf, and one lamp.
export default { kit: true, source: `
// One leaf, its stalk at nothing and its tip a unit down from there: less than nothing inside it. v: along one of its veins.
float moLeaf(vec2 q, out float v) {
  float x = abs(q.x);
  float y = q.y;
  float wide = y < 0.26 ? 0.56 * sqrt(max(1.0 - pow((0.26 - y) / 0.5, 2.0), 0.0)) : 0.56 * pow(max(1.0 - pow((y - 0.26) / 0.76, 1.75), 0.0), 0.86);
  float d = (x - wide) * 0.8;
  d = max(d, -(x - 0.05 + 0.5 * (y + 0.02)) * 0.8 * step(y, 0.0));
  // Its veins go out from the rib and bend toward the tip; between them it is cut, from the edge nearly to the rib.
  v = (y - 0.62 * x + 0.36 * x * x) * 6.4 + 0.5 + (q.x > 0.0 ? 0.0 : 0.42);
  float into = x / max(wide, 0.01);
  float slit = 0.5 - abs(fract(v) - 0.5);
  float gap = 0.02 + 0.2 * smoothstep(0.34, 1.05, into);
  float even = hash1(floor(v + 0.5) + 3.0 * step(0.0, q.x));
  d = max(d, (gap * (0.7 + 0.6 * even) - slit) / 6.4 * step(0.32 + 0.16 * even, into) * step(-0.06, y) * step(y, 0.86));
  float hole = length(vec2(slit * 0.36, x - 0.12 - 0.05 * even)) - 0.021;
  return max(d, -hole);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = u_c0;
  for (int i = 0; i < 15; i++) {
    float f = float(i);
    vec2 h = hash22(vec2(f + 1.0, 4.0));
    vec2 k = hash22(vec2(f + 1.0, 19.0));
    vec2 c = vec2(mod(f * 2.0, 5.0) * 186.0 - 10.0 + 90.0 * (h.x - 0.5), floor(f / 5.0) * 160.0 + 60.0 + 100.0 * (h.y - 0.5));
    float size = 168.0 + 66.0 * k.x;
    float a = 2.4 * (k.y - 0.5) + (c.x < 400.0 ? -0.5 : 0.5);
    vec2 q = turn(p - c, a) / size;
    if (length(q) > 1.3) continue;
    float v;
    float shade = moLeaf(turn(p - c - vec2(9.0, 13.0), a) / size + vec2(0.0, 0.4), v) * size;
    col *= 1.0 - 0.62 * smoothstep(9.0, -6.0, shade);
    q.y += 0.4;
    float d = moLeaf(q, v) * size;
    if (d < 1.0) {
      float rib = smoothstep(1.3, 0.4, abs(q.x) * size) + 0.8 * smoothstep(0.9, 0.3, abs(fract(v) - 0.5) / 6.4 * size);
      float near = f / 14.0;
      float light = 0.32 + 0.55 * near + (q.x > 0.0 ? -0.16 : 0.12) + 0.3 * (fract(v) - 0.5) + 0.24 * abs(q.x);
      vec3 green = mix(u_c1, u_c2, clamp(light, 0.0, 1.0));
      green = mix(green, u_c3, 0.55 * smoothstep(0.7, 1.25, light));
      green = mix(green, u_c4 * 0.6, 0.55 * clamp(rib, 0.0, 1.0));
      green *= 0.5 + 0.75 * smoothstep(640.0, 60.0, length(p - vec2(190.0, 90.0)));
      col = mix(col, green, smoothstep(0.7, -0.7, d));
      spark = mix(spark, u_c5 * 0.05 * smoothstep(1.2, 0.2, abs(d + 0.8)) * near, smoothstep(0.7, -0.7, d));
    }
  }
  return col;
}
` }
