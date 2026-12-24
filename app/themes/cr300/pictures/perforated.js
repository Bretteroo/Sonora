// Perforated: the steel grille of an old radio, with its valves warm behind it.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float S = 15.0;
  vec4 h = hexes(p / S);
  float l = length(h.xy) * S;
  float brush = noise(vec2(p.x * 0.016, p.y * 2.3)) * 0.6 + noise(vec2(p.x * 0.05, p.y * 4.1)) * 0.4;
  float sweep = smoothstep(620.0, 40.0, length(p - vec2(170.0, 40.0)));
  vec3 col = mix(u_c1, u_c2, 0.15 + 0.6 * brush * (0.5 + 0.9 * sweep));
  // Each hole: a lit lip below, a dark one above, and the glow of what is inside.
  float R = 4.5;
  vec2 lean = h.xy * S / max(l, 0.01);
  float lip = smoothstep(1.4, 0.2, abs(l - R - 0.3));
  col = mix(col, u_c2 * (1.0 + 0.9 * dot(lean, vec2(0.5, 0.8))), 0.8 * lip);
  float hole = step(l, R);
  float glow = 0.0;
  vec3 warm = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    vec2 c = vec2(96.0 + 196.0 * f, 300.0 - 40.0 * mod(f, 2.0));
    vec2 e = (p - c) / vec2(74.0, 150.0);
    float g = exp(-dot(e, e) * 1.5);
    float core = exp(-pow((p.x - c.x) / 11.0, 2.0)) * smoothstep(120.0, 60.0, abs(p.y - c.y));
    warm += mix(u_c4, u_c3, g) * (0.5 * g + 1.1 * core);
  }
  vec3 inside = u_c0 * 0.3 + warm * 0.13;
  // Seen from a little above, the thickness of the sheet hides the top of each hole.
  float seen = smoothstep(-0.6, 0.8, R - length(h.xy * S - vec2(0.0, 1.5)));
  col = mix(col, inside * seen, hole);
  spark = warm * 0.12 * hole * seen;
  col += warm * 0.008 * (1.0 - hole);
  return col;
}
` }
