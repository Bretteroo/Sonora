// Calacatta: white marble with gray in it, and gold in the gray, from the top of the mountain at Carrara.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = turn(p, -0.5) / 230.0;
  vec2 w = vec2(fbm(q * 1.1 + 2.0), fbm(q * 1.1 + 8.0)) - 0.5;
  float cloud = fbm(q * 1.5 + 1.8 * w);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.35, 0.75, cloud));
  float body = smoothstep(0.34, 0.7, fbm3(q * 1.1 + 25.0));
  float a = vein(vec2(q.x * 0.42, q.y * 1.05) + 0.75 * w + 1.4);
  float b = vein(vec2(q.x * 1.3, q.y * 1.9) + 1.0 * w + 13.0);
  float c = vein(q * 3.1 + 1.6 * w + 30.0);
  float wide = smoothstep(0.62, 1.0, a) * (0.3 + 0.7 * body);
  col = mix(col, u_c2, 0.5 * wide);
  col = mix(col, u_c4, 0.62 * smoothstep(0.7, 0.97, a) * smoothstep(0.42, 0.72, fbm3(q * 2.1 + 40.0)) * body);
  float line = smoothstep(0.95 - 0.03 * body, 0.995, a) * (0.4 + 0.6 * body) + 0.42 * smoothstep(0.94, 0.995, b) * body + 0.14 * smoothstep(0.93, 1.0, c) * body;
  line *= 0.55 + 0.6 * noise(p * 0.07);
  col = mix(col, u_c3, 0.8 * clamp(line, 0.0, 1.0));
  spark = -0.13 * vec3(1.0, 1.0, 0.98) * line;
  col += 0.03 * smoothstep(210.0, 0.0, abs(p.x * 0.8 + p.y - 250.0));
  return col;
}
` }
