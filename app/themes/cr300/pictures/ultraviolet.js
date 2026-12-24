// Ultraviolet: violet, blue, and magenta, run together while they were wet, with a little grain.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p / 450.0;
  q += 0.17 * vec2(sin(q.y * 3.2 + 1.0), sin(q.x * 2.7 + 2.0)) + 0.06 * vec2(sin(q.y * 7.1), cos(q.x * 6.3));
  vec3 col = u_c0;
  float sum = 0.55;
  col *= sum;
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    vec2 c = i == 0 ? vec2(0.12, 0.1) : i == 1 ? vec2(0.62, 0.82) : i == 2 ? vec2(0.3, 0.58) : i == 3 ? vec2(1.25, 0.2) : i == 4 ? vec2(0.86, 0.36) : vec2(1.55, 0.92);
    vec3 hue = i == 0 ? u_c4 : i == 1 ? u_c3 : i == 2 ? u_c2 : i == 3 ? u_c1 : i == 4 ? u_c0 : u_c2;
    float w = exp(-dot(q - c, q - c) * (i == 1 ? 9.0 : 6.0));
    col += hue * w * (i == 4 ? 1.6 : 1.0);
    sum += w * (i == 4 ? 1.6 : 1.0);
  }
  col /= sum;
  col *= 0.3 + 0.16 * smoothstep(700.0, 80.0, length(p - vec2(200.0, 120.0)));
  col *= 0.92 + 0.16 * hash2(floor(p * 1.6));
  return col;
}
` }
