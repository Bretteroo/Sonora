// Damask: silk for the walls of a room with a piano in it, wine on wine.
export default { kit: true, source: `
// Half of one figure, the other half its reflection: a pomegranate in a nest of leaves, on a stem.
float daFig(vec2 q) {
  q.x = abs(q.x);
  float d = length(q * vec2(1.0, 0.8) - vec2(0.0, 2.0)) - 13.0;
  d = max(d, -(length(q * vec2(1.0, 0.8) - vec2(0.0, 2.0)) - 9.6));
  vec2 s = mod(q + vec2(0.0, 1.5), vec2(6.0, 6.0)) - 3.0;
  d = min(d, max(length(s) - 1.7, length(q * vec2(1.0, 0.8) - vec2(0.0, 2.0)) - 8.4));
  d = min(d, leaf(q, vec2(0.0, -14.0), vec2(0.0, -39.0), 4.6));
  d = min(d, leaf(q, vec2(3.0, -14.0), vec2(16.0, -34.0), 4.2));
  d = min(d, leaf(q, vec2(9.0, -10.0), vec2(31.0, -20.0), 4.6));
  d = min(d, leaf(q, vec2(14.0, 0.0), vec2(40.0, -4.0), 5.4));
  d = min(d, leaf(q, vec2(11.0, 12.0), vec2(38.0, 20.0), 6.0));
  d = min(d, leaf(q, vec2(6.0, 18.0), vec2(24.0, 40.0), 5.4));
  d = min(d, leaf(q, vec2(0.0, 20.0), vec2(0.0, 47.0), 4.4));
  // Scrolls that close the nest, above and below.
  vec2 e = q - vec2(24.0, 44.0);
  d = min(d, max(abs(length(e) - 9.0) - 1.7, -(e.x + e.y * 0.6 + 6.0)));
  d = min(d, length(e - vec2(-4.6, 2.0)) - 2.9);
  e = q - vec2(20.0, -46.0);
  d = min(d, max(abs(length(e) - 8.0) - 1.6, -(e.x - e.y * 0.6 + 5.0)));
  d = min(d, length(e - vec2(-4.0, -2.0)) - 2.6);
  return d;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 size = vec2(104.0, 150.0);
  vec2 g = (p + vec2(4.0, 32.0)) / size;
  g.y += 0.5 * mod(floor(g.x), 2.0);
  vec2 q = (fract(g) - 0.5) * size * vec2(1.0, 1.0);
  float d = daFig(q * 0.98);
  float on = step(d, 0.0);
  // The figure is only the other face of the same silk: its threads run across, the ground's down.
  float a = noise(vec2(p.x * 2.1, p.y * 0.09));
  float b = noise(vec2(p.x * 0.09, p.y * 2.1));
  float slub = noise(vec2(p.x * 0.012, p.y * 0.8)) * noise(vec2(p.x * 0.03 + 4.0, p.y * 0.35));
  float light = 0.8 + 0.55 * smoothstep(620.0, 40.0, length(p - vec2(170.0, 60.0)));
  vec3 col = mix(u_c1 * (0.7 + 0.5 * a), mix(u_c2, u_c3, 0.3 * b) * (0.62 + 0.6 * b), on);
  col *= (0.84 + 0.7 * slub) * light;
  col *= 1.0 - 0.36 * smoothstep(1.6, 0.0, abs(d + 0.4));
  return col;
}
` }
