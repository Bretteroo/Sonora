// Sky Lanterns: paper lanterns let go from the shore of a lake at night, going up by the hundred
// on the warm air of their own flames, and as many again in the water under them.
export default { fine: true, source: `
// A lantern: a paper bag wider at its crown than at its mouth, brightest low down where the flame is.
vec4 lantern(vec2 d, float R, float flick) {
  vec2 q = d / R;
  if (abs(q.x) > 3.2 || abs(q.y) > 3.4) return vec4(0.0);
  float wide = 0.68 - 0.13 * q.y - 0.16 * smoothstep(0.45, 1.0, -q.y);
  float px = 0.9 / R;
  float side = abs(q.x) - wide;
  float bag = smoothstep(px, -px, max(side, max(-1.02 - q.y + 0.22 * q.x * q.x, q.y - 0.92 - 0.05 * cos(q.x * 2.2))));
  float low = smoothstep(-1.0, 0.9, q.y);
  float round_ = sqrt(max(1.0 - q.x * q.x / (wide * wide), 0.0));
  // Folds in the paper, and the frame that holds its mouth open.
  float fold = 0.93 + 0.07 * cos(q.x / wide * 7.0);
  float lit = (0.24 + 0.85 * low * low + 0.55 * exp(-dot(q - vec2(0.0, 0.62), q - vec2(0.0, 0.62)) * 4.5)) * (0.55 + 0.45 * round_) * fold * flick;
  vec3 paper = mix(u_c4, mix(u_c2, u_c3, smoothstep(0.35, 1.25, lit)), smoothstep(0.05, 0.6, lit));
  // (It is gone by the time it comes to the sides of the box above.)
  float glow = max(exp(-length(q * vec2(1.0, 0.86)) * 1.55) - 0.0108, 0.0) * flick;
  return vec4(paper * lit * bag + u_c2 * 0.3 * glow * (1.0 - bag), bag * smoothstep(0.7, 1.4, lit));
}
// Lanterns far off, in squares of the sky: one in each at most, anywhere in it. They go up in crowds, with
// empty sky between.
vec3 far_(vec2 p, float size, float seed, float t, float rise, float many) {
  vec2 g = (p + vec2(5.0 * sin(t * 0.07 + p.y * 0.01 + seed), t * rise)) / size;
  vec3 col = vec3(0.0);
  for (int n = 0; n < 4; n++) {
    float f = float(n);
    vec2 cell = floor(g - 0.5) + vec2(mod(f, 2.0), floor(f * 0.5));
    vec2 h = hash22(cell + seed + floor(u_seed));
    if (h.x < 1.0 - many * smoothstep(0.25, 0.7, noise(cell * 0.15 + seed + own(3.0)))) continue;
    vec2 d = (g - cell - hash22(cell + seed + 9.0)) * size;
    float off = dot(d, d);
    float r = size * (0.032 + 0.05 * h.y * h.y);
    float body = smoothstep(r, 0.35 * r, length(d * vec2(1.25, 0.9)));
    // (Its glow is gone by the time it comes to a square that doesn't look for it.)
    float ends = max(1.0 - 4.0 * off / (size * size), 0.0);
    float glow = exp(-sqrt(off) / (1.9 * r)) * ends * ends;
    col += (0.5 + 0.5 * h.y) * (u_c3 * 0.55 * body + u_c2 * 0.24 * glow);
  }
  return col;
}
vec3 sky(vec2 p, float t, inout vec3 spark) {
  vec3 col = mix(u_c0, u_c1, smoothstep(40.0, 390.0, p.y));
  col += u_c4 * 0.5 * exp(-(392.0 - p.y) / 46.0) * step(p.y, 392.0);
  vec3 many = 0.45 * far_(p + 0.1 * g_pan, 18.0, 3.0, t, 1.8, 0.5) * smoothstep(40.0, 330.0, p.y) + 0.75 * far_(p + 0.2 * g_pan, 34.0, 40.0, t, 3.2, 0.42);
  col += many;
  spark += 0.3 * many;
  for (int i = 0; i < 11; i++) {
    float f = float(i);
    vec2 h = hash22(vec2(f, 11.0 + floor(u_seed)));
    float near = f / 10.0;
    float R = 9.0 + 30.0 * near * near;
    float span = 520.0 + 5.0 * R;
    float up = mod(t * (4.0 + 8.5 * near) + h.y * span, span);
    vec2 at = vec2(mod(0.618 * f + 0.21, 1.0) * 760.0 + 20.0 + (8.0 + 14.0 * near) * sin(t * 0.11 + 6.0 * h.x), 400.0 + 2.0 * R - up) + (0.15 + 0.6 * near) * g_pan;
    float flick = 0.86 + 0.14 * noise(vec2(t * 4.0, 9.0 * f)) + 0.35 * u_move.w;
    vec4 l = lantern(turn(p - at, 0.1 * sin(t * 0.4 + 7.0 * h.y)), R, flick);
    col += l.rgb * (0.5 + 0.5 * near) * 0.62;
    spark += u_c3 * 0.34 * l.a * (0.5 + 0.5 * near);
  }
  return col;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float SHORE = 392.0;
  float deep = p.y - SHORE;
  if (deep > 0.0) {
    // The lake: all of it over again, broken by the ripples.
    vec2 q = vec2(p.x + (1.2 + 0.2 * deep) * 5.0 * (noise(vec2(p.x * 0.028, deep * 0.8 - t * 0.9)) - 0.5), SHORE - deep * 4.6 + 22.0 * (noise(vec2(p.x * 0.05, deep * 0.55 + t * 0.7)) - 0.5));
    vec3 col = sky(q, t, spark) * 0.6;
    spark *= 0.3;
    return col * smoothstep(-2.0, 7.0, deep);
  }
  vec3 col = sky(p, t, spark);
  float x = p.x + 0.12 * g_pan.x;
  float hill = SHORE - 5.0 - 38.0 * fbm3(vec2(x * 0.0062 + own(1.0).x, 2.0)) * smoothstep(-120.0, 260.0, abs(x - 470.0));
  float land = smoothstep(hill - 0.7, hill + 0.7, p.y);
  spark *= 1.0 - land;
  return mix(col, u_c0 * 0.5, land);
}
` }
