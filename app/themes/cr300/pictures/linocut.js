// Linocut: a moon over plowed fields, cut in lino with one gouge, and the marks of it left in.
export default { kit: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 m = vec2(214.0, 118.0);
  float l = length(p - m);
  float ink = 0.7 + 0.35 * noise(p * 0.9) + 0.3 * (noise(p * 0.2) - 0.5);
  vec3 col = u_c1 * ink;
  float cut_ = 0.0;
  float hill = 262.0 + 26.0 * sin(p.x * 0.0085 + 0.6) + 9.0 * sin(p.x * 0.021);
  if (p.y < hill) {
    // The sky is gouged in rings about the moon, each cut starting and stopping where the hand did.
    float ring_ = l / 11.0;
    float k = floor(ring_);
    float a = atan(p.y - m.y, p.x - m.x);
    float many = floor(4.0 + k * 1.5);
    float v = a / TAU * many + hash1(k) * 7.0;
    float f = fract(v);
    float len_ = 0.72 + 0.2 * hash2(vec2(k, floor(v)));
    float taper = smoothstep(0.0, 0.1, f) * smoothstep(len_, len_ - 0.2, f);
    float w = (0.36 - 0.013 * k) * taper;
    if (l > 46.0) cut_ = smoothstep(0.06, -0.06, abs(fract(ring_) - 0.5) - max(w, 0.0) * 0.62 - 0.02 * noise(p * 0.3)) * step(0.02, w);
    if (l < 41.0) cut_ = 1.6 - 0.35 * step(0.62, noise(p * 0.075 + 4.0)) - 0.5 * step(38.6, l);
  } else {
    // Furrows, run over the hills to where they meet.
    float n = 0.0;
    float h2 = 322.0 - 22.0 * sin(p.x * 0.0075 + 2.0);
    float h3 = 384.0 + 20.0 * sin(p.x * 0.009 + 4.4);
    float top = hill;
    if (p.y > h2) { n = 1.0; top = h2; }
    if (p.y > h3) { n = 2.0; top = h3; }
    float d = p.y - top;
    float u;
    if (n < 0.5) u = (p.x - 640.0) / (26.0 + d) * 6.4;
    else if (n < 1.5) u = (p.x + 90.0) / (40.0 + d) * 7.0;
    else u = (p.x - 420.0) / (46.0 + d) * 6.0;
    float f = abs(fract(u) - 0.5);
    float w = 0.17 + 0.05 * noise(vec2(floor(u), d * 0.05));
    cut_ = smoothstep(0.04, -0.04, f - w) * smoothstep(2.0, 7.0, d) * step(0.12, noise(vec2(floor(u) * 3.0, d * 0.09)));
    cut_ = max(cut_, smoothstep(1.6, 0.8, abs(d - 0.6)));
    col = mix(u_c0, u_c1, 0.45) * ink;
    cut_ *= 0.8;
  }
  float light = 0.35 + 0.65 * smoothstep(640.0, 60.0, l);
  col = mix(col, u_c2 * (0.6 + 0.4 * ink), min(cut_, 1.0) * 0.9);
  spark = mix(u_c3, u_c4, step(1.05, cut_)) * (0.055 * min(cut_, 1.0) + 0.42 * max(cut_ - 1.0, 0.0)) * light;
  return col;
}
` }
