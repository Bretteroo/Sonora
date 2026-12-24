// Parasol: under an open paper parasol on a bright day, its stick at the wheel: bamboo ribs going
// out from it, oiled paper between them in the colors of what plays, the shadows of a tree moving on
// the other side, and the whole of it turning when the wheel is turned.
export default { fine: true, source: `
vec3 picture(vec2 p, float t, out vec3 spark) {
  spark = vec3(0.0);
  vec2 d = p - vec2(WX, WY);
  float r = length(d);
  float a = atan(d.y, -d.x) + 0.0075 * t + 0.045 * u_move.y;
  const float RIBS = 104.0;
  float g = a / TAU * RIBS;
  float k = floor(g);
  float f = fract(g) - 0.5;
  float wide = TAU / RIBS * r;
  float off = (0.5 - abs(f)) * wide;
  // The paper hangs a little between its ribs, and each panel takes the light its own way.
  float sag = cos(3.14159265 * f);
  float own_ = hash1(mod(k, RIBS) + 3.0);
  // What is painted on it: rings of color, a plain field, and a wreath of flowers in the wide band.
  vec3 paper = u_c0;
  float R = r + 4.0 * sag;
  paper = mix(paper, u_c1, smoothstep(1.2, -1.2, abs(R - 735.0) - 62.0));
  paper = mix(paper, u_c2, smoothstep(1.2, -1.2, abs(R - 664.0) - 5.0) + smoothstep(1.2, -1.2, abs(R - 807.0) - 5.0));
  paper = mix(paper, u_c2, smoothstep(1.2, -1.2, abs(R - 480.0) - 2.6) + smoothstep(1.2, -1.2, abs(R - 470.0) - 1.4));
  paper = mix(paper, mix(u_c1, u_c0, 0.35), smoothstep(1.2, -1.2, R - 296.0));
  paper = mix(paper, u_c2, smoothstep(1.2, -1.2, abs(R - 300.0) - 3.2));
  paper = mix(paper, mix(u_c1, u_c0, 0.55), smoothstep(1.2, -1.2, 896.0 - R));
  vec2 b = vec2(a * 735.0 / 74.0, (R - 735.0) / 74.0);
  float n = floor(b.x);
  vec2 h = hash22(vec2(mod(n, 62.0), 9.0));
  vec2 e = vec2(fract(b.x) - 0.5 - 0.2 * (h.x - 0.5), b.y - 0.36 * (h.y - 0.5));
  float th = atan(e.y, e.x) + 6.0 * h.x;
  float er = length(e);
  float petal = er - (0.25 + 0.07 * h.y) * (0.72 + 0.28 * pow(abs(cos(2.5 * th)), 0.6));
  paper = mix(paper, u_c0, 0.94 * smoothstep(0.02, -0.02, petal));
  paper = mix(paper, u_c2, 0.8 * smoothstep(0.02, -0.01, er - 0.045) + 0.35 * smoothstep(0.012, 0.0, abs(sin(2.5 * th + 1.5708)) * er * 0.4 - 0.004) * step(er, 0.17) * step(0.05, er));
  vec2 l = e - vec2(0.42, 0.24 * (h.y > 0.5 ? 1.0 : -1.0));
  l = turn(l, 0.7 * (h.y > 0.5 ? 1.0 : -1.0));
  paper = mix(paper, u_c5, 0.85 * smoothstep(0.02, -0.02, length(l * vec2(1.0, 2.3)) - 0.15));
  // The long fibers in it, and the oil that has made it clear.
  float fiber = noise(vec2(a * 210.0, r * 0.035)) * 0.5 + noise(vec2(a * 90.0 + r * 0.05, r * 0.11)) * 0.5;
  paper *= 0.965 + 0.05 * fiber;
  // The sun on the far side, and between it and the paper the leaves of a tree, in and out of focus.
  vec2 q = p + 0.3 * g_pan + 26.0 * vec2(sin(t * 0.31), 0.6 * sin(t * 0.23 + 1.0));
  float leaf = smoothstep(0.5, 0.62, fbm3(q * 0.012 + 0.35 * vec2(sin(t * 0.5 + q.y * 0.01), 0.0)));
  float leaf2 = smoothstep(0.46, 0.7, fbm3(q * 0.0072 + 7.0 + 0.3 * vec2(sin(t * 0.37), 0.0)));
  float sun = exp(-length((p - vec2(430.0, 110.0)) / vec2(420.0, 330.0)));
  float lit = 0.86 + 0.2 * sun - 0.1 * leaf - 0.12 * leaf2;
  vec3 col = paper * lit * (0.96 + 0.05 * own_) * (0.95 + 0.06 * sag);
  col = mix(col, vec3(1.0, 0.98, 0.92), 0.2 * sun * (1.0 - leaf2));
  // The ribs on this side, split and shaved, and the struts that push them up, with colored thread
  // laced across from one to the next.
  float half_ = 1.9 + 0.0016 * r;
  float shade = smoothstep(half_ + 5.0, half_ - 1.0, off) * (1.0 - smoothstep(half_ + 0.6, half_ - 0.6, off));
  col *= 1.0 - 0.13 * shade;
  float lace = abs(R - 392.0 - 30.0 * abs(2.0 * fract(g * 0.5) - 1.0));
  float lace2 = abs(R - 424.0 + 30.0 * abs(2.0 * fract(g * 0.5) - 1.0));
  col = mix(col, u_c2, 0.75 * smoothstep(1.3, 0.4, min(lace, lace2)));
  vec3 cane = mix(u_c3, u_c4, 0.45 + 0.5 * smoothstep(half_, -half_, (f > 0.0 ? off : -off)));
  cane *= 0.97 + 0.06 * noise(vec2(r * 0.05, k));
  cane = mix(cane, u_c3 * 0.86, 0.6 * smoothstep(1.6, 0.5, abs(mod(r + 60.0 * own_, 150.0) - 75.0)));
  col = mix(col, cane, smoothstep(half_ + 0.6, half_ - 0.6, off) * 0.94);
  float strut = step(0.5, mod(k + (f > 0.0 ? 1.0 : 0.0), 2.0)) * smoothstep(560.0, 556.0, r);
  col = mix(col, cane * 0.93, strut * smoothstep(half_ + 2.2, half_ + 0.8, off) * 0.9);
  col = mix(col, u_c3 * 0.9, smoothstep(1.2, -1.2, abs(r - 557.0) - 1.6) * strut);
  return mix(col, u_c0, 0.4 * smoothstep(340.0, 470.0, p.x) * (1.0 - u_page.x));
}
` }
