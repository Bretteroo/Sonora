// Maelstrom: the sea going down a hole in itself, with the cover of what plays over the eye of it:
// black water drawn round in long arms, quicker the nearer in, and the foam torn to threads.
export default { fine: true, source: `
// The water at a place, by how far out it is and which way: long folds wound into arms. Two turns of
// it, each begun again while the other is seen, so that it winds for ever and never winds up.
float wound(float lr, float a, float t, out float foam) {
  float h = 0.0;
  foam = 0.0;
  for (int i = 0; i < 2; i++) {
    float f = float(i);
    float s = fract(t / 21.0 + 0.5 * f);
    float w = 1.0 - abs(2.0 * s - 1.0);
    // Nearer in it goes round the quicker.
    float b = a - (s - 0.5) * 21.0 * 0.85 * exp(-1.15 * lr) - 0.1 * t - 1.7 * lr;
    vec2 way = vec2(cos(b), sin(b));
    vec2 q = way * (1.3 + 0.5 * lr) + lr * vec2(2.6, 1.7) + 7.0 * f;
    float n = 0.6 * noise(q * 1.7) + 0.27 * noise(q * 4.1 + 3.0) + 0.13 * noise(q * 9.7 + 5.0);
    float arms = 0.5 + 0.5 * sin(3.0 * b + 5.0 * n + 1.6 * lr);
    h += w * (0.55 * arms + 0.6 * n);
    float lace = noise(vec2(b * 9.0, lr * 17.0 - 0.25 * t) + 4.0 * n) * 0.6 + 0.4 * noise(vec2(b * 23.0, lr * 41.0) + 6.0 * n);
    foam += w * smoothstep(0.66, 1.04, arms * 0.62 + 0.55 * lace);
  }
  return h;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 mid = mix(u_ring.xy, u_art.xy, u_move.x);
  float body = mix(u_ring.z, u_art.z, u_move.x);
  vec2 d = p - mid;
  // Seen a little aslant, so the far wall of the funnel stands up and the near one falls away.
  d.y *= 1.16;
  float r = max(length(d) / body, 0.05);
  float a = atan(d.y, d.x);
  float lr = log(r + 0.25);
  float foam;
  float foam2;
  float here = wound(lr, a, t, foam);
  float in_ = wound(lr + 0.035, a, t, foam2);
  float round_ = wound(lr, a + 0.035, t, foam2);
  // The slope of the water: the folds on it, and the funnel itself.
  vec2 slope = vec2(in_ - here, round_ - here) / 0.035;
  float deep = 1.0 / (1.0 + 0.55 * r * r);
  vec2 out_ = vec2(cos(a), sin(a));
  vec2 g = out_ * (0.34 * slope.x + 1.9 * deep * smoothstep(0.4, 1.6, r)) + vec2(-out_.y, out_.x) * 0.34 * slope.y;
  vec3 n = normalize(vec3(-g, 1.35));
  vec3 lamp = normalize(vec3(0.3, -0.72, 0.62));
  float lit = max(dot(n, lamp), 0.0);
  float gleam = pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), n), lamp), 0.0), 22.0);
  // Down the hole there is no light at all; round its lip the green comes through the thin water.
  float hole = smoothstep(1.62, 0.75, r);
  vec3 col = mix(u_c0, u_c1, 0.22 + 0.75 * lit * lit) * (0.55 + 0.45 * here);
  col += u_c4 * 0.24 * exp(-pow((r - 1.95) / 0.55, 2.0)) * (0.35 + 0.65 * here);
  col += u_c2 * 0.12 * pow(1.0 - n.z, 2.0) * lit;
  col *= 1.0 - 0.93 * hole;
  foam *= smoothstep(1.05, 1.8, r) * (0.5 + 0.5 * smoothstep(7.5, 2.0, r)) * (1.0 + 0.5 * u_move.w);
  col = mix(col, u_c3 * (0.09 + 0.17 * lit), 0.85 * foam);
  spark += u_c3 * (0.16 * foam * foam * lit + 0.3 * gleam * (1.0 - hole) * (0.4 + 0.6 * here));
  // Spindrift, whirled off the crests.
  vec2 c = vec2(a * 9.0 + 0.9 * t * exp(-0.6 * lr), lr * 14.0);
  vec2 cell = floor(c);
  vec2 h = hash22(vec2(mod(cell.x, 57.0), cell.y));
  spark += u_c3 * 0.4 * step(0.9, h.x) * smoothstep(0.16, 0.0, distance(fract(c), 0.2 + 0.6 * hash22(cell + 7.0))) * (1.0 - hole) * h.y;
  return col;
}
` }
