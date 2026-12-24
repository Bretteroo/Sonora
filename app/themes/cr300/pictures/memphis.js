// Memphis: Milan, 1981: squiggles, grids, and half a circle, and nobody asked what they were for.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = u_c0;
  const float S = 116.0;
  vec2 g = p / S + vec2(0.24, 0.47);
  vec2 c0 = floor(g);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = c0 + vec2(float(x), float(y));
    vec2 h = hash22(c + 2.0);
    vec2 k = hash22(c + 37.0);
    vec2 e = turn((g - c - 0.5 - 0.42 * (h - 0.5)) * S, TAU * k.x);
    vec3 hue = k.y < 0.27 ? u_c1 : k.y < 0.52 ? u_c2 : k.y < 0.78 ? u_c3 : u_c4;
    float kind = floor(h.y * 7.0);
    float d = 99.0;
    float ink = 0.0;
    float shade = 99.0;
    if (kind < 1.0) { d = max(length(e) - 25.0, e.y); shade = max(length(e - vec2(4.0, 5.0)) - 25.0, e.y - 5.0); }
    else if (kind < 2.0) { vec2 z = e; z.y -= 6.0 * sin(z.x * 0.26); d = max(abs(z.y) - 3.0, abs(z.x) - 33.0); }
    else if (kind < 3.0) { d = max(abs(e.x) * 0.866 + e.y * 0.5, -e.y) - 13.0; shade = max(abs(e.x - 4.0) * 0.866 + (e.y - 4.0) * 0.5, -e.y + 4.0) - 13.0; }
    else if (kind < 4.0) { ink = step(max(abs(e.x), abs(e.y)), 21.0) * max(step(mod(e.x + 21.0, 7.0), 1.1), step(mod(e.y + 21.0, 7.0), 1.1)); }
    else if (kind < 5.0) { d = abs(length(e) - 15.0) - 4.2; }
    else if (kind < 6.0) { float z = abs(fract(e.x / 15.0) - 0.5) * 15.0; ink = step(abs(e.y - z + 3.7), 1.5) * step(abs(e.x), 34.0); }
    else { d = box(e, vec2(24.0, 8.0), 8.0); shade = box(e - vec2(4.0, 4.0), vec2(24.0, 8.0), 8.0); }
    if (shade < 0.0) { col = mix(col, u_c5, 0.62); spark = -vec3(0.12); }
    if (d < 0.0) { col = hue; spark = vec3(0.0); }
    if (ink > 0.5) { col = mix(col, u_c5, 0.75); spark = -vec3(0.14); }
  }
  // The short dashes of Bacterio, on what is left.
  vec4 s = cells(p / 21.0, 1.0);
  vec2 z = turn((p / 21.0 - s.zw - 0.5 - hash22(s.zw) + 0.5) * 21.0, TAU * hash2(s.zw + 3.0));
  float plain = step(length(col - u_c0), 0.01);
  float dash = step(box(z, vec2(4.2, 1.2), 1.2), 0.0) * step(0.4, hash2(s.zw + 11.0)) * plain;
  col = mix(col, u_c5, 0.7 * dash);
  spark -= 0.12 * dash;
  spark *= 1.0 - 0.7 * smoothstep(310.0, 420.0, p.x);
  return col;
}
` }
