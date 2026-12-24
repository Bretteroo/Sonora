// Cable Knit: a sweater for a fisherman, undyed, in ropes and moss stitch.
export default { kit: true, source: `
// One strand of stitches running down, x from its middle, half as wide as w: each stitch is a pair of leaning strokes.
float ckStitch(float x, float y, float w) {
  float u = x / w;
  float s = y / 8.2 + abs(u) * 0.95;
  float f = fract(s) - 0.5;
  return (1.0 - 2.4 * f * f) * (1.0 - 0.5 * smoothstep(0.16, 0.0, abs(u))) * sqrt(max(1.0 - u * u, 0.0));
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float S = 118.0;
  float x = mod(p.x + 58.0, S) - 0.5 * S;
  float h = 0.0;
  float a = abs(x);
  if (a < 34.0) {
    // Three strands, plaited: each swings across the other two, and is on top as it goes from left to right.
    h = 0.12;
    float best = -9.0;
    for (int i = 0; i < 3; i++) {
      float ph = p.y * 0.052 + TAU / 3.0 * float(i);
      float at = 19.0 * sin(ph);
      float depth = cos(2.0 * ph) * 0.5 + 0.12 * cos(ph);
      float w = 13.0;
      float u = x - at;
      if (abs(u) < w && depth > best) { best = depth; h = 0.42 + 0.3 * depth + 0.62 * ckStitch(u, p.y - at * 0.3, w); }
    }
  } else if (a < 43.0) {
    h = 0.1 + 0.1 * noise(p * 0.8);
    float u = a - 38.5;
    h = max(h, 0.55 * ckStitch(u, p.y + 3.0, 4.4) + 0.1);
  } else {
    // Moss stitch between: a bump, and beside it none.
    vec2 g = vec2((a - 43.0) / 5.4, p.y / 6.6);
    vec2 i = floor(g);
    vec2 f = fract(g) - 0.5;
    h = 0.16 + 0.5 * step(0.5, mod(i.x + i.y, 2.0)) * sqrt(max(1.0 - 3.6 * dot(f, f), 0.0));
  }
  float wool = noise(p * 1.3) * 0.5 + noise(p * 0.55) * 0.5;
  vec3 col = mix(u_c3, u_c2, smoothstep(0.0, 0.3, h));
  col = mix(col, u_c1, smoothstep(0.2, 0.62, h));
  col = mix(col, u_c0, smoothstep(0.55, 1.05, h));
  col *= 0.95 + 0.08 * wool;
  col = mix(col, u_c5, 0.22 * smoothstep(0.84, 0.95, noise(turn(p, 0.8) * vec2(0.2, 1.6))));
  float fold = fbm3(p * vec2(0.005, 0.003) + 8.0);
  col *= 0.95 + 0.09 * smoothstep(0.3, 0.7, fold);
  return col;
}
` }
