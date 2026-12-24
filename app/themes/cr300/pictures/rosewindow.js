// Rose Window: the great round window of a cathedral from inside, its middle at the controller's
// wheel: stone tracery, and in every opening colored glass. Its three rounds turn against one another; the
// sun crosses behind it, cloud goes over, and the colors sweep through the dark of the nave.
export default { fine: true, source: `
// One round of the window at a time: gives how far outside the glass a place is (x), what kind of
// opening it is in (y), and where it stands in that opening (zw).
vec4 opening(float r, float b) {
  if (r > ARC + 8.0) {
    // A ring of roundels, each of four lobes.
    float g = b / TAU * 48.0;
    vec2 e = vec2((fract(g) - 0.5) / 48.0 * TAU * r, r - ARC - 52.0);
    vec2 a = abs(e);
    float d = min(length(a - vec2(15.5, 0.0)), length(a - vec2(0.0, 15.5))) - 17.5;
    return vec4(d, 1.0 + 7.0 * floor(g), e);
  }
  if (r > ARC - 208.0) {
    // Tall lights in pairs, pointed, a small round one over each pair.
    float g = b / TAU * 24.0;
    float x = (fract(g) - 0.5) / 24.0 * TAU * r;
    float n = floor(g);
    vec2 o = vec2(x, r - ARC + 27.0);
    float eye = length(o) - 15.5;
    float side = x < 0.0 ? 0.0 : 1.0;
    float wide = 0.25 / 24.0 * TAU * r - 5.0;
    float y = r - (ARC - 88.0);
    float m = abs(x) - wide - 4.0;
    float d = y < 0.0 ? max(abs(m) - wide, -y - 112.0) : length(vec2(abs(m) + 0.7 * wide, y)) - 1.7 * wide;
    if (eye < d) return vec4(eye, 2.0 + 7.0 * n, o);
    return vec4(d, 3.0 + side + 7.0 * n, vec2(m, y));
  }
  // Twelve great petals about the middle.
  float g = b / TAU * 12.0;
  float x = (fract(g) - 0.5) / 12.0 * TAU * r;
  float wide = 0.5 / 12.0 * TAU * r - 7.0;
  float y = r - (ARC - 330.0);
  float d = y < 0.0 ? abs(x) - wide : length(vec2(abs(x) + 0.35 * wide, y)) - 1.35 * wide;
  return vec4(d, 5.0 + 7.0 * floor(g), vec2(x, y));
}
vec3 glassHue(float h) { return h < 0.36 ? u_c1 : h < 0.58 ? u_c2 : h < 0.74 ? u_c3 : h < 0.86 ? u_c4 : u_c5; }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  // The rounds turn against each other: the outer one way, the pairs the other, and the petals with the outer.
  float wheel = 0.03 * u_move.y;
  float b = a + 0.026 * t + wheel;
  float b_ = r > ARC + 8.0 ? b : r > ARC - 208.0 ? a - 0.021 * t + wheel : a + 0.016 * t + wheel;
  const float EDGE = ARC + 100.0;
  // The day outside: cloud going over, and the sun behind one part of the window.
  float day = 0.42 + 0.82 * fbm3(p * 0.0045 + vec2(0.21 * t, 0.05 * t) + own(1.0));
  // The sun goes across behind it, and comes round again.
  float go = fract(t / 26.0);
  vec2 sun = vec2(150.0 + 760.0 * go, 330.0 - 300.0 * sin(3.14159265 * go));
  day *= 0.72 + 1.0 * sin(3.14159265 * go) * exp(-pow(length((p - sun) / vec2(190.0, 150.0)), 2.0)) + 0.4 * exp(-pow(length((p - vec2(430.0, 90.0)) / vec2(330.0, 210.0)), 2.0));
  day *= 1.0 + 0.4 * u_move.w;
  vec3 col;
  if (r < EDGE) {
    vec4 o = opening(r, b_);
    float in_ = smoothstep(0.7, -0.7, o.x);
    float kind = mod(o.y, 7.0);
    // The glass: small quarries set cornerwise, a medallion at intervals, and a border round it all.
    vec2 q = o.zw;
    vec2 u = vec2(q.x + q.y, q.x - q.y) / 13.5;
    vec2 cell = floor(u);
    vec2 f = fract(u);
    float lead = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 9.5;
    float h = hash2(cell + 3.0 * kind);
    vec3 hue = mod(cell.x + cell.y, 2.0) < 0.5 ? u_c1 : glassHue(h);
    float tone = 0.55 + 0.6 * hash2(cell + 17.0);
    if (kind > 2.5) {
      float my = kind > 4.5 ? 46.0 : 33.0;
      float row = floor(q.y / my);
      vec2 m = vec2(q.x, (fract(q.y / my) - 0.5) * my);
      float R = kind > 4.5 ? 17.0 : 11.5;
      float ring = length(m);
      if (ring < R) {
        float spoke = abs(fract(atan(m.x, m.y) / TAU * 8.0 + 0.5) - 0.5) / 8.0 * TAU * ring;
        lead = min(R - ring, abs(ring - 0.42 * R));
        if (ring > 0.42 * R) lead = min(lead, spoke);
        hue = ring < 0.42 * R ? u_c3 : mod(row, 2.0) < 0.5 ? u_c2 : u_c5;
        tone = 0.7 + 0.5 * hash2(vec2(row, floor(atan(m.x, m.y) / TAU * 8.0 + 0.5) + kind));
      } else lead = min(lead, ring - R);
    } else {
      float ring = length(q);
      float mid = kind < 1.5 ? 9.0 : 6.5;
      if (ring < mid) { hue = u_c3; tone = 0.95; lead = mid - ring; } else lead = min(lead, ring - mid);
      if (ring > mid && kind < 1.5) { hue = mod(floor(atan(q.x, q.y) / TAU * 8.0) + floor(o.y / 7.0), 2.0) < 0.5 ? u_c2 : u_c1; lead = min(ring - mid, abs(fract(atan(q.x, q.y) / TAU * 8.0 + 0.5) - 0.5) / 8.0 * TAU * ring); tone = 0.65 + 0.4 * h; }
    }
    if (o.x > -5.0) { hue = kind < 2.5 ? u_c4 : u_c2; tone = 0.75; lead = min(-o.x, 5.0 + o.x) + 0.2; }
    // Old glass: streaked and full of seed, never the same thickness twice.
    float seedy = 0.72 + 0.5 * noise(q * vec2(0.23, 0.09) + 9.0 * h);
    float power = tone * seedy * day;
    float shown = in_ * smoothstep(0.5, 1.5, lead);
    // Stone: gray and deep, with a color of the light caught on the edge of it.
    float grit = 0.8 + 0.4 * noise(p * 0.5);
    col = vec3(0.022, 0.021, 0.027) * grit * (0.7 + 0.9 * day);
    col += hue * 0.05 * day * smoothstep(5.0, 0.0, o.x) * (1.0 - in_);
    col = mix(col, vec3(0.003), in_);
    col += hue * 0.17 * power * shown;
    spark += hue * hue * 0.8 * max(power - 0.32, 0.0) * shown + mix(hue, vec3(1.0), 0.4) * 0.22 * max(power - 0.75, 0.0) * shown;
    // The great stone rings between one round and the next.
    float band = min(abs(r - ARC - 4.0), min(abs(r - ARC + 208.0), abs(r - EDGE + 3.0)));
    float rib = smoothstep(7.0, 5.6, band);
    col = mix(col, vec3(0.03, 0.028, 0.034) * grit * (0.8 + 0.8 * day) * (0.65 + 0.5 * cos(band * 0.45)), rib);
    spark *= 1.0 - rib;
  } else {
    // The wall about it, in courses, and the dark; over both, the color of the glass going out in
    // long shafts, with dust in them.
    float o = r - EDGE;
    float row = floor(o / 30.0);
    float g = a * (EDGE + 30.0 * row) / 74.0 + 0.5 * mod(row, 2.0);
    vec2 f = vec2(0.5 - abs(fract(g) - 0.5), 0.5 - abs(fract(o / 30.0) - 0.5)) * vec2(74.0, 30.0);
    float joint = min(f.x, f.y);
    float tone = 0.7 + 0.5 * hash2(vec2(floor(g), row)) + 0.4 * (noise(p * 0.4) - 0.5);
    col = vec3(0.016, 0.015, 0.021) * tone * (1.0 - 0.6 * smoothstep(1.6, 0.4, joint)) * exp(-o / 420.0);
    float n = b / TAU * 48.0;
    vec3 shaft = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float s = n * (1.0 + k) + 0.3 * t * (k - 1.0) + 7.0 * k;
      float c = floor(s);
      float wide = smoothstep(0.0, 0.3, fract(s)) * smoothstep(1.0, 0.7, fract(s));
      shaft += glassHue(hash1(c + 11.0 * k)) * wide * (0.3 + 0.7 * hash1(c * 1.7 + k));
    }
    float dust = 0.6 + 0.8 * fbm3(vec2(b * 38.0, r * 0.011 + 0.32 * t));
    col += shaft * 0.032 * dust * exp(-o / 190.0) * day;
    vec2 m = p / 19.0 + vec2(0.16 * t, 0.34 * t);
    float mote = smoothstep(0.09, 0.02, distance(fract(m), 0.2 + 0.6 * hash22(floor(m)))) * step(0.72, hash2(floor(m) + 5.0));
    spark += shaft * 0.09 * mote * exp(-o / 210.0);
  }
  float hush = 1.0 - 0.5 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x);
  spark *= hush;
  return col * hush;
}
` }
