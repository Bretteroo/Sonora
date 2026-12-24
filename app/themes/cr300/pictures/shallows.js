// Shallows: warm water over white sand, clear enough to read the light on the bottom.
export default { kit: true, source: `
float shNet(vec2 q) {
  // The bright lines are where the light bent by the ripples piles up: the borders of soft cells, twice over.
  q += 0.34 * vec2(sin(q.y * 1.7 + 1.0) + 0.5 * sin(q.y * 3.9), sin(q.x * 1.9 + 2.0) + 0.5 * sin(q.x * 4.3));
  vec4 a = cells(q, 0.95);
  vec4 b = cells(q * 1.8 + 5.0, 0.95);
  float la = exp(-(a.y - a.x) * 11.0);
  float lb = exp(-(b.y - b.x) * 9.0);
  return la + 0.45 * lb + 0.6 * la * lb;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float deep = smoothstep(-0.1, 1.0, 0.5 * p.x / 800.0 + 0.55 * (1.0 - p.y / 450.0) + 0.42 * (fbm3(p * 0.0046 + 2.0) - 0.4));
  vec3 col = mix(u_c0, u_c1, smoothstep(0.0, 0.3, deep));
  col = mix(col, u_c2, smoothstep(0.2, 0.62, deep));
  col = mix(col, u_c3, 0.75 * smoothstep(0.58, 1.0, deep));
  // Ribs in the sand.
  float rib = sin((p.y * 0.86 + p.x * 0.3 + 26.0 * fbm3(p * 0.011 + 6.0)) * 0.3);
  col *= 1.0 + 0.026 * rib * (1.0 - 0.6 * deep);
  float net = shNet(p / 62.0);
  float shade = shNet((p + vec2(7.0, 9.0)) / 62.0);
  col = mix(col, u_c3, 0.13 * smoothstep(0.35, 0.0, net) * (0.4 + 0.6 * deep));
  col = mix(col, u_c4, clamp(0.62 * net, 0.0, 0.92));
  col *= 1.0 - 0.03 * shade;
  // A stone here and there, with the light going over it as well.
  vec4 c = cells(p / 92.0 + 3.0, 1.0);
  float R = 0.045 + 0.05 * hash2(c.zw + 4.0);
  float there = step(0.72, hash2(c.zw + 8.0));
  float stone = there * smoothstep(R, R - 0.012, c.x);
  vec3 rock = mix(vec3(0.74, 0.78, 0.76), vec3(0.94, 0.86, 0.78), hash2(c.zw + 15.0));
  col *= 1.0 - 0.09 * there * smoothstep(R + 0.05, R - 0.02, length(p / 92.0 + 3.0 - vec2(0.03, 0.045) - c.zw - 0.5 - hash22(c.zw) + 0.5));
  col = mix(col, mix(rock, u_c2, 0.3) + 0.14 * net, stone * 0.9);
  return col;
}
` }
