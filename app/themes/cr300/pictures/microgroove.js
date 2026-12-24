// Microgroove: the side of a record, so close that you can see the loud parts, with the lamp of the
// turntable on it.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  // Tracks, and the smooth bands between them; within a track the groove swings with the music.
  float band = 0.0;
  float gap = min(abs(r - 700.0), min(abs(r - 846.0), min(abs(r - 560.0), abs(r - 366.0))));
  float plain = smoothstep(6.0, 5.0, gap);
  float loud = smoothstep(0.3, 0.75, fbm3(vec2(r * 0.045, 4.0))) * (1.0 - plain);
  float swing = loud * (1.6 * (noise(vec2(a * 260.0, r * 0.33)) - 0.5) + 0.8 * (noise(vec2(a * 720.0, r * 0.33 + 9.0)) - 0.5));
  float v = (r + swing) / mix(3.1, 26.0, plain);
  float w = fract(v);
  float wall = w < 0.5 ? 1.0 : 0.0;
  float deep = 1.0 - abs(2.0 * w - 1.0);
  // Light lies across a record as two fans, opposite each other, each wall of the groove sending its own.
  float fan1 = exp(-pow((a - 0.17 + 0.012 * swing) / 0.13, 2.0));
  float fan2 = exp(-pow((a + 0.2 - 0.012 * swing) / 0.1, 2.0));
  vec3 col = mix(u_c0, u_c1, 0.5 + 0.5 * deep);
  col += u_c2 * (0.2 + 0.4 * noise(vec2(r * 0.7, a * 8.0))) * deep * 0.5;
  col += u_c3 * 0.2 * fan1 * (0.25 + 0.9 * wall * deep) * (0.6 + 0.5 * loud);
  col += u_c4 * 0.2 * fan2 * (0.25 + 0.9 * (1.0 - wall) * deep) * (0.6 + 0.5 * loud);
  col = mix(col, u_c1 * (0.7 + 1.6 * fan1 + 1.2 * fan2), 0.8 * plain);
  spark = (vec3(0.8, 0.88, 1.0) * fan1 * wall + vec3(1.0, 0.85, 0.66) * fan2 * (1.0 - wall)) * 0.07 * pow(deep, 6.0) * (1.0 - plain);
  // Dust.
  vec4 c = cells(p / 34.0, 1.0);
  spark += 0.2 * step(0.82, hash2(c.zw)) * smoothstep(0.03, 0.012, c.x);
  return col;
}
` }
