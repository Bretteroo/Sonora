// Bauhaus: circles, halves, quarters, and bars on a square grid, in the colors of what plays, each
// tile giving itself a quarter turn now and then so that the whole is never the same twice.
export default { fine: true, source: `
vec3 bauInk(float k) { return k < 0.24 ? u_c1 : k < 0.48 ? u_c2 : k < 0.72 ? u_c3 : k < 0.86 ? u_c5 : u_c0; }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float TILE = 90.0;
  vec2 q = (p + 0.35 * g_pan + vec2(40.0, 0.0)) / TILE;
  vec2 g = floor(q);
  vec2 f = fract(q) - 0.5;
  vec2 h = hash22(g + floor(u_seed));
  vec2 k = hash22(g + 31.0);
  // Its turns: one every dozen seconds or so, taken quickly, with a little overshoot, and at rest between.
  float when = t / (9.0 + 9.0 * h.y) + 7.0 * h.x;
  float n = floor(when);
  float s = clamp(fract(when) * (9.0 + 9.0 * h.y) / 1.1, 0.0, 1.0);
  float ease_ = 1.0 - pow(1.0 - s, 3.0) * cos(s * 5.5);
  float quarter = n + ease_ - 1.0;
  float lift = sin(3.14159265 * s) * step(s, 0.999);
  // A tile in its turn is a little smaller, or its corners would run into the next.
  vec2 u = turn(f, -1.5707963 * quarter) / (1.0 - 0.16 * lift);
  float px = 0.9 / TILE;
  vec3 paper = mix(u_c0, u_c4, step(0.62, k.x) * 0.9);
  vec3 one = bauInk(hash2(g + 5.0));
  vec3 two = bauInk(hash2(g + 9.0));
  if (distance(one, two) < 0.05) two = u_c0;
  vec3 look = paper;
  float kind = h.x * 8.0;
  if (kind < 1.6) {
    // A quarter of a circle, and one inside it.
    float r = length(u - vec2(-0.5, 0.5));
    look = mix(paper, one, smoothstep(px, -px, r - 1.0));
    look = mix(look, two, smoothstep(px, -px, r - 0.5));
  } else if (kind < 2.8) {
    // Two halves, back to back.
    float r = length(vec2(u.x, abs(u.y) - 0.5));
    look = mix(paper, u.y > 0.0 ? one : two, smoothstep(px, -px, r - 0.5));
  } else if (kind < 3.9) {
    float r = length(u);
    look = mix(paper, one, smoothstep(px, -px, r - 0.42));
    look = mix(look, two, smoothstep(px, -px, max(r - 0.42, u.x)));
  } else if (kind < 5.0) {
    // Four bars.
    float bar = abs(fract(u.x * 4.0) - 0.5) - 0.25;
    look = mix(paper, one, smoothstep(4.0 * px, -4.0 * px, bar));
  } else if (kind < 6.1) {
    look = mix(one, two, smoothstep(px, -px, (u.x + u.y) * 0.7071));
  } else if (kind < 7.1) {
    // A leaf: where two quarters cross.
    float r = max(length(u - vec2(-0.5, 0.5)), length(u - vec2(0.5, -0.5))) - 1.0;
    look = mix(one, two, smoothstep(px, -px, r));
  } else {
    float r = length(u);
    look = mix(paper, one, smoothstep(px, -px, abs(r - 0.31) - 0.1));
    look = mix(look, two, smoothstep(px, -px, r - 0.1));
  }
  // The edge of the tile, seen only as it turns: the board under it, in its shade.
  float edge = max(abs(u.x), abs(u.y)) - 0.5;
  float on = smoothstep(px, -px, edge);
  vec3 board = u_c4 * (0.9 - 0.14 * lift);
  vec3 col = mix(board, look, on);
  // Printed on a paper with some tooth, the ink a little uneven.
  col *= 0.985 + 0.03 * noise(p * 0.7);
  col = mix(col, vec3(1.0), 0.05 * lift * on);
  // It fades toward the song's words, where there is no list.
  return mix(col, u_c0, 0.62 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
