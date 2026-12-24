// Moonlight: the moon over a calm sea, thin cloud going across it, and under it the long road of
// broken light the ripples make. A small boat crosses that road once in a while.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float SEA = 262.0;
  vec2 moon = vec2(588.0, 88.0) + vec2(0.05 * g_pan.x, 0.1 * g_pan.y);
  float r = distance(p, moon);
  // Cloud, drawn out along the wind.
  vec2 c = vec2(p.x + 0.1 * g_pan.x, p.y * 3.1) * 0.0043 + vec2(t * 0.0075, 0.0) + own(1.0);
  float cloud = smoothstep(0.42, 0.8, fbm(c + 0.7 * vec2(fbm3(c * 1.7), fbm3(c * 1.7 + 5.0))));
  vec3 col;
  if (p.y < SEA) {
    float y = p.y / SEA;
    col = mix(u_c0, u_c1, 0.18 + 0.5 * y * y);
    // The moon lights the air about it, and the cloud nearest it the more.
    float halo = exp(-r / 62.0) + 0.42 * exp(-r / 190.0);
    col += u_c3 * 0.2 * halo * (0.55 + 0.75 * cloud);
    col += u_c3 * cloud * (0.012 + 0.1 * exp(-r / 130.0));
    float disc = smoothstep(27.6, 26.2, r);
    vec2 m = (p - moon) / 27.0;
    float seas = 0.72 + 0.28 * smoothstep(0.62, 0.36, fbm3(m * 1.6 + 7.3)) ;
    float veil = 1.0 - 0.62 * cloud;
    col = mix(col, u_c2 * 0.2 * veil, disc);
    spark += u_c2 * 0.72 * seas * disc * veil;
    // Few stars: the moon has put most of them out.
    vec2 g = (p + 0.06 * g_pan) / 17.0;
    vec2 cell = floor(g);
    vec2 h = hash22(cell + floor(u_seed));
    float star = step(0.9, h.x) * smoothstep(0.09, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0)));
    spark += u_c3 * 0.42 * star * h.y * (0.7 + 0.3 * sin(t * (0.6 + 2.0 * h.y) + 30.0 * h.x)) * smoothstep(60.0, 220.0, r) * (1.0 - cloud) * smoothstep(1.0, 0.75, y);
  } else {
    // The sea, laid back to the sky's edge: how far off a point of it is.
    float down = p.y - SEA + 1.2;
    float off = 900.0 / down;
    vec2 w = vec2((p.x + 0.3 * g_pan.x - moon.x) * off * 0.0105, off * 1.15);
    float roll = noise(vec2(w.x * 0.35 + t * 0.1, w.y * 1.3 - t * 0.34));
    float chop = noise(vec2(w.x * 1.5 - t * 0.17, w.y * 4.4 - t * 0.9));
    // (Near us the ripples are broken finer, or the light on them would lie in slabs.)
    float close = smoothstep(40.0, 150.0, down);
    float fine_ = mix(noise(vec2(w.x * 4.6 + t * 0.4, w.y * 11.0 - t * 1.7)), noise(vec2(p.x * 0.085 + t * 0.3, p.y * 0.42 - t * 1.3) + 3.0 * roll), close);
    chop = mix(chop, noise(vec2(p.x * 0.032 - t * 0.2 + 2.0 * roll, p.y * 0.17 - t * 0.8)), 0.8 * close);
    col = mix(u_c1 * 0.62, u_c4, smoothstep(0.0, 130.0, down));
    col += u_c3 * 0.045 * smoothstep(0.45, 0.9, 0.5 * roll + 0.5 * chop) * smoothstep(200.0, 20.0, down);
    // The road under the moon: narrow at the sky's edge and broad toward us.
    float wide = 13.0 + 0.62 * down;
    float x = (p.x - moon.x + (roll - 0.5) * wide * 0.9) / wide;
    float road = exp(-x * x);
    float glint = 0.42 * roll + 0.36 * chop + 0.3 * fine_;
    float lit = smoothstep(0.8 - 0.36 * road, 0.96 - 0.3 * road, glint) * road;
    float clear = 1.0 - 0.45 * cloud;
    col += u_c2 * 0.1 * road * (0.35 + 0.65 * smoothstep(90.0, 0.0, down));
    col += u_c2 * 0.3 * lit * clear;
    spark += u_c2 * 0.36 * lit * lit * clear * (1.0 + 0.8 * u_move.w);
    col += u_c3 * 0.1 * exp(-down / 5.0) * exp(-abs(p.x - moon.x) / 260.0);
  }
  // The boat: a hull and two sails, small and dark against the light on the water.
  float trip = fract(t / 260.0 + 0.16);
  vec2 b = p - vec2(900.0 - 1000.0 * trip, SEA + 13.0 + 0.8 * sin(t * 0.5));
  b = turn(b, 0.03 * sin(t * 0.43));
  float hull = max(abs(b.x) - 12.0 + 0.9 * max(b.y, 0.0), max(-b.y, b.y - 3.4));
  float sail = max(max(-b.x + 1.0, b.y + 1.6), dot(b - vec2(1.0, -25.0), normalize(vec2(0.92, -0.36))));
  float jib = max(max(b.x + 0.6, b.y + 1.6), dot(b - vec2(-0.6, -21.0), normalize(vec2(-0.9, -0.42))));
  float boat = smoothstep(0.6, -0.6, min(hull, min(sail, jib)));
  float under = exp(-max(b.y - 3.0, 0.0) / 9.0) * smoothstep(12.0, 5.0, abs(b.x + 3.0 * sin(b.y * 0.9 + t))) * step(3.0, b.y);
  col = mix(col, u_c0 * 0.6, max(boat, 0.6 * under));
  spark *= 1.0 - max(boat, 0.75 * under);
  return col;
}
` }
