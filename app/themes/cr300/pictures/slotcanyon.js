// Slot Canyon: on the way through between walls of sandstone that water has worn to waves, the near ones
// sliding across the far, the bands of the rock flowing along them in every warm color there is. Shafts of sun
// come down through the crack of sky far above and sweep the walls, and sand pours from the rim.
export default { fine: true, source: `
// How far back the wall stands at a place: long hollows and fins, leaning over one another.
float wornWall(vec2 q, float t) {
  vec2 w = vec2(noise(q * 0.55 + vec2(0.0, 3.0)), noise(q * 0.5 + vec2(7.0, 0.0)));
  float s = q.x * 1.05 + 1.5 * w.x + 0.75 * sin(q.y * 0.85 + 1.9 * w.y + 0.02 * t);
  // Hollows as smooth as a bowl, and where two of them meet a fin with an edge to it.
  float bowl = 1.0 - 2.0 * abs(sin(0.85 * s));
  float lesser = 1.0 - 2.0 * abs(sin(1.45 * s + 0.8 * q.y + 0.9 * w.y + 1.0));
  return 0.62 * bowl + 0.27 * lesser + 0.3 * noise(q * vec2(1.5, 0.7) + 2.0 * w);
}
// One wall at a place: its color, by how the sky's light comes to it. dim: how far into the shade it stands.
vec3 wall(vec2 q, float t, float dim, float sky) {
  float e = 0.014;
  float h = wornWall(q, t);
  vec2 slope = vec2(wornWall(q + vec2(e, 0.0), t) - h, wornWall(q + vec2(0.0, e), t) - h) / e;
  vec3 n = normalize(vec3(-slope * 0.62, 1.0));
  // The bands were laid down flat, long before; the water cut across them, so they bend with the wall.
  float bed = q.y * 1.25 + 0.86 * h + 0.32 * sin(q.x * 0.7 + 0.5) + 0.1 * noise(q * 3.1);
  float s = bed * 8.5;
  float band = noise(vec2(s * 0.42, 3.0)) * 0.5 + noise(vec2(s * 1.3, 9.0)) * 0.32 + noise(vec2(s * 4.4, 15.0)) * 0.18;
  float thin = smoothstep(0.12, 0.0, abs(fract(s * 0.5 + 0.7 * noise(vec2(s * 0.3, 21.0))) - 0.5)) * step(0.4, hash1(floor(s * 0.5) + 3.0));
  // The sky's light comes down and goes from wall to wall, warmer at every turn: gold where it is
  // first, orange, rose, and violet in the deep of the folds.
  float up = clamp(0.5 - 0.5 * n.y + 0.46 * n.x, 0.0, 1.0);
  float deep = smoothstep(0.75, -0.65, h);
  float warm = clamp(0.95 * up + 0.42 * (1.0 - deep) - 0.24 + sky - dim, 0.0, 1.0);
  vec3 col = mix(u_c3, u_c2, smoothstep(0.02, 0.34, warm));
  col = mix(col, u_c1, smoothstep(0.3, 0.6, warm));
  col = mix(col, u_c4, smoothstep(0.56, 0.82, warm));
  col = mix(col, u_c0, smoothstep(0.78, 1.0, warm));
  col *= 0.78 + 0.44 * band;
  col = mix(col, u_c5, 0.42 * thin * (0.5 + 0.5 * band));
  // Along the edge of a fin the light catches.
  return mix(col, u_c0, 0.5 * smoothstep(0.42, 0.85, h) * up);
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  // Cloud goes over the crack of sky, and the whole of it glows and dims.
  float sky = 0.15 * sin(0.21 * t + 0.004 * p.x) + 0.06 * sin(0.47 * t - 0.007 * p.y);
  vec2 far = (p + 0.45 * g_pan) / 178.0 + own(1.0) + vec2(0.06 * t, 0.03 * sin(0.16 * t));
  vec3 col = wall(far, t, 0.0, sky);
  // The shafts: they sweep across it, each at its own pace.
  float dust = 0.5 + 0.75 * fbm3(vec2(p.x * 0.012 - t * 0.04, p.y * 0.009 + t * 0.06));
  float beam = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float lean = 0.28 + 0.12 * sin(0.1 * t + 2.1 * k);
    float x = p.x + lean * p.y - 430.0 - 270.0 * sin((0.075 + 0.025 * k) * t + 2.1 * k) - 0.2 * g_pan.x;
    float wide = 26.0 + 12.0 * k + 0.08 * p.y;
    beam += (0.75 - 0.15 * k) * smoothstep(wide, 0.3 * wide, abs(x)) * smoothstep(590.0, 150.0, p.y) * (0.6 + 0.4 * sin(0.33 * t + 2.4 * k));
  }
  beam = min(beam, 1.0);
  col = mix(col, u_c0, 0.62 * beam * dust);
  // Sand, running down off the rim in long thin falls.
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    float x0 = mod(620.0 * k + 190.0 - 10.7 * t, 1240.0) - 220.0;
    float x = p.x - x0 - 5.0 * sin(p.y * 0.013 + 0.3 * t + 3.0 * k);
    float wide = 7.0 + 0.022 * p.y;
    if (abs(x) > wide * 2.6) continue;
    float run = noise(vec2(x * 0.75 + 9.0 * k, p.y * 0.022 - 3.0 * t)) * 0.65 + 0.35 * noise(vec2(x * 1.9, p.y * 0.07 - 7.0 * t));
    float fall = exp(-x * x / (wide * wide * 0.5)) * smoothstep(0.2, 0.75, run);
    col = mix(col, mix(u_c4, u_c0, 0.55 + 0.4 * run), 0.85 * fall);
  }
  // The near walls, passing quicker, in deeper shade, with the light along their edges.
  vec2 near = (p + g_pan) / 330.0 + own(2.0) + vec2(0.108 * t, 0.02 * sin(0.2 * t));
  float edge = 0.35 * sin(near.y * 2.1 + 1.3 * sin(near.x * 0.7)) + 0.2 * sin(near.y * 4.7 + near.x * 0.9) + 0.13 * (noise(near * vec2(1.0, 4.0)) - 0.5);
  float side = sin(near.x * 1.55 + edge);
  float cover = (side - 0.56) * 137.0;
  col *= 1.0 - 0.24 * smoothstep(-60.0, 0.0, cover);
  if (cover > -1.0) {
    vec3 rock = wall(near * 1.25 + 5.0, t, 0.2 + 0.12 * smoothstep(0.0, 60.0, cover), 0.6 * sky);
    rock = mix(rock, u_c0, 0.75 * exp(-max(cover, 0.0) / 5.0) * (0.55 + 0.45 * sin(near.y * 3.0 + 0.27 * t)));
    col = mix(col, rock, smoothstep(-0.8, 0.8, cover));
  }
  col *= 0.975 + 0.05 * noise(p * 0.42);
  vec2 g = (p + vec2(9.0 * sin(t * 0.21 + p.y * 0.02), - t * 8.0)) / 17.0;
  vec2 cell = floor(g);
  vec2 k = hash22(cell);
  spark = vec3(0.5, 0.45, 0.35) * beam * step(0.55, k.x) * smoothstep(0.1, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0))) * (0.5 + 0.5 * sin(t * (0.6 + k.y) + 20.0 * k.y));
  return mix(col, mix(u_c0, u_c4, 0.3), 0.42 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
