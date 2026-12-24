// Versailles: an oak floor in the pattern of the palace, three hundred years of wax on it.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // Panels set on their corners; in each a frame, and a lattice of boards woven over and under.
  const float S = 188.0;
  vec2 q = turn(p - vec2(152.0, 243.0), 0.78539816);
  vec2 g = q / S + 0.5;
  vec2 i = floor(g);
  vec2 f = (fract(g) - 0.5) * S;
  float m = max(abs(f.x), abs(f.y));
  float id;
  vec2 along;
  float edge;
  if (m > S * 0.5 - 17.0) {
    float across = step(abs(f.x), abs(f.y));
    along = across > 0.5 ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    edge = min(S * 0.5 - m, m - S * 0.5 + 17.0);
    id = hash2(i * 3.0 + vec2(across, step(0.0, across > 0.5 ? f.y : f.x)));
    edge = min(edge, abs(abs(f.x) - abs(f.y)) * 0.7071);
  } else {
    // The lattice stands diagonally in its panel: strips at two pitches, squares let in between them.
    vec2 r = turn(f, 0.78539816);
    const float P = 36.0;
    vec2 c = r / P + 0.5;
    vec2 k = floor(c);
    vec2 u = (fract(c) - 0.5) * P;
    float sx = step(abs(u.x), 7.6);
    float sy = step(abs(u.y), 7.6);
    float over = mod(k.x + k.y, 2.0);
    float vertical = sx * (1.0 - sy * (1.0 - over));
    float level_ = sy * (1.0 - sx * over);
    if (vertical > 0.5) { along = vec2(0.7071, -0.7071); id = hash2(vec2(k.x, 3.0) + i * 7.0); edge = 7.6 - abs(u.x); if (sy > 0.5) edge = min(edge, 9.0); else edge = min(edge, over > 0.5 ? 9.0 : abs(u.y) - 7.6); }
    else if (level_ > 0.5) { along = vec2(0.7071, 0.7071); id = hash2(vec2(k.y, 8.0) + i * 7.0); edge = 7.6 - abs(u.y); if (sx < 0.5) edge = min(edge, over > 0.5 ? abs(u.x) - 7.6 : 9.0); }
    else { along = vec2(1.0, 0.0); id = hash2(floor(r / P) + i * 5.0 + 40.0); vec2 z = (fract(r / P) - 0.5) * P; edge = 10.4 - max(abs(z.x), abs(z.y)); }
    edge = min(edge, S * 0.5 - 17.0 - m);
  }
  float a = dot(f, along);
  float b = dot(f, vec2(-along.y, along.x));
  float grain = noise(vec2(a * 0.035 + 30.0 * id, b * 0.8 + 9.0 * id)) * 0.55 + noise(vec2(a * 0.09, b * 2.4) + 20.0 * id) * 0.45;
  float ray = smoothstep(0.7, 0.85, noise(vec2(a * 0.35, b * 0.16) + 30.0 * id));
  vec3 col = mix(u_c1, u_c2, 0.2 + 0.8 * id);
  col = mix(col, u_c3, 0.4 * smoothstep(0.55, 0.8, grain) + 0.13 * ray);
  col = mix(col, u_c0, 0.55 * smoothstep(0.42, 0.2, grain));
  // Each way of laying it takes the light from the window differently.
  col *= 0.78 + 0.42 * abs(dot(turn(along, -0.78539816), normalize(vec2(0.8, 0.6))));
  col *= 0.2 + 0.8 * smoothstep(0.2, 1.3, edge);
  float wax = exp(-pow((p.x * 0.75 + p.y - 260.0) / 130.0, 2.0));
  col *= 0.86 + 0.4 * wax;
  col += u_c5 * 0.006 * wax;
  return col;
}
` }
