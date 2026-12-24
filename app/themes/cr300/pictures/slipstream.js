// Slipstream: one frame of light tumbling along a curve, and all the places it has just been, laid over each
// other as an open shutter would have them.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.3 * g_pan;
  vec3 col = u_c0;
  vec3 hot = vec3(0.0);
  float head = fract(0.055 * t) * 1.5 - 0.25;
  for (int i = 0; i < 84; i++) {
    float f = float(i) / 83.0;
    float x = -70.0 + 960.0 * f;
    vec2 c = vec2(x, 330.0 - 190.0 * f * f + 52.0 * sin(3.4 * f + 0.21 * t));
    vec2 d = q - c;
    if (abs(d.x) > 130.0) continue;
    float a = 4.4 * f + 1.2 * sin(2.6 * f - 0.31 * t) + 0.21 * t;
    float size = 50.0 + 16.0 * sin(5.0 * f - 0.4 * t) + 34.0 * f;
    d.x *= 1.6;
    d = turn(d, -a);
    // Three-sided.
    d.x = abs(d.x);
    float e = max(0.8660254 * d.x + 0.5 * d.y, -d.y) - size * 0.62;
    float k = f * 4.0;
    vec3 ink = k < 1.0 ? mix(u_c1, u_c2, k) : k < 2.0 ? mix(u_c2, u_c3, k - 1.0) : k < 3.0 ? mix(u_c3, u_c4, k - 2.0) : mix(u_c4, u_c5, k - 3.0);
    float run = exp(-max(head - f, 0.0) * 9.0) * smoothstep(0.02, -0.01, f - head);
    float core = exp(-e * e / 1.0);
    col += ink * ((0.095 + 0.28 * run) * core + 0.0018 * exp(-abs(e) / 7.0) + 0.004 * step(e, 0.0));
    hot += ink * (0.035 + 0.22 * run) * core;
  }
  spark = hot * (1.0 + 0.5 * u_move.w);
  return col;
}
` }
