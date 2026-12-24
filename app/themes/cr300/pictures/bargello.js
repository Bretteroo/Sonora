// Bargello: flame stitch, in wool, on the seats of eleven chairs in Florence, and here.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // Upright stitches, four threads tall, each column stepped up or down from the last to make the flames.
  const float W2 = 4.3;
  float c = floor(p.x / W2);
  float m = mod(c + 6.0, 44.0);
  m = m > 22.0 ? 44.0 - m : m;
  // Steep near the points, and rounded in the hollows.
  float rise = m < 4.0 ? m * 0.5 : m < 9.0 ? 2.0 + (m - 4.0) * 1.0 : m < 16.0 ? 7.0 + (m - 9.0) * 2.0 : 21.0 + (m - 16.0) * 3.0;
  float big = mod(floor((c + 6.0) / 44.0), 2.0);
  rise *= mix(1.0, 0.72, big);
  float y = p.y + floor(rise) * 4.4;
  float s = y / 17.6;
  float n = floor(s);
  float f = fract(s);
  float k = mod(n, 9.0);
  vec3 wool = k < 0.5 ? u_c0 : k < 1.5 ? mix(u_c0, u_c1, 0.7) : k < 2.5 ? u_c1 : k < 3.5 ? u_c2 : k < 4.5 ? u_c3 : k < 5.5 ? mix(u_c3, u_c4, 0.6) : k < 6.5 ? u_c4 : k < 7.5 ? u_c5 : mix(u_c5, u_c0, 0.55);
  float x = fract(p.x / W2) - 0.5;
  float round_ = 1.0 - 1.9 * x * x;
  float strands = 0.5 + 0.5 * sin((x * W2 + 0.16 * sin(p.y * 0.6)) * 5.6);
  vec3 col = wool * (0.62 + 0.42 * round_) * (0.95 + 0.06 * strands);
  col *= 0.86 + 0.14 * smoothstep(0.0, 0.12, min(f, 1.0 - f));
  col *= 0.96 + 0.07 * noise(vec2(c * 1.7, p.y * 0.12));
  return col;
}
` }
