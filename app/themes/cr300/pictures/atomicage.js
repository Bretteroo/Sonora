// Atomic Age: starbursts, for the curtains of a ranch house in 1956.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float bark = noise(vec2(p.x * 1.1, p.y * 0.07)) * 0.6 + noise(vec2(p.x * 0.4, p.y * 0.03) + 5.0) * 0.4;
  vec3 col = u_c0 * (0.96 + 0.07 * bark);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float size = 150.0 - 40.0 * fk;
    vec2 g = p / size + 4.7 * fk + vec2(0.36, 0.2);
    g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2 c = floor(g);
    vec2 h = hash22(c + 3.0 + 8.0 * fk);
    if (k == 1 && h.x < 0.45) continue;
    vec2 e = (fract(g) - 0.5 - 0.2 * (hash22(c + 19.0) - 0.5)) * size;
    float l = length(e);
    float a = atan(e.y, e.x) + h.y * 3.0;
    vec3 hue = h.x < 0.62 ? u_c1 : h.x < 0.8 ? u_c2 : u_c3;
    float many = k == 0 ? 8.0 : 12.0;
    float ray = a / TAU * many;
    float n = mod(floor(ray + 0.5), many);
    float off = abs(fract(ray + 0.5) - 0.5) / many * TAU * l;
    float reach = (k == 0 ? 56.0 : 25.0) * (mod(n, 2.0) < 0.5 ? 1.0 : 0.66);
    if (k == 0) {
      // Long tapering points, two halves to each, one light and one dark.
      float w = 5.4 * (1.0 - l / reach) + 0.2;
      float in_ = smoothstep(0.5, -0.5, off - w) * step(l, reach);
      float half_ = step(0.0, fract(ray + 0.5) - 0.5);
      col = mix(col, mix(hue, u_c0, 0.34 * half_), in_);
      float ball = length(vec2(off, l - reach - 4.0)) - 3.0;
      vec3 other = h.x < 0.62 ? u_c2 : u_c1;
      col = mix(col, other, smoothstep(0.5, -0.5, ball));
      col = mix(col, u_c0, smoothstep(0.6, -0.6, l - 7.6));
      col = mix(col, u_c4, smoothstep(0.6, -0.6, l - 4.6));
      spark -= vec3(0.08) * smoothstep(0.6, -0.6, l - 4.6);
    } else {
      float in_ = smoothstep(0.9, 0.5, off) * step(l, reach) * step(3.0, l);
      col = mix(col, u_c4, 0.85 * in_);
      spark -= vec3(0.07) * in_;
      col = mix(col, u_c3, smoothstep(0.5, -0.5, length(vec2(off, l - reach)) - 1.7));
    }
  }
  return col;
}
` }
