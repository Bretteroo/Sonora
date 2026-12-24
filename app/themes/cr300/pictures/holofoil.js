// Holo Foil: a sheet of silver foil, crumpled and spread out again, ruled finer than can be seen so
// that every face of it breaks the light into colors, and they run across it as it is tipped.
export default { fine: true, source: `
// One crumpling of the sheet: folded along three sets of lines into triangles, each corner pushed up
// or down. How the triangle here leans (x, y), and how far off its nearest crease is (z).
vec3 crumple(vec2 q, float seed) {
  vec2 s = q + (q.x + q.y) * 0.36602540;
  vec2 g = floor(s);
  vec2 f = fract(s);
  float low = step(f.x, f.y);
  vec2 mid = vec2(1.0 - low, low);
  float h0 = hash2(g + seed);
  float h1 = hash2(g + mid + seed);
  float h2 = hash2(g + 1.0 + seed);
  // The heights at its three corners give the slope along each of the two ways across the sheet.
  float hx = low > 0.5 ? h2 - h1 : h1 - h0;
  float hy = low > 0.5 ? h1 - h0 : h2 - h1;
  float edge = min(min(low > 0.5 ? f.x : 1.0 - f.x, low > 0.5 ? 1.0 - f.y : f.y), abs(f.x - f.y));
  return vec3(hx * 1.36602540 + hy * 0.36602540, hy * 1.36602540 + hx * 0.36602540, edge);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.4 * g_pan;
  // Crumpled three times over, each time another way and finer.
  vec3 a = crumple(turn(q, 0.41) / 205.0 + own(1.0), 1.0);
  vec3 b = crumple(turn(q, 1.37) / 118.0 + own(2.0), 5.0);
  vec3 c_ = crumple(turn(q, 2.3) / 61.0 + own(3.0), 9.0);
  vec2 n = turn(a.xy, -0.41) * 0.62 + turn(b.xy, -1.37) * 0.42 + turn(c_.xy, -2.3) * 0.17;
  // The sheet is tipped one way and the other, and flexed, so that a swell runs through it from side to side.
  vec2 tip = vec2(0.62 * sin(t * 0.61), 0.52 * sin(t * 0.47 + 1.0));
  float bend = 0.0062 * p.x + 0.0041 * p.y - 1.25 * t;
  tip += 0.17 * vec2(sin(bend), cos(0.8 * bend + 0.006 * p.y));
  vec2 lean = n + tip;
  // Its rulings part the light by the angle it comes at: over one face the color hardly moves, and at
  // a crease it jumps.
  float k = 0.92 * lean.x + 0.66 * lean.y + (p.x * 0.8 + p.y * 1.1) / 900.0;
  vec3 c = 0.5 + 0.5 * cos(TAU * (k + vec3(0.0, 0.33, 0.67)));
  float lit = clamp(0.5 + 0.62 * dot(n + 0.5 * tip, vec2(-0.6, -0.78)), 0.0, 1.0);
  // Some faces are colored and some only silver, and that changes too as it is tipped.
  float vivid = smoothstep(-0.5, 0.6, sin(5.0 * lean.x - 4.0 * lean.y + 0.6));
  vec3 silver = mix(u_c1, u_c0, smoothstep(0.05, 0.85, lit));
  vec3 col = silver * mix(vec3(1.0), 0.42 + 0.86 * c, 0.28 + 0.6 * vivid);
  // The brush of the foil's rolling, and each crease with a bright lip.
  col *= 0.985 + 0.03 * noise(turn(q, 0.41) * vec2(0.03, 0.9));
  float lip = smoothstep(0.013, 0.003, a.z) + 0.75 * smoothstep(0.018, 0.005, b.z) + 0.4 * smoothstep(0.026, 0.008, c_.z);
  col = mix(col, u_c2, 0.6 * min(lip, 1.0) * lit);
  col = mix(col, u_c1 * 0.8, 0.35 * min(lip, 1.0) * (1.0 - lit));
  // A face that stands straight to the lamp flares white.
  float glare = pow(max(1.0 - 1.5 * length(lean - vec2(0.36, 0.3)), 0.0), 2.0);
  spark = vec3(0.55) * glare;
  return col;
}
` }
