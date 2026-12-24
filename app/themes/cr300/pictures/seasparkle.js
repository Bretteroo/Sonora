// Sea Sparkle: a warm night when the sea is full of living light: every wave that breaks on the
// beach breaks blue, and the sand goes on glittering where it has been.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float SKY = 136.0;
  vec3 col;
  float down = p.y - SKY;
  if (down < 0.0) {
    vec2 q = p + 0.07 * g_pan;
    col = mix(u_c0, u_c1, 0.15 + 0.6 * smoothstep(-SKY, 0.0, down));
    float way = (q.x - 300.0 - 1.3 * q.y) / 105.0;
    col += u_c5 * 0.04 * exp(-way * way) * smoothstep(0.3, 0.75, fbm(q * 0.016 + own(1.0)));
    for (int i = 0; i < 2; i++) {
      float f = float(i);
      vec2 g = q / (8.0 + 11.0 * f);
      vec2 cell = floor(g);
      vec2 h = hash22(cell + 9.0 * f);
      float star = step(0.86, h.x) * smoothstep(0.12, 0.0, distance(fract(g), 0.2 + 0.6 * hash22(cell + 5.0 + 9.0 * f)));
      spark += u_c5 * star * (0.12 + 0.5 * f * h.y) * (0.7 + 0.3 * sin(t * (0.6 + 2.0 * h.y) + 40.0 * h.x));
    }
    // A headland, with a road's few lamps along it.
    float land = SKY - 5.0 - 58.0 * smoothstep(560.0, 860.0, p.x + 0.12 * g_pan.x) - 8.0 * noise(vec2(p.x * 0.03, 2.0));
    float in_ = smoothstep(land - 0.7, land + 0.7, p.y) * smoothstep(520.0, 580.0, p.x);
    col = mix(col, u_c0 * 0.7, in_);
    spark *= 1.0 - in_;
    return col;
  }
  // The sea, laid back to its edge. v: how far out; u: along the beach.
  float v = 980.0 / (down + 9.0);
  float u = (p.x + 0.4 * g_pan.x - 400.0) * v * 0.0052;
  v += 0.006 * g_pan.y;
  float bend = 1.7 * (noise(vec2(u * 0.35, 3.0 + t * 0.02)) - 0.5) + 0.5 * (noise(vec2(u * 1.4, t * 0.06)) - 0.5) + 0.12 * u;
  // The waves come in one after another, and slow as they shoal.
  const float APART = 3.3;
  float at = v + bend;
  float g = at / APART + t * 0.105;
  float k = floor(g);
  float f = fract(g);
  float breaks = smoothstep(17.0, 5.5, at) * (0.35 + 0.65 * smoothstep(0.25, 0.6, noise(vec2(u * 0.5 + 3.0 * k, k))));
  float lace = fbm3(vec2(u * 3.4 + 2.0 * k, at * 5.0 + t * 0.5));
  float lace2 = noise(vec2(u * 9.0, at * 13.0 + t * 0.9));
  // In front of the crest the face of the wave, dark; at the crest the light; behind it, foam that
  // thins out to threads.
  float crest = exp(-pow(f / 0.035, 2.0)) + exp(-pow((1.0 - f) / 0.012, 2.0));
  float trail = exp(-f * 5.5) * smoothstep(0.36, 0.66, lace) + 0.5 * exp(-f * 3.0) * smoothstep(0.5, 0.75, lace * 0.6 + lace2 * 0.4);
  float glow = breaks * (1.1 * crest * (0.5 + 0.7 * lace2) + 0.8 * trail);
  col = mix(u_c1 * 0.75, u_c0, smoothstep(0.0, 60.0, down));
  col += u_c1 * 0.3 * noise(vec2(u * 2.0, at * 6.0 - t * 0.4)) * smoothstep(20.0, 60.0, v);
  col *= 1.0 - 0.45 * breaks * smoothstep(0.82, 0.97, f);
  col += u_c2 * breaks * 0.11 * (exp(-f * 3.2) + smoothstep(0.7, 1.0, f));
  // The beach: how far up it the last of each wave runs.
  float run = 401.0 + 17.0 * sin(t * 0.66) + 10.0 * sin(t * 0.41 + 1.0) + 20.0 * (noise(vec2(p.x * 0.007 + 0.4 * g_pan.x * 0.007, t * 0.12)) - 0.5) + 8.0 * noise(vec2(p.x * 0.031, t * 0.2));
  float sand = smoothstep(run - 3.0, run + 3.0, p.y);
  float edge = exp(-abs(p.y - run) / 2.6) + 0.35 * exp(-max(run - p.y, 0.0) / 16.0);
  float wet = exp(-max(p.y - run, 0.0) / 24.0);
  glow *= 1.0 - sand;
  glow += 0.85 * edge * (0.45 + 0.75 * noise(vec2(p.x * 0.09, t * 0.7)));
  vec3 beach = u_c4 * (0.75 + 0.35 * noise(p * 0.45)) + u_c2 * 0.035 * wet;
  col = mix(col, beach, sand);
  glow *= 1.0 + 0.5 * u_move.w;
  col += mix(u_c2, u_c3, smoothstep(0.35, 1.2, glow)) * 0.27 * glow;
  spark += u_c3 * 0.24 * glow * glow * smoothstep(0.25, 1.0, glow);
  // Each living spark of it: in the foam, in the water it has stirred, and left behind on the sand.
  vec2 c = down < 250.0 ? vec2(u * 11.0, at * 15.0) : p / 5.5;
  vec2 cell = floor(c);
  vec2 h = hash22(cell);
  float mote = step(0.8, h.x) * smoothstep(0.32, 0.0, distance(fract(c), 0.3 + 0.4 * hash22(cell + 7.0))) * pow(0.5 + 0.5 * sin(t * (1.0 + 3.0 * h.y) + 40.0 * h.y), 3.0);
  spark += u_c3 * 0.55 * mote * clamp(0.75 * glow + 0.4 * breaks * exp(-f * 2.0) * (1.0 - sand) + 0.55 * sand * wet, 0.0, 1.0);
  return col;
}
` }
