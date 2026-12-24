// Synthwave: a road to nowhere in 1985: a grid of pink light running in under us from the edge of
// the world, hills drawn in wire, and the sun going down behind them in slices.
export default { fine: true, source: `
const float SW_EDGE = 250.0;
float swHill(vec2 g) {
  // Flat along the road, and heaped up to either side of it.
  float side = smoothstep(2.6, 8.5, abs(g.x));
  return side * (0.35 + 1.5 * noise(g * 0.42 + own(1.0)) + 0.5 * hash2(g + 5.0));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + vec2(0.0, 0.1 * g_pan.y);
  float y = q.y / SW_EDGE;
  vec3 col = mix(u_c0, u_c1, smoothstep(0.15, 1.0, y) * 0.85);
  col += u_c2 * 0.09 * smoothstep(0.55, 1.0, y) * step(y, 1.0);
  vec2 g = (p + 0.05 * g_pan) / 13.0;
  vec2 cell = floor(g);
  vec2 h = hash22(cell);
  spark += vec3(0.8, 0.85, 1.0) * 0.55 * step(0.93, h.x) * h.y * smoothstep(0.1, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0))) * smoothstep(0.75, 0.3, y) * (0.7 + 0.3 * sin(t * (1.0 + 2.0 * h.y) + 40.0 * h.x));
  // The sun, cut across by bars that are wider the lower they are, and go down it slowly.
  vec2 sun = vec2(556.0 + 0.1 * g_pan.x, 178.0);
  vec2 d = q - sun;
  float r = length(d);
  const float R = 108.0;
  float low = (d.y + 14.0) / R;
  float bar = fract(low * 5.2 - t * 0.05);
  float cut = smoothstep(0.0, 0.06, bar - 0.08 - 0.62 * clamp(low, 0.0, 1.0)) + step(low, 0.0);
  float disc = smoothstep(R + 0.8, R - 0.8, r) * min(cut, 1.0) * step(q.y, SW_EDGE);
  // (Yellow held down to the bound goes to olive: what is under it is orange, and the yellow goes past.)
  vec3 hot = mix(mix(u_c5, u_c3, 0.22), u_c2, smoothstep(-0.6, 0.7, d.y / R));
  col = mix(col, hot * mix(0.2, 0.26, smoothstep(-0.5, 0.8, d.y / R)), disc);
  spark += mix(hot, u_c3, smoothstep(0.2, -0.9, d.y / R)) * 0.15 * disc;
  col += u_c2 * 0.1 * exp(-max(r - R, 0.0) / 42.0) * step(q.y, SW_EDGE) * (1.0 - disc);
  float beat = 1.0 + 0.5 * u_move.w;
  // The ground: each row of the grid coming on, and past it the hills, row before row.
  float go = t * 1.7;
  float down = q.y - SW_EDGE;
  if (q.y > SW_EDGE - 92.0) {
    float seen = 0.0;
    for (int i = 0; i < 15; i++) {
      // From the nearest row back: what a near one hides, a far one does not show.
      float z = 1.05 + float(i) + 1.0 - fract(go);
      float id = float(i) + floor(go) + 1.0;
      float scale = 330.0 / z;
      float x = (p.x + 0.35 * g_pan.x - 400.0) / (0.36 * scale);
      float c = floor(x);
      float f = x - c;
      float ha = swHill(vec2(c, id));
      float hb = swHill(vec2(c + 1.0, id));
      float top = SW_EDGE + 0.62 * scale - mix(ha, hb, f) * 0.2 * scale;
      if (seen > 0.5) break;
      float dim = exp(-z * 0.12) * smoothstep(16.0, 10.0, z);
      float w = max(1.1, 2.1 / sqrt(z));
      float slope = (hb - ha) * 0.2 * scale / (0.36 * scale);
      float off = abs(q.y - top) / sqrt(1.0 + slope * slope);
      float line = exp(-off * off / (w * w)) + 0.17 * exp(-off / (4.0 + 7.0 / z));
      float ground = step(top, q.y);
      vec3 hue = mix(u_c2, u_c4, smoothstep(0.5, 2.6, mix(ha, hb, f)));
      col += hue * line * dim * 0.36 * beat;
      spark += hue * line * line * dim * 0.26 * beat;
      if (ground > 0.5) seen = 1.0;
    }
    if (down > 0.0) {
      float z = 330.0 * 0.62 / max(down, 0.5);
      float x = (p.x + 0.35 * g_pan.x - 400.0) * z / (0.36 * 330.0);
      float e = abs(fract(x + 0.5) - 0.5) * 0.36 * 330.0 / z;
      float road = smoothstep(5.0, 2.6, abs(x));
      float w = max(1.0, 2.0 / sqrt(max(z, 0.6)));
      float dim = exp(-z * 0.12);
      float line = (exp(-e * e / (w * w)) + 0.17 * exp(-e / (4.0 + 7.0 / z))) * road;
      col += u_c2 * line * dim * 0.36 * beat;
      spark += u_c2 * line * line * dim * 0.26 * beat;
      col = mix(col, col * 0.8 + u_c2 * 0.012, 0.5);
      // The sun in the polish of it.
      float glow = exp(-pow((p.x - sun.x) / (60.0 + 0.5 * down), 2.0)) * exp(-down / 90.0);
      col += mix(u_c2, u_c5, 0.5) * 0.085 * glow * (0.55 + 0.45 * noise(vec2(p.x * 0.02, down * 0.45 - t * 2.0)));
    }
  }
  col += u_c2 * 0.16 * exp(-abs(down) / 4.5) + u_c4 * 0.05 * exp(-abs(down) / 1.6);
  return col;
}
` }
