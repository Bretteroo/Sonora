// Herringbone: gray flannel for a winter overcoat, with a fleck of rust in it.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 4.0 * (vec2(noise(p * 0.01 + 2.0), noise(p * 0.01 + 8.0)) - 0.5);
  float x = q.x / 27.0;
  float col_ = floor(x);
  float f = fract(x);
  float side = mod(col_, 2.0) * 2.0 - 1.0;
  // The twill runs up one stripe and down the next, broken by a thread where they meet.
  float v = (q.y + side * (f - 0.5) * 27.0 * 1.15) / 6.6 + 0.5 * step(0.0, side);
  float k = floor(v);
  float g = fract(v) - 0.5;
  float thread = noise(vec2(p.x * 0.9, k * 3.0 + p.y * 0.1)) * 0.55 + noise(p * 0.8) * 0.45;
  float light_ = smoothstep(0.05, 0.13, abs(g) - 0.1);
  vec3 a = mix(u_c1, u_c0, 0.5);
  vec3 b = mix(u_c2, u_c3, 0.7 * thread);
  vec3 col = mix(b * (1.0 - 1.4 * g * g), a, light_);
  col *= 0.62 + 0.62 * thread;
  // Fibers that stand off the cloth.
  col += u_c3 * 0.09 * smoothstep(0.86, 0.96, noise(turn(p, 0.6) * vec2(0.16, 1.7)));
  col *= 1.0 - 0.45 * smoothstep(1.1, 0.0, min(f, 1.0 - f) * 27.0);
  // A fleck here and there.
  vec4 c = cells(p / 21.0, 1.0);
  col = mix(col, u_c4, 0.75 * step(0.72, hash2(c.zw)) * step(length((p / 21.0 - c.zw - 0.5 - hash22(c.zw) + 0.5) * vec2(1.0, 2.2)), 0.07 + 0.1 * hash2(c.zw + 3.0)));
  col *= 1.18 - 0.42 * smoothstep(100.0, 760.0, length(p - vec2(160.0, 60.0)));
  return col;
}
` }
