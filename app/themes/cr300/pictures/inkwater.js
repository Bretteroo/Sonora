// Ink in Water: ink let fall into a tank of clear water, two colors of it, going down in slow
// plumes that roll over on themselves, thin out to veils, and run together.
export default { fine: true, source: `
// The stir of the water at a place: eddies of three sizes, each carrying the smaller.
vec2 stirred(vec2 q, float t) {
  float a = 0.5;
  float f = 1.3;
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    float n = noise(q * f + vec2(0.0, -t * 0.09 * (1.0 + 0.3 * k)) + 7.0 * k);
    float e = 0.05;
    vec2 g = vec2(noise(q * f + vec2(0.0, e - t * 0.09 * (1.0 + 0.3 * k)) + 7.0 * k) - n, n - noise(q * f + vec2(e, -t * 0.09 * (1.0 + 0.3 * k)) + 7.0 * k)) / e;
    q += a * g * 0.62;
    a *= 0.62;
    f *= 1.75;
  }
  return q;
}
// One plume under x: how thick the ink is. It falls narrow, and spreads and tears as it goes.
float plume(vec2 q, vec2 s, float x, float seed, float t) {
  float down = s.y + 1.15;
  float mid = x + 0.22 * sin(down * 1.4 - t * 0.07 + seed) * down * 0.55;
  float wide = 0.1 + 0.27 * down;
  float across = (s.x - mid) / wide;
  float core = exp(-across * across);
  float fold = fbm3(vec2(s.x * 2.3, s.y * 1.5 - t * 0.12) + seed);
  float thread = 1.0 - abs(2.0 * noise(vec2(s.x * 5.5, s.y * 3.2 - t * 0.17) + seed * 3.0) - 1.0);
  float ink = core * (smoothstep(0.36, 0.66, fold) * 1.5 + 0.75 * thread * thread * thread);
  return ink * smoothstep(-0.1, 0.25, down) * (1.25 - 0.32 * down);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = (p - vec2(400.0, 225.0) + 0.3 * g_pan) / 225.0;
  vec2 s = stirred(q, t);
  float a = plume(q, s, -0.62, 3.0 + floor(own(2.0).x), t);
  float b = plume(q, s, 0.95, 11.0 + floor(own(2.0).y), t * 1.1);
  float c = plume(q, s + 0.05, 0.2, 23.0, t * 0.9) * 0.55;
  // Clear water, and the light through the tank from behind.
  vec3 col = mix(u_c0, u_c3, 0.25 + 0.55 * length(q - vec2(0.3, -0.3)) * 0.5);
  // Ink takes light away by its color: thin, it only tints; thick, it is as deep as it will go.
  vec3 much = 1.08 * (1.0 - exp(-1.5 * max(vec3(a, b, c) - 0.1, 0.0) * (1.0 + 0.4 * u_move.w)));
  vec3 take = much.x * u_c1 + much.y * u_c2 + much.z * u_c4;
  col *= exp(-1.9 * take);
  return col;
}
` }
