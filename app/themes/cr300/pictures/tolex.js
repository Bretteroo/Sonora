// Tolex: the hide of a black amplifier, with gold piping round the lens.
export default { kit: true, source: `
float txH(vec2 p) {
  p += 3.0 * (vec2(noise(p * 0.06), noise(p * 0.06 + 7.0)) - 0.5);
  float a = vein(p * vec2(0.075, 0.05) + 3.0);
  float b = vein(p * vec2(0.15, 0.11) + 11.0);
  return -2.2 * smoothstep(0.55, 1.0, a) - 1.1 * smoothstep(0.5, 1.0, b) + 0.5 * noise(p * 0.5);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float h = txH(p);
  float light = lit(h, txH(p + vec2(0.9, 0.0)), txH(p + vec2(0.0, 0.9)), 1.0);
  vec3 col = u_c1 * (0.35 + 0.75 * clamp(light, 0.0, 1.8)) * (1.0 + 0.16 * h);
  col += u_c2 * 0.42 * pow(clamp(light - 0.85, 0.0, 1.0), 1.4);
  col *= 1.2 - 0.5 * smoothstep(60.0, 780.0, length(p - vec2(160.0, 50.0)));
  // The piping: gold thread twisted round a cord, lying in its groove.
  vec2 d = p - vec2(WX, WY);
  float o = length(d) - ARC - 20.0;
  float along = atan(d.y, -d.x) * (ARC + 20.0);
  col *= 1.0 - 0.75 * smoothstep(8.0, 3.4, abs(o + 0.8));
  float bow = sqrt(max(1.0 - o * o / 13.0, 0.0));
  float twist = 0.5 + 0.5 * sin((along + o * 1.5) * 1.35);
  float on = step(abs(o), 3.6);
  vec3 cord = mix(u_c4, u_c3, twist);
  col = mix(col, cord * 0.1 * bow, on);
  spark = cord * on * bow * (0.1 + 0.34 * twist * smoothstep(2.4, -1.6, o + 0.8));
  return col;
}
` }
