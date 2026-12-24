// Sherbet: orange, raspberry, and lilac, left out until they ran together.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p / 450.0;
  q += 0.16 * vec2(sin(q.y * 3.4 + 0.6), sin(q.x * 2.9 + 1.3)) + 0.06 * vec2(sin(q.y * 7.3), cos(q.x * 6.1));
  float sum = 0.42;
  vec3 col = u_c0 * sum;
  for (int i = 0; i < 7; i++) {
    vec2 c = i == 0 ? vec2(0.1, 0.12) : i == 1 ? vec2(0.52, 0.94) : i == 2 ? vec2(0.02, 0.88) : i == 3 ? vec2(0.62, 0.3) : i == 4 ? vec2(1.2, 0.08) : i == 5 ? vec2(1.12, 0.78) : vec2(1.68, 0.5);
    vec3 hue = i == 0 ? u_c4 : i == 1 ? u_c2 : i == 2 ? u_c1 : i == 3 ? u_c0 : i == 4 ? u_c1 : i == 5 ? u_c3 : u_c5;
    float w = exp(-dot(q - c, q - c) * 7.0);
    col += hue * w;
    sum += w;
  }
  col /= sum;
  col = mix(col, vec3(1.0), 0.08);
  col *= 0.985 + 0.03 * hash2(floor(p * 1.6));
  return col;
}
` }
