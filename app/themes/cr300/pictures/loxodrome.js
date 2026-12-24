// Loxodrome: lines that leave one pole and wind into another, crossing every circle between them at the same
// angle, as a ship does that holds its compass. Two sets of them weave over and under all the way across, and
// light runs from the one pole to the other.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.3 * g_pan;
  vec2 A = vec2(214.0, 330.0) + 16.0 * vec2(sin(0.09 * t), cos(0.071 * t));
  vec2 B = vec2(606.0, 128.0) + 16.0 * vec2(cos(0.083 * t), sin(0.061 * t));
  vec2 a = q - A;
  vec2 b = q - B;
  float ra = dot(a, a);
  float rb = dot(b, b);
  float X = 0.5 * log(ra / rb);
  float Y = atan(a.y * b.x - a.x * b.y, dot(a, b));
  // How many points of the screen go to one unit of that plane here.
  float S = sqrt(ra * rb) / distance(A, B);
  // Two sets of lines, wound opposite ways.
  const float M = 13.0;
  const float N = 8.0;
  float k = 2.4;
  float u = (M * Y + k * M * 0.42 * X) / TAU - 0.1 * t;
  float v = (N * Y - k * N * 0.95 * X) / TAU + 0.13 * t;
  float su = S * TAU / (M * sqrt(1.0 + k * k * 0.1764));
  float sv = S * TAU / (N * sqrt(1.0 + k * k * 0.9025));
  float iu = floor(u + 0.5);
  float iv = floor(v + 0.5);
  float du = (u - iu) * su;
  float dv = (v - iv) * sv;
  // Over and under in turn.
  float over = mod(iu + iv, 2.0);
  float wide = 0.5 + 1.1 * smoothstep(20.0, 150.0, S);
  float hu = smoothstep(2.0, 9.0, su);
  float hv = smoothstep(2.0, 9.0, sv);
  float cu = exp(-du * du / (1.1 * wide * wide));
  float cv = exp(-dv * dv / (1.1 * wide * wide));
  float gapU = smoothstep(2.4 * wide, 5.0 * wide, abs(dv));
  float gapV = smoothstep(2.4 * wide, 5.0 * wide, abs(du));
  cu *= mix(gapU, 1.0, over);
  cv *= mix(1.0, gapV, over);
  float gu = exp(-abs(du) / (4.5 * wide));
  float gv = exp(-abs(dv) / (4.5 * wide));
  // The light that runs, a run to each line.
  float hu1 = hash1(mod(iu, M) + 3.0);
  float hv1 = hash1(mod(iv, N) + 40.0);
  float ru = fract(0.16 * X - 0.19 * t + hu1);
  float rv = fract(0.16 * X - 0.15 * t + hv1);
  ru = exp(-(1.0 - ru) * 7.0) + exp(-ru * 70.0);
  rv = exp(-(1.0 - rv) * 7.0) + exp(-rv * 70.0);
  float s = 0.5 + 0.5 * X / (1.0 + abs(X));
  vec3 ink = s < 0.5 ? mix(u_c1, u_c2, s * 2.0) : mix(u_c2, u_c3, s * 2.0 - 1.0);
  vec3 ink2 = s < 0.5 ? mix(u_c3, u_c4, s * 2.0) : mix(u_c4, u_c5, s * 2.0 - 1.0);
  float lit = 1.0 + 0.5 * u_move.w;
  vec3 col = u_c0;
  col += ink * hu * lit * ((0.09 + 0.34 * ru) * cu + (0.012 + 0.05 * ru) * gu);
  col += ink2 * hv * lit * ((0.09 + 0.34 * rv) * cv + (0.012 + 0.05 * rv) * gv);
  spark += ink * hu * (0.03 + 0.24 * ru) * cu * lit + ink2 * hv * (0.03 + 0.24 * rv) * cv * lit;
  // The poles themselves.
  col += u_c1 * 0.3 * exp(-sqrt(ra) / 17.0) + u_c5 * 0.4 * exp(-sqrt(rb) / 17.0);
  return col;
}
` }
