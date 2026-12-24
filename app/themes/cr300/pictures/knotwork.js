// Knotwork: a page such as monks made on an island in the north, all of it bands that go over and
// under each other and never come to an end, round about the controller's wheel; colored in with
// the colors of the cover.
export default { fine: true, source: `
// A plait of three about the line v = 0: u how far along it, in turns of its own; high half its
// height, wide half a band. The band on top here is painted, with its edges and its shadow.
void plait(inout vec3 col, float u, float v, float high, float wide, float run, vec3 a, vec3 b, vec3 c) {
  float top_ = -9.0;
  vec3 look = col;
  for (int i = 0; i < 3; i++) {
    float ph = u * TAU + TAU / 3.0 * float(i);
    float y = high * sin(ph);
    float slope = high * TAU / run * cos(ph);
    float d = abs(v - y) / sqrt(1.0 + slope * slope);
    float z = sin(2.0 * ph);
    if (d < wide + 5.0) {
      if (z > top_) {
        if (d < wide + 0.8) {
          vec3 hue = i == 0 ? a : i == 1 ? b : c;
          float side = (v - y) / wide;
          // A band is a color between two fine lines, with a paler line down its middle.
          vec3 paint = hue * (0.99 - 0.07 * side);
          paint = mix(paint, u_c0, 0.72 * smoothstep(0.24, 0.1, abs(side)));
          paint = mix(paint, u_c5, smoothstep(wide - 2.6, wide - 1.4, d));
          look = mix(look, paint, smoothstep(wide + 0.7, wide - 0.7, d));
          top_ = z;
        } else {
          // Just beside one that goes over, what is beneath is in its shade, and has a gap.
          look *= 1.0 - 0.34 * smoothstep(wide + 5.0, wide, d);
        }
      }
    }
  }
  col = look;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x);
  float b = a + 0.0045 * t + 0.045 * u_move.y;
  vec2 q = r * vec2(cos(b), sin(b));
  // Vellum: the grain of a skin, warmer in places, with lines pricked and ruled that nobody wrote on.
  vec3 col = mix(u_c0, u_c1, 0.12 + 0.62 * fbm(p * 0.0062 + 0.05 * g_pan + 3.0)) * (0.982 + 0.03 * noise(p * 0.8));
  float o = r - ARC;
  if (o > 162.0) {
    float rule = abs(fract((p.y + 0.12 * g_pan.y) / 27.0) - 0.5) * 27.0;
    col = mix(col, u_c5, 0.09 * smoothstep(1.0, 0.3, 13.5 - rule));
    // Small red dots about the edge of the work, in twos and threes.
    float g = b / TAU * 330.0;
    float n = floor(g);
    for (int i = 0; i < 3; i++) {
      float R = 172.0 + 8.0 * float(i);
      float l = length(vec2((fract(g + 0.5 * mod(float(i), 2.0)) - 0.5) / 330.0 * TAU * r, o - R));
      float on = i < 2 ? 1.0 : step(1.5, mod(n, 4.0));
      col = mix(col, vec3(0.8, 0.25, 0.16), 0.8 * on * smoothstep(2.1, 1.1, l));
    }
  } else {
    // Borders, ruled in gold between two lines.
    float gold = min(min(abs(o - 155.0), abs(o - 87.0)), min(abs(o + 78.0), abs(o + 152.0)));
    gold = min(gold, abs(o + 330.0));
    vec3 field;
    // Behind each run of knots the ground is filled: a deep color, or stippled.
    vec2 st = q / 6.2;
    float stip = smoothstep(0.24, 0.12, distance(fract(st), vec2(0.5)));
    if (o > 87.0) field = mix(u_c3, u_c0, 0.7);
    else if (o > -78.0) field = mix(mix(u_c4, u_c0, 0.72), u_c4, 0.5 * stip);
    else if (o > -152.0) field = mix(u_c2, u_c0, 0.74);
    else if (o > -330.0) field = mix(mix(u_c3, u_c0, 0.76), u_c3, 0.42 * stip);
    else field = mix(u_c4, u_c0, 0.7);
    col = field * (0.97 + 0.05 * noise(q * 0.3));
    if (o > 87.0) {
      float many = 54.0;
      plait(col, b / TAU * many, o - 121.0, 20.0, 7.6, TAU / many * r, u_c2, u_c4, u_c2);
    } else if (o > -78.0) {
      // The great one: a broad plait, with a ring laced through every eye of it.
      float many = 25.0;
      float run = TAU / many * r;
      float u = b / TAU * many;
      plait(col, u, o - 4.0, 46.0, 12.5, run, u_c2, u_c3, u_c4);
      float x = (fract(u * 3.0 + 0.25) - 0.5) / 3.0 * run;
      float l = length(vec2(x, o - 4.0));
      float boss = l - 5.2;
      col = mix(col, u_c5, smoothstep(0.7, -0.7, boss));
      col = mix(col, mix(u_c4, vec3(1.0), 0.35 * smoothstep(3.0, 0.0, length(vec2(x + 1.2, o - 2.8)))), smoothstep(0.7, -0.7, boss + 1.5));
    } else if (o > -152.0) {
      // Rings, each through the next.
      float many = 44.0;
      float run = TAU / many * r;
      float g = b / TAU * many;
      for (int pass_ = 0; pass_ < 2; pass_++) for (int i = -1; i <= 1; i++) {
        float n = floor(g) + float(i);
        vec2 e = vec2((g - n - 0.5) * run, o + 115.0);
        float R = 0.67 * run > 27.0 ? 27.0 : 0.67 * run;
        float l = abs(length(e) - R);
        // Each goes over its neighbor above and under it below.
        float over = e.x * e.y > 0.0 ? 1.0 : 0.0;
        if ((pass_ == 0) == (over > 0.5)) continue;
        vec3 hue = mod(n, 2.0) < 0.5 ? u_c3 : u_c4;
        float side = (length(e) - R) / 5.4;
        vec3 paint = mix(hue, u_c0, 0.7 * smoothstep(0.26, 0.1, abs(side)));
        paint = mix(paint, u_c5, smoothstep(3.6, 4.6, l));
        col *= 1.0 - 0.3 * smoothstep(10.0, 5.4, l) * step(5.4, l) * float(pass_);
        col = mix(col, paint, smoothstep(6.1, 4.8, l));
      }
    } else if (o > -330.0) {
      // A field of it: every band laid cornerwise, over one and under one, as far as it goes.
      vec2 u = vec2(b / TAU * 96.0, o / 34.5);
      vec2 v = vec2(u.x + u.y, u.x - u.y) * 0.5;
      vec2 c = floor(v);
      vec2 f = fract(v) - 0.5;
      float k = min(34.5, TAU / 96.0 * r) * 1.42;
      float up = mod(c.x + c.y, 2.0);
      float da = abs(f.x) * k;
      float db = abs(f.y) * k;
      for (int i = 0; i < 2; i++) {
        bool first = (i == 0) == (up > 0.5);
        float l = first ? da : db;
        vec3 hue = first ? u_c2 : u_c4;
        col *= 1.0 - (i == 0 ? 0.0 : 0.3) * smoothstep(12.0, 7.6, l) * step(7.6, l);
        vec3 paint = mix(hue, u_c0, 0.7 * smoothstep(2.2, 1.0, l));
        paint = mix(paint, u_c5, smoothstep(5.6, 6.8, l));
        col = mix(col, paint, smoothstep(8.2, 6.9, l));
      }
    } else {
      float many = 22.0;
      plait(col, b / TAU * many, o + 376.0, 24.0, 8.6, TAU / many * r, u_c3, u_c2, u_c3);
    }
    vec3 leaf = mix(u_c4, vec3(1.0, 0.92, 0.7), 0.4 + 0.4 * sin(a * 9.0 + 0.4 * sin(t * 0.3)));
    col = mix(col, leaf, smoothstep(4.2, 3.2, gold));
    col = mix(col, u_c5, 0.92 * smoothstep(1.3, 0.5, abs(gold - 4.0)));
  }
  col = mix(col, u_c0, 0.08);
  return mix(col, u_c0, 0.58 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
