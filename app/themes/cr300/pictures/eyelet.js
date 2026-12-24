// Eyelet: white cotton, cut into flowers and sewn round every hole, with the sky behind it.
export default { kit: true, source: `
float eyHoles(vec2 q) {
  // Six petals about a round one, two leaves, and a scatter of small ones.
  float l = length(q);
  float a = atan(q.y, q.x);
  float d = l - 3.4;
  float k = floor(a / TAU * 6.0 + 0.5) / 6.0 * TAU;
  vec2 e = turn(q, -k);
  d = min(d, length((e - vec2(12.6, 0.0)) * vec2(0.62, 1.0)) - 3.5);
  float m = floor(a / TAU * 6.0) / 6.0 * TAU + TAU / 12.0;
  vec2 z = turn(q, -m);
  d = min(d, length(z - vec2(25.0, 0.0)) - 1.7);
  return d;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 size = vec2(92.0, 80.0);
  vec2 g = (p + vec2(30.0, 38.0)) / size;
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 f = (fract(g) - 0.5) * size;
  float d = eyHoles(f);
  float d2 = eyHoles(f - vec2(1.8, 2.6));
  float thread = 0.5 + 0.25 * sin(p.x * 2.8) + 0.25 * sin(p.y * 2.8);
  float fold = fbm3(p * vec2(0.005, 0.0036) + 4.0);
  vec3 col = mix(u_c1, u_c0, 0.45 + 0.35 * thread);
  col = mix(col, u_c2, 0.42 * smoothstep(0.62, 0.35, fold));
  // The stitching stands up round the edge, in short strokes out from it.
  float ring_ = smoothstep(3.6, 3.0, d) * step(0.0, d);
  float stroke = 0.5 + 0.5 * sin(noise(f * 1.9) * 9.0 + (f.x * 1.3 + f.y * 1.7) * 1.4);
  col = mix(col, mix(u_c2, u_c0, 0.45 + 0.55 * stroke), 0.8 * ring_);
  col = mix(col, u_c3, 0.3 * smoothstep(1.4, 0.0, abs(d - 3.9)));
  // What is behind: sky, and the cloth's own shadow on it.
  vec3 sky = mix(u_c4, u_c0, 0.25 + 0.5 * fbm3(p * 0.006 + 9.0));
  sky *= 1.0 - 0.14 * smoothstep(-1.0, 1.0, d2);
  col = mix(col, sky, smoothstep(0.4, -0.4, d));
  spark = -vec3(0.05, 0.045, 0.03) * smoothstep(1.0, 0.0, abs(d + 0.3)) * smoothstep(-1.0, 1.0, d2);
  // Vines of white thread, from one flower to the next.
  float v = abs(p.y + 38.0 - (floor(g.y) + 1.0) * size.y - 5.0 * sin(p.x * TAU / 46.0));
  col = mix(col, u_c5, 0.8 * smoothstep(1.8, 1.0, v));
  col = mix(col, u_c2, 0.6 * smoothstep(1.0, 0.0, abs(v - 2.2)));
  return col;
}
` }
