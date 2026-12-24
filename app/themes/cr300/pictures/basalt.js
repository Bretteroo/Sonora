// Basalt: the tops of lava columns, six-sided, worn, and wet, going down into the sea like stairs.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 w = 0.2 * (vec2(noise(p * 0.013), noise(p * 0.013 + 7.0)) - 0.5);
  const float S = 52.0;
  vec4 h = hexes(p / S + w);
  float e = hexEdge(h.xy) * S;
  float id = hash2(floor(h.zw * 2.0 + 0.5));
  float tall = 0.6 * fbm3(h.zw * 0.16 + 3.0) + 0.4 * id;
  // A taller neighbor to the upper left puts this one in its shade.
  float shade = 0.0;
  for (int i = 0; i < 3; i++) {
    float a = i == 0 ? 3.1416 : i == 1 ? 4.18879 : 5.23599;
    vec2 n = vec2(cos(a), sin(a));
    vec4 k = hexes(p / S + w + n);
    float other = 0.6 * fbm3(k.zw * 0.16 + 3.0) + 0.4 * hash2(floor(k.zw * 2.0 + 0.5));
    float near = (0.5 - dot(h.xy, n)) * S;
    shade = max(shade, smoothstep(42.0 * max(other - tall, 0.0) + 1.0, 0.0, near) * step(tall, other));
  }
  float rough = fbm(p * 0.05 + 20.0 * id);
  vec2 lean = 0.5 * (hash22(floor(h.zw * 2.0 + 0.5) + 4.0) - 0.5);
  float light = 0.62 + 0.5 * (tall - 0.4) + dot(h.xy, lean) + 0.55 * (rough - 0.45);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.05, 0.5, light));
  col = mix(col, u_c2, smoothstep(0.4, 0.95, light));
  col = mix(col, u_c3, 0.5 * smoothstep(0.8, 1.15, light));
  // Weed, and pools that show the sky.
  col = mix(col, u_c4 * 0.7, 0.5 * smoothstep(0.5, 0.7, fbm3(p * 0.024 + 11.0)) * (1.0 - tall));
  float pool = smoothstep(0.42, 0.36, rough) * step(0.6, hash2(floor(h.zw * 2.0 + 0.5) + 9.0)) * smoothstep(3.0, 9.0, e);
  col = mix(col, u_c3 * 0.55, 0.7 * pool);
  col *= 1.0 - 0.72 * shade;
  col *= 0.16 + 0.84 * smoothstep(0.4, 3.6, e + 1.3 * (noise(p * 0.3) - 0.5));
  spark = u_c5 * 0.07 * smoothstep(1.2, 0.2, abs(e - 4.2)) * (1.0 - shade) * smoothstep(0.0, 0.5, -h.x - h.y) * noise(p * 0.1);
  return col;
}
` }
