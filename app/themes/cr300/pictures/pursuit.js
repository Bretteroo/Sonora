// Pursuit: triangles in triangles, each turned a little from the last, so that their corners draw the curve a
// hound runs when it always heads for the hare. Neighbors turn opposite ways, and the curves join into petals
// that wind up tight and open out again.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float A = 236.0;
  const float K = 0.8660254;
  vec2 q = p - vec2(400.0, 225.0) + 0.4 * g_pan;
  q = turn(q, 0.1);
  // Which triangle: up or down.
  vec2 g = q / A + 20.0 * vec2(1.0, K);
  float v = g.y / K;
  float u = g.x - 0.5 * v;
  vec2 f = vec2(fract(u), fract(v));
  vec2 c = vec2(floor(u), floor(v));
  float up = step(f.x + f.y, 1.0);
  vec2 mid = c + (up > 0.5 ? vec2(1.0 / 3.0) : vec2(2.0 / 3.0));
  vec2 at = vec2(mid.x + 0.5 * mid.y, mid.y * K);
  vec2 z = (g - at) * (up > 0.5 ? 1.0 : -1.0);
  // The middle to a side: K/3.
  float ap = K / 3.0;
  float way = up > 0.5 ? 1.0 : -1.0;
  float wave_ = sin(0.42 * t - 1.6 * length(at - 20.0 * vec2(1.0, K)));
  float tw = 0.062 + 0.15 * (0.5 + 0.5 * wave_);
  float s = 0.5 / cos(1.04719755 - tw);
  float ct = cos(tw * way);
  float st = sin(tw * way);
  vec3 col = u_c0;
  float size = 1.0;
  float lit = 1.0 + 0.5 * u_move.w;
  for (int i = 0; i < 32; i++) {
    // How far inside the triangle's nearest side.
    float d = max(max(-z.y, K * z.x + 0.5 * z.y), -K * z.x + 0.5 * z.y) - ap;
    float off = abs(d) * A * size;
    float fi = float(i);
    float k = 1.0 - size;
    float go = fract(0.2 * t - 0.045 * fi + 0.31 * hash2(at));
    float run = exp(-6.0 * go) + exp(-24.0 * (1.0 - go));
    vec3 ink = k < 0.33 ? mix(u_c4, u_c3, k * 3.0) : k < 0.7 ? mix(u_c3, u_c2, (k - 0.33) * 2.7) : mix(u_c2, u_c1, (k - 0.7) * 3.3);
    float core = exp(-off * off / 1.0);
    float thick = smoothstep(0.8, 5.0, A * size * (1.0 - s) * ap);
    col += ink * lit * thick * ((0.13 + 0.3 * run) * core + (0.008 + 0.02 * run) * exp(-off / 5.0));
    spark += ink * lit * thick * (0.045 + 0.2 * run) * core;
    if (d > 0.0 || size < 0.02) break;
    z = vec2(ct * z.x + st * z.y, -st * z.x + ct * z.y) / s;
    size *= s;
  }
  return col;
}
` }
