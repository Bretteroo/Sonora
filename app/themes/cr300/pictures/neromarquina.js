// Nero Marquina: black marble from the Basque hills, with its white veins.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  vec2 q = turn(p, -0.62) / 190.0;
  vec2 w = vec2(fbm(q * 1.4 + 1.0), fbm(q * 1.4 + 6.0)) - 0.5;
  float cloud = fbm(q * 2.0 + 2.2 * w);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.3, 0.7, cloud));
  col = mix(col, u_c2, 0.55 * smoothstep(0.58, 0.85, fbm3(q * 5.0 + 3.0 * w)));
  // One family of veins, long and nearly straight, and the fine ones that run between them.
  float a = vein(vec2(q.x * 0.5, q.y * 1.15) + 0.7 * w + 0.6);
  float b = vein(vec2(q.x * 1.5, q.y * 1.9) + 0.9 * w + 14.0);
  float c = vein(q * 3.4 + 1.2 * w + 31.0);
  float body = smoothstep(0.32, 0.72, fbm3(q * 1.2 + 21.0));
  float line = smoothstep(0.978 - 0.035 * body * body, 0.994, a) * (0.3 + 0.7 * body) + 0.4 * smoothstep(0.965, 0.995, b) * smoothstep(0.3, 0.8, body) + 0.13 * smoothstep(0.95, 0.99, c) * body;
  float halo = smoothstep(0.8, 1.0, a) * body;
  col += u_c4 * 0.4 * halo;
  // White that has broken up as it cooled.
  line *= 0.5 + 0.7 * smoothstep(0.25, 0.7, noise(p * 0.09));
  spark = u_c3 * 0.62 * line;
  // Polished.
  col += 0.012 * smoothstep(260.0, 0.0, abs(p.x * 0.8 + p.y - 260.0));
  return col;
}
` }
