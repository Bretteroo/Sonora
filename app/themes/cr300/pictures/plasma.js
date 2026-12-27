// Plasma Globe: the cover of what plays is the electrode of a plasma globe. Threads of violet
// light run out from it through thin gas, forking as they go, wandering, and never still.
export default { fine: true, source: `
float plasmaWalk(float u, float k, float t) {
  return 0.62 * (noise(vec2(u * 1.7 - t * 0.35, k * 7.3)) - 0.5) + 0.3 * (noise(vec2(u * 5.2 - t * 0.8, k * 3.1 + t * 0.21)) - 0.5) + 0.11 * (noise(vec2(u * 15.0 - t * 1.7, k * 5.7 - t * 0.5)) - 0.5)
    + 0.05 * (noise(vec2(exp(u) * 11.0 - t * 2.1, k * 2.3 + t * 0.7)) - 0.5);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  vec2 mid = mix(u_ring.xy, u_art.xy, u_move.x);
  float body = mix(u_ring.z, u_art.z, u_move.x);
  vec2 d = p - mid;
  float r = max(length(d), 1.0);
  float a = atan(d.y, d.x);
  float u = log(r / (0.8 * body));
  vec3 col = u_c0 + u_c1 * (0.7 * exp(-r / (2.4 * body)) + 0.1 * fbm3(p * 0.006 + vec2(t * 0.05, -t * 0.03)));
  spark = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    // Where the thread leaves for: each drifts about, a little apart from the rest.
    float to = TAU * (k + 0.75 * noise(vec2(t * 0.07 + 5.0 * k, 2.0 + k))) / 9.0 + 0.05 * t;
    float off = mod(a - to + 3.14159265, TAU) - 3.14159265;
    if (abs(off) > 0.95) continue;
    float power = 0.45 + 0.55 * noise(vec2(t * 1.6, 9.0 * k));
    float stem = plasmaWalk(u, k, t) * smoothstep(-0.2, 0.7, u);
    float fork = 0.35 + 0.5 * hash1(k + 3.0);
    for (int j = 0; j < 3; j++) {
      float f = float(j) - 1.0;
      if (j != 1 && u < fork) continue;
      float grown = max(u - fork, 0.0);
      float w = off - stem;
      if (j != 1) w -= f * (0.16 * grown + 0.05 * sqrt(grown)) + 0.7 * grown * plasmaWalk(u, k + 20.0 + 9.0 * f, t * 1.15);
      float far = abs(w) * r;
      float thick = (j == 1 ? 1.0 : 0.6) * power * (0.1 + 0.9 * exp(-0.8 * max(u, 0.0)));
      float core = exp(-far * far / 2.6);
      float halo = 1.0 / (1.0 + far * far / 90.0);
      vec3 hue = mix(u_c2, u_c3, smoothstep(0.5, 1.7, u));
      col += hue * thick * (0.5 * core + 0.085 * halo * halo + 0.03 * exp(-far / 40.0));
      spark += mix(u_c4, hue, smoothstep(0.2, 1.9, u)) * core * thick * 0.3;
    }
  }
  // The gas glows where the threads leave the cover.
  // (On a page with no cover it is a small bright ball.)
  float ball = mix(9.0, 1.15 * body, max(u_ring.w, u_art.w));
  float edge = max(mix(length(d) - ball, edgeOf(p, u_art, 0.0), u_art.w), 0.0);
  col += mix(u_c2, u_c4, 0.25) * 0.11 * exp(-edge / 16.0) * (0.8 + 0.2 * noise(vec2(a * 6.0, t * 2.0))) * (1.0 + u_move.w);
  return col;
}
` }
