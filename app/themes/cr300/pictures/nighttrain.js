// Night Train: by the window of a train after midnight: the moon keeping up with us, hills and the
// lamps of villages going by behind, the wires dipping and rising from pole to pole, and our own
// carriage lamp hanging faint in the glass.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // The carriage rocks a little on the joints of the rail.
  float jolt = 0.8 * sin(t * 7.3) * smoothstep(0.55, 0.8, noise(vec2(t * 0.8, 3.0)));
  vec2 q = p + vec2(0.06 * g_pan.x, 0.1 * g_pan.y + jolt);
  float go = t * 58.0;
  const float LAND = 292.0;
  vec3 col = mix(u_c0, u_c1, 0.2 + 0.95 * smoothstep(0.0, LAND, q.y));
  vec2 moon = vec2(566.0 + 6.0 * sin(t * 0.04), 92.0);
  float r = distance(q, moon);
  float cloud = smoothstep(0.46, 0.78, fbm(vec2(q.x * 0.0047 + go * 0.0007, q.y * 0.015) + own(1.0)));
  col += u_c3 * (0.075 * exp(-r / 60.0) + 0.03 * exp(-r / 190.0)) * (0.7 + 0.7 * cloud);
  col = mix(col, mix(u_c1, u_c3, 0.14) * (0.4 + 0.6 * exp(-r / 150.0)), 0.5 * cloud);
  float disc = smoothstep(22.6, 21.4, r) * (1.0 - 0.62 * cloud);
  col = mix(col, u_c3 * 0.2, disc);
  spark += mix(u_c3, u_c2, 0.18) * 0.62 * disc * (0.7 + 0.3 * smoothstep(0.62, 0.38, fbm3((q - moon) * 0.075 + 3.0)));
  vec2 g = q / 14.0;
  vec2 cell = floor(g);
  vec2 h = hash22(cell);
  spark += u_c3 * 0.4 * step(0.92, h.x) * h.y * smoothstep(0.1, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0))) * (1.0 - cloud) * smoothstep(240.0, 120.0, q.y) * smoothstep(40.0, 130.0, r);
  // Hills at three distances, each going by at its own pace, with here a farm and there a village.
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float pace = 0.045 + 0.1 * f + 0.09 * f * f;
    float x = q.x + go * pace + 500.0 * f + (0.1 + 0.2 * f) * g_pan.x;
    float top = LAND - 46.0 + 27.0 * f - (52.0 - 13.0 * f) * (fbm3(vec2(x * (0.0045 + 0.0025 * f), 3.0 + 5.0 * f)) - 0.42);
    top -= (3.0 + 5.0 * f) * smoothstep(0.5, 0.72, noise(vec2(x * (0.045 + 0.02 * f), 9.0 + f)));
    float in_ = smoothstep(top - 0.8, top + 0.8, q.y);
    vec3 land = mix(u_c1 * 0.42, u_c4, 0.35 + 0.32 * f) * (0.75 + 0.5 * smoothstep(40.0, 0.0, q.y - top));
    col = mix(col, land, in_);
    spark *= 1.0 - in_;
    float size = 11.0 + 9.0 * f;
    vec2 c = vec2(x, q.y - top) / size;
    vec2 id = floor(c);
    vec2 m = hash22(id + 7.0 * f);
    float town = smoothstep(0.42, 0.6, noise(vec2(id.x * size * 0.0062, 21.0 + f)));
    float lamp = step(0.62, m.x) * town * step(0.4, id.y) * step(id.y, 3.5) * in_;
    vec2 e = (fract(c) - 0.25 - 0.5 * hash22(id + 19.0)) * size;
    float w = 0.9 + 0.5 * f;
    vec3 hue = m.y < 0.84 ? u_c2 : m.y < 0.95 ? u_c3 : u_c5;
    vec2 b = min(fract(c), 1.0 - fract(c));
    float room = smoothstep(0.0, 0.24, min(b.x, b.y));
    col += hue * lamp * (0.3 * exp(-dot(e, e) / (w * w)) + 0.075 * room * exp(-length(e) / (2.6 + 1.6 * f)));
    spark += hue * lamp * 0.62 * exp(-dot(e, e) / (0.7 * w * w));
  }
  // A river or a lake now and then, with the moon in it.
  float wx = q.x + go * 0.42;
  float water = smoothstep(0.56, 0.62, noise(vec2(wx * 0.0016 + 3.0, 31.0)));
  float bank = 338.0 + 5.0 * noise(vec2(wx * 0.02, 1.0));
  float lake = water * smoothstep(bank - 1.0, bank + 1.0, q.y) * smoothstep(384.0, 380.0, q.y);
  float chop = noise(vec2(q.x * 0.06 + t * 0.4, q.y * 0.6 - t));
  col = mix(col, u_c1 * 0.42 + u_c3 * 0.13 * exp(-pow((q.x - moon.x) / 34.0, 2.0)) * smoothstep(0.4, 0.8, chop), 0.9 * lake);
  // The near bank: grass and brush, gone to streaks.
  float nx = q.x + go * 3.4 + 0.9 * g_pan.x;
  float brush = 392.0 - 26.0 * noise(vec2(nx * 0.0085, 5.0)) - 9.0 * noise(vec2(nx * 0.031, 8.0));
  float near = smoothstep(brush - 3.0, brush + 5.0, q.y);
  float streak = noise(vec2(nx * 0.011, q.y * 0.42)) * 0.6 + 0.4 * noise(vec2(nx * 0.03, q.y * 0.9));
  col = mix(col, u_c4 * (0.5 + 0.8 * streak) + u_c2 * 0.012 * streak, near);
  spark *= 1.0 - near;
  // The poles, a pair of seconds apart, and the wires between: down in the middle of each span and
  // up again to the next.
  const float SPAN = 560.0;
  float wirex = q.x + go * 4.3 + 0.9 * g_pan.x;
  float u = fract(wirex / SPAN);
  float sag = 4.0 * u * (1.0 - u);
  float wires = 0.0;
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    float y = 58.0 + 23.0 * f + (62.0 - 4.0 * f) * sag + 1.5 * sin(t * 1.3 + f);
    wires = max(wires, smoothstep(1.35, 0.35, abs(q.y - y)));
  }
  col = mix(col, u_c0 * 0.55, 0.85 * wires);
  spark *= 1.0 - 0.8 * wires;
  float pole = (fract(wirex / SPAN + 0.5) - 0.5) * SPAN;
  // It passes too quickly to be seen sharp.
  float blur = 5.0 + 5.0 * u_page.z;
  float post = smoothstep(4.0 + blur, 4.0 - 0.6 * blur, abs(pole)) * step(36.0, q.y);
  float arm = smoothstep(24.0 + blur, 24.0 - blur, abs(pole)) * smoothstep(3.0, 1.5, min(abs(q.y - 60.0), abs(q.y - 106.0)));
  col = mix(col, u_c0 * 0.5, 0.92 * max(post, arm));
  spark *= 1.0 - 0.9 * max(post, arm);
  // In the glass: the lamp over the seat, its shade, and a breath of mist low down.
  vec2 l = p - vec2(708.0, 96.0) + 0.15 * g_pan;
  float shade = max(abs(l.x) - 21.0 - 0.45 * (l.y + 12.0), abs(l.y) - 13.0);
  float ghost = smoothstep(2.5, -2.5, shade);
  col += u_c2 * (0.055 * ghost + 0.05 * exp(-length(l * vec2(0.8, 1.0)) / 48.0) + 0.02 * exp(-length(l - vec2(0.0, 60.0)) / 90.0));
  col += u_c3 * 0.012 * smoothstep(330.0, 450.0, p.y) * (0.5 + 0.5 * fbm3(p * 0.012));
  // Now and then a lamp by the line goes past close to.
  float pass_ = fract(t / 9.5 + 0.2);
  vec2 s = p - vec2(900.0 - 9000.0 * (pass_ - 0.02), 236.0 + 60.0 * hash1(floor(t / 9.5 + 0.2)));
  float flare = exp(-abs(s.y) / 13.0) * exp(-abs(s.x) / 170.0);
  col += u_c2 * 0.2 * flare;
  spark += u_c2 * 0.3 * exp(-abs(s.y) / 3.5) * exp(-abs(s.x) / 110.0);
  return col;
}
` }
