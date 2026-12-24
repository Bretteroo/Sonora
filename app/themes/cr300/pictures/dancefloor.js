// Dance Floor: a floor of lit glass going away into the dark, its squares changing on the beat in
// the colors of what plays: rings, then stripes, then checks, each song starting on another.
export default { fine: true, source: `
// How brightly a square is lit in one of the figures, k beats in, and which color it takes (0 to 3).
vec2 floorFigure(vec2 c, float k, float which) {
  float m = mod(which, 5.0);
  vec2 h = hash22(c + 3.0);
  if (m < 0.5) { float r = floor(length(c - vec2(0.5, 9.0)) * 0.9); return vec2(step(mod(r - k, 4.0), 1.5), mod(floor((r - k) / 4.0), 3.0)); }
  if (m < 1.5) { float s = mod(c.x + c.y + 2.0 * k, 6.0); return vec2(step(s, 2.5), mod(floor((c.x + c.y + 2.0 * k) / 6.0), 3.0)); }
  if (m < 2.5) { float s = mod(c.x + c.y + k, 2.0); return vec2(step(s, 0.5), mod(floor(h.x * 3.0) + k, 3.0)); }
  if (m < 3.5) { vec2 r = hash22(c + 17.0 * mod(k, 31.0)); return vec2(step(0.55, r.x), floor(r.y * 3.0)); }
  float s = mod(abs(c.x) + abs(c.y - 9.0) - k, 5.0);
  return vec2(step(s, 1.5), mod(floor((abs(c.x) + abs(c.y - 9.0) - k) / 5.0), 3.0));
}
vec3 floorHue(float k) { return k < 0.5 ? u_c1 : k < 1.5 ? u_c2 : u_c3; }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float FAR = 148.0;
  float beat = t * 1.9;
  float k = floor(beat);
  float f = fract(beat);
  // Eight beats of a figure, and on to the next; the song says which is first.
  float figure = floor(k / 16.0) + u_tune.x;
  float down = p.y - FAR;
  vec3 haze = vec3(0.0);
  vec3 col = u_c0 + u_c4 * 0.3 * smoothstep(-150.0, 0.0, down);
  // What the floor throws up into the smoke over its far edge.
  for (int i = 0; i < 9; i++) {
    float x = (float(i) - 4.0) * 3.0;
    vec2 a = floorFigure(vec2(x, 22.0), k, figure);
    vec2 b = floorFigure(vec2(x, 22.0), k - 1.0, figure);
    float on = mix(a.x, max(b.x * (1.0 - f), a.x), 1.0);
    float d = (p.x + 0.2 * g_pan.x - 400.0 - x * 34.0) / 58.0;
    haze += floorHue(a.y) * on * exp(-d * d);
  }
  float smoke = 0.55 + 0.9 * fbm3(vec2(p.x * 0.006 - t * 0.03, p.y * 0.012 + t * 0.02));
  col += haze * 0.05 * smoke * exp(-abs(down) / 62.0);
  if (down > 0.0) {
    float z = 1500.0 / (down + 4.0);
    // The near edge of the floor is at our feet; it goes off thirty squares or so.
    vec2 g = vec2((p.x + 0.35 * g_pan.x - 400.0) * z / 560.0, z * 0.62 + 0.006 * g_pan.y);
    g.x += 0.5;
    vec2 c = floor(g);
    vec2 e = abs(fract(g) - 0.5);
    float fade = smoothstep(26.0, 9.0, z);
    float px = z / 560.0;
    vec2 a = floorFigure(c, k, figure);
    vec2 b = floorFigure(c, k - 1.0, figure);
    // A square comes on at once and goes off by degrees.
    float was = b.x * exp(-f * 4.5);
    vec3 hue = a.x > 0.5 ? floorHue(a.y) : floorHue(b.y);
    float on = max(a.x * (0.8 + 0.2 * exp(-f * 5.0)), was);
    float edge = max(e.x, e.y);
    float pane = smoothstep(0.47, 0.47 - max(0.035, 1.6 * px), edge);
    // Lit from bulbs under frosted glass: brightest at the middle.
    float bulb = exp(-dot(e, e) * 5.0);
    vec3 tile = hue * on * (0.12 + 0.26 * bulb) + u_c4 * 0.12 * (1.0 - on);
    tile *= pane;
    // The metal between them gives back a little of what is beside it.
    tile += hue * on * 0.05 * (1.0 - pane);
    col = mix(col, tile * (0.55 + 0.6 * smoothstep(0.0, 190.0, down)), fade);
    spark += hue * on * pane * bulb * bulb * 0.1 * fade * (1.0 + u_move.w);
    // The polish on the glass: long pale reflections of lamps over the floor, sliding.
    float lamp = exp(-pow((p.x - 400.0 - 210.0 * sin(t * 0.23)) / 34.0, 2.0)) + 0.7 * exp(-pow((p.x - 400.0 + 260.0 * sin(t * 0.17 + 1.0)) / 26.0, 2.0));
    col += u_c5 * 0.022 * lamp * exp(-down / 150.0) * (0.4 + 0.6 * pane);
  }
  return col;
}
` }
