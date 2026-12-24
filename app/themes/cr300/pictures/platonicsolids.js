// Platonic Solids: there are five, and Euclid proved there cannot be a sixth. Plato gave four of them to
// fire, earth, air, and water, and the last to the heavens.
export default { kit: true, source: `
vec3 psTilt;
vec3 psTurn(vec3 v) {
  v.xy = turn(v.xy, psTilt.x);
  v.yz = turn(v.yz, psTilt.y);
  v.xy = turn(v.xy, psTilt.z);
  return v;
}
// The way each face looks out, of half the faces; the rest look the other way, but for the four of the first.
vec3 psFace(int i, float kind) {
  float k = float(i);
  if (kind < 0.5) return vec3(i == 0 || i == 1 ? 1.0 : -1.0, i == 0 || i == 2 ? 1.0 : -1.0, i == 0 || i == 3 ? 1.0 : -1.0) / 1.7320508;
  if (kind < 1.5) return i == 0 ? vec3(1.0, 0.0, 0.0) : i == 1 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
  if (kind < 2.5 || (kind > 3.5 && i < 4)) return vec3(1.0, i == 0 || i == 1 ? 1.0 : -1.0, i == 0 || i == 2 ? 1.0 : -1.0) / 1.7320508;
  if (kind < 3.5) {
    float s = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
    vec3 v = vec3(0.0, s, 1.6180340) / 1.9021130;
    return i < 2 ? v : i < 4 ? v.yzx : v.zxy;
  }
  float s = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
  vec3 v = vec3(0.0, s * 0.6180340, 1.6180340) / 1.7320508;
  return i < 6 ? v : i < 8 ? v.yzx : v.zxy;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec3 col = u_c0 * (0.99 + 0.012 * noise(p * 0.7));
  vec2 S = vec2(136.0, 122.0);
  vec2 g = p / S + vec2(0.08, 0.16);
  float row = floor(g.y);
  g.x += 0.5 * mod(row, 2.0);
  vec2 c = floor(g);
  float n = c.x + 7.0 * row;
  float kind = mod(n * 2.0 + row * 3.0 + 1.0, 5.0);
  vec2 h = hash22(vec2(n + 3.0, 5.0));
  float size = 40.0 + 9.0 * hash1(n + 8.0);
  vec2 q = ((fract(g) - 0.5) * S - 13.0 * (h - 0.5)) / size;
  // Two ways of holding each, neither with any face edge on to us.
  vec2 hold = h.y < 0.5 ? (kind < 0.5 || kind > 3.5 ? vec2(0.2, 0.35) : kind < 2.5 ? vec2(0.6, 0.8) : vec2(0.2, 0.53)) : (kind < 0.5 ? vec2(0.6, 0.8) : kind < 1.5 ? vec2(0.95, 1.0) : kind < 2.5 ? vec2(0.25, 1.3) : kind < 3.5 ? vec2(0.46, 0.53) : vec2(0.53, 0.94));
  psTilt = vec3(hold, TAU * hash1(n + 1.0));
  float out_ = kind < 0.5 ? 0.42 : kind < 1.5 ? 0.6 : kind < 2.5 ? 0.62 : kind < 3.5 ? 0.84 : 0.86;
  int many = kind < 0.5 ? 4 : kind < 1.5 ? 3 : kind < 2.5 ? 4 : kind < 3.5 ? 6 : 10;
  // The nearest two of the faces in front, and the nearest two behind, with how each one slopes.
  vec4 f1 = vec4(9.0);
  vec4 f2 = vec4(9.0);
  vec4 b1 = vec4(-9.0);
  vec4 b2 = vec4(-9.0);
  vec3 look = vec3(0.0);
  vec3 back = vec3(0.0);
  for (int i = 0; i < 10; i++) {
    if (i >= many) break;
    vec3 v = psTurn(psFace(i, kind));
    if (abs(v.z) < 0.004) v.z = 0.004;
    for (int j = 0; j < 2; j++) {
      if (j == 1) { if (kind < 0.5) break; v = -v; }
      vec2 s = -v.xy / v.z;
      vec4 z = vec4(out_ / v.z + dot(s, q), s, 0.0);
      if (v.z > 0.0) { if (z.x < f1.x) { f2 = f1; f1 = z; look = v; } else if (z.x < f2.x) f2 = z; }
      else { if (z.x > b1.x) { b2 = b1; b1 = z; back = v; } else if (z.x > b2.x) b2 = z; }
    }
  }
  float rim = (f1.x - b1.x) / length(f1.yz - b1.yz) * size;
  float shadow = smoothstep(1.35, 0.35, length((q - vec2(0.12, 0.2)) * vec2(1.0, 1.15)));
  col *= 1.0 - 0.05 * shadow;
  if (rim < 0.0) return col;
  vec3 hue = pal(1.0 + kind);
  float in_ = step(0.0, rim);
  // Glass: what is behind shows through what is in front.
  float a = 0.5 + 0.5 * dot(back, vec3(0.46, 0.6, 0.65));
  float b = 0.5 + 0.5 * dot(look, vec3(-0.46, -0.6, 0.65));
  vec3 glass = mix(u_c0, hue, 0.2 + 0.16 * a);
  glass = mix(glass, mix(hue, vec3(1.0), 0.25 + 0.6 * b), 0.42);
  col = mix(col, glass, in_);
  float e2 = (b1.x - b2.x) / length(b1.yz - b2.yz) * size;
  float e1 = (f2.x - f1.x) / length(f2.yz - f1.yz) * size;
  col = mix(col, mix(hue, u_c0, 0.35), 0.5 * in_ * hair(e2, 0.3));
  pen(col, spark, hue, in_ * hair(e1, 0.7), 0.16, p.x);
  pen(col, spark, hue, in_ * smoothstep(1.9, 1.1, rim), 0.16, p.x);
  return col;
}
` }
