// Impossible: square beams that go over one another and under one another in a way no beams could: follow any
// corner round, and it does not come back to where it was. Color runs along them.
export default { fine: true, source: `
vec3 ringOf(float k) {
  k = mod(k, 5.0);
  float i = floor(k);
  return mix(pal(i + 1.0), pal(mod(i + 1.0, 5.0) + 1.0), smoothstep(0.0, 1.0, fract(k)));
}
vec3 beams(vec2 q, float t) {
  const float G = 118.0;
  const float WI = 22.0;
  vec2 n1 = vec2(-0.5, 0.8660254);
  vec2 n2 = vec2(-0.5, -0.8660254);
  vec3 s = vec3(q.x, dot(q, n1), dot(q, n2)) / G + vec3(0.0, 0.0, 0.5 + 0.24 * sin(0.42 * t));
  vec3 id = floor(s + 0.5);
  vec3 f = (s - id) * G;
  vec3 on = step(abs(f), vec3(WI));
  // Each goes over the next and under the one before.
  float w = -1.0;
  if (on.x > 0.5 && on.z < 0.5) w = 0.0;
  if (on.y > 0.5 && on.x < 0.5) w = 1.0;
  if (on.z > 0.5 && on.y < 0.5) w = 2.0;
  // Where all three meet, each is on top of the next as far as the middle.
  if (on.x * on.y * on.z > 0.5) {
    vec3 h = f.x + f.y + f.z > 0.0 ? f : -f;
    w = h.x > h.y ? (h.x > h.z ? 1.0 : 0.0) : (h.y > h.z ? 2.0 : 0.0);
  }
  if (w < -0.5) {
    float back = min(abs(f.x), min(abs(f.y), abs(f.z)));
    return mix(u_c0 * vec3(0.9, 0.9, 0.95), u_c0, smoothstep(WI, WI + 26.0, back));
  }
  float g = w < 0.5 ? f.x : w < 1.5 ? f.y : f.z;
  float k = w < 0.5 ? id.x : w < 1.5 ? id.y : id.z;
  vec2 n = w < 0.5 ? vec2(1.0, 0.0) : w < 1.5 ? n1 : n2;
  float face = step(0.0, g);
  vec3 ink = ringOf(0.0042 * dot(q, vec2(-n.y, n.x)) - 0.3 * t + 1.7 * w + 0.6 * k);
  // Lit from above: each beam shows two of the three sides a cube would.
  float tone = w < 0.5 ? (face > 0.5 ? 0.42 : 0.0) : w < 1.5 ? (face > 0.5 ? 0.0 : 1.0) : (face > 0.5 ? 1.0 : 0.42);
  vec3 col = mix(ink * vec3(0.78, 0.72, 0.88), mix(ink, vec3(1.0), 0.5), tone);
  float under = w < 0.5 ? abs(f.z) : w < 1.5 ? abs(f.x) : abs(f.y);
  col *= 1.0 - 0.26 * exp(-max(under - WI, 0.0) / 8.0);
  float edge = min(abs(g), WI - abs(g));
  // A run of light along each.
  float run = pow(0.5 + 0.5 * sin(0.011 * dot(q, vec2(-n.y, n.x)) - 1.9 * t + 2.1 * k + 1.3 * w), 8.0);
  col = mix(col, vec3(1.0), 0.45 * run);
  return mix(col, vec3(1.0), 0.6 * exp(-edge * edge / 0.7));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p - vec2(400.0, 225.0) + 0.4 * g_pan;
  q = turn(q, 0.1 + 0.05 * sin(0.05 * t));
  // The lattice goes by.
  q += vec2(0.5, 0.8660254) * 8.0 * t;
  vec3 col = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    col += 0.25 * beams(q + (vec2(mod(f, 2.0), floor(f * 0.5)) - 0.5) * 0.42, t);
  }
  // Toward plain paper behind the song's words.
  float words = 0.38 * (1.0 - u_page.x) * smoothstep(345.0, 440.0, p.x) * smoothstep(62.0, 112.0, p.y) * smoothstep(384.0, 344.0, p.y);
  return mix(col, u_c0, words);
}
` }
