// Graphite: a sheet of paper gone over with a soft pencil, edge to edge, until it shone.
export default { kit: true, source: `
float grStroke(vec2 p, float a, float seed) {
  vec2 q = turn(p, a);
  q.y += 5.0 * noise(vec2(q.x * 0.008, q.y * 0.03 + seed));
  float n = noise(vec2(q.x * 0.013 + seed, q.y * 0.62));
  return 0.62 * n + 0.38 * noise(vec2(q.x * 0.05 + seed, q.y * 1.5));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float a = grStroke(p, 0.72, 3.0);
  float b = grStroke(p, 0.52, 17.0);
  float c = grStroke(p, 1.05, 31.0);
  float press = fbm3(p * 0.0052 + 3.0);
  float lead = 0.45 * a + 0.35 * b + 0.2 * mix(a, c, smoothstep(0.4, 0.7, press));
  float tooth = noise(p * 0.62) * 0.5 + noise(p * 1.3) * 0.5;
  // Burnished, it goes from black to silver as the light comes round.
  float sheen = exp(-pow((p.x * 0.62 + p.y - 250.0) / 170.0, 2.0));
  vec3 col = mix(u_c0, u_c1, smoothstep(0.25, 0.7, lead));
  col = mix(col, u_c2, smoothstep(0.35, 0.85, lead) * (0.35 + 0.8 * sheen));
  col = mix(col, u_c3, 0.34 * sheen * smoothstep(0.55, 0.85, lead));
  // Where the paper's tooth has kept it off.
  col = mix(col, u_c3 * 0.8, 0.25 * smoothstep(0.76, 0.9, tooth) * (1.0 - 0.6 * press));
  col *= 0.86 + 0.24 * tooth;
  return col;
}
` }
