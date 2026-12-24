// Wave Field: a net of points, evenly spaced, with two swells going through it.
export default { kit: true, source: `
float wfHigh(vec2 v) { return 0.115 * sin(1.9 * v.x + 0.7 * v.y + 0.6) + 0.085 * sin(-1.1 * v.x + 2.3 * v.y + 2.0) + 0.045 * sin(3.4 * v.x + 1.7 * v.y + 4.0); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = mix(u_c1, u_c0, smoothstep(20.0, 240.0, p.y));
  col = mix(col, u_c0, 0.8 * smoothstep(110.0, 0.0, p.y));
  // From the far row to the near one, each point over those behind it.
  for (int j = 0; j < 62; j++) {
    float z = 6.9 * exp(-0.0322 * float(j));
    float s = 440.0 / z;
    float gap = 0.052 * z * (0.6 + 0.4 / z);
    float x = (p.x - 420.0) / s;
    float n = floor(x / 0.105 + 0.5 * mod(float(j), 2.0) + 0.5) - 0.5 * mod(float(j), 2.0);
    vec2 at = vec2(n * 0.105, z);
    float h = wfHigh(at);
    float y = 34.0 + s * (0.88 - h);
    vec2 e = p - vec2(420.0 + s * at.x, y);
    float r = min(0.0165 * s, 4.6);
    if (abs(e.y) > r + 1.0) continue;
    float up = smoothstep(-0.17, 0.19, h);
    vec3 hue = up < 0.5 ? mix(u_c2, u_c3, up * 2.0) : mix(u_c3, u_c4, up * 2.0 - 1.0);
    float near_ = smoothstep(6.6, 2.4, z);
    float a = smoothstep(0.5, -0.5, length(e) - r) * (0.24 + 0.76 * near_);
    pen(col, spark, hue, a, 0.18 * near_, p.x);
  }
  return col;
}
` }
