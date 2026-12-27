// Azulejos: a wall of painted tiles, all of them the same one, set any way round: and as the music
// goes, they turn in their places, a wave of them at a time, and every time the wall has another
// pattern on it.
export default { fine: true, source: `
const float AZ = 82.0;
// The tile as it was painted, q from -1 to 1 each way: how much of the strong blue (x), of the thin
// wash (y), and of the yellow (z). Its two kinds of corner are what the patterns come from.
vec3 painted(vec2 q) {
  float e = 1.2 / AZ * 2.0;
  vec3 ink = vec3(0.0);
  // Corners of the one kind: a quarter of a great ring, banded and scalloped.
  for (int i = 0; i < 2; i++) {
    vec2 c = i == 0 ? vec2(1.0) : vec2(-1.0);
    vec2 d = q - c;
    float r = length(d);
    float a = atan(abs(d.y), abs(d.x));
    ink.x = max(ink.x, smoothstep(e, -e, abs(r - 1.0) - 0.055));
    ink.y = max(ink.y, smoothstep(e, -e, abs(r - 0.845) - 0.085));
    ink.x = max(ink.x, smoothstep(e, -e, abs(r - 0.73) - 0.016));
    float s = a / 1.5708 * 6.0;
    float x = (fract(s) - 0.5) / 6.0 * 1.5708;
    ink.x = max(ink.x, smoothstep(e, -e, length(vec2(x * 0.845, r - 0.845)) - 0.038));
    float scallop = r - 0.6 - 0.075 * abs(cos(s * 3.14159));
    ink.x = max(ink.x, smoothstep(e, -e, abs(scallop) - 0.014));
    // Inside it, leaves standing out from the corner.
    float t2 = a / 1.5708 * 3.0;
    float y = (fract(t2) - 0.5) / 3.0 * 1.5708;
    float leaf = length(vec2(y * r / 0.085, (r - 0.36) / 0.2)) - 1.0;
    ink.x = max(ink.x, smoothstep(e * 5.0, -e * 5.0, leaf) * (0.55 + 0.45 * step(0.0, y)));
    ink.z = max(ink.z, smoothstep(e, -e, r - 0.12));
    ink.x = max(ink.x, smoothstep(e, -e, abs(r - 0.135) - 0.016));
  }
  // Corners of the other: a quarter of a flower.
  for (int i = 0; i < 2; i++) {
    vec2 c = i == 0 ? vec2(1.0, -1.0) : vec2(-1.0, 1.0);
    vec2 d = q - c;
    float r = length(d);
    float a = atan(abs(d.y), abs(d.x)) / 1.5708 * 2.0;
    float s = abs(fract(a) - 0.5) * 2.0;
    float edge = 0.5 * (0.6 + 0.4 * sqrt(max(1.0 - s * s, 0.0)));
    ink.y = max(ink.y, smoothstep(e, -e, r - edge) * (0.45 + 0.55 * smoothstep(0.45, 0.15, r)));
    ink.x = max(ink.x, smoothstep(e, -e, abs(r - edge) - 0.017));
    ink.x = max(ink.x, 0.9 * smoothstep(e, -e, s * r * 0.4 - 0.012) * step(r, edge * 0.86) * step(0.15, r));
    ink.z = max(ink.z, smoothstep(e, -e, r - 0.15));
    ink.x = max(ink.x, smoothstep(e, -e, abs(r - 0.17) - 0.016));
  }
  // Between them, down the middle, a leaf each way and a bud where they meet.
  vec2 m = vec2(q.x + q.y, q.x - q.y) * 0.7071;
  float vane = max(length(m - vec2(0.0, 0.26)), length(m + vec2(0.0, 0.26))) - 0.36;
  ink.y = max(ink.y, smoothstep(e, -e, vane) * 0.8);
  ink.x = max(ink.x, smoothstep(e, -e, abs(vane) - 0.013));
  ink.x = max(ink.x, smoothstep(e, -e, length(m) - 0.06));
  ink.z *= 1.0 - ink.x;
  return ink;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 q = p + 0.4 * g_pan + vec2(17.0, 21.0);
  vec2 g = q / AZ;
  vec2 c = floor(g);
  vec2 f = (fract(g) - 0.5) * 2.0;
  // The waves: out from the cover, one after another, slowly; each turns every tile it passes a
  // quarter round, or half, as chance has it.
  vec2 from = mix(u_ring.xy, u_art.xy, u_move.x);
  float far = distance((c + 0.5) * AZ - 0.4 * g_pan - vec2(17.0, 21.0), from) / 108.0;
  float clock = t * 0.11 - 0.115 * far + 0.02 * hash2(c + 3.0);
  float n = floor(clock);
  float s = fract(clock);
  // Which way it is set after so many waves: summed over the last eight, and before that by lot.
  float way = floor(4.0 * hash2(c + floor(n / 8.0) * 3.0 + 5.0));
  for (int i = 0; i < 8; i++) {
    float k = float(i);
    if (k > mod(n, 8.0) - 0.5) break;
    way += 1.0 + step(0.7, hash2(c + (floor(n / 8.0) * 8.0 + k) * 1.7));
  }
  float go = smoothstep(0.0, 1.0, clamp(s / 0.075, 0.0, 1.0));
  // The turn comes at the start of the wave's time: so what stands now is what was turned to.
  float lift = 4.0 * go * (1.0 - go);
  float angle = 1.5708 * (way + (go - 1.0) * (1.0 + step(0.7, hash2(c + (n - 1.0) * 1.7))));
  float big = 1.0 - 0.09 * lift;
  vec2 e = turn(f, angle) / big;
  float edge = max(abs(e.x), abs(e.y));
  // The wall behind, and the grout.
  vec3 col = mix(u_c1, vec3(0.78, 0.76, 0.72), 0.45) * (0.95 + 0.08 * noise(q * 0.6));
  float in_ = smoothstep(0.985 + 0.012, 0.985 - 0.012, edge);
  if (in_ > 0.0) {
    // The brush was never quite as full in one place as in another, nor the hand quite steady.
    vec2 b = e + 0.012 * (vec2(noise(e * 5.0 + 7.0 * c), noise(e * 5.0 + 7.0 * c + 9.0)) - 0.5);
    vec3 ink = painted(b);
    float full = 0.62 + 0.55 * noise(e * 3.3 + 11.0 * c) - 0.12 * noise(e * 14.0 + c);
    float h = hash2(c + 41.0);
    vec3 look = mix(u_c0, u_c1, 0.25 * h + 0.1 * noise(e * 2.0 + c));
    look = mix(look, u_c3, 0.62 * ink.y * full);
    look = mix(look, u_c4, 0.92 * ink.z);
    look = mix(look, u_c2, clamp(ink.x * full * 1.12, 0.0, 0.96));
    // The glaze: rounded over at the edge, with fine cracks, each tile holding its own bit of window.
    look *= 1.0 - 0.13 * smoothstep(0.93, 0.985, edge);
    float craze = abs(noise(e * 7.0 + 17.0 * c) - 0.5);
    look *= 1.0 - 0.07 * smoothstep(0.02, 0.0, craze) * step(0.55, h);
    float tilt = (hash2(c + 7.0) - 0.5) * 260.0;
    float sheen = p.x * 0.7 + p.y + tilt + 150.0 * lift;
    look = mix(look, u_c5, 0.4 * smoothstep(0.0, 34.0, sheen - 260.0) * smoothstep(0.0, 34.0, 420.0 - sheen));
    look = mix(look, u_c5, 0.55 * smoothstep(0.955, 0.93, edge) * smoothstep(0.88, 0.925, edge) * step(0.0, dot(f, vec2(-0.6, -0.8)) - 0.45));
    col = mix(col, look, in_);
  }
  return mix(col, u_c0, 0.62 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
