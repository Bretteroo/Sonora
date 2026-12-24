// Spiral Galaxy: a hundred thousand million suns, seen from far off and a little above: blue in
// the arms where they are young, gold in the heart where they are old, with the dust lying dark
// along the inside of every arm.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // Far stars, and a few of our own in front.
  vec3 col = u_c0 + u_c1 * 0.02 * fbm3(p * 0.006 + own(3.0));
  for (int i = 0; i < 2; i++) {
    float size = 23.0 + 30.0 * float(i);
    vec2 g = (p + (0.2 + 0.4 * float(i)) * g_pan) / size + 40.0 * float(i);
    vec2 cell = floor(g);
    vec2 h = hash22(cell + floor(u_seed));
    vec2 at = 0.15 + 0.7 * hash22(cell + 17.0);
    float d = distance(fract(g), at) * size;
    float on = step(0.72, h.x);
    float tw = 0.75 + 0.25 * sin(t * (0.5 + 1.4 * h.y) + 30.0 * h.y);
    spark += mix(u_c2, u_c3, h.y) * on * (0.55 * smoothstep(1.3, 0.3, d) + 0.05 * exp(-d / 2.4)) * tw * (0.3 + 0.7 * h.y);
  }
  // Its own plane: tipped away from us, and turned.
  vec2 mid = vec2(486.0, 118.0) - 0.3 * g_pan;
  vec2 d = turn(p - mid, 0.42);
  d.y /= 0.47;
  float r = length(d);
  float way = 0.021 * t + 0.02 * u_move.y;
  vec2 q = turn(d, way);
  float a = atan(q.y, q.x);
  float lr = log(max(r, 4.0) / 40.0);
  // Two great arms and two lesser, wound as a shell is.
  float wind = a - 2.15 * lr;
  // What it is all made of, drawn out along the arms.
  vec2 s = vec2(cos(wind), sin(wind)) * 2.6;
  float cloud = fbm(vec2(s.x + 3.1 * lr, s.y - 2.3 * lr) * 1.35 + q * 0.0075 + own(1.0));
  float fine_ = fbm(q * 0.031 + 5.0 * cloud);
  float twist = wind + 0.75 * (cloud - 0.5);
  float arms = pow(0.5 + 0.5 * cos(2.0 * twist), 2.6) + 0.34 * pow(0.5 + 0.5 * cos(2.0 * twist + 2.7), 5.0);
  float disk = exp(-r / 172.0) * smoothstep(20.0, 95.0, r);
  float body = disk * (0.16 + 1.5 * arms * (0.45 + 0.9 * fine_)) * smoothstep(620.0, 300.0, r);
  // The dust, on the inner side of each arm.
  float lane = pow(0.5 + 0.5 * cos(2.0 * twist - 1.05), 7.0) * smoothstep(36.0, 80.0, r) * smoothstep(420.0, 180.0, r);
  float dust = lane * smoothstep(0.3, 0.62, fine_ + 0.25 * cloud);
  float bar = exp(-r / 31.0);
  float bulge = exp(-pow(r / 62.0, 1.1));
  vec3 light = mix(u_c2, u_c3, smoothstep(190.0, 30.0, r) * 0.9);
  vec3 glow = light * 0.62 * body + u_c3 * (0.2 * bulge + 0.5 * bar);
  glow *= 1.0 - 0.8 * dust;
  col += glow * (1.0 + 0.35 * u_move.w);
  // It goes a little past the bound at its heart, and along the best of the arms.
  spark += u_c3 * 0.24 * exp(-r / 15.0) + light * 0.12 * max(body - 0.14, 0.0) * (1.0 - dust);
  // Where stars are being made: pink clouds, strung along the arms, and the blue knots by them.
  vec2 g = q / 21.0;
  vec2 cell = floor(g);
  vec2 h = hash22(cell + 7.0 + floor(u_seed));
  vec2 at = 0.25 + 0.5 * hash22(cell + 27.0);
  vec2 c = (cell + at) * 21.0;
  float cr = length(c);
  float ca = atan(c.y, c.x) - 2.15 * log(max(cr, 4.0) / 40.0);
  float near = pow(0.5 + 0.5 * cos(2.0 * ca), 3.0) * smoothstep(60.0, 110.0, cr) * smoothstep(430.0, 260.0, cr);
  float e = distance(fract(g), at) * 21.0;
  float knot = step(0.42, h.x) * near;
  vec3 hue = h.y < 0.4 ? u_c4 : u_c2;
  float puff = smoothstep(9.0, 0.0, e);
  col += hue * 0.09 * knot * puff * puff;
  spark += hue * knot * (0.2 * smoothstep(1.9, 0.3, e) + 0.05 * exp(-e / 2.6) * smoothstep(9.0, 5.0, e));
  // Suns, one by one, thickest where the light is.
  for (int i = 0; i < 2; i++) {
    float size = 5.4 + 3.6 * float(i);
    vec2 m = q / size + 9.0 * float(i);
    vec2 k = floor(m);
    vec2 o = hash22(k + 3.0);
    float many = clamp(2.6 * body + 1.2 * bulge, 0.0, 0.8);
    float on = step(1.0 - many, o.x);
    float dd = distance(fract(m), 0.25 + 0.5 * hash22(k + 13.0));
    spark += mix(light, u_c5, 0.4) * on * smoothstep(0.3, 0.05, dd) * (0.05 + 0.3 * o.y * o.y * o.y) * (1.0 - 0.7 * dust);
  }
  float hush = 1.0 - 0.3 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col * hush;
}
` }
