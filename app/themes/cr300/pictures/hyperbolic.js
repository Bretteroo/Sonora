// Hyperbolic: every tile here has seven sides and is the size of every other. There is only more room out
// there than a flat screen can show, so the farther ones are drawn small.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float R = 640.0;
  vec2 z = turn(p - vec2(152.0, 243.0), 0.2) / R;
  // Past the edge of the circle there is nothing: it is as far away as can be.
  float past = (length(z) - 1.0) * R;
  if (past > 0.0) return mix(u_c0, mix(u_c1, u_c3, 0.4), exp(-past / 9.0) * 0.8 + 0.12);
  const float C = 2.0123096;      // the circle that is one side of the middle tile, and its size
  const float K = 1.7462468;
  const float HALF = 0.4487990;   // half a seventh of a turn
  float grow = 1.0;
  float n = 0.0;
  float odd = 0.0;
  for (int i = 0; i < 26; i++) {
    // Folded into one half of one seventh, and then in over the side, until it is in the middle tile.
    float a = atan(z.y, z.x);
    float s = floor(a / (2.0 * HALF) + 0.5);
    z = turn(z, -2.0 * HALF * s);
    vec2 e = z - vec2(C, 0.0);
    float r2 = dot(e, e);
    if (r2 >= K * K) break;
    float k = K * K / r2;
    z = vec2(C, 0.0) + e * k;
    grow *= k;
    n += 1.0;
  }
  odd = step(0.0, z.y);
  float d = (length(z - vec2(C, 0.0)) - K) / grow * R;
  float spoke = abs(dot(z, vec2(sin(HALF), -cos(HALF)) * vec2(1.0, sign(z.y + 0.00001)))) / grow * R;
  float mid = abs(z.y) / grow * R;
  float far = clamp(n / 6.0, 0.0, 1.0);
  vec3 one = far < 0.5 ? mix(u_c1, u_c2, far * 2.0) : mix(u_c2, u_c3, far * 2.0 - 1.0);
  float r = length(z);
  vec3 col = mix(one, u_c0, 0.62 - 0.4 * smoothstep(0.0, 0.32, r) + 0.12 * odd);
  // A star in every tile, from its middle to its corners.
  float star = r * (cos(abs(atan(z.y, z.x)) - HALF) * 0.55 + 0.45 * cos(2.0 * (abs(atan(z.y, z.x)) - HALF)));
  col = mix(col, mix(u_c4, u_c0, 0.3 - 0.3 * odd), 0.75 * smoothstep(0.004, -0.004, r * (1.0 + 2.6 * (HALF - abs(atan(z.y, z.x)))) - 0.196));
  float fine = smoothstep(9.0, 2.0, R / grow * 0.27);
  col = mix(col, u_c5, 0.9 * smoothstep(1.7, 0.7, d) * (1.0 - 0.6 * fine));
  col = mix(col, u_c5, 0.45 * hair(mid, 0.35) * (1.0 - fine));
  return mix(col, one, 0.5 * fine);
}
` }
