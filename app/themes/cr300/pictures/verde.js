// Verde: serpentine, a green marble that was broken up in the ground and healed with white.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  vec2 q = turn(p, 0.5) / 120.0;
  vec2 w = vec2(fbm(q * 1.2 + 2.0), fbm(q * 1.2 + 8.0)) - 0.5;
  // Broken pieces, large and small.
  vec4 a = cells(q * vec2(0.9, 1.3) + 1.6 * w, 1.0);
  vec4 b = cells(q * 3.1 + 2.4 * w + 5.0, 1.0);
  float ea = a.y - a.x;
  float eb = b.y - b.x;
  float tone = hash2(a.zw + 3.0);
  vec3 col = mix(u_c0, u_c1, 0.2 + 0.8 * fbm3(q * 3.0 + 3.0 * w));
  col = mix(col, u_c2, 0.75 * smoothstep(0.5, 1.0, tone) * fbm3(q * 7.0 + 2.0 * w));
  col = mix(col, u_c4, 0.4 * smoothstep(0.66, 0.9, hash2(b.zw + 9.0)) * noise(q * 14.0));
  col *= 0.7 + 0.5 * smoothstep(0.0, 0.25, eb);
  float healed = smoothstep(0.35, 0.7, fbm3(q * 1.1 + 15.0));
  float line = smoothstep(0.045, 0.0, ea) * (0.25 + 0.75 * healed) + 0.4 * smoothstep(0.03, 0.0, eb) * healed * healed;
  col += u_c4 * 0.5 * smoothstep(0.16, 0.0, ea) * healed;
  spark = u_c3 * 0.3 * line * (0.4 + 0.8 * noise(p * 0.12));
  col += u_c5 * 0.01 * smoothstep(260.0, 0.0, abs(p.x * 0.8 + p.y - 250.0));
  return col;
}
` }
