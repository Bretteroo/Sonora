// Portoro: black marble with gold in it, from the headland over Portovenere.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  vec2 q = turn(p, 0.36) / 170.0;
  vec2 w = vec2(fbm(q * vec2(0.8, 1.7) + 3.0), fbm(q * vec2(0.8, 1.7) + 9.0)) - 0.5;
  vec3 col = mix(u_c0, u_c1, smoothstep(0.25, 0.75, fbm3(q * 3.0 + 2.0 * w)));
  // The gold lies in seams along the bed of the stone, thick in some and only a thread in others.
  float lines = 0.0;
  float dust = 0.0;
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    vec2 r = vec2(q.x * (0.4 + 0.3 * f), q.y * (1.1 + 0.8 * f)) + (0.6 + 0.3 * f) * w + 17.0 * f;
    float v = vein(r);
    float rich = smoothstep(0.36, 0.68, fbm3(q * vec2(0.7, 1.5) + 5.0 * f + 30.0));
    lines += smoothstep(0.985 - 0.06 * rich, 0.995, v) * (0.35 + 0.65 * rich) * (1.0 - 0.2 * f);
    dust += smoothstep(0.7, 0.98, v) * rich * (1.0 - 0.25 * f);
  }
  float grain = noise(p * 0.55) * noise(p * 0.21 + 4.0);
  col += u_c2 * 0.9 * dust * smoothstep(0.08, 0.45, grain);
  spark = mix(u_c4, u_c3, smoothstep(0.2, 0.6, grain)) * 0.62 * min(lines, 1.2) * (0.35 + 1.1 * grain) + u_c5 * 0.05 * lines;
  col += u_c5 * 0.008 * smoothstep(240.0, 0.0, abs(p.x * 0.7 + p.y - 230.0));
  return col;
}
` }
