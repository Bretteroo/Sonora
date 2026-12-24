// Delft: white tiles, a small blue thing on each: a boat, a bird, a tulip, a mill.
export default { kit: true, source: `
float deInk(vec2 q, float kind, out float wash) {
  // Drawn with a loaded brush: less than nothing is the line, and wash the paler blue laid inside it.
  float d = 9.0;
  wash = 9.0;
  if (kind < 1.0) {
    // A boat.
    float hull = max(length(q * vec2(0.62, 1.0) - vec2(0.0, -4.0)) - 14.0, -(q.y - 5.0));
    wash = min(hull, min(leaf(q, vec2(1.5, 4.0), vec2(4.0, -20.0), 8.0), 99.0));
    d = min(abs(hull) - 0.7, abs(q.x - 0.6 * sin(q.y * 0.1)) - 0.6 + 60.0 * step(6.0, abs(q.y + 9.0) - 7.5));
    d = min(d, abs(leaf(q, vec2(1.5, 4.0), vec2(4.0, -20.0), 8.0)) - 0.6);
    d = min(d, abs(leaf(q, vec2(-2.0, 3.0), vec2(-5.0, -12.0), 5.0)) - 0.6);
    for (int i = 0; i < 3; i++) d = min(d, seg(q, vec2(-22.0 + 6.0 * float(i), 13.0 + 3.0 * float(i)), vec2(20.0 - 8.0 * float(i), 13.0 + 3.0 * float(i))) - 0.6);
  } else if (kind < 2.0) {
    // A tulip.
    d = abs(q.x - 2.0 * sin(q.y * 0.08)) - 0.8 + 60.0 * step(12.0, abs(q.y - 8.0));
    float cup = min(leaf(q, vec2(0.0, -2.0), vec2(-6.0, -21.0), 5.6), min(leaf(q, vec2(0.0, -2.0), vec2(6.0, -21.0), 5.6), leaf(q, vec2(0.0, -2.0), vec2(0.0, -22.0), 5.0)));
    wash = min(cup, min(leaf(q, vec2(1.0, 18.0), vec2(15.0, -2.0), 3.4), leaf(q, vec2(1.0, 18.0), vec2(-14.0, 2.0), 3.4)));
    d = min(d, abs(wash) - 0.65);
  } else if (kind < 3.0) {
    // A mill.
    float body = max(abs(q.x) - 5.0 - 0.16 * (q.y + 4.0), max(-q.y - 4.0, q.y - 17.0));
    float cap = length(vec2(q.x, max(q.y + 4.0, 0.0) + (q.y + 4.0 < 0.0 ? -(q.y + 4.0) : 0.0))) - 5.2;
    wash = min(body, cap);
    d = abs(min(body, cap)) - 0.65;
    vec2 z = turn(q - vec2(0.0, -6.0), 0.5);
    vec2 a = abs(z);
    float arm = min(max(a.x - 0.7, a.y - 19.0), max(a.y - 0.7, a.x - 19.0));
    d = min(d, arm);
    vec2 s = a.x > a.y ? vec2(z.x * sign(z.x), z.y * sign(z.x)) : vec2(z.y * sign(z.y), -z.x * sign(z.y));
    float sail = box(s - vec2(12.0, 2.9), vec2(6.6, 2.3), 0.2);
    d = min(d, abs(sail) - 0.45);
    d = min(d, seg(q, vec2(-21.0, 17.6), vec2(21.0, 17.6)) - 0.7);
  } else {
    // A bird, on a sprig.
    float b = min(length(turn(q - vec2(0.0, -1.0), -0.35) * vec2(0.62, 1.0)) - 6.4, length(q - vec2(9.0, -8.5)) - 4.2);
    wash = min(b, leaf(q, vec2(-6.0, 1.0), vec2(-21.0, 8.0), 2.8));
    d = min(abs(wash) - 0.65, leaf(q, vec2(13.0, -8.8), vec2(18.5, -7.6), 1.2));
    d = min(d, length(q - vec2(10.2, -9.4)) - 0.9);
    d = min(d, seg(q, vec2(-19.0, 14.0), vec2(18.0, 10.5)) - 0.75);
    d = min(d, min(leaf(q, vec2(-10.0, 13.0), vec2(-15.0, 21.0), 2.4), min(leaf(q, vec2(6.0, 11.6), vec2(10.0, 20.0), 2.4), leaf(q, vec2(12.0, 11.0), vec2(20.0, 4.0), 2.2))));
    d = min(d, abs(leaf(q, vec2(4.0, -3.0), vec2(-9.0, 3.0), 3.0)) - 0.5);
  }
  return d;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float S = 84.0;
  vec2 g = (p + vec2(16.0, 9.0)) / S;
  vec2 c = floor(g);
  vec2 f = (fract(g) - 0.5) * S;
  vec2 h = hash22(c + 6.0);
  float glaze = fbm(p * 0.03 + 9.0 * h);
  vec3 col = mix(u_c0, u_c1, 0.3 + 0.7 * glaze + 0.3 * (h.x - 0.5));
  float wash;
  vec2 q = f * 1.02 + 0.7 * (vec2(noise(p * 0.2), noise(p * 0.2 + 5.0)) - 0.5);
  q.x *= h.y < 0.5 ? 1.0 : -1.0;
  float d = deInk(q, floor(hash2(c + 15.0) * 4.0), wash);
  float load = 0.6 + 0.4 * noise(p * 0.13 + 11.0);
  col = mix(col, u_c2, 0.62 * smoothstep(0.6, -0.8, wash) * (0.5 + 0.6 * glaze));
  col = mix(col, u_c3, smoothstep(0.55, -0.25, d) * load);
  spark = -vec3(0.12, 0.1, 0.03) * smoothstep(0.3, -0.4, d) * load * (1.0 - 0.7 * smoothstep(320.0, 420.0, p.x));
  // An ox-head in every corner.
  vec2 e = abs(f) - 0.5 * S + 1.0;
  e = -e;
  float horn = min(abs(length(e - vec2(10.5, 3.6)) - 5.2) - 0.8 + 40.0 * step(e.x - 9.0 - e.y, 0.0), abs(length(e - vec2(3.6, 10.5)) - 5.2) - 0.8 + 40.0 * step(e.y - 9.0 - e.x, 0.0));
  horn = min(horn, min(length(e - vec2(5.4, 5.4)) - 2.6, length(e - vec2(10.4, 10.4)) - 1.3));
  col = mix(col, u_c3, 0.85 * smoothstep(0.5, -0.3, horn) * load);
  float edge = 0.5 * S - max(abs(f.x), abs(f.y));
  col = mix(col, u_c4, 0.8 * smoothstep(1.3, 0.5, edge));
  col = mix(col, u_c5, 0.5 * smoothstep(1.0, 0.0, abs(edge - 2.2)));
  // Crazing.
  col = mix(col, u_c4, 0.2 * smoothstep(0.98, 0.998, vein(p * 0.05 + 20.0 * h)));
  return col;
}
` }
