// Cotton Candy: pink and blue, spun, and coming apart at the edges.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p / 210.0;
  vec3 col = mix(u_c0, u_c3, smoothstep(0.2, 0.9, 0.5 + 0.3 * sin(q.x * 1.4 + 0.6) + 0.35 * (q.y - 1.0)));
  // Heaps of it, each lit from the upper left, and fraying where it meets the next.
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    vec2 h = hash22(vec2(f + 1.0, 13.0));
    vec2 w = 0.42 * (vec2(fbm(q * 1.5 + 4.0 * f), fbm(q * 1.5 + 4.0 * f + 9.0)) - 0.5);
    float edge = 0.18 + 0.36 * f + 0.2 * sin(q.x * (1.3 + 0.3 * h.x) + 6.0 * h.y) - 0.13 * q.x * (h.x - 0.4);
    float puff = 0.0;
    vec4 c = cells((q + w) * vec2(1.5, 1.8) + 3.0 * f, 0.9);
    puff = 0.3 * sqrt(max(1.0 - 1.5 * c.x * c.x, 0.0));
    float d = q.y + w.y + puff - edge;
    float in_ = smoothstep(0.0, 0.07, d);
    vec3 hue = mod(f, 3.0) < 0.5 ? u_c1 : mod(f, 3.0) < 1.5 ? u_c0 : u_c3;
    vec3 light = mod(f, 3.0) < 0.5 ? u_c2 : mod(f, 3.0) < 1.5 ? u_c5 : u_c4;
    float up = clamp(1.0 - d * 2.3, 0.0, 1.0);
    float side = 0.5 + 0.5 * dot((q + w) * vec2(1.5, 1.8) + 3.0 * f - c.zw - 0.5, vec2(-0.7, -0.8)) * 1.6;
    vec3 heap = mix(hue, light, clamp(0.55 * up + 0.5 * side, 0.0, 1.0));
    heap = mix(heap, u_c5, 0.3 * smoothstep(0.55, 0.8, fbm(q * 5.0 + 7.0 * f)));
    col = mix(col, heap, in_);
  }
  // The threads.
  float hair = noise(turn(p, 0.5 + 1.2 * noise(q)) * vec2(0.018, 0.5));
  col = mix(col, u_c5, 0.16 * smoothstep(0.6, 0.85, hair));
  return col;
}
` }
