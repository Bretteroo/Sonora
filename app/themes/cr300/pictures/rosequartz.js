// Rose Quartz: cloudy, cracked right through, and lit from the other side.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p / 170.0;
  vec2 w = vec2(fbm(q * 0.9 + 3.0), fbm(q * 0.9 + 9.0)) - 0.5;
  vec3 col = u_c1;
  // Planes within it, at three depths: each a facet's worth of brighter or deeper pink, with one edge that catches.
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    vec2 r = turn(q * (0.62 + 0.42 * f) + 0.5 * w + 4.0 * f, 0.5 + 0.9 * f);
    vec4 c = cells(r * vec2(0.62, 1.3), 1.0);
    float h = hash2(c.zw + 5.0 * f);
    vec2 e = r * vec2(0.62, 1.3) - c.zw - 0.5;
    float grad = dot(e, vec2(cos(TAU * h), sin(TAU * h)));
    col = mix(col, h < 0.5 ? u_c0 : u_c2, (0.5 - 0.1 * f) * smoothstep(-0.45, 0.6, grad));
    float edge = c.y - c.x;
    col = mix(col, u_c5, 0.62 * smoothstep(0.035, 0.0, edge) * smoothstep(0.35, 0.75, hash2(c.zw + 17.0)));
    col = mix(col, u_c3, 0.24 * smoothstep(0.2, 0.0, edge) * h);
  }
  float milk = fbm(q * 1.7 + 1.4 * w + 6.0);
  col = mix(col, u_c0, 0.5 * smoothstep(0.42, 0.75, milk));
  col = mix(col, u_c4, 0.3 * smoothstep(0.5, 0.8, fbm3(q * 0.8 + 20.0)));
  // Hairline cracks, bright where they are open.
  float crack = smoothstep(0.975, 0.997, vein(q * vec2(0.9, 1.5) + 0.6 * w + 2.0)) * smoothstep(0.4, 0.62, fbm3(q * 1.2 + 31.0));
  col = mix(col, u_c5, 0.8 * crack);
  spark = -vec3(0.02, 0.07, 0.06) * smoothstep(0.97, 0.99, vein((q + vec2(0.008, 0.012)) * vec2(0.9, 1.5) + 0.6 * w + 2.0)) * smoothstep(0.4, 0.62, fbm3(q * 1.2 + 31.0));
  return col;
}
` }
