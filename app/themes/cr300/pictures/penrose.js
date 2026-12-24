// Penrose: a floor of two kinds of tile that covers any distance and never repeats, cut like a jewel, so that
// each tile takes the light by the way it faces. The light goes round, and stars and wheels come up out of it;
// and as the floor slides through the five directions it is made from, tiles turn over three at a time.
export default { fine: true, source: `
vec3 ringOf(float k) {
  k = mod(k, 5.0);
  float i = floor(k);
  return mix(pal(i + 1.0), pal(mod(i + 1.0, 5.0) + 1.0), smoothstep(0.0, 1.0, fract(k)));
}
vec2 way(float j) { return vec2(cos(j * 1.25663706), sin(j * 1.25663706)); }
float slid(float j, float t) { return 0.2 + 0.36 * sin(0.083 * t + 1.25663706 * j) + 0.2 * cos(0.057 * t + 2.51327412 * j) + 0.13 * hash1(j + floor(u_seed)); }
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  const float S = 50.0;
  vec2 P = (p - vec2(400.0, 225.0) + 0.4 * g_pan) / S;
  float G[5];
  vec2 E[5];
  vec2 mid = vec2(0.0);
  for (int j = 0; j < 5; j++) { E[j] = way(float(j)); G[j] = slid(float(j), t); mid += (G[j] + 0.5) * E[j]; }
  // Five sets of parallel lines: wherever two cross there is a tile, its corner found by counting the lines
  // of every set on the way there. The crossings that could make the tile under the point are few.
  vec2 x0 = (P - mid) * 0.4;
  float found = 0.0;
  vec2 ab = vec2(0.0);
  vec2 ea = vec2(1.0, 0.0);
  vec2 eb = vec2(0.0, 1.0);
  float fat = 0.0;
  float tight = 1.0;
  vec2 key = vec2(0.0);
  for (int j = 0; j < 5; j++) {
    for (int k = 0; k < 5; k++) {
      if (k <= j || found > 0.5) continue;
      vec2 a = E[j];
      vec2 b = E[k];
      float det = a.x * b.y - a.y * b.x;
      float m0 = ceil(dot(x0, a) + G[j] - 0.68);
      float n0 = ceil(dot(x0, b) + G[k] - 0.68);
      for (int c = 0; c < 4; c++) {
        if (found > 0.5) continue;
        float fc = float(c);
        float m = m0 + mod(fc, 2.0);
        float n = n0 + floor(fc * 0.5);
        vec2 r = vec2(m - G[j], n - G[k]);
        vec2 x = vec2(r.x * b.y - r.y * a.y, a.x * r.y - b.x * r.x) / det;
        vec2 V = m * a + n * b;
        float near = 1.0;
        for (int l = 0; l < 5; l++) {
          if (l == j || l == k) continue;
          float f = dot(x, E[l]) + G[l];
          V += ceil(f) * E[l];
          near = min(near, abs(f - floor(f + 0.5)));
        }
        vec2 d = P - V;
        vec2 h = vec2(d.x * b.y - d.y * b.x, a.x * d.y - a.y * d.x) / det;
        if (h.x >= 0.0 && h.x <= 1.0 && h.y >= 0.0 && h.y <= 1.0) {
          found = 1.0;
          ab = h;
          ea = a;
          eb = b;
          fat = abs(det) > 0.8 ? 1.0 : 0.0;
          tight = near;
          key = V + 0.5 * (a + b);
        }
      }
    }
  }
  // Three tiles about to turn over go pale, all three together, and come back turned.
  float calm = smoothstep(0.0, 0.014, tight);
  // Which way it faces, and the light on it.
  vec2 f = normalize(ea + eb);
  float la = 0.8 * t;
  float lit = 0.5 + 0.5 * dot(f, vec2(cos(la), sin(la)));
  float lit2 = 0.5 + 0.5 * dot(f, vec2(cos(0.5 * t), -sin(0.5 * t)));
  float tone = mix(0.75 * lit2, lit, 0.35 + 0.65 * fat);
  vec3 ink = ringOf(0.22 * key.x + 0.13 * key.y + 0.17 * t + 0.35 * (1.0 - fat));
  vec3 tile = mix(ink * vec3(0.84, 0.8, 0.92), mix(ink, vec3(1.0), 0.86), tone);
  // Cut: each side of it slopes from a line within its edge.
  float s = abs(ea.x * eb.y - ea.y * eb.x) * S;
  vec4 e = vec4(ab.x, 1.0 - ab.x, ab.y, 1.0 - ab.y) * s;
  float edge = min(min(e.x, e.y), min(e.z, e.w));
  vec2 side = e.x == edge ? -vec2(-eb.y, eb.x) : e.y == edge ? vec2(-eb.y, eb.x) : e.z == edge ? vec2(-ea.y, ea.x) : -vec2(-ea.y, ea.x);
  side *= sign(ea.x * eb.y - ea.y * eb.x);
  float slope = dot(side, vec2(cos(la), sin(la)));
  float bevel = smoothstep(6.4, 5.4, edge);
  tile = mix(tile, slope > 0.0 ? vec3(1.0) : ink * vec3(0.84, 0.8, 0.92), bevel * 0.55 * abs(slope));
  vec3 col = mix(u_c0, tile, calm);
  col = mix(vec3(1.0), col, smoothstep(0.35, 1.5, edge));
  // Toward plain paper behind the song's words.
  float words = 0.32 * (1.0 - u_page.x) * smoothstep(345.0, 440.0, p.x) * smoothstep(62.0, 112.0, p.y) * smoothstep(384.0, 344.0, p.y);
  return mix(col, u_c0, words);
}
` }
