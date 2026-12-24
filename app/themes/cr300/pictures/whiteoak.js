// White Oak: the floor of a Danish living room, soaped, in boards as wide as a row of the list.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float y = p.y - 47.0;
  float n = floor(y / 56.0);
  float f = y - n * 56.0;
  float h = hash1(n + 4.0);
  float end = 800.0 * fract(h * 3.7 + 0.37 * n);
  float side = step(end, p.x);
  float id = n * 2.0 + side;
  float h2 = hash1(id + 11.0);
  vec2 q = vec2(p.x + 900.0 * h2, f) / 100.0;
  float mid = 0.1 + 0.8 * hash1(id + 7.0);
  float r = length(vec2((q.y - 0.56 * mid) * 1.0 + 0.09 * (noise(vec2(q.x * 0.6, 3.0 * h2)) - 0.5), 0.05 + 0.055 * (q.x - 9.0 * h2) + 0.06)) * (15.0 + 6.0 * h2);
  float v = fract(r);
  float late = smoothstep(0.35, 0.9, v) * (1.0 - smoothstep(0.93, 1.0, v));
  float pore = smoothstep(0.62, 0.78, noise(vec2(p.x * 0.045, p.y * 1.5) + 20.0 * h2)) * smoothstep(0.55, 0.0, v);
  float ray = smoothstep(0.78, 0.9, noise(vec2(p.x * 0.03 + 9.0 * h2, p.y * 0.22 + 0.05 * p.x)));
  vec3 col = mix(u_c0, u_c1, 0.25 + 0.5 * h2 + 0.4 * late);
  col = mix(col, u_c2, 0.42 * late * (0.4 + 0.6 * h));
  col = mix(col, u_c2, 0.6 * pore);
  col = mix(col, u_c5, 0.4 * ray);
  // Now and then a knot.
  vec2 k = vec2(p.x - 800.0 * hash1(id + 31.0), f - 14.0 - 28.0 * h);
  float l = length(k * vec2(0.62, 1.0));
  float knot = step(0.62, hash1(id + 17.0));
  col = mix(col, mix(u_c3, u_c2, 0.4 + 0.4 * sin(l * 2.6)), knot * smoothstep(11.0, 5.0, l) * 0.8);
  spark -= vec3(0.1) * knot * smoothstep(4.0, 1.0, l);
  col *= 0.975 + 0.04 * noise(vec2(p.x * 0.02, p.y * 2.4));
  float gap = min(min(f, 56.0 - f), abs(p.x - end));
  col = mix(col, u_c3, 0.7 * smoothstep(1.0, 0.3, gap));
  col = mix(col, u_c5, 0.4 * smoothstep(1.6, 0.8, abs(f - 2.0)));
  return col;
}
` }
