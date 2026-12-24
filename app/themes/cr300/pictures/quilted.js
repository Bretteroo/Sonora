// Quilted: the seats of a fast car, black, in diamonds, with orange thread.
export default { kit: true, source: `
float quH(vec2 p) {
  vec2 u = vec2(p.x * 0.866 + p.y * 0.5, p.x * 0.866 - p.y * 0.5) / 46.0;
  vec2 f = abs(fract(u) - 0.5) * 2.0;
  float swell = pow(max((1.0 - pow(f.x, 3.0)) * (1.0 - pow(f.y, 3.0)), 0.0), 0.5);
  vec4 a = cells(p / 4.4, 1.0);
  return 9.0 * swell + 0.55 * smoothstep(0.0, 0.4, a.y - a.x);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float h = quH(p);
  float light = lit(h, quH(p + vec2(0.9, 0.0)), quH(p + vec2(0.0, 0.9)), 1.0);
  vec3 col = mix(u_c1, u_c2, 0.4 + 0.5 * fbm3(p * 0.008));
  col *= 0.24 + 0.86 * clamp(light, 0.0, 1.5) * smoothstep(-1.0, 7.0, h);
  col += u_c3 * 0.2 * pow(clamp(light - 0.95, 0.0, 1.0), 1.4);
  col *= 1.15 - 0.45 * smoothstep(80.0, 760.0, length(p - vec2(170.0, 70.0)));
  // Two needles' worth of stitching down every line.
  vec2 u = vec2(p.x * 0.866 + p.y * 0.5, p.x * 0.866 - p.y * 0.5);
  vec2 v = vec2(p.x * 0.5 - p.y * 0.866, p.x * 0.5 + p.y * 0.866);
  for (int i = 0; i < 2; i++) {
    float a = i == 0 ? u.x : u.y;
    float b = i == 0 ? v.x : v.y;
    float o = (fract(a / 46.0 + 0.5) - 0.5) * 46.0;
    vec2 s = vec2(abs(o) - 2.1, (fract(b / 5.8) - 0.5) * 5.8);
    float stitch = box(s, vec2(0.62, 1.9), 0.6);
    if (stitch < 0.0) { col = u_c4 * 0.09; spark = u_c4 * (0.26 + 0.12 * smoothstep(0.6, -0.6, s.x + s.y * 0.3)); }
  }
  return col;
}
` }
