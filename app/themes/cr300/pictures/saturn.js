// Rings of Saturn: over the pole of it, the rings lying below us in their thousands about the wheel's
// own middle, the great gap in them where the lists begin, the planet's shadow across them, and a
// small moon in the gap raising waves on both its shores as it goes.
export default { fine: true, source: `
float ringlets(float r) {
  // How much ice there is at a distance: broad belts, bands in them, and grooves in those.
  float a = noise(vec2(r * 0.011, 3.0));
  float b = noise(vec2(r * 0.052, 7.0));
  float c = noise(vec2(r * 0.21, 11.0));
  float d = noise(vec2(r * 0.72, 15.0));
  return clamp(0.3 + 0.75 * a * (0.55 + 0.55 * b) + 0.34 * (c - 0.5) + 0.24 * (d - 0.5), 0.0, 1.0);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  // They all go round, and round further when the wheel is turned; the inner ones quicker, ringlet
  // by ringlet.
  float mine = floor(r / 7.0) * 7.0 + 3.5;
  float b = mod(a + 0.012 * t * pow(ARC / max(mine, 60.0), 1.5) + 0.03 * u_move.y, TAU);
  const float GAP0 = 638.0;
  const float GAP1 = 672.0;
  // The moon, and the wave it draws after it in each shore: ahead of it on the inner, behind on the outer.
  float moon = mod(0.02 * t + 0.03 * u_move.y + 3.0, 1.5) - 0.75;
  float past = (a + moon);
  float in_wave = 4.6 * sin(past * 92.0) * exp(-max(past, 0.0) * 6.5) * smoothstep(-0.004, 0.02, past);
  float out_wave = 4.6 * sin(past * 74.0) * exp(min(past, 0.0) * 5.5) * smoothstep(0.004, -0.02, past);
  float shore0 = GAP0 + in_wave;
  float shore1 = GAP1 + out_wave;
  float rr = r < 655.0 ? r - in_wave * exp(-(GAP0 - r) / 20.0) * step(r, 655.0) : r - out_wave * exp(-(r - GAP1) / 20.0);
  float ice = ringlets(rr);
  float there = smoothstep(262.0, 300.0, r) * (1.0 - smoothstep(shore0 - 0.8, shore0 + 0.8, r) * smoothstep(shore1 + 0.8, shore1 - 0.8, r));
  there *= 1.0 - 0.85 * smoothstep(2.2, 1.2, abs(r - 806.0)) - 0.5 * smoothstep(1.3, 0.6, abs(r - 446.0));
  there *= smoothstep(1012.0, 1000.0, r) * mix(1.0, 0.35, smoothstep(520.0, 300.0, r));
  // Clumps in them, drawn out long, and ghostly spokes over the brightest belt.
  float clump = noise(vec2(b * 34.0, r * 0.16)) * 0.6 + noise(vec2(b * 110.0, r * 0.45)) * 0.4;
  float spoke = smoothstep(0.62, 0.85, noise(vec2((a + 0.012 * t + 0.03 * u_move.y) * 17.0 + 0.004 * r, 2.0 + t * 0.03))) * smoothstep(470.0, 540.0, r) * smoothstep(640.0, 600.0, r);
  vec3 hue = mix(u_c2, u_c1, smoothstep(0.25, 0.75, ice));
  hue = mix(hue, u_c4, 0.35 * smoothstep(720.0, 960.0, r) * (1.0 - ice));
  float lit = there * ice * (0.72 + 0.5 * clump) * (1.0 - 0.3 * spoke);
  // The light comes low over them, so half of every ringlet's edge is bright.
  float edge = clamp((ringlets(rr + 0.9) - ice) * 5.0, -0.5, 1.0);
  vec3 col = u_c0;
  col += hue * 0.2 * lit * (1.0 + 0.8 * edge) * (1.0 + 0.4 * u_move.w);
  spark += u_c3 * 0.12 * lit * max(edge, 0.0) * smoothstep(0.5, 0.9, ice);
  // Stars through the gaps and beyond.
  vec2 g = p / 9.0;
  vec2 cell = floor(g);
  vec2 h = hash22(cell);
  spark += u_c3 * 0.5 * step(0.9, h.x) * h.y * smoothstep(0.14, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0))) * (1.0 - smoothstep(0.02, 0.12, there * ice));
  // A glitter in the ice itself.
  vec2 e = floor(vec2(b * mine, r) / 2.4);
  spark += u_c3 * 0.4 * step(0.988, hash2(e)) * lit * pow(0.5 + 0.5 * sin(t * (1.0 + 2.0 * hash2(e + 3.0)) + 40.0 * hash2(e + 7.0)), 3.0);
  // The planet's shadow, a long dark band with a soft edge, swinging as the season does.
  float sun = 0.42 + 0.16 * sin(t * 0.017);
  vec2 way = vec2(-cos(sun), sin(sun));
  float along = dot(d, way);
  float off = abs(dot(d, vec2(-way.y, way.x)));
  float shade = smoothstep(0.0, 60.0, along) * smoothstep(262.0, 238.0, off + 0.02 * along);
  col *= 1.0 - 0.93 * shade;
  spark *= 1.0 - shade;
  // The planet: its pole toward us, belt round belt, and the jet about the pole.
  if (r < 268.0) {
    float z = sqrt(max(1.0 - r * r / (262.0 * 262.0), 0.0));
    float six = 1.0 + 0.025 * cos(6.0 * (a + 0.02 * t));
    float lat = r / 262.0 * mix(six, 1.0, smoothstep(0.2, 0.6, r / 262.0));
    float belt = 0.5 + 0.32 * sin(lat * 26.0) + 0.22 * sin(lat * 61.0 + 1.0) + 0.2 * (fbm3(vec2(a * 3.0 + 0.1 * t + 2.0 * lat, lat * 9.0)) - 0.5);
    float day = clamp(0.35 + dot(normalize(vec3(d / 262.0, z + 0.05)), normalize(vec3(-way, 0.42))), 0.0, 1.0);
    vec3 ball = mix(u_c2, u_c1, clamp(belt, 0.0, 1.0)) * 0.2 * day;
    float in2 = smoothstep(262.7, 261.3, r);
    col = mix(col, ball, in2);
    spark *= 1.0 - in2;
    col += u_c1 * 0.05 * day * exp(-max(r - 262.0, 0.0) / 6.0) * (1.0 - in2);
  }
  vec2 at = vec2(WX, WY) + 655.0 * vec2(-cos(-moon), sin(-moon));
  vec2 m = p - at;
  float ml = length(m * vec2(1.0, 0.86));
  float ball = smoothstep(5.4, 4.2, ml);
  col = mix(col, u_c1 * (0.05 + 0.25 * smoothstep(5.0, -5.0, dot(m, way))), ball);
  spark = mix(spark, u_c3 * 0.45 * smoothstep(3.0, -4.5, dot(m, way)), ball);
  return col;
}
` }
