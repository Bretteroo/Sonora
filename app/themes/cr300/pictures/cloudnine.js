// Cloud Nine: above the clouds at sunup: bank behind bank of them, heaped and scalloped, rose
// where the sun gets at them and lilac in their hollows, the near ones sliding by under us.
export default { fine: true, source: `
// The heaped edge of one bank: how far below it the point is (less than nothing: above it), and in
// "face" which way the billow there faces. Where two billows meet the one runs into the other, so
// that no seam goes down from the notch between them.
float bank(vec2 q, float seed, out vec2 face) {
  float best = -1e3;
  float sum = 0.0;
  face = vec2(0.0);
  float c = floor(q.x);
  for (int i = -2; i <= 2; i++) {
    float k = c + float(i);
    vec2 h = hash22(vec2(k, seed));
    float R = 0.52 + 0.62 * h.x;
    vec2 at = vec2(k + 0.2 + 0.6 * h.y, 0.75 * (hash1(k * 1.7 + seed) - 0.5) + 0.25 * R);
    vec2 d = q - at;
    float rise = R * R - d.x * d.x;
    if (rise > 0.0) best = max(best, at.y + sqrt(rise));
    // How much of the point is this billow's: the nearer its middle, the more.
    float w = exp(-dot(d, d) / (R * R) * 3.6);
    face += w * d / R;
    sum += w;
  }
  face /= max(sum, 0.0001);
  return best - q.y;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float y = p.y / H;
  vec2 sun = vec2(596.0, 122.0) + 0.05 * g_pan;
  float r = distance(p, sun);
  vec3 col = mix(u_c0, u_c1, smoothstep(-0.05, 0.42, y));
  col = mix(col, u_c5, 0.75 * exp(-r / 120.0));
  col = mix(col, vec3(1.0, 0.99, 0.94), smoothstep(29.0, 27.0, r));
  // High thin cloud.
  float wisp = smoothstep(0.52, 0.85, fbm(vec2(p.x * 0.0032 - t * 0.005, p.y * 0.02) + own(4.0)));
  col = mix(col, u_c2, 0.55 * wisp * smoothstep(0.34, 0.05, y));
  // The banks, the nearest first: what one covers, those behind it need not be drawn for.
  vec3 heap = vec3(0.0);
  float left = 1.0;
  for (int i = 0; i < 7; i++) {
    if (left < 0.01) break;
    float f = 6.0 - float(i);
    float near = f / 6.0;
    float size = 25.0 + 92.0 * near * near;
    float level = 150.0 + 262.0 * pow(near, 1.35);
    float pace = 1.6 + 17.0 * near * near;
    vec2 q = vec2(p.x + (0.08 + 0.9 * near) * g_pan.x + t * pace, level + 0.3 * near * g_pan.y - p.y) / size;
    q.x += 13.0 * f + own(f).x;
    q.y += 0.22 * sin(q.x * 0.37 + f) + 0.1 * sin(t * 0.09 + q.x * 0.8 + 2.0 * f);
    if (q.y > 1.9) continue;
    // The edge is not cut with scissors: it is a little ragged, and the billows are lumpy.
    vec2 rough = vec2(noise(q * 5.0 + f), noise(q * 5.0 + 9.0 + f)) - 0.5;
    vec2 to;
    float in_ = bank(q + 0.13 * rough, 3.0 + f, to);
    float px = 1.2 / size;
    float body = smoothstep(-px, px, in_);
    if (body <= 0.0) continue;
    // Smaller heads all over the face of it.
    vec2 to2;
    float in2 = bank(vec2(q.x * 2.3 + 5.0, (q.y + 0.5) * 2.3) + 0.3 * rough, 23.0 + f, to2);
    float front = smoothstep(-0.05, 0.12, in2);
    vec2 to3;
    float in3 = bank(vec2(q.x * 1.9 + 11.0, (q.y + 1.15) * 1.9) + 0.3 * rough, 41.0 + f, to3);
    float front2 = smoothstep(-0.05, 0.12, in3);
    vec2 n = mix(mix(to, to2 * 0.85, front), to3 * 0.85, front2) + 0.5 * rough;
    float edge = mix(mix(in_, in2 / 2.3, front), in3 / 1.9, front2);
    // Lit from the sun: its side of each head is pale, the other rose, and the hollows lilac.
    vec2 toward = normalize(vec2(sun.x - p.x, p.y - sun.y) + 0.001);
    float lit = clamp(0.52 + 0.62 * dot(n, normalize(vec2(0.8 * toward.x, 0.8))), 0.0, 1.0);
    lit *= 0.55 + 0.45 * smoothstep(0.75, 0.0, edge);
    vec3 puff = mix(u_c4, u_c3, smoothstep(0.05, 0.42, lit));
    puff = mix(puff, u_c2, smoothstep(0.36, 0.82, lit));
    // Mist gathers at the foot of each bank, before the next.
    puff = mix(puff, mix(u_c1, u_c3, 0.4), 0.45 * smoothstep(0.7, 1.9, in_) + 0.4 * (1.0 - near) * (1.0 - near));
    heap += left * body * puff;
    left *= 1.0 - body;
  }
  col = heap + left * col;
  spark = vec3(0.12, 0.1, 0.06) * exp(-r / 190.0);
  return col;
}
` }
