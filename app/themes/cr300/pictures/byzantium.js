// Byzantium: gold and lapis in small glass squares, no two of them quite level, so that the wall glitters.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // The squares are set in courses round the lens, as a mosaicist would set them round an apse.
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  const float S = 9.4;
  float row = floor(r / S + 0.18 * noise(vec2(a * 9.0, r * 0.02)));
  float x = a * (row + 0.5) * S / S + 0.5 * mod(row, 2.0) + 3.0 * hash1(row);
  float k = floor(x);
  vec2 f = vec2(fract(r / S + 0.18 * noise(vec2(a * 9.0, r * 0.02))) - 0.5, fract(x) - 0.5) * S;
  vec2 h = hash22(vec2(row, k));
  f = turn(f, 0.16 * (h.x - 0.5));
  float e = box(f, vec2(S * 0.5 - 0.75 - 0.5 * h.y), 1.2);
  // Bands: gold ground, a border of diamonds, and blue beyond.
  float n = row * S - ARC;
  float gold = 0.0;
  vec3 stone = mix(u_c1, u_c2, 0.2 + 0.8 * hash2(vec2(row, k) + 4.0));
  float star = step(0.94, hash2(vec2(row, k) + 9.0));
  gold = star;
  if (n > 14.0 && n < 80.0) {
    float v = (n - 47.0) / S;
    float w = mod(k + 0.0, 11.0) - 5.0;
    float dia = abs(v) + abs(w) * 0.72;
    stone = dia < 1.3 ? vec3(0.42, 0.05, 0.05) : dia < 2.6 ? u_c5 * 0.6 : mix(u_c4 * 0.4, u_c4 * 0.24, h.x);
    gold = dia >= 1.3 && dia < 2.6 ? 1.0 : 0.0;
    if (abs(v) > 2.6) { gold = 1.0; stone = u_c3; }
  }
  if (gold > 0.5) stone = u_c3;
  vec2 lean = 0.9 * (hash22(vec2(row, k) + 21.0) - 0.5);
  float light = 0.55 + 0.5 * dot(lean, vec2(-0.6, -0.8)) + 0.3 * smoothstep(560.0, 60.0, length(p - vec2(170.0, 70.0)));
  float glint = pow(max(1.0 - 2.6 * length(lean - vec2(0.16, 0.2) * (0.5 + 0.004 * (p.x - 170.0))), 0.0), 3.0);
  float on = smoothstep(0.4, -0.4, e);
  vec3 col = u_c0 * 0.55 * (0.6 + 0.6 * noise(p * 0.8));
  vec3 tile = stone * (gold > 0.5 ? 0.09 : 0.6) * light * 1.5 * (0.85 + 0.3 * noise(p * 0.6 + 9.0 * h));
  tile *= 1.0 + 0.3 * smoothstep(-1.6, -0.2, e) * dot(normalize(f + 0.001), vec2(-0.5, -0.8));
  col = mix(col, tile, on);
  spark = on * (gold * u_c3 * (0.05 + 0.2 * light * h.y + 0.5 * glint) + (1.0 - gold) * vec3(0.5, 0.6, 1.0) * 0.14 * glint);
  return col;
}
` }
