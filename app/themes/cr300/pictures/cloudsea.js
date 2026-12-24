// Sea of Clouds: from a hut above the weather, an hour after the sun: three or four peaks standing out of a floor of
// cloud that pours between them, slowly, all of it going one way, rose on the side of it that faces the light.
export default { fine: true, source: `
// Heaps on heaps, round on top and creased where they meet, each size of them sitting on the last.
float csHeap(vec2 q) {
  q += 0.22 * vec2(noise(q * 1.3 + 3.0), noise(q * 1.3 + 9.0));
  float h = 0.0;
  float a = 0.54;
  for (int k = 0; k < 4; k++) {
    h += a * abs(2.0 * noise(q) - 1.0);
    q = mat2(1.62, 1.18, -1.18, 1.62) * q + 7.3;
    a *= 0.47;
  }
  return h;
}
// A peak: how far below its skyline a place is; side: which face it is on, and how far down from the top.
float csPeak(vec2 p, vec2 top, float slope, float seed, out vec2 side) {
  vec2 e = p - top;
  float rough = 13.0 * (fbm(vec2(e.x * 0.028, seed)) - 0.5) * smoothstep(0.0, 30.0, abs(e.x)) + 4.0 * (noise(vec2(e.x * 0.16, seed + 3.0)) - 0.5);
  float line = 10.0 * sin(e.y * 0.05 + seed) * smoothstep(0.0, 40.0, e.y) + 0.24 * e.y + 9.0 * (noise(vec2(e.y * 0.09, seed)) - 0.5);
  side = vec2(smoothstep(3.0, -3.0, e.x - line), e.y);
  return e.y - abs(e.x) * slope * (1.0 + 0.0016 * abs(e.x)) - rough;
}
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  float y = p.y + 0.05 * g_pan.y;
  vec3 col = mix(u_c0, mix(u_c0, u_c1, 0.8), smoothstep(-20.0, 150.0, y));
  col = mix(col, u_c1, smoothstep(110.0, 220.0, y));
  vec2 sun = vec2(176.0 + 0.04 * g_pan.x, 116.0);
  float far = length((p - sun) * vec2(1.0, 1.15));
  col = mix(col, u_c4, 0.5 * exp(-far / 150.0));
  col = mix(col, u_c2, 0.95 * exp(-pow(far / 58.0, 1.6)));
  float wisp = smoothstep(0.52, 0.8, fbm(vec2(p.x * 0.0034 - 0.006 * t + 0.004 * p.y, p.y * 0.019) + own(1.0)));
  col = mix(col, u_c2, 0.6 * wisp * smoothstep(170.0, 20.0, y));
  // Floors of cloud, with the peaks standing between them, the nearest looked at first: what that hides is not drawn.
  vec3 sum = vec3(0.0);
  float left = 1.0;
  for (int k = 0; k < 7; k++) {
    float f = 6.0 - float(k);
    float near = f / 6.0;
    float size = 44.0 + 26.0 * f + 5.0 * f * f;
    float base = 188.0 + 24.0 * f + 4.4 * f * f;
    float up = 0.5 * size * (0.5 * sin(p.x * 0.0085 / (1.0 + 0.3 * f) + 0.09 * t + 1.9 * f) + 0.5);
    if (y > base - 0.95 * size - up) {
      vec2 q = vec2(p.x + (0.1 + 0.07 * f) * g_pan.x - (5.5 + 5.2 * f) * t, (y - base) * 1.7) / size + 11.0 * f;
      // It turns over as it goes.
      q += 0.17 * vec2(sin(1.7 * q.y + 0.31 * t + f), sin(1.3 * q.x - 0.36 * t + 2.0 * f));
      float h = csHeap(q);
      float d = (y - base + up) / size + 0.95 * h - 0.12;
      float in_ = smoothstep(0.0, 0.075 + 0.07 * (1.0 - near), d);
      if (in_ > 0.0) {
        // Lit from the upper left, low: warm there, and blue-violet where it turns away and down in the creases.
        float light = 0.36 + 1.15 * (h - csHeap(q - vec2(0.1, 0.13))) + 0.62 * h + 0.22 * exp(-max(d, 0.0) * 2.2);
        vec3 heap = mix(u_c3, u_c2, smoothstep(0.12, 0.86, light));
        heap = mix(heap, u_c4, 0.4 * smoothstep(0.34, 0.62, light) * smoothstep(1.0, 0.62, light));
        heap = mix(heap, mix(u_c3, u_c0, 0.5), 0.3 * smoothstep(0.5, 1.7, d));
        heap = mix(heap, mix(u_c1, u_c2, 0.35), 0.62 * (1.0 - near) + 0.24 * exp(-far / 210.0));
        sum += left * in_ * heap;
        left *= 1.0 - in_;
        if (left < 0.01) break;
      }
    }
    if (f == 1.0 || f == 2.0 || f == 3.0 || f == 5.0) {
      vec2 side;
      float d;
      if (f < 1.5) d = csPeak(p + 0.05 * g_pan, vec2(604.0, 134.0), 0.66, 2.0, side);
      else if (f < 2.5) d = csPeak(p + 0.08 * g_pan, vec2(356.0, 112.0), 0.8, 7.0, side);
      else if (f < 3.5) d = csPeak(p + 0.12 * g_pan, vec2(742.0, 142.0), 0.72, 12.0, side);
      else d = csPeak(p + 0.2 * g_pan, vec2(62.0, 222.0), 0.66, 21.0, side);
      if (d > -1.0) {
        float streak = fbm(vec2((p.x + (side.x > 0.5 ? 0.7 : -0.7) * side.y) * 0.05, side.y * 0.017 + 9.0 * f));
        float snow = smoothstep(0.62, 0.42, streak + 0.0035 * side.y - 0.06);
        vec3 rock = mix(u_c5, u_c3, 0.25 + 0.35 * side.x);
        vec3 white = mix(mix(u_c3, u_c0, 0.4), mix(u_c2, u_c4, 0.4), side.x);
        vec3 hill = mix(mix(rock, white, snow), mix(u_c0, u_c1, 0.55), 0.5 - 0.42 * near);
        float in_ = smoothstep(-0.6, 0.7, d);
        sum += left * in_ * hill;
        left *= 1.0 - in_;
        if (left < 0.01) break;
      }
    }
  }
  col = sum + left * col;
  return mix(col, u_c1, 0.4 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
