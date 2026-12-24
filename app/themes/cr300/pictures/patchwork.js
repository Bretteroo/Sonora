// Patchwork: a quilt sewn from scraps in the colors of what plays, ginghams and dots and stripes
// and little flowers, with the wind getting under it where it hangs.
export default { fine: true, source: `
vec3 scrapInk(float k) { k = fract(k) * 5.0; return k < 1.0 ? u_c1 : k < 2.0 ? u_c2 : k < 3.0 ? u_c3 : k < 4.0 ? u_c4 : u_c0; }
// The print on one scrap: q in the screen's points across it.
vec3 scrap(vec2 q, vec2 id) {
  vec2 h = hash22(id + 3.0);
  vec2 m = hash22(id + 41.0);
  vec3 one = scrapInk(h.x);
  vec3 two = mix(u_c0, one, 0.18);
  if (distance(one, u_c0) < 0.05) { one = scrapInk(h.x + 0.4); two = u_c0; }
  float kind = m.x * 6.0;
  if (kind < 1.1) {
    // Gingham.
    vec2 c = step(0.5, fract(q / 13.0));
    return mix(two, one, 0.5 * (c.x + c.y));
  }
  if (kind < 2.2) {
    vec2 g = q / 12.0;
    g.x += 0.5 * mod(floor(g.y), 2.0);
    return mix(one, u_c0, smoothstep(0.27, 0.2, length(fract(g) - 0.5)));
  }
  if (kind < 3.1) {
    float s = fract((m.y < 0.5 ? q.x : q.y) / 9.0);
    return mix(two, one, smoothstep(0.1, 0.2, s) * smoothstep(0.72, 0.62, s));
  }
  if (kind < 4.3) {
    // Sprigs: five petals and a middle, scattered.
    vec2 g = q / 21.0;
    g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2 c = floor(g);
    vec2 f = turn(fract(g) - 0.5 - 0.16 * (hash22(c + id) - 0.5), 6.0 * hash2(c + 2.0 * id));
    float r = length(f);
    float a = atan(f.y, f.x);
    float petal = r - 0.17 - 0.09 * cos(5.0 * a);
    vec3 col = mix(two, one, 0.12);
    col = mix(col, one, smoothstep(0.04, -0.03, petal));
    col = mix(col, scrapInk(h.x + 0.35), smoothstep(0.08, 0.05, r));
    vec2 l = turn(f - vec2(0.27, 0.16), 0.7);
    return mix(col, mix(u_c4, u_c5, 0.2), smoothstep(0.03, -0.02, length(l * vec2(1.0, 2.2)) - 0.09));
  }
  if (kind < 5.0) {
    // Plaid.
    vec2 f = fract(q / 25.0);
    vec2 wide = smoothstep(0.0, 0.02, f - 0.1) * smoothstep(0.0, 0.02, 0.5 - f);
    vec2 thin = smoothstep(0.045, 0.02, abs(f - 0.75));
    vec3 col = mix(two, one, 0.36 * (wide.x + wide.y));
    return mix(col, scrapInk(h.x + 0.4), 0.42 * (thin.x + thin.y));
  }
  return mix(one, u_c0, 0.06);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // The wind under it: slow billows, and quicker ripples that run across.
  vec2 q = p + 0.4 * g_pan;
  vec2 w1 = vec2(0.0088, 0.0046);
  vec2 w2 = vec2(-0.0062, 0.0123);
  vec2 w3 = vec2(0.0211, 0.0077);
  float a1 = dot(q, w1) - t * 0.52;
  float a2 = dot(q, w2) + t * 0.37;
  float a3 = dot(q, w3) - t * 1.05 + 1.2 * sin(a1);
  vec2 slope = 21.0 * w1 * cos(a1) + 17.0 * w2 * cos(a2) + 4.2 * w3 * cos(a3);
  q += 26.0 * slope;
  const float SIDE = 78.0;
  vec2 g = q / SIDE;
  vec2 id = floor(g);
  vec2 f = fract(g);
  vec3 col;
  float seam = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * SIDE;
  float kind = hash2(id + 17.0);
  // Some squares are whole, some two triangles, and some four small squares.
  if (kind < 0.34) {
    float d = hash2(id + 23.0) < 0.5 ? f.x - f.y : f.x + f.y - 1.0;
    col = scrap(f * SIDE, id + (d > 0.0 ? 61.0 : 7.0));
    seam = min(seam, abs(d) * SIDE * 0.7071);
  } else if (kind < 0.6) {
    vec2 c = step(0.5, f);
    col = scrap(f * SIDE, id + (abs(c.x - c.y) < 0.5 ? 71.0 : 11.0));
    seam = min(seam, min(abs(f.x - 0.5), abs(f.y - 0.5)) * SIDE);
  } else col = scrap(f * SIDE, id);
  // The weave; the seams, sunk; and the quilting stitches, that go beside every seam.
  col *= 0.975 + 0.05 * noise(q * vec2(0.9, 0.35)) * noise(q * vec2(0.35, 0.9)) * 2.0;
  col *= 1.0 - 0.3 * smoothstep(3.6, 0.0, seam);
  col *= 1.0 + 0.05 * smoothstep(3.0, 14.0, seam);
  float run = (f.x > f.y == (f.x + f.y > 1.0)) ? q.y : q.x;
  float stitch = smoothstep(1.25, 0.5, abs(seam - 7.0)) * smoothstep(0.08, 0.16, abs(fract(run / 8.0) - 0.5)) * step(fract(run / 8.0), 0.66);
  col *= 1.0 - 0.09 * smoothstep(3.0, 0.5, abs(seam - 7.0));
  col = mix(col, vec3(1.0, 0.99, 0.96), 0.85 * stitch);
  // Lit from the upper left, each billow with its bright side and its dim one.
  float lit = dot(slope, vec2(-0.6, -0.8));
  col *= 1.0 + 0.95 * clamp(lit, -0.26, 0.1);
  col = mix(col, vec3(1.0), clamp(1.3 * lit, 0.0, 0.24));
  return mix(col, u_c0, 0.6 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
