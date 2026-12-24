// Above the Clouds: seat 14A, an hour out, with the shade half down.
export default { kit: true, source: `
float acH(vec2 g) { return fbm(g + 0.7 * vec2(fbm3(g * 0.8 + 3.0), fbm3(g * 0.8 + 8.0))); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float HOR = 172.0;
  vec3 sky = mix(u_c0, u_c1, smoothstep(0.0, HOR, p.y));
  sky = mix(sky, u_c4, 0.6 * smoothstep(HOR - 62.0, HOR, p.y));
  float wisp = smoothstep(0.55, 0.8, fbm(vec2(p.x * 0.003 + 0.012 * p.y, p.y * 0.03) + 4.0));
  vec3 col = mix(sky, u_c5, 0.55 * wisp);
  // The floor of them, seen at a slant: heaps that shade each other.
  float d = p.y - HOR + 7.0 * (fbm3(vec2(p.x * 0.012, 3.0)) - 0.5);
  if (d > -14.0) {
    float z = 1.0 / (max(d, 0.0) + 9.0);
    vec2 g = vec2((p.x - 400.0) * z * 1.5, 620.0 * z) + vec2(3.0, 0.0);
    float h = acH(g);
    // Lift each one up by how tall it is, and look again.
    float d2 = max(d + (8.0 + 0.3 * d) * (h - 0.42), 0.0);
    z = 1.0 / (d2 + 9.0);
    g = vec2((p.x - 400.0) * z * 1.5, 620.0 * z) + vec2(3.0, 0.0);
    h = acH(g);
    float side = acH(g + vec2(-0.1, 0.12));
    float light = 0.52 + 3.4 * (h - side);
    vec3 heap = mix(u_c3, u_c2, smoothstep(0.05, 0.8, light));
    heap = mix(heap, u_c3, 0.55 * smoothstep(0.5, 0.3, h));
    heap = mix(heap, u_c4, 0.34 * smoothstep(0.62, 1.0, light));
    heap = mix(heap, mix(u_c1, u_c4, 0.6), smoothstep(74.0, 0.0, d2) * 0.8);
    // And here and there, a hole with the sea in it.
    float hole = smoothstep(0.36, 0.3, h) * smoothstep(30.0, 90.0, d2);
    heap = mix(heap, u_c0, 0.55 * hole);
    col = mix(col, heap, smoothstep(-3.0, 9.0, d + 16.0 * (h - 0.4)));
  }
  vec2 sun = vec2(238.0, 74.0);
  col = mix(col, u_c4, 0.6 * exp(-length(p - sun) / 60.0));
  col = mix(col, u_c5, smoothstep(17.0, 14.0, length(p - sun)));
  return col;
}
` }
