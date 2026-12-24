// Oxblood: bridle leather, with a line of saddle stitching round the lens.
export default { kit: true, source: `
float oxH(vec2 p) {
  vec2 w = 2.6 * (vec2(noise(p * 0.05), noise(p * 0.05 + 7.0)) - 0.5);
  vec4 a = cells(p / 8.6 + w, 1.0);
  vec4 b = cells(p / 3.7 + 2.0 * w + 9.0, 1.0);
  return smoothstep(0.0, 0.34, a.y - a.x) + 0.34 * smoothstep(0.0, 0.4, b.y - b.x) - 0.9 * smoothstep(0.93, 1.0, vein(p * 0.013 + 4.0));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float h = oxH(p);
  float light = lit(h, oxH(p + vec2(0.9, 0.0)), oxH(p + vec2(0.0, 0.9)), 0.62);
  float worn = fbm3(p * 0.007 + 3.0);
  vec3 col = mix(u_c1, u_c2, smoothstep(0.3, 0.75, worn));
  col *= 0.44 + 0.6 * clamp(light, 0.0, 1.6) * (0.7 + 0.3 * clamp(h, 0.0, 1.0));
  col += u_c3 * 0.1 * pow(clamp(light - 0.9, 0.0, 1.0), 1.5);
  col *= 1.16 - 0.5 * smoothstep(60.0, 780.0, length(p - vec2(150.0, 60.0)));
  // The seam: pressed down, and sewn with waxed linen, each stitch at a slant.
  vec2 d = p - vec2(WX, WY);
  float o = length(d) - ARC - 22.0;
  float along = atan(d.y, -d.x) * (ARC + 22.0) / 12.0;
  col *= 1.0 - 0.5 * exp(-o * o / 26.0) + 0.16 * exp(-pow(o + 7.0, 2.0) / 9.0);
  vec2 s = vec2(o, (fract(along) - 0.5) * 12.0);
  float stitch = seg(s, vec2(-0.9, -3.8), vec2(0.9, 3.8)) - 1.35;
  col = mix(col, u_c0, 0.75 * smoothstep(1.6, 0.0, seg(s - vec2(1.0, 1.3), vec2(-0.9, -3.8), vec2(0.9, 3.8)) - 1.35));
  if (stitch < 0.0) { col = u_c4 * 0.13; spark = u_c4 * (0.2 + 0.2 * smoothstep(0.6, -1.2, s.x) + 0.1 * sin(s.y * 3.0 + s.x * 2.0)); }
  return col;
}
` }
